import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AlarmSettings,
  AnchorSessionState,
  Coordinates,
  GpsFix,
  GpsSourceMode,
  WatchLogEntry,
  WatchStatus,
} from '../types/anchor';
import { alarmEngine } from '../utils/alarmAudio';
import {
  computeBearingDegrees,
  formatDistance,
  haversineDistanceMeters,
  offsetCoordinate,
} from '../utils/geo';

const SESSION_STORAGE_KEY = 'kedge_anchor_session_v1';
const SETTINGS_STORAGE_KEY = 'kedge_anchor_settings_v1';

// Default sheltered anchorage coordinates used ONLY when GPS is unavailable or in Simulator mode
// (San Francisco Bay — Richardson Bay anchorage near Sausalito)
const DEFAULT_SIM_ORIGIN: Coordinates = {
  lat: 37.8618,
  lng: -122.4786,
};

const DEFAULT_SETTINGS: AlarmSettings = {
  unit: 'm',
  tone: 'klaxon',
  volume: 0.95,
  vibrate: true,
  driftDelaySeconds: 5,
  warningThresholdPct: 0.8,
  maxAccuracyFilterMeters: 40,
  wakeLockEnabled: true,
  mapType: 'hybrid',
  darkMode: true,
};

const DEFAULT_SESSION: AnchorSessionState = {
  isAnchored: false,
  anchorPosition: null,
  radiusMeters: 45,
  droppedAt: null,
  maxDriftMeters: 0,
  trackPoints: [],
  logs: [],
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function createLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useAnchorWatch() {
  const [settings, setSettings] = useState<AlarmSettings>(() =>
    loadFromStorage(SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS)
  );
  const [session, setSession] = useState<AnchorSessionState>(() =>
    loadFromStorage(SESSION_STORAGE_KEY, DEFAULT_SESSION)
  );

  const [gpsSource, setGpsSource] = useState<GpsSourceMode>('live');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsAcquiring, setGpsAcquiring] = useState<boolean>(true);
  const [boatFix, setBoatFix] = useState<GpsFix | null>(null);

  // Simulator controls
  const [simAutoDrift, setSimAutoDrift] = useState<boolean>(false);
  const [simDriftBearing, setSimDriftBearing] = useState<number>(135);

  // Alarm runtime state
  const [isAlarmSounding, setIsAlarmSounding] = useState<boolean>(false);
  const [isTestAlarming, setIsTestAlarming] = useState<boolean>(false);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);
  const [outsideSince, setOutsideSince] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Anchor correction ("Move Anchor") mode
  const [isEditingAnchor, setIsEditingAnchor] = useState<boolean>(false);
  const [anchorBackup, setAnchorBackup] = useState<Coordinates | null>(null);

  // Wake Lock status
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const prevStatusRef = useRef<WatchStatus>('standby');
  const lastTrackPointRef = useRef<Coordinates | null>(null);

  // Persist session & settings locally (resilient to accidental refresh or offline at sea)
  useEffect(() => {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors
    }
  }, [session]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.darkMode]);

  // 1-second timer for elapsed watch duration, drift delay countdown, and snooze expiration
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (snoozedUntil !== null && now >= snoozedUntil) {
        setSnoozedUntil(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [snoozedUntil]);

  // Append an event log entry
  const appendLog = useCallback(
    (
      type: WatchLogEntry['type'],
      message: string,
      distanceMeters: number | null = null,
      coords: Coordinates | null = null
    ) => {
      const entry: WatchLogEntry = {
        id: createLogId(),
        timestamp: Date.now(),
        type,
        message,
        distanceMeters,
        coords,
      };
      setSession((prev) => ({
        ...prev,
        logs: [entry, ...prev.logs].slice(0, 250),
      }));
    },
    []
  );

  // Record incoming fix into trackPoints & maxDrift
  const processIncomingFix = useCallback(
    (fix: GpsFix) => {
      setBoatFix(fix);
      setGpsAcquiring(false);
      setGpsError(null);

      setSession((prev) => {
        if (!prev.isAnchored || !prev.anchorPosition) return prev;

        // Ignore noisy GPS spikes if accuracy filter is enabled (live GPS only)
        if (
          gpsSource === 'live' &&
          settings.maxAccuracyFilterMeters > 0 &&
          fix.accuracy > settings.maxAccuracyFilterMeters
        ) {
          return prev;
        }

        const dist = haversineDistanceMeters(prev.anchorPosition, fix);
        const nextMaxDrift = Math.max(prev.maxDriftMeters, dist);

        // Add track point if moved >= 1.5m from last recorded track point
        const lastPt =
          lastTrackPointRef.current ??
          prev.trackPoints[prev.trackPoints.length - 1] ??
          null;
        let nextTrack = prev.trackPoints;
        if (!lastPt || haversineDistanceMeters(lastPt, fix) >= 1.5) {
          const pt = { lat: fix.lat, lng: fix.lng };
          lastTrackPointRef.current = pt;
          nextTrack = [...prev.trackPoints, pt].slice(-500);
        }

        if (nextMaxDrift === prev.maxDriftMeters && nextTrack === prev.trackPoints) {
          return prev;
        }

        return {
          ...prev,
          maxDriftMeters: nextMaxDrift,
          trackPoints: nextTrack,
        };
      });
    },
    [gpsSource, settings.maxAccuracyFilterMeters]
  );

  // Live Browser Geolocation watch
  useEffect(() => {
    if (gpsSource !== 'live') return;

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser.');
      setGpsAcquiring(false);
      return;
    }

    setGpsAcquiring(true);
    setGpsError(null);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        processIncomingFix({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 8,
          heading: pos.coords.heading ?? null,
          speed: pos.coords.speed ?? null,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        setGpsAcquiring(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Enable GPS or switch to Drift Simulator to test.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('GPS position unavailable. Move outdoors or use Drift Simulator.');
        } else {
          setGpsError('GPS fix timed out. Retrying or use Drift Simulator to test.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 12000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [gpsSource, processIncomingFix]);

  // Simulator initialization & auto-drift loop
  useEffect(() => {
    if (gpsSource !== 'simulator') {
      setSimAutoDrift(false);
      return;
    }

    setGpsError(null);
    setGpsAcquiring(false);

    setBoatFix((prev) => {
      if (prev) return prev;
      const base = session.anchorPosition ?? DEFAULT_SIM_ORIGIN;
      return {
        lat: base.lat,
        lng: base.lng,
        accuracy: 3.2,
        heading: 215,
        speed: 0.2,
        timestamp: Date.now(),
      };
    });
  }, [gpsSource, session.anchorPosition]);

  useEffect(() => {
    if (gpsSource !== 'simulator' || !simAutoDrift) return;

    const timer = window.setInterval(() => {
      setBoatFix((prev) => {
        const origin = prev ?? session.anchorPosition ?? DEFAULT_SIM_ORIGIN;
        // Drift ~2.8 meters per second with slight realistic wave yaw
        const jitter = (Math.random() - 0.5) * 14;
        const brng = (simDriftBearing + jitter + 360) % 360;
        const nextCoords = offsetCoordinate(origin, 2.8, brng);
        const nextFix: GpsFix = {
          lat: nextCoords.lat,
          lng: nextCoords.lng,
          accuracy: 3.0 + Math.random() * 1.5,
          heading: brng,
          speed: 2.8,
          timestamp: Date.now(),
        };
        processIncomingFix(nextFix);
        return nextFix;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [gpsSource, simAutoDrift, simDriftBearing, processIncomingFix, session.anchorPosition]);

  // Screen Wake Lock management while anchored
  useEffect(() => {
    let cancelled = false;

    async function syncWakeLock() {
      if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
        setWakeLockActive(false);
        return;
      }

      if (session.isAnchored && settings.wakeLockEnabled) {
        if (!wakeLockRef.current) {
          try {
            const sentinel = await navigator.wakeLock.request('screen');
            if (!cancelled) {
              wakeLockRef.current = sentinel;
              setWakeLockActive(true);
              sentinel.addEventListener('release', () => {
                wakeLockRef.current = null;
                setWakeLockActive(false);
              });
            } else {
              await sentinel.release();
            }
          } catch {
            setWakeLockActive(false);
          }
        }
      } else if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore
        }
        wakeLockRef.current = null;
        setWakeLockActive(false);
      }
    }

    void syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [session.isAnchored, settings.wakeLockEnabled]);

  // Compute live distance, bearing to anchor, and status
  const distanceMeters = useMemo(() => {
    if (!session.isAnchored || !session.anchorPosition || !boatFix) return null;
    return haversineDistanceMeters(session.anchorPosition, boatFix);
  }, [session.isAnchored, session.anchorPosition, boatFix]);

  const bearingToAnchor = useMemo(() => {
    if (!session.isAnchored || !session.anchorPosition || !boatFix) return null;
    if (distanceMeters !== null && distanceMeters < 0.3) return null;
    return computeBearingDegrees(boatFix, session.anchorPosition);
  }, [session.isAnchored, session.anchorPosition, boatFix, distanceMeters]);

  const ratioPct = useMemo(() => {
    if (distanceMeters === null || session.radiusMeters <= 0) return 0;
    return (distanceMeters / session.radiusMeters) * 100;
  }, [distanceMeters, session.radiusMeters]);

  const watchStatus: WatchStatus = useMemo(() => {
    if (!session.isAnchored || !session.anchorPosition) return 'standby';
    if (distanceMeters === null) return 'holding';
    if (distanceMeters > session.radiusMeters) return 'alarm';
    if (distanceMeters >= session.radiusMeters * settings.warningThresholdPct) {
      return 'warning';
    }
    return 'holding';
  }, [
    session.isAnchored,
    session.anchorPosition,
    distanceMeters,
    session.radiusMeters,
    settings.warningThresholdPct,
  ]);

  // Track how long the boat has been continuously outside the swing radius
  useEffect(() => {
    if (watchStatus === 'alarm') {
      setOutsideSince((prev) => prev ?? Date.now());
    } else {
      setOutsideSince(null);
      if (isAlarmSounding) {
        setIsAlarmSounding(false);
      }
    }
  }, [watchStatus, isAlarmSounding]);

  const secondsOutside = useMemo(() => {
    if (outsideSince === null) return 0;
    return Math.max(0, Math.floor((nowTick - outsideSince) / 1000));
  }, [outsideSince, nowTick]);

  const isSnoozed = snoozedUntil !== null && nowTick < snoozedUntil;

  // Trigger audio alarm once drift buffer delay is exceeded (and not snoozed)
  useEffect(() => {
    if (
      watchStatus === 'alarm' &&
      !isSnoozed &&
      !isEditingAnchor &&
      outsideSince !== null &&
      secondsOutside >= settings.driftDelaySeconds
    ) {
      if (!isAlarmSounding) {
        setIsAlarmSounding(true);
        const fmt = formatDistance(distanceMeters ?? 0, settings.unit);
        const radFmt = formatDistance(session.radiusMeters, settings.unit, 0);
        appendLog(
          'alarm',
          `Anchor dragging alarm triggered (${fmt.value} ${fmt.unitLabel} > ${radFmt.value} ${radFmt.unitLabel} limit)`,
          distanceMeters,
          boatFix ? { lat: boatFix.lat, lng: boatFix.lng } : null
        );
      }
    }
  }, [
    watchStatus,
    isSnoozed,
    isEditingAnchor,
    outsideSince,
    secondsOutside,
    settings.driftDelaySeconds,
    isAlarmSounding,
    distanceMeters,
    session.radiusMeters,
    settings.unit,
    appendLog,
    boatFix,
  ]);

  // Short chirp when entering warning zone
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = watchStatus;
    if (prev === 'holding' && watchStatus === 'warning' && !isEditingAnchor) {
      alarmEngine.playShortWarningChirp(settings.volume * 0.6);
      const fmt = formatDistance(distanceMeters ?? 0, settings.unit);
      appendLog(
        'warning',
        `Approaching swing boundary (${fmt.value} ${fmt.unitLabel})`,
        distanceMeters,
        boatFix ? { lat: boatFix.lat, lng: boatFix.lng } : null
      );
    }
  }, [watchStatus, isEditingAnchor, settings.volume, distanceMeters, settings.unit, appendLog, boatFix]);

  // Synchronize Web Audio synthesizer with alarm/test state
  useEffect(() => {
    if (isAlarmSounding || isTestAlarming) {
      alarmEngine.start(settings.tone, settings.volume, settings.vibrate);
    } else {
      alarmEngine.stop();
    }
  }, [isAlarmSounding, isTestAlarming, settings.tone, settings.volume, settings.vibrate]);

  useEffect(() => {
    return () => {
      alarmEngine.stop();
    };
  }, []);

  // --- Public Actions ---

  const updateSettings = useCallback((patch: Partial<AlarmSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const dropAnchor = useCallback(
    (customOffset?: { distanceMeters: number; bearingDegrees: number }) => {
      alarmEngine.unlock();
      const basePos: Coordinates = boatFix
        ? { lat: boatFix.lat, lng: boatFix.lng }
        : DEFAULT_SIM_ORIGIN;

      const anchorPos =
        customOffset && customOffset.distanceMeters > 0
          ? offsetCoordinate(basePos, customOffset.distanceMeters, customOffset.bearingDegrees)
          : basePos;

      // If no GPS fix yet, switch to simulator seamlessly so user isn't stuck
      if (!boatFix) {
        setGpsSource('simulator');
        setBoatFix({
          lat: basePos.lat,
          lng: basePos.lng,
          accuracy: 3.2,
          heading: 0,
          speed: 0,
          timestamp: Date.now(),
        });
      }

      lastTrackPointRef.current = basePos;
      setSnoozedUntil(null);
      setOutsideSince(null);
      setIsAlarmSounding(false);
      setIsEditingAnchor(false);

      const radFmt = formatDistance(session.radiusMeters, settings.unit, 0);
      const entry: WatchLogEntry = {
        id: createLogId(),
        timestamp: Date.now(),
        type: 'drop',
        message:
          customOffset && customOffset.distanceMeters > 0
            ? `Anchor dropped with ${formatDistance(customOffset.distanceMeters, settings.unit, 0).value} ${settings.unit} offset at ${Math.round(customOffset.bearingDegrees)}° · Radius ${radFmt.value} ${radFmt.unitLabel}`
            : `Anchor dropped at vessel position · Radius ${radFmt.value} ${radFmt.unitLabel}`,
        distanceMeters: customOffset?.distanceMeters ?? 0,
        coords: anchorPos,
      };

      setSession((prev) => ({
        ...prev,
        isAnchored: true,
        anchorPosition: anchorPos,
        droppedAt: Date.now(),
        maxDriftMeters: customOffset?.distanceMeters ?? 0,
        trackPoints: [basePos],
        logs: [entry, ...prev.logs].slice(0, 250),
      }));
    },
    [boatFix, session.radiusMeters, settings.unit]
  );

  const weighAnchor = useCallback(() => {
    alarmEngine.stop();
    setIsAlarmSounding(false);
    setIsTestAlarming(false);
    setSnoozedUntil(null);
    setOutsideSince(null);
    setIsEditingAnchor(false);
    setAnchorBackup(null);
    setSimAutoDrift(false);
    lastTrackPointRef.current = null;

    const entry: WatchLogEntry = {
      id: createLogId(),
      timestamp: Date.now(),
      type: 'weigh',
      message: 'Anchor weighed — watch ended',
      distanceMeters: distanceMeters,
      coords: session.anchorPosition,
    };

    setSession((prev) => ({
      ...prev,
      isAnchored: false,
      anchorPosition: null,
      droppedAt: null,
      maxDriftMeters: 0,
      trackPoints: [],
      logs: [entry, ...prev.logs].slice(0, 250),
    }));
  }, [distanceMeters, session.anchorPosition]);

  const setRadiusMeters = useCallback(
    (nextRadius: number, logChange = false) => {
      const clamped = Math.max(10, Math.min(500, Math.round(nextRadius)));
      setSession((prev) => ({ ...prev, radiusMeters: clamped }));
      if (logChange && session.isAnchored) {
        const fmt = formatDistance(clamped, settings.unit, 0);
        appendLog(
          'radius',
          `Swing radius adjusted to ${fmt.value} ${fmt.unitLabel}`,
          distanceMeters,
          session.anchorPosition
        );
      }
    },
    [session.isAnchored, session.anchorPosition, settings.unit, distanceMeters, appendLog]
  );

  // Move Anchor / Correction tools
  const startEditingAnchor = useCallback(() => {
    if (!session.anchorPosition) return;
    setAnchorBackup({ ...session.anchorPosition });
    setIsEditingAnchor(true);
  }, [session.anchorPosition]);

  const moveAnchorTo = useCallback(
    (nextPos: Coordinates, logLabel?: string) => {
      setSession((prev) => {
        if (!prev.isAnchored) return prev;
        const newDist = boatFix ? haversineDistanceMeters(nextPos, boatFix) : 0;
        const nextMax = Math.max(newDist, 0);
        return {
          ...prev,
          anchorPosition: nextPos,
          maxDriftMeters: logLabel ? nextMax : Math.max(prev.maxDriftMeters, newDist),
        };
      });
      if (logLabel) {
        appendLog(
          'move',
          logLabel,
          boatFix ? haversineDistanceMeters(nextPos, boatFix) : null,
          nextPos
        );
      }
    },
    [boatFix, appendLog]
  );

  const nudgeAnchor = useCallback(
    (distanceM: number, bearingDeg: number) => {
      if (!session.anchorPosition) return;
      const next = offsetCoordinate(session.anchorPosition, distanceM, bearingDeg);
      const dirMap: Record<number, string> = {
        0: 'North',
        90: 'East',
        180: 'South',
        270: 'West',
      };
      const label = dirMap[bearingDeg] ?? `${Math.round(bearingDeg)}°`;
      const fmt = formatDistance(distanceM, settings.unit, 0);
      moveAnchorTo(next, `Anchor corrected ${fmt.value} ${fmt.unitLabel} ${label}`);
    },
    [session.anchorPosition, settings.unit, moveAnchorTo]
  );

  const offsetAnchorFromBoat = useCallback(
    (distanceM: number, bearingDeg: number) => {
      if (!boatFix) return;
      const next = offsetCoordinate(boatFix, distanceM, bearingDeg);
      const fmt = formatDistance(distanceM, settings.unit, 0);
      moveAnchorTo(
        next,
        `Anchor set ${fmt.value} ${fmt.unitLabel} from vessel at ${Math.round(bearingDeg)}°`
      );
    },
    [boatFix, settings.unit, moveAnchorTo]
  );

  const centerAnchorOnBoat = useCallback(() => {
    if (!boatFix) return;
    moveAnchorTo(
      { lat: boatFix.lat, lng: boatFix.lng },
      'Anchor point centered on current vessel position'
    );
  }, [boatFix, moveAnchorTo]);

  const finishEditingAnchor = useCallback(() => {
    if (
      anchorBackup &&
      session.anchorPosition &&
      haversineDistanceMeters(anchorBackup, session.anchorPosition) > 0.3
    ) {
      const shift = haversineDistanceMeters(anchorBackup, session.anchorPosition);
      const fmt = formatDistance(shift, settings.unit, 1);
      appendLog(
        'move',
        `Anchor drop point relocated by ${fmt.value} ${fmt.unitLabel}`,
        boatFix ? haversineDistanceMeters(session.anchorPosition, boatFix) : null,
        session.anchorPosition
      );
    }
    setIsEditingAnchor(false);
    setAnchorBackup(null);
  }, [anchorBackup, session.anchorPosition, settings.unit, appendLog, boatFix]);

  const cancelEditingAnchor = useCallback(() => {
    if (anchorBackup) {
      setSession((prev) => ({
        ...prev,
        anchorPosition: anchorBackup,
      }));
    }
    setIsEditingAnchor(false);
    setAnchorBackup(null);
  }, [anchorBackup]);

  const silenceAlarm = useCallback(
    (snoozeMinutes = 0) => {
      setIsAlarmSounding(false);
      setIsTestAlarming(false);
      alarmEngine.stop();
      if (snoozeMinutes > 0) {
        setSnoozedUntil(Date.now() + snoozeMinutes * 60 * 1000);
        appendLog(
          'snooze',
          `Alarm snoozed for ${snoozeMinutes} min`,
          distanceMeters,
          boatFix ? { lat: boatFix.lat, lng: boatFix.lng } : null
        );
      } else if (watchStatus === 'alarm') {
        // Silence resets snooze for 30s so user can weigh/adjust anchor
        setSnoozedUntil(Date.now() + 30 * 1000);
        appendLog(
          'silence',
          'Alarm silenced (30s grace period)',
          distanceMeters,
          boatFix ? { lat: boatFix.lat, lng: boatFix.lng } : null
        );
      }
    },
    [watchStatus, appendLog, distanceMeters, boatFix]
  );

  const toggleTestAlarm = useCallback(() => {
    alarmEngine.unlock();
    setIsTestAlarming((prev) => !prev);
  }, []);

  const moveSimulatedBoat = useCallback(
    (coords: Coordinates) => {
      if (gpsSource !== 'simulator') return;
      const heading = boatFix
        ? computeBearingDegrees(boatFix, coords)
        : 0;
      processIncomingFix({
        lat: coords.lat,
        lng: coords.lng,
        accuracy: 3.0,
        heading,
        speed: 1.5,
        timestamp: Date.now(),
      });
    },
    [gpsSource, boatFix, processIncomingFix]
  );

  const switchGpsSource = useCallback(
    (mode: GpsSourceMode) => {
      setGpsSource(mode);
      if (mode === 'simulator') {
        appendLog('gps', 'Switched to Drift Simulator mode');
      } else {
        setSimAutoDrift(false);
        appendLog('gps', 'Switched to live device GPS');
      }
    },
    [appendLog]
  );

  const clearTrack = useCallback(() => {
    lastTrackPointRef.current = boatFix ? { lat: boatFix.lat, lng: boatFix.lng } : null;
    setSession((prev) => ({
      ...prev,
      trackPoints: boatFix ? [{ lat: boatFix.lat, lng: boatFix.lng }] : [],
      maxDriftMeters: distanceMeters ?? 0,
    }));
  }, [boatFix, distanceMeters]);

  const clearLogs = useCallback(() => {
    setSession((prev) => ({ ...prev, logs: [] }));
  }, []);

  const elapsedMs =
    session.isAnchored && session.droppedAt ? Math.max(0, nowTick - session.droppedAt) : 0;

  const snoozeRemainingSec =
    snoozedUntil !== null ? Math.max(0, Math.ceil((snoozedUntil - nowTick) / 1000)) : 0;

  return {
    settings,
    updateSettings,
    session,
    gpsSource,
    switchGpsSource,
    gpsError,
    gpsAcquiring,
    boatFix,
    distanceMeters,
    bearingToAnchor,
    ratioPct,
    watchStatus,
    elapsedMs,
    secondsOutside,
    isAlarmSounding,
    isTestAlarming,
    isSnoozed,
    snoozeRemainingSec,
    wakeLockActive,
    isEditingAnchor,
    startEditingAnchor,
    finishEditingAnchor,
    cancelEditingAnchor,
    moveAnchorTo,
    nudgeAnchor,
    offsetAnchorFromBoat,
    centerAnchorOnBoat,
    dropAnchor,
    weighAnchor,
    setRadiusMeters,
    silenceAlarm,
    toggleTestAlarm,
    simAutoDrift,
    setSimAutoDrift,
    simDriftBearing,
    setSimDriftBearing,
    moveSimulatedBoat,
    clearTrack,
    clearLogs,
  };
}

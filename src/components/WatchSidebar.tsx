import { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BellOff,
  Check,
  Compass,
  Crosshair,
  Minus,
  Moon,
  Move,
  Play,
  Plus,
  RotateCcw,
  Square,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AlarmSettings,
  AlarmTone,
  Coordinates,
  GpsFix,
  GpsSourceMode,
  WatchStatus,
} from '../types/anchor';
import {
  bearingToCardinal,
  displayToMeters,
  formatDistance,
  formatElapsedDuration,
  formatSpeedKnots,
  metersToDisplay,
} from '../utils/geo';

type ControlTab = 'radius' | 'adjust' | 'alarm' | 'gps';

interface WatchSidebarProps {
  settings: AlarmSettings;
  onUpdateSettings: (patch: Partial<AlarmSettings>) => void;
  isAnchored: boolean;
  anchorPosition: Coordinates | null;
  radiusMeters: number;
  maxDriftMeters: number;
  trackCount: number;
  gpsSource: GpsSourceMode;
  onSwitchGpsSource: (mode: GpsSourceMode) => void;
  gpsError: string | null;
  gpsAcquiring: boolean;
  boatFix: GpsFix | null;
  distanceMeters: number | null;
  bearingToAnchor: number | null;
  ratioPct: number;
  watchStatus: WatchStatus;
  elapsedMs: number;
  secondsOutside: number;
  isAlarmSounding: boolean;
  isTestAlarming: boolean;
  isSnoozed: boolean;
  snoozeRemainingSec: number;
  wakeLockActive: boolean;
  isEditingAnchor: boolean;
  onStartEditAnchor: () => void;
  onFinishEditAnchor: () => void;
  onCancelEditAnchor: () => void;
  onNudgeAnchor: (distanceM: number, bearingDeg: number) => void;
  onOffsetAnchorFromBoat: (distanceM: number, bearingDeg: number) => void;
  onCenterAnchorOnBoat: () => void;
  onDropAnchor: (offset?: { distanceMeters: number; bearingDegrees: number }) => void;
  onWeighAnchor: () => void;
  onRadiusChange: (meters: number, logChange?: boolean) => void;
  onSilenceAlarm: (snoozeMinutes?: number) => void;
  onToggleTestAlarm: () => void;
  simAutoDrift: boolean;
  onToggleSimAutoDrift: (next: boolean) => void;
  simDriftBearing: number;
  onSimDriftBearingChange: (deg: number) => void;
  onClearTrack: () => void;
}

export function WatchSidebar({
  settings,
  onUpdateSettings,
  isAnchored,
  radiusMeters,
  maxDriftMeters,
  trackCount,
  gpsSource,
  onSwitchGpsSource,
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
  onStartEditAnchor,
  onFinishEditAnchor,
  onCancelEditAnchor,
  onNudgeAnchor,
  onOffsetAnchorFromBoat,
  onCenterAnchorOnBoat,
  onDropAnchor,
  onWeighAnchor,
  onRadiusChange,
  onSilenceAlarm,
  onToggleTestAlarm,
  simAutoDrift,
  onToggleSimAutoDrift,
  simDriftBearing,
  onSimDriftBearingChange,
  onClearTrack,
}: WatchSidebarProps) {
  const [activeTab, setActiveTab] = useState<ControlTab | null>('radius');
  const [confirmWeigh, setConfirmWeigh] = useState(false);

  // Drop offset state (when not anchored)
  const [useDropOffset, setUseDropOffset] = useState(false);
  const [dropOffsetDist, setDropOffsetDist] = useState(15);
  const [dropOffsetBearing, setDropOffsetBearing] = useState(0);

  // Anchor correction controls
  const [nudgeStepM, setNudgeStepM] = useState(5);
  const [relocateDist, setRelocateDist] = useState(20);
  const [relocateBearing, setRelocateBearing] = useState(0);

  // Automatically show Adjust tab when user clicks the anchor pin on the chart
  useEffect(() => {
    if (isEditingAnchor) {
      setActiveTab('adjust');
    }
  }, [isEditingAnchor]);

  const handleTabClick = (tabId: ControlTab) => {
    // On narrow mobile screens, tapping the open tab collapses it to give the map maximum height
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && activeTab === tabId) {
      setActiveTab(null);
    } else {
      setActiveTab(tabId);
    }
  };

  const unit = settings.unit;
  const distFmt =
    distanceMeters !== null
      ? formatDistance(distanceMeters, unit, 1)
      : { value: '—', unitLabel: unit };
  const radiusFmt = formatDistance(radiusMeters, unit, 0);
  const maxDriftFmt = formatDistance(maxDriftMeters, unit, 1);
  const accFmt = boatFix ? formatDistance(boatFix.accuracy, unit, 0) : null;

  const statusMeta: Record<
    WatchStatus,
    { label: string; glyph: string; textClass: string; barClass: string }
  > = {
    standby: {
      label: 'Standby',
      glyph: '○',
      textClass: 'text-slate-500 dark:text-slate-400',
      barClass: 'bg-slate-400 dark:bg-slate-600',
    },
    holding: {
      label: 'Holding',
      glyph: '●',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      barClass: 'bg-emerald-500',
    },
    warning: {
      label: 'Near Boundary',
      glyph: '▲',
      textClass: 'text-amber-600 dark:text-amber-400',
      barClass: 'bg-amber-500',
    },
    alarm: {
      label: 'Anchor Dragging',
      glyph: '✖',
      textClass: 'text-red-600 dark:text-red-400',
      barClass: 'bg-red-500',
    },
  };

  const activeStatus = statusMeta[watchStatus];
  const gaugeWidthPct = Math.min(100, Math.max(0, ratioPct));
  const stepMeters = unit === 'ft' ? displayToMeters(10, 'ft') : 5;
  const radiusDisplayRounded = Math.round(metersToDisplay(radiusMeters, unit));
  const minDisplay = unit === 'ft' ? 35 : 10;
  const maxDisplay = unit === 'ft' ? 1000 : 300;
  const quickPresetsM = [25, 45, 75, 120];

  const delayRemaining =
    watchStatus === 'alarm' && !isAlarmSounding && !isSnoozed
      ? Math.max(0, settings.driftDelaySeconds - secondsOutside)
      : 0;

  const tabs: { id: ControlTab; label: string }[] = [
    { id: 'radius', label: 'Radius' },
    { id: 'adjust', label: 'Adjust' },
    { id: 'alarm', label: 'Alarm' },
    { id: 'gps', label: 'GPS' },
  ];

  // Desktop always displays a tab panel; mobile allows collapsing to null
  const effectiveDesktopTab: ControlTab = activeTab ?? 'radius';

  return (
    <aside className="w-full lg:w-[360px] shrink-0 flex flex-col bg-white dark:bg-[#101720] border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 max-h-[60dvh] lg:max-h-none lg:h-full overflow-hidden pb-[env(safe-area-inset-bottom)]">
      {/* Urgent Alarm Active Banner */}
      {(isAlarmSounding || isTestAlarming) && (
        <div
          role="alert"
          className="shrink-0 bg-red-600 text-white px-4 py-2.5 border-b border-red-700 flex items-center justify-between gap-2"
        >
          <span className="text-xs sm:text-sm font-bold tracking-tight animate-alarm-pulse truncate">
            {isTestAlarming ? 'Test Alarm' : 'Anchor Dragging!'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSilenceAlarm(0)}
              className="inline-flex items-center justify-center gap-1 min-h-[34px] px-3 py-1 text-xs font-bold bg-white text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <BellOff className="h-3.5 w-3.5" />
              Silence
            </button>
            {!isTestAlarming && (
              <button
                type="button"
                onClick={() => onSilenceAlarm(2)}
                className="inline-flex items-center justify-center min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-red-800 text-white hover:bg-red-900 border border-red-400/40 rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                +2m
              </button>
            )}
          </div>
        </div>
      )}

      {/* Always-Visible Telemetry & Drop/Weigh Anchor Header */}
      <section className="shrink-0 px-4 py-3 lg:px-5 lg:py-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5 lg:space-y-3.5">
        {/* Status & Watch Timer Row */}
        <div className="flex items-center justify-between gap-2">
          <div className={`flex items-center gap-1.5 text-xs lg:text-sm font-semibold ${activeStatus.textClass}`}>
            <span aria-hidden="true" className="text-[11px] leading-none">
              {activeStatus.glyph}
            </span>
            <span>{activeStatus.label}</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>{isAnchored ? formatElapsedDuration(elapsedMs) : '00:00:00'}</span>
          </div>
        </div>

        {delayRemaining > 0 && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400 font-mono tabular-nums">
            Outside boundary — alarm in {delayRemaining}s
          </p>
        )}
        {isSnoozed && isAnchored && (
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400 font-mono tabular-nums">
            Alarm snoozed ({snoozeRemainingSec}s remaining)
          </p>
        )}

        {/* Distance Display (side-by-side with Weigh/Drop on mobile so it is NEVER clipped!) */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline">
              <span
                className={`font-mono text-3xl lg:text-4xl font-bold tracking-tight tabular-nums ${
                  watchStatus === 'alarm'
                    ? 'text-red-600 dark:text-red-400'
                    : watchStatus === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                {distFmt.value}
              </span>
              <span className="ml-1 font-mono text-xs lg:text-sm text-slate-500 dark:text-slate-400">
                {distFmt.unitLabel}
              </span>
              <span className="ml-1.5 font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums lg:hidden">
                / {radiusFmt.value}{unit}
              </span>
            </div>
          </div>

          {/* Desktop limit label */}
          <div className="hidden lg:block text-right font-mono tabular-nums">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Limit</div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {radiusFmt.value} {radiusFmt.unitLabel}
            </div>
          </div>

          {/* Mobile inline Primary Action Button (always right next to distance readout!) */}
          <div className="lg:hidden shrink-0">
            {!isAnchored ? (
              <button
                type="button"
                onClick={() => {
                  if (useDropOffset && dropOffsetDist > 0) {
                    onDropAnchor({
                      distanceMeters: displayToMeters(dropOffsetDist, unit),
                      bearingDegrees: dropOffsetBearing,
                    });
                  } else {
                    onDropAnchor();
                  }
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold bg-cyan-500 hover:bg-cyan-400 active:bg-cyan-600 text-slate-950 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Anchor className="h-4 w-4" strokeWidth={2.5} />
                Drop Anchor
              </button>
            ) : confirmWeigh ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmWeigh(false)}
                  className="min-h-[44px] px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWeigh(false);
                    onWeighAnchor();
                  }}
                  className="min-h-[44px] px-3 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Confirm
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmWeigh(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 dark:text-white bg-amber-400 dark:bg-amber-600 hover:bg-amber-300 dark:hover:bg-amber-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Anchor className="h-4 w-4" strokeWidth={2.5} />
                Weigh Anchor
              </button>
            )}
          </div>
        </div>

        {/* Calibrated Boundary Gauge */}
        <div className="space-y-1">
          <div className="relative h-1.5 lg:h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-sm overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-px bg-slate-400 dark:bg-slate-500 z-10"
              style={{ left: `${settings.warningThresholdPct * 100}%` }}
            />
            <div
              className={`h-full transition-all duration-200 ${activeStatus.barClass}`}
              style={{ width: `${isAnchored ? gaugeWidthPct : 0}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              {bearingToAnchor !== null
                ? `${String(Math.round(bearingToAnchor)).padStart(3, '0')}° ${bearingToCardinal(bearingToAnchor)}`
                : isAnchored
                  ? `${Math.round(ratioPct)}%`
                  : 'Ready'}
              {isAnchored && (
                <>
                  <span className="mx-1.5 text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
                  <span>Max {maxDriftFmt.value}{unit}</span>
                </>
              )}
            </span>
            <span>
              {accFmt ? `±${accFmt.value}${unit}` : gpsAcquiring ? 'GPS...' : 'No GPS'}
              <span className="mx-1.5 text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
              {formatSpeedKnots(boatFix?.speed ?? null)}
            </span>
          </div>
        </div>

        {/* Desktop Full-Width Primary Action Button */}
        <div className="hidden lg:block pt-1">
          {!isAnchored ? (
            <button
              type="button"
              onClick={() => {
                if (useDropOffset && dropOffsetDist > 0) {
                  onDropAnchor({
                    distanceMeters: displayToMeters(dropOffsetDist, unit),
                    bearingDegrees: dropOffsetBearing,
                  });
                } else {
                  onDropAnchor();
                }
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 active:bg-cyan-600 text-slate-950 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Anchor className="h-4 w-4" strokeWidth={2.5} />
              {useDropOffset && dropOffsetDist > 0
                ? `Drop Anchor (${dropOffsetDist}${unit} @ ${dropOffsetBearing}°)`
                : 'Drop Anchor Here'}
            </button>
          ) : confirmWeigh ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmWeigh(false)}
                className="min-h-[42px] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmWeigh(false);
                  onWeighAnchor();
                }}
                className="min-h-[42px] px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirm Weigh
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmWeigh(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-950 dark:text-white bg-amber-400 dark:bg-amber-600 hover:bg-amber-300 dark:hover:bg-amber-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Anchor className="h-4 w-4" strokeWidth={2.5} />
              Weigh Anchor
            </button>
          )}
        </div>

        {/* GPS Error Notice */}
        {gpsError && (
          <div className="text-xs text-amber-700 dark:text-amber-400 flex items-center justify-between gap-2">
            <span className="truncate">{gpsError}</span>
            {gpsSource === 'live' && (
              <button
                type="button"
                onClick={() => {
                  onSwitchGpsSource('simulator');
                  setActiveTab('gps');
                }}
                className="font-semibold underline hover:no-underline shrink-0 cursor-pointer"
              >
                Use Sim
              </button>
            )}
          </div>
        )}
      </section>

      {/* Simplified Button Tab Bar (tap open tab on mobile to collapse for bigger map) */}
      <div
        role="tablist"
        aria-label="Watch controls"
        className="shrink-0 grid grid-cols-4 gap-1 p-1.5 lg:p-2 bg-slate-50 dark:bg-[#0B1117] border-b border-slate-200 dark:border-slate-800"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabClick(tab.id)}
              className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content Area */}
      <div
        className={`${
          activeTab === null ? 'hidden lg:block' : 'block'
        } max-h-[26dvh] lg:max-h-none lg:flex-1 min-h-0 overflow-y-auto px-4 py-3.5 lg:px-5 lg:py-4`}
      >
        {/* TAB 1: RADIUS */}
        {(activeTab === 'radius' || (activeTab === null && effectiveDesktopTab === 'radius')) && (
          <div role="tabpanel" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Swing Radius
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onRadiusChange(radiusMeters - stepMeters, true)}
                  aria-label="Decrease radius"
                  className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-center px-2 h-8 bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded">
                  <input
                    type="number"
                    aria-label="Swing radius value"
                    min={minDisplay}
                    max={maxDisplay}
                    value={radiusDisplayRounded}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val > 0) {
                        onRadiusChange(displayToMeters(val, unit), false);
                      }
                    }}
                    onBlur={() => onRadiusChange(radiusMeters, true)}
                    className="w-12 bg-transparent text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <span className="ml-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {unit}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRadiusChange(radiusMeters + stepMeters, true)}
                  aria-label="Increase radius"
                  className="flex h-8 w-8 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              min={10}
              max={300}
              step={1}
              value={Math.min(300, Math.max(10, radiusMeters))}
              onChange={(e) => onRadiusChange(Number(e.target.value), false)}
              onMouseUp={() => onRadiusChange(radiusMeters, true)}
              onTouchEnd={() => onRadiusChange(radiusMeters, true)}
              aria-label="Swing radius slider"
              className="marine-slider w-full text-slate-400 dark:text-slate-600"
            />

            <div className="grid grid-cols-4 gap-1.5">
              {quickPresetsM.map((presetM) => {
                const p = formatDistance(presetM, unit, 0);
                const active = Math.abs(radiusMeters - presetM) <= 1;
                return (
                  <button
                    key={presetM}
                    type="button"
                    onClick={() => onRadiusChange(presetM, true)}
                    className={`py-2 font-mono text-xs font-medium tabular-nums rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                        : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {p.value}
                    {unit}
                  </button>
                );
              })}
            </div>

            {!isAnchored && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Compass className="h-3.5 w-3.5 text-slate-400" />
                    Drop with bow offset
                  </span>
                  <input
                    type="checkbox"
                    checked={useDropOffset}
                    onChange={(e) => setUseDropOffset(e.target.checked)}
                    className="h-4 w-4 accent-cyan-500 rounded cursor-pointer"
                  />
                </label>

                {useDropOffset && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Distance ({unit})
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={300}
                        value={dropOffsetDist}
                        onChange={(e) =>
                          setDropOffsetDist(Math.max(0, Number(e.target.value)))
                        }
                        className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bearing (°T)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={359}
                        value={dropOffsetBearing}
                        onChange={(e) =>
                          setDropOffsetBearing(
                            ((Number(e.target.value) % 360) + 360) % 360
                          )
                        }
                        className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ADJUST ANCHOR POINT */}
        {activeTab === 'adjust' && (
          <div role="tabpanel" className="space-y-4">
            {!isAnchored ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No active anchor point
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Drop the anchor first to drag, tap, nudge, or offset the drop point on the map.
                </p>
              </div>
            ) : (
              <>
                {!isEditingAnchor ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onStartEditAnchor}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-cyan-500/60 text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Move className="h-3.5 w-3.5" />
                      Move on Chart
                    </button>
                    <button
                      type="button"
                      onClick={onCenterAnchorOnBoat}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      Snap to Boat
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-cyan-700 dark:text-cyan-300">
                      Drag the anchor pin or tap anywhere on the map to relocate.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onCancelEditAnchor}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Undo
                      </button>
                      <button
                        type="button"
                        onClick={onFinishEditAnchor}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save Point
                      </button>
                    </div>
                  </div>
                )}

                {/* Precision N / S / E / W Nudge Pad */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Fine nudge
                    </span>
                    <div className="flex items-center gap-1">
                      {[2, 5, 10].map((step) => {
                        const f = formatDistance(step, unit, 0);
                        return (
                          <button
                            key={step}
                            type="button"
                            onClick={() => setNudgeStepM(step)}
                            className={`px-2 py-0.5 font-mono text-[11px] tabular-nums rounded cursor-pointer ${
                              nudgeStepM === step
                                ? 'bg-slate-900 text-white dark:bg-slate-200 dark:text-slate-900 font-semibold'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {f.value}
                            {unit}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onNudgeAnchor(nudgeStepM, 0)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1 text-xs font-mono font-medium border border-slate-200 dark:border-slate-800 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                      title="Nudge anchor North"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />N
                    </button>
                    <button
                      type="button"
                      onClick={() => onNudgeAnchor(nudgeStepM, 180)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1 text-xs font-mono font-medium border border-slate-200 dark:border-slate-800 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                      title="Nudge anchor South"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />S
                    </button>
                    <button
                      type="button"
                      onClick={() => onNudgeAnchor(nudgeStepM, 270)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1 text-xs font-mono font-medium border border-slate-200 dark:border-slate-800 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                      title="Nudge anchor West"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />W
                    </button>
                    <button
                      type="button"
                      onClick={() => onNudgeAnchor(nudgeStepM, 90)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1 text-xs font-mono font-medium border border-slate-200 dark:border-slate-800 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                      title="Nudge anchor East"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />E
                    </button>
                  </div>
                </div>

                {/* Set Offset from Current Boat Position */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Set offset from current boat
                  </span>
                  <div className="flex items-end gap-2">
                    <label className="flex-1 space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Dist ({unit})
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={relocateDist}
                        onChange={(e) =>
                          setRelocateDist(Math.max(1, Number(e.target.value)))
                        }
                        className="w-full h-9 px-2 font-mono text-xs tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                    </label>
                    <label className="flex-1 space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bearing (°T)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={359}
                        value={relocateBearing}
                        onChange={(e) =>
                          setRelocateBearing(
                            ((Number(e.target.value) % 360) + 360) % 360
                          )
                        }
                        className="w-full h-9 px-2 font-mono text-xs tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onOffsetAnchorFromBoat(
                          displayToMeters(relocateDist, unit),
                          relocateBearing
                        )
                      }
                      className="h-9 px-3 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: ALARM & PREFERENCES */}
        {activeTab === 'alarm' && (
          <div role="tabpanel" className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Alarm tone
                </span>
                <button
                  type="button"
                  onClick={onToggleTestAlarm}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {isTestAlarming ? 'Stop test' : 'Sound test'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'klaxon', label: 'Klaxon' },
                    { id: 'siren', label: 'Siren' },
                    { id: 'pulse', label: 'Pulse' },
                  ] as { id: AlarmTone; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ tone: item.id })}
                    className={`py-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      settings.tone === item.id
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                        : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Volume</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
                aria-label="Alarm volume"
                className="marine-slider w-full text-slate-400 dark:text-slate-600"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Drift delay buffer
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 5, 10, 15].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ driftDelaySeconds: sec })}
                    className={`py-1.5 font-mono text-xs tabular-nums rounded border transition-colors cursor-pointer ${
                      settings.driftDelaySeconds === sec
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                        : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Units</span>
                <div className="grid grid-cols-2 gap-1">
                  {(['m', 'ft'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdateSettings({ unit: u })}
                      className={`py-1.5 font-mono text-xs rounded border cursor-pointer ${
                        settings.unit === u
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-900 font-semibold'
                          : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Display</span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ darkMode: !settings.darkMode })}
                  className="w-full py-1.5 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {settings.darkMode ? (
                    <>
                      <Moon className="h-3.5 w-3.5" />
                      Night
                    </>
                  ) : (
                    <>
                      <Sun className="h-3.5 w-3.5" />
                      Daylight
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Vibrate on alarm</span>
                <input
                  type="checkbox"
                  checked={settings.vibrate}
                  onChange={(e) => onUpdateSettings({ vibrate: e.target.checked })}
                  className="h-4 w-4 accent-cyan-500 rounded cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>
                  Keep screen awake
                  {wakeLockActive && (
                    <span className="ml-1.5 text-emerald-600 dark:text-emerald-400">
                      (Active)
                    </span>
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={settings.wakeLockEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ wakeLockEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-cyan-500 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* TAB 4: GPS & SIMULATOR */}
        {activeTab === 'gps' && (
          <div role="tabpanel" className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Position source
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onSwitchGpsSource('live')}
                  className={`py-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                    gpsSource === 'live'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                      : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  Live GPS
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchGpsSource('simulator')}
                  className={`py-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                    gpsSource === 'simulator'
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                      : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  Drift Simulator
                </button>
              </div>
            </div>

            {gpsSource === 'simulator' ? (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Drag the boat icon on the chart or start auto-drift to test crossing the alarm radius.
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Drift heading
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {String(simDriftBearing).padStart(3, '0')}°{' '}
                      {bearingToCardinal(simDriftBearing)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={355}
                    step={5}
                    value={simDriftBearing}
                    onChange={(e) => onSimDriftBearingChange(Number(e.target.value))}
                    className="marine-slider w-full text-slate-400 dark:text-slate-600"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onToggleSimAutoDrift(!simAutoDrift)}
                  className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    simAutoDrift
                      ? 'bg-amber-500 text-slate-950 border-amber-500 hover:bg-amber-400'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {simAutoDrift ? (
                    <>
                      <Square className="h-3.5 w-3.5" />
                      Stop Auto-Drift
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Start Auto-Drift
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Using high-accuracy device GPS. Switch to Drift Simulator anytime to test alarms indoors.
              </p>
            )}

            {isAnchored && trackCount > 1 && (
              <button
                type="button"
                onClick={onClearTrack}
                className="w-full py-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 border border-slate-200 dark:border-slate-800 rounded cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear swing track ({trackCount} pts)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Compact Safety Footer Note (desktop) */}
      <div className="hidden lg:block shrink-0 px-5 py-2.5 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-500">
        Secondary watch aid only. Verify depth, tide, and nearby vessels.
      </div>
    </aside>
  );
}

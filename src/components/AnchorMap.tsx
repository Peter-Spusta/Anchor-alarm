import { useCallback, useEffect, useRef } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  Anchor,
  Check,
  Crosshair,
  Maximize2,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type {
  Coordinates,
  DistanceUnit,
  GpsFix,
  GpsSourceMode,
  MapTypeMode,
  WatchStatus,
} from '../types/anchor';
import {
  computeBearingDegrees,
  formatDistance,
  formatNauticalCoord,
  offsetCoordinate,
} from '../utils/geo';
import { MapCircle, MapPolyline } from './MapOverlays';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';
const DEFAULT_CENTER: Coordinates = { lat: 37.8618, lng: -122.4786 };

interface AnchorMapProps {
  boatFix: GpsFix | null;
  isAnchored: boolean;
  anchorPosition: Coordinates | null;
  radiusMeters: number;
  warningThresholdPct: number;
  trackPoints: Coordinates[];
  watchStatus: WatchStatus;
  distanceMeters: number | null;
  unit: DistanceUnit;
  mapType: MapTypeMode;
  onMapTypeChange: (mode: MapTypeMode) => void;
  gpsSource: GpsSourceMode;
  isEditingAnchor: boolean;
  onStartEditAnchor: () => void;
  onMoveAnchor: (coords: Coordinates) => void;
  onFinishEditAnchor: () => void;
  onCancelEditAnchor: () => void;
  onMoveSimulatedBoat: (coords: Coordinates) => void;
  darkMode: boolean;
}

function MapCameraController({
  boatFix,
  isAnchored,
  anchorPosition,
  radiusMeters,
  registerActions,
}: {
  boatFix: GpsFix | null;
  isAnchored: boolean;
  anchorPosition: Coordinates | null;
  radiusMeters: number;
  registerActions: (actions: {
    fitWatch: () => void;
    centerBoat: () => void;
    centerAnchor: () => void;
    zoomIn: () => void;
    zoomOut: () => void;
  }) => void;
}) {
  const map = useMap();
  const hasCenteredInitiallyRef = useRef(false);
  const wasAnchoredRef = useRef(false);

  const fitWatch = useCallback(() => {
    if (!map) return;
    if (anchorPosition && isAnchored) {
      const bounds = new google.maps.LatLngBounds();
      const pad = Math.max(radiusMeters * 1.35, 30);
      bounds.extend(offsetCoordinate(anchorPosition, pad, 0));
      bounds.extend(offsetCoordinate(anchorPosition, pad, 90));
      bounds.extend(offsetCoordinate(anchorPosition, pad, 180));
      bounds.extend(offsetCoordinate(anchorPosition, pad, 270));
      if (boatFix) {
        bounds.extend({ lat: boatFix.lat, lng: boatFix.lng });
      }
      map.fitBounds(bounds, 48);
    } else if (boatFix) {
      map.panTo({ lat: boatFix.lat, lng: boatFix.lng });
      map.setZoom(18);
    }
  }, [map, anchorPosition, isAnchored, radiusMeters, boatFix]);

  const centerBoat = useCallback(() => {
    if (!map || !boatFix) return;
    map.panTo({ lat: boatFix.lat, lng: boatFix.lng });
    if ((map.getZoom() ?? 0) < 17) map.setZoom(18);
  }, [map, boatFix]);

  const centerAnchor = useCallback(() => {
    if (!map || !anchorPosition) return;
    map.panTo({ lat: anchorPosition.lat, lng: anchorPosition.lng });
    if ((map.getZoom() ?? 0) < 17) map.setZoom(18);
  }, [map, anchorPosition]);

  const zoomIn = useCallback(() => {
    if (!map) return;
    map.setZoom(Math.min(21, (map.getZoom() ?? 17) + 1));
  }, [map]);

  const zoomOut = useCallback(() => {
    if (!map) return;
    map.setZoom(Math.max(3, (map.getZoom() ?? 17) - 1));
  }, [map]);

  useEffect(() => {
    registerActions({ fitWatch, centerBoat, centerAnchor, zoomIn, zoomOut });
  }, [registerActions, fitWatch, centerBoat, centerAnchor, zoomIn, zoomOut]);

  // Center once when first GPS fix arrives
  useEffect(() => {
    if (!map || hasCenteredInitiallyRef.current) return;
    if (isAnchored && anchorPosition) {
      hasCenteredInitiallyRef.current = true;
      fitWatch();
    } else if (boatFix) {
      hasCenteredInitiallyRef.current = true;
      map.setCenter({ lat: boatFix.lat, lng: boatFix.lng });
      map.setZoom(18);
    }
  }, [map, boatFix, isAnchored, anchorPosition, fitWatch]);

  // Auto-fit when transitioning from standby -> anchored
  useEffect(() => {
    if (isAnchored && !wasAnchoredRef.current && anchorPosition && map) {
      fitWatch();
    }
    wasAnchoredRef.current = isAnchored;
  }, [isAnchored, anchorPosition, map, fitWatch]);

  return null;
}

export function AnchorMap({
  boatFix,
  isAnchored,
  anchorPosition,
  radiusMeters,
  warningThresholdPct,
  trackPoints,
  watchStatus,
  distanceMeters,
  unit,
  mapType,
  onMapTypeChange,
  gpsSource,
  isEditingAnchor,
  onStartEditAnchor,
  onMoveAnchor,
  onFinishEditAnchor,
  onCancelEditAnchor,
  onMoveSimulatedBoat,
  darkMode,
}: AnchorMapProps) {
  const cameraActionsRef = useRef<{
    fitWatch: () => void;
    centerBoat: () => void;
    centerAnchor: () => void;
    zoomIn: () => void;
    zoomOut: () => void;
  } | null>(null);

  const registerActions = useCallback(
    (actions: {
      fitWatch: () => void;
      centerBoat: () => void;
      centerAnchor: () => void;
      zoomIn: () => void;
      zoomOut: () => void;
    }) => {
      cameraActionsRef.current = actions;
    },
    []
  );

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      if (!isEditingAnchor || !event.detail.latLng) return;
      onMoveAnchor({
        lat: event.detail.latLng.lat,
        lng: event.detail.latLng.lng,
      });
    },
    [isEditingAnchor, onMoveAnchor]
  );

  // Determine circle colors based on live watch status
  const zoneColors =
    watchStatus === 'alarm'
      ? { stroke: '#ef4444', fill: '#ef4444', opacity: 0.22 }
      : watchStatus === 'warning'
        ? { stroke: '#f59e0b', fill: '#f59e0b', opacity: 0.17 }
        : isEditingAnchor
          ? { stroke: '#06b6d4', fill: '#06b6d4', opacity: 0.18 }
          : { stroke: '#10b981', fill: '#10b981', opacity: 0.14 };

  // Compute vessel display rotation (prefer live heading, else face anchor when swinging)
  const vesselRotation = (() => {
    if (boatFix?.heading !== null && boatFix?.heading !== undefined && !Number.isNaN(boatFix.heading)) {
      return boatFix.heading;
    }
    if (boatFix && anchorPosition && isAnchored) {
      return computeBearingDegrees(boatFix, anchorPosition);
    }
    return 0;
  })();

  const rodePath: Coordinates[] =
    isAnchored && anchorPosition && boatFix
      ? [anchorPosition, { lat: boatFix.lat, lng: boatFix.lng }]
      : [];

  const displayCoord = anchorPosition && isEditingAnchor ? anchorPosition : boatFix;
  const distFmt =
    distanceMeters !== null ? formatDistance(distanceMeters, unit, 1) : null;

  if (!MAPS_API_KEY) {
    return (
      <div className="relative flex-1 h-full w-full flex items-center justify-center bg-slate-100 dark:bg-[#090F15] p-8 text-center">
        <div className="max-w-md space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Google Maps API key not configured
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Set <code className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets to display the interactive marine chart.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex-1 h-full w-full min-h-[200px] overflow-hidden bg-slate-200 dark:bg-[#090F15] ${
        isEditingAnchor ? 'cursor-crosshair' : ''
      }`}
    >
      <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={anchorPosition ?? boatFix ?? DEFAULT_CENTER}
          defaultZoom={18}
          mapTypeId={mapType}
          colorScheme={darkMode ? 'DARK' : 'LIGHT'}
          gestureHandling="greedy"
          disableDefaultUI={true}
          tilt={0}
          clickableIcons={false}
          onClick={handleMapClick}
          draggableCursor={isEditingAnchor ? 'crosshair' : undefined}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          <MapCameraController
            boatFix={boatFix}
            isAnchored={isAnchored}
            anchorPosition={anchorPosition}
            radiusMeters={radiusMeters}
            registerActions={registerActions}
          />

          {/* Swing Radius Boundary Circle */}
          {isAnchored && anchorPosition && (
            <>
              <MapCircle
                center={anchorPosition}
                radius={radiusMeters}
                strokeColor={zoneColors.stroke}
                strokeOpacity={0.95}
                strokeWeight={watchStatus === 'alarm' ? 3 : 2}
                fillColor={zoneColors.fill}
                fillOpacity={zoneColors.opacity}
                zIndex={2}
              />
              {/* 80% Inner Warning Ring */}
              <MapCircle
                center={anchorPosition}
                radius={Math.max(5, radiusMeters * warningThresholdPct)}
                strokeColor={watchStatus === 'alarm' ? '#fca5a5' : '#f59e0b'}
                strokeOpacity={0.45}
                strokeWeight={1}
                fillColor="#000000"
                fillOpacity={0}
                zIndex={1}
              />
            </>
          )}

          {/* GPS Accuracy Circle around Boat */}
          {boatFix && boatFix.accuracy > 1 && (
            <MapCircle
              center={{ lat: boatFix.lat, lng: boatFix.lng }}
              radius={Math.min(boatFix.accuracy, 150)}
              strokeColor="#38bdf8"
              strokeOpacity={0.4}
              strokeWeight={1}
              fillColor="#38bdf8"
              fillOpacity={0.08}
              zIndex={3}
            />
          )}

          {/* Boat Swing History Track */}
          {isAnchored && trackPoints.length > 1 && (
            <MapPolyline
              path={trackPoints}
              strokeColor="#38bdf8"
              strokeOpacity={0.65}
              strokeWeight={2}
              zIndex={4}
            />
          )}

          {/* Anchor Rode / Scope Line */}
          {rodePath.length === 2 && (
            <MapPolyline
              path={rodePath}
              strokeColor={
                watchStatus === 'alarm'
                  ? '#ef4444'
                  : watchStatus === 'warning'
                    ? '#f59e0b'
                    : '#e2e8f0'
              }
              strokeOpacity={0.9}
              strokeWeight={2}
              dashed={true}
              zIndex={5}
            />
          )}

          {/* Anchor Drop Point AdvancedMarker */}
          {isAnchored && anchorPosition && (
            <AdvancedMarker
              position={anchorPosition}
              draggable={isEditingAnchor}
              onClick={() => {
                if (!isEditingAnchor) onStartEditAnchor();
              }}
              onDrag={(e) => {
                if (!e.latLng) return;
                onMoveAnchor({ lat: e.latLng.lat(), lng: e.latLng.lng() });
              }}
              onDragEnd={(e) => {
                if (!e.latLng) return;
                onMoveAnchor({ lat: e.latLng.lat(), lng: e.latLng.lng() });
              }}
              title={
                isEditingAnchor
                  ? 'Drag to adjust anchor drop point'
                  : 'Anchor drop point — click to adjust'
              }
              zIndex={30}
            >
              <div className="relative flex items-center justify-center -translate-y-0 select-none">
                {isEditingAnchor && (
                  <span
                    aria-hidden="true"
                    className="absolute h-12 w-12 rounded-full border-2 border-dashed border-cyan-400 bg-cyan-500/15"
                  />
                )}
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-lg transition-transform ${
                    isEditingAnchor
                      ? 'bg-cyan-500 border-white text-slate-950 scale-110 cursor-grab active:cursor-grabbing'
                      : watchStatus === 'alarm'
                        ? 'bg-red-600 border-white text-white cursor-pointer'
                        : 'bg-[#0B1117] border-amber-400 text-amber-400 cursor-pointer hover:scale-105'
                  }`}
                >
                  <Anchor className="h-4 w-4" strokeWidth={2.5} />
                </div>
              </div>
            </AdvancedMarker>
          )}

          {/* Vessel Position AdvancedMarker */}
          {boatFix && (
            <AdvancedMarker
              position={{ lat: boatFix.lat, lng: boatFix.lng }}
              draggable={gpsSource === 'simulator'}
              onDrag={(e) => {
                if (!e.latLng) return;
                onMoveSimulatedBoat({ lat: e.latLng.lat(), lng: e.latLng.lng() });
              }}
              onDragEnd={(e) => {
                if (!e.latLng) return;
                onMoveSimulatedBoat({ lat: e.latLng.lat(), lng: e.latLng.lng() });
              }}
              title={
                gpsSource === 'simulator'
                  ? 'Drag vessel to simulate drift'
                  : 'Current vessel GPS position'
              }
              zIndex={40}
            >
              <div
                className={`relative flex items-center justify-center select-none ${
                  gpsSource === 'simulator' ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                <svg
                  width="34"
                  height="34"
                  viewBox="0 0 36 36"
                  style={{ transform: `rotate(${vesselRotation}deg)` }}
                  className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]"
                  aria-label="Vessel marker"
                >
                  {/* Crisp boat hull silhouette pointing North (0 deg) */}
                  <path
                    d="M18 3 C23 10 25.5 18 25 30 L18 27 L11 30 C10.5 18 13 10 18 3 Z"
                    fill={
                      watchStatus === 'alarm'
                        ? '#ef4444'
                        : watchStatus === 'warning'
                          ? '#f59e0b'
                          : '#38bdf8'
                    }
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle cx="18" cy="17" r="2.2" fill="#0B1117" />
                </svg>
                {distFmt && isAnchored && (
                  <span className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#0B1117]/90 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white border border-white/15 rounded">
                    {distFmt.value} {distFmt.unitLabel}
                  </span>
                )}
              </div>
            </AdvancedMarker>
          )}
        </GoogleMap>
      </APIProvider>

      {/* Alarm Frame Perimeter Border (high-visibility non-blocking alert cue) */}
      {watchStatus === 'alarm' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 border-4 border-red-500 animate-alarm-pulse z-10"
        />
      )}

      {/* Top-Left Minimal Chart Telemetry & Layer Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 bg-white/95 dark:bg-[#0B1117]/92 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-md shadow-sm">
          {displayCoord ? (
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
              <span>{formatNauticalCoord(displayCoord.lat, 'lat')}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{formatNauticalCoord(displayCoord.lng, 'lng')}</span>
            </div>
          ) : (
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Acquiring GPS fix...
            </span>
          )}
          <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <div className="flex items-center gap-0.5" role="group" aria-label="Chart layer">
            {(['hybrid', 'satellite', 'roadmap'] as MapTypeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onMapTypeChange(mode)}
                className={`px-2 py-0.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mapType === mode
                    ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'roadmap' ? 'Chart' : mode === 'hybrid' ? 'Hybrid' : 'Satellite'}
              </button>
            ))}
          </div>
        </div>

        {/* Active Anchor Correction Overlay Bar */}
        {isEditingAnchor && (
          <div className="pointer-events-auto flex items-center gap-2 bg-[#0B1117]/95 text-white border border-cyan-500 px-3 py-1.5 rounded-md shadow-md">
            <Crosshair className="h-4 w-4 text-cyan-400 shrink-0" />
            <span className="text-xs font-medium whitespace-nowrap">
              Tap chart or drag anchor pin
            </span>
            <button
              type="button"
              onClick={onCancelEditAnchor}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 rounded cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              onClick={onFinishEditAnchor}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 rounded cursor-pointer whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        )}
      </div>

      {/* Simulator Drag Hint */}
      {gpsSource === 'simulator' && !isEditingAnchor && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 bg-[#0B1117]/90 border border-slate-700 px-2.5 py-1 rounded text-xs text-slate-300">
          Simulator active · Drag boat icon to test drift alarm
        </div>
      )}

      {/* Bottom-Right Map Camera Controls */}
      <div className="absolute bottom-4 right-3 z-20 flex flex-col gap-1.5">
        <div className="flex flex-col bg-white/95 dark:bg-[#0B1117]/92 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => cameraActionsRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-10 w-10 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border-b border-slate-200 dark:border-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => cameraActionsRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-10 w-10 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col bg-white/95 dark:bg-[#0B1117]/92 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden shadow-sm">
          {isAnchored && (
            <>
              <button
                type="button"
                onClick={() => cameraActionsRef.current?.fitWatch()}
                aria-label="Fit swing radius"
                title="Fit watch circle"
                className="flex h-10 w-10 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border-b border-slate-200 dark:border-slate-800 cursor-pointer"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => cameraActionsRef.current?.centerAnchor()}
                aria-label="Center on anchor"
                title="Center on anchor"
                className="flex h-10 w-10 items-center justify-center text-amber-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border-b border-slate-200 dark:border-slate-800 cursor-pointer"
              >
                <Anchor className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => cameraActionsRef.current?.centerBoat()}
            aria-label="Center on vessel"
            title="Center on vessel"
            className="flex h-10 w-10 items-center justify-center text-cyan-600 dark:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Navigation className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

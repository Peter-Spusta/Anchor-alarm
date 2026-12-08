export interface Coordinates {
  lat: number;
  lng: number;
}

export interface GpsFix extends Coordinates {
  accuracy: number; // meters
  heading: number | null; // degrees true (0-360)
  speed: number | null; // m/s
  timestamp: number; // ms epoch
}

export type DistanceUnit = 'm' | 'ft';

export type AlarmTone = 'klaxon' | 'siren' | 'pulse';

export type WatchStatus = 'standby' | 'holding' | 'warning' | 'alarm';

export type MapTypeMode = 'hybrid' | 'satellite' | 'roadmap';

export type GpsSourceMode = 'live' | 'simulator';

export type AppView = 'watch' | 'scope' | 'log';

export interface WatchLogEntry {
  id: string;
  timestamp: number;
  type:
    | 'drop'
    | 'weigh'
    | 'move'
    | 'radius'
    | 'warning'
    | 'alarm'
    | 'silence'
    | 'snooze'
    | 'gps';
  message: string;
  distanceMeters: number | null;
  coords: Coordinates | null;
}

export interface AlarmSettings {
  unit: DistanceUnit;
  tone: AlarmTone;
  volume: number; // 0.1 to 1.0
  vibrate: boolean;
  driftDelaySeconds: number; // 0, 5, 10, 15
  warningThresholdPct: number; // default 0.8 (80%)
  maxAccuracyFilterMeters: number; // ignore fixes worse than this when anchored (0 = off)
  wakeLockEnabled: boolean;
  mapType: MapTypeMode;
  darkMode: boolean;
}

export interface AnchorSessionState {
  isAnchored: boolean;
  anchorPosition: Coordinates | null;
  radiusMeters: number;
  droppedAt: number | null;
  maxDriftMeters: number;
  trackPoints: Coordinates[];
  logs: WatchLogEntry[];
}

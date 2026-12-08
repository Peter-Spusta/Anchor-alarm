import { Download, Trash2 } from 'lucide-react';
import type { DistanceUnit, WatchLogEntry } from '../types/anchor';
import {
  exportLogsToCsv,
  formatClockTime,
  formatDistance,
  formatNauticalCoord,
} from '../utils/geo';

interface WatchLogViewProps {
  logs: WatchLogEntry[];
  unit: DistanceUnit;
  onClearLogs: () => void;
}

const TYPE_LABELS: Record<WatchLogEntry['type'], { label: string; color: string }> = {
  drop: { label: 'Dropped', color: 'text-emerald-600 dark:text-emerald-400' },
  weigh: { label: 'Weighed', color: 'text-slate-600 dark:text-slate-300' },
  move: { label: 'Adjusted', color: 'text-cyan-600 dark:text-cyan-400' },
  radius: { label: 'Radius', color: 'text-slate-600 dark:text-slate-300' },
  warning: { label: 'Warning', color: 'text-amber-600 dark:text-amber-400' },
  alarm: { label: 'Alarm', color: 'text-red-600 dark:text-red-400' },
  silence: { label: 'Silenced', color: 'text-slate-600 dark:text-slate-400' },
  snooze: { label: 'Snoozed', color: 'text-amber-600 dark:text-amber-400' },
  gps: { label: 'GPS', color: 'text-slate-500 dark:text-slate-400' },
};

export function WatchLogView({ logs, unit, onClearLogs }: WatchLogViewProps) {
  return (
    <aside className="w-full lg:w-[360px] shrink-0 flex flex-col bg-white dark:bg-[#101720] border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 max-h-[46dvh] lg:max-h-none lg:h-full min-h-0 overflow-hidden pb-[env(safe-area-inset-bottom)]">
      <div className="shrink-0 flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Watch Log
          </h1>
          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {logs.length} {logs.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={() => exportLogsToCsv(logs, unit)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={onClearLogs}
            aria-label="Clear watch log"
            className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {logs.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-1">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No events yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Drop the anchor to begin recording position and alert events.
            </p>
          </div>
        ) : (
          logs.map((entry) => {
            const meta = TYPE_LABELS[entry.type];
            const dist =
              entry.distanceMeters !== null
                ? formatDistance(entry.distanceMeters, unit, 1)
                : null;
            return (
              <div
                key={entry.id}
                className="px-5 py-3 space-y-1 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${meta.color}`}>
                      {meta.label}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatClockTime(entry.timestamp)}
                    </span>
                  </div>
                  {dist && (
                    <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {dist.value} {dist.unitLabel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-snug">
                  {entry.message}
                </p>
                {entry.coords && (
                  <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-500">
                    {formatNauticalCoord(entry.coords.lat, 'lat')} ·{' '}
                    {formatNauticalCoord(entry.coords.lng, 'lng')}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

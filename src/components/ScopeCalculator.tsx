import { useState } from 'react';
import { Check } from 'lucide-react';
import type { DistanceUnit } from '../types/anchor';
import { displayToMeters, formatDistance } from '../utils/geo';

interface ScopeCalculatorProps {
  unit: DistanceUnit;
  currentRadiusMeters: number;
  onApplyRadius: (meters: number) => void;
}

export function ScopeCalculator({
  unit,
  currentRadiusMeters,
  onApplyRadius,
}: ScopeCalculatorProps) {
  const [depth, setDepth] = useState<number>(unit === 'ft' ? 20 : 6);
  const [tideRise, setTideRise] = useState<number>(unit === 'ft' ? 6 : 1.8);
  const [bowHeight, setBowHeight] = useState<number>(unit === 'ft' ? 5 : 1.5);
  const [vesselLength, setVesselLength] = useState<number>(unit === 'ft' ? 36 : 11);
  const [gpsOffset, setGpsOffset] = useState<number>(unit === 'ft' ? 24 : 7.5);
  const [scopeRatio, setScopeRatio] = useState<number>(5);
  const [safetyBuffer, setSafetyBuffer] = useState<number>(unit === 'ft' ? 25 : 8);
  const [applied, setApplied] = useState(false);

  const totalVertical = Math.max(0.5, depth + tideRise + bowHeight);
  const rodeLength = totalVertical * scopeRatio;
  const horizontalRode = Math.sqrt(
    Math.max(0, rodeLength * rodeLength - totalVertical * totalVertical)
  );
  const recommendedDisplay = horizontalRode + gpsOffset + safetyBuffer;
  const fullSwingClearance = horizontalRode + vesselLength;
  const recommendedMeters = displayToMeters(recommendedDisplay, unit);
  const currentFmt = formatDistance(currentRadiusMeters, unit, 0);

  const handleApply = () => {
    onApplyRadius(Math.round(recommendedMeters));
    setApplied(true);
    window.setTimeout(() => setApplied(false), 1800);
  };

  return (
    <aside className="w-full lg:w-[360px] shrink-0 flex flex-col bg-white dark:bg-[#101720] border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 max-h-[48dvh] lg:max-h-none lg:h-full min-h-0 overflow-y-auto px-4 py-3.5 lg:px-5 lg:py-4 space-y-4 pb-[env(safe-area-inset-bottom)]">
      <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-3">
        <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Scope Calculator
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Estimate rode payout and GPS swing radius while keeping the chart in view.
        </p>
      </div>

      {/* Output Summary */}
      <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-baseline justify-between">
          <div className="flex items-baseline">
            <span className="font-mono text-4xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
              {Math.round(recommendedDisplay)}
            </span>
            <span className="ml-1.5 font-mono text-sm text-slate-500 dark:text-slate-400">
              {unit}
            </span>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Active: {currentFmt.value} {unit}
          </span>
        </div>

        <dl className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Rode</dt>
            <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {rodeLength.toFixed(0)} {unit}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Reach</dt>
            <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {horizontalRode.toFixed(0)} {unit}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Stern swing</dt>
            <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {fullSwingClearance.toFixed(0)} {unit}
            </dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={handleApply}
          className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors cursor-pointer"
        >
          {applied ? (
            <>
              <Check className="h-4 w-4" />
              Applied to Watch
            </>
          ) : (
            `Apply ${Math.round(recommendedDisplay)} ${unit} Radius`
          )}
        </button>
      </div>

      {/* Scope Ratio Buttons */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600 dark:text-slate-400">Scope ratio</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {scopeRatio}:1
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[3, 5, 7, 10].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setScopeRatio(r)}
              className={`py-1.5 font-mono text-xs font-medium rounded border transition-colors cursor-pointer ${
                scopeRatio === r
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/60'
                  : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              }`}
            >
              {r}:1
            </button>
          ))}
        </div>
      </div>

      {/* Compact Numeric Inputs */}
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Depth ({unit})
          </span>
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={depth}
            onChange={(e) => setDepth(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Tide rise ({unit})
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={tideRise}
            onChange={(e) => setTideRise(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Bow height ({unit})
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={bowHeight}
            onChange={(e) => setBowHeight(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Boat LOA ({unit})
          </span>
          <input
            type="number"
            min={2}
            step={1}
            value={vesselLength}
            onChange={(e) => setVesselLength(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Bow to GPS ({unit})
          </span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={gpsOffset}
            onChange={(e) => setGpsOffset(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            GPS margin ({unit})
          </span>
          <input
            type="number"
            min={0}
            step={1}
            value={safetyBuffer}
            onChange={(e) => setSafetyBuffer(Math.max(0, Number(e.target.value)))}
            className="w-full h-9 px-2.5 font-mono text-sm tabular-nums bg-slate-50 dark:bg-[#0B1117] border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
          />
        </label>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        3:1 lunch · 5:1 all-chain · 7:1 rope/chain · 10:1 storm.
      </p>
    </aside>
  );
}

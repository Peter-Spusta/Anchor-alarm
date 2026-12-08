/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BellOff, Volume2 } from 'lucide-react';
import { AnchorMap } from './components/AnchorMap';
import { ScopeCalculator } from './components/ScopeCalculator';
import { WatchLogView } from './components/WatchLogView';
import { WatchSidebar } from './components/WatchSidebar';
import { useAnchorWatch } from './hooks/useAnchorWatch';
import type { AppView } from './types/anchor';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('watch');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const watch = useAnchorWatch();

  // Listen for Maps JavaScript API quota exhaustion events (dispatched from main.tsx)
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const anyAlarmActive = watch.isAlarmSounding || watch.isTestAlarming;

  return (
    <div className="flex flex-col h-dvh w-full overflow-hidden bg-slate-50 dark:bg-[#0B1117] text-slate-900 dark:text-slate-100">
      {/* Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-3 py-2 text-xs text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="h-[48px] lg:h-[52px] shrink-0 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8 px-3 lg:px-6 bg-white dark:bg-[#0B1117] border-b border-slate-200 dark:border-slate-800 z-30">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('watch')}
          className="text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Kedge
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-3.5 sm:gap-6 text-xs sm:text-sm font-medium"
        >
          {(
            [
              { id: 'watch', label: 'Watch' },
              { id: 'scope', label: 'Scope' },
              { id: 'log', label: 'Log' },
            ] as { id: AppView; label: string }[]
          ).map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`relative py-3 lg:py-3.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary top-bar action */}
        <div className="flex items-center shrink-0">
          {anyAlarmActive ? (
            <button
              type="button"
              onClick={() => watch.silenceAlarm(0)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer animate-alarm-pulse"
            >
              <BellOff className="h-3.5 w-3.5" />
              <span>Silence</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={watch.toggleTestAlarm}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Test Alarm</span>
              <span className="sm:hidden">Test</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area — Map stays permanently mounted and visible */}
      <div className="flex-1 min-h-0 flex flex-col-reverse lg:flex-row">
        {activeView === 'watch' && (
          <WatchSidebar
            settings={watch.settings}
            onUpdateSettings={watch.updateSettings}
            isAnchored={watch.session.isAnchored}
            anchorPosition={watch.session.anchorPosition}
            radiusMeters={watch.session.radiusMeters}
            maxDriftMeters={watch.session.maxDriftMeters}
            trackCount={watch.session.trackPoints.length}
            gpsSource={watch.gpsSource}
            onSwitchGpsSource={watch.switchGpsSource}
            gpsError={watch.gpsError}
            gpsAcquiring={watch.gpsAcquiring}
            boatFix={watch.boatFix}
            distanceMeters={watch.distanceMeters}
            bearingToAnchor={watch.bearingToAnchor}
            ratioPct={watch.ratioPct}
            watchStatus={watch.watchStatus}
            elapsedMs={watch.elapsedMs}
            secondsOutside={watch.secondsOutside}
            isAlarmSounding={watch.isAlarmSounding}
            isTestAlarming={watch.isTestAlarming}
            isSnoozed={watch.isSnoozed}
            snoozeRemainingSec={watch.snoozeRemainingSec}
            wakeLockActive={watch.wakeLockActive}
            isEditingAnchor={watch.isEditingAnchor}
            onStartEditAnchor={watch.startEditingAnchor}
            onFinishEditAnchor={watch.finishEditingAnchor}
            onCancelEditAnchor={watch.cancelEditingAnchor}
            onNudgeAnchor={watch.nudgeAnchor}
            onOffsetAnchorFromBoat={watch.offsetAnchorFromBoat}
            onCenterAnchorOnBoat={watch.centerAnchorOnBoat}
            onDropAnchor={watch.dropAnchor}
            onWeighAnchor={watch.weighAnchor}
            onRadiusChange={watch.setRadiusMeters}
            onSilenceAlarm={watch.silenceAlarm}
            onToggleTestAlarm={watch.toggleTestAlarm}
            simAutoDrift={watch.simAutoDrift}
            onToggleSimAutoDrift={watch.setSimAutoDrift}
            simDriftBearing={watch.simDriftBearing}
            onSimDriftBearingChange={watch.setSimDriftBearing}
            onClearTrack={watch.clearTrack}
          />
        )}

        {activeView === 'scope' && (
          <ScopeCalculator
            unit={watch.settings.unit}
            currentRadiusMeters={watch.session.radiusMeters}
            onApplyRadius={(meters) => {
              watch.setRadiusMeters(meters, true);
              setActiveView('watch');
            }}
          />
        )}

        {activeView === 'log' && (
          <WatchLogView
            logs={watch.session.logs}
            unit={watch.settings.unit}
            onClearLogs={watch.clearLogs}
          />
        )}

        <div className="flex-1 min-h-[34dvh] lg:min-h-0 lg:h-full flex">
          <AnchorMap
            boatFix={watch.boatFix}
            isAnchored={watch.session.isAnchored}
            anchorPosition={watch.session.anchorPosition}
            radiusMeters={watch.session.radiusMeters}
            warningThresholdPct={watch.settings.warningThresholdPct}
            trackPoints={watch.session.trackPoints}
            watchStatus={watch.watchStatus}
            distanceMeters={watch.distanceMeters}
            unit={watch.settings.unit}
            mapType={watch.settings.mapType}
            onMapTypeChange={(mapType) => watch.updateSettings({ mapType })}
            gpsSource={watch.gpsSource}
            isEditingAnchor={watch.isEditingAnchor}
            onStartEditAnchor={() => {
              setActiveView('watch');
              watch.startEditingAnchor();
            }}
            onMoveAnchor={(coords) => watch.moveAnchorTo(coords)}
            onFinishEditAnchor={watch.finishEditingAnchor}
            onCancelEditAnchor={watch.cancelEditingAnchor}
            onMoveSimulatedBoat={watch.moveSimulatedBoat}
            darkMode={watch.settings.darkMode}
          />
        </div>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, TrendingDown, TrendingUp } from 'lucide-react';
import {
  computeStats,
  computeWeeklyAggregates,
  filterLogsByRange,
} from '../lib/analytics';
import type { ClientGoals, DailyLog, TimeRange } from '../types';

interface AnalyticsViewProps {
  logs: DailyLog[];
  goals: ClientGoals | null;
  isCoachView?: boolean;
  onJumpToSetGoals?: () => void;
}

const TIME_RANGES: { key: TimeRange; label: string }[] = [
  { key: 'all', label: 'All Time' },
  { key: '30d', label: 'Last 30d' },
  { key: '14d', label: 'Last 14d' },
  { key: '7d', label: 'Last 7d' },
];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  logs,
  goals,
  isCoachView = false,
  onJumpToSetGoals,
}) => {
  const [range, setRange] = useState<TimeRange>('all');

  const filteredLogs = useMemo(() => filterLogsByRange(logs, range), [logs, range]);
  const stats = useMemo(() => computeStats(filteredLogs, goals), [filteredLogs, goals]);
  const weeklyRows = useMemo(() => computeWeeklyAggregates(filteredLogs), [filteredLogs]);

  const customHabitName = goals?.customHabitName?.trim() || '';

  const benchmarks = useMemo(() => {
    if (!goals) return [];

    const items: {
      id: string;
      title: string;
      cadence: string;
      currentLabel: string;
      targetLabel: string;
      pct: number;
      footnote: string;
    }[] = [
      {
        id: 'protein',
        title: 'Protein Intake',
        cadence: 'Daily (7 days/wk)',
        currentLabel: `${stats.avgProtein.toFixed(1)} g`,
        targetLabel: `${goals.proteinTargetG} g`,
        pct: goals.proteinTargetG > 0 ? Math.round((stats.avgProtein / goals.proteinTargetG) * 1000) / 10 : 0,
        footnote: `${stats.proteinDaysHit} of ${stats.daysLogged} days hit ${goals.proteinTargetG}g+ goal`,
      },
      {
        id: 'gym',
        title: 'Gym Workouts',
        cadence: `${goals.gymTargetPerWeek} days / week`,
        currentLabel: `${stats.gymRatePerWk.toFixed(1)} days/wk`,
        targetLabel: `${goals.gymTargetPerWeek} days/wk`,
        pct:
          goals.gymTargetPerWeek > 0
            ? Math.round((stats.gymRatePerWk / goals.gymTargetPerWeek) * 1000) / 10
            : 100,
        footnote: `${stats.gymCount} gym sessions logged across ${stats.daysLogged} days`,
      },
      {
        id: 'cardio',
        title: 'Cardio (20–30m)',
        cadence: `${goals.cardioTargetPerWeek} days / week`,
        currentLabel: `${stats.cardioRatePerWk.toFixed(1)} days/wk`,
        targetLabel: `${goals.cardioTargetPerWeek} days/wk`,
        pct:
          goals.cardioTargetPerWeek > 0
            ? Math.round((stats.cardioRatePerWk / goals.cardioTargetPerWeek) * 1000) / 10
            : 100,
        footnote: `${stats.cardioCount} cardio sessions logged across ${stats.daysLogged} days`,
      },
    ];

    if (customHabitName && goals.customHabitTargetPerWeek > 0) {
      items.push({
        id: 'custom',
        title: customHabitName,
        cadence: `${goals.customHabitTargetPerWeek} days / week`,
        currentLabel: `${stats.customRatePerWk.toFixed(1)} days/wk`,
        targetLabel: `${goals.customHabitTargetPerWeek} days/wk`,
        pct: Math.round((stats.customRatePerWk / goals.customHabitTargetPerWeek) * 1000) / 10,
        footnote: `${stats.customCount} sessions logged across ${stats.daysLogged} days`,
      });
    }

    items.push(
      {
        id: 'impulse',
        title: 'Impulse Control',
        cadence: `Daily (${goals.impulseTargetPerWeek} days/wk)`,
        currentLabel: `${stats.impulseRatePerWk.toFixed(1)} days/wk`,
        targetLabel: `${goals.impulseTargetPerWeek} days/wk`,
        pct:
          goals.impulseTargetPerWeek > 0
            ? Math.round((stats.impulseRatePerWk / goals.impulseTargetPerWeek) * 1000) / 10
            : 100,
        footnote: `${stats.impulseCount} of ${stats.daysLogged} days controlled`,
      },
      {
        id: 'sleep',
        title: 'Sleep Duration',
        cadence: 'Daily (7 days/wk)',
        currentLabel: `${stats.avgSleep.toFixed(1)} hrs`,
        targetLabel: `${goals.sleepTargetHrs.toFixed(1)} hrs`,
        pct:
          goals.sleepTargetHrs > 0
            ? Math.round((stats.avgSleep / goals.sleepTargetHrs) * 1000) / 10
            : 0,
        footnote:
          stats.avgSleep >= goals.sleepTargetHrs
            ? 'Restorative sleep baseline is solid'
            : 'Aim for earlier wind-down to reach sleep goal',
      }
    );

    return items;
  }, [goals, stats, customHabitName]);

  const onTargetCount = benchmarks.filter((b) => b.pct >= 90).length;

  return (
    <div className="space-y-6">
      {/* Hero Banner with Time Range Selector */}
      <section className="rounded-2xl bg-[#17593B] p-5 sm:p-6 text-white">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Habit &amp; Fitness Analytics
            </h2>
            <p className="mt-1 text-sm text-[#CBE6D6]">
              Live averages &amp; pacing benchmarks against your coach-assigned daily and weekly goals.
            </p>
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#11442D] p-1 lg:w-auto">
            {TIME_RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  range === item.key
                    ? 'bg-white text-[#17593B]'
                    : 'text-[#CBE6D6] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Coach Notes / Pending Goals Banner */}
      {goals ? (
        goals.coachNotes ? (
          <section className="rounded-2xl bg-white border border-[#D4E4DA] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#17593B]">
              <span>Coach Directives · Assigned by {goals.updatedByCoachName}</span>
              {goals.targetWeightKg > 0 && (
                <span className="font-mono text-[#304439]">
                  Target Weight: {goals.targetWeightKg.toFixed(1)} kg
                  {goals.targetWaistIn > 0 ? ` · Target Waist: ${goals.targetWaistIn.toFixed(1)} in` : ''}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-[#24382D] leading-relaxed">{goals.coachNotes}</p>
          </section>
        ) : null
      ) : (
        <section className="rounded-2xl bg-white border border-[#D4E4DA] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF7F1] text-[#17593B]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#111D17]">
                {isCoachView
                  ? 'Goals have not been assigned to this client yet'
                  : 'Waiting for Coach to assign your custom goals'}
              </h3>
              <p className="mt-0.5 text-xs text-[#54675D]">
                Only your coach can configure daily protein, workout frequency, sleep, and target
                weight benchmarks. Your daily logs are already live and ready for review.
              </p>
            </div>
          </div>
          {isCoachView && onJumpToSetGoals && (
            <button
              type="button"
              onClick={onJumpToSetGoals}
              className="min-h-[42px] shrink-0 rounded-xl bg-[#17593B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124830] transition-colors"
            >
              Set Client Goals
            </button>
          )}
        </section>
      )}

      {/* Mint KPI Grid */}
      <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        <MintMetricCard
          label="Avg Daily Protein"
          value={`${Math.round(stats.avgProtein)} g`}
          subtext={goals ? `Target ${goals.proteinTargetG} g/day` : 'No coach target yet'}
        />
        <MintMetricCard
          label="Gym Adherence"
          value={`${stats.gymPct.toFixed(1)}%`}
          subtext={`${stats.gymCount} / ${stats.daysLogged} days`}
        />
        <MintMetricCard
          label="Cardio Adherence"
          value={`${stats.cardioPct.toFixed(1)}%`}
          subtext={`${stats.cardioCount} / ${stats.daysLogged} days`}
        />
        {customHabitName && (
          <MintMetricCard
            label={`${customHabitName}`}
            value={`${stats.customPct.toFixed(1)}%`}
            subtext={`${stats.customCount} / ${stats.daysLogged} days`}
          />
        )}
        <MintMetricCard
          label="Impulse Control"
          value={`${stats.impulsePct.toFixed(1)}%`}
          subtext={`${stats.impulseCount} / ${stats.daysLogged} days`}
        />
        <MintMetricCard
          label="Avg Daily Sleep"
          value={`${stats.avgSleep.toFixed(1)} hrs`}
          subtext={goals ? `Target ${goals.sleepTargetHrs.toFixed(1)} hrs` : 'Per logged night'}
        />
        <MintMetricCard
          label="Days Logged"
          value={`${stats.daysLogged} ${stats.daysLogged === 1 ? 'Day' : 'Days'}`}
          subtext="Recorded entries"
        />
        <MintMetricCard
          label="Tracking Streak"
          value={`${stats.streak} ${stats.streak === 1 ? 'Day' : 'Days'}`}
          subtext="Consecutive days"
        />
      </section>

      {/* Weight Delta Strip */}
      <section className="grid grid-cols-2 gap-3.5 rounded-2xl bg-white border border-[#DCE7E0] p-4 sm:p-5">
        <div>
          <p className="text-xs font-medium text-[#60756A]">Weight Change</p>
          <div className="mt-1.5 flex items-center gap-1.5">
            {stats.weightChange !== null && stats.weightChange !== 0 ? (
              stats.weightChange > 0 ? (
                <TrendingUp className="h-4 w-4 text-[#B45309]" />
              ) : (
                <TrendingDown className="h-4 w-4 text-[#17593B]" />
              )
            ) : null}
            <span className="font-mono text-xl sm:text-2xl font-bold text-[#111D17]">
              {stats.weightChange === null
                ? '—'
                : `${stats.weightChange > 0 ? '+' : ''}${stats.weightChange.toFixed(1)} kg`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#60756A]">Net delta in range</p>
        </div>
        <div className="border-l border-[#EBF2EE] pl-4">
          <p className="text-xs font-medium text-[#60756A]">Average Weight</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#111D17]">
            {stats.avgWeight === null ? '—' : `${stats.avgWeight.toFixed(1)} kg`}
          </p>
          <p className="mt-0.5 text-xs text-[#60756A]">Across weighed days</p>
        </div>
      </section>

      {/* Habit Target Benchmarks & Pacing */}
      {goals && (
        <section className="rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EBF2EE]">
            <h3 className="text-lg font-bold text-[#111D17]">Habit Target Benchmarks &amp; Pacing</h3>
            <p className="mt-1 text-xs text-[#60756A] leading-relaxed">
              {goals.proteinTargetG}g Protein/day · {goals.gymTargetPerWeek}x Gym/wk ·{' '}
              {goals.cardioTargetPerWeek}x Cardio/wk
              {customHabitName ? ` · ${goals.customHabitTargetPerWeek}x ${customHabitName}/wk` : ''} ·{' '}
              {goals.impulseTargetPerWeek}x Impulse/wk · {goals.sleepTargetHrs.toFixed(1)} hrs Sleep/day
            </p>
            <p className="mt-1.5 text-xs font-semibold text-[#17593B]">
              {onTargetCount} of {benchmarks.length} on target
            </p>
          </div>

          <div className="divide-y divide-[#EDF3EF]">
            {benchmarks.map((item) => {
              const isExceeding = item.pct >= 100;
              const isOnTrack = item.pct >= 85 && item.pct < 100;
              const statusLabel = isExceeding
                ? 'Exceeding Target'
                : isOnTrack
                  ? 'On Track'
                  : 'Needs Focus';
              const isPositive = isExceeding || isOnTrack;
              const barWidth = Math.min(100, Math.max(4, item.pct));

              return (
                <div key={item.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#111D17]">{item.title}</h4>
                      <p className="text-xs text-[#60756A]">{item.cadence}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        isPositive
                          ? 'bg-[#1D7A4C] text-white'
                          : 'bg-[#D6455D] text-white'
                      }`}
                    >
                      {isPositive ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                      {statusLabel}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono text-[#304439]">
                    <span>Current: {item.currentLabel}</span>
                    <span>Target: {item.targetLabel}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 rounded-full bg-[#E9F0EC] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isPositive ? 'bg-[#1D7A4C]' : 'bg-[#D6455D]'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-xs font-semibold text-[#111D17]">
                      {item.pct.toFixed(1)}%
                    </span>
                  </div>

                  <p className="text-xs text-[#60756A]">{item.footnote}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Weekly Aggregated Performance Table */}
      <section className="rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
        <div className="px-5 py-4">
          <h3 className="text-lg font-bold text-[#111D17]">Weekly Aggregated Performance</h3>
        </div>
        {weeklyRows.length === 0 ? (
          <div className="px-5 pb-6 text-sm text-[#60756A]">
            Weekly summary rows will appear once daily logs are recorded.
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#17593B] text-white text-xs font-semibold">
                  <th className="px-5 py-3.5">Period</th>
                  <th className="px-4 py-3.5 text-right">Days Logged</th>
                  <th className="px-4 py-3.5 text-right">Avg Protein</th>
                  <th className="px-4 py-3.5 text-right">Gym</th>
                  <th className="px-4 py-3.5 text-right">Cardio</th>
                  <th className="px-4 py-3.5 text-right">Impulse</th>
                  <th className="px-4 py-3.5 text-right">Avg Sleep</th>
                  <th className="px-5 py-3.5 text-right">Avg Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3EF]">
                {weeklyRows.map((row) => (
                  <tr key={row.label} className="hover:bg-[#F8FBF9]">
                    <td className="px-5 py-3.5 font-medium text-[#111D17] whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.daysLogged}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.avgProtein} g
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.gymCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.cardioCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.impulseCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#304439]">
                      {row.avgSleep.toFixed(1)} h
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[#304439]">
                      {row.avgWeight !== null ? `${row.avgWeight.toFixed(1)} kg` : '—'}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#EAF4EE] font-semibold text-[#111D17]">
                  <td className="px-5 py-3.5">Overall / Cumulative</td>
                  <td className="px-4 py-3.5 text-right font-mono">{stats.daysLogged}</td>
                  <td className="px-4 py-3.5 text-right font-mono">{Math.round(stats.avgProtein)} g</td>
                  <td className="px-4 py-3.5 text-right font-mono">{stats.gymCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono">{stats.cardioCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono">{stats.impulseCount}</td>
                  <td className="px-4 py-3.5 text-right font-mono">{stats.avgSleep.toFixed(1)} h</td>
                  <td className="px-5 py-3.5 text-right font-mono">
                    {stats.avgWeight !== null ? `${stats.avgWeight.toFixed(1)} kg` : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

const MintMetricCard: React.FC<{ label: string; value: string; subtext: string }> = ({
  label,
  value,
  subtext,
}) => (
  <div className="rounded-2xl bg-[#EEF7F1] border border-[#D4E6DB] p-4">
    <p className="text-xs font-semibold text-[#17593B] truncate">{label}</p>
    <p className="mt-2 font-mono text-2xl font-bold text-[#111D17] tracking-tight">{value}</p>
    <p className="mt-1 text-xs text-[#54675D] truncate">{subtext}</p>
  </div>
);

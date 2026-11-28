import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  computeMeasurementSummary,
  computeStats,
  exportDailyLogsCsv,
  exportMeasurementsCsv,
  formatShortDate,
  formatWeekdayShort,
  getTodayISO,
} from '../lib/analytics';
import { addBodyMeasurement } from '../lib/firestoreService';
import type { BodyMeasurement, ClientGoals, ClientProfile, DailyLog } from '../types';

interface DashboardViewProps {
  profile: ClientProfile;
  goals: ClientGoals | null;
  logs: DailyLog[];
  measurements: BodyMeasurement[];
  canAddMeasurement?: boolean;
}

type HistoryFilter = 'all' | 'gym' | 'cardio' | 'protein' | 'impulse';

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  goals,
  logs,
  measurements,
  canAddMeasurement = true,
}) => {
  const stats = useMemo(() => computeStats(logs, goals), [logs, goals]);
  const measSummary = useMemo(() => computeMeasurementSummary(measurements), [measurements]);

  const [showProtocol, setShowProtocol] = useState(false);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const proteinTarget = goals?.proteinTargetG ?? 100;
  const sleepTarget = goals?.sleepTargetHrs ?? 8.0;
  const customHabitName = goals?.customHabitName?.trim() || '';

  // Chart datasets (chronological)
  const chronologicalLogs = useMemo(
    () => [...logs].sort((a, b) => a.date.localeCompare(b.date)),
    [logs]
  );

  const proteinChartData = useMemo(
    () =>
      chronologicalLogs.map((l) => ({
        dateLabel: formatShortDate(l.date),
        protein: l.proteinG,
      })),
    [chronologicalLogs]
  );

  const weightChartData = useMemo(
    () =>
      chronologicalLogs
        .filter((l) => l.bodyWeightKg > 0)
        .map((l) => ({
          dateLabel: formatShortDate(l.date),
          weight: l.bodyWeightKg,
        })),
    [chronologicalLogs]
  );

  const weightDomain = useMemo<[number, number]>(() => {
    if (weightChartData.length === 0) return [60, 100];
    const vals = weightChartData.map((d) => d.weight);
    const min = Math.floor(Math.min(...vals) - 1);
    const max = Math.ceil(Math.max(...vals) + 1);
    return [min, max === min ? max + 2 : max];
  }, [weightChartData]);

  const sleepChartData = useMemo(
    () =>
      chronologicalLogs.map((l) => ({
        dateLabel: formatShortDate(l.date),
        sleep: l.sleepHrs,
      })),
    [chronologicalLogs]
  );

  const adherenceData = useMemo(() => {
    const items = [
      { habit: 'Gym', pct: stats.gymPct },
      { habit: 'Cardio', pct: stats.cardioPct },
    ];
    if (customHabitName) {
      items.push({ habit: customHabitName, pct: stats.customPct });
    }
    items.push(
      { habit: 'Impulse Control', pct: stats.impulsePct },
      {
        habit: `Protein (${proteinTarget}g+)`,
        pct: stats.daysLogged > 0 ? Math.round((stats.proteinDaysHit / stats.daysLogged) * 1000) / 10 : 0,
      }
    );
    return items;
  }, [stats, customHabitName, proteinTarget]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (historyFilter === 'gym' && !l.gym) return false;
      if (historyFilter === 'cardio' && !l.cardio) return false;
      if (historyFilter === 'protein' && l.proteinG < proteinTarget) return false;
      if (historyFilter === 'impulse' && !l.impulseControl) return false;
      if (!q) return true;
      return (
        l.date.toLowerCase().includes(q) ||
        formatWeekdayShort(l.date).toLowerCase().includes(q) ||
        l.notes.toLowerCase().includes(q)
      );
    });
  }, [logs, historyFilter, searchQuery, proteinTarget]);

  return (
    <div className="space-y-6">
      {/* Top Summary & Export Header */}
      <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#111D17]">Daily Habit &amp; Fitness Dashboard</h2>
            <p className="mt-1 text-xs text-[#60756A]">
              {stats.daysLogged} logged {stats.daysLogged === 1 ? 'day' : 'days'} · {stats.dateSpanLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() => exportDailyLogsCsv(logs, profile.name, customHabitName)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#124830] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Export to CSV
            </button>
            <button
              type="button"
              disabled={measurements.length === 0}
              onClick={() => exportMeasurementsCsv(measurements, profile.name)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4E2DA] bg-white px-4 py-2.5 text-xs font-semibold text-[#17593B] hover:bg-[#F1F8F4] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Measurements CSV
            </button>
          </div>
        </div>
      </section>

      {/* 4 Mint KPI Summary Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl bg-[#EEF7F1] border border-[#D4E6DB] p-4">
          <p className="text-xs font-semibold text-[#17593B]">Avg Daily Protein</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111D17]">
            {Math.round(stats.avgProtein)} g
          </p>
          <p className="mt-1 text-xs text-[#54675D]">
            {goals ? `Target: ${goals.proteinTargetG} g / day` : 'Coach target pending'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#EEF7F1] border border-[#D4E6DB] p-4">
          <p className="text-xs font-semibold text-[#17593B]">Impulse Control</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111D17]">
            {stats.impulsePct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#54675D]">
            {stats.impulseCount} / {stats.daysLogged} days controlled
          </p>
        </div>

        <div className="rounded-2xl bg-[#EEF7F1] border border-[#D4E6DB] p-4">
          <p className="text-xs font-semibold text-[#17593B]">Avg Sleep</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111D17]">
            {stats.avgSleep.toFixed(1)} hrs
          </p>
          <p className="mt-1 text-xs text-[#54675D]">
            {goals ? `Target: ${goals.sleepTargetHrs.toFixed(1)} hrs / night` : 'Coach target pending'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#EEF7F1] border border-[#D4E6DB] p-4">
          <p className="text-xs font-semibold text-[#17593B]">Latest Body Weight</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111D17]">
            {(stats.latestWeight ?? profile.latestWeightKg).toFixed(1)} kg
          </p>
          <p className="mt-1 text-xs text-[#54675D]">
            {stats.latestWeightDate ? `As of ${formatShortDate(stats.latestWeightDate)}` : 'From baseline'}
          </p>
        </div>
      </section>

      {/* Charts Grid (2 columns on desktop, stacked on mobile) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Daily Protein Intake Bar Chart */}
        <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5">
          <h3 className="text-base font-bold text-[#17593B]">Daily Protein Intake (g)</h3>
          <p className="mt-0.5 text-xs text-[#60756A]">
            Average: {Math.round(stats.avgProtein)}g · Target: {proteinTarget}g/day
          </p>
          <div className="mt-4 h-60 w-full">
            {proteinChartData.length === 0 ? (
              <EmptyChartState text="Log daily protein to see your intake chart." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={proteinChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8F0EB" />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #D4E2DA',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val} g`, 'Protein']}
                  />
                  <ReferenceLine y={proteinTarget} stroke="#17593B" strokeDasharray="4 4" strokeWidth={1.5} />
                  <Bar dataKey="protein" fill="#17593B" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Body Weight Trend Line Chart */}
        <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5">
          <h3 className="text-base font-bold text-[#17593B]">Body Weight Trend (kg)</h3>
          <p className="mt-0.5 text-xs text-[#60756A]">
            {stats.firstWeight !== null && stats.latestWeight !== null
              ? `Tracked from ${stats.firstWeight.toFixed(1)} kg to ${stats.latestWeight.toFixed(1)} kg`
              : `Baseline: ${profile.baselineWeightKg.toFixed(1)} kg`}
          </p>
          <div className="mt-4 h-60 w-full">
            {weightChartData.length === 0 ? (
              <EmptyChartState text="Weigh-ins from your daily logs will plot here." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8F0EB" />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={weightDomain}
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #D4E2DA',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val} kg`, 'Weight']}
                  />
                  {goals && goals.targetWeightKg > 0 && (
                    <ReferenceLine
                      y={goals.targetWeightKg}
                      stroke="#1D7A4C"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="#17593B"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#17593B', strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#17593B' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Daily Sleep Duration Area Chart */}
        <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5">
          <h3 className="text-base font-bold text-[#17593B]">Daily Sleep Duration (hrs)</h3>
          <p className="mt-0.5 text-xs text-[#60756A]">
            Average: {stats.avgSleep.toFixed(1)} hrs/night · Target: {sleepTarget.toFixed(1)} hrs
          </p>
          <div className="mt-4 h-60 w-full">
            {sleepChartData.length === 0 ? (
              <EmptyChartState text="Log nightly sleep hours to view recovery trends." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sleepChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="sleepAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#17593B" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#17593B" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8F0EB" />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 12]}
                    ticks={[0, 3, 6, 9, 12]}
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #D4E2DA',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val} hrs`, 'Sleep']}
                  />
                  <ReferenceLine y={sleepTarget} stroke="#17593B" strokeDasharray="4 4" strokeWidth={1.5} />
                  <Area
                    type="monotone"
                    dataKey="sleep"
                    stroke="#17593B"
                    strokeWidth={2.2}
                    fill="url(#sleepAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Habit Adherence Breakdown Horizontal Bar Chart */}
        <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5">
          <h3 className="text-base font-bold text-[#17593B]">Habit Adherence Breakdown (%)</h3>
          <p className="mt-0.5 text-xs text-[#60756A]">
            Share of {stats.daysLogged} logged days meeting each habit
          </p>
          <div className="mt-4 h-60 w-full">
            {stats.daysLogged === 0 ? (
              <EmptyChartState text="Complete your first daily log to calculate adherence." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={adherenceData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E8F0EB" />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#60756A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="habit"
                    width={106}
                    tick={{ fontSize: 11, fill: '#2B3E34' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #D4E2DA',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val}%`, 'Adherence']}
                  />
                  <Bar dataKey="pct" fill="#17593B" radius={[0, 6, 6, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Bi-Weekly Body Measurements Tracker */}
      <section className="rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#17593B]">Bi-Weekly Body Measurements Tracker</h3>
            <p className="mt-0.5 text-xs text-[#60756A]">
              Anthropometric circumference &amp; body composition log every 2 weeks.
            </p>
          </div>
          {canAddMeasurement && (
            <button
              type="button"
              onClick={() => setShowCheckInModal(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#17593B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#124830] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Log Check-In
            </button>
          )}
        </div>

        {/* Summary Grid */}
        <div className="grid grid-cols-2 divide-y divide-[#D7E7DD] bg-[#EEF7F1] border-y border-[#D7E7DD]">
          <div className="p-4">
            <p className="text-xs font-semibold text-[#17593B]">Current Weight</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">
              {measSummary.currentWeight !== null ? `${measSummary.currentWeight.toFixed(1)} kg` : '—'}
            </p>
          </div>
          <div className="p-4 border-l border-[#D7E7DD]">
            <p className="text-xs font-semibold text-[#17593B]">Total Weight Change</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">
              {measSummary.totalWeightChange > 0 ? '+' : ''}
              {measSummary.totalWeightChange.toFixed(1)} kg
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-semibold text-[#17593B]">Current Waist</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">
              {measSummary.currentWaist !== null ? `${measSummary.currentWaist.toFixed(1)} in` : '—'}
            </p>
          </div>
          <div className="p-4 border-l border-[#D7E7DD]">
            <p className="text-xs font-semibold text-[#17593B]">Total Waist Change</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">
              {measSummary.totalWaistChange > 0 ? '+' : ''}
              {measSummary.totalWaistChange.toFixed(1)} in
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-semibold text-[#17593B]">Check-Ins Completed</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">{measSummary.count}</p>
          </div>
          <div className="p-4 border-l border-[#D7E7DD]">
            <p className="text-xs font-semibold text-[#17593B]">Next Due</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#111D17]">{measSummary.nextDue}</p>
          </div>
        </div>

        {/* Scrollable Measurements Table */}
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#17593B] text-white font-semibold">
                <th className="px-4 py-3">Date</th>
                <th className="px-3 py-3 text-right">#</th>
                <th className="px-3 py-3 text-right">Weight</th>
                <th className="px-3 py-3 text-right">Body Fat</th>
                <th className="px-3 py-3 text-right">Muscle</th>
                <th className="px-3 py-3 text-right">Biceps</th>
                <th className="px-3 py-3 text-right">Chest</th>
                <th className="px-3 py-3 text-right">Shoulders</th>
                <th className="px-3 py-3 text-right">Waist</th>
                <th className="px-3 py-3 text-right">Hips</th>
                <th className="px-3 py-3 text-right">Thighs</th>
                <th className="px-4 py-3 text-right">Neck</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3EF]">
              {measSummary.sorted.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-6 text-center text-[#60756A]">
                    No measurements logged yet.
                  </td>
                </tr>
              ) : (
                measSummary.sorted.map((m) => (
                  <tr key={m.id || `${m.date}-${m.checkInNumber}`} className="hover:bg-[#F8FBF9]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#111D17] whitespace-nowrap">
                      {m.date}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#60756A]">
                      {m.checkInNumber}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#111D17]">
                      {m.weightKg.toFixed(1)} kg
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.bodyFatPct > 0 ? `${m.bodyFatPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.muscleMassKg > 0 ? `${m.muscleMassKg.toFixed(1)} kg` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.bicepsIn > 0 ? `${m.bicepsIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.chestIn > 0 ? `${m.chestIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.shouldersIn > 0 ? `${m.shouldersIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-[#17593B]">
                      {m.waistIn > 0 ? `${m.waistIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.hipsIn > 0 ? `${m.hipsIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {m.thighsIn > 0 ? `${m.thighsIn.toFixed(1)} in` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#304439]">
                      {m.neckIn > 0 ? `${m.neckIn.toFixed(1)} in` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Protocol Accordion */}
        <div className="border-t border-[#EBF2EE]">
          <button
            type="button"
            onClick={() => setShowProtocol((v) => !v)}
            className="w-full min-h-[48px] flex items-center justify-between px-5 py-3 text-xs font-semibold text-[#17593B] hover:bg-[#F7FAF8] transition-colors"
          >
            <span>Bi-Weekly Measurement Protocol &amp; Best Practices</span>
            {showProtocol ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showProtocol && (
            <div className="px-5 pb-5 text-xs text-[#4C6256] space-y-1.5 leading-relaxed">
              <p>1. Measure every 14 days on the same morning, fasted, right after waking.</p>
              <p>2. Keep the tape snug and horizontal against the skin without compressing tissue.</p>
              <p>3. Waist: at the navel level after a relaxed exhale. Chest: across the fullest point.</p>
              <p>4. Biceps &amp; Thighs: consistently measure the same side (relaxed or flexed — keep identical every check-in).</p>
            </div>
          )}
        </div>
      </section>

      {/* Daily Log History Table */}
      <section className="rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
        <div className="p-5 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#111D17]">Daily Log History</h3>
            <p className="mt-0.5 text-xs text-[#60756A]">
              Showing {filteredHistory.length} of {logs.length} entries
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B9085]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search date or notes..."
              className="w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white pl-10 pr-4 py-2.5 text-sm text-[#111D17] placeholder:text-[#869B8F] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#F2F7F4] p-1">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'gym', label: 'Gym' },
                { key: 'cardio', label: 'Cardio' },
                { key: 'protein', label: `${proteinTarget}g+` },
                { key: 'impulse', label: 'Impulse' },
              ] as { key: HistoryFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setHistoryFilter(tab.key)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  historyFilter === tab.key
                    ? 'bg-[#17593B] text-white'
                    : 'text-[#4B6156] hover:text-[#111D17]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto clean-scroll">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#17593B] text-white font-semibold">
                <th className="px-4 py-3">Date</th>
                <th className="px-3 py-3">Day</th>
                <th className="px-3 py-3 text-right">Protein</th>
                <th className="px-3 py-3 text-center">Gym</th>
                <th className="px-3 py-3 text-center">Cardio</th>
                <th className="px-3 py-3 text-center">Impulse</th>
                <th className="px-3 py-3 text-right">Sleep</th>
                <th className="px-3 py-3 text-right">Weight</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3EF]">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#60756A]">
                    No entries match your current filter.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((row) => (
                  <tr key={row.date} className="hover:bg-[#F8FBF9]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#111D17] whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="px-3 py-3 text-[#60756A]">{formatWeekdayShort(row.date)}</td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-[#111D17]">
                      {row.proteinG} g
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold ${
                        row.gym ? 'text-[#17593B]' : 'text-[#C94A5E]'
                      }`}
                    >
                      {row.gym ? 'Yes' : 'No'}
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold ${
                        row.cardio ? 'text-[#17593B]' : 'text-[#C94A5E]'
                      }`}
                    >
                      {row.cardio ? 'Yes' : 'No'}
                    </td>
                    <td
                      className={`px-3 py-3 text-center font-semibold ${
                        row.impulseControl ? 'text-[#17593B]' : 'text-[#C94A5E]'
                      }`}
                    >
                      {row.impulseControl ? 'Yes' : 'No'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {row.sleepHrs.toFixed(1)} h
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#304439]">
                      {row.bodyWeightKg > 0 ? `${row.bodyWeightKg.toFixed(1)} kg` : '—'}
                    </td>
                    <td className="px-4 py-3 text-[#54675D] max-w-[200px] truncate">
                      {row.notes || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Log Bi-Weekly Check-In Modal */}
      {showCheckInModal && canAddMeasurement && (
        <CheckInModal
          uid={profile.uid}
          nextNumber={measSummary.count + 1}
          latest={measSummary.sorted[measSummary.sorted.length - 1] || null}
          fallbackWeight={profile.latestWeightKg || profile.baselineWeightKg}
          onClose={() => setShowCheckInModal(false)}
        />
      )}
    </div>
  );
};

const EmptyChartState: React.FC<{ text: string }> = ({ text }) => (
  <div className="flex h-full items-center justify-center rounded-xl bg-[#F6F9F7] px-4 text-center text-xs text-[#60756A]">
    {text}
  </div>
);

interface CheckInModalProps {
  uid: string;
  nextNumber: number;
  latest: BodyMeasurement | null;
  fallbackWeight: number;
  onClose: () => void;
}

const CheckInModal: React.FC<CheckInModalProps> = ({
  uid,
  nextNumber,
  latest,
  fallbackWeight,
  onClose,
}) => {
  const [date, setDate] = useState(getTodayISO());
  const [weightKg, setWeightKg] = useState(latest?.weightKg ?? fallbackWeight);
  const [bodyFatPct, setBodyFatPct] = useState(latest?.bodyFatPct ?? 0);
  const [muscleMassKg, setMuscleMassKg] = useState(latest?.muscleMassKg ?? 0);
  const [waistIn, setWaistIn] = useState(latest?.waistIn ?? 34);
  const [chestIn, setChestIn] = useState(latest?.chestIn ?? 40);
  const [shouldersIn, setShouldersIn] = useState(latest?.shouldersIn ?? 45);
  const [bicepsIn, setBicepsIn] = useState(latest?.bicepsIn ?? 14);
  const [hipsIn, setHipsIn] = useState(latest?.hipsIn ?? 38);
  const [thighsIn, setThighsIn] = useState(latest?.thighsIn ?? 22);
  const [neckIn, setNeckIn] = useState(latest?.neckIn ?? 15);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await addBodyMeasurement(uid, {
        date,
        checkInNumber: nextNumber,
        weightKg,
        bodyFatPct,
        muscleMassKg,
        bicepsIn,
        chestIn,
        shouldersIn,
        waistIn,
        hipsIn,
        thighsIn,
        neckIn,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save check-in.');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#D4E2DA] sm:hidden" />
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#111D17]">Log Check-In #{nextNumber}</h3>
            <p className="text-xs text-[#60756A]">Bi-weekly body composition &amp; circumference</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close check-in dialog"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#54675D] hover:bg-[#F1F8F4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3 text-xs text-[#A83248]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#304439]">Date</label>
              <input
                type="date"
                required
                value={date}
                max={getTodayISO()}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#304439]">Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min={25}
                max={350}
                required
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#304439]">Body Fat (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={75}
                value={bodyFatPct || ''}
                onChange={(e) => setBodyFatPct(Number(e.target.value) || 0)}
                placeholder="optional"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#304439]">Muscle Mass (kg)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={200}
                value={muscleMassKg || ''}
                onChange={(e) => setMuscleMassKg(Number(e.target.value) || 0)}
                placeholder="optional"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-2 border-t border-[#EBF2EE]">
            {[
              { label: 'Waist (in) *', val: waistIn, set: setWaistIn, req: true },
              { label: 'Chest (in)', val: chestIn, set: setChestIn, req: false },
              { label: 'Shoulders (in)', val: shouldersIn, set: setShouldersIn, req: false },
              { label: 'Biceps (in)', val: bicepsIn, set: setBicepsIn, req: false },
              { label: 'Hips (in)', val: hipsIn, set: setHipsIn, req: false },
              { label: 'Thighs (in)', val: thighsIn, set: setThighsIn, req: false },
              { label: 'Neck (in)', val: neckIn, set: setNeckIn, req: false },
            ].map((item) => (
              <div key={item.label}>
                <label className="block text-xs font-semibold text-[#304439]">{item.label}</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={90}
                  required={item.req}
                  value={item.val}
                  onChange={(e) => item.set(Number(e.target.value) || 0)}
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-[#D4E2DA] px-2.5 py-2 text-xs font-mono"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#304439]">Notes</label>
            <input
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Morning fasted check-in"
              className="mt-1 w-full min-h-[42px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl border border-[#D4E2DA] bg-white text-sm font-semibold text-[#304439] hover:bg-[#F1F8F4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#17593B] text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Check-In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

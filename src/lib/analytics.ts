import type { BodyMeasurement, ClientGoals, DailyLog, TimeRange, WeeklyAggregate } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatShortDate(iso: string): string {
  const dt = parseISODate(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatWeekdayShort(iso: string): string {
  const dt = parseISODate(iso);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function addDaysISO(iso: string, delta: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + delta);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSevenDayStrip(anchorDate: string): { iso: string; dayLabel: string; dayNum: string }[] {
  const result: { iso: string; dayLabel: string; dayNum: string }[] = [];
  for (let i = -6; i <= 0; i++) {
    const iso = addDaysISO(anchorDate, i);
    const dt = parseISODate(iso);
    const dayLabel = dt.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
    result.push({
      iso,
      dayLabel,
      dayNum: String(dt.getDate()),
    });
  }
  return result;
}

export function filterLogsByRange(logs: DailyLog[], range: TimeRange): DailyLog[] {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  if (range === 'all' || sorted.length === 0) return sorted;

  const days = range === '30d' ? 30 : range === '14d' ? 14 : 7;
  const anchor = sorted[sorted.length - 1].date;
  const cutoff = addDaysISO(anchor, -(days - 1));
  return sorted.filter((l) => l.date >= cutoff);
}

export function computeStreak(logs: DailyLog[]): number {
  if (logs.length === 0) return 0;
  const dates = Array.from(new Set(logs.map((l) => l.date))).sort((a, b) => b.localeCompare(a));
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const expectedPrev = addDaysISO(dates[i - 1], -1);
    if (dates[i] === expectedPrev) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export interface ComputedStats {
  daysLogged: number;
  streak: number;
  avgProtein: number;
  proteinDaysHit: number;
  gymCount: number;
  gymPct: number;
  gymRatePerWk: number;
  cardioCount: number;
  cardioPct: number;
  cardioRatePerWk: number;
  customCount: number;
  customPct: number;
  customRatePerWk: number;
  impulseCount: number;
  impulsePct: number;
  impulseRatePerWk: number;
  avgSleep: number;
  weighedLogs: DailyLog[];
  latestWeight: number | null;
  latestWeightDate: string | null;
  firstWeight: number | null;
  weightChange: number | null;
  avgWeight: number | null;
  dateSpanLabel: string;
}

export function computeStats(logs: DailyLog[], goals: ClientGoals | null): ComputedStats {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const n = sorted.length;
  const proteinTarget = goals?.proteinTargetG ?? 100;

  if (n === 0) {
    return {
      daysLogged: 0,
      streak: 0,
      avgProtein: 0,
      proteinDaysHit: 0,
      gymCount: 0,
      gymPct: 0,
      gymRatePerWk: 0,
      cardioCount: 0,
      cardioPct: 0,
      cardioRatePerWk: 0,
      customCount: 0,
      customPct: 0,
      customRatePerWk: 0,
      impulseCount: 0,
      impulsePct: 0,
      impulseRatePerWk: 0,
      avgSleep: 0,
      weighedLogs: [],
      latestWeight: null,
      latestWeightDate: null,
      firstWeight: null,
      weightChange: null,
      avgWeight: null,
      dateSpanLabel: 'No logs yet',
    };
  }

  const totalProtein = sorted.reduce((acc, l) => acc + l.proteinG, 0);
  const proteinDaysHit = sorted.filter((l) => l.proteinG >= proteinTarget).length;
  const gymCount = sorted.filter((l) => l.gym).length;
  const cardioCount = sorted.filter((l) => l.cardio).length;
  const customCount = sorted.filter((l) => l.customHabit).length;
  const impulseCount = sorted.filter((l) => l.impulseControl).length;
  const totalSleep = sorted.reduce((acc, l) => acc + l.sleepHrs, 0);
  const weighedLogs = sorted.filter((l) => l.bodyWeightKg > 0);

  const firstWeight = weighedLogs.length > 0 ? weighedLogs[0].bodyWeightKg : null;
  const latestWeight = weighedLogs.length > 0 ? weighedLogs[weighedLogs.length - 1].bodyWeightKg : null;
  const latestWeightDate = weighedLogs.length > 0 ? weighedLogs[weighedLogs.length - 1].date : null;
  const weightChange =
    firstWeight !== null && latestWeight !== null
      ? Math.round((latestWeight - firstWeight) * 10) / 10
      : null;
  const avgWeight =
    weighedLogs.length > 0
      ? Math.round((weighedLogs.reduce((acc, l) => acc + l.bodyWeightKg, 0) / weighedLogs.length) * 10) / 10
      : null;

  const weeksFactor = n / 7;
  const dateSpanLabel =
    n === 1
      ? formatShortDate(sorted[0].date)
      : `${formatShortDate(sorted[0].date)} – ${formatShortDate(sorted[n - 1].date)}`;

  return {
    daysLogged: n,
    streak: computeStreak(sorted),
    avgProtein: Math.round((totalProtein / n) * 10) / 10,
    proteinDaysHit,
    gymCount,
    gymPct: Math.round((gymCount / n) * 1000) / 10,
    gymRatePerWk: Math.round((gymCount / weeksFactor) * 10) / 10,
    cardioCount,
    cardioPct: Math.round((cardioCount / n) * 1000) / 10,
    cardioRatePerWk: Math.round((cardioCount / weeksFactor) * 10) / 10,
    customCount,
    customPct: Math.round((customCount / n) * 1000) / 10,
    customRatePerWk: Math.round((customCount / weeksFactor) * 10) / 10,
    impulseCount,
    impulsePct: Math.round((impulseCount / n) * 1000) / 10,
    impulseRatePerWk: Math.round((impulseCount / weeksFactor) * 10) / 10,
    avgSleep: Math.round((totalSleep / n) * 10) / 10,
    weighedLogs,
    latestWeight,
    latestWeightDate,
    firstWeight,
    weightChange,
    avgWeight,
    dateSpanLabel,
  };
}

function getMondayISO(iso: string): string {
  const dt = parseISODate(iso);
  const day = dt.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeWeeklyAggregates(logs: DailyLog[]): WeeklyAggregate[] {
  if (logs.length === 0) return [];
  const buckets = new Map<string, DailyLog[]>();
  for (const log of logs) {
    const monday = getMondayISO(log.date);
    const list = buckets.get(monday) || [];
    list.push(log);
    buckets.set(monday, list);
  }

  const mondays = Array.from(buckets.keys()).sort((a, b) => b.localeCompare(a));
  return mondays.map((monday, idx) => {
    const group = buckets.get(monday)!;
    const sunday = addDaysISO(monday, 6);
    const rangeLabel = `${formatShortDate(monday)} – ${formatShortDate(sunday)}`;
    const weighed = group.filter((l) => l.bodyWeightKg > 0);
    return {
      label: idx === 0 ? `Latest Week (${rangeLabel})` : `Week of ${rangeLabel}`,
      daysLogged: group.length,
      avgProtein: Math.round(group.reduce((s, l) => s + l.proteinG, 0) / group.length),
      gymCount: group.filter((l) => l.gym).length,
      cardioCount: group.filter((l) => l.cardio).length,
      impulseCount: group.filter((l) => l.impulseControl).length,
      avgSleep: Math.round((group.reduce((s, l) => s + l.sleepHrs, 0) / group.length) * 10) / 10,
      avgWeight:
        weighed.length > 0
          ? Math.round((weighed.reduce((s, l) => s + l.bodyWeightKg, 0) / weighed.length) * 10) / 10
          : null,
    };
  });
}

export function computeMeasurementSummary(measurements: BodyMeasurement[]) {
  const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date) || a.checkInNumber - b.checkInNumber);
  if (sorted.length === 0) {
    return {
      sorted: [] as BodyMeasurement[],
      currentWeight: null as number | null,
      totalWeightChange: 0,
      currentWaist: null as number | null,
      totalWaistChange: 0,
      count: 0,
      nextDue: getTodayISO(),
    };
  }

  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  return {
    sorted,
    currentWeight: latest.weightKg,
    totalWeightChange: Math.round((latest.weightKg - first.weightKg) * 10) / 10,
    currentWaist: latest.waistIn,
    totalWaistChange: Math.round((latest.waistIn - first.waistIn) * 10) / 10,
    count: sorted.length,
    nextDue: addDaysISO(latest.date, 14),
  };
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDailyLogsCsv(logs: DailyLog[], clientName: string, customHabitName?: string) {
  const customCol = customHabitName || 'Custom Habit';
  const header = ['Date', 'Day', 'Protein (g)', 'Gym', 'Cardio', customCol, 'Impulse Control', 'Sleep (hrs)', 'Body Weight (kg)', 'Notes'];
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((l) => [
    l.date,
    formatWeekdayShort(l.date),
    l.proteinG,
    l.gym ? 'Yes' : 'No',
    l.cardio ? 'Yes' : 'No',
    l.customHabit ? 'Yes' : 'No',
    l.impulseControl ? 'Yes' : 'No',
    l.sleepHrs,
    l.bodyWeightKg > 0 ? l.bodyWeightKg : '',
    l.notes,
  ]);
  const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const slug = clientName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client';
  triggerCsvDownload(`${slug}-daily-logs.csv`, csv);
}

export function exportMeasurementsCsv(measurements: BodyMeasurement[], clientName: string) {
  const header = [
    'Date',
    'Check-In #',
    'Weight (kg)',
    'Body Fat (%)',
    'Muscle Mass (kg)',
    'Biceps (in)',
    'Chest (in)',
    'Shoulders (in)',
    'Waist (in)',
    'Hips (in)',
    'Thighs (in)',
    'Neck (in)',
    'Notes',
  ];
  const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date));
  const rows = sorted.map((m) => [
    m.date,
    m.checkInNumber,
    m.weightKg,
    m.bodyFatPct || '',
    m.muscleMassKg || '',
    m.bicepsIn || '',
    m.chestIn || '',
    m.shouldersIn || '',
    m.waistIn || '',
    m.hipsIn || '',
    m.thighsIn || '',
    m.neckIn || '',
    m.notes,
  ]);
  const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const slug = clientName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client';
  triggerCsvDownload(`${slug}-measurements.csv`, csv);
}

export function exportClientsRosterCsv(
  clients: {
    name: string;
    email: string;
    age: number;
    heightCm: number;
    fitnessFocus: string;
    baselineWeightKg: number;
    latestWeightKg: number;
    baselineWaistIn: number;
    baselineBodyFatPct: number;
    hasGoalsAssigned: boolean;
    latestLogDate: string;
  }[]
) {
  const header = [
    'Name',
    'Email',
    'Age',
    'Height (cm)',
    'Fitness Focus',
    'Baseline Weight (kg)',
    'Current Weight (kg)',
    'Weight Delta (kg)',
    'Baseline Waist (in)',
    'Baseline Body Fat (%)',
    'Goals Assigned',
    'Last Log Date',
  ];
  const rows = clients.map((c) => [
    c.name,
    c.email,
    c.age,
    c.heightCm,
    c.fitnessFocus,
    c.baselineWeightKg.toFixed(1),
    c.latestWeightKg.toFixed(1),
    (Math.round((c.latestWeightKg - c.baselineWeightKg) * 10) / 10).toFixed(1),
    c.baselineWaistIn.toFixed(1),
    c.baselineBodyFatPct > 0 ? c.baselineBodyFatPct.toFixed(1) : '',
    c.hasGoalsAssigned ? 'Yes' : 'Pending',
    c.latestLogDate || '',
  ]);
  const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  triggerCsvDownload(`surj-gym-client-roster-${getTodayISO()}.csv`, csv);
}


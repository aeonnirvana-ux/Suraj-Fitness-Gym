import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Minus,
  Pencil,
  Plus,
  Send,
} from 'lucide-react';
import { formatWeekdayShort, getSevenDayStrip, getTodayISO } from '../lib/analytics';
import { saveDailyLog } from '../lib/firestoreService';
import type { ClientGoals, ClientProfile, DailyLog } from '../types';

interface QuickLogViewProps {
  profile: ClientProfile;
  goals: ClientGoals | null;
  logs: DailyLog[];
}

export const QuickLogView: React.FC<QuickLogViewProps> = ({ profile, goals, logs }) => {
  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [aiSentence, setAiSentence] = useState('');
  const [autoSaveAi, setAutoSaveAi] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccess, setAiSuccess] = useState<string | null>(null);

  const [proteinG, setProteinG] = useState<number>(0);
  const [gym, setGym] = useState<boolean>(false);
  const [cardio, setCardio] = useState<boolean>(false);
  const [customHabit, setCustomHabit] = useState<boolean>(false);
  const [impulseControl, setImpulseControl] = useState<boolean>(false);
  const [sleepHrs, setSleepHrs] = useState<number>(8);
  const [bodyWeightKg, setBodyWeightKg] = useState<number>(profile.latestWeightKg || profile.baselineWeightKg);
  const [notes, setNotes] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const l of logs) {
      map.set(l.date, l);
    }
    return map;
  }, [logs]);

  const lastKnownWeight = useMemo(() => {
    const weighed = logs.find((l) => l.bodyWeightKg > 0);
    return weighed ? weighed.bodyWeightKg : profile.latestWeightKg || profile.baselineWeightKg;
  }, [logs, profile]);

  const existingEntry = logsByDate.get(selectedDate) || null;
  const sevenDays = useMemo(() => getSevenDayStrip(today), [today]);

  // Populate form whenever selectedDate or existingEntry changes
  useEffect(() => {
    if (existingEntry) {
      setProteinG(existingEntry.proteinG);
      setGym(existingEntry.gym);
      setCardio(existingEntry.cardio);
      setCustomHabit(existingEntry.customHabit);
      setImpulseControl(existingEntry.impulseControl);
      setSleepHrs(existingEntry.sleepHrs);
      setBodyWeightKg(existingEntry.bodyWeightKg > 0 ? existingEntry.bodyWeightKg : lastKnownWeight);
      setNotes(existingEntry.notes || '');
    } else {
      setProteinG(0);
      setGym(false);
      setCardio(false);
      setCustomHabit(false);
      setImpulseControl(false);
      setSleepHrs(goals?.sleepTargetHrs ?? 8);
      setBodyWeightKg(lastKnownWeight);
      setNotes('');
    }
    setSaveMessage(null);
    setSaveError(null);
  }, [selectedDate, existingEntry, lastKnownWeight, goals?.sleepTargetHrs]);

  const customHabitName = goals?.customHabitName?.trim() || '';

  const aiExamples = useMemo(() => {
    const first = `110g protein, legs at gym, slept 8.5 hrs, impulse control yes, ${lastKnownWeight.toFixed(1)} kg`;
    const second = customHabitName
      ? `105g protein, 25m treadmill cardio, ${customHabitName.toLowerCase()} done, slept 8 hrs`
      : `105g protein, 25m treadmill cardio, impulse control yes, slept 7.5 hrs`;
    return [first, second];
  }, [lastKnownWeight, customHabitName]);

  async function persistEntry(override?: Partial<Omit<DailyLog, 'clientId' | 'createdAt' | 'updatedAt'>>) {
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const payload = {
        date: selectedDate,
        proteinG: override?.proteinG ?? proteinG,
        gym: override?.gym ?? gym,
        cardio: override?.cardio ?? cardio,
        customHabit: override?.customHabit ?? customHabit,
        impulseControl: override?.impulseControl ?? impulseControl,
        sleepHrs: override?.sleepHrs ?? sleepHrs,
        bodyWeightKg: override?.bodyWeightKg ?? bodyWeightKg,
        notes: override?.notes ?? notes,
      };
      await saveDailyLog(profile.uid, payload, Boolean(existingEntry));
      setSaveMessage(`Saved entry for ${selectedDate}`);
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save daily log.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAiParse(e: React.FormEvent) {
    e.preventDefault();
    if (!aiSentence.trim()) return;
    setAiLoading(true);
    setAiError(null);
    setAiSuccess(null);

    try {
      const res = await fetch('/api/gemini/parse-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sentence: aiSentence.trim(),
          customHabitName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not parse log.');
      }

      const nextProtein = typeof data.proteinG === 'number' ? data.proteinG : proteinG;
      const nextGym = typeof data.gym === 'boolean' ? data.gym : gym;
      const nextCardio = typeof data.cardio === 'boolean' ? data.cardio : cardio;
      const nextCustom = typeof data.customHabit === 'boolean' ? data.customHabit : customHabit;
      const nextImpulse = typeof data.impulseControl === 'boolean' ? data.impulseControl : impulseControl;
      const nextSleep = typeof data.sleepHrs === 'number' ? data.sleepHrs : sleepHrs;
      const nextWeight = typeof data.bodyWeightKg === 'number' ? data.bodyWeightKg : bodyWeightKg;
      const nextNotes = typeof data.notes === 'string' && data.notes ? data.notes : notes;

      setProteinG(nextProtein);
      setGym(nextGym);
      setCardio(nextCardio);
      setCustomHabit(nextCustom);
      setImpulseControl(nextImpulse);
      setSleepHrs(nextSleep);
      setBodyWeightKg(nextWeight);
      setNotes(nextNotes);

      if (autoSaveAi) {
        await persistEntry({
          proteinG: nextProtein,
          gym: nextGym,
          cardio: nextCardio,
          customHabit: nextCustom,
          impulseControl: nextImpulse,
          sleepHrs: nextSleep,
          bodyWeightKg: nextWeight,
          notes: nextNotes,
        });
        setAiSuccess(`Parsed & saved metrics for ${selectedDate}.`);
      } else {
        setAiSuccess('Fields filled below — review and tap Save Entry.');
      }
      setAiSentence('');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to parse with Gemini.');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: AI Quick Log + Recent Entries (Desktop) */}
      <div className="space-y-6 lg:col-span-5">
        {/* Natural-Language AI Log Card */}
        <section className="overflow-hidden rounded-2xl bg-white border border-[#DCE7E0]">
          <div className="bg-[#17593B] px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Natural-Language AI Log</h2>
                <p className="mt-0.5 text-xs text-[#CBE6D6]">
                  Type your day in one sentence; Gemini fills and saves every metric.
                </p>
              </div>
              <span className="font-mono text-xs font-medium text-[#D5EFE0] whitespace-nowrap shrink-0">
                {selectedDate}
              </span>
            </div>
          </div>

          <form onSubmit={handleAiParse} className="p-5 space-y-4">
            <textarea
              rows={3}
              maxLength={500}
              value={aiSentence}
              onChange={(e) => setAiSentence(e.target.value)}
              placeholder={aiExamples[0]}
              className="w-full rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-3 text-sm text-[#111D17] placeholder:text-[#869B8F] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15 resize-none"
            />

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#60756A]">Examples:</p>
              {aiExamples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setAiSentence(ex)}
                  className="w-full text-left rounded-lg bg-[#F2F7F4] px-3 py-2 text-xs text-[#2B4B3A] hover:bg-[#E5F1EA] transition-colors truncate"
                >
                  &ldquo;{ex}&rdquo;
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSaveAi}
                onChange={(e) => setAutoSaveAi(e.target.checked)}
                className="h-4 w-4 rounded border-[#B8CEC0] accent-[#17593B]"
              />
              <span className="text-xs font-medium text-[#304439]">
                Auto-save immediately after Gemini fills fields
              </span>
            </label>

            {aiError && (
              <div className="flex items-start gap-2 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3 text-xs text-[#A83248]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {aiSuccess && (
              <div className="flex items-start gap-2 rounded-xl bg-[#EEF7F1] border border-[#CDE3D5] p-3 text-xs text-[#17593B]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{aiSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={aiLoading || !aiSentence.trim()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-55 transition-colors"
            >
              <Send className="h-4 w-4" />
              {aiLoading ? 'Parsing...' : autoSaveAi ? 'Parse & Save' : 'Parse Into Form'}
            </button>
          </form>
        </section>

        {/* Recent Entries Card (Desktop left column, Mobile bottom) */}
        <section className="hidden lg:block rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#EBF2EE]">
            <h3 className="text-base font-bold text-[#111D17]">Recent Entries</h3>
            <span className="text-xs font-medium text-[#60756A] tabular-nums">
              {logs.length} {logs.length === 1 ? 'day' : 'days'} saved
            </span>
          </div>
          <RecentEntriesList
            logs={logs}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </section>
      </div>

      {/* Right Column: Manual Quick Entry */}
      <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 space-y-6 lg:col-span-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#EBF2EE] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#111D17]">Manual Quick Entry</h2>
            <p className="mt-0.5 text-xs text-[#60756A]">
              {existingEntry
                ? `Editing saved entry for ${selectedDate} (${formatWeekdayShort(selectedDate)})`
                : `New entry for ${selectedDate} (${formatWeekdayShort(selectedDate)})`}
            </p>
          </div>
          <div className="relative inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-[#17593B]" />
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              aria-label="Select log date"
              className="min-h-[42px] rounded-xl border border-[#D4E2DA] bg-white pl-9 pr-3 py-2 text-xs font-mono font-medium text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>
        </div>

        {/* 7-Day Interactive Calendar Strip */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {sevenDays.map((day) => {
            const active = day.iso === selectedDate;
            const hasLog = logsByDate.has(day.iso);
            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => setSelectedDate(day.iso)}
                className={`min-h-[58px] flex flex-col items-center justify-center rounded-xl transition-colors ${
                  active
                    ? 'bg-[#17593B] text-white'
                    : hasLog
                      ? 'bg-[#EAF4EE] text-[#17593B] hover:bg-[#DCECE2]'
                      : 'bg-[#F4F8F5] text-[#4E6358] hover:bg-[#EAF1EC]'
                }`}
              >
                <span className={`text-[11px] font-medium ${active ? 'text-[#CBE6D6]' : 'text-[#60756A]'}`}>
                  {day.dayLabel}
                </span>
                <span className="mt-0.5 text-sm font-bold font-mono">{day.dayNum}</span>
              </button>
            );
          })}
        </div>

        {/* Protein Intake */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="ql-protein" className="text-sm font-bold text-[#111D17]">
              Protein Intake (g)
            </label>
            <span className="text-xs font-medium text-[#60756A] tabular-nums">
              {goals ? `Coach Goal: ${goals.proteinTargetG} g/day` : 'Awaiting Coach Goal'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setProteinG((v) => Math.max(0, v - 10))}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#111D17] hover:bg-[#F1F8F4] active:scale-95 transition"
              aria-label="Decrease protein by 10g"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              id="ql-protein"
              type="number"
              min={0}
              max={600}
              value={proteinG}
              onChange={(e) => setProteinG(Math.max(0, Math.min(600, Number(e.target.value) || 0)))}
              className="h-12 flex-1 min-w-0 rounded-xl border border-[#D4E2DA] bg-white px-4 text-base font-mono font-semibold text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setProteinG((v) => Math.min(600, v + 25))}
              className="h-12 shrink-0 rounded-xl border border-[#C6DDD0] bg-[#EEF7F1] px-4 text-sm font-mono font-semibold text-[#17593B] hover:bg-[#E1F0E7] active:scale-95 transition whitespace-nowrap"
            >
              +25g
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[80, 100, 120, 150].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setProteinG(preset)}
                className={`min-h-[40px] rounded-xl text-xs font-mono font-semibold transition-colors ${
                  proteinG === preset
                    ? 'bg-[#17593B] text-white'
                    : 'bg-[#F2F7F4] text-[#2B4B3A] hover:bg-[#E4EFE8]'
                }`}
              >
                {preset} g
              </button>
            ))}
          </div>
        </div>

        {/* Daily Habits Toggle Cards */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#111D17]">Daily Habits</h3>
            {!goals && (
              <span className="text-xs text-[#6B7F74]">Coach will assign weekly targets</span>
            )}
          </div>

          <div className="space-y-2.5">
            <HabitToggleRow
              title="Gym Attended"
              goalText={goals ? `Goal: ${goals.gymTargetPerWeek}x / week` : 'Workout session completed'}
              active={gym}
              onToggle={() => setGym((v) => !v)}
            />
            <HabitToggleRow
              title="Cardio (20–30m)"
              goalText={goals ? `Goal: ${goals.cardioTargetPerWeek}x / week` : 'Cardio session completed'}
              active={cardio}
              onToggle={() => setCardio((v) => !v)}
            />
            {customHabitName && (
              <HabitToggleRow
                title={customHabitName}
                goalText={`Goal: ${goals?.customHabitTargetPerWeek ?? 5}x / week`}
                active={customHabit}
                onToggle={() => setCustomHabit((v) => !v)}
              />
            )}
            <HabitToggleRow
              title="Impulse Control"
              goalText={goals ? `Goal: ${goals.impulseTargetPerWeek}x / week` : 'Clean eating & discipline'}
              active={impulseControl}
              onToggle={() => setImpulseControl((v) => !v)}
            />
          </div>
        </div>

        {/* Sleep Duration */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="ql-sleep" className="text-sm font-bold text-[#111D17]">
              Sleep (hrs)
            </label>
            <span className="text-xs font-medium text-[#60756A] tabular-nums">
              {goals ? `Coach Goal: ${goals.sleepTargetHrs.toFixed(1)} hrs` : 'Target set by Coach'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSleepHrs((v) => Math.max(0, Math.round((v - 0.5) * 10) / 10))}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#111D17] hover:bg-[#F1F8F4] active:scale-95 transition"
              aria-label="Decrease sleep by 0.5 hours"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              id="ql-sleep"
              type="number"
              step="0.5"
              min={0}
              max={24}
              value={sleepHrs}
              onChange={(e) => setSleepHrs(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
              className="h-12 flex-1 min-w-0 rounded-xl border border-[#D4E2DA] bg-white px-4 text-base font-mono font-semibold text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setSleepHrs((v) => Math.min(24, Math.round((v + 0.5) * 10) / 10))}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#111D17] hover:bg-[#F1F8F4] active:scale-95 transition"
              aria-label="Increase sleep by 0.5 hours"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[7.0, 8.0, 8.5, 9.0].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSleepHrs(preset)}
                className={`min-h-[40px] rounded-xl text-xs font-mono font-semibold transition-colors ${
                  sleepHrs === preset
                    ? 'bg-[#17593B] text-white'
                    : 'bg-[#F2F7F4] text-[#2B4B3A] hover:bg-[#E4EFE8]'
                }`}
              >
                {preset.toFixed(1)}h
              </button>
            ))}
          </div>
        </div>

        {/* Body Weight */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="ql-weight" className="text-sm font-bold text-[#111D17]">
              Body Weight (kg)
            </label>
            <button
              type="button"
              onClick={() => setBodyWeightKg(lastKnownWeight)}
              className="text-xs font-semibold text-[#17593B] hover:underline tabular-nums"
            >
              Use last ({lastKnownWeight.toFixed(1)} kg)
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setBodyWeightKg((v) => Math.max(25, Math.round((v - 0.1) * 10) / 10))}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#111D17] hover:bg-[#F1F8F4] active:scale-95 transition"
              aria-label="Decrease body weight by 0.1 kg"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              id="ql-weight"
              type="number"
              step="0.1"
              min={0}
              max={350}
              value={bodyWeightKg}
              onChange={(e) => setBodyWeightKg(Math.max(0, Math.min(350, Number(e.target.value) || 0)))}
              className="h-12 flex-1 min-w-0 rounded-xl border border-[#D4E2DA] bg-white px-4 text-base font-mono font-semibold text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setBodyWeightKg((v) => Math.min(350, Math.round((v + 0.1) * 10) / 10))}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#111D17] hover:bg-[#F1F8F4] active:scale-95 transition"
              aria-label="Increase body weight by 0.1 kg"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="ql-notes" className="block text-sm font-bold text-[#111D17]">
            Session Notes <span className="text-xs font-normal text-[#6B7F74]">optional</span>
          </label>
          <input
            id="ql-notes"
            type="text"
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Push day, 20m incline walk, energy high"
            className="mt-2 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2.5 text-sm text-[#111D17] placeholder:text-[#869B8F] focus:border-[#17593B] focus:outline-none"
          />
        </div>

        {saveError && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3 text-xs text-[#A83248]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
        )}

        {saveMessage && (
          <div className="flex items-center gap-2 rounded-xl bg-[#EEF7F1] border border-[#CDE3D5] p-3 text-xs font-medium text-[#17593B]">
            <Check className="h-4 w-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => persistEntry()}
          className="w-full min-h-[50px] rounded-xl bg-[#17593B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-60 active:scale-[0.99] transition"
        >
          {saving ? 'Saving Entry...' : existingEntry ? 'Update Daily Entry' : 'Save Daily Entry'}
        </button>
      </section>

      {/* Mobile Recent Entries Card */}
      <section className="lg:hidden rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#EBF2EE]">
          <h3 className="text-base font-bold text-[#111D17]">Recent Entries</h3>
          <span className="text-xs font-medium text-[#60756A] tabular-nums">
            {logs.length} {logs.length === 1 ? 'day' : 'days'} saved
          </span>
        </div>
        <RecentEntriesList
          logs={logs}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      </section>
    </div>
  );
};

interface HabitToggleRowProps {
  title: string;
  goalText: string;
  active: boolean;
  onToggle: () => void;
}

const HabitToggleRow: React.FC<HabitToggleRowProps> = ({ title, goalText, active, onToggle }) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      className={`w-full min-h-[68px] flex items-center justify-between gap-4 rounded-xl px-4 py-3.5 text-left transition-colors ${
        active
          ? 'bg-[#17593B] text-white border border-[#17593B]'
          : 'bg-white text-[#111D17] border border-[#DCE7E0] hover:bg-[#F7FAF8]'
      }`}
    >
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className={`mt-0.5 text-xs ${active ? 'text-[#C6E5D4]' : 'text-[#60756A]'}`}>
          {goalText}
        </div>
      </div>
      <span
        className={`inline-flex min-w-[54px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold ${
          active
            ? 'bg-white/20 text-white'
            : 'bg-[#FDF2F4] text-[#C94A5E]'
        }`}
      >
        {active ? 'Yes' : 'No'}
      </span>
    </button>
  );
};

const RecentEntriesList: React.FC<{
  logs: DailyLog[];
  selectedDate: string;
  onSelectDate: (d: string) => void;
}> = ({ logs, selectedDate, onSelectDate }) => {
  if (logs.length === 0) {
    return (
      <div className="px-5 py-8 text-center text-sm text-[#60756A]">
        No daily logs recorded yet. Log your first day above.
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#EDF3EF]">
      {logs.slice(0, 7).map((entry) => {
        const isSelected = entry.date === selectedDate;
        return (
          <div
            key={entry.date}
            className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
              isSelected ? 'bg-[#EEF7F1]' : 'bg-white hover:bg-[#F8FBF9]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#111D17]">{entry.date}</span>
                <span className="text-xs text-[#60756A]">{formatWeekdayShort(entry.date)}</span>
              </div>
              <p className="mt-1 text-xs text-[#304439] tabular-nums truncate">
                {entry.proteinG}g protein · {entry.sleepHrs.toFixed(1)}h sleep
                {entry.bodyWeightKg > 0 ? ` · ${entry.bodyWeightKg.toFixed(1)} kg` : ''}
              </p>
              <p className="mt-0.5 text-xs text-[#60756A]">
                Gym: {entry.gym ? 'Yes' : 'No'} · Cardio: {entry.cardio ? 'Yes' : 'No'} · Impulse:{' '}
                {entry.impulseControl ? 'Yes' : 'No'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectDate(entry.date)}
              aria-label={`Edit entry for ${entry.date}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4E2DA] bg-white text-[#17593B] hover:bg-[#E7F3EC] transition-colors"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Ruler, User as UserIcon } from 'lucide-react';
import { completeClientOnboarding } from '../lib/firestoreService';
import type { GenderOption, OnboardingInput } from '../types';

interface ClientOnboardingProps {
  uid: string;
  email: string;
  defaultName: string;
  onSignOut: () => Promise<void>;
}

const FITNESS_FOCUSES = [
  'Fat Loss & Conditioning',
  'Muscle Hypertrophy',
  'Body Recomposition',
  'Strength & Performance',
  'General Fitness & Habits',
];

export const ClientOnboarding: React.FC<ClientOnboardingProps> = ({
  uid,
  email,
  defaultName,
  onSignOut,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<OnboardingInput>({
    name: defaultName || '',
    age: 24,
    gender: 'male',
    heightCm: 175,
    fitnessFocus: 'Body Recomposition',
    weightKg: 75,
    bodyFatPct: 0,
    muscleMassKg: 0,
    waistIn: 34,
    chestIn: 40,
    shouldersIn: 45,
    bicepsIn: 14,
    hipsIn: 38,
    thighsIn: 22,
    neckIn: 15,
    notes: 'Initial baseline assessment',
  });

  function updateField<K extends keyof OnboardingInput>(key: K, value: OnboardingInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleNextStep(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (form.age < 10 || form.age > 110) {
      setError('Please enter a valid age between 10 and 110.');
      return;
    }
    if (form.heightCm < 100 || form.heightCm > 250) {
      setError('Please enter height in cm between 100 and 250.');
      return;
    }
    setStep(2);
  }

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.weightKg < 25 || form.weightKg > 350) {
      setError('Please enter a valid baseline body weight in kg.');
      return;
    }
    if (form.waistIn < 15 || form.waistIn > 90) {
      setError('Please enter a valid baseline waist measurement in inches.');
      return;
    }

    setSubmitting(true);
    try {
      await completeClientOnboarding(uid, email, form);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your baseline profile.');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F9F7]">
      <header className="sticky top-0 z-30 border-b border-[#E3ECE6] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <span className="text-base font-bold text-[#17593B]">Surj Gym Fitness</span>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] rounded-xl border border-[#DCE7E0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#32473C] hover:bg-[#F1F8F4] transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Progress Header */}
        <div className="rounded-2xl bg-[#17593B] p-6 text-white">
          <div className="flex items-center justify-between text-xs text-[#C2E3D0]">
            <span>Client Baseline Setup</span>
            <span className="font-mono">Step {step} of 2</span>
          </div>
          <h1 className="mt-2 text-xl sm:text-2xl font-bold">
            {step === 1 ? 'Your Profile Details' : 'Baseline Body Composition & Measurements'}
          </h1>
          <p className="mt-1.5 text-sm text-[#D6EBDE]">
            {step === 1
              ? 'Tell your coach your basic details so they can personalize your fitness goals.'
              : 'Recorded as Check-In #1 in your Bi-Weekly Body Measurements Tracker for your coach to review.'}
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3.5 text-xs text-[#A83248]">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form
            onSubmit={handleNextStep}
            className="mt-5 rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17593B]">
              <UserIcon className="h-4 w-4" />
              <span>Personal Information</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="ob-name" className="block text-xs font-semibold text-[#304439]">
                  Full Name
                </label>
                <input
                  id="ob-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                />
              </div>

              <div>
                <label htmlFor="ob-age" className="block text-xs font-semibold text-[#304439]">
                  Age (years)
                </label>
                <input
                  id="ob-age"
                  type="number"
                  required
                  min={10}
                  max={110}
                  value={form.age}
                  onChange={(e) => updateField('age', Number(e.target.value))}
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                />
              </div>

              <div>
                <label htmlFor="ob-height" className="block text-xs font-semibold text-[#304439]">
                  Height (cm)
                </label>
                <input
                  id="ob-height"
                  type="number"
                  required
                  min={100}
                  max={250}
                  step="0.5"
                  value={form.heightCm}
                  onChange={(e) => updateField('heightCm', Number(e.target.value))}
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                />
              </div>

              <div>
                <label htmlFor="ob-gender" className="block text-xs font-semibold text-[#304439]">
                  Gender
                </label>
                <select
                  id="ob-gender"
                  value={form.gender}
                  onChange={(e) => updateField('gender', e.target.value as GenderOption)}
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2.5 text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label htmlFor="ob-focus" className="block text-xs font-semibold text-[#304439]">
                  Primary Focus
                </label>
                <select
                  id="ob-focus"
                  value={form.fitnessFocus}
                  onChange={(e) => updateField('fitnessFocus', e.target.value)}
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2.5 text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                >
                  {FITNESS_FOCUSES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#124830] transition-colors"
              >
                Continue to Baseline Measurements
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleFinish}
            className="mt-5 rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17593B]">
              <Ruler className="h-4 w-4" />
              <span>Body Composition &amp; Circumference Baseline</span>
            </div>

            {/* Core Body Composition */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ob-weight" className="block text-xs font-semibold text-[#304439]">
                  Body Weight (kg) *
                </label>
                <input
                  id="ob-weight"
                  type="number"
                  required
                  step="0.1"
                  min={25}
                  max={350}
                  value={form.weightKg}
                  onChange={(e) => updateField('weightKg', Number(e.target.value))}
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ob-bf" className="block text-xs font-semibold text-[#304439]">
                  Body Fat (%) <span className="font-normal text-[#7B9085]">optional</span>
                </label>
                <input
                  id="ob-bf"
                  type="number"
                  step="0.1"
                  min={0}
                  max={75}
                  value={form.bodyFatPct || ''}
                  onChange={(e) => updateField('bodyFatPct', Number(e.target.value) || 0)}
                  placeholder="e.g. 22.5"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm font-mono text-[#111D17] placeholder:font-sans placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ob-muscle" className="block text-xs font-semibold text-[#304439]">
                  Muscle Mass (kg) <span className="font-normal text-[#7B9085]">optional</span>
                </label>
                <input
                  id="ob-muscle"
                  type="number"
                  step="0.1"
                  min={0}
                  max={200}
                  value={form.muscleMassKg || ''}
                  onChange={(e) => updateField('muscleMassKg', Number(e.target.value) || 0)}
                  placeholder="e.g. 38.0"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm font-mono text-[#111D17] placeholder:font-sans placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none"
                />
              </div>
            </div>

            {/* Anthropometric Tape Measurements (inches, matching Bi-Weekly Tracker) */}
            <div className="pt-2 border-t border-[#EBF2EE]">
              <p className="text-xs font-semibold text-[#54675D] mb-3">
                Anthropometric Tape Measurements (inches)
              </p>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                {[
                  { id: 'waistIn', label: 'Waist (in) *', min: 15, max: 90 },
                  { id: 'chestIn', label: 'Chest (in)', min: 0, max: 80 },
                  { id: 'shouldersIn', label: 'Shoulders (in)', min: 0, max: 90 },
                  { id: 'bicepsIn', label: 'Biceps (in)', min: 0, max: 40 },
                  { id: 'hipsIn', label: 'Hips (in)', min: 0, max: 90 },
                  { id: 'thighsIn', label: 'Thighs (in)', min: 0, max: 60 },
                  { id: 'neckIn', label: 'Neck (in)', min: 0, max: 35 },
                ].map((field) => (
                  <div key={field.id}>
                    <label
                      htmlFor={`ob-${field.id}`}
                      className="block text-xs font-semibold text-[#304439]"
                    >
                      {field.label}
                    </label>
                    <input
                      id={`ob-${field.id}`}
                      type="number"
                      step="0.1"
                      min={field.min}
                      max={field.max}
                      required={field.id === 'waistIn'}
                      value={form[field.id as keyof OnboardingInput] as number}
                      onChange={(e) =>
                        updateField(
                          field.id as keyof OnboardingInput,
                          Number(e.target.value) as never
                        )
                      }
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3 py-2 text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="ob-notes" className="block text-xs font-semibold text-[#304439]">
                Notes for Your Coach (injuries, schedule, diet preferences)
              </label>
              <textarea
                id="ob-notes"
                rows={2}
                maxLength={500}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none"
              />
            </div>

            <div className="rounded-xl bg-[#EEF7F1] p-3.5 text-xs text-[#2B4B3A] leading-relaxed">
              Your coach will review your baseline stats and assign your daily protein, workout,
              sleep, and target weight goals. You can start logging your daily stats right away.
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4E2DA] bg-white px-5 py-2.5 text-sm font-semibold text-[#304439] hover:bg-[#F1F8F4] transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-60 transition-colors"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? 'Saving Baseline...' : 'Complete Setup & Open Tracker'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};

import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'client' | 'coach';

export type GenderOption = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export type TimeRange = 'all' | '30d' | '14d' | '7d';

export interface CoachRecord {
  uid: string;
  name: string;
  email: string;
  createdAt?: Timestamp | null;
}

export interface CoachAllowlistEntry {
  emailHash: string;
  email: string;
  label: string;
  addedByUid: string;
  createdAt?: Timestamp | null;
}

export interface ClientProfile {
  uid: string;
  name: string;
  email: string;
  age: number;
  gender: GenderOption;
  heightCm: number;
  fitnessFocus: string;
  baselineWeightKg: number;
  baselineWaistIn: number;
  baselineBodyFatPct: number;
  baselineMuscleMassKg: number;
  latestWeightKg: number;
  latestLogDate: string;
  hasGoalsAssigned: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ClientGoals {
  clientId: string;
  proteinTargetG: number;
  gymTargetPerWeek: number;
  cardioTargetPerWeek: number;
  impulseTargetPerWeek: number;
  sleepTargetHrs: number;
  customHabitName: string;
  customHabitTargetPerWeek: number;
  targetWeightKg: number;
  targetWaistIn: number;
  coachNotes: string;
  updatedByCoachUid: string;
  updatedByCoachName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DailyLog {
  clientId: string;
  date: string; // YYYY-MM-DD
  proteinG: number;
  gym: boolean;
  cardio: boolean;
  customHabit: boolean;
  impulseControl: boolean;
  sleepHrs: number;
  bodyWeightKg: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BodyMeasurement {
  id?: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  checkInNumber: number;
  weightKg: number;
  bodyFatPct: number;
  muscleMassKg: number;
  bicepsIn: number;
  chestIn: number;
  shouldersIn: number;
  waistIn: number;
  hipsIn: number;
  thighsIn: number;
  neckIn: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OnboardingInput {
  name: string;
  age: number;
  gender: GenderOption;
  heightCm: number;
  fitnessFocus: string;
  weightKg: number;
  bodyFatPct: number;
  muscleMassKg: number;
  waistIn: number;
  chestIn: number;
  shouldersIn: number;
  bicepsIn: number;
  hipsIn: number;
  thighsIn: number;
  neckIn: number;
  notes: string;
}

export interface WeeklyAggregate {
  label: string;
  daysLogged: number;
  avgProtein: number;
  gymCount: number;
  cardioCount: number;
  impulseCount: number;
  avgSleep: number;
  avgWeight: number | null;
}

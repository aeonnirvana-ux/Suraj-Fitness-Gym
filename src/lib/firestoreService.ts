import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getTodayISO } from './analytics';
import type {
  BodyMeasurement,
  ClientGoals,
  ClientProfile,
  CoachAllowlistEntry,
  CoachRecord,
  DailyLog,
  OnboardingInput,
} from '../types';

function clamp(val: number, min: number, max: number, decimals = 1): number {
  const num = Number.isFinite(val) ? val : min;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function cleanStr(val: string, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

export async function hashEmailSha256(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ---------------------------------------------------------------------------
// Coach Registration & Head-Coach Allowlist Management
// ---------------------------------------------------------------------------
export async function getCoachRecord(uid: string): Promise<CoachRecord | null> {
  const path = `coaches/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'coaches', uid));
    if (!snap.exists()) return null;
    return snap.data() as CoachRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function registerCoachAccount(
  uid: string,
  name: string,
  email: string
): Promise<void> {
  const path = `coaches/${uid}`;
  try {
    const ref = doc(db, 'coaches', uid);
    const existing = await getDoc(ref);
    if (existing.exists()) return;

    await setDoc(ref, {
      uid,
      name: cleanStr(name || 'Coach', 100) || 'Coach',
      email: cleanStr(email, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addCoachAllowlistEmail(
  headCoachUid: string,
  coachEmail: string,
  label: string
): Promise<void> {
  const normalizedEmail = cleanStr(coachEmail, 200).toLowerCase();
  const emailHash = await hashEmailSha256(normalizedEmail);
  const path = `coachAllowlist/${emailHash}`;
  try {
    await setDoc(doc(db, 'coachAllowlist', emailHash), {
      emailHash,
      email: normalizedEmail,
      label: cleanStr(label || normalizedEmail, 100) || 'Coach',
      addedByUid: headCoachUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeCoachAllowlistEmail(emailHash: string): Promise<void> {
  const path = `coachAllowlist/${emailHash}`;
  try {
    await deleteDoc(doc(db, 'coachAllowlist', emailHash));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCoachAllowlist(
  onData: (entries: CoachAllowlistEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'coachAllowlist';
  return onSnapshot(
    collection(db, 'coachAllowlist'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as CoachAllowlistEntry);
      items.sort((a, b) => a.email.localeCompare(b.email));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Client Onboarding (Atomic Profile + Baseline Measurement #1)
// ---------------------------------------------------------------------------
export async function completeClientOnboarding(
  uid: string,
  email: string,
  input: OnboardingInput
): Promise<void> {
  const today = getTodayISO();
  const profilePath = `clients/${uid}`;
  const baselineId = `checkin-1-${today}`;

  try {
    const batch = writeBatch(db);
    const weightKg = clamp(input.weightKg, 25, 350, 1);
    const waistIn = clamp(input.waistIn, 15, 90, 1);
    const bodyFatPct = clamp(input.bodyFatPct, 0, 75, 1);
    const muscleMassKg = clamp(input.muscleMassKg, 0, 200, 1);

    const profileRef = doc(db, 'clients', uid);
    batch.set(profileRef, {
      uid,
      name: cleanStr(input.name, 100) || 'Client',
      email: cleanStr(email, 200),
      age: clamp(input.age, 10, 110, 0),
      gender: input.gender,
      heightCm: clamp(input.heightCm, 100, 250, 1),
      fitnessFocus: cleanStr(input.fitnessFocus, 60) || 'Body Recomposition',
      baselineWeightKg: weightKg,
      baselineWaistIn: waistIn,
      baselineBodyFatPct: bodyFatPct,
      baselineMuscleMassKg: muscleMassKg,
      latestWeightKg: weightKg,
      latestLogDate: '',
      hasGoalsAssigned: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const measurementRef = doc(db, 'clients', uid, 'measurements', baselineId);
    batch.set(measurementRef, {
      clientId: uid,
      date: today,
      checkInNumber: 1,
      weightKg,
      bodyFatPct,
      muscleMassKg,
      bicepsIn: clamp(input.bicepsIn, 0, 40, 1),
      chestIn: clamp(input.chestIn, 0, 80, 1),
      shouldersIn: clamp(input.shouldersIn, 0, 90, 1),
      waistIn,
      hipsIn: clamp(input.hipsIn, 0, 90, 1),
      thighsIn: clamp(input.thighsIn, 0, 60, 1),
      neckIn: clamp(input.neckIn, 0, 35, 1),
      notes: cleanStr(input.notes || 'Baseline assessment', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

// ---------------------------------------------------------------------------
// Daily Logs (Client Write)
// ---------------------------------------------------------------------------
export async function saveDailyLog(
  uid: string,
  log: Omit<DailyLog, 'clientId' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<void> {
  const path = `clients/${uid}/dailyLogs/${log.date}`;
  try {
    const logRef = doc(db, 'clients', uid, 'dailyLogs', log.date);
    const sanitized = {
      proteinG: clamp(log.proteinG, 0, 600, 0),
      gym: Boolean(log.gym),
      cardio: Boolean(log.cardio),
      customHabit: Boolean(log.customHabit),
      impulseControl: Boolean(log.impulseControl),
      sleepHrs: clamp(log.sleepHrs, 0, 24, 1),
      bodyWeightKg: log.bodyWeightKg > 0 ? clamp(log.bodyWeightKg, 25, 350, 1) : 0,
      notes: cleanStr(log.notes, 500),
    };

    if (isExisting) {
      await updateDoc(logRef, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(logRef, {
        clientId: uid,
        date: log.date,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const profileUpdates: Record<string, unknown> = {
      latestLogDate: log.date,
      updatedAt: serverTimestamp(),
    };
    if (sanitized.bodyWeightKg >= 25) {
      profileUpdates.latestWeightKg = sanitized.bodyWeightKg;
    }
    await updateDoc(doc(db, 'clients', uid), profileUpdates);
  } catch (err) {
    handleFirestoreError(err, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Bi-Weekly Body Measurements (Client Write)
// ---------------------------------------------------------------------------
export async function addBodyMeasurement(
  uid: string,
  input: Omit<BodyMeasurement, 'id' | 'clientId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const docId = `checkin-${input.checkInNumber}-${input.date}`;
  const path = `clients/${uid}/measurements/${docId}`;
  try {
    const ref = doc(db, 'clients', uid, 'measurements', docId);
    const existing = await getDoc(ref);
    const sanitized = {
      date: input.date,
      checkInNumber: clamp(input.checkInNumber, 1, 500, 0),
      weightKg: clamp(input.weightKg, 25, 350, 1),
      bodyFatPct: clamp(input.bodyFatPct, 0, 75, 1),
      muscleMassKg: clamp(input.muscleMassKg, 0, 200, 1),
      bicepsIn: clamp(input.bicepsIn, 0, 40, 1),
      chestIn: clamp(input.chestIn, 0, 80, 1),
      shouldersIn: clamp(input.shouldersIn, 0, 90, 1),
      waistIn: clamp(input.waistIn, 0, 90, 1),
      hipsIn: clamp(input.hipsIn, 0, 90, 1),
      thighsIn: clamp(input.thighsIn, 0, 60, 1),
      neckIn: clamp(input.neckIn, 0, 35, 1),
      notes: cleanStr(input.notes, 500),
    };

    if (existing.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        clientId: uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'clients', uid), {
      latestWeightKg: sanitized.weightKg,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Coach-Only Goal Assignment
// ---------------------------------------------------------------------------
export async function saveClientGoalsAsCoach(
  coachUid: string,
  coachName: string,
  clientId: string,
  input: {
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
  }
): Promise<void> {
  const goalPath = `clients/${clientId}/goals/current`;
  try {
    const goalRef = doc(db, 'clients', clientId, 'goals', 'current');
    const existing = await getDoc(goalRef);

    const payload = {
      proteinTargetG: clamp(input.proteinTargetG, 20, 400, 0),
      gymTargetPerWeek: clamp(input.gymTargetPerWeek, 0, 7, 0),
      cardioTargetPerWeek: clamp(input.cardioTargetPerWeek, 0, 7, 0),
      impulseTargetPerWeek: clamp(input.impulseTargetPerWeek, 0, 7, 0),
      sleepTargetHrs: clamp(input.sleepTargetHrs, 4, 14, 1),
      customHabitName: cleanStr(input.customHabitName, 40),
      customHabitTargetPerWeek: clamp(input.customHabitTargetPerWeek, 0, 7, 0),
      targetWeightKg: input.targetWeightKg > 0 ? clamp(input.targetWeightKg, 25, 350, 1) : 0,
      targetWaistIn: input.targetWaistIn > 0 ? clamp(input.targetWaistIn, 15, 90, 1) : 0,
      coachNotes: cleanStr(input.coachNotes, 600),
      updatedByCoachUid: coachUid,
      updatedByCoachName: cleanStr(coachName || 'Coach', 100) || 'Coach',
    };

    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.update(goalRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(goalRef, {
        clientId,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'clients', clientId), {
      hasGoalsAssigned: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, goalPath);
  }
}

// ---------------------------------------------------------------------------
// Real-time Subscriptions (Strictly scoped to security rules)
// ---------------------------------------------------------------------------
export function subscribeClientProfile(
  uid: string,
  onData: (profile: ClientProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `clients/${uid}`;
  return onSnapshot(
    doc(db, 'clients', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as ClientProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeClientGoals(
  clientId: string,
  onData: (goals: ClientGoals | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `clients/${clientId}/goals/current`;
  return onSnapshot(
    doc(db, 'clients', clientId, 'goals', 'current'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as ClientGoals) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeDailyLogs(
  clientId: string,
  onData: (logs: DailyLog[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `clients/${clientId}/dailyLogs`;
  const q = query(collection(db, 'clients', clientId, 'dailyLogs'), where('clientId', '==', clientId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as DailyLog);
      items.sort((a, b) => b.date.localeCompare(a.date));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeMeasurements(
  clientId: string,
  onData: (measurements: BodyMeasurement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `clients/${clientId}/measurements`;
  const q = query(collection(db, 'clients', clientId, 'measurements'), where('clientId', '==', clientId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as BodyMeasurement),
      }));
      items.sort((a, b) => a.date.localeCompare(b.date) || a.checkInNumber - b.checkInNumber);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export function subscribeAllClients(
  onData: (clients: ClientProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'clients';
  return onSnapshot(
    collection(db, 'clients'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ClientProfile);
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

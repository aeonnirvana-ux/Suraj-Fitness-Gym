import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { BarChart2, ClipboardEdit, LogOut, Target } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  getCoachRecord,
  registerCoachAccount,
  subscribeClientGoals,
  subscribeClientProfile,
  subscribeDailyLogs,
  subscribeMeasurements,
} from './lib/firestoreService';
import type {
  BodyMeasurement,
  ClientGoals,
  ClientProfile,
  DailyLog,
  UserRole,
} from './types';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthScreen } from './components/AuthScreen';
import { ClientOnboarding } from './components/ClientOnboarding';
import { CoachPortal } from './components/CoachPortal';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuickLogView } from './components/QuickLogView';

type ClientTab = 'quicklog' | 'analytics' | 'dashboard';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeRole, setActiveRole] = useState<UserRole | null>(null);
  const [coachVerified, setCoachVerified] = useState(false);
  const [roleChecking, setRoleChecking] = useState(false);

  // In-memory only (never persisted to localStorage / sessionStorage)
  const pendingRoleRef = useRef<UserRole | null>(null);
  const coachTokenRef = useRef<string | null>(null);

  // Client state
  const [clientTab, setClientTab] = useState<ClientTab>('quicklog');
  const [profileLoading, setProfileLoading] = useState(true);
  const [clientProfile, setClientProfile] = useState<ClientProfile | null>(null);
  const [clientGoals, setClientGoals] = useState<ClientGoals | null>(null);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  if (runtimeError) {
    throw runtimeError;
  }

  const resolveRoleForUser = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setActiveRole(null);
      setCoachVerified(false);
      setRoleChecking(false);
      return;
    }

    setRoleChecking(true);
    try {
      const requestedRole = pendingRoleRef.current;

      if (requestedRole === 'coach') {
        const existingCoach = await getCoachRecord(firebaseUser.uid);
        if (!existingCoach && coachTokenRef.current) {
          await registerCoachAccount(
            firebaseUser.uid,
            firebaseUser.displayName || 'Coach',
            firebaseUser.email || ''
          );
        }
        const confirmedCoach = existingCoach || (await getCoachRecord(firebaseUser.uid));
        if (confirmedCoach) {
          setCoachVerified(true);
          setActiveRole('coach');
        } else {
          setCoachVerified(false);
          setActiveRole('client');
        }
      } else if (requestedRole === 'client') {
        setCoachVerified(false);
        setActiveRole('client');
      } else {
        // Returning session on page reload: check Firestore coach record
        const existingCoach = await getCoachRecord(firebaseUser.uid);
        if (existingCoach) {
          setCoachVerified(true);
          setActiveRole('coach');
        } else {
          setCoachVerified(false);
          setActiveRole('client');
        }
      }
    } catch (err) {
      console.error('Role resolution error:', err);
      setCoachVerified(false);
      setActiveRole('client');
    } finally {
      setRoleChecking(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      await resolveRoleForUser(firebaseUser);
    });
    return () => unsub();
  }, [resolveRoleForUser]);

  // Subscribe to client Firestore collections ONLY when authenticated & verified in client mode
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || activeRole !== 'client') {
      setClientProfile(null);
      setClientGoals(null);
      setDailyLogs([]);
      setMeasurements([]);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    const unsubProfile = subscribeClientProfile(
      user.uid,
      (prof) => {
        setClientProfile(prof);
        setProfileLoading(false);
      },
      setRuntimeError
    );

    const unsubGoals = subscribeClientGoals(user.uid, setClientGoals, setRuntimeError);
    const unsubLogs = subscribeDailyLogs(user.uid, setDailyLogs, setRuntimeError);
    const unsubMeas = subscribeMeasurements(user.uid, setMeasurements, setRuntimeError);

    return () => {
      unsubProfile();
      unsubGoals();
      unsubLogs();
      unsubMeas();
    };
  }, [authReady, user, activeRole]);

  async function handleSignOut() {
    pendingRoleRef.current = null;
    coachTokenRef.current = null;
    await signOut(auth);
    setActiveRole(null);
    setCoachVerified(false);
    setClientTab('quicklog');
  }

  async function handleRefreshVerification() {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser(updated ? ({ ...updated } as User) : null);
    if (updated?.emailVerified) {
      await resolveRoleForUser(updated);
    }
  }

  if (!authReady || roleChecking) {
    return (
      <div className="min-h-[100dvh] bg-[#F6F9F7] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#17593B] border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-[#54675D]">Loading Surj Gym Fitness...</p>
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return (
      <>
        <AuthScreen
          pendingVerificationUser={user && !user.emailVerified ? user : null}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={handleSignOut}
          onBeginRoleAuth={(role, token) => {
            pendingRoleRef.current = role;
            coachTokenRef.current = token || null;
          }}
          onAuthenticated={(role, token) => {
            pendingRoleRef.current = role;
            if (token) coachTokenRef.current = token;
            setActiveRole(role);
            if (role === 'coach') setCoachVerified(true);
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (activeRole === 'coach' && coachVerified) {
    return (
      <>
        <CoachPortal
          coachUid={user.uid}
          coachName={user.displayName || 'Coach'}
          coachEmail={user.email || ''}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (profileLoading) {
    return (
      <div className="min-h-[100dvh] bg-[#F6F9F7] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#17593B] border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-[#54675D]">Syncing your tracker...</p>
        </div>
      </div>
    );
  }

  if (!clientProfile) {
    return (
      <>
        <ClientOnboarding
          uid={user.uid}
          email={user.email || ''}
          defaultName={user.displayName || ''}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F6F9F7] pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-[#E3ECE6] bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <span className="text-base font-bold tracking-tight text-[#17593B] whitespace-nowrap shrink-0">
            Surj Gym Fitness
          </span>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold">
            {(
              [
                { id: 'quicklog', label: 'Quick Log' },
                { id: 'analytics', label: 'Analytics' },
                { id: 'dashboard', label: 'Dashboard' },
              ] as { id: ClientTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setClientTab(tab.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  clientTab === tab.id
                    ? 'border-[#17593B] text-[#17593B]'
                    : 'border-transparent text-[#54675D] hover:text-[#111D17]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE7E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#22352B] hover:bg-[#F1F8F4] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
        {clientTab === 'quicklog' && (
          <QuickLogView profile={clientProfile} goals={clientGoals} logs={dailyLogs} />
        )}
        {clientTab === 'analytics' && (
          <AnalyticsView logs={dailyLogs} goals={clientGoals} />
        )}
        {clientTab === 'dashboard' && (
          <DashboardView
            profile={clientProfile}
            goals={clientGoals}
            logs={dailyLogs}
            measurements={measurements}
            canAddMeasurement
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DCE7E0] bg-white/95 backdrop-blur-md lg:hidden pb-safe">
        <div className="grid grid-cols-3 h-16">
          {(
            [
              { id: 'quicklog', label: 'Quick Log', icon: ClipboardEdit },
              { id: 'analytics', label: 'Analytics', icon: Target },
              { id: 'dashboard', label: 'Dashboard', icon: BarChart2 },
            ] as { id: ClientTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = clientTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setClientTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#17593B]' : 'text-[#687D72]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-6 right-6 h-0.5 rounded-full bg-[#17593B]" />
                )}
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}

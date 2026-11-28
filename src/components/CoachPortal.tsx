import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Download,
  LogOut,
  Search,
  ShieldCheck,
  Target,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  exportClientsRosterCsv,
  exportDailyLogsCsv,
  exportMeasurementsCsv,
} from '../lib/analytics';
import {
  addCoachAllowlistEmail,
  removeCoachAllowlistEmail,
  saveClientGoalsAsCoach,
  subscribeAllClients,
  subscribeClientGoals,
  subscribeCoachAllowlist,
  subscribeDailyLogs,
  subscribeMeasurements,
} from '../lib/firestoreService';
import type {
  BodyMeasurement,
  ClientGoals,
  ClientProfile,
  CoachAllowlistEntry,
  DailyLog,
} from '../types';
import { AnalyticsView } from './AnalyticsView';
import { DashboardView } from './DashboardView';
import { PWAInstallButton } from './PWAInstallButton';

interface CoachPortalProps {
  coachUid: string;
  coachName: string;
  coachEmail: string;
  onSignOut: () => Promise<void>;
}

type CoachTab = 'clients' | 'review' | 'goals';
type ReviewSubTab = 'analytics' | 'dashboard' | 'profile';

const HEAD_COACH_EMAIL = 'aeonnirvana@gmail.com';

export const CoachPortal: React.FC<CoachPortalProps> = ({
  coachUid,
  coachName,
  coachEmail,
  onSignOut,
}) => {
  const isHeadCoach = coachEmail.trim().toLowerCase() === HEAD_COACH_EMAIL;

  const [activeTab, setActiveTab] = useState<CoachTab>('clients');
  const [reviewSubTab, setReviewSubTab] = useState<ReviewSubTab>('analytics');
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [loadingClients, setLoadingClients] = useState(true);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'pending_goals' | 'assigned'>('all');

  // Selected client live data
  const [clientGoals, setClientGoals] = useState<ClientGoals | null>(null);
  const [clientLogs, setClientLogs] = useState<DailyLog[]>([]);
  const [clientMeasurements, setClientMeasurements] = useState<BodyMeasurement[]>([]);

  // Head Coach Allowlist management
  const [allowlist, setAllowlist] = useState<CoachAllowlistEntry[]>([]);
  const [newCoachEmail, setNewCoachEmail] = useState('');
  const [newCoachLabel, setNewCoachLabel] = useState('');
  const [allowlistBusy, setAllowlistBusy] = useState(false);
  const [allowlistError, setAllowlistError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllClients((list) => {
      setClients(list);
      setLoadingClients(false);
      setSelectedClientId((prev) => {
        if (prev && list.some((c) => c.uid === prev)) return prev;
        return list[0]?.uid || '';
      });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isHeadCoach) return;
    const unsub = subscribeCoachAllowlist(setAllowlist);
    return () => unsub();
  }, [isHeadCoach]);

  useEffect(() => {
    if (!selectedClientId) {
      setClientGoals(null);
      setClientLogs([]);
      setClientMeasurements([]);
      return;
    }

    const unsubGoals = subscribeClientGoals(selectedClientId, setClientGoals);
    const unsubLogs = subscribeDailyLogs(selectedClientId, setClientLogs);
    const unsubMeas = subscribeMeasurements(selectedClientId, setClientMeasurements);

    return () => {
      unsubGoals();
      unsubLogs();
      unsubMeas();
    };
  }, [selectedClientId]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.uid === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return clients.filter((c) => {
      if (rosterFilter === 'pending_goals' && c.hasGoalsAssigned) return false;
      if (rosterFilter === 'assigned' && !c.hasGoalsAssigned) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.fitnessFocus.toLowerCase().includes(q)
      );
    });
  }, [clients, searchTerm, rosterFilter]);

  const pendingGoalsCount = useMemo(
    () => clients.filter((c) => !c.hasGoalsAssigned).length,
    [clients]
  );

  function openClientReview(clientId: string) {
    setSelectedClientId(clientId);
    setActiveTab('review');
    setReviewSubTab('analytics');
  }

  function openClientGoals(clientId: string) {
    setSelectedClientId(clientId);
    setActiveTab('goals');
  }

  async function handleAuthorizeCoach(e: React.FormEvent) {
    e.preventDefault();
    setAllowlistError(null);
    const cleaned = newCoachEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setAllowlistError('Please enter a valid coach email address.');
      return;
    }
    setAllowlistBusy(true);
    try {
      await addCoachAllowlistEmail(coachUid, cleaned, newCoachLabel.trim() || cleaned);
      setNewCoachEmail('');
      setNewCoachLabel('');
    } catch (err) {
      setAllowlistError(err instanceof Error ? err.message : 'Could not authorize coach email.');
    } finally {
      setAllowlistBusy(false);
    }
  }

  async function handleRevokeCoach(emailHash: string) {
    setAllowlistError(null);
    try {
      await removeCoachAllowlistEmail(emailHash);
    } catch (err) {
      setAllowlistError(err instanceof Error ? err.message : 'Could not remove coach email.');
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#F6F9F7] pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-[#E3ECE6] bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <span className="text-base font-bold tracking-tight text-[#17593B] whitespace-nowrap shrink-0">
            Surj Gym Coach
          </span>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold">
            {(
              [
                { id: 'clients', label: 'Client Roster' },
                { id: 'review', label: 'Progress Review' },
                { id: 'goals', label: 'Set Goals' },
              ] as { id: CoachTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-[#17593B] text-[#17593B]'
                    : 'border-transparent text-[#54675D] hover:text-[#111D17]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCE7E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#22352B] hover:bg-[#F1F8F4] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6 space-y-6">
        {/* TAB 1: CLIENT ROSTER */}
        {activeTab === 'clients' && (
          <>
            <section className="rounded-2xl bg-[#17593B] p-5 sm:p-6 text-white">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs text-[#C2E3D0]">Verified Coach · {coachEmail}</p>
                  <h1 className="mt-1 text-xl sm:text-2xl font-bold">
                    Client Roster &amp; Goal Management
                  </h1>
                </div>
                <button
                  type="button"
                  disabled={clients.length === 0}
                  onClick={() => exportClientsRosterCsv(clients)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#17593B] hover:bg-[#EEF7F1] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Roster CSV
                </button>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-white/10 p-3.5">
                  <p className="text-xs text-[#CBE6D6]">Total Clients</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{clients.length}</p>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <p className="text-xs text-[#CBE6D6]">Goals Set</p>
                  <p className="mt-1 font-mono text-2xl font-bold">
                    {clients.length - pendingGoalsCount}
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-3.5">
                  <p className="text-xs text-[#CBE6D6]">Pending Goals</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{pendingGoalsCount}</p>
                </div>
              </div>
            </section>

            {/* Search & Filter */}
            <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B9085]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search clients by name, email, or focus..."
                  className="w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm text-[#111D17] placeholder:text-[#869B8F] focus:border-[#17593B] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-white border border-[#DCE7E0] p-1">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'pending_goals', label: 'Needs Goals' },
                    { key: 'assigned', label: 'Goals Set' },
                  ] as { key: 'all' | 'pending_goals' | 'assigned'; label: string }[]
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setRosterFilter(f.key)}
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      rosterFilter === f.key
                        ? 'bg-[#17593B] text-white'
                        : 'text-[#54675D] hover:text-[#111D17]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Client List */}
            {loadingClients ? (
              <div className="rounded-2xl bg-white border border-[#DCE7E0] p-10 text-center text-sm text-[#60756A]">
                Loading enrolled clients...
              </div>
            ) : filteredClients.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#DCE7E0] p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-[#8BA396]" />
                <h2 className="mt-3 text-base font-bold text-[#111D17]">
                  {clients.length === 0 ? 'No clients registered yet' : 'No clients match your search'}
                </h2>
                <p className="mt-1 text-sm text-[#60756A]">
                  {clients.length === 0
                    ? 'Once clients sign up via Client Sign In and enter their baseline body composition, they will appear here automatically.'
                    : 'Try clearing your search or changing the roster filter.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredClients.map((client) => {
                  const weightDelta =
                    Math.round((client.latestWeightKg - client.baselineWeightKg) * 10) / 10;
                  return (
                    <article
                      key={client.uid}
                      className="rounded-2xl bg-white border border-[#DCE7E0] p-5 flex flex-col justify-between gap-4 hover:border-[#B6CFC0] transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-[#111D17] truncate">
                              {client.name}
                            </h3>
                            <p className="text-xs text-[#60756A] truncate">
                              {client.email} · Age {client.age} · {client.heightCm} cm
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                              client.hasGoalsAssigned ? 'text-[#17593B]' : 'text-[#C94A5E]'
                            }`}
                          >
                            {client.hasGoalsAssigned ? 'Goals Assigned' : 'Needs Goals'}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-[#4C6256]">
                          Focus: <strong className="text-[#111D17]">{client.fitnessFocus}</strong>
                        </p>

                        <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-[#F3F8F5] p-3">
                          <div>
                            <p className="text-[11px] text-[#60756A]">Baseline</p>
                            <p className="font-mono text-sm font-bold text-[#111D17]">
                              {client.baselineWeightKg.toFixed(1)} kg
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#60756A]">Current</p>
                            <p className="font-mono text-sm font-bold text-[#111D17]">
                              {client.latestWeightKg.toFixed(1)} kg
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#60756A]">Delta</p>
                            <p className="font-mono text-sm font-bold text-[#17593B]">
                              {weightDelta > 0 ? '+' : ''}
                              {weightDelta.toFixed(1)} kg
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => openClientReview(client.uid)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4E2DA] bg-white px-3 py-2 text-xs font-semibold text-[#17593B] hover:bg-[#F1F8F4] transition-colors"
                        >
                          Review Progress
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openClientGoals(client.uid)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#17593B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#124830] transition-colors"
                        >
                          <Target className="h-3.5 w-3.5" />
                          {client.hasGoalsAssigned ? 'Edit Goals' : 'Set Goals'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Authorized Coaches Management (Head Coach only) */}
            {isHeadCoach && (
              <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF7F1] text-[#17593B]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#111D17]">Authorized Coaches</h2>
                    <p className="mt-0.5 text-xs text-[#60756A]">
                      Only emails authorized here (plus your Head Coach email) can activate a Coach
                      account in Firestore after passing your server-side{' '}
                      <span className="font-mono">COACH_ACCESS_CODE</span> check.
                    </p>
                  </div>
                </div>

                {allowlistError && (
                  <div className="rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3 text-xs text-[#A83248]">
                    {allowlistError}
                  </div>
                )}

                <form
                  onSubmit={handleAuthorizeCoach}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    maxLength={100}
                    value={newCoachLabel}
                    onChange={(e) => setNewCoachLabel(e.target.value)}
                    placeholder="Coach name (e.g. Coach Kushal)"
                    className="sm:col-span-4 min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    maxLength={200}
                    value={newCoachEmail}
                    onChange={(e) => setNewCoachEmail(e.target.value)}
                    placeholder="coach@example.com"
                    className="sm:col-span-5 min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm text-[#111D17] focus:border-[#17593B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={allowlistBusy}
                    className="sm:col-span-3 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#17593B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124830] disabled:opacity-60 transition-colors"
                  >
                    <UserPlus className="h-4 w-4" />
                    Authorize Coach
                  </button>
                </form>

                {allowlist.length > 0 && (
                  <div className="divide-y divide-[#EDF3EF] rounded-xl border border-[#E4ECE7]">
                    {allowlist.map((entry) => (
                      <div
                        key={entry.emailHash}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#111D17] truncate">
                            {entry.label}
                          </p>
                          <p className="text-xs text-[#60756A] truncate">{entry.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevokeCoach(entry.emailHash)}
                          aria-label={`Remove ${entry.email} from authorized coaches`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#C94A5E] hover:bg-[#FDF2F4] transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* TAB 2: CLIENT PROGRESS REVIEW */}
        {activeTab === 'review' && (
          <>
            <ClientSelectorBar
              clients={clients}
              selectedClientId={selectedClientId}
              onSelect={setSelectedClientId}
            />

            {!selectedClient ? (
              <div className="rounded-2xl bg-white border border-[#DCE7E0] p-10 text-center text-sm text-[#60756A]">
                Select an enrolled client to inspect their analytics, charts, and measurements.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1 rounded-xl bg-white border border-[#DCE7E0] p-1">
                    {(
                      [
                        { key: 'analytics', label: 'Analytics' },
                        { key: 'dashboard', label: 'Charts & Measurements' },
                        { key: 'profile', label: 'Baseline Profile' },
                      ] as { key: ReviewSubTab; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setReviewSubTab(t.key)}
                        className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          reviewSubTab === t.key
                            ? 'bg-[#17593B] text-white'
                            : 'text-[#54675D] hover:text-[#111D17]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={clientLogs.length === 0}
                      onClick={() =>
                        exportDailyLogsCsv(
                          clientLogs,
                          selectedClient.name,
                          clientGoals?.customHabitName
                        )
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#17593B] hover:bg-[#F1F8F4] disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Logs CSV
                    </button>
                    <button
                      type="button"
                      disabled={clientMeasurements.length === 0}
                      onClick={() =>
                        exportMeasurementsCsv(clientMeasurements, selectedClient.name)
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#17593B] hover:bg-[#F1F8F4] disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Measurements CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('goals')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#17593B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124830] transition-colors whitespace-nowrap"
                    >
                      <Target className="h-3.5 w-3.5" />
                      {selectedClient.hasGoalsAssigned ? 'Edit Goals' : 'Assign Goals'}
                    </button>
                  </div>
                </div>

                {reviewSubTab === 'analytics' && (
                  <AnalyticsView
                    logs={clientLogs}
                    goals={clientGoals}
                    isCoachView
                    onJumpToSetGoals={() => setActiveTab('goals')}
                  />
                )}

                {reviewSubTab === 'dashboard' && (
                  <DashboardView
                    profile={selectedClient}
                    goals={clientGoals}
                    logs={clientLogs}
                    measurements={clientMeasurements}
                    canAddMeasurement={false}
                  />
                )}

                {reviewSubTab === 'profile' && (
                  <section className="rounded-2xl bg-white border border-[#DCE7E0] p-5 sm:p-6 space-y-5">
                    <div>
                      <h2 className="text-lg font-bold text-[#111D17]">{selectedClient.name}</h2>
                      <p className="text-xs text-[#60756A]">
                        {selectedClient.email} · Primary Focus: {selectedClient.fitnessFocus}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                      <BaselineStat label="Age" value={`${selectedClient.age} yrs`} />
                      <BaselineStat label="Height" value={`${selectedClient.heightCm} cm`} />
                      <BaselineStat
                        label="Baseline Weight"
                        value={`${selectedClient.baselineWeightKg.toFixed(1)} kg`}
                      />
                      <BaselineStat
                        label="Baseline Waist"
                        value={`${selectedClient.baselineWaistIn.toFixed(1)} in`}
                      />
                      <BaselineStat
                        label="Baseline Body Fat"
                        value={
                          selectedClient.baselineBodyFatPct > 0
                            ? `${selectedClient.baselineBodyFatPct.toFixed(1)}%`
                            : 'Not provided'
                        }
                      />
                      <BaselineStat
                        label="Baseline Muscle"
                        value={
                          selectedClient.baselineMuscleMassKg > 0
                            ? `${selectedClient.baselineMuscleMassKg.toFixed(1)} kg`
                            : 'Not provided'
                        }
                      />
                      <BaselineStat
                        label="Latest Weight"
                        value={`${selectedClient.latestWeightKg.toFixed(1)} kg`}
                      />
                      <BaselineStat
                        label="Last Daily Log"
                        value={selectedClient.latestLogDate || 'None yet'}
                      />
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 3: COACH-ONLY GOAL EDITOR */}
        {activeTab === 'goals' && (
          <>
            <ClientSelectorBar
              clients={clients}
              selectedClientId={selectedClientId}
              onSelect={setSelectedClientId}
            />

            {!selectedClient ? (
              <div className="rounded-2xl bg-white border border-[#DCE7E0] p-10 text-center text-sm text-[#60756A]">
                Once a client signs up, select them above to assign their personalized goals.
              </div>
            ) : (
              <CoachGoalEditor
                coachUid={coachUid}
                coachName={coachName}
                client={selectedClient}
                existingGoals={clientGoals}
              />
            )}
          </>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DCE7E0] bg-white/95 backdrop-blur-md lg:hidden pb-safe">
        <div className="grid grid-cols-3 h-16">
          {(
            [
              { id: 'clients', label: 'Clients', icon: Users },
              { id: 'review', label: 'Review', icon: BarChart3 },
              { id: 'goals', label: 'Set Goals', icon: Target },
            ] as { id: CoachTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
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
    </div>
  );
};

const ClientSelectorBar: React.FC<{
  clients: ClientProfile[];
  selectedClientId: string;
  onSelect: (uid: string) => void;
}> = ({ clients, selectedClientId, onSelect }) => {
  if (clients.length === 0) return null;
  return (
    <div className="rounded-2xl bg-white border border-[#DCE7E0] p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <label htmlFor="coach-client-select" className="text-xs font-semibold text-[#17593B]">
        Active Client
      </label>
      <select
        id="coach-client-select"
        value={selectedClientId}
        onChange={(e) => onSelect(e.target.value)}
        className="w-full sm:w-80 min-h-[42px] rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2 text-base sm:text-sm font-medium text-[#111D17] focus:border-[#17593B] focus:outline-none"
      >
        {clients.map((c) => (
          <option key={c.uid} value={c.uid}>
            {c.name} ({c.email}) — {c.hasGoalsAssigned ? 'Goals Set' : 'Needs Goals'}
          </option>
        ))}
      </select>
    </div>
  );
};

const BaselineStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl bg-[#EEF7F1] border border-[#D4E6DB] p-3.5">
    <p className="text-xs text-[#54675D]">{label}</p>
    <p className="mt-1 font-mono text-base font-bold text-[#111D17]">{value}</p>
  </div>
);

interface CoachGoalEditorProps {
  coachUid: string;
  coachName: string;
  client: ClientProfile;
  existingGoals: ClientGoals | null;
}

const CoachGoalEditor: React.FC<CoachGoalEditorProps> = ({
  coachUid,
  coachName,
  client,
  existingGoals,
}) => {
  const [proteinTargetG, setProteinTargetG] = useState<number>(100);
  const [gymTargetPerWeek, setGymTargetPerWeek] = useState<number>(4);
  const [cardioTargetPerWeek, setCardioTargetPerWeek] = useState<number>(3);
  const [impulseTargetPerWeek, setImpulseTargetPerWeek] = useState<number>(7);
  const [sleepTargetHrs, setSleepTargetHrs] = useState<number>(8.0);
  const [customHabitName, setCustomHabitName] = useState<string>('');
  const [customHabitTargetPerWeek, setCustomHabitTargetPerWeek] = useState<number>(5);
  const [targetWeightKg, setTargetWeightKg] = useState<number>(0);
  const [targetWaistIn, setTargetWaistIn] = useState<number>(0);
  const [coachNotes, setCoachNotes] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (existingGoals) {
      setProteinTargetG(existingGoals.proteinTargetG);
      setGymTargetPerWeek(existingGoals.gymTargetPerWeek);
      setCardioTargetPerWeek(existingGoals.cardioTargetPerWeek);
      setImpulseTargetPerWeek(existingGoals.impulseTargetPerWeek);
      setSleepTargetHrs(existingGoals.sleepTargetHrs);
      setCustomHabitName(existingGoals.customHabitName || '');
      setCustomHabitTargetPerWeek(existingGoals.customHabitTargetPerWeek || 0);
      setTargetWeightKg(existingGoals.targetWeightKg || 0);
      setTargetWaistIn(existingGoals.targetWaistIn || 0);
      setCoachNotes(existingGoals.coachNotes || '');
    } else {
      setProteinTargetG(Math.round(client.baselineWeightKg * 1.4));
      setGymTargetPerWeek(4);
      setCardioTargetPerWeek(3);
      setImpulseTargetPerWeek(7);
      setSleepTargetHrs(8.0);
      setCustomHabitName('');
      setCustomHabitTargetPerWeek(0);
      setTargetWeightKg(0);
      setTargetWaistIn(0);
      setCoachNotes('');
    }
    setSavedMsg(null);
    setError(null);
  }, [client.uid, client.baselineWeightKg, existingGoals]);

  async function handleSaveGoals(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await saveClientGoalsAsCoach(coachUid, coachName, client.uid, {
        proteinTargetG,
        gymTargetPerWeek,
        cardioTargetPerWeek,
        impulseTargetPerWeek,
        sleepTargetHrs,
        customHabitName: customHabitName.trim(),
        customHabitTargetPerWeek: customHabitName.trim() ? customHabitTargetPerWeek : 0,
        targetWeightKg,
        targetWaistIn,
        coachNotes,
      });
      setSavedMsg(`Goals updated for ${client.name} and synced live to their tracker.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save client goals.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white border border-[#DCE7E0] overflow-hidden">
      <div className="bg-[#17593B] p-5 sm:p-6 text-white">
        <p className="text-xs text-[#C2E3D0]">Coach-Exclusive Control</p>
        <h2 className="mt-1 text-xl font-bold">Assign Goals for {client.name}</h2>
        <p className="mt-1 text-xs text-[#D6EBDE]">
          Baseline: {client.baselineWeightKg.toFixed(1)} kg · Waist{' '}
          {client.baselineWaistIn.toFixed(1)} in · Age {client.age} · {client.fitnessFocus}
        </p>
      </div>

      <form onSubmit={handleSaveGoals} className="p-5 sm:p-6 space-y-6">
        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3.5 text-xs text-[#A83248]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {savedMsg && (
          <div className="flex items-start gap-2 rounded-xl bg-[#EEF7F1] border border-[#CDE3D5] p-3.5 text-xs font-medium text-[#17593B]">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="g-protein" className="block text-xs font-semibold text-[#304439]">
              Daily Protein Target (g/day)
            </label>
            <input
              id="g-protein"
              type="number"
              required
              min={20}
              max={400}
              value={proteinTargetG}
              onChange={(e) => setProteinTargetG(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="g-gym" className="block text-xs font-semibold text-[#304439]">
              Gym Workouts (days/week)
            </label>
            <input
              id="g-gym"
              type="number"
              required
              min={0}
              max={7}
              value={gymTargetPerWeek}
              onChange={(e) => setGymTargetPerWeek(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="g-cardio" className="block text-xs font-semibold text-[#304439]">
              Cardio 20–30m (days/week)
            </label>
            <input
              id="g-cardio"
              type="number"
              required
              min={0}
              max={7}
              value={cardioTargetPerWeek}
              onChange={(e) => setCardioTargetPerWeek(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="g-impulse" className="block text-xs font-semibold text-[#304439]">
              Impulse Control (days/week)
            </label>
            <input
              id="g-impulse"
              type="number"
              required
              min={0}
              max={7}
              value={impulseTargetPerWeek}
              onChange={(e) => setImpulseTargetPerWeek(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="g-sleep" className="block text-xs font-semibold text-[#304439]">
              Sleep Target (hrs/night)
            </label>
            <input
              id="g-sleep"
              type="number"
              step="0.5"
              required
              min={4}
              max={14}
              value={sleepTargetHrs}
              onChange={(e) => setSleepTargetHrs(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] focus:border-[#17593B] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-4 border-t border-[#EBF2EE]">
          <div className="sm:col-span-2">
            <label htmlFor="g-custom-name" className="block text-xs font-semibold text-[#304439]">
              Custom 4th Habit{' '}
              <span className="font-normal text-[#7B9085]">
                optional (e.g., 10k Steps, Mobility)
              </span>
            </label>
            <input
              id="g-custom-name"
              type="text"
              maxLength={40}
              value={customHabitName}
              onChange={(e) => setCustomHabitName(e.target.value)}
              placeholder="Leave blank to hide"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm text-[#111D17] placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="g-custom-freq" className="block text-xs font-semibold text-[#304439]">
              Custom Habit (days/wk)
            </label>
            <input
              id="g-custom-freq"
              type="number"
              min={0}
              max={7}
              disabled={!customHabitName.trim()}
              value={customHabitTargetPerWeek}
              onChange={(e) => setCustomHabitTargetPerWeek(Number(e.target.value))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17] disabled:bg-[#F4F8F5] disabled:text-[#8CA095]"
            />
          </div>

          <div>
            <label htmlFor="g-weight" className="block text-xs font-semibold text-[#304439]">
              Target Weight (kg) <span className="font-normal text-[#7B9085]">opt</span>
            </label>
            <input
              id="g-weight"
              type="number"
              step="0.1"
              min={0}
              max={350}
              value={targetWeightKg || ''}
              onChange={(e) => setTargetWeightKg(Number(e.target.value) || 0)}
              placeholder="e.g. 85.0"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17]"
            />
          </div>

          <div>
            <label htmlFor="g-waist" className="block text-xs font-semibold text-[#304439]">
              Target Waist (in) <span className="font-normal text-[#7B9085]">opt</span>
            </label>
            <input
              id="g-waist"
              type="number"
              step="0.1"
              min={0}
              max={90}
              value={targetWaistIn || ''}
              onChange={(e) => setTargetWaistIn(Number(e.target.value) || 0)}
              placeholder="e.g. 34.0"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] px-3.5 py-2 text-base sm:text-sm font-mono text-[#111D17]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="g-notes" className="block text-xs font-semibold text-[#304439]">
            Coach Focus Notes &amp; Directives (shown on client&apos;s Analytics screen)
          </label>
          <textarea
            id="g-notes"
            rows={3}
            maxLength={600}
            value={coachNotes}
            onChange={(e) => setCoachNotes(e.target.value)}
            placeholder="e.g., Prioritize hitting 110g protein daily and 4 strength sessions this week."
            className="mt-1.5 w-full rounded-xl border border-[#D4E2DA] px-3.5 py-2.5 text-base sm:text-sm text-[#111D17] placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-60 transition-colors"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? 'Saving Goals...' : `Save Goals for ${client.name}`}
          </button>
        </div>
      </form>
    </section>
  );
};

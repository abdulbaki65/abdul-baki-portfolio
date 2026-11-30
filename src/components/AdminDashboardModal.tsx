import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookMarked,
  CalendarDays,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface DailyVisitRow {
  visit_date: string;
  count: number;
}

interface ChatLogRow {
  id: number;
  question: string;
  reply: string;
  created_at: string | null;
}

interface GuestbookEntryRow {
  id: number;
  name: string;
  role: string;
  message: string;
  approved: number;
  created_at: string | null;
}

interface AdminAnalyticsData {
  today_date: string;
  today_visits: number;
  total_visits: number;
  total_questions: number;
  daily_visits: DailyVisitRow[];
  chat_logs: ChatLogRow[];
  guestbook_entries: GuestbookEntryRow[];
}

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatDhakaTimestamp(raw: string | null): string {
  if (!raw) return '—';
  // SQLite CURRENT_TIMESTAMP returns "YYYY-MM-DD HH:MM:SS" in UTC
  const normalized = raw.includes('T')
    ? raw
    : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }

  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(parsed);
  } catch {
    return raw;
  }
}

export function AdminDashboardModal({
  isOpen,
  onClose,
}: AdminDashboardModalProps) {
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Held strictly in component memory while unlocked — never persisted to localStorage
  const [sessionPassword, setSessionPassword] = useState<string | null>(null);
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [moderatingId, setModeratingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const passwordFieldRef = useRef<HTMLInputElement | null>(null);

  const handleLockAndClose = () => {
    setPasswordInput('');
    setShowPassword(false);
    setSessionPassword(null);
    setData(null);
    setError(null);
    setLastSyncedAt(null);
    setIsLoading(false);
    setModeratingId(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      passwordFieldRef.current?.focus();
    }, 120);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleLockAndClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const fetchAnalytics = async (
    passwordToUse: string,
    moderation?: {
      action: 'approve_guestbook' | 'delete_guestbook';
      id: number;
    }
  ) => {
    if (moderation) {
      setModeratingId(moderation.id);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(
          moderation
            ? {
                password: passwordToUse,
                action: moderation.action,
                id: moderation.id,
              }
            : { password: passwordToUse }
        ),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError(
          'Admin API is active only on Cloudflare Pages with ADMIN_PASSWORD and D1 (DB) configured.'
        );
        return;
      }

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof payload?.error === 'string' && payload.error.trim()
            ? payload.error.trim()
            : 'Invalid password';
        if (response.status === 401) {
          setSessionPassword(null);
          setData(null);
        }
        setError(message);
        return;
      }

      setSessionPassword(passwordToUse);
      setPasswordInput('');
      setData({
        today_date: String(payload?.today_date ?? ''),
        today_visits: Number(payload?.today_visits ?? 0),
        total_visits: Number(payload?.total_visits ?? 0),
        total_questions: Number(payload?.total_questions ?? 0),
        daily_visits: Array.isArray(payload?.daily_visits)
          ? payload.daily_visits
          : [],
        chat_logs: Array.isArray(payload?.chat_logs) ? payload.chat_logs : [],
        guestbook_entries: Array.isArray(payload?.guestbook_entries)
          ? payload.guestbook_entries
          : [],
      });
      setLastSyncedAt(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Dhaka',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(new Date())
      );

      if (moderation) {
        window.dispatchEvent(new CustomEvent('guestbook-updated'));
      }
    } catch {
      setError('Unable to reach /api/admin. Check your connection and try again.');
    } finally {
      setIsLoading(false);
      setModeratingId(null);
    }
  };

  const handleUnlockSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passwordInput.trim() || isLoading) return;
    void fetchAnalytics(passwordInput);
  };

  const handleRefresh = () => {
    if (!sessionPassword || isLoading || moderatingId !== null) return;
    void fetchAnalytics(sessionPassword);
  };

  const handleModerateGuestbook = (
    action: 'approve_guestbook' | 'delete_guestbook',
    id: number
  ) => {
    if (!sessionPassword || isLoading || moderatingId !== null) return;
    void fetchAnalytics(sessionPassword, { action, id });
  };

  const maxDailyCount =
    data && data.daily_visits.length > 0
      ? Math.max(...data.daily_visits.map((row) => row.count), 1)
      : 1;

  const isUnlocked = Boolean(sessionPassword && data);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-dashboard-title"
          onClick={handleLockAndClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060C]/85 p-3 backdrop-blur-md sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[#00E5FF]/35 bg-[#0C1324] shadow-[0_24px_80px_-14px_rgba(0,0,0,0.9),0_0_40px_-16px_rgba(0,229,255,0.28)] ${
              isUnlocked ? 'max-w-4xl' : 'max-w-md'
            }`}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0F172A]/95 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
                  {isUnlocked ? (
                    <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wider text-[#00E5FF]">
                    {isUnlocked ? 'PORTFOLIO ANALYTICS' : 'RESTRICTED ACCESS'}
                  </p>
                  <h2
                    id="admin-dashboard-title"
                    className="font-display truncate text-base font-bold text-slate-50 sm:text-lg"
                  >
                    {isUnlocked ? 'Mini Admin Dashboard' : 'Admin Unlock'}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isUnlocked && (
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={isLoading}
                    aria-label="Refresh analytics"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00E5FF]/60 hover:text-[#00E5FF] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">Refresh</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLockAndClose}
                  aria-label={isUnlocked ? 'Lock and close dashboard' : 'Close modal'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-[#FFB300]/60 hover:text-[#FFB300] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  {isUnlocked ? (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lock / Close</span>
                    </>
                  ) : (
                    <X className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Subtle PCB hairline */}
            <svg
              aria-hidden="true"
              className="h-2 w-full shrink-0 bg-[#070B14]"
              viewBox="0 0 600 8"
              fill="none"
              preserveAspectRatio="none"
            >
              <path
                d="M0 4 H210 L220 1.5 H380 L390 4 H600"
                stroke="#00E5FF"
                strokeOpacity="0.35"
                strokeWidth="1"
              />
            </svg>

            {/* Body */}
            {!sessionPassword || !data ? (
              <form
                onSubmit={handleUnlockSubmit}
                className="space-y-4 px-5 py-6 sm:px-6"
              >
                <p className="text-sm leading-relaxed text-slate-300">
                  Enter your admin password to view live Cloudflare D1 visitor
                  counts and KHIORA AI question history.
                </p>

                <div>
                  <label
                    htmlFor="admin-password-input"
                    className="mb-1.5 block text-xs font-semibold text-slate-300"
                  >
                    Admin Password
                  </label>
                  <div className="relative">
                    <input
                      ref={passwordFieldRef}
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      disabled={isLoading}
                      placeholder="Enter ADMIN_PASSWORD"
                      className="min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#070B14] py-2.5 pl-3.5 pr-11 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/20 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-[#00E5FF]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading || !passwordInput.trim()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-sm font-bold text-[#070B14] transition-all hover:bg-cyan-300 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  {isLoading ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Unlock</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                )}

                {/* 3 Summary KPI Cards */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#00E5FF]/30 bg-[#070B14]/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Today&apos;s Visits
                      </span>
                      <TrendingUp
                        className="h-4 w-4 text-[#00E5FF]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 font-display text-3xl font-bold text-[#00E5FF] tabular-nums">
                      {data.today_visits.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      BD Date: {data.today_date || '—'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#070B14]/80 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Total Visits
                      </span>
                      <Users
                        className="h-4 w-4 text-slate-300"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 font-display text-3xl font-bold text-slate-50 tabular-nums">
                      {data.total_visits.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      All-time D1 sessions
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#FFB300]/30 bg-[#FFB300]/[0.06] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-amber-200/85">
                        Total AI Questions
                      </span>
                      <MessageSquareText
                        className="h-4 w-4 text-[#FFB300]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 font-display text-3xl font-bold text-[#FFB300] tabular-nums">
                      {data.total_questions.toLocaleString()}
                    </p>
                    <p className="mt-1 text-[11px] text-amber-100/70">
                      Logged in KHIORA chat_logs
                    </p>
                  </div>
                </div>

                {/* Daily Visitors + KHIORA Q&A History */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Daily Visitors Table */}
                  <section className="rounded-xl border border-slate-800/90 bg-[#070B14]/75 p-4 lg:col-span-5">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                      <div className="flex items-center gap-2">
                        <CalendarDays
                          className="h-4 w-4 text-[#00E5FF]"
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-sm font-bold text-slate-100">
                          Daily Visitors
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        Last 14 days
                      </span>
                    </div>

                    {data.daily_visits.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No visitor records yet.
                      </p>
                    ) : (
                      <div className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pr-1">
                        {data.daily_visits.map((row) => {
                          const isToday = row.visit_date === data.today_date;
                          const widthPct = Math.max(
                            6,
                            Math.round((row.count / maxDailyCount) * 100)
                          );

                          return (
                            <div
                              key={row.visit_date}
                              className={`rounded-lg border px-3 py-2 ${
                                isToday
                                  ? 'border-[#00E5FF]/35 bg-[#00E5FF]/[0.07]'
                                  : 'border-slate-800/80 bg-[#0F172A]/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-display font-semibold text-slate-200 tabular-nums">
                                  {row.visit_date}
                                  {isToday && (
                                    <span className="ml-2 text-[10px] font-semibold text-[#00E5FF]">
                                      Today
                                    </span>
                                  )}
                                </span>
                                <span className="font-display font-bold text-slate-50 tabular-nums">
                                  {row.count.toLocaleString()}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                                <div
                                  className={`h-full rounded-full ${
                                    isToday ? 'bg-[#00E5FF]' : 'bg-cyan-500/55'
                                  }`}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* KHIORA Q&A History Feed */}
                  <section className="rounded-xl border border-slate-800/90 bg-[#070B14]/75 p-4 lg:col-span-7">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                      <div className="flex items-center gap-2">
                        <MessageSquareText
                          className="h-4 w-4 text-[#FFB300]"
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-sm font-bold text-slate-100">
                          KHIORA Q&amp;A History
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        Latest {data.chat_logs.length}
                      </span>
                    </div>

                    {data.chat_logs.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        No KHIORA conversations logged yet.
                      </p>
                    ) : (
                      <div className="font-bn mt-3 max-h-[340px] space-y-3 overflow-y-auto pr-1">
                        {data.chat_logs.map((entry) => (
                          <article
                            key={entry.id}
                            className="rounded-xl border border-slate-800/90 bg-[#0F172A]/65 p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="font-display font-semibold text-[#00E5FF] tabular-nums">
                                #{entry.id}
                              </span>
                              <time className="tabular-nums">
                                {formatDhakaTimestamp(entry.created_at)}
                              </time>
                            </div>

                            <div className="mt-2 space-y-2 text-xs leading-relaxed">
                              <div className="rounded-lg border border-[#00E5FF]/20 bg-[#00E5FF]/[0.06] px-3 py-2 text-slate-100 whitespace-pre-wrap break-words">
                                <span className="mr-1.5 font-display text-[11px] font-bold text-[#00E5FF]">
                                  Q:
                                </span>
                                {entry.question}
                              </div>

                              <div className="rounded-lg border border-slate-800/90 bg-[#070B14]/75 px-3 py-2 text-slate-300 whitespace-pre-wrap break-words">
                                <span className="mr-1.5 font-display text-[11px] font-bold text-[#FFB300]">
                                  A:
                                </span>
                                {entry.reply}
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* Guestbook Approvals Moderation Section */}
                <section className="rounded-xl border border-slate-800/90 bg-[#070B14]/75 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                    <div className="flex items-center gap-2">
                      <BookMarked
                        className="h-4 w-4 text-[#00E5FF]"
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-sm font-bold text-slate-100">
                        Guestbook Approvals
                      </h3>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] tabular-nums">
                      <span className="font-semibold text-[#FFB300]">
                        Pending:{' '}
                        {
                          data.guestbook_entries.filter(
                            (item) => item.approved !== 1
                          ).length
                        }
                      </span>
                      <span className="text-slate-400">
                        Total: {data.guestbook_entries.length}
                      </span>
                    </div>
                  </div>

                  {data.guestbook_entries.length === 0 ? (
                    <p className="py-7 text-center text-xs text-slate-400">
                      No guestbook reviews submitted yet.
                    </p>
                  ) : (
                    <div className="font-bn mt-3 max-h-[320px] space-y-3 overflow-y-auto pr-1">
                      {data.guestbook_entries.map((entry) => {
                        const isApproved = entry.approved === 1;
                        const isBusy = moderatingId === entry.id;

                        return (
                          <article
                            key={entry.id}
                            className={`rounded-xl border p-3.5 ${
                              isApproved
                                ? 'border-slate-800/90 bg-[#0F172A]/60'
                                : 'border-[#FFB300]/35 bg-[#FFB300]/[0.06]'
                            }`}
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                  <span className="font-bold text-slate-100">
                                    {entry.name}
                                  </span>
                                  {entry.role && (
                                    <span className="text-slate-400">
                                      • {entry.role}
                                    </span>
                                  )}
                                  <span
                                    className={`font-display text-[11px] font-semibold ${
                                      isApproved
                                        ? 'text-[#00E5FF]'
                                        : 'text-[#FFB300]'
                                    }`}
                                  >
                                    [{isApproved ? 'Approved' : 'Pending'}]
                                  </span>
                                </div>

                                <p className="mt-2 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                                  “{entry.message}”
                                </p>

                                <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                                  #{entry.id} •{' '}
                                  {formatDhakaTimestamp(entry.created_at)}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {!isApproved && (
                                  <button
                                    type="button"
                                    disabled={isBusy || moderatingId !== null}
                                    onClick={() =>
                                      handleModerateGuestbook(
                                        'approve_guestbook',
                                        entry.id
                                      )
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] transition-colors hover:bg-[#00E5FF] hover:text-[#070B14] disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                                  >
                                    {isBusy ? (
                                      <Loader2
                                        className="h-3.5 w-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Check
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>Approve ✓</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={isBusy || moderatingId !== null}
                                  onClick={() =>
                                    handleModerateGuestbook(
                                      'delete_guestbook',
                                      entry.id
                                    )
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500 hover:text-white disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
                                >
                                  {isBusy ? (
                                    <Loader2
                                      className="h-3.5 w-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Trash2
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>Delete ✕</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                {lastSyncedAt && (
                  <p className="text-right text-[11px] text-slate-500 tabular-nums">
                    Last synced (Asia/Dhaka): {lastSyncedAt}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

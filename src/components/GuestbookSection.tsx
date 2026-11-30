import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Quote,
  Send,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { TRANSLATIONS } from '../data/translations';

interface GuestbookEntry {
  id: number;
  name: string;
  role: string;
  message: string;
  created_at: string | null;
}

const MAX_NAME_LENGTH = 60;
const MAX_ROLE_LENGTH = 60;
const MAX_MESSAGE_LENGTH = 300;

function getMonogram(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = Array.from(words[0])[0] ?? '';
    const second = Array.from(words[1])[0] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  return Array.from(cleaned).slice(0, 2).join('').toUpperCase();
}

function formatReviewDate(raw: string | null, isBn: boolean): string {
  if (!raw) return '';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return raw;

  try {
    return new Intl.DateTimeFormat(isBn ? 'bn-BD' : 'en-GB', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return raw;
  }
}

export function GuestbookSection() {
  const { lang, isBn } = useLanguage();
  const t = TRANSLATIONS[lang].guestbook;

  const [entries, setEntries] = useState<GuestbookEntry[]>([]);
  const [isLoadingEntries, setIsLoadingEntries] = useState(true);

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const loadApprovedEntries = useCallback(async () => {
    try {
      const response = await fetch('/api/guestbook', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        setEntries([]);
        return;
      }
      const data = await response.json().catch(() => null);
      if (Array.isArray(data?.entries)) {
        setEntries(data.entries);
      }
    } catch {
      // Silently handle offline or local preview environments
    } finally {
      setIsLoadingEntries(false);
    }
  }, []);

  useEffect(() => {
    void loadApprovedEntries();

    const handleGuestbookUpdated = () => {
      void loadApprovedEntries();
    };
    window.addEventListener('guestbook-updated', handleGuestbookUpdated);
    return () =>
      window.removeEventListener('guestbook-updated', handleGuestbookUpdated);
  }, [loadApprovedEntries]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    const trimmedRole = role.trim();
    const trimmedMessage = message.trim();

    setFormError(null);
    setSubmittedSuccess(false);

    if (!trimmedName) {
      setFormError(t.validation.nameRequired);
      return;
    }
    if (trimmedName.length > MAX_NAME_LENGTH) {
      setFormError(t.validation.nameTooLong);
      return;
    }
    if (trimmedRole.length > MAX_ROLE_LENGTH) {
      setFormError(t.validation.roleTooLong);
      return;
    }
    if (!trimmedMessage) {
      setFormError(t.validation.messageRequired);
      return;
    }
    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setFormError(t.validation.messageTooLong);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/guestbook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: trimmedName,
          role: trimmedRole,
          message: trimmedMessage,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setFormError(t.previewNote);
        return;
      }

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        const serverErr =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : t.errorFallback;
        setFormError(serverErr);
        return;
      }

      setSubmittedSuccess(true);
      setName('');
      setRole('');
      setMessage('');
    } catch {
      setFormError(t.errorFallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="guestbook"
      className={`relative mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-22 ${isBn ? 'font-bn' : ''}`}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Section Heading */}
        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-wider text-[#00E5FF]">
            {t.kicker}
          </p>
          <h2
            className={`${isBn ? 'font-bn leading-snug' : 'font-display'} mt-2 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl`}
            style={{ textWrap: 'balance' }}
          >
            {t.headingMain}
            {t.headingAccent && (
              <>
                {' '}
                <span className="font-bn font-bold text-[#00E5FF]">
                  {t.headingAccent}
                </span>
              </>
            )}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            {t.subtitle}
          </p>
        </div>

        {/* Compact Submission Card */}
        <div className="glass-card mt-8 rounded-2xl border border-[#00E5FF]/25 p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
              <MessageSquarePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                className={`${isBn ? 'font-bn' : 'font-display'} text-lg font-bold text-slate-50`}
              >
                {t.formTitle}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-400 sm:text-sm">
                {t.formSubtitle}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="guestbook-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  {t.labelName} <span className="text-[#00E5FF]">*</span>
                </label>
                <input
                  id="guestbook-name"
                  type="text"
                  maxLength={MAX_NAME_LENGTH}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  disabled={isSubmitting}
                  placeholder={t.placeholderName}
                  className="min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#070B14]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="guestbook-role"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  {t.labelRole}
                </label>
                <input
                  id="guestbook-role"
                  type="text"
                  maxLength={MAX_ROLE_LENGTH}
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  disabled={isSubmitting}
                  placeholder={t.placeholderRole}
                  className="min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#070B14]/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/20 disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="guestbook-message"
                  className="block text-xs font-semibold text-slate-300"
                >
                  {t.labelMessage} <span className="text-[#00E5FF]">*</span>
                </label>
                <span className="font-display text-[11px] text-slate-500 tabular-nums">
                  {message.length}/{MAX_MESSAGE_LENGTH}
                </span>
              </div>
              <textarea
                id="guestbook-message"
                rows={3}
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                placeholder={t.placeholderMessage}
                className="w-full resize-none rounded-xl border border-slate-700/80 bg-[#070B14]/90 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 transition-colors focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/20 disabled:opacity-60"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            {submittedSuccess && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-3 text-xs leading-relaxed text-cyan-100 sm:text-sm"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#00E5FF]"
                  aria-hidden="true"
                />
                <span>{t.successMessage}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2.5 text-sm font-bold text-[#070B14] shadow-[0_8px_24px_-8px_rgba(0,229,255,0.55)] transition-all hover:bg-cyan-300 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 sm:w-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>{t.submittingButton}</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{t.submitButton}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Approved Reviews Grid */}
        <div className="mt-10">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h3
              className={`${isBn ? 'font-bn' : 'font-display'} text-base font-bold text-slate-200 sm:text-lg`}
            >
              {t.reviewsHeading}
            </h3>
            {entries.length > 0 && (
              <span className="font-display text-xs font-semibold text-[#00E5FF] tabular-nums">
                {entries.length}
              </span>
            )}
          </div>

          {isLoadingEntries ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="glass-card h-44 animate-pulse rounded-2xl p-5"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-slate-800" />
                    <div className="space-y-2 flex-1">
                      <div className="h-3.5 w-28 rounded bg-slate-800" />
                      <div className="h-2.5 w-20 rounded bg-slate-800/80" />
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-3 w-full rounded bg-slate-800/80" />
                    <div className="h-3 w-4/5 rounded bg-slate-800/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="glass-card rounded-2xl border border-slate-800/90 px-6 py-10 text-center">
              <Quote
                className="mx-auto h-7 w-7 text-[#00E5FF]/50"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm text-slate-400">{t.emptyState}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {entries.map((entry, idx) => {
                const isAmber = idx % 2 === 1;
                const formattedDate = formatReviewDate(entry.created_at, isBn);

                return (
                  <article
                    key={entry.id}
                    className="glass-card glass-card-hover flex h-full flex-col justify-between rounded-2xl p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Glowing Monogram Initial Badge */}
                          <div
                            aria-hidden="true"
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-display text-sm font-bold tracking-tight ${
                              isAmber
                                ? 'border-[#FFB300]/45 bg-[#FFB300]/12 text-[#FFB300] shadow-[0_0_20px_-6px_rgba(255,179,0,0.65)]'
                                : 'border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF] shadow-[0_0_20px_-6px_rgba(0,229,255,0.65)]'
                            }`}
                          >
                            {getMonogram(entry.name)}
                          </div>

                          <div className="min-w-0">
                            <h4 className="font-bn truncate text-sm font-bold text-slate-50 sm:text-base">
                              {entry.name}
                            </h4>
                            <p className="font-bn truncate text-xs text-slate-400">
                              {entry.role || t.defaultRole}
                            </p>
                          </div>
                        </div>

                        <Quote
                          className={`h-4 w-4 shrink-0 ${
                            isAmber ? 'text-[#FFB300]/55' : 'text-[#00E5FF]/55'
                          }`}
                          aria-hidden="true"
                        />
                      </div>

                      <blockquote className="font-bn mt-4 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                        “{entry.message}”
                      </blockquote>
                    </div>

                    {formattedDate && (
                      <div className="mt-4 border-t border-slate-800/80 pt-3">
                        <time className="text-[11px] font-medium text-slate-500 tabular-nums">
                          {formattedDate}
                        </time>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>
    </section>
  );
}

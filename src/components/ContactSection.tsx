import {
  ExternalLink,
  Instagram,
  MessageCircle,
  Phone,
  QrCode,
  Send,
  Share2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import {
  PHONE_DISPLAY,
  PHONE_HREF,
  SOCIAL_CHANNELS,
  type SocialChannel,
} from '../data/portfolioData';
import { TRANSLATIONS } from '../data/translations';

function SocialIcon({ type }: { type: SocialChannel['type'] }) {
  const cls = 'h-5 w-5 text-[#00E5FF]';
  switch (type) {
    case 'whatsapp':
      return <MessageCircle className={cls} aria-hidden="true" />;
    case 'facebook':
      return <Share2 className={cls} aria-hidden="true" />;
    case 'instagram':
      return <Instagram className={cls} aria-hidden="true" />;
    case 'telegram':
      return <Send className={cls} aria-hidden="true" />;
  }
}

interface ContactSectionProps {
  onOpenDigitalCard: () => void;
}

export function ContactSection({ onOpenDigitalCard }: ContactSectionProps) {
  const { lang, isBn } = useLanguage();
  const t = TRANSLATIONS[lang].contact;
  const cardText = TRANSLATIONS[lang].digitalCard;

  return (
    <section
      id="contact"
      className={`relative mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-22 ${isBn ? 'font-bn' : ''}`}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-[#00E5FF]">
            {t.kicker}
          </p>
          <h2
            className={`${isBn ? 'font-bn leading-snug' : 'font-display'} mt-2 text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl`}
            style={{ textWrap: 'balance' }}
          >
            {t.heading}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400 sm:text-base">
            {t.subtitle}
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-2xl">
          <div className="glass-card flex flex-col rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3
                className={`${isBn ? 'font-bn' : 'font-display'} text-xl font-bold text-slate-50`}
              >
                {t.connectTitle}
              </h3>
              <button
                type="button"
                onClick={onOpenDigitalCard}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FFB300]/45 bg-[#FFB300]/10 px-3 py-1.5 text-xs font-semibold text-[#FFB300] transition-colors hover:bg-[#FFB300] hover:text-[#070B14] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB300]"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{cardText.buttonLabel}</span>
              </button>
            </div>
            <p className="mt-1.5 text-sm text-slate-400">{t.connectSubtitle}</p>

            {/* Primary Call Now Card */}
            <a
              href={PHONE_HREF}
              className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/12 p-4 transition-all duration-150 hover:border-[#00E5FF] hover:bg-[#00E5FF]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF] text-[#070B14]">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#00E5FF]">
                    {t.callNow}
                  </span>
                  <span className="font-display block text-lg font-bold tracking-wide text-slate-50 tabular-nums">
                    {PHONE_DISPLAY}
                  </span>
                </div>
              </div>
              <span className="rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-bold text-[#070B14] whitespace-nowrap shrink-0">
                {t.dial}
              </span>
            </a>

            {/* Direct Social Links */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SOCIAL_CHANNELS.map((channel) => (
                <a
                  key={channel.id}
                  href={channel.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#070B14]/60 px-4 py-3.5 transition-colors duration-150 hover:border-[#00E5FF]/45 hover:bg-slate-900/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 transition-colors group-hover:border-[#00E5FF]/35">
                      <SocialIcon type={channel.type} />
                    </div>
                    <div className="min-w-0">
                      <span className="font-sans block text-sm font-semibold text-slate-100">
                        {channel.platform}
                      </span>
                      <span className="font-sans block truncate text-xs text-slate-400">
                        {channel.displayPrimary}
                        {channel.displaySecondary &&
                          channel.id === 'whatsapp' && (
                            <>
                              {' '}
                              <span aria-hidden="true">•</span>{' '}
                              {channel.displaySecondary}
                            </>
                          )}
                      </span>
                    </div>
                  </div>
                  <ExternalLink
                    className="h-4 w-4 shrink-0 text-slate-500 transition-colors group-hover:text-[#00E5FF]"
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

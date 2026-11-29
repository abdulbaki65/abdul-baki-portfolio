import { Lock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { TRANSLATIONS } from '../data/translations';

interface FooterProps {
  onOpenAdmin: () => void;
}

export function Footer({ onOpenAdmin }: FooterProps) {
  const { lang, isBn } = useLanguage();
  const t = TRANSLATIONS[lang].footer;

  return (
    <footer
      className={`relative z-10 border-t border-slate-800/80 bg-[#070B14]/85 ${isBn ? 'font-bn' : ''}`}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-center sm:flex-row sm:px-8 sm:text-left">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <p>
            {t.copyright}{' '}
            <span className="mx-1.5 text-[#00E5FF]/70" aria-hidden="true">
              •
            </span>{' '}
            {t.location}
          </p>
          <button
            type="button"
            onClick={onOpenAdmin}
            aria-label="Open Admin Analytics Dashboard"
            title="Admin Analytics"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-800/70 hover:text-[#00E5FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <a
          href="#home"
          className="text-xs font-medium text-slate-400 transition-colors hover:text-[#00E5FF] whitespace-nowrap"
        >
          {t.backToTop}
        </a>
      </div>
    </footer>
  );
}

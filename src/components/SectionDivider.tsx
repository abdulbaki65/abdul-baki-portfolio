import { useId } from 'react';

interface SectionDividerProps {
  variant?: 'sine' | 'circuit';
  accent?: 'cyan' | 'amber';
}

const SINE_WAVE_PATH =
  'M 0 16 H 420 C 440 16, 445 4, 465 4 C 485 4, 495 28, 515 28 C 535 28, 545 4, 565 4 C 585 4, 595 28, 615 28 C 635 28, 645 4, 665 4 C 685 4, 695 28, 715 28 C 735 28, 745 16, 765 16 H 1200';

const CIRCUIT_TRACE_PATH =
  'M 0 16 H 460 L 478 8 H 560 L 574 16 H 626 L 640 24 H 722 L 740 16 H 1200';

export function SectionDivider({
  variant = 'sine',
  accent = 'cyan',
}: SectionDividerProps) {
  const uid = useId();
  const strokeColor = accent === 'amber' ? '#FFB300' : '#00E5FF';
  const pulseColor = accent === 'amber' ? '#FFD54F' : '#67F3FF';
  const glowColor =
    accent === 'amber' ? 'rgba(255, 179, 0, 0.7)' : 'rgba(0, 229, 255, 0.8)';

  const gradId = `divider-grad-${variant}-${uid}`;
  const pulseGradId = `divider-pulse-${variant}-${uid}`;

  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-6xl px-6 py-2 sm:px-8"
    >
      {variant === 'sine' ? (
        <svg
          className="h-9 w-full overflow-visible"
          viewBox="0 0 1200 32"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
              <stop offset="22%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="50%" stopColor={strokeColor} stopOpacity="0.55" />
              <stop offset="78%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={pulseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
              <stop offset="18%" stopColor={strokeColor} stopOpacity="0.85" />
              <stop offset="50%" stopColor={pulseColor} stopOpacity="1" />
              <stop offset="82%" stopColor={strokeColor} stopOpacity="0.85" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Baseline 0V reference axis */}
          <line
            x1="0"
            y1="16"
            x2="1200"
            y2="16"
            stroke="rgba(148,163,184,0.12)"
            strokeWidth="1"
          />

          {/* Base 50Hz AC sine wave */}
          <path
            d={SINE_WAVE_PATH}
            stroke={`url(#${gradId})`}
            strokeWidth="1.4"
            strokeLinecap="round"
          />

          {/* Animated glowing 50Hz AC current pulse flowing along the sine wave */}
          <path
            d={SINE_WAVE_PATH}
            stroke={`url(#${pulseGradId})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            className="animate-ac-wave-pulse"
            style={{
              filter: `drop-shadow(0 0 5px ${glowColor})`,
            }}
          />

          {/* Subtle trailing secondary pulse */}
          <path
            d={SINE_WAVE_PATH}
            stroke={`url(#${pulseGradId})`}
            strokeWidth="1.4"
            strokeOpacity="0.65"
            strokeLinecap="round"
            className="animate-ac-wave-secondary"
          />

          {/* Waveform terminal nodes */}
          <circle
            cx="420"
            cy="16"
            r="2.6"
            fill={strokeColor}
            className="animate-ac-node"
          />
          <circle
            cx="765"
            cy="16"
            r="2.6"
            fill={strokeColor}
            className="animate-ac-node"
          />
        </svg>
      ) : (
        <svg
          className="h-9 w-full overflow-visible"
          viewBox="0 0 1200 32"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
              <stop offset="20%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="50%" stopColor={strokeColor} stopOpacity="0.55" />
              <stop offset="80%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={pulseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0" />
              <stop offset="20%" stopColor={strokeColor} stopOpacity="0.85" />
              <stop offset="50%" stopColor={pulseColor} stopOpacity="1" />
              <stop offset="80%" stopColor={strokeColor} stopOpacity="0.85" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
          </defs>

          <path
            d={CIRCUIT_TRACE_PATH}
            stroke={`url(#${gradId})`}
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Animated traveling signal along circuit divider */}
          <path
            d={CIRCUIT_TRACE_PATH}
            stroke={`url(#${pulseGradId})`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-circuit-pulse"
            style={{
              filter: `drop-shadow(0 0 4px ${glowColor})`,
            }}
          />

          <circle
            cx="600"
            cy="16"
            r="4"
            fill="#070B14"
            stroke={strokeColor}
            strokeWidth="1.5"
          />
          <circle
            cx="478"
            cy="8"
            r="2.2"
            fill={strokeColor}
            className="animate-ac-node"
          />
          <circle
            cx="722"
            cy="24"
            r="2.2"
            fill={strokeColor}
            className="animate-ac-node"
          />
        </svg>
      )}
    </div>
  );
}

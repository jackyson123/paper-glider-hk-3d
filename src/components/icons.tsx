type IconProps = { className?: string };

const base = (className?: string) => className ?? "h-4 w-4";

export function PlaneIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={base(className)} aria-hidden="true">
      <path
        d="M3 20.5 29 6 17.5 27l-3.2-7.6L3 20.5Z"
        fill="#F6E7C8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14.3 19.4 29 6" stroke="#C9583B" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function PauseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function PlayIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M8 5.5 19 12 8 18.5V5.5Z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function SoundIcon({ muted, className }: IconProps & { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4v-5Z" fill="currentColor" />
      {muted ? (
        <path d="m16 9 4 6m0-6-4 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M15 8.5c1.4 1 2.2 2.2 2.2 3.5S16.4 14.5 15 15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function BookIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M4 5.5c2.6-.8 5-.6 7 .6v12c-2-1.2-4.4-1.4-7-.6v-12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M20 5.5c-2.6-.8-5-.6-7 .6v12c2-1.2 4.4-1.4 7-.6v-12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function HelpIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9.6 9.5c.2-1.3 1.2-2 2.5-2 1.4 0 2.4.8 2.4 2 0 1.6-2.4 1.7-2.4 3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="16.4" r="1" fill="currentColor" />
    </svg>
  );
}

export function RestartIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M19 12a7 7 0 1 1-2.2-5.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M19.5 4.5V9h-4.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HomeIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M4.5 11 12 4.5 19.5 11v8.5h-5v-5h-5v5h-5V11Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="m6.5 6.5 11 11m0-11-11 11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function RingIcon({ className, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <circle cx="12" cy="12" r="7.4" stroke="currentColor" strokeWidth="2.6" opacity={filled ? 1 : 0.35} />
      <circle cx="12" cy="12" r="3.4" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
    </svg>
  );
}

export function ThermalIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M8 20c-3-3 3-4 0-8s3-4 0-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M15 20c-3-3 3-4 0-8s3-4 0-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function BoltIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={base(className)} aria-hidden="true">
      <path d="M13.5 3 6 13.5h5l-1 7L18 10h-5l.5-7Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

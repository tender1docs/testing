// The myHE wordmark, ported verbatim from the shared hub topbar (MyHE-Frontend/src/components/Brand.tsx)
// so paydesk's chrome reads as the same identity. Draws in currentColor.

/** The "HE" monogram — an H beside a three-bar E. */
export function HEMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 172 120" className={className} fill="currentColor" aria-hidden="true">
      <rect x="0" y="0" width="36" height="120" />
      <rect x="56" y="0" width="36" height="120" />
      <rect x="0" y="43" width="92" height="34" />
      <rect x="106" y="0" width="66" height="22" />
      <rect x="106" y="49" width="66" height="22" />
      <rect x="106" y="98" width="66" height="22" />
    </svg>
  );
}

/** The myHE wordmark — a flowing "my" script beside the bold HE monogram. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={`flex items-center gap-1 ${className ?? ''}`}>
      <span className="font-script text-[2.1rem] leading-none text-ink -mb-1.5">my</span>
      <HEMark className="h-[1.2rem] w-auto text-ink" />
    </div>
  );
}

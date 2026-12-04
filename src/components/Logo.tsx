import Link from 'next/link';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size * 1.5} height={size} viewBox="0 0 48 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="mm-grad" x1="0" y1="0" x2="48" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1558e8" />
          <stop offset="1" stopColor="#12b5cb" />
        </linearGradient>
      </defs>
      <path
        d="M4 28 L15 5 L24 19 L33 5 L44 28"
        stroke="url(#mm-grad)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Logo({
  light = false,
  href = '/',
  size = 28,
}: {
  light?: boolean;
  href?: string;
  size?: number;
}) {
  return (
    <Link href={href} className={`logo ${light ? 'logo-light' : ''}`}>
      <LogoMark size={size} />
      <span>
        MeetingMind <span className="ai">AI</span>
      </span>
    </Link>
  );
}

import Link from "next/link";
import { COVERAGE_BANNER } from "@/lib/copy";
import { NavLinks } from "./NavLinks";

function Mark() {
  // Three stacked layers: what sits behind the yield.
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5aa2ff" />
          <stop offset="1" stopColor="#8a7bff" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#lg)" />
      <path d="M16 7 7.5 11.5 16 16l8.5-4.5z" fill="#fff" />
      <path d="m7.5 16 8.5 4.5 8.5-4.5" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinejoin="round" />
      <path d="m7.5 20.5 8.5 4.5 8.5-4.5" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <Link href="/" className="logo" aria-label="Jiguck home">
            <Mark />
            Jiguck
          </Link>
          <NavLinks />
        </div>
      </header>
      <div className="cover-bar" role="note">
        <p>
          <span className="dot" aria-hidden="true" />
          {COVERAGE_BANNER}
        </p>
      </div>
    </>
  );
}

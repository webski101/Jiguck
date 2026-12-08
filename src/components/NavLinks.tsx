"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks() {
  const path = usePathname();
  const item = (href: string, text: string, active: boolean) => (
    <Link href={href} aria-current={active ? "page" : undefined}>{text}</Link>
  );
  return (
    <nav className="nav" aria-label="Main">
      {item("/", "Overview", path === "/" || path.startsWith("/token"))}
      {item("/wallet", "My deposit", path.startsWith("/wallet"))}
      {item("/changes", "Changes", path.startsWith("/changes"))}
    </nav>
  );
}

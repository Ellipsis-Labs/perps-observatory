"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/phoenix", label: "Phoenix" },
  { href: "/jupiter", label: "Jupiter" },
  { href: "/discover", label: "Discover" },
];

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [invalid, setInvalid] = useState(false);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const pubkey = query.trim();
    if (!PUBKEY_RE.test(pubkey)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setQuery("");
    router.push(`/trader/${pubkey}`);
  }

  return (
    <nav className="nav-bar">
      <div className="nav-inner">
        <div className="nav-links">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/phoenix-mark-orange-sm.svg" alt="" className="nav-logo" />
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={pathname === l.href ? "active" : ""}
            >
              {l.label}
            </Link>
          ))}
        </div>
        <form className="nav-search" onSubmit={onSubmit}>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setInvalid(false);
            }}
            placeholder="Trader wallet address…"
            spellCheck={false}
            className={invalid ? "invalid" : ""}
          />
          <button type="submit">Search</button>
        </form>
      </div>
    </nav>
  );
}

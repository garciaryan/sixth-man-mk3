"use client";
// The players list a manager last looked at, with its sort and filters, so a player or compare page can send them back
// to exactly that list. Kept for this tab only (sessionStorage), like the compare bench.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const KEY = "sixth.last-list";
type Saved = { href: string; name: string };

/** On the players page: remembers the list as it is now, and again after each sort or filter change. */
export function RememberList({ name }: { name: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ href: search ? `${pathname}?${search}` : pathname, name } satisfies Saved));
    } catch {}
  }, [pathname, search, name]);
  return null;
}

/** "Back to <list>": the remembered list, or all players when there isn't one. */
export function BackToList() {
  const [to, setTo] = useState<Saved>({ href: "/players", name: "players" });
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
      if (saved && typeof saved.href === "string" && saved.href.startsWith("/players") && typeof saved.name === "string") setTo(saved);
    } catch {}
  }, []);
  return <Link href={to.href}>Back to {to.name}</Link>;
}

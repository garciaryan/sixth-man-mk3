"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { currentHref, type NavItem, type NavModel } from "@/lib/view/nav.ts";
import { Icon } from "./icons.tsx";
import { PlayersSkeleton } from "./Skeleton.tsx";

function Logo({ url, name, size }: { url: string | null | undefined; name: string; size: number }) {
  const [broken, setBroken] = useState(false);
  const initials = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  if (!url || broken) return <span className="drawer-logo" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">{initials || "•"}</span>;
  return <img className="drawer-logo" src={url} alt="" width={size} height={size} onError={() => setBroken(true)} />;
}

/** The drawer around every signed-in page: always open on wide screens, a slide-over behind ☰ on narrow ones. */
export function DrawerShell({ model, statsThrough, children }: { model: NavModel; statsThrough: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Below 900px the drawer is a slide-over: hidden from keyboard and screen readers while closed (inert), a modal while
  // open. Widening the window past 900px closes it, so the desktop page never stays scroll-locked.
  const [narrow, setNarrow] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const sync = () => {
      setNarrow(mq.matches);
      if (!mq.matches) setOpen(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (open) closeBtn.current?.focus();
    else if (wasOpen.current) menuBtn.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const pathname = usePathname();
  const search = useSearchParams();

  // A drawer link to another players list only changes the query string, and Next keeps the old page up with no sign of
  // loading until the new one arrives. So the drawer shows the players skeleton itself until the URL changes.
  const [loadingList, setLoadingList] = useState(false);
  useEffect(() => {
    setOpen(false);
    setLoadingList(false);
  }, [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const allHrefs = [...model.main, ...model.league, ...model.admin].map((i) => i.href);
  const current = currentHref(allHrefs, pathname, new URLSearchParams(search.toString()));
  const link = (item: NavItem) => {
    const isOn = item.href === current;
    const onClick = (e: MouseEvent) => {
      if (isOn || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (item.href.startsWith("/players")) setLoadingList(true);
    };
    return (
      <Link key={item.href} href={item.href} onClick={onClick} className={`drawer-item${isOn ? " on" : ""}`} aria-current={isOn ? "page" : undefined}>
        {item.icon ? <Icon name={item.icon} /> : <Logo url={item.logoUrl} name={item.label} size={22} />}
        <span className="drawer-label">{item.label}</span>
        {item.count !== null && <span className="drawer-count">{item.count}</span>}
      </Link>
    );
  };

  return (
    <div className={`app${open ? " drawer-open" : ""}`}>
      <div className="topbar" inert={narrow && open}>
        <button ref={menuBtn} type="button" className="topbar-btn" aria-label="Open menu" aria-expanded={open} aria-controls="drawer" onClick={() => setOpen(true)}>
          <Icon name="menu" size={22} />
        </button>
        <span className="topbar-title">{model.header.title}</span>
      </div>
      <div className="drawer-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
      <aside id="drawer" className="drawer" aria-label="Main" inert={narrow && !open}
        role={narrow && open ? "dialog" : undefined} aria-modal={narrow && open ? true : undefined}>
        <div className="drawer-head">
          <Logo url={model.header.logoUrl} name={model.header.title} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="drawer-title">{model.header.title}</div>
            <div className="drawer-sub">{model.header.subtitle}</div>
          </div>
          <button ref={closeBtn} type="button" className="topbar-btn drawer-close" aria-label="Close menu" onClick={() => setOpen(false)}>
            <Icon name="close" />
          </button>
        </div>
        <nav>
          {model.main.map(link)}
          {model.league.length > 0 && (
            <>
              <hr />
              <div className="drawer-section">League</div>
              {model.league.map(link)}
            </>
          )}
          {model.admin.length > 0 && <><hr />{model.admin.map(link)}</>}
        </nav>
        <div className="drawer-foot">
          <span>Stats through {statsThrough}</span>
          <form action="/api/auth/logout" method="post">
            <button className="drawer-item drawer-signout"><Icon name="logout" /><span className="drawer-label">Sign out</span></button>
          </form>
        </div>
      </aside>
      <div className="app-main" inert={narrow && open}>{loadingList ? <PlayersSkeleton /> : children}</div>
    </div>
  );
}

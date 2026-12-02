// What the drawer shows and which item is current. Pure.
import type { Player, Team } from "../yahoo/parse.ts";

export type NavIcon = "team" | "star" | "plus" | "trend" | "list" | "settings";
export type NavItem = { label: string; href: string; icon: NavIcon | null; count: number | null; logoUrl?: string | null };
export type NavModel = { header: { title: string; subtitle: string; logoUrl: string | null }; main: NavItem[]; league: NavItem[]; admin: NavItem[] };

const ownerHref = (owner: string) => `/players?owner=${encodeURIComponent(owner)}`;

/** Where signing in and `/` land: the manager's own team when they have one. */
export function homeHref(myTeamKey: string | null): string {
  return myTeamKey ? ownerHref("mine") : "/players";
}

export function navModel(input: {
  leagueName: string; teams: Team[]; myTeamKey: string | null; players: Player[]; watchedCount: number; isAdmin: boolean;
}): NavModel {
  const mine = input.teams.find((t) => t.teamKey === input.myTeamKey) ?? null;
  const count = (owner: string | null) => input.players.filter((p) => p.ownerTeamKey === owner).length;
  const main: NavItem[] = [
    ...(mine ? [{ label: "My team", href: homeHref(mine.teamKey), icon: "team" as const, count: count(mine.teamKey) }] : []),
    { label: "Watched", href: ownerHref("watched"), icon: "star", count: input.watchedCount },
    { label: "Free agents", href: ownerHref("fa"), icon: "plus", count: count(null) },
    { label: "Trending", href: `${ownerHref("fa")}&sort=pctDelta`, icon: "trend", count: null },
    { label: "All players", href: "/players", icon: "list", count: null },
  ];
  const league = input.teams
    .filter((t) => t.teamKey !== mine?.teamKey)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => ({ label: t.name, href: ownerHref(t.teamKey), icon: null, count: null, logoUrl: t.logoUrl }));
  return {
    header: { title: mine?.name ?? "Sixth Man", subtitle: input.leagueName, logoUrl: mine?.logoUrl ?? null },
    main, league,
    admin: input.isAdmin ? [{ label: "Settings", href: "/settings", icon: "settings", count: null }] : [],
  };
}

/** Same page and the same list (ownership); window, sort and other filters don't change the current item. */
export function isCurrent(href: string, pathname: string, search: URLSearchParams): boolean {
  const target = new URL(href, "http://x");
  if (target.pathname !== pathname) return false;
  if (pathname !== "/players") return true;
  const owner = (sp: URLSearchParams) => (sp.get("owner") || "all");
  return owner(target.searchParams) === owner(search);
}

/** The one drawer item to highlight: among items for the current list, the one whose sort matches (Trending), else
 * the one without a sort (Free agents). */
export function currentHref(hrefs: string[], pathname: string, search: URLSearchParams): string | null {
  const matches = hrefs.filter((h) => isCurrent(h, pathname, search));
  const sortOf = (h: string) => new URL(h, "http://x").searchParams.get("sort");
  return matches.find((h) => sortOf(h) !== null && sortOf(h) === search.get("sort"))
    ?? matches.find((h) => sortOf(h) === null) ?? null;
}

/** The league's home on Yahoo Fantasy (from a key like "478.l.106338"), for the attribution link; Yahoo Fantasy
 * basketball when there's no league yet. */
export function yahooLeagueUrl(leagueKey: string | null): string {
  const id = /^\d+\.l\.(\d+)$/.exec(leagueKey ?? "")?.[1];
  return id ? `https://basketball.fantasysports.yahoo.com/nba/${id}` : "https://basketball.fantasysports.yahoo.com/";
}

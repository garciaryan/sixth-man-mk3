import { Suspense, type ReactNode } from "react";
import { getSyncState } from "@/lib/store.ts";
import { getService } from "@/lib/yahoo/auth-store.ts";
import { appEnv } from "@/lib/server.ts";
import { fmtDate } from "@/lib/format.ts";
import { loadLeagueContext } from "@/lib/view/league-data.ts";
import { navModel } from "@/lib/view/nav.ts";
import { DrawerShell } from "./DrawerShell.tsx";
import { SiteFooter } from "./SiteFooter.tsx";

/** Wraps signed-in pages in the drawer; signed-out pages (login, denied) render bare. */
export async function Drawer({ children }: { children: ReactNode }) {
  const { db, league, players, teams, myTeamKey, guid, watched } = await loadLeagueContext();
  if (!guid) return <>{children}</>;
  const last = getSyncState(db).lastDate;
  const paused = getService(db)?.status === "needs_reconnect";
  const model = navModel({
    leagueName: league?.name ?? "", teams, myTeamKey, players, watchedCount: watched.size, isAdmin: guid === appEnv().adminGuid,
  });
  return (
    <Suspense>
      <DrawerShell model={model} statsThrough={fmtDate(last)}>
        {paused && (
          <div className="banner" role="status">
            Stats last updated {fmtDate(last)}; sync paused until the admin reconnects Yahoo.
          </div>
        )}
        {children}
        <SiteFooter leagueKey={league?.leagueKey ?? null} />
      </DrawerShell>
    </Suspense>
  );
}

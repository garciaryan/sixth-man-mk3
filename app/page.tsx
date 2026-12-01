import { redirect } from "next/navigation";
import { loadLeagueContext } from "@/lib/view/league-data.ts";
import { homeHref } from "@/lib/view/nav.ts";

export const dynamic = "force-dynamic";

/** Managers land on their own team. */
export default async function Home() {
  const { myTeamKey } = await loadLeagueContext();
  redirect(homeHref(myTeamKey));
}

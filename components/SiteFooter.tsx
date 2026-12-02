import { yahooLeagueUrl } from "@/lib/view/nav.ts";

/** Attribution Yahoo asks for wherever its Fantasy data appears, plus the stats providers Yahoo credits in its API
 * responses. Shown at the foot of every signed-in page. */
export function SiteFooter({ leagueKey }: { leagueKey: string | null }) {
  return (
    <footer className="site-footer">
      <a className="site-footer-yahoo" href={yahooLeagueUrl(leagueKey)} target="_blank" rel="noopener noreferrer">
        {/* Yahoo's official file, unaltered: the wordmark sits in a large square canvas, so the frame shows just the mark. */}
        <span className="yahoo-fantasy-tile">
          <span className="yahoo-fantasy-logo">
            <img src="/Yahoo_Fantasy.svg" alt="Yahoo Fantasy" width={293} height={293} />
          </span>
        </span>
        Fantasy data provided by Yahoo Fantasy
      </a>
      <p className="site-footer-credit">Certain data by Sportradar, Stats Perform and Rotowire.</p>
    </footer>
  );
}

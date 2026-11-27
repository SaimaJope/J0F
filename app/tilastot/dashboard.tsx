import type { Headline, Report, Share } from "../../lib/stats/report";
import { fullDay } from "../../lib/stats/time";
import { container } from "../../lib/styles";
import { formatNumber, formatShare, pageviewsText } from "./format";
import { VisitsChart } from "./visits-chart";

function Delta({ headline }: { headline: Headline }) {
  const { change } = headline;
  let text: string;
  let tone = "text-mist-dim";
  let arrow: "up" | "down" | null = null;

  switch (change.kind) {
    case "up":
    case "down":
      text = `${change.kind === "up" ? "+" : "−"}${change.percent} % ${headline.versus}`;
      tone = change.kind === "up" ? "text-brand-light" : "text-danger-light";
      arrow = change.kind;
      break;
    case "flat":
      text = `±0 % ${headline.versus}`;
      break;
    case "new":
      text = `${headline.previousName[0].toUpperCase()}${headline.previousName.slice(1)} ei kävijöitä`;
      break;
    default:
      text = `Ei kävijöitä myöskään ${headline.previousName}`;
  }

  return (
    <p className={`mt-4 flex items-start gap-2 text-small ${tone}`}>
      {arrow && (
        <svg aria-hidden viewBox="0 0 12 12" className="mt-[0.42em] h-3 w-3 flex-none">
          <path
            d={arrow === "up" ? "M6 11V1.5M1.5 6 6 1.5 10.5 6" : "M6 1v9.5M1.5 6 6 10.5 10.5 6"}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      )}
      <span>{text.replace(/(\d) (päivä)/g, "$1\u00a0$2")}</span>
    </p>
  );
}

function Figure({ headline }: { headline: Headline }) {
  return (
    <div className="border-t border-rule-dark pt-5 lg:pt-6">
      <h3 className="text-small text-mist">{headline.label}</h3>
      <p className="mt-3 text-[clamp(2.75rem,1.9rem+3.6vw,4.75rem)] font-light leading-none tracking-[-0.04em] text-white">
        {formatNumber(headline.visitors)}
        <span className="sr-only"> {headline.visitors === 1 ? "kävijä" : "kävijää"}</span>
      </p>
      <p className="mt-3 text-small text-mist">{pageviewsText(headline.pageviews)}</p>
      <Delta headline={headline} />
    </div>
  );
}

function ShareList({
  title,
  rows,
  empty,
  detail
}: {
  title: string;
  rows: Array<Share & { pageviews?: number }>;
  empty: string;
  detail?: (row: Share & { pageviews?: number }) => string;
}) {
  const largest = Math.max(0, ...rows.map((row) => row.visitors));

  return (
    <section>
      <h2 className="text-heading font-medium text-ink">{title}</h2>
      <p className="mt-1 text-small text-muted">Kävijää, viimeiset 30 päivää</p>
      {largest === 0 ? (
        <p className="mt-6 border-t border-ink pt-5 text-small text-muted">{empty}</p>
      ) : (
        <ul className="mt-6 border-t border-ink">
          {rows.map((row) => (
            <li key={row.name} className="border-b border-rule py-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 break-words text-ink">{row.name}</span>
                <span className="flex-none tabular-nums text-ink">
                  {formatNumber(row.visitors)}
                  <span className="ml-3 inline-block min-w-[3.25em] text-right text-small text-muted">
                    {formatShare(row.share)}
                  </span>
                </span>
              </div>
              {detail && <p className="text-small text-muted">{detail(row)}</p>}
              <div aria-hidden className="mt-2.5 h-1 bg-[#e6edee]">
                <div
                  className="h-full bg-[#00809a]"
                  style={{ width: `${largest ? (row.visitors / largest) * 100 : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Dashboard({ report }: { report: Report }) {
  const { now } = report;
  const updated = `${fullDay(now.date)} klo ${now.time.slice(0, 5).replace(":", ".")}`;

  return (
    <>
      <section aria-labelledby="luvut" className="on-ink bg-ink-900 text-mist">
        <div className={`${container} pb-section-sm pt-10 lg:pt-16`}>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
            <h1 className="text-title text-white">Kävijätilastot</h1>
            <p className="text-small text-mist-dim">Tilanne {updated}</p>
          </div>

          <h2 id="luvut" className="sr-only">
            Kävijät
          </h2>
          <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 sm:gap-x-8 lg:mt-14 lg:grid-cols-4">
            {report.headlines.map((headline) => (
              <Figure key={headline.id} headline={headline} />
            ))}
          </div>

          <p className="mt-12 text-small text-mist-dim lg:mt-16">
            Omia käyntejäsi tällä laitteella ei lasketa mukaan tilastoihin.
          </p>
        </div>
      </section>

      <div className={`${container} py-section-sm`}>
        <VisitsChart series={report.series} />

        <div className="mt-section-sm grid gap-x-8 gap-y-16 lg:grid-cols-3">
          <ShareList
            title="Mistä kävijät tulevat"
            rows={report.sources}
            empty="Ei vielä kävijöitä."
          />
          <ShareList
            title="Suosituimmat sivut"
            rows={report.pages}
            empty="Ei vielä kävijöitä."
            detail={(row) => pageviewsText(row.pageviews ?? 0)}
          />
          <ShareList title="Laitteet" rows={report.devices} empty="Ei vielä kävijöitä." />
        </div>

        <section className="mt-section-sm max-w-[44em] border-t border-rule pt-8 text-small text-muted">
          <h2 className="font-medium text-ink">Näin kävijät lasketaan</h2>
          <p className="mt-3">
            Kävijä on yksi laite yhden päivän aikana. Jos sama ihminen palaa seuraavana päivänä,
            hänet lasketaan uudeksi kävijäksi, joten viikon ja kuukauden luvut ovat päivien
            kävijämäärien summia. Sivunkatselu on yksi avattu sivu.
          </p>
          <p className="mt-3">
            Kävijöistä ei tallenneta IP-osoitteita, eikä heille aseteta evästeitä. Laitteelle
            lasketaan tunniste, joka vaihtuu joka päivä, eikä sitä voi jäljittää takaisin
            kehenkään. Lähde ja laite ovat kävijän päivän ensimmäiseltä sivulta.
          </p>
          <p className="mt-3">
            Hakukoneiden robotit ja muut automaattiset käynnit jätetään pois, samoin selaimet,
            joissa seurannan esto on päällä. Ajat ovat Suomen aikaa.
          </p>
        </section>
      </div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { company } from "../../lib/company";
import { databaseConfigured } from "../../lib/stats/db";
import { getReport, type Report as StatsReport } from "../../lib/stats/report";
import { SESSION_COOKIE, statsPassword, verifySession } from "../../lib/stats/session";
import { buttonOnInk, buttonOutline, container, quietOnInk } from "../../lib/styles";
import { logout } from "./actions";
import { Dashboard } from "./dashboard";
import { Bar, Notice } from "./frame";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kävijätilastot",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/tilastot" }
};

/** The ink band that stands in for the figures while they cannot be shown. */
function StatusBand({ children }: { children: React.ReactNode }) {
  return (
    <section className="on-ink flex-1 bg-ink-900 text-mist">
      <div className={`${container} py-section-sm`}>
        <h1 className="text-title text-white">Kävijätilastot</h1>
        {children}
      </div>
    </section>
  );
}

function Failed() {
  return (
    <>
      <p className="mt-6 max-w-[34em] text-lead">
        Tilastoja ei saatu juuri nyt haettua. Yritä hetken päästä uudelleen.
      </p>
      <a href="/tilastot" className={`${buttonOnInk} mt-8`}>
        Yritä uudelleen
      </a>
    </>
  );
}

// Fetched inside a Suspense boundary, so the page answers at once and says
// that the figures are on their way.
async function Report() {
  let report: StatsReport;
  try {
    report = await getReport();
  } catch (error) {
    console.error("[stats] Could not load the report:", (error as Error).message);
    return (
      <StatusBand>
        <Failed />
      </StatusBand>
    );
  }
  return <Dashboard report={report} />;
}

export default async function StatsPage() {
  const password = statsPassword();
  if (!password) {
    return (
      <Notice title="Kävijätilastot">
        <p className="mt-6 text-lead">Tilastot eivät ole käytössä.</p>
      </Notice>
    );
  }

  const jar = await cookies();
  let signedIn = false;
  let failed = false;
  try {
    signedIn = await verifySession(jar.get(SESSION_COOKIE)?.value, password);
  } catch (error) {
    // A signed cookie, but the database could not confirm it.
    console.error("[stats] Could not check the session:", (error as Error).message);
    failed = true;
  }
  if (!signedIn && !failed) {
    return (
      <Notice title="Kävijätilastot">
        <p className="mt-6 text-lead">Kirjaudu sisään nähdäksesi sivuston kävijämäärät.</p>
        <LoginForm />
      </Notice>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <Bar>
        <form action={logout}>
          <button type="submit" className={`${buttonOutline} !min-h-[44px] !px-5 !text-small`}>
            Kirjaudu ulos
          </button>
        </form>
      </Bar>

      <main id="sisalto" className="flex flex-1 flex-col">
        {failed ? (
          <StatusBand>
            <Failed />
          </StatusBand>
        ) : databaseConfigured() ? (
          <Suspense
            fallback={
              <StatusBand>
                <p role="status" className="mt-6 max-w-[34em] text-lead">
                  Haetaan tilastoja…
                </p>
              </StatusBand>
            }
          >
            <Report />
          </Suspense>
        ) : (
          <StatusBand>
            <p className="mt-6 max-w-[34em] text-lead">
              Tietokantaa ei ole määritetty, joten kävijöitä ei tilastoida.
            </p>
          </StatusBand>
        )}
      </main>

      <footer className="on-ink bg-ink-950 text-small text-mist-dim">
        <div className={`${container} flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-8`}>
          <p>{company.name}</p>
          <Link href="/" className={`${quietOnInk} text-mist`}>
            Siirry sivustolle
          </Link>
        </div>
      </footer>
    </div>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { company } from "../../lib/company";
import { databaseConfigured } from "../../lib/stats/db";
import { getReport, type Report } from "../../lib/stats/report";
import { SESSION_COOKIE, statsPassword, verifySession } from "../../lib/stats/session";
import { buttonOutline, container, quietOnInk } from "../../lib/styles";
import { logout } from "./actions";
import { Dashboard } from "./dashboard";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kävijätilastot",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/tilastot" }
};

function Brand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3 text-white">
      <Image
        src="/logo-white.png"
        alt=""
        width={28}
        height={28}
        priority
        className="h-[26px] w-[26px] object-contain lg:h-7 lg:w-7"
      />
      <span className="text-[1.0625rem] font-medium tracking-[-0.015em]">{company.name}</span>
    </Link>
  );
}

function Bar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="on-ink border-b border-rule-dark bg-ink-900">
      <div className={`${container} flex h-14 items-center justify-between gap-6 lg:h-header`}>
        <Brand />
        {children}
      </div>
    </header>
  );
}

/** The ink screen behind the sign-in and the notices. */
function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="on-ink flex min-h-dvh flex-col bg-ink-900 text-mist">
      <Bar />
      <main id="sisalto" className={`${container} flex flex-1 flex-col py-section-sm`}>
        <div className="w-full max-w-[420px] lg:mt-8">
          <h1 className="text-title text-white">{title}</h1>
          {children}
        </div>
      </main>
      <footer className={`${container} pb-10 text-small text-mist-dim`}>
        <Link href="/" className={quietOnInk}>
          Takaisin etusivulle
        </Link>
      </footer>
    </div>
  );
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
  if (!verifySession(jar.get(SESSION_COOKIE)?.value, password)) {
    return (
      <Notice title="Kävijätilastot">
        <p className="mt-6 text-lead">Kirjaudu sisään nähdäksesi sivuston kävijämäärät.</p>
        <LoginForm />
      </Notice>
    );
  }

  let report: Report | null = null;
  let failed = false;
  if (databaseConfigured()) {
    try {
      report = await getReport();
    } catch (error) {
      console.error("[stats] Could not load the report:", (error as Error).message);
      failed = true;
    }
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

      <main id="sisalto" className="flex-1">
        {report ? (
          <Dashboard report={report} />
        ) : (
          <section className="on-ink bg-ink-900 text-mist">
            <div className={`${container} py-section-sm`}>
              <h1 className="text-title text-white">Kävijätilastot</h1>
              <p className="mt-6 max-w-[34em] text-lead">
                {failed
                  ? "Tilastoja ei saatu juuri nyt haettua. Yritä hetken päästä uudelleen."
                  : "Tietokantaa ei ole määritetty, joten kävijöitä ei tilastoida."}
              </p>
            </div>
          </section>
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

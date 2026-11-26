import type { Metadata } from "next";
import { ContactForm } from "../../components/contact-form";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { company } from "../../lib/company";
import { buttonPrimary, container, textLink } from "../../lib/styles";

const description =
  "JOB Future Oy on SETI Oy:n hyväksymä sähkölaitteiston kuntotutkijayritys. Saat kirjallisen raportin ja korjaussuositukset kiireellisyysjärjestyksessä.";

export const metadata: Metadata = {
  title: "Sähkölaitteistojen kuntotutkimukset",
  description,
  alternates: { canonical: "/kuntotutkimukset" },
  openGraph: {
    title: "Sähkölaitteistojen kuntotutkimukset – JOB Future Oy",
    description,
    url: "/kuntotutkimukset",
    type: "website",
    locale: "fi_FI",
    siteName: company.name
  }
};

export default function KuntotutkimuksetPage() {
  return (
    <>
      <SiteHeader quoteHref="#tarjous" />

      <main id="sisalto">
        <div
          className={`${container} grid gap-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16`}
        >
          <article className="max-w-[66ch]">
            <h1 className="text-[34px] sm:text-[44px] lg:text-[50px]">
              Sähkölaitteistojen kuntotutkimukset
            </h1>

            <p className="mt-7 text-[19px]">
              <strong className="font-semibold">
                Mitä kiinteistön sähköjärjestelmässä pitää korjata nyt, ja mitä voi
                suunnitella myöhemmäksi?
              </strong>{" "}
              JOB Future Oy tutkii sähkölaitteiston kunnon ja antaa selkeät suositukset
              kunnossapidon, korjausten ja investointien suunnitteluun.
            </p>

            <p className="mt-5">
              <strong className="font-semibold">
                JOB Future Oy on SETI Oy:n hyväksymä sähkölaitteiston kuntotutkijayritys.
              </strong>{" "}
              Tutkimuksista vastaa Juha Tykkyläinen, jolla on SETI Oy:n myöntämä
              sähkölaitteiston kuntotutkijan pätevyys ja yli 30 vuoden kokemus sähköalalta.
            </p>

            <h2 className="mt-12 text-[26px] sm:text-[30px]">
              Milloin kuntotutkimus kannattaa tehdä?
            </h2>
            <ul className="mt-5 list-disc space-y-3 pl-6 marker:text-brand">
              <li>
                Kun taloyhtiö suunnittelee peruskorjausta ja tarvitsee tietoa siitä, mitä
                sähköjärjestelmässä kannattaa uusia samalla.
              </li>
              <li>
                Kun kiinteistön sähkölaitteisto ikääntyy tai järjestelmässä esiintyy
                toistuvia vikoja.
              </li>
              <li>
                Kun kiinteistön käyttötarkoitus muuttuu ja halutaan selvittää, miten
                nykyinen sähkölaitteisto vastaa tulevia tarpeita.
              </li>
            </ul>

            <p className="mt-7">
              Tutkimuksen laajuus sovitaan kohteen mukaan. Käymme läpi sovitut
              sähköasennukset ja dokumentit sekä teemme tarvittavat mittaukset ja
              toimintakokeet.{" "}
              <strong className="font-semibold">
                Saat kirjallisen raportin, jossa havainnot ja korjaussuositukset esitetään
                kiireellisyysjärjestyksessä.
              </strong>{" "}
              Raportti auttaa päättämään, mihin työt ja budjetti kannattaa kohdistaa.
            </p>

            <h2 id="tarjous" className="mt-12 scroll-mt-5 text-[26px] sm:text-[30px]">
              Pyydä tarjous kuntotutkimuksesta
            </h2>
            <p className="mt-5">
              Palvelemme taloyhtiöitä, yrityksiä ja muita kiinteistönomistajia. Kerro
              meille lyhyesti kohteesta ja siitä, mitä haluat selvittää. Saat tarjouksen
              kohteeseen sopivasta tutkimuksesta.
            </p>
            <p className="mt-5 font-semibold">
              <a href={company.phoneHref} className="tabular-nums text-brand hover:text-brand-dark">
                {company.phone}
              </a>{" "}
              <span aria-hidden className="text-ink-faint">
                ·
              </span>{" "}
              <a href={company.emailHref} className="text-brand hover:text-brand-dark">
                {company.email}
              </a>
            </p>

            <div className="mt-8 rounded border border-line bg-band p-5 sm:p-8">
              <ContactForm defaultTopic="kuntotutkimus" />
            </div>
          </article>

          <aside aria-label="Yhteystiedot" className="hidden lg:block">
            <div className="sticky top-[100px] rounded border border-line p-6">
              <p className="font-semibold">{company.contactPerson}</p>
              <p className="text-ink-muted">{company.contactTitle}</p>
              <p className="mt-4">
                <a
                  href={company.phoneHref}
                  className="text-[24px] font-semibold tabular-nums text-brand hover:text-brand-dark"
                >
                  {company.phone}
                </a>
              </p>
              <p>
                <a href={company.emailHref} className={textLink}>
                  {company.email}
                </a>
              </p>
              <a href="#tarjous" className={`${buttonPrimary} mt-6 w-full`}>
                Pyydä tarjous
              </a>
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}

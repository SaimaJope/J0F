import type { Metadata } from "next";
import { ContactForm } from "../../components/contact-form";
import { InkBackdrop } from "../../components/ink-backdrop";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { company } from "../../lib/company";
import {
  buttonOnInk,
  colLeft,
  colRight,
  container,
  grid,
  linkOnInk,
  quietOnInk,
  titleOnWhite
} from "../../lib/styles";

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
        <article>
          <div className="on-ink relative isolate overflow-hidden bg-ink-900 text-mist">
            <InkBackdrop variant="hero" />
            <div className={`${container} relative pb-section-sm pt-section-sm lg:pt-24`}>
              <h1 className="text-display text-white lg:text-display-lg">
                <span className="enter-line">
                  <span>Sähkölaitteistojen</span>
                </span>{" "}
                <span className="enter-line [--n:1]">
                  <span>kuntotutkimukset</span>
                </span>
              </h1>

              <div
                data-rule
                className={`${grid} hair enter-rule mt-12 gap-y-14 border-t pt-8 [--hair:theme(colors.rule.dark)] sm:mt-16 sm:pt-10`}
              >
                <div data-quiet className={`${colLeft} enter-fade`}>
                  <p className="max-w-[36em] text-lead">
                    <strong className="font-semibold text-white">
                      Mitä kiinteistön sähköjärjestelmässä pitää korjata nyt, ja mitä voi
                      suunnitella myöhemmäksi?
                    </strong>{" "}
                    JOB Future Oy tutkii sähkölaitteiston kunnon ja antaa selkeät suositukset
                    kunnossapidon, korjausten ja investointien suunnitteluun.
                  </p>

                  <p className="mt-6 max-w-[38em]">
                    <strong className="font-semibold text-white">
                      JOB Future Oy on SETI Oy:n hyväksymä sähkölaitteiston kuntotutkijayritys.
                    </strong>{" "}
                    Tutkimuksista vastaa Juha Tykkyläinen, jolla on SETI Oy:n myöntämä
                    sähkölaitteiston kuntotutkijan pätevyys ja yli 30 vuoden kokemus sähköalalta.
                  </p>
                </div>

                <aside
                  data-quiet
                  aria-label="Yhteystiedot"
                  className={`${colRight} enter-fade [--delay:300ms]`}
                >
                  <p className="font-medium text-white">{company.contactPerson}</p>
                  <p className="text-mist-dim">{company.contactTitle}</p>
                  <p className="mt-6">
                    <a
                      href={company.phoneHref}
                      className={`${quietOnInk} text-figure tabular-nums text-white`}
                    >
                      {company.phone}
                    </a>
                  </p>
                  <p className="mt-2">
                    <a href={company.emailHref} className={linkOnInk}>
                      {company.email}
                    </a>
                  </p>
                  <a href="#tarjous" className={`${buttonOnInk} mt-10`}>
                    Pyydä tarjous
                  </a>
                </aside>
              </div>
            </div>
          </div>

          <div className={`${container} py-section`}>
            <h2 className={titleOnWhite}>
              Milloin kuntotutkimus kannattaa tehdä?
            </h2>

            <div className={`${grid} mt-10 gap-y-10 lg:mt-14`}>
              <ul className={`${colLeft} self-start border-b border-rule`}>
                <li
                  data-reveal
                  className="marked hair border-t py-5 [--hair:theme(colors.ink.DEFAULT)] lg:py-6"
                >
                  <span className="reveal-fade">
                    Kun taloyhtiö suunnittelee peruskorjausta ja tarvitsee tietoa siitä, mitä
                    sähköjärjestelmässä kannattaa uusia samalla.
                  </span>
                </li>
                <li data-reveal className="marked hair border-t py-5 lg:py-6">
                  <span className="reveal-fade">
                    Kun kiinteistön sähkölaitteisto ikääntyy tai järjestelmässä esiintyy
                    toistuvia vikoja.
                  </span>
                </li>
                <li data-reveal className="marked hair border-t py-5 lg:py-6">
                  <span className="reveal-fade">
                    Kun kiinteistön käyttötarkoitus muuttuu ja halutaan selvittää, miten
                    nykyinen sähkölaitteisto vastaa tulevia tarpeita.
                  </span>
                </li>
              </ul>

              <p className={`${colRight} lg:pt-6`}>
                Tutkimuksen laajuus sovitaan kohteen mukaan. Käymme läpi sovitut
                sähköasennukset ja dokumentit sekä teemme tarvittavat mittaukset ja
                toimintakokeet.{" "}
                <strong className="font-semibold text-ink">
                  Saat kirjallisen raportin, jossa havainnot ja korjaussuositukset esitetään
                  kiireellisyysjärjestyksessä.
                </strong>{" "}
                Raportti auttaa päättämään, mihin työt ja budjetti kannattaa kohdistaa.
              </p>
            </div>
          </div>

          <div className="on-ink relative isolate overflow-hidden bg-ink-900 text-mist">
            <InkBackdrop variant="contact" />
            <div className={`${container} ${grid} relative gap-y-14 py-section`}>
              <div data-quiet className={colLeft}>
                <h2 id="tarjous" className="scroll-mt-section text-title text-white">
                  Pyydä tarjous kuntotutkimuksesta
                </h2>
                <p className="mt-6 max-w-[32em] text-lead">
                  Palvelemme taloyhtiöitä, yrityksiä ja muita kiinteistönomistajia. Kerro
                  meille lyhyesti kohteesta ja siitä, mitä haluat selvittää. Saat tarjouksen
                  kohteeseen sopivasta tutkimuksesta.
                </p>
                <p className="mt-10 font-medium text-white">
                  <a href={company.phoneHref} className={`${linkOnInk} tabular-nums`}>
                    {company.phone}
                  </a>{" "}
                  <span aria-hidden className="px-1.5 text-mist-dim">
                    ·
                  </span>{" "}
                  <a href={company.emailHref} className={linkOnInk}>
                    {company.email}
                  </a>
                </p>
              </div>

              <div data-quiet className={`${colRight} lg:pt-3`}>
                <ContactForm defaultTopic="kuntotutkimus" />
              </div>
            </div>
          </div>
        </article>
      </main>

      <SiteFooter />
    </>
  );
}

import Link from "next/link";
import { Arrow } from "../components/arrow";
import { ContactDetails } from "../components/contact-details";
import { ContactForm, type ContactTopic } from "../components/contact-form";
import { InkBackdrop } from "../components/ink-backdrop";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { company } from "../lib/company";
import {
  buttonOnInk,
  colLeft,
  colRight,
  container,
  grid,
  hitArea,
  linkOnInk,
  linkOnWhite,
  quietOnInk,
  titleOnWhite
} from "../lib/styles";

// Each service row is a shortcut to the quote form with its topic chosen.
const services: { title: string; topic: ContactTopic; description: string }[] = [
  {
    title: "Kaapelitutkaukset",
    topic: "kaapelitutkaus",
    description:
      "Tarjoamme kaapelitutkauksiin liittyviä palveluita esimerkiksi kaapeleiden sijainnin, kunnon tai vikatilanteiden selvittämiseen."
  },
  {
    title: "Sähkö- ja telejärjestelmien konsultointi",
    topic: "konsultointi",
    description:
      "Annamme asiantuntevaa konsultointia sähkö- ja telejärjestelmiin liittyvissä kysymyksissä. Konsultointi voi liittyä esimerkiksi järjestelmien kehittämiseen, korjaustarpeisiin, toteutusvaihtoehtoihin tai hankintojen suunnitteluun."
  },
  {
    title: "Pienimuotoiset sähkö- ja telejärjestelmien suunnittelut",
    topic: "suunnittelu",
    description:
      "Laadimme pienimuotoisia sähkö- ja telejärjestelmien suunnitelmia asiakkaan tarpeiden mukaisesti."
  },
  {
    title: "Pienimuotoiset sähkö-, tele- ja kylmätekniikan korjaus- ja asennuspalvelut",
    topic: "korjaus-asennus",
    description:
      "Toteutamme pienimuotoisia korjaus- ja asennustöitä sähkö-, tele- ja kylmätekniikan kohteissa. Työt arvioidaan aina tapauskohtaisesti."
  },
  {
    title: "Ilmalämpöpumppujen ja jäähdytyslaitteiden tarjoukset, myynti ja asennus",
    topic: "lampopumppu",
    description:
      "Tarjoamme ilmalämpöpumppuihin ja jäähdytyslaitteisiin liittyviä tarjous- ja myyntipalveluita. Autamme sopivan laitteen valinnassa kohteen ja käyttötarpeen mukaan."
  },
  {
    title: "LVI- ja sähkötarvikkeiden tarjoukset ja myynti",
    topic: "tarvikkeet",
    description:
      "Teemme tarjouksia LVI- ja sähkötarvikkeista asiakkaan tarpeiden mukaan. Tarvikkeet toimitetaan sovitun tarjouksen perusteella."
  }
];

const surveyFacts = [
  "Taloyhtiöille, yrityksille ja muille kiinteistönomistajille",
  "Tutkimuksen laajuus sovitaan kohteen mukaan",
  "Kirjallinen raportti, jossa havainnot ja korjaussuositukset ovat kiireellisyysjärjestyksessä"
];

export default function Home() {
  return (
    <>
      <SiteHeader home />

      <main id="sisalto">
        <section className="on-ink relative isolate overflow-hidden bg-ink-900 text-mist">
          <InkBackdrop variant="hero" />
          <div className={`${container} relative pb-section-sm pt-section-sm lg:pt-24`}>
            <h1 className="max-w-[1016px] text-display text-white lg:text-display-lg">
              <span className="enter-line">
                <span>Sähkö-, tele-, LVI-</span>
              </span>{" "}
              <span className="enter-line [--n:1]">
                <span>ja kylmätekniikan</span>
              </span>{" "}
              <span className="enter-line [--n:2]">
                <span>
                  palvelut <span className="whitespace-nowrap">Pohjois-Savossa</span>
                </span>
              </span>
            </h1>

            <div
              data-rule
              className={`${grid} hair enter-rule mt-12 gap-y-14 border-t pt-8 [--hair:theme(colors.rule.dark)] sm:mt-16 sm:pt-10`}
            >
              <div className={`${colLeft} enter-fade`}>
                <p data-quiet className="max-w-[36em] text-lead [text-wrap:balance]">
                  Teemme sähkölaitteistojen kuntotutkimuksia ja kaapelitutkauksia sekä
                  konsultoimme sähkö- ja telejärjestelmiin liittyvissä kysymyksissä. Myymme
                  LVI- ja sähkötarvikkeita, ilmalämpöpumppuja ja jäähdytyslaitteita. Teemme
                  myös pienimuotoisia suunnittelu-, korjaus- ja asennustöitä.
                </p>
                <div data-quiet className="mt-10 flex flex-wrap items-center gap-x-9 gap-y-5">
                  <a href="#yhteys" className={buttonOnInk}>
                    Pyydä tarjous
                  </a>
                  {/* A flex item is a block, so the line goes on the text. */}
                  <a href="#palvelut" className={`group font-medium text-white ${hitArea}`}>
                    <span className={linkOnInk}>Katso palvelut</span>
                    <Arrow direction="down" />
                  </a>
                </div>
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
              </aside>
            </div>
          </div>
        </section>

        <section id="palvelut">
          <div className={`${container} py-section`}>
            <h2 className={titleOnWhite}>
              Sähkölaitteistojen kuntotutkimukset
            </h2>

            <div className={`${grid} mt-8 gap-y-6 lg:mt-14`}>
              <p className={`${colLeft} text-lead`}>
                <strong className="font-semibold text-ink">
                  Mitä kiinteistön sähköjärjestelmässä pitää korjata nyt, ja mitä voi
                  suunnitella myöhemmäksi?
                </strong>{" "}
                JOB Future Oy tutkii sähkölaitteiston kunnon ja antaa selkeät suositukset
                kunnossapidon, korjausten ja investointien suunnitteluun.
              </p>
              <div className={`${colRight} lg:pt-1`}>
                <p>
                  <strong className="font-semibold text-ink">
                    JOB Future Oy on SETI Oy:n hyväksymä sähkölaitteiston
                    kuntotutkijayritys.
                  </strong>{" "}
                  Tutkimuksista vastaa Juha Tykkyläinen, jolla on SETI Oy:n myöntämä
                  sähkölaitteiston kuntotutkijan pätevyys ja yli 30 vuoden kokemus
                  sähköalalta.
                </p>
                <p className="mt-9">
                  <Link href="/kuntotutkimukset" className={linkOnWhite}>
                    Lue lisää kuntotutkimuksista
                    <Arrow />
                  </Link>
                </p>
              </div>
            </div>

            <ul className="mt-16 grid gap-x-8 border-b border-rule lg:mt-24 lg:grid-cols-3 lg:border-b-0">
              {surveyFacts.map((fact) => (
                <li
                  key={fact}
                  data-reveal
                  className="marked hair border-t py-5 text-ink lg:pb-0 lg:pr-8 lg:pt-6 lg:text-heading lg:[--hair:theme(colors.ink.DEFAULT)]"
                >
                  <span className="reveal-fade">{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={`${container} pb-section`}>
          <h2 className={titleOnWhite}>
            Muut palvelut
          </h2>
          <ul className="mt-10 border-b border-rule lg:mt-14">
            {services.map((service, index) => (
              <li
                key={service.title}
                data-reveal
                className={`${grid} service-row hair gap-y-3 border-t py-8 first:[--hair:theme(colors.ink.DEFAULT)] lg:gap-y-0 lg:py-10`}
              >
                <div className={colLeft}>
                  {/* From lg the link's ::after covers the whole row, so nothing
                      between it and the <li> may carry a transform. */}
                  <h3 className="max-w-[26em] text-heading font-medium text-ink">
                    <a
                      href="#yhteys"
                      data-quote-topic={service.topic}
                      aria-describedby={`palvelu-${index}`}
                      className="service-link"
                    >
                      <span className="reveal-fade inline-block">
                        <span className="service-title">{service.title}</span>
                      </span>
                    </a>
                  </h3>
                  {/* Pointer devices: appears under the title on hover. Takes
                      no height, so the row keeps its measure. */}
                  <span aria-hidden className="hidden h-0 lg:block">
                    <span className="service-cta service-cta--hover inline-block pt-2 text-small font-medium leading-5 text-brand">
                      Pyydä tarjous
                      <Arrow direction="down" />
                    </span>
                  </span>
                </div>
                {/* Above the row's link overlay, so the text can be selected. */}
                <p className={`${colRight} reveal-fade relative z-[2] [--d:60ms]`}>
                  {service.description}
                </p>
                {/* Phones and tablets: a second way in for touch, hidden from
                    assistive technology, which hears the description below
                    on the title link instead. */}
                <a
                  href="#yhteys"
                  data-quote-topic={service.topic}
                  tabIndex={-1}
                  aria-hidden
                  className={`reveal-fade justify-self-start text-small font-medium text-brand [--d:120ms] lg:hidden ${hitArea}`}
                >
                  <span className="service-cta inline-block">
                    Pyydä tarjous
                    <Arrow direction="down" />
                  </span>
                </a>
                <span id={`palvelu-${index}`} hidden>
                  Pyydä tarjous
                </span>
              </li>
            ))}
          </ul>
          <div className={`${grid} mt-8`}>
            <p className={`${colRight} text-small text-muted`}>
              Kaikki palvelut ja toimitukset toteutetaan erillisen tarjouksen perusteella.
            </p>
          </div>
        </section>

        <section id="yhteys" className="on-ink relative isolate overflow-hidden bg-ink-900 text-mist">
          <InkBackdrop variant="contact" />
          <div className={`${container} ${grid} relative gap-y-16 py-section`}>
            <div data-quiet className={colLeft}>
              <h2 className="text-title text-white">Pyydä tarjous</h2>
              <p className="mt-6 max-w-[30em] text-lead">
                Kerro lyhyesti kohteesta, palvelutarpeesta tai tarvikkeista, niin teemme
                tarjouksen.
              </p>
              <ContactDetails className="mt-12 max-w-[491px] lg:mt-16" />
            </div>
            <div data-quiet className={`${colRight} lg:pt-3`}>
              <ContactForm />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter home />
    </>
  );
}

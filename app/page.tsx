import Link from "next/link";
import { Arrow } from "../components/arrow";
import { ContactDetails } from "../components/contact-details";
import { ContactForm } from "../components/contact-form";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { company } from "../lib/company";
import {
  buttonOnInk,
  colLeft,
  colRight,
  container,
  grid,
  linkOnInk,
  linkOnWhite,
  quietOnInk,
  titleOnWhite
} from "../lib/styles";

const services = [
  {
    title: "Kaapelitutkaukset",
    description:
      "Tarjoamme kaapelitutkauksiin liittyviä palveluita esimerkiksi kaapeleiden sijainnin, kunnon tai vikatilanteiden selvittämiseen."
  },
  {
    title: "Sähkö- ja telejärjestelmien konsultointi",
    description:
      "Annamme asiantuntevaa konsultointia sähkö- ja telejärjestelmiin liittyvissä kysymyksissä. Konsultointi voi liittyä esimerkiksi järjestelmien kehittämiseen, korjaustarpeisiin, toteutusvaihtoehtoihin tai hankintojen suunnitteluun."
  },
  {
    title: "Pienimuotoiset sähkö- ja telejärjestelmien suunnittelut",
    description:
      "Laadimme pienimuotoisia sähkö- ja telejärjestelmien suunnitelmia asiakkaan tarpeiden mukaisesti."
  },
  {
    title: "Pienimuotoiset sähkö-, tele- ja kylmätekniikan korjaus- ja asennuspalvelut",
    description:
      "Toteutamme pienimuotoisia korjaus- ja asennustöitä sähkö-, tele- ja kylmätekniikan kohteissa. Työt arvioidaan aina tapauskohtaisesti."
  },
  {
    title: "Ilmalämpöpumppujen ja jäähdytyslaitteiden tarjoukset, myynti ja asennus",
    description:
      "Tarjoamme ilmalämpöpumppuihin ja jäähdytyslaitteisiin liittyviä tarjous- ja myyntipalveluita. Autamme sopivan laitteen valinnassa kohteen ja käyttötarpeen mukaan."
  },
  {
    title: "LVI- ja sähkötarvikkeiden tarjoukset ja myynti",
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
        <section className="on-ink bg-ink-900 text-mist">
          <div className={`${container} pb-section-sm pt-section-sm lg:pt-24`}>
            <h1 className="max-w-[1016px] text-display text-white lg:text-display-lg">
              Sähkö-, tele-, LVI- ja kylmätekniikan palvelut Leppävirralta
            </h1>

            <div
              className={`${grid} mt-12 gap-y-14 border-t border-rule-dark pt-8 sm:mt-16 sm:pt-10`}
            >
              <div className={colLeft}>
                <p className="max-w-[36em] text-lead [text-wrap:balance]">
                  Teemme sähkölaitteistojen kuntotutkimuksia ja kaapelitutkauksia sekä
                  konsultoimme sähkö- ja telejärjestelmiin liittyvissä kysymyksissä. Myymme
                  LVI- ja sähkötarvikkeita, ilmalämpöpumppuja ja jäähdytyslaitteita. Teemme
                  myös pienimuotoisia suunnittelu-, korjaus- ja asennustöitä.
                </p>
                <div className="mt-10 flex flex-wrap items-center gap-x-9 gap-y-5">
                  <a href="#yhteys" className={buttonOnInk}>
                    Pyydä tarjous
                  </a>
                  <a href="#palvelut" className={linkOnInk}>
                    Katso palvelut
                    <Arrow direction="down" />
                  </a>
                </div>
              </div>

              <aside aria-label="Yhteystiedot" className={colRight}>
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
            <h2 className={titleOnWhite}>Sähkölaitteistojen kuntotutkimukset</h2>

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
                  className="marked border-t border-rule py-5 text-ink lg:border-ink lg:pb-0 lg:pr-8 lg:pt-6 lg:text-heading"
                >
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={`${container} pb-section`}>
          <h2 className={titleOnWhite}>Muut palvelut</h2>
          <ul className="mt-10 border-b border-rule lg:mt-14">
            {services.map((service) => (
              <li
                key={service.title}
                className={`${grid} gap-y-3 border-t border-rule py-8 first:border-ink lg:py-10`}
              >
                <h3 className={`${colLeft} max-w-[26em] text-heading font-medium text-ink`}>
                  {service.title}
                </h3>
                <p className={colRight}>{service.description}</p>
              </li>
            ))}
          </ul>
          <div className={`${grid} mt-8`}>
            <p className={`${colRight} text-small text-muted`}>
              Kaikki palvelut ja toimitukset toteutetaan erillisen tarjouksen perusteella.
            </p>
          </div>
        </section>

        <section id="yhteys" className="on-ink bg-ink-900 text-mist">
          <div className={`${container} ${grid} gap-y-16 py-section`}>
            <div className={colLeft}>
              <h2 className="text-title text-white">Pyydä tarjous</h2>
              <p className="mt-6 max-w-[30em] text-lead">
                Kerro lyhyesti kohteesta, palvelutarpeesta tai tarvikkeista, niin teemme
                tarjouksen.
              </p>
              <ContactDetails className="mt-12 max-w-[491px] lg:mt-16" />
            </div>
            <div className={`${colRight} lg:pt-3`}>
              <ContactForm />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter home />
    </>
  );
}

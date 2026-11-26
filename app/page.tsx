import Link from "next/link";
import { ContactDetails } from "../components/contact-details";
import { ContactForm } from "../components/contact-form";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { company } from "../lib/company";
import { buttonPrimary, container, textLink } from "../lib/styles";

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
        <section className={`${container} py-14 md:py-20`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-16">
            <div>
              <h1 className="max-w-[18ch] text-[32px] sm:text-[46px] lg:text-[54px]">
                Sähkö-, tele-, LVI- ja kylmätekniikan palvelut Leppävirralta
              </h1>
              <p className="mt-6 max-w-[60ch] text-[18px] text-ink-muted sm:text-[19px]">
                Teemme sähkölaitteistojen kuntotutkimuksia ja kaapelitutkauksia sekä
                konsultoimme sähkö- ja telejärjestelmiin liittyvissä kysymyksissä. Myymme
                LVI- ja sähkötarvikkeita, ilmalämpöpumppuja ja jäähdytyslaitteita. Teemme
                myös pienimuotoisia suunnittelu-, korjaus- ja asennustöitä.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <a href="#yhteys" className={buttonPrimary}>
                  Pyydä tarjous
                </a>
                <a href="#palvelut" className={textLink}>
                  Katso palvelut
                </a>
              </div>
            </div>

            <aside
              aria-label="Yhteystiedot"
              className="rounded border border-line p-6 sm:max-w-[340px] lg:mt-2"
            >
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
            </aside>
          </div>
        </section>

        <section id="palvelut" className="bg-brand-tint">
          <div className={`${container} py-14 md:py-20`}>
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16">
              <div>
                <h2 className="text-[30px] sm:text-[36px]">
                  Sähkölaitteistojen kuntotutkimukset
                </h2>
                <p className="mt-5 max-w-[62ch]">
                  <strong className="font-semibold">
                    Mitä kiinteistön sähköjärjestelmässä pitää korjata nyt, ja mitä voi
                    suunnitella myöhemmäksi?
                  </strong>{" "}
                  JOB Future Oy tutkii sähkölaitteiston kunnon ja antaa selkeät suositukset
                  kunnossapidon, korjausten ja investointien suunnitteluun.
                </p>
                <p className="mt-4 max-w-[62ch]">
                  <strong className="font-semibold">
                    JOB Future Oy on SETI Oy:n hyväksymä sähkölaitteiston
                    kuntotutkijayritys.
                  </strong>{" "}
                  Tutkimuksista vastaa Juha Tykkyläinen, jolla on SETI Oy:n myöntämä
                  sähkölaitteiston kuntotutkijan pätevyys ja yli 30 vuoden kokemus
                  sähköalalta.
                </p>
                <p className="mt-7">
                  <Link href="/kuntotutkimukset" className={textLink}>
                    Lue lisää kuntotutkimuksista
                  </Link>
                </p>
              </div>

              <ul className="divide-y divide-brand/25 self-start border-y border-brand/25">
                {surveyFacts.map((fact) => (
                  <li key={fact} className="py-4 font-medium">
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={`${container} py-14 md:py-20`}>
          <h2 className="text-[30px] sm:text-[36px]">Muut palvelut</h2>
          <ul className="mt-8 grid gap-x-16 border-b border-line md:grid-cols-2">
            {services.map((service) => (
              <li key={service.title} className="border-t border-line py-6">
                <h3 className="text-[20px] leading-snug">{service.title}</h3>
                <p className="mt-2 text-ink-muted">{service.description}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-ink-muted">
            Kaikki palvelut ja toimitukset toteutetaan erillisen tarjouksen perusteella.
          </p>
        </section>

        <section id="yhteys" className="border-t border-line bg-band">
          <div className={`${container} py-14 md:py-20`}>
            <div className="grid gap-10 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-16">
              <div>
                <h2 className="text-[30px] sm:text-[36px]">Pyydä tarjous</h2>
                <p className="mt-5 text-ink-muted">
                  Kerro lyhyesti kohteesta, palvelutarpeesta tai tarvikkeista, niin teemme
                  tarjouksen.
                </p>
                <ContactDetails className="mt-8" />
              </div>
              <div className="self-start rounded border border-line bg-white p-5 sm:p-8">
                <ContactForm />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter home />
    </>
  );
}

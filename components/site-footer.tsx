import Link from "next/link";
import { company } from "../lib/company";
import { container } from "../lib/styles";
import { NavLink } from "./nav-link";

export function SiteFooter({ home = false }: { home?: boolean }) {
  return (
    <footer className="border-t border-line bg-white">
      <div
        className={`${container} flex flex-col gap-6 py-10 text-[15px] text-ink-muted md:flex-row md:items-start md:justify-between`}
      >
        <div>
          <p className="font-semibold text-ink">{company.name}</p>
          <address className="mt-1 not-italic">
            {company.street}, <span className="whitespace-nowrap">{company.postal}</span>
          </address>
          <p>Y-tunnus {company.businessId}</p>
        </div>

        <div>
          <p>
            <a href={company.phoneHref} className="tabular-nums hover:text-brand">
              {company.phone}
            </a>
          </p>
          <p>
            <a href={company.emailHref} className="hover:text-brand">
              {company.email}
            </a>
          </p>
        </div>

        <nav aria-label="Alavalikko">
          <ul className="space-y-1">
            <li>
              <NavLink href="/#palvelut" home={home} className="hover:text-brand">
                Palvelut
              </NavLink>
            </li>
            <li>
              <Link href="/kuntotutkimukset" className="hover:text-brand">
                Sähkölaitteistojen kuntotutkimukset
              </Link>
            </li>
            <li>
              <NavLink href="/#yhteys" home={home} className="hover:text-brand">
                Pyydä tarjous
              </NavLink>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

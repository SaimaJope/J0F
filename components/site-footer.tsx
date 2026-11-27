import Image from "next/image";
import Link from "next/link";
import { company } from "../lib/company";
import { colLeft, container, grid, quietOnInkList } from "../lib/styles";
import { NavLink } from "./nav-link";

export function SiteFooter({ home = false }: { home?: boolean }) {
  return (
    <footer className="on-ink bg-ink-950 text-small text-mist-dim">
      <div className={`${container} ${grid} gap-y-10 py-section-sm`}>
        <div className={colLeft}>
          <p className="flex items-center gap-3.5 text-white">
            <Image
              src="/logo-white.png"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
            <span className="text-heading font-medium">{company.name}</span>
          </p>
          <address className="mt-6 not-italic">
            {company.street}, <span className="whitespace-nowrap">{company.postal}</span>
          </address>
          <p className="mt-2 tabular-nums">Y-tunnus {company.businessId}</p>
        </div>

        <div className="lg:col-span-2 lg:col-start-8 lg:pt-1.5">
          <p>
            <a href={company.phoneHref} className={`${quietOnInkList} tabular-nums text-mist`}>
              {company.phone}
            </a>
          </p>
          <p className="mt-2">
            <a href={company.emailHref} className={`${quietOnInkList} text-mist`}>
              {company.email}
            </a>
          </p>
        </div>

        <nav aria-label="Alavalikko" className="lg:col-span-3 lg:col-start-10 lg:pt-1.5">
          <ul className="space-y-2">
            <li>
              <NavLink href="/#palvelut" home={home} className={`${quietOnInkList} text-mist`}>
                Palvelut
              </NavLink>
            </li>
            <li>
              <Link href="/kuntotutkimukset" className={`${quietOnInkList} text-mist`}>
                Sähkölaitteistojen kuntotutkimukset
              </Link>
            </li>
            <li>
              <NavLink href="/#yhteys" home={home} className={`${quietOnInkList} text-mist`}>
                Pyydä tarjous
              </NavLink>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}

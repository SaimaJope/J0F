import Image from "next/image";
import Link from "next/link";
import { company } from "../lib/company";
import { buttonOutline, container, quietOnInk } from "../lib/styles";
import { Motion } from "./motion";
import { NavLink } from "./nav-link";

const nav = [
  { href: "/#palvelut", label: "Palvelut" },
  { href: "/kuntotutkimukset", label: "Kuntotutkimukset" },
  { href: "/#yhteys", label: "Yhteystiedot" }
];

export function SiteHeader({
  home = false,
  quoteHref = "/#yhteys"
}: {
  home?: boolean;
  quoteHref?: string;
}) {
  const links = (className: string) =>
    nav.map((item) => (
      <NavLink key={item.href} href={item.href} home={home} className={className}>
        {item.label}
      </NavLink>
    ));

  return (
    <>
      <Motion />
      {/* The bottom hairline appears once the page scrolls (.site-header). */}
      <header className="site-header on-ink sticky top-0 z-30 border-b bg-ink-900 text-white">
        <div className={`${container} flex h-14 items-center justify-between gap-6 lg:h-header`}>
          <Link href="/" className="flex shrink-0 items-center gap-3">
            <Image
              src="/logo-white.png"
              alt=""
              width={28}
              height={28}
              priority
              className="h-[26px] w-[26px] object-contain lg:h-7 lg:w-7"
            />
            <span className="text-[1.0625rem] font-medium tracking-[-0.015em]">
              {company.name}
            </span>
          </Link>

          <div className="flex items-center gap-8 xl:gap-10">
            <nav
              aria-label="Päävalikko"
              className="hidden items-center gap-8 text-small text-mist lg:flex xl:gap-10"
            >
              {links(quietOnInk)}
            </nav>

            <span aria-hidden className="hidden h-4 w-px bg-white/20 lg:block" />

            <a
              href={company.phoneHref}
              className={`${quietOnInk} whitespace-nowrap text-small font-medium tabular-nums text-white`}
            >
              {company.phone}
            </a>
            <NavLink
              href={quoteHref}
              home={home}
              className={`${buttonOutline} hidden !min-h-[40px] !px-5 !text-small sm:inline-flex`}
            >
              Pyydä tarjous
            </NavLink>
          </div>
        </div>
      </header>

      <nav
        aria-label="Päävalikko"
        className="on-ink border-b border-rule-dark bg-ink-900 text-mist lg:hidden"
      >
        <div className={`${container} flex h-11 items-center justify-between text-[0.875rem] sm:justify-start sm:gap-8 sm:text-small`}>
          {links(`${quietOnInk} whitespace-nowrap`)}
        </div>
      </nav>
    </>
  );
}

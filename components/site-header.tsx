import Image from "next/image";
import Link from "next/link";
import { company } from "../lib/company";
import { buttonPrimary, container } from "../lib/styles";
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
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className={`${container} flex h-[68px] items-center justify-between gap-6`}>
        <Link href="/" className="flex shrink-0 items-center gap-3">
          <Image
            src="/logo.png"
            alt=""
            width={34}
            height={34}
            priority
            className="h-[34px] w-[34px] object-contain"
          />
          <span className="text-[17px] font-semibold tracking-tight">{company.name}</span>
        </Link>

        <nav aria-label="Päävalikko" className="hidden items-center gap-7 text-[16px] lg:flex">
          {links("text-ink-muted transition-colors hover:text-brand")}
        </nav>

        <div className="flex items-center gap-5">
          <a
            href={company.phoneHref}
            className="whitespace-nowrap text-[16px] font-semibold tabular-nums text-brand hover:text-brand-dark"
          >
            {company.phone}
          </a>
          <NavLink
            href={quoteHref}
            home={home}
            className={`${buttonPrimary} hidden !py-2.5 sm:inline-flex`}
          >
            Pyydä tarjous
          </NavLink>
        </div>
      </div>

      <nav aria-label="Päävalikko" className="border-t border-line lg:hidden">
        <div
          className={`${container} flex justify-between py-2.5 text-[14px] sm:justify-start sm:gap-7 sm:text-[15px]`}
        >
          {links("whitespace-nowrap text-ink-muted hover:text-brand")}
        </div>
      </nav>
    </header>
  );
}

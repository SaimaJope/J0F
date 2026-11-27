import Image from "next/image";
import Link from "next/link";
import { company } from "../../lib/company";
import { container, quietOnInk } from "../../lib/styles";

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

export function Bar({ children }: { children?: React.ReactNode }) {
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
export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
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

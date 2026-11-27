import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { VisitTracker } from "../components/visit-tracker";
import { company } from "../lib/company";
import "./globals.css";

// One family. Its hyphen has real sidebearings, so "Sähkö-, tele-, LVI-" keeps
// its rhythm at display size, and the diaeresis sits low enough for tight
// leading over ä and ö.
const sans = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap"
});

const description =
  "JOB Future Oy tekee sähkölaitteistojen kuntotutkimuksia ja kaapelitutkauksia sekä myy LVI- ja sähkötarvikkeita, ilmalämpöpumppuja ja jäähdytyslaitteita.";

export const metadata: Metadata = {
  title: {
    default: "JOB Future Oy – sähkö-, tele-, LVI- ja kylmätekniikan palvelut, Leppävirta",
    template: "%s – JOB Future Oy"
  },
  description,
  metadataBase: new URL(company.url),
  alternates: { canonical: "/" },
  icons: {
    icon: [{ url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" }]
  },
  openGraph: {
    title: company.name,
    description,
    url: "/",
    type: "website",
    locale: "fi_FI",
    siteName: company.name
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fi" className={sans.variable} data-scroll-behavior="smooth">
      <body>
        <a
          href="#sisalto"
          className="on-ink sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:bg-white focus:px-5 focus:py-2.5 focus:font-medium focus:text-ink-900"
        >
          Siirry sisältöön
        </a>
        {children}
        <VisitTracker />
      </body>
    </html>
  );
}

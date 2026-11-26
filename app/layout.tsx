import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { company } from "../lib/company";
import "./globals.css";

const sans = IBM_Plex_Sans({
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
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-brand"
        >
          Siirry sisältöön
        </a>
        {children}
      </body>
    </html>
  );
}

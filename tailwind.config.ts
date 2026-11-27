import type { Config } from "tailwindcss";

// Design tokens
// -------------
// Surfaces  Two only: deep ink-teal (the logo hue, 191°, taken almost to
//           black) and white. No tinted bands.
// Type      Hanken Grotesk. Display sizes are set light with tight tracking,
//           body at 17–18px regular. Five sizes, no more.
// Grid      12 columns, 32px gutters, 1224px content width. Left block is
//           columns 1–6, right block starts at column 8 on every section.
// Lines     Hairlines instead of boxes. Radius is 0, like the logo.
// Accent    Logo teal for small marks on white, a lighter tint of the same
//           hue on ink. Never a fill.
// Motion    One decelerating curve, a few fixed durations (globals.css).
//           Lines draw from the left, list text rises a few pixels.
//           Nothing loops except the sending indicator.
const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    borderRadius: {
      none: "0",
      DEFAULT: "0",
      full: "9999px"
    },
    extend: {
      colors: {
        ink: {
          950: "#051a1f", // footer
          900: "#08232a", // header, hero, contact
          800: "#0f2f37", // form fields on ink
          DEFAULT: "#0b1f24" // headings and strong text on white
        },
        // Text on white
        body: "#33454a", // 10.0:1
        muted: "#5a6b6f", // 5.6:1
        // Text on ink
        mist: {
          DEFAULT: "#c5d2d4", // 10.5:1 on ink-900
          dim: "#93a7ab" // 6.5:1 on ink-900, 5.6:1 on ink-800
        },
        rule: {
          DEFAULT: "#dbe2e3", // hairline on white
          dark: "rgba(255, 255, 255, 0.14)", // hairline on ink
          field: "#7a9197" // field edge on ink, 4.3:1 against ink-800
        },
        brand: {
          DEFAULT: "#0f697c", // logo teal, 6.3:1 on white
          light: "#7fc8d6" // same hue for ink surfaces, 8.7:1 on ink-900
        },
        danger: {
          light: "#ffb4a8" // 9.6:1 on ink-900
        }
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"]
      },
      fontSize: {
        // Below 1024: 34px at 320, 37px at 390, 55px at 768. The longest word,
        // "Sähkölaitteistojen", still fits a 320px screen.
        display: [
          "clamp(2.125rem, 1.2rem + 4.6vw, 4rem)",
          { lineHeight: "1.04", letterSpacing: "-0.035em", fontWeight: "300" }
        ],
        // From 1024: 72px, 96px at 1440, 104px from 1552 up
        "display-lg": [
          "clamp(4.5rem, 6.7vw, 6.5rem)",
          { lineHeight: "1", letterSpacing: "-0.04em", fontWeight: "300" }
        ],
        // 30px on phones, 52px from 1440 up
        title: [
          "clamp(1.875rem, 1.3rem + 2.2vw, 3.25rem)",
          { lineHeight: "1.08", letterSpacing: "-0.03em", fontWeight: "300" }
        ],
        // 26px to 36px: the phone number, the confirmation
        figure: [
          "clamp(1.625rem, 1.4rem + 1vw, 2.25rem)",
          { lineHeight: "1.15", letterSpacing: "-0.025em", fontWeight: "300" }
        ],
        // 19px to 22px
        lead: [
          "clamp(1.1875rem, 1.1rem + 0.4vw, 1.375rem)",
          { lineHeight: "1.5", letterSpacing: "-0.012em" }
        ],
        heading: ["1.3125rem", { lineHeight: "1.3", letterSpacing: "-0.015em" }],
        base: ["1.0625rem", { lineHeight: "1.65" }],
        small: ["0.9375rem", { lineHeight: "1.55" }]
      },
      spacing: {
        // Vertical padding of a section: 72px on phones, 148px at 1440
        section: "clamp(4.5rem, 3rem + 7vw, 10rem)",
        "section-sm": "clamp(3.5rem, 2.5rem + 4.5vw, 7rem)",
        header: "72px"
      },
      maxWidth: {
        page: "1320px"
      },
      // Motion: one curve and its durations, defined as custom properties
      // in globals.css so CSS and Tailwind classes share them.
      transitionTimingFunction: {
        DEFAULT: "var(--ease)",
        motion: "var(--ease)"
      },
      transitionDuration: {
        DEFAULT: "var(--dur-base)",
        quick: "var(--dur-quick)",
        base: "var(--dur-base)",
        slow: "var(--dur-slow)"
      }
    }
  },
  plugins: []
};

export default config;

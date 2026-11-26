import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    borderRadius: {
      none: "0",
      DEFAULT: "3px",
      full: "9999px"
    },
    extend: {
      colors: {
        band: "#f2f5f5",
        ink: {
          DEFAULT: "#111a1c",
          muted: "#465355",
          faint: "#667274"
        },
        line: {
          DEFAULT: "#d6dddd",
          strong: "#869294"
        },
        brand: {
          DEFAULT: "#0f697c",
          dark: "#0a4a56",
          tint: "#e8f1f2"
        },
        danger: {
          DEFAULT: "#a4281f",
          tint: "#fbeeed"
        }
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"]
      },
      maxWidth: {
        page: "1120px"
      }
    }
  },
  plugins: []
};

export default config;

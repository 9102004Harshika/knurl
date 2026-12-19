import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bordeaux: {
          950: "#24060D",
          900: "#3B0B15",
          800: "#4F101E",
          700: "#691628",
          600: "#8A2036",
          500: "#A82E47",
          400: "#C84B65",
        },
        gallery: {
          50: "#FAF9F7",
          100: "#F4F2EE",
          200: "#EAE7E1",
          300: "#D8D4CC",
        },
        noir: {
          950: "#090708",
          900: "#0E0B0C",
          850: "#141012",
          800: "#1B1618",
          700: "#2A2226",
        },
        canvas: {
          light: "#FAF9F7",
          dark: "#0B0809",
        },
        surface: {
          light: "#FFFFFF",
          dark: "#130F11",
        },
        primary: {
          DEFAULT: "var(--accent)",
          hover: "var(--accent-hover)",
          soft: "var(--accent-soft)",
        },
        live: "var(--live)",
        mock: "var(--mock)",
      },
      fontFamily: {
        serif: ["var(--font-cormorant)", "Georgia", "serif"],
        sans: ["var(--font-jost)", "system-ui", "sans-serif"],
        display: ["var(--font-cormorant)", "Georgia", "serif"],
        mono: ["var(--font-ibm-plex-mono)", "ui-monospace", "monospace"],
      },
      letterSpacing: {
        maison: "0.28em",
        wide2: "0.18em",
      },
    },
  },
  plugins: [],
};

export default config;

import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#252726",
        paper: "#f1efe7",
        sand: "#e7e5de",
        dusk: "#222222",
        chalk: "#e9e6e2",
        mist: "#d0cdc3",
        tan: "#b7ab93",
      },
      fontFamily: {
        sans: [
          '"Neue Haas Grotesk Display"',
          '"Helvetica Neue"',
          "Helvetica",
          "Arial",
          '"Hiragino Sans"',
          '"Yu Gothic"',
          "sans-serif",
        ],
      },
      spacing: {
        grid: "var(--grid)",
      },
    },
  },
  plugins: [],
};

export default config;

import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#071226",
          900: "#0B1B3B",
          800: "#122650",
          700: "#1B356B",
        },
        brand: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          500: "#3B82F6",
          600: "#2563EB",
          700: "#1D4ED8",
        },
        surface: {
          page: "#F4F6F9",
          card: "#FFFFFF",
          subtle: "#EEF2F7",
          border: "#E2E8F0",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(11, 27, 59, 0.04), 0 4px 12px rgba(11, 27, 59, 0.04)",
        elevated: "0 10px 30px rgba(11, 27, 59, 0.09)",
      },
    },
  },
  plugins: [],
};

export default config;

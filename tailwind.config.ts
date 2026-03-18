import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      width: {
        sidebar: "var(--sidebar-width, 16rem)",
      },
      spacing: {
        sidebar: "var(--sidebar-width, 16rem)",
      },
    },
  },
  plugins: [],
};
export default config;

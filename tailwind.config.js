/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    // Embedded NatureOS app under app/ — not part of Next UI; scanning it OOMs dev Tailwind.
    "!./app/natureapp/**",
    "!./**/node_modules/**",
    "!./public/blocks/**",
  ],
  theme: {
    extend: {
      // Marketing site palette, taken from the Webflow shared CSS (--base-color-brand--*).
      // Blocks keeps --accent-green / --accent-gold and stone-* classes untouched.
      colors: {
        myco: {
          light: "#fffdfa",
          "light-grey": "#f7f2ed",
          "medium-grey": "#dfddd3",
          "dark-grey": "#8c8a83",
          red: "#e5353a",
          "dark-orange": "#ec6426",
          "light-orange": "#ff925f",
          yellow: "#ffe057",
          "light-green": "#b3d762",
          "dark-green": "#667b38",
          "baby-blue": "#a7e5f5",
          "sky-blue": "#c2f3ff",
          "light-indigo": "#6460a7",
          "dark-indigo": "#3b395e",
          purple: "#a74ced",
          ink: "#111111",
        },
      },
      fontFamily: {
        display: ["var(--font-autoscape)", "ui-serif", "Georgia", "serif"],
        body: ["var(--font-rubik)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

import localFont from "next/font/local";

/** Display / headings. Self-hosted from public/fonts/mycodao (no external font CDN). */
export const autoscape = localFont({
  src: [
    { path: "../public/fonts/mycodao/Autoscape-Light.ttf", weight: "300", style: "normal" },
    { path: "../public/fonts/mycodao/Autoscape-Regular.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/mycodao/Autoscape-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-autoscape",
  display: "swap",
});

/** Body / UI. Variable font, 300-900. */
export const rubik = localFont({
  src: [
    { path: "../public/fonts/mycodao/Rubik-Variable.ttf", weight: "300 900", style: "normal" },
    { path: "../public/fonts/mycodao/Rubik-Italic-Variable.ttf", weight: "300 900", style: "italic" },
  ],
  variable: "--font-rubik",
  display: "swap",
});

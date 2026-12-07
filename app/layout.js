import "./globals.css";
import { autoscape, rubik } from "./fonts";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://mycodao.com"),
  title: "MycoDAO",
  description: "MycoDAO, the Mycology BioDAO.",
  alternates: { canonical: "/" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fffdfa",
};

/**
 * Root layout is intentionally bare. Route groups add their own shell:
 *   (marketing)  public site, RSC-first, no dashboard polling
 *   (app)        Blocks / terminal-adjacent routes wrapped in PulseProviderWrapper
 */
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`h-full ${autoscape.variable} ${rubik.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}

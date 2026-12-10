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
 * Root layout is intentionally bare and loads no global CSS. Route groups add their own shell:
 *   (marketing)  Webflow port of mycodao.com (Webflow CSS + runtime)
 *   (app)        Blocks / terminal-adjacent routes (Tailwind globals.css + PulseProviderWrapper)
 * suppressHydrationWarning: the Webflow head script adds w-mod-* classes to <html> before hydration.
 */
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`h-full ${autoscape.variable} ${rubik.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}

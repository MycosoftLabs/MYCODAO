import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";

/** Public marketing shell. No Pulse provider, no dashboard polling. */
export default function MarketingLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-myco-light font-body text-myco-ink">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}

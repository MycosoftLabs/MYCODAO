import "../globals.css";
import PulseProviderWrapper from "@/components/PulseProviderWrapper";

/** Dashboard-style routes (token, tissue accession). Keeps the existing Pulse provider and look. */
export default function AppLayout({ children }) {
  return (
    <div className="min-h-dvh bg-stone-50 text-stone-800">
      <PulseProviderWrapper>
        <main className="relative w-full min-h-dvh min-h-0">{children}</main>
      </PulseProviderWrapper>
    </div>
  );
}

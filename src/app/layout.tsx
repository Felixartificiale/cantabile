import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "CER · Riparto TIP",
  description:
    "Gestione dell’anagrafica soci e ripartizione trasparente degli incentivi TIP per Comunità Energetiche Rinnovabili.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <body className="bg-[#f5f7f4] text-slate-900 antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./ios26.css";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { Copilot } from "@/components/Copilot";

export const metadata: Metadata = {
  title: "Tessera Ops · Support Admin",
  description:
    "Internal support-operations admin dashboard for Tessera: customers, subscriptions, invoices, tickets, and an audit trail.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Sidebar />
          <main className="main">{children}</main>
        </div>
        <Copilot />
      </body>
    </html>
  );
}

import "./globals.css";
import type { Metadata } from "next";
import { connection } from "next/server";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Sessiondex" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // read the database per request, never at build time
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

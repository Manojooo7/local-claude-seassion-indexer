import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { History, Search } from "lucide-react";
import { listProjects } from "@/lib/queries";
import { allTags } from "@/lib/marks";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarNav } from "@/components/sidebar-nav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sessiondex" };

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <History className="size-4" />
      </span>
      Sessiondex
    </Link>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // read the database per request, never at build time
  const projects = listProjects().map(({ id, name, cwd, sessions }) => ({ id, name, cwd, sessions }));

  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ThemeProvider>
          <div className="flex min-h-screen">
            <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
              <div className="flex h-14 items-center justify-between px-4">
                <Brand />
                <ThemeToggle />
              </div>
              <div className="px-3 pb-3">
                <form action="/search" role="search" className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input name="q" placeholder="Search history" aria-label="Search history" className="h-8 bg-background pl-8" />
                </form>
              </div>
              <div className="flex-1 overflow-y-auto px-3 pb-4">
                <SidebarNav projects={projects} tags={allTags()} />
              </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur md:hidden">
                <Brand />
                <div className="flex items-center gap-1">
                  <Button asChild variant="ghost" size="icon-sm" aria-label="Search">
                    <Link href="/search">
                      <Search />
                    </Link>
                  </Button>
                  <ThemeToggle />
                </div>
              </header>
              <main className="flex-1">{children}</main>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}

import Link from "next/link";
import { History, Search } from "lucide-react";
import { getSidebar } from "@/hooks/layout/sidebar";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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

/** The sidebar on wide screens, a top bar on narrow ones, and the page beside them. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { projects, tags } = getSidebar();
  return (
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
            <SidebarNav projects={projects} tags={tags} />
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
  );
}

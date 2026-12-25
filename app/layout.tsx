import "./globals.css";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { listProjects } from "@/lib/queries";
import { ThemeProvider } from "@/components/theme-provider";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

export const metadata: Metadata = { title: "Claude History" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // read the database per request, never at build time
  const projects = listProjects();

  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ThemeProvider>
        <div className="flex min-h-screen">
          <aside className="w-72 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 flex flex-col h-screen sticky top-0">
            <div className="p-4 space-y-3 border-b border-zinc-200 dark:border-zinc-800">
              <Link href="/" className="block font-semibold">
                ✳ Claude History
              </Link>
              <form action="/search">
                <input name="q" placeholder="Search everything…" className="input" aria-label="Search" />
              </form>
              <nav className="flex gap-3 text-sm">
                <Link href="/" className="hover:underline">Recent</Link>
                <Link href="/settings" className="hover:underline">Settings</Link>
              </nav>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              <div className="px-2 py-1 text-xs uppercase tracking-wide muted">Projects</div>
              {projects.length === 0 && (
                <p className="px-2 text-sm muted">
                  Nothing indexed yet. <Link href="/settings" className="underline">Add a folder</Link>.
                </p>
              )}
              <ul>
                {projects.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/p/${p.id}`}
                      title={p.cwd}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="text-xs muted">{p.sessions}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
          <main className="flex-1 min-w-0">{children}</main>
        </div>
        </ThemeProvider>
      </body>
    </html>
  );
}

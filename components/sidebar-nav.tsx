"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Clock, FileText, FolderClosed, Hash, Search, Settings, Star } from "lucide-react";
import { cn } from "@/lib/utils";

export type NavProject = { id: string; name: string; cwd: string; sessions: number };
export type NavTag = { tag: string; sessions: number };

const LINKS = [
  { href: "/", label: "Recent", icon: Clock },
  { href: "/starred", label: "Starred", icon: Star },
  { href: "/files", label: "Files", icon: FileText },
  { href: "/search", label: "Search", icon: Search },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const item =
  "flex h-8 items-center gap-2 rounded-md px-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground [&_svg]:size-4 [&_svg]:shrink-0";
const active = "bg-sidebar-accent font-medium text-sidebar-foreground";

export function SidebarNav({ projects, tags = [] }: { projects: NavProject[]; tags?: NavTag[] }) {
  const path = usePathname();
  return (
    <>
      <nav className="space-y-0.5" aria-label="Main">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={cn(item, path === href && active)} aria-current={path === href ? "page" : undefined}>
            <Icon className="text-muted-foreground" />
            {label}
          </Link>
        ))}
      </nav>
      {tags.length > 0 && (
        <>
          <div className="mt-6 mb-1 px-2 text-xs font-medium text-muted-foreground">Tags</div>
          <ul className="space-y-0.5" aria-label="Tags">
            {tags.map((t) => {
              const href = `/tags/${encodeURIComponent(t.tag)}`;
              const on = path === href || path === `/tags/${t.tag}`;
              return (
                <li key={t.tag}>
                  <Link href={href} className={cn(item, on && active)} aria-current={on ? "page" : undefined}>
                    <Hash className="text-muted-foreground" />
                    <span className="flex-1 truncate">{t.tag}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{t.sessions}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="mt-6 mb-1 px-2 text-xs font-medium text-muted-foreground">Projects</div>
      {projects.length === 0 ? (
        <p className="px-2 text-sm text-muted-foreground">
          Nothing indexed yet.{" "}
          <Link href="/settings" className="underline underline-offset-4">
            Add a folder
          </Link>
          .
        </p>
      ) : (
        <ul className="space-y-0.5" aria-label="Projects">
          {projects.map((p) => {
            const href = `/p/${p.id}`;
            const on = path === href;
            return (
              <li key={p.id}>
                <Link href={href} title={p.cwd.replace(/^\?/, "")} className={cn(item, on && active)} aria-current={on ? "page" : undefined}>
                  <FolderClosed className="text-muted-foreground" />
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{p.sessions}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

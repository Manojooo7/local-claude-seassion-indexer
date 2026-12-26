"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Light, dark, or follow the system (the default). Stored in localStorage by next-themes. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}

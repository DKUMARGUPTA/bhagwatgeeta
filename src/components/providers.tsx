"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      storageKey="gita-sarathi-theme"
    >
      {children}
      <Toaster
        position="top-center"
        toastOptions={{
          classNames: {
            toast: "!rounded-xl !border-border !bg-card !text-card-foreground !shadow-lg",
            description: "!text-muted-foreground",
          },
        }}
      />
    </ThemeProvider>
  );
}

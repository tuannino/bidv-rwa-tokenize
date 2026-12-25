"use client";

import { RainbowKitProvider, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider, useTheme } from "next-themes";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { useIsMounted } from "@/lib/hooks/use-is-mounted";
import { wagmiConfig } from "@/lib/wagmi";

import "@rainbow-me/rainbowkit/styles.css";

const DARK_WALLET_THEME  = darkTheme({ accentColor: BRAND.walletAccentDark, accentColorForeground: BRAND.walletAccentForegroundDark, borderRadius: "medium" });
const LIGHT_WALLET_THEME = lightTheme({ accentColor: BRAND.walletAccent, accentColorForeground: BRAND.walletAccentForeground, borderRadius: "medium" });

function RainbowWithTheme({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const mounted = useIsMounted();

  const walletTheme = mounted && resolvedTheme === "dark"
    ? DARK_WALLET_THEME
    : LIGHT_WALLET_THEME;

  return (
    <RainbowKitProvider theme={walletTheme} locale="en-US">
      {children}
    </RainbowKitProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <RainbowWithTheme>{children}</RainbowWithTheme>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  );
}

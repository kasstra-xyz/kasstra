import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { BRAND, DOMAIN_LIVE } from "@/config/brand";
import { WalletModalProvider } from "@/components/wallet/WalletButton";
import { WalletProvider } from "@/components/wallet/WalletProvider";
import "./globals.css";

const display = localFont({ src: "../fonts/doto-rounded-latin-700.woff2", weight: "700", variable: "--font-display", display: "swap" });
const text = localFont({ src: "../fonts/google-sans-code-latin-wght.woff2", weight: "400 500", variable: "--font-text", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: { default: `${BRAND.name}: ${BRAND.tagline}`, template: `%s | ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  openGraph: { type: "website", siteName: BRAND.name, title: `${BRAND.name}: ${BRAND.tagline}`, description: BRAND.description, url: "/" },
  twitter: { card: "summary_large_image", ...(BRAND.hasX ? { site: BRAND.xHandle } : {}) },
  robots: DOMAIN_LIVE ? { index: true, follow: true } : { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <body>
        {/* Marks that scripts run, before first paint; without it every chapter is shown in the normal page flow. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <a href="#content" className="skip">Go to the page text</a>
        <WalletProvider>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </body>
    </html>
  );
}

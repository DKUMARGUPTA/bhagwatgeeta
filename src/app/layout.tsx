import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { APP_NAME, APP_NAME_EN } from "@/lib/gita/config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} · ${APP_NAME_EN}`,
    template: `%s · ${APP_NAME}`,
  },
  description:
    "अपने जीवन के सवालों के उत्तर श्रीमद्भगवद्गीता के श्लोकों, कथा-संदर्भ और आज के उदाहरणों के साथ। पूरी तरह आपके डिवाइस पर काम करने वाला ऐप।",
  keywords: [
    "भगवद्गीता",
    "Bhagavad Gita",
    "Gita Sarathi",
    "श्लोक",
    "कृष्ण",
    "अर्जुन",
    "आध्यात्मिक मार्गदर्शन",
  ],
  authors: [{ name: "Gita Sarathi" }],
  applicationName: APP_NAME_EN,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: APP_NAME_EN,
    statusBarStyle: "default",
  },
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: `${APP_NAME} · ${APP_NAME_EN}`,
    description:
      "जीवन के सवाल — गीता के श्लोक, कथा और आज के उदाहरण के साथ।",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ec" },
    { media: "(prefers-color-scheme: dark)", color: "#241b16" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

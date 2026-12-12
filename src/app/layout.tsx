import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Serif_Devanagari } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { APP_NAME, APP_NAME_EN, SITE_URL } from "@/lib/gita/config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Self-hosted serif Devanagari for shlokas and display headings (offline-safe)
const devanagari = Noto_Serif_Devanagari({
  variable: "--font-devanagari-web",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const title = `${APP_NAME} · ${APP_NAME_EN}`;
const description =
  "अपने जीवन के सवालों के उत्तर श्रीमद्भगवद्गीता के श्लोकों, कथा-संदर्भ और आज के उदाहरणों के साथ। पूरी तरह आपके डिवाइस पर काम करने वाला ऐप।";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: title,
    template: `%s · ${APP_NAME}`,
  },
  description,
  keywords: [
    "भगवद्गीता",
    "Bhagavad Gita",
    "Gita Sarathi",
    "गीता सारथी",
    "श्लोक",
    "गीता अर्थ हिंदी",
    "कृष्ण",
    "अर्जुन",
    "आध्यात्मिक मार्गदर्शन",
    "Bhagavad Gita app",
  ],
  authors: [{ name: "Gita Sarathi" }],
  applicationName: APP_NAME_EN,
  manifest: "/manifest.webmanifest",
  alternates: {
    canonical: "/",
  },
  appleWebApp: {
    capable: true,
    title: APP_NAME_EN,
    statusBarStyle: "default",
  },
  icons: {
    icon: "/logo.svg",
    apple: "/logo.svg",
  },
  openGraph: {
    title,
    description: "जीवन के सवाल — गीता के श्लोक, कथा और आज के उदाहरण के साथ।",
    type: "website",
    url: SITE_URL,
    siteName: title,
    locale: "hi_IN",
    images: [
      {
        url: "/comics/og-image.webp",
        width: 1200,
        height: 630,
        alt: "गीता सारथी — श्लोक, कथा और आज का उदाहरण",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: "जीवन के सवाल — गीता के श्लोक, कथा और आज के उदाहरण के साथ।",
    images: ["/comics/og-image.webp"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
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
        className={`${geistSans.variable} ${geistMono.variable} ${devanagari.variable} min-h-screen antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

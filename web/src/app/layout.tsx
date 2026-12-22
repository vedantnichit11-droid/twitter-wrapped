import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://getxwrapped.vercel.app"),
  title: "Twitter Wrapped 2026 — The Year on X, Measured",
  description:
    "The year on X, measured. 2026's most viral posts, global awards, country recaps, monthly breakdowns, and verified ratios.",
  keywords: [
    "Twitter Wrapped 2026",
    "X Wrapped 2026",
    "Twitter Wrapped",
    "X Wrapped",
    "most viral tweets 2026",
    "Twitter ratios 2026",
    "year in review X",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://getxwrapped.vercel.app/",
    siteName: "Twitter Wrapped 2026",
    title: "Twitter Wrapped 2026 — The Year on X, Measured",
    description:
      "The year on X, measured. 2026's most viral posts, global awards, country recaps, monthly breakdowns, and verified ratios.",
    images: [
      {
        url: "/images/theme/intro-dark.webp",
        width: 1200,
        height: 630,
        alt: "Twitter Wrapped 2026",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Twitter Wrapped 2026 — The Year on X, Measured",
    description:
      "The year on X, measured. 2026's most viral posts, global awards, country recaps, monthly breakdowns, and verified ratios.",
    images: ["/images/theme/intro-dark.webp"],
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
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "512x512" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Twitter Wrapped 2026",
  url: "https://getxwrapped.vercel.app/",
  description:
    "The year on X, measured. 2026's most viral posts, global awards, country recaps, monthly breakdowns, and verified ratios.",
};

const themeScript = `(function(){try{var t=localStorage.getItem("iw-theme");document.documentElement.classList.toggle("dark",t!=="light")}catch(e){document.documentElement.classList.add("dark")}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="bg-canvas font-sans text-ink antialiased">
        <div className="ambient" aria-hidden="true" />
        <div className="relative z-10">{children}</div>
        <Analytics />
      </body>
    </html>
  );
}

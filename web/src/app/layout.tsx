import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Internet Wrapped 2026",
  description:
    "The year on X, measured. 2026's most viral posts, worst takes, national embarrassments, and the ratios that ended arguments.",
};

const themeScript = `(function(){try{var t=localStorage.getItem("iw-theme");if(t==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-[#FAFAFA] font-sans text-neutral-900 antialiased dark:bg-[#0A0A0A] dark:text-neutral-100">
        {children}
      </body>
    </html>
  );
}

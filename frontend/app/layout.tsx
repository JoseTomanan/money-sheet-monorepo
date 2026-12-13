import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Shell } from "../components/shell";

const basePath = process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? "";

const robotoMono = localFont({
  src: "./RobotoMono-VariableFont_wght.woff2",
  weight: "100 700",
  display: "optional",
  adjustFontFallback: false,
  variable: "--font-roboto-mono",
});

export const metadata: Metadata = {
  title: "I/O MONEY",
  icons: {
    icon: [
      { url: `${basePath}/favicon.ico`, type: "image/x-icon" },
      { url: `${basePath}/favicon-32x32.png`, type: "image/png", sizes: "32x32" },
      { url: `${basePath}/favicon-16x16.png`, type: "image/png", sizes: "16x16" },
    ],
    apple: { url: `${basePath}/apple-touch-icon.png`, sizes: "180x180" },
  },
  manifest: `${basePath}/site.webmanifest`,
  appleWebApp: { capable: true, title: "I/O Money" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={robotoMono.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('theme-preference');if(t==='light'||t==='dark')document.documentElement.classList.add('theme-'+t)}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}

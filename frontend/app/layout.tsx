import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Shell } from "../components/shell";
import { storageKey } from "../lib/storage-key";

const basePath = process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? "";
const robotoMono = localFont({
  src: "./RobotoMono-VariableFont_wght.woff2",
  weight: "100 700",
  display: "optional",
  adjustFontFallback: false,
  variable: "--font-roboto-mono",
});

// Apply saved browser preferences before hydration and the first paint.
const shellPreferences = `
try {
  var theme = localStorage.getItem('theme-preference');
  if (theme === 'light' || theme === 'dark') document.documentElement.classList.add('theme-' + theme);
  var connection = null;
  try { connection = JSON.parse(localStorage.getItem(${JSON.stringify(storageKey("ms_connection"))}) || 'null'); } catch {}
  var setup = new URLSearchParams(location.search);
  if (connection === null && !localStorage.getItem(${JSON.stringify(storageKey("ms_mock_dismissed"))}) &&
    !(setup.get('gasUrl') && setup.get('apiSecret'))) {
    document.documentElement.setAttribute('data-initial-mock', '');
  }
} catch {}
`;

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light dark",
};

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
            __html: shellPreferences,
          }}
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}

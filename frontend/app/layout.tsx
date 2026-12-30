import type { Metadata, Viewport } from "next";
import ranges from "./font-ranges.json";
import "./globals.css";
import { Shell } from "../components/shell";
import { storageKey } from "../lib/storage-key";

const basePath = process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? "";
const chromeColors = { light: "#f4f5f6", dark: "#000000" };
const fonts = [
  { family: "Inter Variable", file: "inter", weight: "400 900" },
  { family: "robotoMono", file: "roboto-mono", weight: "400 700" },
] as const;

const fontFaces = fonts.flatMap(({ family, file, weight }) =>
  (["core", "extended"] as const).map((part) => `
    @font-face {
      font-family: "${family}";
      font-weight: ${weight};
      font-display: swap;
      src: url("${basePath}/fonts/${file}-${part}.woff2") format("woff2");
      unicode-range: ${ranges[file][part]};
    }`),
).join("");

// Apply saved browser preferences before hydration and the first paint.
const shellPreferences = `
if (navigator.platform.startsWith('Win')) {
  document.documentElement.setAttribute('data-windows', '');
}
try {
  var theme = localStorage.getItem('theme-preference');
  var explicitTheme = theme === 'light' || theme === 'dark';
  if (explicitTheme) document.documentElement.classList.add('theme-' + theme);
  var chrome = document.createElement('meta');
  chrome.id = 'app-theme-color';
  chrome.name = 'theme-color';
  chrome.content = explicitTheme ? ${JSON.stringify(chromeColors)}[theme] : '';
  chrome.media = explicitTheme ? 'all' : 'not all';
  document.head.prepend(chrome);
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
    <html lang="en" suppressHydrationWarning>
      <head>
        {fonts.map(({ file }) => (
          <link
            key={file}
            rel="preload"
            href={`${basePath}/fonts/${file}-core.woff2`}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
        <style>{fontFaces}</style>
        {/* Keep the system fallbacks in the root so route metadata cannot precede the override. */}
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={chromeColors.light} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={chromeColors.dark} />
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

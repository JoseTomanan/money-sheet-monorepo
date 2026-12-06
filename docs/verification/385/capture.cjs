const { mkdir, readFile, writeFile } = require("node:fs/promises");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");

const [nextPackage, fixturePath, outputPath] = process.argv.slice(2);
if (!outputPath) {
  throw new Error("Usage: node capture.cjs <next package directory> <fixture.json> <output directory>");
}
const requireNext = createRequire(resolve(nextPackage, "package.json"));
const { chromium } = requireNext("playwright");
const sharp = requireNext("sharp");
const clock = "2026-12-03T12:00:00+08:00";
const week = "2026-11-29";
const settings = { width: [390, 1280], theme: ["light", "dark"], height: 850, density: 1 };
const gas = "https://fixture.invalid/exec";
const builds = [
  {
    id: "svelte",
    url: "http://127.0.0.1:1111/money-sheet-monorepo/",
    storageKey: "ms_connection",
    routes: { home: "#/home", entries: "#/entries/" + week, summary: "#/summary", statistics: "#/summary/statistics" },
  },
  {
    id: "next",
    url: "http://127.0.0.1:" + (process.env.NEXT_TEST_PORT || "3145") + "/",
    storageKey: "next_ms_connection",
    routes: { home: "", entries: "entries/?week=" + week, summary: "summary/", statistics: "summary/statistics/" },
  },
];
const screens = [
  { name: "home", route: "home" },
  { name: "entries", route: "entries" },
  { name: "summary", route: "summary" },
  { name: "statistics", route: "statistics" },
  { name: "settings", route: "home", open: /^(open )?settings$/i },
  { name: "command-menu", route: "home", open: /^(open )?command menu$/i },
  { name: "entry", route: "home", open: /^add entry$/i },
  { name: "redistribution", route: "entries", open: /^(redistribute|fund redistribution)$/i },
];

async function measure(page) {
  return page.evaluate(() => {
    const observable =
      "h1,h2,h3,h4,[role=heading],header,main,nav,[role=dialog],label," +
      "legend,button,a,input,fieldset,section,[data-entry-row],[data-slot=card],.topbar,.dock";
    const numeric = /^[\s+−-]*(?:₱|PHP|\$|€)|\b(?:Nov|Dec|Thu|Tue|Wed|Fri|Sat|Sun|Mon)\b/;
    const selectors = observable + ",div,p,span,strong,time";
    const round = (value) => Math.round(value * 10) / 10;
    return [...document.querySelectorAll(selectors)]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const css = getComputedStyle(element);
        const label = element.getAttribute("aria-label") || (element.matches("input") ? element.placeholder : "");
        const text = (label || element.innerText || "").replace(/\s+/g, " ").trim();
        if (
          !rect.width || !rect.height || rect.top >= innerHeight || rect.bottom <= 0 ||
          css.visibility === "hidden" || css.clipPath === "inset(50%)" ||
          (!element.matches(observable) && (!text || (!numeric.test(text) && element.children.length)))
        ) {
          return null;
        }
        return {
          element: element.tagName.toLowerCase(),
          role: element.getAttribute("role"),
          class: typeof element.className === "string" ? element.className : "",
          text: text.slice(0, 100),
          box: [rect.x, rect.y, rect.width, rect.height].map(round),
          type: {
            family: css.fontFamily, size: css.fontSize, weight: css.fontWeight,
            lineHeight: css.lineHeight, align: css.textAlign, numeric: css.fontVariantNumeric,
          },
          padding: [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft],
          gap: [css.rowGap, css.columnGap],
        };
      })
      .filter(Boolean);
  });
}

async function capture(browser, options, build, screen, fixture) {
  const page = await browser.newPage(options);
  try {
    await page.clock.setFixedTime(new Date(clock));
    await page.addInitScript(({ key, gasUrl }) => {
      localStorage.setItem(key, JSON.stringify({ gasUrl, apiSecret: "fixture-secret" }));
    }, { key: build.storageKey, gasUrl: gas });

    // Every financial read is local. A missing fixture or unexpected write fails the capture.
    const requests = new Set();
    const unexpected = [];
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === new URL(build.url).origin) return route.continue();
      const action = url.searchParams.get("action");
      if (request.method() === "GET" && url.href.startsWith(gas) && Object.hasOwn(fixture, action)) {
        requests.add(action);
        return route.fulfill({ json: fixture[action] });
      }
      unexpected.push(request.method() + " " + url.origin + url.pathname);
      return route.abort();
    });

    await page.goto(build.url + build.routes[screen.route]);
    await page.getByRole("button", { name: /sync status.*(?:ready|up to date)/i }).waitFor();
    if (screen.route === "statistics") {
      await page.getByText("Where it went", { exact: true }).waitFor();
    }
    if (screen.open) {
      await page.getByRole("button", { name: screen.open }).first().click();
      await page.getByRole("dialog").last().waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
    const screenshot = await page.screenshot({ animations: "disabled", caret: "hide" });
    if (!requests.has("getEntries") || unexpected.length) {
      throw new Error(build.id + "/" + screen.name + " unexpected requests: " + unexpected.join(", "));
    }
    return { screenshot, nodes: await measure(page) };
  } finally {
    await page.close();
  }
}

async function main() {
  const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
  const browser = await chromium.launch();
  const records = [];
  await mkdir(outputPath, { recursive: true });
  try {
    for (const width of settings.width) {
      for (const colorScheme of settings.theme) {
        const options = {
          viewport: { width, height: settings.height },
          deviceScaleFactor: settings.density,
          isMobile: width === 390,
          hasTouch: width === 390,
          colorScheme,
          reducedMotion: "reduce",
          timezoneId: "Asia/Manila",
        };
        for (const screen of screens) {
          const [svelte, next] = await Promise.all(builds.map((build) =>
            capture(browser, options, build, screen, fixture),
          ));
          const file = screen.name + "-" + width + "-" + colorScheme + ".webp";
          await sharp({
            create: { width: width * 2 + 8, height: settings.height, channels: 3, background: "#888888" },
          }).composite([
            { input: svelte.screenshot, left: 0, top: 0 },
            { input: next.screenshot, left: width + 8, top: 0 },
          ]).webp({ quality: 85 }).toFile(resolve(outputPath, file));
          records.push({ width, theme: colorScheme, name: screen.name, file, svelte: svelte.nodes, next: next.nodes });
          console.log(file);
        }
      }
    }
    await writeFile(resolve(outputPath, "measurements.json"), JSON.stringify({
      browser: browser.version(), clock, timezone: "Asia/Manila", settings, records,
    }, null, 2) + "\n");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });

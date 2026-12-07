async (page) => {
  const fixture = AUDIT_FIXTURE;
  const jobs = AUDIT_JOBS;
  const output = AUDIT_OUTPUT;
  const browser = page.context().browser();
  const week = "2026-11-29";
  const emptyWeek = "2026-11-22";
  const gas = "https://fixture.invalid/exec";
  const builds = [
    { id: "svelte", base: "http://127.0.0.1:1111/money-sheet-monorepo/", prefix: "",
      routes: { home: "#/home", entries: "#/entries/" + week, empty: "#/entries/" + emptyWeek, summary: "#/summary", statistics: "#/summary/statistics" } },
    { id: "next", base: "http://127.0.0.1:3112/", prefix: "next_",
      routes: { home: "", entries: "entries/?week=" + week, empty: "entries/?week=" + emptyWeek, summary: "summary/", statistics: "summary/statistics/" } },
  ];
  async function capture(job, build) {
    const [state, width, theme, motion = "reduce"] = job;
    const mobile = width < 768;
    const results = [];
    const context = await browser.newContext({
      viewport: { width, height: 850 }, deviceScaleFactor: 1, timezoneId: "Asia/Manila",
      locale: "en-US", colorScheme: theme, reducedMotion: motion, hasTouch: mobile, isMobile: mobile,
      serviceWorkers: "block",
    });
    const p = await context.newPage();
    p.setDefaultTimeout(3500);
    const btn = (name, within = p) => within.getByRole("button", { name }).first();
    const dialog = () => p.getByRole("dialog").last();
    const add = () => btn(/^add entry$/i);
    const horizontal = () => btn(/^\+\s*add entry$/i);
    const sync = () => btn(/^sync status/i);
    const ready = () => btn(/sync status.*(?:ready|up to date)/i).waitFor();
    const act = control => mobile ? control.tap() : control.click();
    const requests = [];
    const unexpected = [];
    const deletes = [];
    let rows = [...fixture.getEntries.entries];
    if (state === "week-picker") {
      rows.push({ ...rows[0], id: 99, row: 99, date: "2026-11-25", description: "Earlier fixture week" });
    }
    let fail = state.startsWith("error");
    let statsUnavailable = state === "statistics-unavailable";
    let hold = state.startsWith("loading") || statsUnavailable ? Promise.withResolvers() : null;
    let auth = false;
    const save = async (part = state, transient = false) => {
      await p.evaluate(() => document.fonts.ready);
      if (!transient) {
        await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
        await p.evaluate(() => Promise.race([
        Promise.all(document.getAnimations().filter(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))),
        new Promise(resolve => setTimeout(resolve, 650)),
        ]));
      }
      const name = [part, width, theme, motion, build.id].join("-");
      const details = await p.evaluate(() => {
        const box = el => {
          const r = el.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1));
        };
        const describe = el => {
          const s = getComputedStyle(el);
          const icon = el.querySelector("svg") ?? (el.textContent.trim() === "+" ? el : null);
          let content;
          if (icon === el && el.firstChild?.nodeType === Node.TEXT_NODE) {
            const range = document.createRange();
            range.selectNodeContents(el);
            const r = range.getBoundingClientRect();
            content = [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1));
          } else if (icon) content = box(icon);
          return {
            text: (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") || el.tagName).trim().slice(0, 72),
            tag: el.tagName, role: el.getAttribute("role"), dialog: Boolean(el.closest('[role="dialog"]')),
            classes: typeof el.className === "string" ? el.className : "", box: box(el), content,
            border: s.border, radius: s.borderRadius, background: s.backgroundColor, backgroundImage: s.backgroundImage, color: s.color,
            opacity: s.opacity, boxShadow: s.boxShadow, margin: s.margin, gap: s.gap,
            fontFamily: s.fontFamily, letterSpacing: s.letterSpacing, numeric: s.fontVariantNumeric,
            outline: [s.outlineStyle, s.outlineColor, s.outlineWidth, s.outlineOffset],
            font: [s.fontSize, s.fontWeight, s.lineHeight], display: s.display, padding: s.padding,
            overflow: [s.overflowX, s.overflowY], animation: s.animationName,
            transition: [s.transitionProperty, s.transitionDuration],
          };
        };
        const onscreen = el => el.getClientRects().length && el.getBoundingClientRect().width > 0;
        const scroll = [...document.querySelectorAll("*")].filter(el => {
          if (!onscreen(el)) return false;
          const s = getComputedStyle(el);
          return /auto|scroll/.test(s.overflowX + " " + s.overflowY) &&
            (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth || s.overflowX === "scroll" || s.overflowY === "scroll");
        });
        const nodes = [...document.querySelectorAll("button,input,textarea,h1,h2,h3,p,strong,small,label,legend,[role=dialog],[role=option],nav,a,svg text,[aria-hidden=true] > svg,main > section,[data-entry-row],.entry-amount,.entry-date,.entry-description,.label-secondary,.entry-details label > span,.card,.sheet,.latest-card,.hero,.category,.filter-bar,.entries-filters,.date-group,.leg-panel,.leg-card,.bulk-selected-count,.load-error,.skeleton-title,.summary-skeleton,.summary-card,.summary-row,.summary-dot,.summary-change,.summary-money,.summary-category-label,.stats-secondary-label,.stats-category-label,.stats-track,.stats-track > div,.net-verdict-card,.cat-list,.cat-label")].filter(onscreen);
        return {
          body: describe(document.body),
          grain: { opacity: getComputedStyle(document.body, "::before").opacity, image: getComputedStyle(document.body, "::before").backgroundImage },
          root: [innerWidth, innerHeight, document.documentElement.clientWidth, document.documentElement.clientHeight,
            document.documentElement.scrollWidth, document.documentElement.scrollHeight, scrollX, scrollY],
          scroll: scroll.map(el => ({ ...describe(el), pixels: [el.clientWidth, el.clientHeight, el.scrollWidth, el.scrollHeight, el.scrollTop] })),
          focus: { ...describe(document.activeElement), tag: document.activeElement.tagName },
          nodes: nodes.map(el => ({ ...describe(el), disabled: el.disabled ?? null })),
        };
      });
      await p.screenshot({ path: output + "/" + name + ".png", caret: "hide", timeout: 4500 });
      results.push({ name, details });
    };
    try {
      await p.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
      await p.addInitScript(({ prefix, state, gas, theme }) => {
        localStorage.setItem("theme-preference", theme);
        if (state === "connection") localStorage.setItem(prefix + "ms_mock_dismissed", "1");
        else if (state !== "setup-link") localStorage.setItem(prefix + "ms_connection", JSON.stringify({ gasUrl: gas, apiSecret: "fixture-secret" }));
        if (state === "split-motion") {
          const animate = Element.prototype.animate;
          window.__splitAnimations = [];
          Element.prototype.animate = function (keyframes, options) {
            const animation = animate.call(this, keyframes, options);
            if (this.matches(".leg-card, .leg-panel")) {
              animation.pause();
              animation.currentTime = options.duration / 2;
              window.__splitAnimations.push({ animation, keyframes, options });
            }
            return animation;
          };
        }
      }, { prefix: build.prefix, state, gas, theme });
      await p.route("**/*", async route => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin === new URL(build.base).origin) return route.continue();
        if (url.origin !== new URL(gas).origin || url.pathname !== "/exec") {
          unexpected.push(req.method() + " " + url.origin + url.pathname);
          return route.abort();
        }
        const body = req.method() === "POST" ? req.postDataJSON() : null;
        const action = body?.action ?? url.searchParams.get("action");
        requests.push(action);
        if (body) {
          if (action === "validate" && state === "connection") {
            return route.fulfill({ json: auth ? { ok: true } : { ok: false, code: "auth", error: "unauthorized", message: "Fixture validation rejected" } });
          }
          const writeAllowed = ["add-save", "split-save", "edit-save", "delete", "bulk-delete", "redistribution-save", "offline"].includes(state);
          if (writeAllowed && ["addEntry", "addEntries", "updateEntry", "deleteEntry"].includes(action)) {
            if (action === "deleteEntry") {
              deletes.push(Number(body.id));
              rows = rows.filter(row => row.id !== Number(body.id));
              return route.fulfill({ json: { ok: true } });
            }
            if (action === "updateEntry") {
              const { id, action: operation, secret, ...patch } = body;
              const idx = rows.findIndex(row => row.id === Number(body.id));
              if (idx >= 0) rows[idx] = { ...rows[idx], ...patch };
              return route.fulfill({ json: { ok: true } });
            }
            const items = action === "addEntry" ? [body.entry ?? body] : body.entries;
            const entries = items.map((entry, index) => ({
              ...entry, mainCategory: entry.tag, id: rows.length + index + 100, row: rows.length + index + 2,
            }));
            rows.push(...entries);
            return route.fulfill({ json: action === "addEntry" ? { ok: true, entry: entries[0] } : { ok: true, entries } });
          }
        }
        if (!body && Object.hasOwn(fixture, action)) {
          if (hold && action === (state === "statistics-unavailable" ? "getStats" : "getEntries")) await hold.promise;
          if (statsUnavailable && action === "getStats") {
            return route.fulfill({ json: { ok: false, code: "internal", error: "Fixture stats unavailable", message: "Fixture stats unavailable" } });
          }
          if (state === "statistics-empty" && action === "getStats") {
            return route.fulfill({ json: { stats: { ...fixture.getStats.stats, windowTotals: [], windowCategorySpend: [] } } });
          }
          if (fail && ["getEntries", "getMaster", "getStats"].includes(action)) {
            return route.fulfill({ json: { ok: false, code: "internal", error: "Fixture read unavailable", message: "Fixture read unavailable" } });
          }
          return route.fulfill({ json: action === "getEntries" ? { entries: rows } : fixture[action] });
        }
        unexpected.push(req.method() + " " + action);
        return route.abort();
      });
      const routes = {
        entries: "entries", empty: "empty", "empty-add": "empty", summary: "summary", statistics: "statistics",
        edit: "entries", bulk: "entries", "bulk-confirm": "entries", redistribution: "entries",
        loading: "entries", error: "entries", "edit-save": "entries", delete: "entries", "bulk-delete": "entries",
        "redistribution-save": "entries", "week-picker": "entries", "statistics-period": "statistics", "statistics-year": "statistics", "entries-end": "entries",
        "statistics-empty": "statistics", "statistics-unavailable": "statistics", "loading-home": "home", "loading-summary": "summary",
        "error-home": "home", "error-summary": "summary",
      };
      const initial = state === "setup-link"
        ? "?gasUrl=" + encodeURIComponent(gas) + "&apiSecret=fixture-secret#/entries/" + week
        : build.routes[routes[state] ?? "home"];
      await p.goto(build.base + initial, { waitUntil: "domcontentloaded" });
      if (!/^(?:loading|error|connection|statistics-unavailable)/.test(state)) await ready();
      if (state === "statistics" || state === "statistics-empty") await p.getByText("Where it went", { exact: true }).waitFor();
      if (state === "split-motion") {
        await act(add());
        await dialog().waitFor();
        await save("split-motion-before");
        await act(btn(/^(split entry|add split)$/i, dialog()));
        await p.waitForFunction(() => window.__splitAnimations.length === 1);
        await save("split-motion-add-midpoint", true);
        await p.evaluate(() => window.__splitAnimations[0].animation.finish());
        await act(dialog().getByRole("button", { name: /^remove(?: split \d+)?$/i }).last());
        await p.waitForFunction(() => window.__splitAnimations.length === 2);
        await save("split-motion-remove-midpoint", true);
        const timings = await p.evaluate(() => window.__splitAnimations.map(({ animation, keyframes, options }) => {
          animation.finish();
          return { keyframes, options };
        }));
        if (timings[0].options.duration !== (motion === "reduce" ? 80 : 160) || timings[1].options.duration !== (motion === "reduce" ? 80 : 100)) {
          throw new Error(`Split transition timing differs: ${JSON.stringify(timings)}`);
        }
      } else if (["add", "split", "inputs", "add-save", "split-save", "offline", "keyboard-add"].includes(state)) {
        if (state === "keyboard-add") await p.keyboard.press("Shift+N");
        else await act(add());
        await dialog().waitFor();
        if (["inputs", "add-save", "split-save", "offline"].includes(state)) await act(btn(/^Incoming$/i, dialog()));
        if (["split", "split-save"].includes(state)) await act(btn(/^(split entry|add split)$/i, dialog()));
        if (["inputs", "add-save", "split-save", "offline"].includes(state)) {
          await act(btn(/^FOOD$/, dialog()));
          await dialog().getByRole("textbox", { name: /amount/i }).first().fill("40");
          if (state === "split-save") {
            await dialog().getByRole("button", { name: "TRANSIT", exact: true }).last().click();
            await dialog().getByRole("textbox", { name: /amount/i }).last().fill("15");
          }
          await dialog().getByRole("textbox", { name: "Description" }).fill("Synthetic browser audit");
        }
        if (state === "keyboard-add") {
          await save("keyboard-add-open");
          await p.keyboard.press("Escape");
          await dialog().waitFor({ state: "hidden" });
        }
        if (state.endsWith("-save") || state === "offline") {
          if (state === "offline") await context.setOffline(true);
          await act(btn(/^save$/i, dialog()));
          await dialog().waitFor({ state: "hidden" });
          if (state === "offline") {
            await btn(/sync status.*(?:offline|waiting)/i).waitFor();
            await act(sync());
            await dialog().waitFor();
            await save("offline-queued");
            await p.keyboard.press("Escape");
            await context.setOffline(false);
            await ready();
          } else {
            await p.waitForFunction(() => document.body.textContent?.includes("Synthetic browser audit"));
            await ready();
          }
        }
      } else if (state === "empty" || state === "empty-add") {
        await horizontal().waitFor();
        if (state === "empty-add") {
          await horizontal().press("Enter");
          await dialog().waitFor();
          await p.keyboard.press("Escape");
          await dialog().waitFor({ state: "hidden" });
        }
      } else if (state === "settings") {
        await act(btn(/^(open )?settings$/i));
        await dialog().waitFor();
      } else if (state === "connection") {
        const gasInput = p.getByRole("textbox", { name: /(?:web app|^gas|deployment).*url|gas url/i }).first();
        const secret = p.getByLabel(/api secret/i).first();
        await gasInput.waitFor();
        await save("connection-gate");
        await gasInput.fill(gas);
        await secret.fill("fixture-secret");
        await act(btn(/^save(?: connection)?$/i));
        await p.getByText(/unauthorized|rejected|secret.*match|check.*secret/i).first().waitFor();
        await save("connection-rejected");
        auth = true;
        await act(btn(/^save(?: connection)?$/i));
        await ready();
      } else if (state === "sync") {
        await sync().press("Enter");
        await dialog().waitFor();
        await save("sync");
        await p.keyboard.press("Escape");
        await dialog().waitFor({ state: "hidden" });
      } else if (state === "command" || state === "command-filter") {
        await p.keyboard.press("Control+k");
        await dialog().waitFor();
        if (state === "command-filter") {
          await dialog().locator("input").first().fill("entry");
          await p.keyboard.press("ArrowDown");
          await save("command-filter");
          await p.keyboard.press("Escape");
          await dialog().waitFor({ state: "hidden" });
        }
      } else if (state === "week-picker") {
        await act(btn(/^(?:Choose week, )?Nov 29/i));
        await save("week-picker-open");
        const earlier = p.locator('[data-week-key="2026-11-22"]');
        await act(earlier);
        await p.waitForURL(/2026-11-22/);
        await btn(/Earlier fixture week/i).waitFor();
      } else if (state === "statistics-period" || state === "statistics-year") {
        const period = p.getByRole("radio", { name: state === "statistics-year" ? "12 months" : "3 months", exact: true });
        await act(period);
        if (!await period.isChecked()) throw new Error("The statistics period did not change");
        await p.getByText("Where it went", { exact: true }).waitFor();
      } else if (state === "statistics-unavailable") {
        await p.getByRole("status", { name: "Loading statistics" }).waitFor();
        await save("statistics-loading");
        hold.resolve();
        await p.getByText("Statistics unavailable", { exact: true }).first().waitFor();
        await save("statistics-unavailable");
        statsUnavailable = false;
        await act(btn(/^retry$/i));
        await p.getByText("Where it went", { exact: true }).waitFor();
      } else if (state === "entries-end") {
        await p.mouse.move(width / 2, 440);
        await p.mouse.wheel(0, 1080);
        await p.waitForFunction(() => scrollY > 0 || [...document.querySelectorAll("main, .scroll-area, .app")].some(el => el.scrollTop > 0));
      } else if (state === "shortcuts") {
        await p.keyboard.press("g");
        await p.keyboard.press("e");
        await p.waitForURL(/entries/);
        await p.keyboard.press("Shift+Slash");
        await save("entries-keyboard-help");
        await p.keyboard.press("Escape");
        await p.keyboard.press("g");
        await p.keyboard.press("h");
        await p.waitForURL(build.id === "svelte" ? /#\/home/ : build.base);
      } else if (state === "setup-link") {
        await p.waitForURL(url => !url.searchParams.has("gasUrl") && !url.searchParams.has("apiSecret") && url.href.includes("entries"));
        await btn(/Audit sample 1\b/).waitFor();
      } else if (state === "redistribution" || state === "redistribution-save") {
        await act(btn(/^(redistribute|fund redistribution)$/i));
        await dialog().waitFor();
        if (state === "redistribution-save") {
          await dialog().getByPlaceholder("0.00").fill("5");
          await act(dialog().getByRole("button", { name: "FOOD", exact: true }).first());
          await act(dialog().getByRole("button", { name: "TRANSIT", exact: true }).last());
          await save("redistribution-filled");
          await act(btn(/^redistribute$/i, dialog()));
          await dialog().waitFor({ state: "hidden" });
          await ready();
        }
      } else if (state === "edit" || state === "edit-save" || state === "delete") {
        await act(btn(/Audit sample 1\b/));
        await dialog().waitFor();
        if (state === "edit-save") {
          await dialog().getByRole("textbox", { name: "Description" }).fill("Edited synthetic audit");
          await act(btn(/^save$/i, dialog()));
          await dialog().waitFor({ state: "hidden" });
          await ready();
        } else if (state === "delete") {
          const editDelete = () => btn(/^delete entry$/i, dialog());
          await editDelete().press("Enter");
          if (build.id === "next") {
            await dialog().getByRole("heading", { name: /delete/i }).waitFor();
            await btn(/^cancel$/i, dialog()).press("Enter");
            if (deletes.length) throw new Error("Cancel sent a delete");
            await editDelete().waitFor();
            await p.waitForFunction(() => document.activeElement?.textContent?.trim() === "Delete entry");
            await save("delete-cancel");
            await editDelete().press("Enter");
            await btn(/^delete$/i, dialog()).press("Enter");
          }
          await dialog().waitFor({ state: "hidden" });
          await btn(/Audit sample 1\b/).waitFor({ state: "hidden" });
          await btn(/Audit sample 2\b/).waitFor();
          if (deletes.length !== 1 || deletes[0] !== fixture.getEntries.entries.find(entry => /Audit sample 1\b/.test(entry.description)).id) {
            throw new Error("Delete did not target exactly the requested Entry");
          }
          if (build.id === "next" && !await p.evaluate(() => document.activeElement?.matches("[data-entry-row], button[aria-label*=select i]"))) {
            throw new Error("Delete did not restore Entries focus");
          }
          await ready();
        }
      } else if (["bulk", "bulk-confirm", "bulk-delete"].includes(state)) {
        await act(btn(/enter bulk-select mode/i));
        await act(btn(/^select all$/i));
        if (state !== "bulk") {
          await act(btn(/^delete(?: selected)?(?: \(?\d+\)?)?$/i));
          await dialog().waitFor();
          if (state === "bulk-delete") {
            await act(btn(/^delete/i, dialog()));
            await dialog().waitFor({ state: "hidden" });
            await ready();
          }
        }
      } else if (state.startsWith("loading")) {
        for (let attempts = 0; !requests.includes("getEntries") && attempts < 30; attempts++) await p.waitForTimeout(50);
        if (!requests.includes("getEntries")) throw new Error("Cold Entries read did not start");
        if (motion === "no-preference") {
          await p.waitForFunction(() => document.getAnimations().some(animation => animation.animationName === "shimmer"));
          await p.evaluate(() => {
            for (const animation of document.getAnimations()) {
              if (animation.animationName !== "shimmer") continue;
              animation.pause();
              animation.currentTime = 250;
            }
          });
        }
        await save(state);
        hold.resolve();
        await ready();
      } else if (state.startsWith("error") || state === "stale") {
        if (state === "stale") {
          fail = true;
          await act(sync());
          await act(btn(/refresh/i, dialog()));
          await p.keyboard.press("Escape");
          await btn(/sync status.*(?:waiting|unable to sync)/i).waitFor();
          await save("stale");
          await act(sync());
        }
        const retry = state === "stale" ? btn(/refresh|retry/i, dialog()) : btn(/retry/i);
        await retry.waitFor();
        await save(state === "stale" ? "stale-sync" : state);
        fail = false;
        await act(retry);
        if (state === "stale" && await dialog().isVisible()) {
          await dialog().getByText(/confirmed data from sheets/i).first().waitFor();
          await p.keyboard.press("Escape");
        }
        await ready();
      } else if (state === "pull") {
        const b = await add().boundingBox();
        const cdp = await context.newCDPSession(p);
        const preview = p.locator("[data-entry-preview]");
        const point = delta => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 - delta });
        const touch = (type, delta) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: delta === undefined ? [] : [point(delta)] });
        await touch("touchStart", 0);
        await touch("touchMove", 42);
        await preview.waitFor({ state: "visible" });
        await save("pull-preview", true);
        await touch("touchMove", 14);
        await save("pull-reversed", true);
        await touch("touchCancel");
        await preview.waitFor({ state: "hidden" });
        await save("pull-cancel");
        await touch("touchStart", 0);
        await touch("touchMove", 45);
        await touch("touchMove", 110);
        await touch("touchEnd");
        await dialog().waitFor();
      } else if (state === "navigation") {
        const nav = p.getByRole("navigation", { name: "Main navigation" });
        await act(nav.getByText("Entries", { exact: true }));
        await p.waitForURL(/entries/);
        await save("navigation-entries");
        await act(nav.getByText("Summary", { exact: true }));
        await p.waitForURL(/summary/);
        await p.goBack();
        await p.waitForURL(/entries/);
        await p.goForward();
        await p.waitForURL(/summary/);
        await p.reload();
        await ready();
      }
      await save(["keyboard-add", "empty-add", "sync"].includes(state) ? state + "-focus-return" :
        /^(?:loading|error|stale|connection|statistics-unavailable)/.test(state) ? state + "-recovered" :
        state === "command-filter" ? "command-filter-focus-return" : state);
      return { job, build: build.id, results, requests, deletes, unexpected };
    } catch (error) {
      const snapshot = await p.locator("body").ariaSnapshot({ timeout: 1000 }).catch(() => "");
      await save(state + "-partial", true).catch(() => {});
      return { job, build: build.id, results, requests, deletes, unexpected, error: String(error).slice(0, 1200), snapshot: snapshot.slice(0, 4500) };
    } finally {
      hold?.resolve();
      await context.close();
    }
  }
  const tasks = jobs.flatMap(job => builds.map(build => () => capture(job, build)));
  const runs = [];
  for (let offset = 0; offset < tasks.length; offset += 4) {
    runs.push(...await Promise.all(tasks.slice(offset, offset + 4).map(take => take())));
  }
  return { browser: browser.version(), runs };
}

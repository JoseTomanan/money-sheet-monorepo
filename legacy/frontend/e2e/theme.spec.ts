import { test, expect, type Page, type Locator } from './fixtures';

async function boot(page: Page, preference: 'light' | 'dark' | 'system', os: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: os, reducedMotion: 'reduce' });
  await page.addInitScript(pref => localStorage.setItem('theme-preference', pref), preference);
  await page.clock.setFixedTime(new Date('2026-09-11T12:00:00+08:00'));
  await page.goto('/');
  await page.locator('.app-shell').waitFor();
  await page.locator('.loading-spinner').waitFor({ state: 'detached' });
  await expect(page.getByText('Mock Mode', { exact: false }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function editEntry(page: Page) {
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
  await page.locator('.entry-card .entry-desc').first().click();
  await page.locator('.sheet[data-state="open"]').waitFor();
  await page.locator('.sheet[data-state="open"]').evaluate(async el => {
    await Promise.all(el.getAnimations().map(animation => animation.finished.catch(() => {})));
  });
}

test('Matte dock and floating controls follow the active theme and viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await boot(page, 'system', 'dark');
  const dock = page.getByRole('navigation', { name: 'Main navigation' });
  const entries = dock.getByRole('button', { name: 'Entries' });
  const add = page.getByRole('button', { name: 'Add entry', exact: true });
  await entries.click();
  await expect(entries).toHaveAttribute('aria-current', 'page');
  await page.locator('.scroll-area').evaluate(el => el.scrollTo(0, el.scrollHeight));
  const scrollToTop = page.getByRole('button', { name: 'Scroll to top', exact: true });
  const dockTint = (opacity: number) => page.evaluate(opacity => {
    const sample = document.createElement('span');
    sample.style.backgroundColor = `color-mix(in oklab, #171717 ${opacity}%, transparent)`;
    document.body.append(sample);
    const color = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return color;
  }, opacity);
  const mobile = await dockTint(95);
  const desktop = await dockTint(90);

  await expect(dock).toHaveCSS('background-color', mobile);
  await expect(dock).toHaveCSS('border-top-color', 'rgb(48, 48, 48)');
  await expect(entries).toHaveCSS('background-color', 'rgb(47, 47, 47)');
  for (const button of [add, scrollToTop]) {
    await expect(button).toHaveCSS('background-color', mobile);
    await expect(button).toHaveCSS('border-top-color', 'rgb(48, 48, 48)');
  }

  await page.setViewportSize({ width: 1280, height: 700 });
  await expect(dock).toHaveCSS('background-color', desktop);
  await expect(entries.locator('.tab-icon')).toHaveCSS('background-color', 'rgb(47, 47, 47)');
  await expect(add).toHaveCSS('background-color', 'rgb(50, 50, 50)');
  await expect(add).toHaveCSS('color', 'rgb(237, 237, 237)');
  await expect(add).toHaveCSS('border-top-color', 'rgb(48, 48, 48)');

  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('radio', { name: 'Dark', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(dock).toHaveCSS('background-color', desktop);
  await expect(add).toHaveCSS('background-color', 'rgb(50, 50, 50)');
});

async function expectMatteConnectionFields(dialog: Locator) {
  const url = dialog.getByRole('textbox', { name: 'GAS URL' });
  const secret = dialog.getByLabel('API Secret', { exact: true });
  const fields = url.locator('../..');
  await expect(fields).toHaveCSS('background-color', 'rgb(48, 48, 48)');
  await expect(fields.getByLabel('API Secret', { exact: true })).toBeVisible();
  await expect(fields.locator('div.border-t')).toHaveCSS('border-top-color', 'rgb(66, 66, 66)');
  await url.focus();
  await expect(url.locator('..')).toHaveCSS('outline-style', 'solid');
  await expect(url.locator('..')).toHaveCSS('outline-color', 'rgb(163, 201, 193)');

  const save = dialog.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  await expect(save).toHaveCSS('opacity', '0.4');
  await expect(save).toHaveCSS('background-color', 'rgb(50, 50, 50)');
  await expect(save).toHaveCSS('color', 'rgb(237, 237, 237)');
  await url.fill('https://example.test/exec');
  await secret.fill('test-secret');
  await expect(save).toBeEnabled();
  await expect(save).toHaveCSS('opacity', '1');
}

test('Matte Settings distinguishes the connection fields and selected preferences', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, 'dark');
  await page.getByRole('button', { name: 'Open settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings).toHaveCSS('background-color', 'rgb(32, 32, 32)');
  await expectMatteConnectionFields(settings);
  await expect(settings.getByRole('button', { name: 'Done' })).toHaveCSS('color', 'rgb(189, 189, 189)');
  await expect(settings.getByRole('radiogroup', { name: 'Theme' })).toHaveCSS('background-color', 'rgb(32, 32, 32)');
  await expect(settings.getByRole('radio', { name: 'Dark' })).toHaveCSS('background-color', 'rgb(50, 50, 50)');
  const keyboard = settings.getByRole('switch', { name: 'Enable character shortcuts' });
  if (!(await keyboard.isChecked())) {
    await keyboard.focus();
    await page.keyboard.press('Space');
  }
  await expect(keyboard).toBeChecked();
  await expect(keyboard.locator('+ span')).toHaveCSS('background-color', 'rgb(118, 118, 118)');
});

test('Matte Add Entry uses neutral chrome and keeps the Split entry outline accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await boot(page, 'dark');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'New Outgoing', exact: true });
  const split = sheet.getByRole('button', { name: 'Split entry' });
  await expect(sheet).toHaveCSS('background-color', 'rgb(32, 32, 32)');
  await expect(sheet.getByRole('separator').locator('div')).toHaveCSS('background-color', 'rgb(102, 102, 102)');
  await expect(sheet.getByLabel('Description').locator('../..')).toHaveCSS('background-color', 'rgb(48, 48, 48)');
  await expect(sheet.getByLabel('Date', { exact: true }).locator('..')).toHaveCSS('border-top-color', 'rgb(66, 66, 66)');
  await expect(sheet.locator('.dir-btn:not(.active-in, .active-out)')).toHaveCSS('background-color', 'rgb(41, 41, 41)');
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toHaveCSS('color', 'rgb(189, 189, 189)');
  await expect(split).toHaveCSS('color', 'rgb(189, 189, 189)');
  await expect(split).toHaveCSS('border-top-color', 'color(srgb 0.494902 0.494902 0.494902)');
  await page.emulateMedia({ contrast: 'more' });
  await expect(split).toHaveCSS('border-top-color', 'rgb(163, 201, 193)');
});

test('Matte Sync status keeps its semantic indicator on a neutral dialog', async ({ page }) => {
  await boot(page, 'dark');
  const trigger = page.getByRole('button', { name: /^Sync status\./ });
  const dot = trigger.locator('[data-sync-dot]');
  await expect(dot).toHaveCSS('background-color', 'rgb(174, 174, 178)');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Sync status', exact: true });
  await expect(dialog).toHaveCSS('background-color', 'rgb(32, 32, 32)');
  await expect(dialog).toHaveCSS('border-top-color', 'rgb(48, 48, 48)');
  await expect(dialog.getByRole('heading', { name: 'Sync inactive' })).toHaveCSS('color', 'rgb(174, 174, 178)');
});

for (const [preference, systemAppearance, appearance, chrome] of [
  ['light', 'dark', 'light', '#f4f5f6'],
  ['dark', 'light', 'dark', '#080808'],
  ['system', 'dark', 'dark', '#080808'],
] as const) {
  test(`mobile startup and Add Entry date follow ${preference} preference`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: systemAppearance, reducedMotion: 'reduce' });
    await page.addInitScript(pref => localStorage.setItem('theme-preference', pref), preference);
    await page.route('**/src/main.ts', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto('/');

    const override = page.locator('#theme-color-override');
    if (preference === 'system') {
      await expect(override).toHaveAttribute('media', 'not all');
      await expect(page.locator(`#theme-color-${appearance}`)).toHaveAttribute('content', chrome);
    } else {
      await expect(page.locator('html')).toHaveClass(`theme-${appearance}`);
      await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', appearance);
      await expect(override).toHaveAttribute('media', 'all');
      await expect(override).toHaveAttribute('content', chrome);
    }

    await page.unroute('**/src/main.ts');
    await page.reload();
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    await expect(page.locator('.sheet[data-state="open"] input[type="date"]')).toHaveCSS('color-scheme', appearance);
  });
}

// Read rendered paint, compositing alpha and ancestor opacity over actual surfaces.
async function paint(locator: Locator, role: 'text' | 'background' | 'border' = 'text') {
  return locator.evaluate((element, role) => {
    type RGBA = [number, number, number, number];
    const rgba = (value: string): RGBA => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    };
    const over = (top: RGBA, bottom: RGBA): RGBA => {
      const alpha = top[3] + bottom[3] * (1 - top[3]);
      if (alpha === 0) return [0, 0, 0, 0];
      return [0, 1, 2].map(i => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / alpha).concat(alpha) as RGBA;
    };
    const chain: Element[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) chain.push(node);
    const style = getComputedStyle(element);
    let background: RGBA = role === 'background' ? [0, 0, 0, 0] : rgba(style.backgroundColor);
    let foreground = over(rgba(role === 'background' ? style.backgroundColor : role === 'border' ? style.borderLeftColor : style.color), background);
    for (const node of chain) {
      const computed = getComputedStyle(node);
      const opacity = Number(computed.opacity);
      foreground[3] *= opacity;
      background[3] *= opacity;
      if (node.parentElement) {
        const parent = rgba(getComputedStyle(node.parentElement).backgroundColor);
        foreground = over(foreground, parent);
        background = over(background, parent);
      }
    }
    const luminance = (color: RGBA) => color.slice(0, 3).reduce((sum, channel, i) => {
      const s = channel / 255;
      return sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
    }, 0);
    const a = luminance(foreground), b = luminance(background);
    return { color: style.color, background: style.backgroundColor, border: style.borderTopColor,
      contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
  }, role);
}

for (const width of [390, 1024]) {
  test(`light rendering is preserved at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await boot(page, 'light', 'dark');
    for (const view of ['Home', 'Entries', 'Summary'] as const) {
      await page.locator('.tab-bar-pill').getByRole('button', { name: view }).click();
      // Windows Chromium baselines: other hosts still run rendered color checks below.
      if (process.platform === 'win32') {
        await expect(page).toHaveScreenshot(`light-${width}-${view}.png`, { animations: 'disabled', maxDiffPixels: 0, threshold: 0 });
      }
    }
    await editEntry(page);
    if (process.platform === 'win32') {
      await expect(page).toHaveScreenshot(`light-${width}-edit.png`, { animations: 'disabled', maxDiffPixels: 0, threshold: 0 });
    }
    expect(await paint(page.locator('.active-out'))).toMatchObject({
      color: 'rgb(193, 74, 50)', background: 'rgba(193, 74, 50, 0.08)', border: 'rgba(193, 74, 50, 0.2)',
    });
  });
}

test('dark destructive direction is quiet and readable', async ({ page }) => {
  await boot(page, 'dark');
  await editEntry(page);
  const rendered = await paint(page.locator('.active-out'));
  expect(rendered.background).toBe('rgba(233, 158, 147, 0.08)');
  expect(rendered.border).toBe('rgba(233, 158, 147, 0.18)');
  expect(rendered.contrast).toBeGreaterThanOrEqual(4.5);
  const handle = await page.getByRole('separator', { name: 'Drag to resize or dismiss' }).boundingBox();
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y - 90, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('.delete-wrap-visible')).toBeVisible();
  await expect.poll(async () => (await paint(page.locator('.delete-btn'))).contrast).toBeGreaterThanOrEqual(4.5);
});

test('dark Incoming direction is muted and readable on its tint', async ({ page }) => {
  await boot(page, 'dark');
  await editEntry(page);
  await page.getByRole('button', { name: 'Incoming', exact: true }).click();
  const incoming = page.locator('.active-in');
  await expect(incoming).toHaveCSS('color', 'rgba(125, 186, 143, 0.9)');
  const rendered = await paint(incoming);
  expect(rendered.background).toBe('rgba(125, 186, 143, 0.06)');
  expect(rendered.contrast).toBeGreaterThanOrEqual(4.5);
});

test('dark queued entry uses standard row styling with readable amounts', async ({ page }) => {
  await boot(page, 'dark');
  // Fail only the mutation boundary; all data stays in Mock Mode.
  await page.evaluate(async () => {
    const path = '/money-sheet-monorepo/src/lib/api.ts';
    const { gateway, setAdapter, ConnectionError } = await import(path);
    setAdapter(new Proxy(gateway(), { get(target, property) {
      if (property === 'addEntry') return async () => { throw new ConnectionError('Offline theme example'); };
      return Reflect.get(target, property);
    } }));
  });
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  await page.getByRole('button', { name: 'Incoming', exact: true }).click();
  await page.locator('.amount-input').fill('100');
  await page.locator('.field-input').first().fill('Local theme example');
  await page.locator('.tag-pill', { hasText: 'FOOD' }).first().click();
  await page.locator('button.header-btn.save').click();
  await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
  const row = page.locator('.entry-card', { hasText: 'Local theme example' });
  await expect(row.getByLabel('Not yet synced')).toHaveCount(0);
  await expect(row).toHaveCSS('border-left-width', '0px');
  expect((await paint(row.locator('span').filter({ hasText: '+₱100.00' }).last())).contrast).toBeGreaterThanOrEqual(4.5);
});

test('Settings and OS changes keep semantic and Category colors in agreement', async ({ page }) => {
  await boot(page, 'system', 'light');
  const read = () => page.locator('.hero-card').evaluate(el => ({
    foreground: getComputedStyle(el).color,
    background: getComputedStyle(el).backgroundImage,
    category: getComputedStyle(document.querySelector('.entry-stripe')!).backgroundColor,
  }));
  const light = await read();
  await page.emulateMedia({ colorScheme: 'dark' });
  const root = page.locator('html');
  const scheme = page.locator('#theme-color-scheme');
  const override = page.locator('#theme-color-override');
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await expect(override).toHaveAttribute('media', 'not all');
  // CSS tokens and Svelte's category colors settle independently. Capture the
  // complete dark palette rather than an intermediate frame with light stripes.
  await expect.poll(async () => {
    const value = await read();
    return value.foreground !== light.foreground
      && value.background !== light.background
      && value.category !== light.category;
  }).toBe(true);
  const dark = await read();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('radio', { name: 'Light', exact: true }).click();
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(scheme).toHaveAttribute('content', 'light');
  await expect(override).toHaveAttribute('content', '#f4f5f6');
  await expect(override).toHaveAttribute('media', 'all');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Home' }).click();
  await expect.poll(read).toEqual(light);
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('radio', { name: 'Dark', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await expect(scheme).toHaveAttribute('content', 'dark');
  await expect(override).toHaveAttribute('content', '#080808');
  await expect(override).toHaveAttribute('media', 'all');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Home' }).click();
  await expect.poll(read).toEqual(dark);
  await editEntry(page);
  const explicit = await paint(page.locator('.active-out'));
  await page.locator('button.header-btn.cancel').click();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('radio', { name: 'System', exact: true }).click();
  await expect(scheme).toHaveAttribute('content', 'light dark');
  await expect(override).toHaveAttribute('media', 'not all');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
  await editEntry(page);
  await expect.poll(() => paint(page.locator('.active-out'))).toEqual(explicit);
});

test('dark Home amounts and Category picker states are readable at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, 'dark');
  const amounts = page.locator('.cat-amount');
  const canvas = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(amounts).toHaveCount(7);
  for (const amount of await amounts.all()) {
    expect((await paint(amount)).contrast).toBeGreaterThanOrEqual(4.5);
  }
  expect((await paint(page.getByRole('button', { name: 'Add entry', exact: true }))).contrast).toBeGreaterThanOrEqual(3);

  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  await page.getByRole('button', { name: 'Incoming', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'New Incoming', exact: true });
  // Reduced motion still fades in the sheet, and paint includes ancestor opacity.
  await expect(sheet).toHaveCSS('opacity', '1');
  const pills = sheet.getByRole('group', { name: 'Category', exact: true }).getByRole('button');
  await expect(pills).toHaveCount(7);
  for (const pill of await pills.all()) {
    expect((await paint(pill)).contrast).toBeGreaterThanOrEqual(4.5);
    await pill.click();
    await expect(pill).toHaveAttribute('aria-pressed', 'true');
    await expect(pill).toHaveCSS('color', canvas);
    expect((await paint(pill)).contrast).toBeGreaterThanOrEqual(4.5);
  }
});

test('dark Home uses neutral grouped surfaces', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(8, 8, 8)');
  await expect(page.locator('.hero-card')).toHaveCSS('background-image', /28, 28, 30/);
  for (const chip of await page.locator('.cat-chip').all()) {
    await expect(chip).toHaveCSS('background-color', 'rgb(28, 28, 30)');
  }
});

test('dark Latest entries share a charcoal group', async ({ page }) => {
  await boot(page, 'dark');
  await expect(page.locator('.today-section')).toHaveCSS('background-color', 'rgb(28, 28, 30)');
});

test('dock stays opaque with reduced transparency or increased contrast', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Media emulation uses Chromium DevTools');
  await page.setViewportSize({ width: 390, height: 700 });
  await boot(page, 'dark');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }],
  });
  const dock = page.locator('.tab-bar-pill');
  await dock.getByRole('button', { name: 'Entries' }).click();
  const filters = page.locator('.filter-bar-glass');
  const scroll = page.locator('.scroll-area');
  await scroll.evaluate(el => el.scrollTo({ top: el.scrollHeight }));
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(dock).toHaveCSS('backdrop-filter', /blur/);
  await expect(filters).toHaveCSS('backdrop-filter', /blur/);

  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
  });
  await expect(dock).toHaveCSS('backdrop-filter', 'none');
  await expect(dock).toHaveCSS('background-color', 'rgb(23, 23, 23)');
  await expect(filters).toHaveCSS('backdrop-filter', 'none');
  await expect(filters).toHaveCSS('background-color', 'rgb(8, 8, 8)');

  await page.setViewportSize({ width: 1280, height: 700 });
  await expect(dock).toHaveCSS('background-color', 'rgb(23, 23, 23)');
  await session.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-transparency', value: 'no-preference' },
      { name: 'prefers-contrast', value: 'more' },
    ],
  });
  await expect(dock).toHaveCSS('background-color', 'rgb(23, 23, 23)');
  await expect(dock).toHaveCSS('backdrop-filter', 'none');
  await page.setViewportSize({ width: 390, height: 700 });
  await expect(dock).toHaveCSS('background-color', 'rgb(23, 23, 23)');
  await expect(dock).toHaveCSS('backdrop-filter', 'none');
});

test('dark negative amounts and bulk deletion remain readable on tinted surfaces', async ({ page }) => {
  await boot(page, 'dark');
  await page.getByRole('button', { name: 'Add entry', exact: true }).click();
  await page.getByRole('button', { name: 'Incoming', exact: true }).click();
  await page.locator('.amount-input').fill('-100');
  await page.locator('.field-input').first().fill('Negative theme example');
  await page.locator('.tag-pill', { hasText: 'FOOD' }).first().click();
  await page.locator('button.header-btn.save').click();
  await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
  const row = page.locator('.entry-card', { hasText: 'Negative theme example' });
  const amount = row.locator('span[style*="--destructive"]');
  expect((await paint(amount)).contrast).toBeGreaterThanOrEqual(4.5);
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  await row.click();
  await expect(row).toHaveAttribute('aria-checked', 'true');
  expect((await paint(amount)).contrast).toBeGreaterThanOrEqual(4.5);
  expect((await paint(page.locator('.delete-sel-btn'))).contrast).toBeGreaterThanOrEqual(4.5);
  await page.locator('.delete-sel-btn').click();
  const sheet = page.locator('.sheet[data-state="open"]');
  await expect(sheet).toHaveCSS('opacity', '1');
  const confirm = sheet.getByRole('button', { name: 'Delete entry', exact: true });
  expect((await paint(confirm)).contrast).toBeGreaterThanOrEqual(4.5);
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
});

test('dark Summary semantic text stays readable', async ({ page }) => {
  await boot(page, 'dark');
  await page.locator('.tab-bar-pill').getByRole('button', { name: 'Summary' }).click();
  const amounts = page.locator('span[style*="--destructive"], span[style*="--positive"]');
  expect(await amounts.count()).toBeGreaterThan(0);
  for (const amount of await amounts.all()) {
    expect((await paint(amount)).contrast).toBeGreaterThanOrEqual(4.5);
  }
  await page.getByRole('button', { name: 'Deeper statistics' }).click();
  const bar = page.locator('div[style*="background: var(--positive)"]');
  await expect(bar).toHaveCSS('opacity', '0.85');
  expect((await paint(bar, 'background')).contrast).toBeGreaterThanOrEqual(3);
});

for (const preference of ['dark', 'system'] as const) {
  test(`FINANCE stays muted yellow and readable with ${preference} preference`, async ({ page }) => {
    await boot(page, preference, 'dark');
    const chip = page.locator('.cat-chip', { hasText: 'Finance' });
    await expect(chip).toHaveCSS('background-color', 'rgb(28, 28, 30)');
    await expect(chip.locator('.cat-dot')).toHaveCSS('background-color', 'rgba(201, 184, 94, 0.65)');
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    await page.getByRole('button', { name: 'Incoming', exact: true }).click();
    const tag = page.locator('.tag-pill', { hasText: 'FINANCE' }).first();
    await expect(tag).toHaveCSS('color', 'rgba(201, 184, 94, 0.9)');
    await page.locator('.amount-input').fill('365');
    await page.locator('.field-input').first().fill('Finance yellow example');
    await tag.click();
    await page.locator('button.header-btn.save').click();
    await page.locator('.sheet[data-state="open"]').waitFor({ state: 'detached' });
    await page.locator('.tab-bar-pill').getByRole('button', { name: 'Entries' }).click();
    const band = page.locator('.entry-card', { hasText: 'Finance yellow example' }).locator('.entry-desc-band');
    await expect(band).toHaveCSS('color', 'rgba(201, 184, 94, 0.9)');
    expect((await paint(band.locator('.entry-desc'))).contrast).toBeGreaterThanOrEqual(4.5);
    await page.locator('.entry-card', { hasText: 'Finance yellow example' }).screenshot({ path: test.info().outputPath('finance-dark.png') });
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(band).toHaveCSS('color', preference === 'system' ? 'rgb(99, 107, 14)' : 'rgba(201, 184, 94, 0.9)');
  });
}

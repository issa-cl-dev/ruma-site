const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const base = "https://ruma-test.invalid/ruma-site/";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (!url.href.startsWith(base)) return route.abort();
      const file = path.resolve(root, url.pathname.slice("/ruma-site/".length) || "index.html");
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404 });
      return route.fulfill({ path: file });
    });
    const errors = [];
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    const selected = key => page.waitForFunction(key =>
      document.querySelector("#menu-panel").getAttribute("aria-labelledby") === "tab-" + key, key);
    const choose = async key => {
      await page.locator('#menu-tabs [data-tab="' + key + '"]').click();
      await selected(key);
    };

    await page.goto(base + "menu.html");
    await page.evaluate(() => RumaCart.ready);
    assert.deepEqual(await page.locator("#menu-tabs .tab").allTextContents(), ["Кофе и напитки", "Завтраки и кухня", "Роллы"]);
    const expectedCounts = await page.evaluate(() => Object.fromEntries(Object.entries(MENU).map(([key, cats]) => [key, cats.reduce((n, c) => n + c.items.length, 0)])));
    assert.equal(await page.locator("#menu-panel .item").count(), expectedCounts.drinks);
    const drinkChips = await page.locator(".chip").allTextContents();
    const row = name => page.locator('.item').filter({ has: page.getByRole('heading', { name, exact: true }) });
    const shownPrice = name => row(name).locator('.item__price').textContent().then(t => t.replace(/\s/g, ' '));
    assert.equal(await shownPrice("Фильтр"), "от 230 ₽");
    assert.equal(await shownPrice("Капучино хит"), "от 260 ₽");
    assert.equal(await shownPrice("V60"), "220 ₽");

    const expectedPhotos = await page.evaluate(() => Object.fromEntries(Object.entries(MENU).map(([key, cats]) => [key, cats.reduce((n, c) => n + c.items.filter(item => item.photo).length, 0)])));
    assert.equal(expectedPhotos.drinks, 12);
    assert.equal(await page.locator("#menu-panel .item__photo").count(), expectedPhotos.drinks);
    assert.equal(await row("Фильтр").locator(".item__photo, .item__main--photo, .item__open").count(), 0, 'positions without photos keep the plain row');
    const assets = await page.evaluate(() => Object.entries(MENU).flatMap(([group, cats]) =>
      cats.flatMap(cat => cat.items.filter(item => item.photo).map(item => ({
        group, photo: item.photo, count: item.photoCount || 2,
      })))
    ));
    for (const asset of assets) {
      for (const suffix of ['', '-320', '-640', ...(asset.count === 2 ? ['-detail'] : [])]) {
        assert.ok(fs.existsSync(path.join(root, 'img', asset.group, asset.photo + suffix + '.webp')), `missing ${asset.group}/${asset.photo}${suffix}.webp`);
      }
    }

    await row("Эспрессо").locator(".item__open").click();
    assert.equal(await page.locator("#roll-title").textContent(), "Эспрессо");
    assert.equal(await page.locator("#roll-gallery img").count(), 2);
    assert.equal(await page.locator("#roll-dots button").count(), 2);
    assert.equal(await page.locator("#roll-comp").isVisible(), false);
    await page.locator("#roll-gallery").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector('#roll-dots button[aria-current="true"]')?.dataset.index === '1');
    await page.locator('#roll-dots button[data-index="0"]').click();
    await page.waitForFunction(() => document.querySelector('#roll-dots button[aria-current="true"]')?.dataset.index === '0');
    await page.keyboard.press("Escape");
    await row("Эспрессо").locator(".item__open").press("Enter");
    assert.equal(await page.locator("#roll-title").textContent(), "Эспрессо");
    await page.keyboard.press("Escape");

    await row("Урбеч").locator(".item__open").press("Space");
    assert.equal(await page.locator("#roll-gallery img").count(), 1);
    assert.equal(await page.locator("#roll-dots").isVisible(), false);
    assert.equal(await page.locator("#roll-dots button").count(), 0);
    await page.keyboard.press("Escape");

    await page.getByRole('button', { name: 'Добавить в заказ: Фильтр', exact: true }).click();
    const filterOptions = (await page.locator('.variant-btn').allTextContents()).map(t => t.replace(/\s/g, ' '));
    assert.ok(filterOptions[0].includes('230') && filterOptions[1].includes('260'));
    await page.keyboard.press('Escape');

    await page.getByRole("button", { name: "Добавить в заказ: Капучино", exact: true }).click();
    await page.locator(".variant-btn").last().click();
    await page.waitForFunction(() => RumaCart.count() === 1);

    await choose("food");
    assert.equal(await page.locator("#menu-panel .item").count(), expectedCounts.food);
    assert.equal(expectedPhotos.food, 18);
    assert.equal(await page.locator("#menu-panel .item__photo").count(), expectedPhotos.food);
    assert.equal(await row("Паста с курицей").locator(".item__photo, .item__main--photo, .item__open").count(), 0, 'chicken pasta stays a plain row without the wrong photo');
    await page.getByRole("button", { name: "Добавить в заказ: Бургер", exact: true }).click();
    await page.waitForFunction(() => RumaCart.count() === 2);
    const breakfast = row("Дагестанский завтрак хит");
    assert.equal(await breakfast.locator(".item__desc").count(), 0, 'description stays inside the photo dialog');
    await breakfast.locator(".item__open").click();
    assert.equal(await page.locator("#roll-gallery img").count(), 2);
    assert.match(await page.locator("#roll-comp").textContent(), /картошка жареная/);
    await page.locator("#roll-add").click();
    await page.waitForFunction(() => RumaCart.count() === 3);
    await choose("rolls");
    assert.equal(await page.locator("#menu-panel .roll-card").count(), expectedCounts.rolls);
    assert.equal(await page.locator('.card-actions').evaluateAll(groups => groups.every(group => {
      const outer = group.getBoundingClientRect();
      const price = group.querySelector('.roll-card__price').getBoundingClientRect();
      const button = group.querySelector('.item__add').getBoundingClientRect();
      return Math.abs((price.left + button.right) / 2 - (outer.left + outer.right) / 2) <= 1 && Math.abs(button.left - price.right - 16) <= 1;
    })), true, 'price and add button must form one centered group');

    assert.equal(await page.locator("#chips").isVisible(), false);
    const text = await page.locator(".roll-card__desc").first().textContent();
    await page.locator(".roll-card__open").first().click();
    assert.equal(await page.locator("#roll-comp").textContent(), text);
    assert.equal(await page.locator("#roll-gallery img").count(), 2);
    await page.locator("#roll-add").click();
    await page.waitForFunction(() => RumaCart.count() === 4);
    const message = await page.evaluate(() => RumaCart.buildMessage());
    assert.match(message, /Капучино \(300 мл\).*280 ₽/);
    assert.match(message, /Бургер — 490 ₽/);
    assert.match(message, /Дагестанский завтрак — 550 ₽/);
    assert.match(message, /Калифорния с креветкой — 450 ₽/);
    assert.match(message, /Итого: 1770 ₽/);
    await choose("drinks");
    assert.deepEqual(await page.locator(".chip").allTextContents(), drinkChips);
    await page.goBack();
    await selected("rolls");
    await page.reload();
    await selected("rolls");
    await page.evaluate(() => RumaCart.ready);
    assert.equal(await page.evaluate(() => RumaCart.count()), 4);
    await page.goBack();
    await selected("food");
    await page.goForward();
    await selected("rolls");

    // Previous URLs and homepage previews land in the same catalogue.
    await page.goto(base + "rolls.html?from=qr");
    await page.waitForURL(base + "menu.html?from=qr#rolls");
    await selected("rolls");
    await page.goto(base + "index.html#rolls");
    await selected("rolls");
    assert.equal(await page.locator(".section.rolls").count(), 0);
    assert.equal(await page.locator("#menu-panel .roll-card").count(), 4);
    await choose("drinks");
    assert.equal(await page.locator("#menu-panel .item__photo").count(), 1, 'featured raf has a photo on the homepage');
    await page.locator("#menu-panel .item__open").click();
    assert.equal(await page.locator("#roll-title").textContent(), "Урбеч");
    assert.equal(await page.locator("#roll-gallery img").count(), 1);
    await page.keyboard.press("Escape");
    await choose("rolls");
    await page.locator("#full-menu-link").click();
    await page.waitForURL(base + "menu.html#rolls");
    await selected("rolls");
    await page.locator('.tabbar__item[data-key="home"]').click();
    await page.waitForURL(base + "index.html");
    await page.locator('.tabbar__item[data-key="menu"]').click();
    await page.waitForURL(base + "menu.html#rolls");
    await selected("rolls"); // возврат сохраняет прежний раздел
    await page.goto(base + "index.html");
    await page.locator('.tabbar__item[data-key="menu"]').click();
    await page.waitForURL(base + "menu.html");

    // Back to the initial hashless URL must preserve Forward and allow leaving the catalogue.
    await choose("food");
    await page.goBack();
    await selected("drinks");
    assert.equal(page.url(), base + "menu.html");
    await page.goForward();
    await selected("food");
    await page.goBack();
    await selected("drinks");
    await page.goBack();
    assert.equal(page.url(), base + "index.html");
    await page.goto(base + "menu.html#rolls");
    await selected("rolls");
    await page.evaluate(() => { location.hash = "main"; });
    assert.equal(await page.locator("#menu-tabs .is-active").getAttribute("data-tab"), "rolls");
    assert.equal(page.url(), base + "menu.html#main");

    // All labels fit and remain tappable at narrow widths. Arrow navigation reaches all three tabs.
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const key of ["drinks", "food", "rolls"]) {
        await choose(key);
        const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll("#menu-panel *")].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(el => ({ name: el.className, text: el.textContent.slice(0, 60) })) }));
        assert.ok(overflow.width <= width, width + "px: overflow in " + key + ": " + JSON.stringify(overflow));
        assert.equal(await page.locator(".tab").evaluateAll(tabs => tabs.every(t => t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1)), true, width + "px: clipped labels");
      }
    }
    await page.locator('#menu-tabs [data-tab="drinks"]').focus();
    await page.keyboard.press("ArrowRight");
    await selected("food");
    await page.keyboard.press("ArrowRight");
    await selected("rolls");

    // Motion-enabled rapid switching must leave the last selected panel mounted.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => ["drinks", "food", "rolls"].forEach(key => document.querySelector('#menu-tabs [data-tab="' + key + '"]').click()));
    await selected("rolls");
    await page.waitForFunction(() => document.querySelector("#menu-panel").getAnimations().length === 0);
    assert.equal(await page.locator(".roll-card").count(), expectedCounts.rolls);
    // The panel must not continue scrolling after the fade, or rerender on a repeated tap.
    await page.setViewportSize({ width: 440, height: 956 });
    await choose("drinks");
    await page.waitForFunction(() => document.querySelector("#menu-panel").getAnimations().length === 0);
    const transition = await page.evaluate(async () => {
      window.scrollTo({ top: 1000, behavior: "instant" });
      const panel = document.getElementById("menu-panel");
      let renders = 0;
      const observer = new MutationObserver(records => { renders += records.filter(r => r.attributeName === 'aria-labelledby').length; });
      observer.observe(panel, { attributes: true });
      const tab = document.querySelector('#menu-tabs [data-tab="food"]');
      tab.click();
      const positions = [scrollY];
      for (let i = 0; i < 30; i++) { await new Promise(requestAnimationFrame); positions.push(scrollY); }
      for (let i = 0; i < 10; i++) tab.click();
      await new Promise(requestAnimationFrame);
      const animations = panel.getAnimations().length;
      observer.disconnect();
      return { positions, renders, animations };
    });
    assert.ok(Math.max(...transition.positions) - Math.min(...transition.positions) <= 1, 'scrolling must finish before the fade begins');
    assert.equal(transition.renders, 1);
    assert.equal(transition.animations, 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log("Unified menu: all sections, photos, cart, redirects, history, keyboard and responsive layout passed.");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

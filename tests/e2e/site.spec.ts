import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const WS = "wss://api.granadametro.com/ws/metro";
const ARRIVALS = "https://api.granadametro.com/metro/llegadas";
const STATUS = "https://api.granadametro.com/metro/estado";

const arrivals = (minutes: number) => [
  { parada: { linea: "1", id: "116", nombre: "Recogidas" }, proximos: [{ direccion: "Albolote", minutos: minutes }, { direccion: "Armilla", minutos: 0 }] },
  { parada: { linea: "1", id: "112", nombre: "Caleta" }, proximos: [{ direccion: "Armilla", minutos: 9 }] },
];
const snapshot = (minutes: number) => JSON.stringify({ type: "snapshot", fetched_at: new Date().toISOString(), arrivals: arrivals(minutes) });
const cors = { "access-control-allow-origin": "*" };

async function mockStatus(page: Page, normal = true, texto = "Servicio sin incidencias") {
  await page.route(STATUS, (route) => route.fulfill({ headers: cors, json: { normal, texto, actualizado: new Date().toISOString() } }));
}

async function mockSocket(page: Page) {
  const sockets: { route: WebSocketRoute; closed: boolean }[] = [];
  await page.routeWebSocket(WS, (route) => {
    const socket = { route, closed: false };
    sockets.push(socket);
    route.onClose(() => { socket.closed = true; });
    route.send(snapshot(4));
  });
  return sockets;
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("home shows live trains and follows the chosen station", async ({ page }) => {
  await mockStatus(page, false, "Retrasos puntuales");
  await mockSocket(page);
  await page.goto("/");
  const board = page.locator("[data-board]");
  await expect(board.locator("[data-board-state]")).toHaveText("En directo");
  await expect(board.locator('[data-direction="Albolote"]')).toContainText("4 min");
  await expect(board.locator('[data-direction="Armilla"]')).toContainText("Llegando");
  await expect(board.locator("[data-service-status]")).toHaveText("Aviso del servicio: Retrasos puntuales");

  await board.getByRole("combobox").selectOption({ label: "Caleta" });
  await expect(board.locator('[data-direction="Armilla"]')).toContainText("9 min");
  await board.getByRole("link").click();
  await expect(page).toHaveURL("/estaciones/caleta/");
});

test("falls back to REST when the WebSocket fails", async ({ page }) => {
  await mockStatus(page);
  await page.routeWebSocket(WS, (route) => route.close());
  await page.route(ARRIVALS, (route) => route.fulfill({ headers: cors, json: arrivals(7) }));
  await page.goto("/estaciones/recogidas/");
  await expect(page.locator('[data-direction="Albolote"]')).toContainText("7 min");
  await expect(page.locator("[data-board-state]")).toHaveText("En directo");
});

test("says so when nothing is reachable, and claims no service status", async ({ page }) => {
  await page.routeWebSocket(WS, (route) => route.close());
  await page.route("https://api.granadametro.com/**", (route) => route.abort());
  await page.goto("/estaciones/recogidas/");
  await expect(page.locator("[data-board-state]")).toHaveText("Sin conexión", { timeout: 20_000 });
  await expect(page.locator("[data-board-message]")).toBeVisible();
  await expect(page.locator("[data-service-status]")).toBeHidden();
});

test("a hidden tab disconnects and a visible one reconnects once", async ({ page }) => {
  await mockStatus(page);
  const sockets = await mockSocket(page);
  await page.goto("/");
  await expect(page.locator("[data-board-state]")).toHaveText("En directo");
  expect(sockets).toHaveLength(1);

  await setHidden(page, true);
  await expect.poll(() => sockets[0].closed).toBe(true);
  await page.waitForTimeout(1500);
  expect(sockets).toHaveLength(1);

  await setHidden(page, false);
  await expect.poll(() => sockets.length).toBe(2);
});

test("a stale notice is shown to the visitor", async ({ page }) => {
  await mockStatus(page);
  const sockets = await mockSocket(page);
  await page.goto("/en/");
  await expect(page.locator("[data-board-state]")).toHaveText("Live");
  sockets[0].route.send(JSON.stringify({ type: "stale", fetched_at: "x", age_seconds: 400 }));
  await expect(page.locator("[data-board-state]")).toHaveText("Not up to date");
});

test.describe("today's timetable", () => {
  test("on a Saturday night it gives the 02:00 last train and the night frequency", async ({ page }) => {
    // 22:30 UTC on Saturday 16 January 2027 is 23:30 in Granada, whatever the browser's time zone.
    await page.clock.setFixedTime(new Date("2027-01-16T22:30:00Z"));
    await page.goto("/horarios/");
    await expect(page.locator("[data-today]")).toHaveText(
      "Hoy rige el horario de sábados: el último metro sale de Albolote y Armilla a las 02:00. Ahora pasa cada 15 minutos.",
    );
  });

  test("in English, after midnight it is still the night before", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-01-16T00:15:00Z")); // 01:15 on Saturday in Granada
    await page.goto("/en/timetable/");
    await expect(page.locator("[data-today]")).toHaveText(
      "Tonight the Friday and holiday eve timetable still applies: the last train leaves Albolote and Armilla at 02:00. Right now trains run every 15 minutes.",
    );
  });

  test("without JavaScript the general timetable stays", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/horarios/");
    await expect(page.locator("[data-today]")).toContainText("El último metro sale a las 23:00, o a las 02:00");
    await context.close();
  });
});

test("no page scrolls sideways", async ({ page }) => {
  await mockStatus(page);
  await mockSocket(page);
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of ["/", "/en/", "/estaciones/", "/estaciones/estacion-de-ferrocarril/", "/horarios/", "/tarifas/", "/form.html", "/privacidad.html"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("the language link goes to the same page", async ({ page }) => {
  await mockStatus(page);
  await mockSocket(page);
  await page.goto("/estaciones/recogidas/");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en/stations/recogidas/");
});

test("the theme toggle switches and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await mockStatus(page);
  await mockSocket(page);
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Tema oscuro" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Tema claro" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("the theme is set before the page renders and follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { themeAtLoad: string | undefined }).themeAtLoad = document.documentElement.dataset.theme;
    });
  });
  await mockStatus(page);
  await mockSocket(page);
  await page.goto("/");
  expect(await page.evaluate(() => (window as unknown as { themeAtLoad: string | undefined }).themeAtLoad)).toBe("dark");
});

test("the mobile menu opens, and closes with Escape", async ({ page }) => {
  await mockStatus(page);
  await mockSocket(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Abrir menú" });
  const stations = page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Estaciones" });
  await expect(stations).toBeHidden();
  await toggle.click();
  await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "true");
  await expect(stations).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
  await expect(stations).toBeHidden();
  await expect(page.locator("[data-menu-toggle]")).toBeFocused();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("station details are still readable", async ({ page }) => {
    await page.goto("/estaciones/recogidas/");
    // getByText ignores <noscript>.
    await expect(page.locator("noscript p")).toBeVisible();
    await expect(page.locator("[data-board-state]")).toBeHidden();
    await expect(page.getByText("Recogidas es la parada 16 de las 26")).toBeVisible();
  });
});

test.describe("download link", () => {
  const PLAY = "https://play.google.com/store/apps/details?id=com.josedelosrios.MetroGranadaApp";
  const APP_STORE = "https://apps.apple.com/es/app/granadametro/id6757682003";
  const stub = (page: Page) =>
    page.route(/^https:\/\/(play\.google|apps\.apple)\.com\//, (route) => route.fulfill({ contentType: "text/html", body: "store" }));

  test.describe("on Android", () => {
    test.use({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
    test("goes to Google Play", async ({ page }) => {
      await stub(page);
      for (const path of ["/descargar/", "/en/download/"]) {
        await page.goto(path);
        await expect(page).toHaveURL(PLAY);
      }
    });
  });

  test.describe("on iPhone", () => {
    test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" });
    test("goes to the App Store", async ({ page }) => {
      await stub(page);
      await page.goto("/descargar/");
      await expect(page).toHaveURL(APP_STORE);
    });
  });

  test.describe("on a desktop", () => {
    test.use({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", hasTouch: false, isMobile: false });
    test("stays and shows both stores", async ({ page }) => {
      await page.goto("/en/download/");
      await expect(page).toHaveURL("/en/download/");
      await expect(page.getByRole("link", { name: "Get it on Google Play" })).toHaveAttribute("href", PLAY);
      await expect(page.getByRole("link", { name: "Download on the App Store" })).toHaveAttribute("href", APP_STORE);
      await page.getByRole("link", { name: "Español" }).click();
      await expect(page).toHaveURL("/descargar/");
    });
  });
});

test("the header download button opens the download page", async ({ page, isMobile }) => {
  await mockStatus(page);
  await mockSocket(page);
  await page.goto("/horarios/");
  const header = page.locator("[data-header]");
  if (isMobile) await header.locator("[data-menu-toggle]").click();
  // Check the target, not the navigation: on a phone /descargar/ moves on to the store straight away.
  await expect(header.getByRole("link", { name: "Descargar" }).filter({ visible: true })).toHaveAttribute("href", "/descargar/");
});

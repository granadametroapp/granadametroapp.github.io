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

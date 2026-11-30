import { chromium } from "playwright";

const base = "http://127.0.0.1:3000";
const out = "/opt/cursor/artifacts";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.setDefaultTimeout(20000);

async function shot(name) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log("saved", name);
}

try {
  await page.goto(`${base}/login`, { waitUntil: "networkidle" });
  await page.getByLabel("Staff code").fill("mani");
  await page.getByLabel("PIN").fill("8024");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin");
  await page.getByText("Posts this week").waitFor();
  await shot("09-admin-overview");
  await page.getByRole("link", { name: "Stylists" }).click();
  await page.getByRole("heading", { name: "Stylists" }).waitFor();
  await shot("10-admin-stylists");
  await page.getByRole("link", { name: "Appointments" }).click();
  await page.getByRole("heading", { name: "Appointments" }).waitFor();
  await shot("11-admin-appointments");
  await page.getByRole("link", { name: "Consents" }).click();
  await page.getByText("same lighting fix").waitFor();
  await shot("12-admin-consents");
  await page.getByRole("link", { name: "Import" }).click();
  await page.getByRole("heading", { name: "Import a Meevo report" }).waitFor();
  await shot("13-admin-import");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Booking link").waitFor();
  await shot("14-admin-settings");
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`${base}/admin`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Recent shares" }).waitFor();
  await shot("15-admin-overview-wide");
  console.log("admin ok");
} catch (error) {
  await page.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}

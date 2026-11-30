import { mkdir, writeFile } from "fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";

const base = "http://127.0.0.1:3000";
const out = "/opt/cursor/artifacts";

async function jpeg(label, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1125">
    <rect width="100%" height="100%" fill="${color}"/>
    <ellipse cx="450" cy="430" rx="170" ry="210" fill="#f3d5c4"/>
    <rect x="280" y="660" width="340" height="300" rx="90" fill="#2c2422"/>
    <text x="450" y="1040" text-anchor="middle" font-size="54" font-family="Georgia" fill="#fffdfb">${label}</text>
  </svg>`;
  const path = `/tmp/sora-${label.toLowerCase()}.jpg`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toFile(path);
  return path;
}

async function shot(page, name) {
  const path = `${out}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  console.log("saved", path);
}

const beforePath = await jpeg("Before", "#8f3d4a");
const afterPath = await jpeg("After", "#d8c7a8");
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  permissions: ["camera", "clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
page.setDefaultTimeout(20000);

try {
  await page.goto(`${base}/login`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Salon Sora" }).waitFor();
  await shot(page, "01-login");

  await page.getByLabel("Staff code").fill("alicia");
  await page.getByLabel("PIN").fill("2580");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/today");
  await page.getByRole("heading", { name: "Up next" }).waitFor();
  await page.getByText("Take a before photo of Maya").waitFor();
  await shot(page, "02-today");

  await page.getByText("Take a before photo of Maya").click();
  await page.waitForURL("**/capture/**");
  await page.getByRole("button", { name: "Take before photo" }).waitFor();
  await page.waitForTimeout(800);
  await shot(page, "03-before");

  await page.locator("input[type=file]").setInputFiles(beforePath);
  await page.getByText("The client has read this and agrees.").waitFor();
  await shot(page, "04-consent");

  await page.getByRole("checkbox").check();
  const canvas = page.getByLabel("Client signature");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Signature pad has no box");
  await page.mouse.move(box.x + 24, box.y + 90);
  await page.mouse.down();
  for (let i = 0; i < 12; i += 1) {
    await page.mouse.move(box.x + 30 + i * 22, box.y + 70 + (i % 3) * 28, { steps: 4 });
  }
  await page.mouse.up();
  await page.getByRole("button", { name: "Save consent" }).click();
  await page.getByRole("button", { name: "Take after photo" }).waitFor();
  await page.locator(".ghost").waitFor();
  await page.waitForTimeout(600);
  await shot(page, "05-after-ghost");

  await page.locator("input[type=file]").setInputFiles(afterPath);
  await page.getByRole("button", { name: "Warm" }).waitFor();
  await shot(page, "06-captions");

  await page.getByRole("button", { name: "Use this caption" }).click();
  await page.getByRole("button", { name: "Share to Instagram" }).waitFor();
  await page.locator("img.side-by-side").waitFor();
  await page.waitForTimeout(400);
  await shot(page, "07-share");

  const download = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
  await page.getByRole("button", { name: "Share to Instagram" }).click();
  await download;
  await page.getByText("This share was logged.").waitFor();
  await shot(page, "08-shared");

  await page.goto(`${base}/today`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await page.getByLabel("Staff code").fill("mani");
  await page.getByLabel("PIN").fill("8024");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/admin");
  await page.getByText("Posts this week").waitFor();
  await shot(page, "09-admin-overview");

  await page.getByRole("link", { name: "Stylists" }).click();
  await page.getByRole("heading", { name: "Stylists" }).waitFor();
  await shot(page, "10-admin-stylists");

  await page.getByRole("link", { name: "Appointments" }).click();
  await page.getByRole("heading", { name: "Appointments" }).waitFor();
  await shot(page, "11-admin-appointments");

  await page.getByRole("link", { name: "Consents" }).click();
  await page.getByRole("heading", { name: "Consent ledger" }).waitFor();
  await page.getByText("same lighting fix").first().waitFor();
  await shot(page, "12-admin-consents");

  await page.getByRole("link", { name: "Import" }).click();
  await page.getByRole("heading", { name: "Import a Meevo report" }).waitFor();
  await shot(page, "13-admin-import");

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("heading", { name: "Settings" }).waitFor();
  await shot(page, "14-admin-settings");

  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`${base}/admin`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Recent shares" }).waitFor();
  await shot(page, "15-admin-overview-wide");

  await writeFile(`${out}/e2e-result.txt`, "ok\n");
  console.log("e2e ok");
} catch (error) {
  await page.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => undefined);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}

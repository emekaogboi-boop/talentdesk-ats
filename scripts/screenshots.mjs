import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const outDir = "docs/screenshots";

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

try {
  // 1. Public careers board
  const publicPage = await context.newPage();
  await publicPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
  await publicPage.screenshot({ path: `${outDir}/careers-board.png` });
  await publicPage.close();

  // 2. Recruiter dashboard
  const recruiterContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const recruiterPage = await recruiterContext.newPage();
  await recruiterPage.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await recruiterPage.getByRole("button", { name: "One-Click Demo Recruiter" }).click();
  await recruiterPage.waitForURL("**/admin");
  await recruiterPage.waitForLoadState("networkidle");
  await recruiterPage.screenshot({ path: `${outDir}/recruiter-dashboard.png` });
  await recruiterContext.close();

  // 3. Hiring manager workspace
  const managerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const managerPage = await managerContext.newPage();
  await managerPage.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await managerPage.getByRole("button", { name: "One-Click Demo Hiring Manager" }).click();
  await managerPage.waitForURL("**/manager");
  await managerPage.waitForLoadState("networkidle");
  await managerPage.screenshot({ path: `${outDir}/hiring-manager.png` });
  await managerContext.close();

  // 4. Candidate portal
  const portalContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const portalPage = await portalContext.newPage();
  await portalPage.goto(`${baseUrl}/portal`, { waitUntil: "networkidle" });
  await portalPage.getByRole("button", { name: "One-Click Demo Candidate Login" }).click();
  await portalPage.waitForLoadState("networkidle");
  await portalPage.screenshot({ path: `${outDir}/candidate-portal.png` });
  await portalContext.close();
} finally {
  await browser.close();
}

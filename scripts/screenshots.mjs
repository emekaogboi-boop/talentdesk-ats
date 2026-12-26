import assert from "node:assert/strict";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const browser = await chromium.launch(process.env.USE_SYSTEM_CHROME ? { channel: 'chrome' } : {});
await mkdir("docs/screenshots", { recursive: true });

async function capture(name, path, ready, login, mobile = false) {
  const context = await browser.newContext({
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:3000",
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1040 },
    colorScheme: "light",
    reducedMotion: "reduce",
    locale: "en-US",
    timezoneId: "America/Toronto",
  });
  try {
    const page = await context.newPage();
    await page.goto(path, { timeout: 90000 });
    if (login) await page.getByRole("button", { name: login }).click();
    await page.getByText(ready).first().waitFor({ timeout: 60000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.waitForLoadState('networkidle');
    await page.addStyleTag({ content: "nextjs-portal {display:none!important}" });
    await page.screenshot({
      path: "docs/screenshots/" + name + ".png",
      animations: "disabled",
      fullPage: name === "article",
    });
    const checkView = async (theme) => {
      await page.evaluate(async () => {
        document.body.getBoundingClientRect();
        await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
      });
      const report = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      const metrics = await page.evaluate(() => ({
        nodes: document.querySelectorAll("*").length,
        overflow: document.documentElement.scrollWidth - innerWidth,
        load: Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd),
      }));
      console.log("REVIEW", name, theme, JSON.stringify(metrics), JSON.stringify(report.violations.map(v => [v.id,v.nodes.length,v.nodes[0]?.target,v.nodes[0]?.failureSummary])));
    };
    {
      await checkView("light");
      await page.emulateMedia({ colorScheme: "dark" });
      await checkView("dark");
      await page.emulateMedia({ colorScheme: "light" });
    }
    if (name === "journal-mobile") {
      await page.getByRole("searchbox", {name:"Search articles"}).fill("zzznomatches");
      await page.getByText(/No matches. Try/).waitFor();
      await page.getByRole("button", {name:"Reset", exact:true}).click();
      await page.getByLabel("Article category").selectOption({label:"Compensation"});
      await page.getByText("1 story", {exact:true}).waitFor();
    }
    if (name === "article") await page.getByRole("heading", {name:"Related stories"}).waitFor();
    if (name === "recruiter-dashboard") {
      await page.getByRole("button", {name:"Take a tour"}).click();
      for (let step = 1; step <= 5; step++) {
        await page.getByRole("region", { name:"Recruiter tour" }).getByText(new RegExp(step + " of 5")).waitFor();
        await page.getByRole("button", {name:step === 5 ? "Finish tour" : "Next step",exact:true}).click();
      }
      await page.setViewportSize({width:390,height:844});
      await page.getByRole("radio", {name:"Midnight theme"}).click();
      assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
      await page.getByRole("radio", {name:"Light theme"}).click();
      await page.setViewportSize({width:1440,height:1040});
      const nav = page.getByRole("navigation", {name:"Admin sections"});
      for (const [label, heading] of [["Calendar","Interview calendar"],["Alerts","Notification centre"],["Analytics","Recruitment analytics"]]) {
        await nav.getByRole("button", {name:label}).click();
        await page.getByRole("heading", {name:heading}).waitFor();
        if (label === "Calendar") await page.getByLabel("Next month").click();
        if (label === "Analytics") await page.getByLabel("Filter open roles").selectOption({index:1});
      }
      await nav.getByRole("button", {name:/Applicants/}).click();
      await page.getByRole("button", {name:"Stage board"}).click();
      await page.getByLabel("Hiring stages").waitFor();
      await page.screenshot({path:"docs/screenshots/stage-board.png",animations:"disabled"});
    }
  } finally {
    await context.close();
  }
}

try {
  await capture("careers-board", "/", /Senior Frontend Engineer/i);
  await capture("journal", "/journal", /Small pull requests/i);
  await capture("journal-mobile", "/journal", /Small pull requests/i, undefined, true);
  await capture("article", "/journal/small-pull-requests-are-a-kindness", /Small pull requests/i);
  await capture("recruiter-dashboard", "/login", /Action Required/i, /One-Click Demo Recruiter/i);
  await capture("hiring-manager", "/login", /Senior Frontend Engineer/i, /One-Click Demo Hiring Manager/i);
  await capture("candidate-portal", "/portal", /My Profile/i, /One-Click Demo Candidate/i);
} finally {
  await browser.close();
}

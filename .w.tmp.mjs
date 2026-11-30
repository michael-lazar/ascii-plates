import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await (await b.newContext({ viewport: { width: 1600, height: 800 } })).newPage();
await p.goto("http://localhost:5199/");
await p.waitForTimeout(1500);
const tools = p.locator(".toolbar-group .tool-button");
const n = await tools.count();
const out = [];
for (let i = 0; i < n; i++) {
  await tools.nth(i).click();
  await p.waitForTimeout(150);
  const r = await p.evaluate(() => {
    const bar = document.querySelector(".tool-options");
    const kids = [...bar.querySelectorAll(":scope > *")].filter((k) => !k.textContent.includes("Sidebar"));
    const left = bar.getBoundingClientRect().left;
    const right = Math.max(...kids.map((k) => k.getBoundingClientRect().right));
    return { name: (bar.textContent || "").trim().split(/\s+/)[0], width: Math.round(right - left) };
  });
  out.push(`${r.name}:${r.width}`);
}
const sb = await p.evaluate(() => { const s=[...document.querySelectorAll(".tool-options button")].find(b=>b.textContent.includes("Sidebar")); return s ? Math.round(s.getBoundingClientRect().width) : null; });
console.log(out.join("  "), " sidebarBtn:", sb);
await b.close();

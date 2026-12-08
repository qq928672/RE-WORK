import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
await p.screenshot({ path: process.argv[3] });
const t = await p.locator('body').innerText(); console.log(['DDR5', '防詐', '濾芯', '海外 SaaS', '人資系統'].map((k) => `${k}:${t.includes(k)}`).join(' '));
await b.close();

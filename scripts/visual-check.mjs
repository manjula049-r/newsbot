/**
 * Browser smoke test and screenshot capture.
 * Usage: node scripts/visual-check.mjs [baseUrl] [outDir]
 * Requires Playwright's Chromium (npx playwright install chromium).
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const OUT = process.argv[3] || path.join(process.env.TEMP || '.', 'chronicle-shots');
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const problems = [];

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts?.ready);
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let y = 0;
      const step = Math.max(500, Math.floor(window.innerHeight * 0.8));
      const timer = setInterval(() => {
        window.scrollBy(0, step);
        y += step;
        if (y >= document.documentElement.scrollHeight) {
          clearInterval(timer);
          setTimeout(resolve, 350);
        }
      }, 55);
    });
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(450);
}

async function audit(page, label) {
  const result = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const imgs = [...document.querySelectorAll('img')];
    const broken = imgs.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.getAttribute('src'));
    const pending = imgs.filter((img) => !img.complete).length;
    const h1 = document.querySelector('h1')?.textContent?.trim() ?? '';
    const title = document.title;
    const heights = { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight };
    return { overflow, broken, pending, images: imgs.length, h1, title, heights };
  });
  console.log(`[${label}] ${result.title} | imgs=${result.images} pending=${result.pending} broken=${result.broken.length} overflow=${result.overflow}px h=${result.heights.h}`);
  if (result.broken.length) problems.push(`${label}: broken images ${result.broken.join(', ')}`);
  if (result.overflow > 2) problems.push(`${label}: horizontal overflow ${result.overflow}px`);
  return result;
}

const viewports = [
  { name: 'desktop', width: 1440, height: 1000, deviceScaleFactor: 1, isMobile: false },
  { name: 'tablet', width: 834, height: 1112, deviceScaleFactor: 1, isMobile: false },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true },
];

for (const vp of viewports) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.deviceScaleFactor,
    isMobile: vp.isMobile,
    hasTouch: vp.isMobile,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

  const routes = [
    { name: 'home', path: '/', expectH1: /U\.S\. Strikes Naval Shipyard/ },
    { name: 'story', path: '/story/story-2026-12-28-01', expectH1: /U\.S\. Strikes Naval Shipyard/ },
    { name: 'archive', path: '/archive', expectH1: /Every edition/ },
    { name: 'newsroom', path: '/newsroom', expectH1: /Six agents behind it/ },
    { name: 'archive-edition', path: '/edition/2026-12-27', expectH1: /Trump Lets Chip Export Bill/ },
  ];

  for (const route of routes) {
    await page.goto(`${BASE}${route.path}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('main h1', { timeout: 15000 });
    await settle(page);
    const auditResult = await audit(page, `${vp.name}:${route.name}`);
    if (route.expectH1 && !route.expectH1.test(auditResult.h1)) {
      problems.push(`${vp.name}:${route.name}: unexpected h1 "${auditResult.h1}"`);
    }
    if (vp.name === 'desktop' || (vp.name === 'mobile' && ['home', 'story', 'archive', 'newsroom'].includes(route.name))) {
      await page.screenshot({ path: path.join(OUT, `${route.name}-${vp.name}.png`), fullPage: true });
    }
  }

  if (routeIsHome(page)) {
    // Interaction checks on the homepage (desktop only, once).
  }

  // Extra interaction checks at desktop width.
  if (vp.name === 'desktop') {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.lead-headline');
    const leadCount = await page.locator('.lead-story .lead-headline').count();
    const secondaryCount = await page.locator('.secondary-story .secondary-headline').count();
    const cardCount = await page.locator('.lower-deck .story-card').count();
    console.log(`[desktop:home] lead=${leadCount} secondary=${secondaryCount} lowerCards=${cardCount} totalStories=${leadCount + secondaryCount + cardCount}`);
    if (leadCount + secondaryCount + cardCount !== 6) problems.push(`home: expected 6 stories, found ${leadCount + secondaryCount + cardCount}`);
    const pdfHref = await page.locator('.edition-bar a[download]').getAttribute('href');
    console.log(`[desktop:home] download href=${pdfHref}`);
    const badges = await page.locator('.front-page .ai-badge').allTextContents();
    console.log(`[desktop:home] illustration labels=${badges.length} (${[...new Set(badges)].join(' / ')})`);
    if (badges.length < 6) problems.push(`home: expected at least 6 visible illustration labels, found ${badges.length}`);
    // Click through the lead story and back.
    await page.locator('.lead-headline a').click();
    await page.waitForURL('**/story/**');
    await page.waitForSelector('.story-headline');
    const storyH1 = (await page.locator('.story-headline').textContent())?.trim();
    console.log(`[desktop:home→story] navigated to ${page.url().replace(BASE, '')} | h1="${storyH1}"`);
    // Open rail link to another story.
    await page.locator('.rail-list a').first().click();
    await page.waitForSelector('.story-headline');
    await page.waitForTimeout(300);
    console.log(`[desktop:story→story] ${page.url().replace(BASE, '')}`);
    // Visit archive and open an archived edition.
    await page.goto(`${BASE}/archive`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.archive-card');
    const cards = await page.locator('.archive-card').count();
    await page.locator('.archive-search input').fill('Nvidia');
    await page.waitForTimeout(200);
    const filtered = await page.locator('.archive-card').count();
    await page.locator('.archive-search input').fill('');
    console.log(`[desktop:archive] cards=${cards} filteredByNvidia=${filtered}`);
    if (cards < 2) problems.push(`archive: expected at least two editions, found ${cards}`);
    if (filtered < 1) problems.push('archive: search for Nvidia returned no editions');
    // Newsroom check.
    await page.goto(`${BASE}/newsroom`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.stepper .step');
    const steps = await page.locator('.stepper .step').count();
    const runs = await page.locator('.run-card').count();
    const tableRows = await page.locator('.ledger-table tbody tr').count();
    console.log(`[desktop:newsroom] steps=${steps} runs=${runs} tableRows=${tableRows}`);
    if (steps !== 9) problems.push(`newsroom: expected 9 pipeline stages, found ${steps}`);
    if (runs < 9) problems.push(`newsroom: expected at least 9 agent runs, found ${runs}`);
  }

  if (consoleErrors.length) {
    problems.push(`${vp.name}: console errors: ${consoleErrors.slice(0, 4).join(' | ')}`);
  }
  await context.close();
}

function routeIsHome() {
  return false;
}

await browser.close();
console.log(`\nScreenshots in ${OUT}`);
if (problems.length) {
  console.error(`\nISSUES (${problems.length}):`);
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('Visual and interaction checks passed.');

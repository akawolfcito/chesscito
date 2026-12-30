import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PRODUCTION_ORIGIN, publicInputs } from './build-inputs.mjs';

const origin = process.argv[2];
const url = new URL(origin);
assert.equal(url.origin, origin, 'Supply an origin without path or credentials');
assert(!url.username && !url.password);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
assert(local || origin === PRODUCTION_ORIGIN || (process.argv.includes('--candidate') && url.protocol === 'https:'), 'Candidate HTTPS origins require --candidate');
const inputs = publicInputs();
const results = { httpChecks: 0, browser: [], supportContactPresent: false };
let staticAsset;
const headers = {'accept-language':'en', 'cookie':'NEXT_LOCALE=en'};
for (const pathname of ['/', '/es', '/classic', '/pricing', '/stats', '/links', '/es/links']) {
  const response = await fetch(origin + pathname, {redirect:'manual', headers});
  assert.equal(response.status, 200, pathname);
  const body = await response.text();
  if (pathname === '/') staticAsset = body.match(/src="(\/_next\/static\/[^"]+\.js)"/)?.[1];
  assert.match(body, new RegExp(`<html[^>]*lang="${pathname === '/es' || pathname === '/es/links' ? 'es' : 'en'}"`), pathname);
  const canonical = body.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  assert.equal(canonical, PRODUCTION_ORIGIN + (['/pricing','/stats','/links','/es/links'].includes(pathname) ? pathname : ''), 'Production canonical mismatch');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert(response.headers.get('strict-transport-security')?.includes('max-age=31536000'));
  assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  if (pathname === '/classic') {
    results.supportContactPresent = body.includes('mailto:');
    const expected = process.argv.find(arg => arg.startsWith('--expect-support='))?.split('=')[1];
    if (expected !== undefined) { assert(['true','false'].includes(expected)); assert.equal(results.supportContactPresent, expected === 'true'); }
  }
  if (pathname === '/stats') assert(body.includes('noindex'));
  results.httpChecks++;
}
assert(staticAsset, 'Missing hashed client asset');
const asset = await fetch(origin + staticAsset, {redirect:'manual'});
assert.equal(asset.status, 200);
assert.equal(asset.headers.get('x-content-type-options'), 'nosniff');
assert(asset.headers.get('cache-control')?.includes('immutable'));
results.httpChecks++;
const sitemap = await fetch(origin + '/sitemap.xml', {redirect:'manual'});
assert.equal(sitemap.status, 200);
const xml = await sitemap.text();
assert(xml.includes(`<loc>${PRODUCTION_ORIGIN}</loc>`));
assert(!/workers\.dev|vercel\.app|<loc>[^<]*\/stats/.test(xml));
results.httpChecks++;
for (const [mode, target] of [['learn',inputs.NEXT_PUBLIC_LEARN_URL],['play',inputs.NEXT_PUBLIC_PLAY_URL]]) {
  const response = await fetch(`${origin}/api/enter?mode=${mode}`, {redirect:'manual'});
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), target + '/');
  results.httpChecks++;
}
for (const pathname of ['/api/revalidate-stats','/api/internal/stats/refresh']) {
  const response = await fetch(origin + pathname, {method:'POST', redirect:'manual'});
  assert.equal(response.status, 401); results.httpChecks++;
}
for (const pathname of ['/_vinext/static-cache/index.json', '/missing-route']) {
  const response = await fetch(origin + pathname, {redirect:'manual'});
  assert.equal(response.status, 404); results.httpChecks++;
}
const browser=await chromium.launch({
  headless: true,
  channel: "chrome",
  ignoreDefaultArgs: ["--disable-back-forward-cache"],
});
try {
 for(const locale of ['en','es']) {
  const context=await browser.newContext({viewport:{width:390,height:844},locale});
  const page=await context.newPage(); const errors=[];const failed=[];
  page.on('pageerror',e=>errors.push(e.message)); page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)failed.push({path:new URL(r.url()).pathname,status:r.status()})});
  await page.goto(origin+(locale==='es'?'/es':'/'),{waitUntil:'networkidle'});
  await page.getByRole('heading', { name: 'Chesscito', level: 1 }).waitFor();
  assert.equal(await page.locator('[data-slide-step]').count(), 0);
  assert.equal(await page.locator('.onboarding-last-used').count(), 0);
  assert.equal(await page.locator('a[href="/api/enter?mode=learn"]').count(),1);
  assert.equal(await page.locator('a[href="/api/enter?mode=play"]').count(),1);
  await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0));
  const imageFailures=await page.locator('img').evaluateAll(images=>images.filter(i=>!i.complete||i.naturalWidth===0).map(i=>i.getAttribute('src')));
  assert.equal(await page.locator("html").getAttribute("lang"), locale);
  results.browser.push({locale, firstTimeAndNavigation:true, errorCount:errors.length, failedRequestCount:failed.length, imageFailureCount:imageFailures.length});
  const mode = locale === 'en' ? 'play' : 'learn';
  const entry = `/api/enter?mode=${mode}`;
  const returnFrom = origin + '/classic';
  // Preserve the real selection response while keeping the browser on the tested origin.
  await context.route(origin + entry, async route => {
    const response = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({ response, headers: { ...response.headers(), location: returnFrom } });
  });
  const choice = page.locator(`a[href="${entry}"]`);
  await choice.click();
  await page.waitForURL(returnFrom, { waitUntil: 'commit' });
  await page.goBack({ waitUntil: 'commit' });
  const badge = page.getByText(locale==='es'?'Última vez':'Last used',{exact:true});
  await badge.waitFor();
  assert.equal(await choice.getAttribute('aria-describedby'), await badge.getAttribute('id'));
  assert.equal(await choice.getAttribute('aria-disabled'), 'false');
  results.browser.at(-1).returningVisitor=true;
  const other = locale === "en" ? "es" : "en";
  await page.locator(".onboarding-locale-switch-option").filter({hasText: other.toUpperCase()}).click();
  await page.locator(`html[lang="${other}"]`).waitFor();
  await page.getByText(other === "es" ? "Última vez" : "Last used", {exact:true}).waitFor();
  results.browser.at(-1).localeSwitch=true;
  await page.goto(origin + (other === 'es' ? '/es/links' : '/links'), { waitUntil: 'networkidle' });
  await page.locator('[data-product="my-first-adventure"]').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), other);
  assert.equal(await page.locator('.product-cta').count(), 2);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Product page horizontal overflow');
  const bookTurn = page.locator('.book-turn');
  await bookTurn.focus();
  await bookTurn.press('Enter');
  await page.locator('.book[data-side="back"]').waitFor();
  await bookTurn.press('Enter');
  await page.locator('.book[data-side="front"]').waitFor();
  await page.locator('.onboarding-locale-switch-option').filter({hasText: locale.toUpperCase()}).click();
  await page.waitForURL(origin + (locale === 'es' ? '/es/links' : '/links'));
  await page.locator(`html[lang="${locale}"]`).waitFor();
  results.browser.at(-1).linksLocaleAndKeyboard=true;
  // The product page keeps exactly the same mobile-width composition on desktop.
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale });
  try {
    const desktopPage = await desktop.newPage();
    await desktopPage.goto(origin + (locale === 'es' ? '/es/links' : '/links'), { waitUntil: 'networkidle' });
    await desktopPage.locator('.links-screen').waitFor();
    const layout = await desktopPage.evaluate(() => {
      const screen = document.querySelector('.links-screen').getBoundingClientRect();
      const background = document.querySelector('.links-background').getBoundingClientRect();
      const products = [...document.querySelectorAll('.product-card')].map(card => card.getBoundingClientRect());
      return {
        width: screen.width,
        centered: Math.abs(screen.left - (innerWidth - screen.width) / 2) < 1,
        backgroundContained: Math.abs(background.left - screen.left) < 1 && Math.abs(background.width - screen.width) < 1,
        productsStacked: products.length === 2 && products[1].top >= products[0].bottom,
      };
    });
    assert.deepEqual(layout, { width: 390, centered: true, backgroundContained: true, productsStacked: true });
    results.browser.at(-1).desktopMobileFrame=true;
  } finally {
    await desktop.close();
  }
  results.browser.at(-1).errorCount=errors.length;
  results.browser.at(-1).failedRequestCount=failed.length;
  await context.close();
 }
} finally {await browser.close();}

assert(results.browser.every(r => !r.errorCount && !r.failedRequestCount && !r.imageFailureCount));
console.log(JSON.stringify({...results, canonicalVerified:true, productDestinationsVerified:true, rawDocumentLanguagesVerified:true, securityHeadersVerified:true}));

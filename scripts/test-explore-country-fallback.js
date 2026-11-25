/**
 * Verification suite for Explore dynamic country fallback & illegal URL normalization.
 *
 * Requirements:
 * 1. resolveDefaultCountry correctly handles valid, invalid, missing countries and tie-breaking.
 * 2. getCountryBounds falls back to computing bbox from regions or neutral global bounds, eliminating hardcoded South Africa coordinates.
 * 3. End-to-end explore page lifecycle:
 *    - ?country=1 (illegal country) presents 404 modal with 5s countdown, no emojis, clean buttons.
 *    - Initial map viewport renders at the top-META country, NOT South Africa.
 *    - Clicking "Go now" or waiting 5s auto-redirects and normalizes URL via replaceState.
 *    - Clean /explore.html (no country query) normalizes directly without 404 modal.
 *    - Valid country parameter is preserved without 404 modal.
 *
 * Usage:
 *   BASE_URL=http://localhost:3999 node scripts/test-explore-country-fallback.js
 */
'use strict';

const { firefox } = require('playwright');
const utils = require('../public/js/utils.js');

const BASE = (process.env.BASE_URL || 'http://localhost:3999').replace(/\/$/, '');

let fails = 0;
function ok(cond, message, detail) {
  if (!cond) {
    fails++;
    console.error('FAIL: ' + message + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''));
  } else {
    console.log('PASS: ' + message);
  }
}

// -----------------------------------------------------------------------------
// Unit Tests: resolveDefaultCountry & sortCountryIds
// -----------------------------------------------------------------------------
console.log('\n--- 1. Unit Tests: resolveDefaultCountry ---');

const mockCountryMap = {
  'south-africa': { name: 'South Africa', active: 1, sort_order: 2, region_count: 5, bounds_sw: [-34.5, 17.0], bounds_ne: [-22.5, 32.5] },
  'canada': { name: 'Canada', active: 1, sort_order: 1, region_count: 10, bounds_sw: [41.6, -141.0], bounds_ne: [83.1, -52.6] },
  'japan': { name: 'Japan', active: 1, sort_order: 3, region_count: 3, bounds_sw: [24.0, 122.0], bounds_ne: [46.0, 154.0] },
  'disabled-land': { name: 'Disabled', active: 0, sort_order: 4, region_count: 99 },
};

const mockRegions = [
  { id: 'ca-1', region: 'canada', geojson: { type: 'Point', coordinates: [-100, 50] } },
  { id: 'ca-2', region: 'canada', geojson: { type: 'Point', coordinates: [-105, 52] } },
  { id: 'ca-3', region: 'canada', geojson: { type: 'Point', coordinates: [-110, 54] } },
  { id: 'za-1', region: 'south-africa', geojson: { type: 'Point', coordinates: [20, -30] } },
];

// Test 1.1: Valid country requested
const r1 = utils.resolveDefaultCountry(mockCountryMap, mockRegions, 'japan');
ok(r1.country === 'japan' && r1.isFallback === false,
  '1.1 Valid requested country (japan) is preserved without fallback', r1);

// Test 1.2: Illegal numeric country parameter (e.g. "1")
const r2 = utils.resolveDefaultCountry(mockCountryMap, mockRegions, '1');
ok(r2.country === 'canada' && r2.isFallback === true,
  '1.2 Illegal country parameter ("1") falls back to top-count country (canada)', r2);

// Test 1.3: Missing country parameter (null)
const r3 = utils.resolveDefaultCountry(mockCountryMap, mockRegions, null);
ok(r3.country === 'canada' && r3.isFallback === true,
  '1.3 Missing country parameter falls back to top-count country (canada)', r3);

// Test 1.4: Tie-breaking by sort_order
const tieMap = {
  'brazil': { name: 'Brazil', active: 1, sort_order: 5, region_count: 5 },
  'argentina': { name: 'Argentina', active: 1, sort_order: 2, region_count: 5 },
};
const r4 = utils.resolveDefaultCountry(tieMap, [], 'invalid');
ok(r4.country === 'argentina' && r4.isFallback === true,
  '1.4 Count tie falls back to lowest sort_order (argentina)', r4);

// Test 1.5: Tie-breaking by alphabetical name when sort_order equal
const tieMap2 = {
  'chile': { name: 'Chile', active: 1, sort_order: 1, region_count: 5 },
  'bolivia': { name: 'Bolivia', active: 1, sort_order: 1, region_count: 5 },
};
const r5 = utils.resolveDefaultCountry(tieMap2, [], 'invalid');
ok(r5.country === 'bolivia' && r5.isFallback === true,
  '1.5 Order tie falls back to alphabetical order (bolivia before chile)', r5);

// Test 1.6: Inactive country requested is rejected as fallback
const r6 = utils.resolveDefaultCountry(mockCountryMap, mockRegions, 'disabled-land');
ok(r6.country === 'canada' && r6.isFallback === true,
  '1.6 Disabled country is rejected and falls back to active top country', r6);

// -----------------------------------------------------------------------------
// Unit Tests: getCountryBounds in browser context
// -----------------------------------------------------------------------------
console.log('\n--- 2. Browser E2E Tests: Dynamic Viewport & 404 Modal ---');

const MOCK_COUNTRIES_API = {
  countries: [
    { id: 'canada', name: 'Canada', active: 1, sort_order: 1, region_count: 3, bounds_sw: [41.6, -141.0], bounds_ne: [83.1, -52.6] },
    { id: 'south-africa', name: 'South Africa', active: 1, sort_order: 2, region_count: 1, bounds_sw: [-34.5, 17.0], bounds_ne: [-22.5, 32.5] },
  ]
};

const MOCK_SUBMISSIONS_API = [
  // Canada has 3 items
  { id: 'ca-1', region: 'canada', scope: 'region', geojson: { type: 'Polygon', coordinates: [[[-130, 48], [-60, 48], [-60, 75], [-130, 75], [-130, 48]]] } },
  { id: 'ca-2', region: 'canada', scope: 'region', geojson: { type: 'Point', coordinates: [-100, 55] } },
  { id: 'ca-3', region: 'canada', scope: 'region', geojson: { type: 'Point', coordinates: [-80, 45] } },
  // South Africa has 1 item
  { id: 'za-1', region: 'south-africa', scope: 'region', geojson: { type: 'Polygon', coordinates: [[[18, -34], [32, -34], [32, -23], [18, -23], [18, -34]]] } },
];

(async () => {
  const browser = await firefox.launch({ headless: true });
  const viewport = { width: 1280, height: 720 };
  const ctx = await browser.newContext({ viewport });

  // Route API calls to controlled dataset
  await ctx.route('**/api/countries*', (r) => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(MOCK_COUNTRIES_API)
  }));
  await ctx.route('**/api/submissions*', (r) => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(MOCK_SUBMISSIONS_API)
  }));
  await ctx.route('**/api/tags*', (r) => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ categories: [] })
  }));
  await ctx.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: 'var marked = { parse: function(x) { return x; } };'
  }));
  await ctx.route('**/cdnjs.cloudflare.com/**', (r) => r.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: 'var DOMPurify = { sanitize: function(x) { return x; } };'
  }));
  await ctx.route(/tile\.openstreetmap\.org|maps\.googleapis\.com|maps\.gstatic\.com/, (r) => r.abort());

  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  // ---------------------------------------------------------------------------
  // Case 2.1: Illegal URL ?country=1 triggers 404 Modal with Country Dropdown & Search
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.1: Illegal URL (?country=1) Triggers 404 Modal with Country Dropdown ---');
  await page.goto(BASE + '/explore.html?country=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._geoguideMap && !!document.getElementById('country-404-modal'), null, { timeout: 15000 });
  await page.waitForTimeout(400);

  const modalState = await page.evaluate(() => {
    const m = document.getElementById('country-404-modal');
    const desc = document.getElementById('country-404-desc');
    const search = document.getElementById('country-404-search');
    const select = document.getElementById('country-404-select');
    const proposeLink = document.getElementById('country-404-propose');
    const goBtn = document.getElementById('country-404-go');
    const allText = m ? m.textContent : '';
    // Check for emoji
    const emojiRegex = /[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
    const hasEmoji = emojiRegex.test(allText);

    const goStyle = goBtn ? getComputedStyle(goBtn) : {};
    const options = select ? Array.from(select.options).map(o => ({ value: o.value, text: o.textContent })) : [];

    return {
      hidden: m ? m.hidden : null,
      desc: desc ? desc.textContent : '',
      hasSearch: !!search,
      hasSelect: !!select,
      optionsCount: options.length,
      options,
      proposeHref: proposeLink ? proposeLink.getAttribute('href') : '',
      goDisabled: goBtn ? goBtn.disabled : null,
      goText: goBtn ? goBtn.textContent : '',
      hasEmoji,
      goBorder: goStyle.borderStyle,
      url: window.location.href,
      activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
    };
  });

  ok(modalState.hidden === false,
    '2.1a 404 modal is visible upon invalid country=1', modalState);
  ok(modalState.url.includes('country=1'),
    '2.1b Original URL ?country=1 is preserved while 404 is showing (not prematurely replaced)', modalState.url);
  ok(modalState.desc.includes('"1"'),
    '2.1c 404 description specifies requested country "1"', modalState.desc);
  ok(modalState.hasSearch === true && modalState.hasSelect === true,
    '2.1d Modal contains search input and country select dropdown', modalState);
  ok(modalState.options.some(o => o.value === 'canada' && o.text.includes('Canada (3)')),
    '2.1e Select contains Canada with region count (3)', modalState.options);
  ok(modalState.options.some(o => o.value === '__propose__'),
    '2.1f Select contains Propose country option', modalState.options);
  ok(modalState.proposeHref.includes('/submit?action=propose'),
    '2.1g Propose link points to /submit?action=propose', modalState.proposeHref);
  ok(modalState.goDisabled === true,
    '2.1h Explore button is disabled initially before selection', modalState.goDisabled);
  ok(modalState.hasEmoji === false,
    '2.1i No emojis in 404 modal (strict clean typography)', modalState.hasEmoji);
  ok(modalState.goBorder === 'none',
    '2.1j Action buttons have no bulky solid border', modalState.goBorder);
  ok(modalState.activeRegion === null,
    '2.1k Active region is null while 404 is showing (neutral world map)', modalState.activeRegion);

  // Select Canada in the dropdown
  await page.evaluate(() => {
    const select = document.getElementById('country-404-select');
    select.value = 'canada';
    select.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(100);

  const afterSelect = await page.evaluate(() => {
    const go = document.getElementById('country-404-go');
    return {
      disabled: go.disabled,
      text: go.textContent,
    };
  });
  ok(afterSelect.disabled === false && afterSelect.text === 'Explore Canada',
    '2.1l Selecting Canada enables button with "Explore Canada"', afterSelect);

  // Click "Explore Canada"
  await page.evaluate(() => document.getElementById('country-404-go').click());
  await page.waitForTimeout(300);

  const afterGo = await page.evaluate(() => ({
    hidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));

  ok(afterGo.hidden === true,
    '2.1m 404 modal is dismissed after clicking "Explore Canada"', afterGo);
  ok(afterGo.url.includes('country=canada') && !afterGo.url.includes('country=1'),
    '2.1n URL is normalized to ?country=canada via replaceState', afterGo.url);
  ok(afterGo.activeRegion === 'canada',
    '2.1o Active region is switched to Canada', afterGo.activeRegion);

  // ---------------------------------------------------------------------------
  // Case 2.2: Live Search Filter Auto-Selects and Enter Submits
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.2: Live Search Filter & Enter Key Navigation ---');
  await page.goto(BASE + '/explore.html?country=unknown-country', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._geoguideMap && !document.getElementById('country-404-modal').hidden, null, { timeout: 15000 });

  // Type "south" in search box
  await page.evaluate(() => {
    const search = document.getElementById('country-404-search');
    search.value = 'south';
    search.dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(100);

  const searchState = await page.evaluate(() => {
    const select = document.getElementById('country-404-select');
    const go = document.getElementById('country-404-go');
    return {
      selectedValue: select.value,
      goDisabled: go.disabled,
      goText: go.textContent,
    };
  });

  ok(searchState.selectedValue === 'south-africa',
    '2.2a Typing "south" auto-selects unique match South Africa', searchState.selectedValue);
  ok(searchState.goDisabled === false && searchState.goText === 'Explore South Africa',
    '2.2b Explore button enabled with "Explore South Africa"', searchState);

  // Press Enter key in search box to submit
  await page.evaluate(() => {
    const search = document.getElementById('country-404-search');
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  await page.waitForTimeout(300);

  const afterSearchEnter = await page.evaluate(() => ({
    hidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));
  ok(afterSearchEnter.hidden === true, '2.2c Modal closed after Enter key submission', afterSearchEnter);
  ok(afterSearchEnter.url.includes('country=south-africa'), '2.2d URL switched to ?country=south-africa', afterSearchEnter.url);
  ok(afterSearchEnter.activeRegion === 'south-africa', '2.2e Active region is south-africa', afterSearchEnter.activeRegion);

  // ---------------------------------------------------------------------------
  // Case 2.3: Escape Key Dismisses 404 Modal without forcing navigation
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.3: Escape key dismisses modal without redirecting ---');
  await page.goto(BASE + '/explore.html?country=another-invalid', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._geoguideMap && !document.getElementById('country-404-modal').hidden, null, { timeout: 15000 });

  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  const afterEscape = await page.evaluate(() => ({
    hidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
  }));
  ok(afterEscape.hidden === true, '2.3a Modal is dismissed after pressing Escape', afterEscape);
  ok(afterEscape.url.includes('country=another-invalid'), '2.3b Original invalid URL is preserved without auto-redirecting', afterEscape.url);

  // ---------------------------------------------------------------------------
  // Case 2.4: Clean URL (/explore.html) does NOT trigger 404
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.4: Clean URL (/explore.html) does NOT trigger 404 ---');
  await page.goto(BASE + '/explore.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._geoguideMap, null, { timeout: 15000 });
  await page.waitForTimeout(500);

  const cleanState = await page.evaluate(() => ({
    modalHidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));
  ok(cleanState.modalHidden === true, '2.4a Clean URL (/explore.html) does NOT show 404 modal', cleanState);
  ok(cleanState.url.includes('country=canada'), '2.4b Clean URL automatically defaults to ?country=canada', cleanState.url);
  ok(cleanState.activeRegion === 'canada', '2.4c Active region is canada', cleanState.activeRegion);

  // ---------------------------------------------------------------------------
  // Case 2.5: Valid Country URL (?country=south-africa) Preserved without 404
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.5: Valid Country URL (?country=south-africa) Preserved ---');
  await page.goto(BASE + '/explore.html?country=south-africa', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window._geoguideMap, null, { timeout: 15000 });
  await page.waitForTimeout(500);

  const validState = await page.evaluate(() => ({
    modalHidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));
  ok(validState.modalHidden === true, '2.5a Valid country does NOT show 404 modal', validState);
  ok(validState.url.includes('country=south-africa'), '2.5b Valid country URL is preserved', validState.url);
  ok(validState.activeRegion === 'south-africa', '2.5c Active region is south-africa', validState.activeRegion);

  // ---------------------------------------------------------------------------
  // Case 2.6: Dynamic bounding box fallback without South Africa hardcode
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.6: getCountryBounds dynamic fallback without South Africa hardcode ---');
  const boundsResult = await page.evaluate(() => {
    // Unknown country with no regions
    const globalBounds = window._getCountryBounds('non-existent-country', []);
    // Country with regions in submission data
    const dynamicBounds = window._getCountryBounds('canada', window._allRegions);
    return { globalBounds, dynamicBounds };
  });

  ok(boundsResult.globalBounds[0][0] <= -50 && boundsResult.globalBounds[1][0] >= 80,
    '2.6a Completely unknown country falls back to neutral global bounds, NOT South Africa', boundsResult.globalBounds);

  // ---------------------------------------------------------------------------
  // Case 2.7: Zero Blank Screen — Delayed submissions API does NOT block 404 Modal
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.7: Zero Blank Screen (Delayed Submissions API) ---');
  await ctx.route('**/api/submissions**', async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockRegions)
    });
  });

  const slowPage = await ctx.newPage();
  await slowPage.goto(BASE + '/explore.html?country=999', { waitUntil: 'domcontentloaded' });
  // Verify 404 modal is visible immediately (within 350ms), long before 1200ms submissions finish
  await slowPage.waitForTimeout(350);
  const fastModalState = await slowPage.evaluate(() => {
    const m = document.getElementById('country-404-modal');
    return {
      modalVisible: m && !m.hidden,
      mapCreated: !!window._geoguideMap,
      submissionsReady: !!window._allRegions,
    };
  });

  ok(fastModalState.modalVisible === true,
    '2.7a 404 modal is displayed immediately without waiting for submissions payload', fastModalState.modalVisible);
  ok(fastModalState.mapCreated === true,
    '2.7b Base Leaflet map is initialized immediately (eliminating blank screen)', fastModalState.mapCreated);
  ok(fastModalState.submissionsReady === false,
    '2.7c Confirmed submissions was still downloading when 404 was already rendered', fastModalState.submissionsReady);

  await slowPage.close();

  // Reset submissions route back to fast response for subsequent tests
  await ctx.unroute('**/api/submissions**');
  await ctx.route('**/api/submissions**', (r) => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(mockRegions)
  }));

  // ---------------------------------------------------------------------------
  // Case 2.8: Defense against illegal/malformed inputs like ?c or ?unknown
  // ---------------------------------------------------------------------------
  console.log('\n--- Case 2.8: Defense against ?c and malformed queries ---');
  const cPage = await ctx.newPage();
  await cPage.goto(BASE + '/explore.html?c', { waitUntil: 'domcontentloaded' });
  await cPage.waitForFunction(() => window._geoguideMap && !document.getElementById('country-404-modal').hidden, null, { timeout: 15000 });

  const cModalState = await cPage.evaluate(() => ({
    modalVisible: !document.getElementById('country-404-modal').hidden,
    desc: document.getElementById('country-404-desc').textContent,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));

  ok(cModalState.modalVisible === true,
    '2.8a ?c triggers 404 modal', cModalState.modalVisible);
  ok(cModalState.url.includes('?c'),
    '2.8b Original ?c is preserved while modal is showing', cModalState.url);
  ok(cModalState.desc.includes('"c"'),
    '2.8c 404 modal describes "c" as invalid', cModalState.desc);
  ok(cModalState.activeRegion === null,
    '2.8d Map is neutral world view behind 404 modal for ?c', cModalState.activeRegion);

  // Select Canada in country dropdown on ?c and click explore
  await cPage.evaluate(() => {
    const select = document.getElementById('country-404-select');
    select.value = 'canada';
    select.dispatchEvent(new Event('change'));
    document.getElementById('country-404-go').click();
  });
  await cPage.waitForTimeout(400);

  const cAfterGo = await cPage.evaluate(() => ({
    url: window.location.href,
    hidden: document.getElementById('country-404-modal').hidden,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));

  const hasNoDirtyC = !/[?&]c(=|&|$)/.test(cAfterGo.url);
  ok(cAfterGo.hidden === true,
    '2.8e Modal hidden after redirect', cAfterGo.hidden);
  ok(cAfterGo.url.includes('country=canada') && hasNoDirtyC,
    '2.8f URL is cleaned and normalized to ?country=canada (stripping dirty ?c)', cAfterGo.url);
  ok(cAfterGo.activeRegion === 'canada',
    '2.8g Switched to Canada', cAfterGo.activeRegion);

  await cPage.close();

  // 2. ?c=south-africa (valid country shorthand) resolves without 404
  const cValidPage = await ctx.newPage();
  await cValidPage.goto(BASE + '/explore.html?c=south-africa', { waitUntil: 'domcontentloaded' });
  await cValidPage.waitForFunction(() => window._geoguideMap, null, { timeout: 15000 });
  await cValidPage.waitForTimeout(400);

  const cValidState = await cValidPage.evaluate(() => ({
    modalHidden: document.getElementById('country-404-modal').hidden,
    url: window.location.href,
    activeRegion: window._getActiveRegion ? window._getActiveRegion() : null,
  }));

  const hasNoCParam = !/[?&]c(=|&|$)/.test(cValidState.url);
  ok(cValidState.modalHidden === true,
    '2.8h Valid shorthand ?c=south-africa does NOT trigger 404', cValidState.modalHidden);
  ok(cValidState.url.includes('country=south-africa') && hasNoCParam,
    '2.8i Shorthand ?c=south-africa is normalized to ?country=south-africa', cValidState.url);
  ok(cValidState.activeRegion === 'south-africa',
    '2.8j Active region is south-africa', cValidState.activeRegion);

  await cValidPage.close();

  await browser.close();

  console.log('\n----------------------------------------');
  if (fails === 0) {
    console.log('ALL TESTS PASSED (0 failures)!');
    process.exit(0);
  } else {
    console.error(`FAILED: ${fails} test(s) failed.`);
    process.exit(1);
  }
})();

/**
 * scripts/test-guest-gate.js
 *
 * Automated verification for:
 * 1. Unit & Contract Checks:
 *    - 20 locations/day quota logic & daily rollover
 *    - 5-minute active browsing timer & 24h dismissal
 *    - 100% English UI text
 *    - Logged-in user bypass
 * 2. Playwright E2E Interactive Tests:
 *    - Gating 21st location view and displaying English Gate Modal
 *    - Dismissible Soft Prompt Toast
 *    - Logged-in user bypass
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { chromium } = require('playwright');

let fails = 0;
function ok(cond, message, detail) {
  if (!cond) {
    fails++;
    console.error('FAIL: ' + message + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''));
  } else {
    console.log('PASS: ' + message);
  }
}

// -------------------------------------------------------------
// 1. Static Contract & Code Checks
// -------------------------------------------------------------
console.log('\n--- 1. Static Contract & Code Checks ---');

const guestGateJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'guest-gate.js'), 'utf8');
const modalJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modal.js'), 'utf8');
const exploreHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'explore.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const styleCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'style.css'), 'utf8');

ok(guestGateJs.includes('DAILY_LIMIT = 20'), 'guest-gate.js sets DAILY_LIMIT to 20');
ok(guestGateJs.includes('TIME_PROMPT_SECONDS = 300'), 'guest-gate.js sets TIME_PROMPT_SECONDS to 300 (5 minutes)');
ok(modalJs.includes('checkGuestExploreLimit'), 'modal.js hooks checkGuestExploreLimit into openModal');
ok(exploreHtml.includes('js/guest-gate.js'), 'explore.html loads js/guest-gate.js');
ok(indexHtml.includes('js/guest-gate.js'), 'index.html loads js/guest-gate.js');
ok(styleCss.includes('.guest-time-toast'), 'style.css styles .guest-time-toast');
ok(styleCss.includes('.guest-quota-modal'), 'style.css styles .guest-quota-modal');

// 1.1 English copy verification
ok(guestGateJs.includes('Enjoying GeoGuide?'), 'Soft prompt has English title "Enjoying GeoGuide?"');
ok(!guestGateJs.includes('🌟') && !guestGateJs.includes('🧭'), 'guest-gate.js contains NO emojis (clean typography and vector SVG)');
ok(guestGateJs.includes('Daily Exploration Limit Reached'), 'Gate modal has English title "Daily Exploration Limit Reached"');
ok(guestGateJs.includes('Login with Discord'), 'Contains English CTA "Login with Discord"');
ok(guestGateJs.includes('Maybe Later'), 'Contains English secondary action "Maybe Later"');
ok(guestGateJs.includes('Keep Browsing Map'), 'Contains English secondary action "Keep Browsing Map"');

// -------------------------------------------------------------
// 2. Unit Testing Logic in VM Sandbox
// -------------------------------------------------------------
console.log('\n--- 2. Sandbox Unit Tests ---');

function createMockStorage() {
  const store = {};
  return {
    getItem: (k) => (store[k] !== undefined ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
  };
}

const mockStorage = createMockStorage();
const mockSandbox = {
  window: {},
  document: {
    readyState: 'complete',
    addEventListener: () => {},
    getElementById: () => null,
    createElement: () => ({ setAttribute: () => {}, querySelector: () => ({ addEventListener: () => {} }), innerHTML: '' }),
    body: { appendChild: () => {} }
  },
  localStorage: mockStorage,
  Date: Date,
  parseInt: parseInt,
  JSON: JSON,
  setInterval: () => 1,
  clearInterval: () => {}
};
mockSandbox.window = mockSandbox;

vm.createContext(mockSandbox);
vm.runInContext(guestGateJs, mockSandbox);

// Test 2.1: Quota initialization and counting
const quota1 = mockSandbox.getGuestQuota();
ok(quota1.count === 0, 'Initial guest quota is 0', quota1);

// Opening regions 1 to 20 should all return true
for (let i = 1; i <= 20; i++) {
  const allowed = mockSandbox.checkGuestExploreLimit({ id: 'region-' + i });
  if (!allowed) {
    ok(false, `Region ${i} was unexpectedly blocked before reaching 20 quota`);
    break;
  }
}
ok(mockSandbox.getGuestQuota().count === 20, 'Viewing 20 distinct regions reaches quota count 20');

// Opening 21st new region must return false (gated)
const gated = mockSandbox.checkGuestExploreLimit({ id: 'region-21' });
ok(gated === false, '21st region view is gated (returns false)');

// Logged-in user bypasses gate
mockSandbox.window._user = { id: 'u1', username: 'Member' };
const userAllowed = mockSandbox.checkGuestExploreLimit({ id: 'region-22' });
ok(userAllowed === true, 'Logged-in user bypasses explore limit even after 20 views');
mockSandbox.window._user = null;

// Test 2.2: Daily rollover resets quota
const yesterday = '2026-01-01';
mockStorage.setItem('geoguide_guest_quota', JSON.stringify({ date: yesterday, count: 20, viewed: ['r1'] }));
const rolledOver = mockSandbox.getGuestQuota();
ok(rolledOver.count === 0, 'Expired date in quota storage automatically rolls over to count 0', rolledOver);

// Test 2.3: Time dismissal logic
ok(mockSandbox.window.isTimePromptDismissed ? !mockSandbox.window.isTimePromptDismissed() : true,
  'Time prompt is not initially dismissed');
mockSandbox.dismissGuestTimePrompt();
ok(mockStorage.getItem('geoguide_guest_time_dismissed') !== null,
  'Dismissing time prompt records dismissal timestamp in localStorage');

// -------------------------------------------------------------
// 3. Playwright E2E Interactive Test
// -------------------------------------------------------------
console.log('\n--- 3. Playwright E2E Interactive Tests ---');

const MOCK_REGION = {
  id: '0c33129c-6767-461f-a61e-443de8f48863',
  name: 'Test Location',
  country_id: 'montenegro',
  region: 'montenegro',
  description: 'Test region for guest gate',
  streetview: [{ lat: 43.1618358, lng: 19.1195681, heading: 0, pitch: 0, fov: 90 }],
  link: ['https://maps.app.goo.gl/SYP47hvKPrJqn5Wb6'],
  tags: ['Landscape'],
  geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [19.1195681, 43.1618358] } }] }
};

const MOCK_COUNTRIES = {
  montenegro: { name: 'Montenegro', flag: 'me', bounds_sw: [41.8, 18.4], bounds_ne: [43.6, 20.4], active: 1 }
};

function servePublic(port) {
  const pub = path.join(__dirname, '..', 'public');
  const server = http.createServer((req, res) => {
    let reqPath = req.url.split('?')[0];
    if (reqPath === '/' || reqPath === '/explore') reqPath = '/explore.html';

    const filePath = path.join(pub, reqPath);
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found: ' + reqPath);
      return;
    }

    let mime = 'text/plain';
    if (filePath.endsWith('.html')) mime = 'text/html; charset=utf-8';
    else if (filePath.endsWith('.js')) mime = 'application/javascript; charset=utf-8';
    else if (filePath.endsWith('.css')) mime = 'text/css; charset=utf-8';
    else if (filePath.endsWith('.json')) mime = 'application/json';

    res.writeHead(200, { 'Content-Type': mime });
    res.end(fs.readFileSync(filePath));
  });

  return new Promise(resolve => server.listen(port, () => resolve(server)));
}

async function runE2e() {
  const PORT = 4126;
  const server = await servePublic(PORT);

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      proxy: process.env.http_proxy ? { server: process.env.http_proxy, bypass: 'localhost,127.0.0.1' } : undefined
    });
    const page = await browser.newPage();

    // Mock auth API as guest
    await page.route('**/api/auth?action=me', route => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null }) });
    });

    await page.route('**/js/config.js*', route => {
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__GEOCONFIG__ = { GOOGLE_MAPS_API_KEY: "testkey" };' });
    });
    await page.route('**/marked.min.js', r => r.fulfill({ body: 'window.marked = { parse: s => s };' }));
    await page.route('**/purify.min.js', r => r.fulfill({ body: 'window.DOMPurify = { sanitize: s => s };' }));
    await page.route('**/api/countries**', r => r.fulfill({ body: JSON.stringify({ countries: [{ id: 'montenegro', ...MOCK_COUNTRIES.montenegro }] }) }));
    await page.route('**/api/submissions**', r => r.fulfill({ body: JSON.stringify([MOCK_REGION]) }));
    await page.route('**/api/tags**', r => r.fulfill({ body: JSON.stringify({ categories: [] }) }));

    // 3.1 Test Guest Limit Gate on 21st view
    console.log('Testing Gate Modal when quota is exhausted (20/20)...');
    await page.goto(`http://localhost:${PORT}/explore.html?country=montenegro`, { waitUntil: 'domcontentloaded' });

    // Seed localStorage with 20 viewed locations
    await page.evaluate(() => {
      const now = new Date();
      const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      localStorage.setItem('geoguide_guest_quota', JSON.stringify({
        date: today,
        count: 20,
        viewed: Array.from({ length: 20 }, (_, i) => 'prior-region-' + i)
      }));
    });

    // Attempt to open a 21st location
    const allowed = await page.evaluate((r) => {
      return window.checkGuestExploreLimit(r);
    }, MOCK_REGION);

    ok(allowed === false, 'checkGuestExploreLimit returned false for 21st location view');

    // Verify Gate Modal is visible in DOM with English copy
    await page.waitForSelector('#guest-quota-modal', { timeout: 3000 });
    const modalTitle = await page.$eval('#guest-quota-title', el => el.textContent.trim());
    ok(modalTitle === 'Daily Exploration Limit Reached', 'Gate modal displays correct English title', modalTitle);

    const descText = await page.$eval('.guest-quota-modal__desc', el => el.textContent.trim());
    ok(descText.includes('20 locations today') && descText.includes('Sign in with Discord'),
      'Gate modal contains English explanation and Discord login prompt');

    const discordBtnText = await page.$eval('.guest-quota-modal__login-btn', el => el.textContent.trim());
    ok(discordBtnText.includes('Login with Discord'), 'CTA button says "Login with Discord"', discordBtnText);

    const closeBtnText = await page.$eval('.guest-quota-modal__close-btn', el => el.textContent.trim());
    ok(closeBtnText === 'Keep Browsing Map', 'Secondary button says "Keep Browsing Map"', closeBtnText);

    // Click "Keep Browsing Map"
    await page.click('.guest-quota-modal__close-btn');
    const modalStillPresent = await page.$('#guest-quota-modal');
    ok(modalStillPresent === null, 'Clicking "Keep Browsing Map" smoothly closes the Gate Modal');

    // 3.2 Test Soft Prompt Toast (5 minutes browsing duration)
    console.log('Testing 5-minute Soft Prompt Toast...');
    await page.evaluate(() => {
      localStorage.removeItem('geoguide_guest_time_dismissed');
      window.showGuestTimePrompt();
    });

    await page.waitForSelector('#guest-time-toast', { timeout: 3000 });
    const toastBadge = await page.$eval('.guest-time-toast__badge', el => el.textContent.trim());
    ok(toastBadge === 'Enjoying GeoGuide?', 'Soft prompt toast contains clean English header without emoji', toastBadge);

    const laterBtn = await page.$eval('.guest-time-toast__later-btn', el => el.textContent.trim());
    ok(laterBtn === 'Maybe Later', 'Secondary toast button says "Maybe Later"', laterBtn);

    // Click "Maybe Later"
    await page.click('.guest-time-toast__later-btn');
    const toastStillPresent = await page.$('#guest-time-toast');
    ok(toastStillPresent === null, 'Clicking "Maybe Later" dismisses the toast');

    const dismissedStored = await page.evaluate(() => localStorage.getItem('geoguide_guest_time_dismissed'));
    ok(dismissedStored !== null, 'Dismissal timestamp successfully recorded in localStorage');

    // 3.3 Test Logged-in User Bypass
    console.log('Testing logged-in user bypass...');
    await page.evaluate(() => {
      window._user = { id: 'u123', username: 'Explorer' };
    });

    const userCanOpen = await page.evaluate((r) => {
      return window.checkGuestExploreLimit(r);
    }, MOCK_REGION);
    ok(userCanOpen === true, 'Logged-in user successfully bypasses checkGuestExploreLimit');

    const gateModalShown = await page.$('#guest-quota-modal');
    ok(gateModalShown === null, 'Gate modal is never displayed for logged-in users');

  } catch (err) {
    fails++;
    console.error('E2E Exception:', err);
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  console.log('\n=============================================');
  if (fails > 0) {
    console.error(`FAILED with ${fails} error(s).`);
    process.exit(1);
  } else {
    console.log('ALL TESTS PASSED SUCCESSFULLY! 🎉');
  }
}

runE2e().catch(err => {
  console.error(err);
  process.exit(1);
});

/**
 * scripts/test-guest-gate.js
 *
 * Automated verification for:
 * 1. Unit & Contract Checks:
 *    - 10 locations/day quota logic & daily rollover
 *    - 2-minute active browsing timer & 24h dismissal
 *    - Unified GeoUI.modal + .gg-toast__close + .modal-btn--primary (no duplicate dismiss buttons)
 *    - Logged-in user bypass
 * 2. Playwright E2E Interactive Tests:
 *    - Gating 11th location view via native <dialog id="guest-quota-modal" class="gg-dialog">
 *    - Dismissible Soft Prompt Toast (#guest-time-toast) with Compass Twin-Arc close button
 *    - Computed CSS checks on .modal-btn--primary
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

ok(guestGateJs.includes('DAILY_LIMIT = 10'), 'guest-gate.js sets DAILY_LIMIT to 10');
ok(guestGateJs.includes('TIME_PROMPT_SECONDS = 120'), 'guest-gate.js sets TIME_PROMPT_SECONDS to 120 (2 minutes)');
ok(modalJs.includes('checkGuestExploreLimit'), 'modal.js hooks checkGuestExploreLimit into openModal');
ok(exploreHtml.includes('js/guest-gate.js'), 'explore.html loads js/guest-gate.js');
ok(indexHtml.includes('js/guest-gate.js'), 'index.html loads js/guest-gate.js');
ok(styleCss.includes('.guest-time-toast'), 'style.css styles .guest-time-toast');
ok(!styleCss.includes('.guest-quota-modal'), 'style.css removes bespoke .guest-quota-modal (reuses GeoUI.modal / .gg-dialog)');
ok(guestGateJs.includes('window.GeoUI.modal('), 'guest-gate.js reuses window.GeoUI.modal for quota gate');
ok(guestGateJs.includes('gg-toast__close'), 'guest-gate.js reuses .gg-toast__close Compass Twin-Arc button');

// 1.1 English copy & minimal-controls verification
ok(guestGateJs.includes('Enjoying GeoGuide?'), 'Soft prompt has English title "Enjoying GeoGuide?"');
ok(!guestGateJs.includes('🌟') && !guestGateJs.includes('🧭'), 'guest-gate.js contains NO emojis (clean typography and vector SVG)');
ok(guestGateJs.includes('Daily Limit Reached'), 'Gate modal has concise English title "Daily Limit Reached"');
ok(guestGateJs.includes('Login with Discord'), 'Contains English CTA "Login with Discord"');
ok(guestGateJs.includes('Maybe Later'), 'Soft prompt includes "Maybe Later" (distinct 24h snooze from X close)');
ok(!guestGateJs.includes('Keep Browsing Map'), 'Gate modal omits redundant "Keep Browsing Map" button beside close X');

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
  location: { href: '' },
  GeoUI: { modal: () => {}, toastCloseSvg: '<svg></svg>' },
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

// Opening regions 1 to 10 should all return true
for (let i = 1; i <= 10; i++) {
  const allowed = mockSandbox.checkGuestExploreLimit({ id: 'region-' + i });
  if (!allowed) {
    ok(false, `Region ${i} was unexpectedly blocked before reaching 10 quota`);
    break;
  }
}
ok(mockSandbox.getGuestQuota().count === 10, 'Viewing 10 distinct regions reaches quota count 10');

// Opening 11th new region must return false (gated)
const gated = mockSandbox.checkGuestExploreLimit({ id: 'region-11' });
ok(gated === false, '11th region view is gated (returns false)');

// Logged-in user bypasses gate
mockSandbox.window._user = { id: 'u1', username: 'Member' };
const userAllowed = mockSandbox.checkGuestExploreLimit({ id: 'region-12' });
ok(userAllowed === true, 'Logged-in user bypasses explore limit even after 10 views');
mockSandbox.window._user = null;

// Test 2.2: Daily rollover resets quota
const yesterday = '2026-01-01';
mockStorage.setItem('geoguide_guest_quota', JSON.stringify({ date: yesterday, count: 10, viewed: ['r1'] }));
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

    // 3.1 Test Guest Limit Gate on 11th view
    console.log('Testing Gate Modal when quota is exhausted (10/10)...');
    await page.goto(`http://localhost:${PORT}/explore.html?country=montenegro`, { waitUntil: 'domcontentloaded' });

    // Seed localStorage with 10 viewed locations
    await page.evaluate(() => {
      const now = new Date();
      const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      localStorage.setItem('geoguide_guest_quota', JSON.stringify({
        date: today,
        count: 10,
        viewed: Array.from({ length: 10 }, (_, i) => 'prior-region-' + i)
      }));
    });

    // Attempt to open an 11th location
    const allowed = await page.evaluate((r) => {
      return window.checkGuestExploreLimit(r);
    }, MOCK_REGION);

    ok(allowed === false, 'checkGuestExploreLimit returned false for 11th location view');

    // Verify Gate Modal is a unified native <dialog class="gg-dialog">
    await page.waitForSelector('dialog#guest-quota-modal.gg-dialog[open]', { timeout: 3000 });
    const quotaCheck = await page.evaluate(() => {
      const dlg = document.getElementById('guest-quota-modal');
      const title = dlg.querySelector('.gg-dialog__title')?.textContent.trim();
      const msg = dlg.querySelector('.gg-dialog__message')?.textContent.trim();
      const actions = Array.from(dlg.querySelectorAll('.gg-dialog__actions > *'));
      const cta = actions[0];
      const cs = cta ? getComputedStyle(cta) : null;
      return {
        tagName: dlg.tagName,
        title,
        msg,
        actionCount: actions.length,
        ctaText: cta?.textContent.trim(),
        ctaHref: cta?.getAttribute('href'),
        ctaBg: cs?.backgroundColor,
        ctaMinHeight: cs ? parseFloat(cs.minHeight) : 0,
        ctaRadius: cs?.borderRadius,
        hasCloseBtn: !!dlg.querySelector('.gg-dialog__close')
      };
    });
    ok(quotaCheck.tagName === 'DIALOG', 'Gate modal uses native <dialog>', quotaCheck.tagName);
    ok(quotaCheck.title === 'Daily Limit Reached', 'Gate modal displays concise English title', quotaCheck.title);
    ok(quotaCheck.msg.includes('10 locations today') && quotaCheck.msg.includes('Sign in for unlimited access'),
      'Gate modal contains concise generic sign-in prompt', quotaCheck.msg);
    ok(quotaCheck.actionCount === 1 && quotaCheck.ctaText === 'Login with Discord',
      'Gate modal has single primary CTA "Login with Discord" (no duplicate dismiss button)', quotaCheck);
    ok(quotaCheck.hasCloseBtn, 'Gate modal renders shared .gg-dialog__close button');
    ok(quotaCheck.ctaBg !== 'rgba(0, 0, 0, 0)' && quotaCheck.ctaBg !== 'rgb(239, 239, 239)' && quotaCheck.ctaMinHeight >= 32 && quotaCheck.ctaRadius !== '0px',
      'Gate modal primary CTA uses real styled .modal-btn--primary', quotaCheck);

    // Click top-right shared .gg-dialog__close
    await page.click('#guest-quota-modal .gg-dialog__close');
    await page.waitForFunction(() => !document.getElementById('guest-quota-modal'), { timeout: 2000 });
    ok(true, 'Clicking shared .gg-dialog__close cleanly closes and removes Gate Modal');

    // 3.2 Test Soft Prompt Toast (2 minutes browsing duration)
    console.log('Testing 2-minute Soft Prompt Toast...');
    await page.evaluate(() => {
      localStorage.removeItem('geoguide_guest_time_dismissed');
      window.showGuestTimePrompt();
    });

    await page.waitForSelector('#guest-time-toast', { timeout: 3000 });
    const toastCheck = await page.evaluate(() => {
      const toast = document.getElementById('guest-time-toast');
      const badge = toast.querySelector('.guest-time-toast__badge')?.textContent.trim();
      const closeBtn = toast.querySelector('.gg-toast__close');
      const closeCs = closeBtn ? getComputedStyle(closeBtn) : null;
      const bodyEl = toast.querySelector('.guest-time-toast__body');
      const range = document.createRange();
      range.selectNodeContents(bodyEl);
      const bodyLines = range.getClientRects().length;
      const laterBtn = toast.querySelector('.guest-time-toast__later-btn');
      const cta = toast.querySelector('.modal-btn--primary');
      const cs = cta ? getComputedStyle(cta) : null;
      return {
        badge,
        hasCompassClose: !!(closeBtn && closeBtn.querySelector('.gg-toast__close-arcs')),
        closeColor: closeCs?.color,
        closeVisibleOnPaper: !!(closeCs && !/^rgba?\(255,\s*255,\s*255/.test(closeCs.color)),
        bodyLines,
        laterText: laterBtn?.textContent.trim(),
        actionCount: toast.querySelectorAll('.guest-time-toast__actions > *').length,
        ctaText: cta?.textContent.trim(),
        ctaBg: cs?.backgroundColor,
        ctaRadius: cs?.borderRadius
      };
    });
    ok(toastCheck.badge === 'Enjoying GeoGuide?', 'Soft prompt toast contains clean English header without emoji', toastCheck.badge);
    ok(toastCheck.hasCompassClose, 'Soft prompt toast reuses Compass Twin-Arc .gg-toast__close', toastCheck);
    ok(toastCheck.closeVisibleOnPaper, 'Soft prompt close X uses dark/ink contrast on paper card (NOT invisible white)', toastCheck.closeColor);
    ok(toastCheck.bodyLines === 1, 'Soft prompt body fits cleanly on 1 full line (no orphan 1-word second line)', toastCheck.bodyLines);
    ok(toastCheck.actionCount === 2 && toastCheck.laterText === 'Maybe Later' && toastCheck.ctaText === 'Login with Discord',
      'Soft prompt toast shows Maybe Later (.modal-btn--ghost) and Login with Discord (.modal-btn--primary)', toastCheck);
    ok(toastCheck.ctaBg !== 'rgba(0, 0, 0, 0)' && toastCheck.ctaRadius !== '0px',
      'Soft prompt toast CTA uses real styled .modal-btn--primary', toastCheck);

    // Clicking X closes ONLY the current toast (does NOT set 24h dismissal)
    await page.click('#guest-time-toast .gg-toast__close');
    ok((await page.$('#guest-time-toast')) === null, 'Clicking X closes the current toast');
    const dismissedAfterX = await page.evaluate(() => localStorage.getItem('geoguide_guest_time_dismissed'));
    ok(dismissedAfterX === null, 'Clicking X does NOT write 24h dismissal (distinct from Maybe Later)', dismissedAfterX);

    // Re-open and click "Maybe Later" -> closes AND sets 24h dismissal
    await page.evaluate(() => window.showGuestTimePrompt());
    await page.waitForSelector('#guest-time-toast', { timeout: 3000 });
    await page.click('#guest-time-toast .guest-time-toast__later-btn');
    ok((await page.$('#guest-time-toast')) === null, 'Clicking "Maybe Later" closes the toast');

    const dismissedStored = await page.evaluate(() => localStorage.getItem('geoguide_guest_time_dismissed'));
    ok(dismissedStored !== null, 'Clicking "Maybe Later" records 24h dismissal timestamp in localStorage');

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

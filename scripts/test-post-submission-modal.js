/**
 * Contract & Playwright E2E tests for GeoUI native <dialog> system and Post-Submission Modal.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function runStaticChecks() {
  console.log('\n--- 1. Static Contract Checks ---');

  const utilsJs = read('public/js/utils.js');
  assert(utilsJs.includes('var GeoUI = (function()'), 'utils.js must define GeoUI');
  assert(utilsJs.includes("document.createElement('dialog')"), 'GeoUI must create native <dialog>');
  assert(utilsJs.includes('dialog.showModal()'), 'GeoUI must use showModal()');
  assert(utilsJs.includes("dialog.returnValue = ''"), 'GeoUI must reset dialog.returnValue on close');
  assert(utilsJs.includes("'closedBy' in HTMLDialogElement.prototype"), 'GeoUI must include closedBy fallback');
  assert(!/[\u{1F300}-\u{1FAFF}]/u.test(utilsJs.slice(utilsJs.indexOf('var GeoUI'))), 'GeoUI must contain zero decorative emojis');
  console.log('PASS: utils.js GeoUI native <dialog> contract verified');

  const styleCss = read('public/css/style.css');
  assert(styleCss.includes('dialog.gg-dialog:modal'), 'style.css must style dialog.gg-dialog:modal');
  assert(styleCss.includes('overscroll-behavior: contain'), 'style.css must prevent scroll chaining');
  assert(styleCss.includes('dialog.gg-dialog::backdrop'), 'style.css must style ::backdrop');
  console.log('PASS: style.css .gg-dialog & scroll-containment rules verified');

  const submitHtml = read('public/submit.html');
  assert(!/(?<!GeoUI\.)\bconfirm\s*\(/.test(submitHtml), 'submit.html must have zero native confirm() calls');
  assert(submitHtml.includes('window.GeoUI.modal('), 'submit.html must open GeoUI.modal on submit success');
  assert(submitHtml.includes('View My Submissions'), 'submit.html post-submission modal must have View My Submissions CTA');
  assert(submitHtml.includes('Submit Another'), 'submit.html post-submission modal must have Submit Another CTA');
  console.log('PASS: submit.html post-submission modal & zero native confirm() verified');

  const mySubHtml = read('public/my-submissions.html');
  assert(!mySubHtml.includes('id="confirm-overlay"'), 'my-submissions.html must remove legacy #confirm-overlay');
  assert(mySubHtml.includes('window.GeoUI.confirm(msg)'), 'my-submissions.html customConfirm must delegate to GeoUI.confirm');
  console.log('PASS: my-submissions.html confirm unification verified');

  const reviewHtml = read('public/review.html');
  assert(!/(?<!GeoUI\.)\b(alert|confirm|prompt)\s*\(/.test(reviewHtml), 'review.html must have zero native alert/confirm/prompt calls');
  assert(reviewHtml.includes('id="sv-modal" role="dialog" aria-modal="true"'), 'review.html #sv-modal must have dialog ARIA attributes');
  console.log('PASS: review.html zero native alert/confirm/prompt & #sv-modal accessibility verified');

  const htmlPages = ['index.html', 'explore.html', 'submit.html', 'review.html', 'my-submissions.html', 'profile.html'];
  for (const page of htmlPages) {
    const content = read('public/' + page);
    assert(content.includes('css/style.css?v=195'), `${page} must reference css/style.css?v=195`);
    assert(content.includes('js/utils.js?v=31'), `${page} must reference js/utils.js?v=31`);
  }
  console.log('PASS: All 6 HTML pages reference style.css?v=195 and utils.js?v=31');
}

function startStaticServer() {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json'
  };

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
    if (!fs.existsSync(filePath) && !path.extname(filePath)) {
      filePath += '.html';
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function runPlaywrightTests() {
  console.log('\n--- 2. Playwright E2E Tests ---');
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror', (err) => console.error('PAGEERROR:', err.message));

    let submitPostCount = 0;
    let resolveShouldFail = false;

    const LEAFLET_STUB = `
      window.L = {
        Polyline: function() {},
        Polygon: function() {},
        PM: { Draw: { Line: { prototype: { _finishShape: function() {} } } } },
        DomUtil: { create: function(tag, cls) { var el = document.createElement(tag); if (cls) el.className = cls; return el; } },
        DomEvent: { stopPropagation: function() {}, preventDefault: function() {}, stop: function() {}, disableClickPropagation: function() {}, disableScrollPropagation: function() {} },
        Control: { extend: function() { return function() { return { addTo: function() {} }; }; } },
        control: { layers: function() { return { addTo: function() {} }; } },
        tileLayer: function() { return { addTo: function() { return this; }, on: function() { return this; } }; },
        polyline: function() { return { addTo: function() { return this; }, remove: function() {}, setLatLngs: function() {} }; },
        featureGroup: function() { return { addTo: function() { return this; }, clearLayers: function() {}, getBounds: function() { return { isValid: function() { return false; } }; } }; },
        map: function(id) {
          var noop = function() { return api; };
          var api = {
            setView: noop, on: noop, off: noop, addLayer: noop, removeLayer: noop,
            addControl: noop, removeControl: noop,
            fitBounds: noop, invalidateSize: noop, hasLayer: function() { return false; },
            getZoom: function() { return 4; },
            getContainer: function() { return document.getElementById(id); },
            pm: {
              addControls: noop, setGlobalOptions: noop, disableDraw: noop,
              disableGlobalEditMode: noop, disableGlobalDragMode: noop,
              disableGlobalRemovalMode: noop, enableDraw: noop,
              Draw: { Line: { setOptions: noop, _markers: [] }, Polygon: { setOptions: noop } }
            }
          };
          return api;
        }
      };
    `;

    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (!url.startsWith(baseUrl)) {
        if (url.includes('leaflet.js')) {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: LEAFLET_STUB });
        }
        // Stub external CDN requests (tiles/flags/plugins) to keep test fast & offline-safe
        if (url.endsWith('.css')) {
          return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
        }
        if (url.endsWith('.js')) {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        }
        return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
      }
      if (url.includes('/api/auth')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            user: { id: 'u-1', username: 'tester', display_name: 'Tester', role: 'user' },
            csrfToken: 'test-csrf'
          })
        });
      }
      if (url.includes('/api/countries')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            countries: [
              { id: 'south-africa', name: 'South Africa', flag: 'za', active: 1, sort_order: 1 },
              { id: 'japan', name: 'Japan', flag: 'jp', active: 1, sort_order: 2 }
            ]
          })
        });
      }
      if (url.includes('/api/tags')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ categories: [] })
        });
      }
      if (url.includes('/api/user-submissions')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ unread_count: 0, notifications: [] })
        });
      }
      if (url.includes('/api/submit?action=resolve-link')) {
        if (resolveShouldFail) {
          return route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Cannot resolve link' })
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ lat: -26.2041, lng: 28.0473 })
        });
      }
      if (url.includes('/api/submit') && route.request().method() === 'POST') {
        submitPostCount += 1;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, id: 'sub-test-1' })
        });
      }
      return route.continue();
    });

    await page.goto(`${baseUrl}/submit.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.GeoUI && document.querySelector('#region-country option[value="south-africa"]')), null, { timeout: 8000 });

    // Test A: GeoUI.confirm initial focus on Cancel + Escape dismissal
    const escResultPromise = page.evaluate(() => window.GeoUI.confirm('Delete test item?'));
    await page.waitForSelector('dialog.gg-dialog[open]');
    const focusedAction = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-dialog-action'));
    assert.strictEqual(focusedAction, 'cancel', 'Cancel button should receive initial autofocus');
    await page.keyboard.press('Escape');
    const escResult = await escResultPromise;
    assert.strictEqual(escResult, false, 'Escape should dismiss confirm and resolve false');
    assert.strictEqual(await page.locator('dialog.gg-dialog').count(), 0, 'Dialog should be removed from DOM on close');
    console.log('PASS: GeoUI.confirm autofocuses Cancel, closes on Escape, cleans up DOM');

    // Test B: GeoUI.confirm backdrop click dismissal
    const backdropPromise = page.evaluate(() => window.GeoUI.confirm('Confirm backdrop?'));
    await page.waitForSelector('dialog.gg-dialog[open]');
    await page.mouse.click(5, 5);
    const backdropResult = await backdropPromise;
    assert.strictEqual(backdropResult, false, 'Backdrop click should dismiss confirm and resolve false');
    console.log('PASS: GeoUI.confirm closes cleanly on backdrop click');

    // Test C: Full meta submission triggers Post-Submission Modal
    await page.selectOption('#region-country', 'south-africa');
    await page.click('label.scope-choice__opt:has(input[name="scope"][value="country"])');
    await page.fill('#region-name', 'Test Bolero Poles');
    await page.fill('#region-desc', 'Distinctive blue pole markings in Gauteng');
    await page.fill('.link-row__input', 'https://www.google.com/maps/@-26.2041,28.0473,3a,75y,90t/data=!3m6!1e1');
    await page.click('#submit-btn');

    await page.waitForSelector('dialog.gg-dialog--success[open]');
    assert.strictEqual(submitPostCount, 1, 'POST /api/submit should have been called once');
    const modalText = await page.locator('dialog.gg-dialog--success').innerText();
    assert(modalText.includes('Submission Received'), 'Modal should display Submission Received title');
    assert(modalText.includes('Test Bolero Poles'), 'Modal summary should display submitted entry name');
    assert(modalText.includes('South Africa'), 'Modal summary should display submitted country name');
    const viewHref = await page.locator('dialog.gg-dialog--success a[data-dialog-action="submissions"]').getAttribute('href');
    assert.strictEqual(viewHref, '/my-submissions?status=pending', 'Primary CTA should link to /my-submissions?status=pending');
    const inlineFeedbackText = await page.locator('#form-feedback').innerText();
    assert.strictEqual(inlineFeedbackText.trim(), '', 'Inline #form-feedback must stay empty when Post-Submission Modal is shown');
    console.log('PASS: Post-Submission Modal opens with accurate title, summary, CTA link, and no duplicate inline feedback');

    // Clicking "Submit Another" closes modal, clears form, and focuses #region-name
    await page.click('dialog.gg-dialog--success button[data-dialog-action="another"]');
    await page.waitForFunction(() => !document.querySelector('dialog.gg-dialog'));
    const regionNameVal = await page.inputValue('#region-name');
    assert.strictEqual(regionNameVal, '', 'Form should be cleared after submission');
    const activeId = await page.evaluate(() => document.activeElement && document.activeElement.id);
    assert.strictEqual(activeId, 'region-name', 'Focus should move to #region-name after clicking Submit Another');
    console.log('PASS: "Submit Another" closes modal, leaves cleared form, and focuses #region-name');

    // Test D: Failed link triggers GeoUI.confirm instead of native confirm()
    resolveShouldFail = true;
    await page.selectOption('#region-country', 'japan');
    await page.click('label.scope-choice__opt:has(input[name="scope"][value="country"])');
    await page.fill('#region-name', 'Broken Link Test');
    await page.fill('#region-desc', 'Testing failed link confirmation');
    await page.fill('#link-inputs .link-row__input', 'https://maps.app.goo.gl/fakebroken');
    // Trigger blur to mark link as failed
    await page.locator('#link-inputs .link-row__input').first().blur();
    await page.waitForFunction(() => {
      const status = document.querySelector('.link-row__status');
      return status && status.classList.contains('is-failed');
    });
    await page.click('#submit-btn');
    await page.waitForSelector('dialog.gg-dialog--warning[open]');
    const warnText = await page.locator('dialog.gg-dialog--warning').innerText();
    assert(warnText.includes('Unresolved Street View Link'), 'Warning dialog should appear for failed link');
    await page.click('dialog.gg-dialog--warning button[data-dialog-action="cancel"]');
    await page.waitForFunction(() => !document.querySelector('dialog.gg-dialog'));
    assert.strictEqual(submitPostCount, 1, 'Canceling warning confirm should not submit POST');
    console.log('PASS: Unresolved link warning uses GeoUI.confirm and aborts cleanly on Cancel');

    // Test E: GeoUI.prompt required validation + Enter submit
    const promptPromise = page.evaluate(() => window.GeoUI.prompt({
      title: 'Reject Reason',
      message: 'Please enter a reason',
      required: true
    }));
    await page.waitForSelector('dialog.gg-dialog[open] input.gg-dialog__input');
    await page.click('dialog.gg-dialog button.modal-btn--primary');
    const errVisible = await page.locator('dialog.gg-dialog .gg-dialog__error').isVisible();
    assert.strictEqual(errVisible, true, 'Required prompt should show inline error when empty');
    await page.fill('dialog.gg-dialog input.gg-dialog__input', 'Duplicate entry');
    await page.keyboard.press('Enter');
    const promptVal = await promptPromise;
    assert.strictEqual(promptVal, 'Duplicate entry', 'Prompt should resolve entered text on Enter');
    console.log('PASS: GeoUI.prompt validates required input and resolves on Enter');

    // Test F: GeoUI.toast renders in top-layer region and hides cleanly
    await page.evaluate(() => {
      window.GeoUI.toast('Saved cleanly', { id: 'test-toast-1', type: 'success', duration: 0 });
    });
    await page.waitForSelector('#test-toast-1.gg-toast.toast--visible');
    const toastText = await page.locator('#test-toast-1').innerText();
    assert(toastText.includes('Saved cleanly'), 'Toast should display message');
    await page.evaluate(() => window.GeoUI.hideToast('test-toast-1'));
    await page.waitForFunction(() => !document.getElementById('test-toast-1'));
    console.log('PASS: GeoUI.toast renders cleanly and dismisses via hideToast');

    // Test G: Submitting empty form shows GeoUI.alert modal instead of bottom #form-feedback
    await page.fill('#region-name', '');
    await page.fill('#region-desc', '');
    await page.selectOption('#region-country', '');
    await page.click('#submit-btn');
    await page.waitForSelector('dialog.gg-dialog--danger[open]');
    const valAlertText = await page.locator('dialog.gg-dialog--danger').innerText();
    assert(valAlertText.includes('Missing Required Fields'), 'Validation error should open GeoUI.alert modal');
    assert.strictEqual((await page.locator('#form-feedback').innerText()).trim(), '', 'Bottom #form-feedback must stay empty');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.gg-dialog'));
    console.log('PASS: Validation error uses GeoUI.alert modal with empty bottom #form-feedback');

    console.log('\n=============================================');
    console.log('ALL POST-SUBMISSION MODAL TESTS PASSED! 🎉');
  } finally {
    await browser.close();
    server.close();
  }
}

runStaticChecks();
runPlaywrightTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

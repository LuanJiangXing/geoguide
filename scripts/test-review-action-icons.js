/**
 * scripts/test-review-action-icons.js
 *
 * Automated verification for:
 * 1. Static contracts for .review-btn--icon in style.css and makeReviewIconBtn in review.html
 * 2. Playwright E2E test for Review page action buttons:
 *    - Submissions card Edit, Delete, and Delete Forever icon buttons
 *    - Country Manager Edit and Delete icon buttons
 *    - Tag Manager category Delete icon button
 *    - Country Notes Delete icon button
 *    - Inline edit form expand and cancel preserving icons
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { firefox } = require('playwright');

let failures = 0;
function check(name, ok, detail) {
  if (!ok) {
    failures++;
    console.error('FAIL:', name + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''));
  } else {
    console.log('PASS:', name);
  }
}

// ---------------------------------------------------------------------------
// 1. Static Contract Checks
// ---------------------------------------------------------------------------
console.log('\n--- 1. Static Contract Checks ---');

const styleCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'style.css'), 'utf8');
check('style.css defines .review-btn--icon with --compact dimensions',
  styleCss.includes('.review-btn--icon') && styleCss.includes('width: var(--compact)'));
check('style.css defines .review-btn--icon svg sizing (18px)',
  styleCss.includes('.review-btn--icon svg') && styleCss.includes('width: 18px'));

const reviewHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'review.html'), 'utf8');
check('review.html defines makeReviewIconBtn helper', reviewHtml.includes('function makeReviewIconBtn('));
check('review.html makeReviewIconBtn uses geoguideIconSvg', reviewHtml.includes('geoguideIconSvg(kind)'));
check('review.html disableWhile preserves icon SVG innerHTML', reviewHtml.includes('isHtml') && reviewHtml.includes('btn.innerHTML'));

// Ensure no legacy textContent = 'Edit' / 'Delete' on action buttons
check('review.html does not assign textContent = "Edit" to editBtn',
  !reviewHtml.includes("editBtn.textContent = 'Edit'"));
check('review.html does not assign textContent = "Delete" to delBtn or deleteBtn',
  !reviewHtml.includes("delBtn.textContent = 'Delete'") && !reviewHtml.includes("deleteBtn.textContent = 'Delete'"));
check('review.html does not assign textContent = "Delete Forever"',
  !reviewHtml.includes("textContent = 'Delete Forever'"));

// ---------------------------------------------------------------------------
// 2. Playwright E2E Interactive Test
// ---------------------------------------------------------------------------
console.log('\n--- 2. Playwright E2E Review Action Icons Test ---');

const PORT = 3994;
const BASE = `http://127.0.0.1:${PORT}`;

function servePublic(port) {
  const pub = path.join(__dirname, '..', 'public');
  const server = http.createServer((req, res) => {
    let reqPath = req.url.split('?')[0];
    if (reqPath === '/' || reqPath === '/review') reqPath = '/review.html';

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

  return new Promise(resolve => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const MOCK_SUBMISSIONS = [
  {
    id: 'sub-1',
    name: 'Pending Park',
    country_id: 'south-africa',
    description: 'A pending submission for testing',
    status: 'pending',
    tags: ['park'],
    link: 'https://maps.google.com/?cbll=0,0',
    geojson: { type: 'Point', coordinates: [18.4, -33.9] }
  },
  {
    id: 'sub-2',
    name: 'Approved Mountain',
    country_id: 'south-africa',
    description: 'An approved submission with delete icon',
    status: 'approved',
    tags: ['mountain'],
    link: 'https://maps.google.com/?cbll=0,0',
    geojson: { type: 'Point', coordinates: [18.5, -33.8] }
  },
  {
    id: 'sub-3',
    name: 'Trash Beach',
    country_id: 'south-africa',
    description: 'A deleted submission in trash',
    status: 'trash',
    is_deleted: 1,
    deleted_at: '2026-11-01T12:00:00Z',
    submitted_by: 'Explorer',
    tags: ['beach'],
    link: '',
    geojson: {}
  }
];

const MOCK_COUNTRIES = [
  {
    id: 'south-africa',
    name: 'South Africa',
    flag: '🇿🇦',
    bounds_sw: [-35, 16],
    bounds_ne: [-22, 33],
    active: 1,
    region_count: 5
  }
];

const MOCK_TAGS = {
  categories: [
    {
      name: 'Landscape',
      sort_order: 1,
      tags: [
        { id: 't1', name: 'Mountain', category: 'Landscape' },
        { id: 't2', name: 'Park', category: 'Landscape' }
      ]
    }
  ]
};

const MOCK_NOTES = [
  {
    id: 'note-1',
    user_id: 'u-1',
    username: 'GeoGuider',
    country_id: 'south-africa',
    country_name: 'South Africa',
    note: 'Remember to look for yellow number plates in South Africa.',
    status: 'approved',
    created_at: '2026-11-01T10:00:00Z'
  }
];

async function runE2ETests() {
  const server = await servePublic(PORT);
  const browser = await firefox.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Admin session + CSRF cookies
  await context.addCookies([
    { name: 'geoguide_csrf', value: 'test-csrf-token', domain: '127.0.0.1', path: '/' },
    { name: 'geoguide_sid', value: 'test-admin-sid', domain: '127.0.0.1', path: '/' },
    { name: 'geoguide_admin_key', value: 'mock-valid-admin-key', domain: '127.0.0.1', path: '/' }
  ]);

  await page.route('**/*', async route => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('flagcdn.com') || url.includes('unpkg.com') || url.includes('cdn.jsdelivr.net') || url.includes('cdnjs.cloudflare.com')) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER });
      return;
    }

    if (url.includes('/api/auth')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          user: { id: 'admin-1', role: 'admin', username: 'SuperAdmin' }
        })
      });
      return;
    }

    if (url.includes('/api/countries')) {
      if (url.includes('admin=1') || url.includes('action=summary') || url.includes('action=admin')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ countries: MOCK_COUNTRIES, proposals: [], is_super_admin: true })
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ countries: MOCK_COUNTRIES })
      });
      return;
    }

    if (url.includes('/api/tags')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_TAGS)
      });
      return;
    }

    if (url.includes('/api/review')) {
      if (url.includes('action=notes')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ notes: MOCK_NOTES })
        });
        return;
      }
      if (url.includes('status=trash')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ submissions: [MOCK_SUBMISSIONS[2]], pending_tags: [] })
        });
        return;
      }
      if (url.includes('status=approved')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ submissions: [MOCK_SUBMISSIONS[1]], pending_tags: [] })
        });
        return;
      }
      // Pending submissions default (also supplies notes for loadNotes)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ submissions: [MOCK_SUBMISSIONS[0]], pending_tags: [], notes: MOCK_NOTES })
      });
      return;
    }

    if (url.includes('/api/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({})
      });
      return;
    }

    await route.continue();
  });

  try {
    await page.goto(`${BASE}/review.html`, { waitUntil: 'domcontentloaded' });

    // Unlock password gate
    await page.waitForFunction(() => typeof window.loadSubmissions === 'function', null, { timeout: 15000 });
    await page.evaluate(() => {
      window._isSuperAdmin = true;
      var pw = document.getElementById('admin-password-input');
      if (pw) pw.value = 'test-pass';
      document.getElementById('admin-password-submit').click();
    });

    // Step A: Submissions (Pending) -> Check Edit icon button
    await page.waitForSelector('.review-item__actions button.review-btn--icon');
    const editBtnIcon = await page.$eval('.review-item__actions button.review-btn--icon[title="Edit"]', el => {
      const svg = el.querySelector('svg');
      return {
        hasSvg: !!svg,
        width: window.getComputedStyle(el).width,
        height: window.getComputedStyle(el).height,
        ariaLabel: el.getAttribute('aria-label')
      };
    });
    check('Submissions card Edit button has SVG icon and 32px height',
      editBtnIcon.hasSvg && editBtnIcon.height === '32px' && editBtnIcon.ariaLabel === 'Edit', editBtnIcon);

    // Step B: Inline Edit form interaction
    await page.click('.review-item__actions button.review-btn--icon[title="Edit"]');
    await page.waitForSelector('.review-item__edit-form');
    check('Clicking Edit icon opens inline edit form', true);

    // Cancel edit form
    await page.click('.edit-btn--cancel');
    await page.waitForSelector('.review-item__actions button.review-btn--icon[title="Edit"]');
    check('Cancelling edit restores the Edit icon button', true);

    // Step C: Submissions (Approved) -> Check Delete icon button
    await page.click('.review-tab[data-status="approved"]');
    await page.waitForSelector('.review-item__actions button.review-btn--icon[title="Delete"]');
    const deleteBtnIcon = await page.$eval('.review-item__actions button.review-btn--icon[title="Delete"]', el => {
      const svg = el.querySelector('svg');
      return {
        hasSvg: !!svg,
        width: window.getComputedStyle(el).width,
        height: window.getComputedStyle(el).height,
        ariaLabel: el.getAttribute('aria-label')
      };
    });
    check('Approved card Delete button has SVG icon and 32px height',
      deleteBtnIcon.hasSvg && deleteBtnIcon.height === '32px' && deleteBtnIcon.ariaLabel === 'Delete', deleteBtnIcon);

    // Step D: Submissions (Trash) -> Check Delete Forever icon button
    await page.click('.review-tab[data-status="trash"]');
    await page.waitForSelector('.review-item__actions button.review-btn--icon[title="Delete Forever"]');
    const deleteForeverIcon = await page.$eval('.review-item__actions button.review-btn--icon[title="Delete Forever"]', el => {
      const svg = el.querySelector('svg');
      return {
        hasSvg: !!svg,
        title: el.getAttribute('title'),
        ariaLabel: el.getAttribute('aria-label')
      };
    });
    check('Trash card Delete Forever button has SVG icon and Delete Forever title',
      deleteForeverIcon.hasSvg && deleteForeverIcon.title === 'Delete Forever', deleteForeverIcon);

    // Step E: Country Manager Module -> Check Edit & Delete icon buttons
    await page.click('.review-tab[data-module="countries"]');
    await page.waitForSelector('#country-table-body tr button.review-btn--icon[title="Edit country"]');
    const countryEditIcon = await page.$eval('#country-table-body tr button.review-btn--icon[title="Edit country"]', el => {
      return {
        hasSvg: !!el.querySelector('svg'),
        title: el.getAttribute('title')
      };
    });
    check('Country Manager row has Edit country icon button',
      countryEditIcon.hasSvg && countryEditIcon.title === 'Edit country');

    const countryDelIcon = await page.$eval('#country-table-body tr button.review-btn--icon[title="Delete country"]', el => {
      return {
        hasSvg: !!el.querySelector('svg'),
        title: el.getAttribute('title')
      };
    });
    check('Country Manager row has Delete country icon button',
      countryDelIcon.hasSvg && countryDelIcon.title === 'Delete country');

    // Step F: Tag Manager Module -> Check Category Delete icon button
    await page.click('.review-tab[data-module="tags"]');
    await page.waitForSelector('.tag-manager__section button.review-btn--icon[title="Delete category"]');
    const catDelIcon = await page.$eval('.tag-manager__section button.review-btn--icon[title="Delete category"]', el => {
      return {
        hasSvg: !!el.querySelector('svg'),
        title: el.getAttribute('title')
      };
    });
    check('Tag Manager category header has Delete category icon button',
      catDelIcon.hasSvg && catDelIcon.title === 'Delete category');

    // Step G: Country Notes Module -> Check Delete note icon button
    await page.click('.review-tab[data-module="notes"]');
    await page.waitForSelector('#notes-list button.review-btn--icon[title="Delete note"]');
    const noteDelIcon = await page.$eval('#notes-list button.review-btn--icon[title="Delete note"]', el => {
      return {
        hasSvg: !!el.querySelector('svg'),
        title: el.getAttribute('title')
      };
    });
    check('Country Notes card has Delete note icon button',
      noteDelIcon.hasSvg && noteDelIcon.title === 'Delete note');

  } catch (err) {
    failures++;
    console.error('E2E Test execution failed:', err);
  } finally {
    await browser.close();
    server.close();
  }
}

async function main() {
  await runE2ETests();

  console.log('\n----------------------------------------');
  if (failures === 0) {
    console.log('ALL REVIEW ACTION ICONS TESTS PASSED!');
    process.exit(0);
  } else {
    console.error(`TOTAL FAILURES: ${failures}`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

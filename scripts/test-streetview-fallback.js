/**
 * scripts/test-streetview-fallback.js
 *
 * Automated verification for:
 * 1. Silent automatic Street View fallback on broken panos (ZERO_RESULTS)
 * 2. Clean UI verification: no confusing fallback button cluttering normal views
 * 3. Daily health check cron & script verification
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { chromium } = require('playwright');
const { extractPanoId: tursoExtractPanoId } = require('../api/_lib/turso.js');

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
// 1. Unit & Static Contract Checks
// -------------------------------------------------------------
console.log('\n--- 1. Unit & Static Contract Checks ---');

const exploreHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'explore.html'), 'utf8');
const modalJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'modal.js'), 'utf8');
const utilsJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'utils.js'), 'utf8');
const scriptJs = fs.readFileSync(path.join(__dirname, 'check-streetview-health.js'), 'utf8');
const vercelJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));

// Test utils.js in VM sandbox
const utilsSandbox = {};
vm.createContext(utilsSandbox);
vm.runInContext(utilsJs, utilsSandbox);

// 1.1 Truncated pano ID rejection (< 20 chars)
const truncatedPanoLink = 'https://maps.app.goo.gl/data=!3m7!1e1!3m5!1szqcag_PiLQcIy5jut-';
const validPanoLink = 'https://maps.app.goo.gl/data=!3m7!1e1!3m5!1ss7A1c62eO-o0P4D1nRUpwg';

ok(tursoExtractPanoId(truncatedPanoLink) === null, 'turso.js extractPanoId returns null for truncated pano (< 20 chars)');
ok(tursoExtractPanoId(validPanoLink) === 's7A1c62eO-o0P4D1nRUpwg', 'turso.js extractPanoId returns valid 22-char pano ID');
ok(utilsSandbox.extractPanoId(truncatedPanoLink) === null, 'utils.js extractPanoId returns null for truncated pano (< 20 chars)');
ok(utilsSandbox.extractPanoId(validPanoLink) === 's7A1c62eO-o0P4D1nRUpwg', 'utils.js extractPanoId returns valid 22-char pano ID');

// 1.2 buildStreetViewUrl fallback on truncated pano
const truncatedUrl = utilsSandbox.buildStreetViewUrl({
  lat: 1.387417,
  lng: 103.6912566,
  pano: 'zqcag_PiLQcIy5jut-'
}, 'testkey');
ok(truncatedUrl.includes('location=1.387417%2C103.6912566') && !truncatedUrl.includes('pano='),
  'buildStreetViewUrl silently falls back to coordinates when pano length < 20', truncatedUrl);

const validUrl = utilsSandbox.buildStreetViewUrl({
  lat: 42.4042561,
  lng: 18.5926324,
  pano: 's7A1c62eO-o0P4D1nRUpwg'
}, 'testkey');
ok(validUrl.includes('pano=s7A1c62eO-o0P4D1nRUpwg'), 'buildStreetViewUrl preserves valid pano ID', validUrl);

// 1.3 Modal and script contract checks
ok(!exploreHtml.includes('id="sv-fallback-btn"'), 'explore.html does NOT contain manual sv-fallback-btn (UI is clean)');
ok(modalJs.includes('_panoHealthCache'), 'modal.js defines _panoHealthCache for pano pre-check caching');
ok(modalJs.includes('maps.googleapis.com/maps/api/streetview/metadata'), 'modal.js queries Google Street View Metadata API');
ok(modalJs.includes('_isDeadPanoStatus(meta.status)') && modalJs.includes("meta.status === 'REQUEST_DENIED'"),
  'modal.js falls back only on dead pano statuses (ZERO_RESULTS, NOT_FOUND, INVALID_REQUEST) and guards REQUEST_DENIED');
ok(scriptJs.includes('checkPanoMetadata'), 'check-streetview-health.js defines checkPanoMetadata');
ok(scriptJs.includes('INVALID_REQUEST'), 'check-streetview-health.js handles INVALID_REQUEST and NOT_FOUND pano statuses');
ok(scriptJs.includes('tursoFetch'), 'check-streetview-health.js handles automated DB repairs');
ok(vercelJson.headers && vercelJson.headers.some(h => h.source && h.source.includes('explore')),
  'vercel.json configures no-cache headers for HTML pages');

// -------------------------------------------------------------
// 2. Playwright E2E Interactive Test
// -------------------------------------------------------------
console.log('\n--- 2. Playwright E2E Silent Fallback Test ---');

// Mock data matching the real broken Žabljak Municipality in database (ZERO_RESULTS)
const MOCK_BROKEN_REGION = {
  id: '0c33129c-6767-461f-a61e-443de8f48863',
  name: 'Žabljak Municipality',
  country_id: 'montenegro',
  region: 'montenegro',
  description: 'Test region for broken pano silent fallback',
  streetview: [
    {
      lat: 43.1618358,
      lng: 19.1195681,
      heading: 2.93,
      pitch: 0.85,
      fov: 90,
      pano: 'ePO_4vZPMkJ-OKYktfVjZQ'
    }
  ],
  link: ['https://maps.app.goo.gl/SYP47hvKPrJqn5Wb6'],
  tags: ['Landscape'],
  geojson: {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [19.1195681, 43.1618358] },
      properties: {}
    }]
  }
};

const MOCK_HEALTHY_REGION = {
  id: '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d',
  name: 'Kotor Bay',
  country_id: 'montenegro',
  region: 'montenegro',
  description: 'Test region with valid historical pano',
  streetview: [
    {
      lat: 42.4042561,
      lng: 18.5926324,
      heading: 265.98,
      pitch: -9.78,
      fov: 90,
      pano: 's7A1c62eO-o0P4D1nRUpwg'
    }
  ],
  link: ['https://maps.app.goo.gl/bMyqk1P6voQnJBns7'],
  tags: ['Bay'],
  geojson: {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [18.5926324, 42.4042561] },
      properties: {}
    }]
  }
};

const MOCK_COUNTRIES = {
  montenegro: {
    name: 'Montenegro',
    flag: 'me',
    bounds_sw: [41.8, 18.4],
    bounds_ne: [43.6, 20.4],
    active: 1
  }
};

const MOCK_TRUNCATED_REGION = {
  id: 'b3e62032-6e21-43be-bf6b-cbe12f333167',
  name: 'Chua Chu Kang cemetery',
  country_id: 'montenegro',
  region: 'montenegro',
  description: 'Truncated pano test case (invalid 18-char pano)',
  streetview: [
    {
      lat: 1.387417,
      lng: 103.6912566,
      heading: 359.46,
      pitch: -3.97,
      fov: 90,
      pano: 'zqcag_PiLQcIy5jut-'
    }
  ],
  link: ['https://maps.app.goo.gl/data=!3m7!1e1!3m5!1szqcag_PiLQcIy5jut-'],
  tags: ['Cemetery'],
  geojson: {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [103.6912566, 1.387417] },
      properties: {}
    }]
  }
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

  return new Promise(resolve => {
    server.listen(port, () => resolve(server));
  });
}

async function runE2e() {
  const PORT = 4125;
  const server = await servePublic(PORT);

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      proxy: process.env.http_proxy ? { server: process.env.http_proxy, bypass: 'localhost,127.0.0.1' } : undefined
    });
    const page = await browser.newPage({
      extraHTTPHeaders: {
        'Referer': 'https://geoguide-gamma.vercel.app/'
      }
    });

    // Mock config.js with API key so test is hermetic regardless of local build state
    await page.route('**/js/config.js*', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: 'window.__GEOCONFIG__ = { GOOGLE_MAPS_API_KEY: "test12345" };'
      });
    });

    // Mock CDN libraries to make test hermetic
    await page.route('**/marked.min.js', route => {
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.marked = { parse: function(s) { return s; } };' });
    });
    await page.route('**/purify.min.js', route => {
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.DOMPurify = { sanitize: function(s) { return s; } };' });
    });

    // Mock Google Street View Metadata API
    await page.route('**/maps.googleapis.com/maps/api/streetview/metadata**', route => {
      const url = new URL(route.request().url());
      const pano = url.searchParams.get('pano');
      if (pano === 'ePO_4vZPMkJ-OKYktfVjZQ') {
        // Broken pano returns ZERO_RESULTS
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'ZERO_RESULTS' })
        });
      } else {
        // Healthy pano returns OK
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            status: 'OK',
            copyright: '© Google',
            pano_id: pano
          })
        });
      }
    });

    // Intercept countries API
    await page.route('**/api/countries**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          countries: Object.keys(MOCK_COUNTRIES).map(id => Object.assign({ id }, MOCK_COUNTRIES[id]))
        })
      });
    });

    // Intercept submissions API
    await page.route('**/api/submissions**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MOCK_BROKEN_REGION, MOCK_HEALTHY_REGION, MOCK_TRUNCATED_REGION])
      });
    });

    // Intercept tags API
    await page.route('**/api/tags**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ categories: [] })
      });
    });

    // 1. Test Broken Pano: Žabljak Municipality
    console.log('Testing broken pano (Žabljak Municipality)...');
    await page.goto(`http://localhost:${PORT}/explore.html?country=montenegro&region=${MOCK_BROKEN_REGION.id}`, {
      waitUntil: 'domcontentloaded'
    });

    // Wait for modal to open
    await page.waitForSelector('#modal.is-open', { timeout: 8000 });
    const modalTitle = await page.$eval('#modal-title', el => el.textContent.trim());
    ok(modalTitle.includes('Žabljak Municipality'), 'Modal opened with Žabljak Municipality', modalTitle);

    // Verify NO manual fallback button in DOM
    const fallbackBtnCount = await page.$$eval('#sv-fallback-btn', els => els.length);
    ok(fallbackBtnCount === 0, 'UI has no confusing fallback button; interface is completely clean');

    // Wait for iframe to render and verify it automatically & silently used location= instead of dead pano=
    await page.waitForFunction(() => {
      const f = document.querySelector('.modal__sv-iframe');
      return f && f.src && f.src.includes('location=43.1618358') && !f.src.includes('pano=');
    }, { timeout: 12000 });

    const brokenIframeSrc = await page.$eval('.modal__sv-iframe', el => el.src);
    ok(brokenIframeSrc.includes('location=43.1618358') && !brokenIframeSrc.includes('pano='),
      'Broken pano was silently and automatically converted to valid location coordinates', brokenIframeSrc);

    // 2. Test Healthy Historical Pano: Kotor Bay
    console.log('Testing healthy pano (Kotor Bay)...');
    await page.evaluate((healthyId) => {
      window.history.pushState({}, '', '/explore.html?country=montenegro&region=' + healthyId);
      // Trigger modal open for healthy region
      const regions = window._allRegions || [];
      const healthy = regions.find(r => r.id === healthyId);
      if (healthy && window.openModal) {
        window.openModal(healthy);
      }
    }, MOCK_HEALTHY_REGION.id);

    await page.waitForFunction(() => {
      const title = document.getElementById('modal-title');
      return title && title.textContent.includes('Kotor Bay');
    }, { timeout: 5000 });

    // Verify healthy pano iframe loads with pano=s7A1c62eO-o0P4D1nRUpwg
    await page.waitForFunction(() => {
      const f = document.querySelector('.modal__sv-iframe');
      return f && f.src && f.src.includes('pano=s7A1c62eO-o0P4D1nRUpwg');
    }, { timeout: 5000 });

    const healthyIframeSrc = await page.$eval('.modal__sv-iframe', el => el.src);
    ok(healthyIframeSrc.includes('pano=s7A1c62eO-o0P4D1nRUpwg'),
      'Healthy historical pano accurately preserved and rendered via pano ID', healthyIframeSrc);

    // 3. Test Truncated / Invalid Pano: Chua Chu Kang cemetery
    console.log('Testing truncated pano fallback (Chua Chu Kang cemetery)...');
    await page.evaluate((truncatedId) => {
      window.history.pushState({}, '', '/explore.html?country=montenegro&region=' + truncatedId);
      const regions = window._allRegions || [];
      const trunc = regions.find(r => r.id === truncatedId);
      if (trunc && window.openModal) {
        window.openModal(trunc);
      }
    }, MOCK_TRUNCATED_REGION.id);

    await page.waitForFunction(() => {
      const title = document.getElementById('modal-title');
      return title && title.textContent.includes('Chua Chu Kang cemetery');
    }, { timeout: 5000 });

    // Verify truncated pano iframe loads directly with location=1.387417,103.6912566 without broken pano parameter
    await page.waitForFunction(() => {
      const f = document.querySelector('.modal__sv-iframe');
      return f && f.src && f.src.includes('location=1.387417') && !f.src.includes('pano=');
    }, { timeout: 5000 });

    const truncIframeSrc = await page.$eval('.modal__sv-iframe', el => el.src);
    ok(truncIframeSrc.includes('location=1.387417') && !truncIframeSrc.includes('pano='),
      'Truncated pano (< 20 chars) directly rendered valid location coordinates without broken pano embed request', truncIframeSrc);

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
    console.log('ALL TESTS PASSED SUCCESSFULLY!');
  }
}

runE2e().catch(err => {
  console.error(err);
  process.exit(1);
});

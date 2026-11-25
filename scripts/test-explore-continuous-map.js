/**
 * Automated verification for Explore continuous global submissions & interactive roaming.
 *
 * Requirements verified:
 * 1. Persistent visibility: switchCountry does NOT hide foreign country layers.
 * 2. regionsAtPoint returns regions under cursor across all countries.
 * 3. handleRegionClick on foreign region synchronizes the active country tab and opens modal.
 * 4. End-to-end browser test with mocked multi-country submissions.
 */
'use strict';

const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');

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

// -------------------------------------------------------------
// 1. Static Contract Checks in map.js & app.js
// -------------------------------------------------------------
console.log('\n--- 1. Static Contract Checks ---');

const mapJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'map.js'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');

ok(!mapJs.includes('const visible = (r.region === regionName);'),
  'map.js switchCountry no longer sets visible = (r.region === regionName)');

ok(mapJs.includes('syncActiveCountryTab'),
  'map.js defines syncActiveCountryTab helper');

ok(!/regionsAtPoint[\s\S]*?r\._countryVisible === false/.test(mapJs),
  'map.js regionsAtPoint does not reject foreign countries via _countryVisible');

ok(!/function handleRegionClick[\s\S]*?\{[\s\S]*?region\._countryVisible === false[\s\S]*?openModal/.test(mapJs),
  'map.js handleRegionClick does not reject foreign countries via _countryVisible');

ok(!/scheduleIdlePreload[\s\S]*?r\._countryVisible = \(cid ===/.test(appJs),
  'app.js scheduleIdlePreload marks all records globally visible without restriction');

// -------------------------------------------------------------
// 2. Playwright E2E Interactive Test
// -------------------------------------------------------------
console.log('\n--- 2. Playwright E2E Roaming Test ---');

const MOCK_COUNTRIES = {
  greece: {
    name: 'Greece',
    flag: 'gr',
    bounds_sw: [34.8, 19.3],
    bounds_ne: [41.8, 29.7],
    active: 1,
    sort_order: 1,
    region_count: 1
  },
  albania: {
    name: 'Albania',
    flag: 'al',
    bounds_sw: [39.6, 19.2],
    bounds_ne: [42.7, 21.1],
    active: 1,
    sort_order: 2,
    region_count: 1
  }
};

const MOCK_SUBMISSIONS = [
  {
    id: 101,
    name: 'Greek Peloponnese',
    description: 'Bollards in Peloponnese',
    tags: ['bollard'],
    country_id: 'greece',
    region: 'greece',
    status: 'approved',
    geojson: [{
      type: 'Polygon',
      coordinates: [[[21.5, 37.0], [22.5, 37.0], [22.5, 38.0], [21.5, 38.0], [21.5, 37.0]]]
    }]
  },
  {
    id: 202,
    name: 'Albania Tirana Area',
    description: 'Rift poles near Tirana',
    tags: ['pole'],
    country_id: 'albania',
    region: 'albania',
    status: 'approved',
    geojson: [{
      type: 'Polygon',
      coordinates: [[[19.5, 41.0], [20.5, 41.0], [20.5, 42.0], [19.5, 42.0], [19.5, 41.0]]]
    }]
  }
];

async function runBrowserTest() {
  const browser = await firefox.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  try {
    // Intercept countries API
    await page.route('**/api/countries**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ countries: Object.keys(MOCK_COUNTRIES).map(id => Object.assign({ id }, MOCK_COUNTRIES[id])) })
      });
    });

    // Intercept submissions API
    await page.route('**/api/submissions**', route => {
      const url = new URL(route.request().url());
      const country = url.searchParams.get('country');
      if (country) {
        const filtered = MOCK_SUBMISSIONS.filter(s => s.country_id === country);
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(filtered) });
      } else {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_SUBMISSIONS) });
      }
    });

    // 2.1 Load explore for Greece
    await page.goto(`${BASE}/explore.html?country=greece`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // Wait for idle preload or trigger it
    await page.evaluate(() => {
      if (window._allRegions && window._geoguideMap) {
        return Promise.resolve();
      }
      return new Promise(resolve => setTimeout(resolve, 1500));
    });

    // 2.2 Verify both submissions are loaded and visible in Leaflet layers
    const layerVisibilities = await page.evaluate(() => {
      const layers = window._polygonLayers;
      if (!layers) return { err: 'no polygonLayers' };
      const grLayer = layers.get(101);
      const alLayer = layers.get(202);

      let grVisible = false;
      let alVisible = false;

      if (grLayer) {
        grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVisible = true; });
      }
      if (alLayer) {
        alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVisible = true; });
      }
      return { grVisible, alVisible, activeRegion: window._activeRegion };
    });

    ok(layerVisibilities.grVisible, 'Greek submission layer is visible on Greece view', layerVisibilities);
    ok(layerVisibilities.alVisible, 'Albanian submission layer is also visible on Greece view', layerVisibilities);
    ok(layerVisibilities.activeRegion === 'greece', 'Active region is initially greece', layerVisibilities);

    // 2.3 Switch country to Albania via tab click
    await page.evaluate(() => {
      if (typeof window._onCountryTabClick === 'function') {
        window._onCountryTabClick('albania');
      }
    });
    await page.waitForTimeout(500);

    const postSwitchVis = await page.evaluate(() => {
      const layers = window._polygonLayers;
      const grLayer = layers.get(101);
      const alLayer = layers.get(202);

      let grVisible = false;
      let alVisible = false;

      if (grLayer) {
        grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVisible = true; });
      }
      if (alLayer) {
        alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVisible = true; });
      }
      const activeTab = document.querySelector('.country-tab.is-active');
      return {
        grVisible,
        alVisible,
        activeRegion: window._activeRegion,
        activeTabRegion: activeTab ? activeTab.dataset.region : null
      };
    });

    ok(postSwitchVis.activeRegion === 'albania', 'Active region changed to albania', postSwitchVis);
    ok(postSwitchVis.activeTabRegion === 'albania', 'Country tab shows albania as active', postSwitchVis);
    ok(postSwitchVis.alVisible, 'Albanian submission remains visible', postSwitchVis);
    ok(postSwitchVis.grVisible, 'Greek submission REMAINS VISIBLE after switching to albania (no hiding)', postSwitchVis);

    // 2.4 Programmatic click on Greek submission (101) while view is in Albania
    await page.evaluate(() => {
      window._openRegionById(101);
    });
    await page.waitForTimeout(200);

    const clickResult = await page.evaluate(() => {
      const modal = document.getElementById('modal');
      const modalOpen = modal && !modal.hidden;
      const activeTab = document.querySelector('.country-tab.is-active');
      return {
        modalOpen,
        activeRegion: window._activeRegion,
        activeTabRegion: activeTab ? activeTab.dataset.region : null
      };
    });

    ok(clickResult.modalOpen, 'Clicking foreign Greek submission opens detail modal', clickResult);
    ok(clickResult.activeRegion === 'greece', 'Active region synced to greece', clickResult);
    ok(clickResult.activeTabRegion === 'greece', 'Bottom country tab synced to greece', clickResult);

  } finally {
    await browser.close();
  }
}

async function main() {
  await runBrowserTest();
  console.log('\n========================================');
  if (fails === 0) {
    console.log('ALL TESTS PASSED! 🎉');
    process.exit(0);
  } else {
    console.error(`FAILED: ${fails} checks failed.`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});

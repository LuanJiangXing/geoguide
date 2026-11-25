/**
 * Automated Playwright Test for Explore Country Scope Toggle
 * 验证：
 * 1. 按钮渲染：.map-tools 内存在 #country-scope-toggle，尺寸与样式符合设计规范。
 * 2. 默认模式：默认为 'all'，所有国家的提交均可见。
 * 3. 切换为 'current' 模式：
 *    - localStorage 持久化写入 'current'
 *    - 按钮具有 .is-current 高亮
 *    - 当前国提交可见（opacity > 0）
 *    - 非当前国提交隐藏（opacity 0, pointer-events none）
 * 4. 在 'current' 模式下切换国家：
 *    - 切换到新国家后，新国家提交可见，旧国家提交隐藏。
 * 5. 切换回 'all' 模式：
 *    - 所有提交均恢复可见。
 * 6. 刷新页面持久化恢复验证。
 */
'use strict';

const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = (process.env.BASE_URL || 'http://localhost:8123').replace(/\/$/, '');

let fails = 0;
function ok(cond, message, detail) {
  if (!cond) {
    fails++;
    console.error('FAIL: ' + message + (detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''));
  } else {
    console.log('PASS: ' + message);
  }
}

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

async function runTest() {
  const browser = await firefox.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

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

    // 1. Clear localStorage & Navigate
    await page.goto(`${BASE}/explore.html?country=greece`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.removeItem('geoguide:explore_country_scope'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Wait for idle preload to complete
    await page.evaluate(() => {
      if (window._allSubmissionsLoaded) return Promise.resolve();
      return new Promise(resolve => {
        const timer = setInterval(() => {
          if (window._allSubmissionsLoaded) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
        setTimeout(() => { clearInterval(timer); resolve(); }, 3000);
      });
    });

    console.log('\n--- 1. Check Toggle Button DOM & Appearance ---');
    const btnInfo = await page.evaluate(() => {
      const btn = document.getElementById('country-scope-toggle');
      if (!btn) return null;
      const cs = window.getComputedStyle(btn);
      const rect = btn.getBoundingClientRect();
      return {
        exists: true,
        scope: btn.getAttribute('data-scope'),
        ariaLabel: btn.getAttribute('aria-label'),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        color: cs.color,
        hasIsCurrent: btn.classList.contains('is-current')
      };
    });

    ok(btnInfo && btnInfo.exists, 'Country scope toggle button exists in DOM', btnInfo);
    ok(btnInfo && btnInfo.width === 36 && btnInfo.height === 36, 'Toggle button is 36x36 (--mid)', btnInfo);
    ok(btnInfo && btnInfo.scope === 'all', 'Initial scope attribute is "all"', btnInfo);
    ok(btnInfo && !btnInfo.hasIsCurrent, 'Initial state does not have .is-current', btnInfo);

    console.log('\n--- 2. Verify Default "all" Mode Layer Visibility ---');
    const initialVis = await page.evaluate(() => {
      const grLayer = window._polygonLayers.get(101);
      const alLayer = window._polygonLayers.get(202);
      let grVis = false, alVis = false;
      if (grLayer) grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVis = true; });
      if (alLayer) alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVis = true; });
      return {
        activeRegion: window._activeRegion,
        grVis,
        alVis,
        ls: localStorage.getItem('geoguide:explore_country_scope')
      };
    });

    ok(initialVis.activeRegion === 'greece', 'Active country is greece', initialVis);
    ok(initialVis.grVis, 'Greek submission is visible in "all" mode', initialVis);
    ok(initialVis.alVis, 'Albanian submission is also visible in "all" mode (continuous roaming)', initialVis);

    console.log('\n--- 3. Toggle to "current" Mode ---');
    await page.click('#country-scope-toggle');
    await page.waitForTimeout(300);

    const currentModeVis = await page.evaluate(() => {
      const btn = document.getElementById('country-scope-toggle');
      const grLayer = window._polygonLayers.get(101);
      const alLayer = window._polygonLayers.get(202);
      let grVis = false, alVis = false, alPointerEvents = null;
      if (grLayer) grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVis = true; });
      if (alLayer) alLayer.eachLayer(l => {
        if (l.options && l.options.opacity > 0) alVis = true;
        if (l._path) alPointerEvents = l._path.style.pointerEvents;
      });
      return {
        scope: btn.getAttribute('data-scope'),
        hasIsCurrent: btn.classList.contains('is-current'),
        ls: localStorage.getItem('geoguide:explore_country_scope'),
        grVis,
        alVis,
        alPointerEvents
      };
    });

    ok(currentModeVis.scope === 'current', 'Scope switched to "current"', currentModeVis);
    ok(currentModeVis.hasIsCurrent, 'Button has .is-current class', currentModeVis);
    ok(currentModeVis.ls === 'current', 'localStorage contains "current"', currentModeVis);
    ok(currentModeVis.grVis, 'Current country (Greece) submission remains visible', currentModeVis);
    ok(!currentModeVis.alVis, 'Foreign country (Albania) submission is hidden (opacity 0)', currentModeVis);
    ok(currentModeVis.alPointerEvents === 'none', 'Foreign submission pointerEvents is "none"', currentModeVis);

    console.log('\n--- 4. Switch Country while in "current" Mode ---');
    await page.evaluate(() => {
      if (typeof window._onCountryTabClick === 'function') {
        window._onCountryTabClick('albania');
      }
    });
    await page.waitForTimeout(500);

    const switchCountryVis = await page.evaluate(() => {
      const grLayer = window._polygonLayers.get(101);
      const alLayer = window._polygonLayers.get(202);
      let grVis = false, alVis = false;
      if (grLayer) grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVis = true; });
      if (alLayer) alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVis = true; });
      return {
        activeRegion: window._activeRegion,
        grVis,
        alVis
      };
    });

    ok(switchCountryVis.activeRegion === 'albania', 'Active country switched to albania', switchCountryVis);
    ok(switchCountryVis.alVis, 'New country (Albania) submission is visible', switchCountryVis);
    ok(!switchCountryVis.grVis, 'Old country (Greece) submission is now hidden', switchCountryVis);

    console.log('\n--- 5. Toggle back to "all" Mode ---');
    await page.click('#country-scope-toggle');
    await page.waitForTimeout(300);

    const backToAllVis = await page.evaluate(() => {
      const btn = document.getElementById('country-scope-toggle');
      const grLayer = window._polygonLayers.get(101);
      const alLayer = window._polygonLayers.get(202);
      let grVis = false, alVis = false;
      if (grLayer) grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVis = true; });
      if (alLayer) alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVis = true; });
      return {
        scope: btn.getAttribute('data-scope'),
        hasIsCurrent: btn.classList.contains('is-current'),
        ls: localStorage.getItem('geoguide:explore_country_scope'),
        grVis,
        alVis
      };
    });

    ok(backToAllVis.scope === 'all', 'Scope toggled back to "all"', backToAllVis);
    ok(!backToAllVis.hasIsCurrent, 'Button no longer has .is-current', backToAllVis);
    ok(backToAllVis.ls === 'all', 'localStorage updated to "all"', backToAllVis);
    ok(backToAllVis.alVis, 'Albanian submission is visible', backToAllVis);
    ok(backToAllVis.grVis, 'Greek submission is restored and visible', backToAllVis);

    console.log('\n--- 6. Persistence on Page Reload ---');
    // Set to 'current' and reload
    await page.click('#country-scope-toggle');
    await page.waitForTimeout(200);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    // Wait for idle preload
    await page.evaluate(() => {
      if (window._allSubmissionsLoaded) return Promise.resolve();
      return new Promise(resolve => {
        const timer = setInterval(() => {
          if (window._allSubmissionsLoaded) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
        setTimeout(() => { clearInterval(timer); resolve(); }, 3000);
      });
    });

    const reloadedVis = await page.evaluate(() => {
      const btn = document.getElementById('country-scope-toggle');
      const grLayer = window._polygonLayers.get(101);
      const alLayer = window._polygonLayers.get(202);
      let grVis = false, alVis = false;
      if (grLayer) grLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) grVis = true; });
      if (alLayer) alLayer.eachLayer(l => { if (l.options && l.options.opacity > 0) alVis = true; });
      return {
        scope: btn ? btn.getAttribute('data-scope') : null,
        hasIsCurrent: btn ? btn.classList.contains('is-current') : false,
        activeRegion: window._activeRegion,
        grVis,
        alVis
      };
    });

    ok(reloadedVis.scope === 'current', 'Persisted "current" mode preserved after reload', reloadedVis);
    ok(reloadedVis.hasIsCurrent, 'Button keeps .is-current on reload', reloadedVis);
    if (reloadedVis.activeRegion === 'albania') {
      ok(reloadedVis.alVis && !reloadedVis.grVis, 'Only active country submissions visible after reload', reloadedVis);
    } else {
      ok(reloadedVis.grVis && !reloadedVis.alVis, 'Only active country submissions visible after reload', reloadedVis);
    }

  } finally {
    await browser.close();
  }
}

async function main() {
  await runTest();
  console.log('\n========================================');
  if (fails === 0) {
    console.log('ALL EXPLORE COUNTRY SCOPE TESTS PASSED! 🎉');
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

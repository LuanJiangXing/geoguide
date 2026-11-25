/**
 * Test for Review Batch Bar z-index & Search-Aware Select All
 *
 * 验证：
 * 1. .batch-bar computed z-index is 1100 (大于 Leaflet 默认控件 1000 和瓦片层 200~650).
 * 2. 搜索过滤与全选联动：
 *    - 过滤时点击 Select All 仅勾选可见项，隐藏项不被勾选。
 *    - 数量统计与 batchSelected 精确匹配可见项数量。
 *    - 取消搜索后，由于非全量被勾选，Select All 自动呈现未选态。
 * 3. 性能：大批量条目（100+项）全选即时完成（耗时 < 50ms）。
 */
'use strict';

const { firefox } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3999';
let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL'), name + (detail === undefined ? '' : ' — ' + detail));
}

function submission(id, name, submitter) {
  return {
    id: id,
    name: name,
    description: 'desc',
    tags: [],
    status: 'pending',
    country_id: 'south-africa',
    link: 'https://maps.app.goo.gl/' + id,
    submitted_by: submitter || 'tester',
    detailed_description: '',
    useless_count: 0,
    wrong_count: 0,
    error_count: 0,
    source_type: '',
    source_url: ''
  };
}

const MOCK_COUNTRIES = {
  countries: [{
    id: 'south-africa', name: 'South Africa', flag: 'za',
    bounds_sw: [-35, 16], bounds_ne: [-22, 33], active: 1, sort_order: 1, region_count: 10
  }]
};

// Generate 100 mock submissions to test performance
const submissions100 = [];
for (let i = 1; i <= 100; i++) {
  submissions100.push(submission('sub-' + i, 'Item ' + i, i <= 10 ? 'special-user' : 'normal-user'));
}

async function installRoutes(context) {
  await context.route('**/*', function (route) {
    const req = route.request();
    const url = req.url();
    const json = function (body) {
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    };

    if (/\/api\/countries(\?|$)/.test(url)) return json(MOCK_COUNTRIES);
    if (/\/api\/auth(\?|$)/.test(url)) {
      return json({ user: { id: 1, username: 'tester', display_name: 'Tester', role: 'admin' } });
    }
    if (/\/api\/review(\?|$)/.test(url)) {
      return json({ submissions: submissions100, pending_tags: [] });
    }
    if (/\/data\/changelog\.json/.test(url)) return json([]);
    if (url.indexOf('/api/') !== -1) return json({});
    return route.continue();
  });
}

(async () => {
  const browser = await firefox.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await installRoutes(context);

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', function (err) { pageErrors.push(String((err && err.message) || err)); });

  await page.goto(BASE + '/review.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(function () { return typeof window.loadSubmissions === 'function'; }, null, { timeout: 15000 });
  await page.evaluate(function () {
    var pw = document.getElementById('admin-password-input');
    if (pw) pw.value = 'harness';
    document.getElementById('admin-password-submit').click();
  });
  await page.waitForSelector('#review-list .review-item__checkbox', { timeout: 15000 });

  console.log('\n--- 1. Check .batch-bar z-index ---');
  const zIndex = await page.evaluate(function () {
    const bar = document.getElementById('batch-bar');
    return window.getComputedStyle(bar).zIndex;
  });
  check('Z1 batch-bar z-index is 1100 (safely above Leaflet 1000 controls)', zIndex === '1100', 'z-index=' + zIndex);

  console.log('\n--- 2. Performance: 100 items Select All response time ---');
  const perf = await page.evaluate(function () {
    const selAll = document.getElementById('select-all-checkbox');
    const t0 = performance.now();
    selAll.click();
    const t1 = performance.now();
    const checked = document.querySelectorAll('#review-list .review-item__checkbox input:checked').length;
    const barCount = document.getElementById('batch-count').textContent;
    return {
      durationMs: t1 - t0,
      checkedCount: checked,
      barText: barCount
    };
  });
  check('P1 100 items select all took < 50ms', perf.durationMs < 50, perf.durationMs.toFixed(2) + 'ms');
  check('P2 all 100 items checked', perf.checkedCount === 100, 'checked=' + perf.checkedCount);
  check('P3 batch bar shows 100 selected', perf.barText === '100 selected', perf.barText);

  // Uncheck all
  await page.evaluate(function () {
    document.getElementById('select-all-checkbox').click();
  });

  console.log('\n--- 3. Search-Aware Select All ---');
  // Type 'special-user' in search (only 10 items out of 100 match)
  await page.fill('#review-search', 'special-user');
  await page.waitForTimeout(350); // debounce 250ms

  const searchStats = await page.evaluate(function () {
    const visible = Array.from(document.querySelectorAll('#review-list .review-item'))
      .filter(item => item.style.display !== 'none');
    return { visibleItems: visible.length };
  });
  check('S1 Search filtered down to 10 items', searchStats.visibleItems === 10, 'visible=' + searchStats.visibleItems);

  // Click Select All while filtered
  await page.evaluate(function () {
    document.getElementById('select-all-checkbox').click();
  });
  await page.waitForTimeout(50);

  const filterSelectStats = await page.evaluate(function () {
    const allChecked = document.querySelectorAll('#review-list .review-item__checkbox input:checked');
    const visibleChecked = Array.from(allChecked).filter(cb => cb.closest('.review-item').style.display !== 'none');
    const hiddenChecked = Array.from(allChecked).filter(cb => cb.closest('.review-item').style.display === 'none');
    const barCount = document.getElementById('batch-count').textContent;
    const selAllChecked = document.getElementById('select-all-checkbox').checked;
    return {
      totalChecked: allChecked.length,
      visibleChecked: visibleChecked.length,
      hiddenChecked: hiddenChecked.length,
      barText: barCount,
      selAllChecked: selAllChecked
    };
  });

  check('S2 ONLY visible items are checked (10 items)', filterSelectStats.visibleChecked === 10, 'visibleChecked=' + filterSelectStats.visibleChecked);
  check('S3 Hidden items are NOT checked (0 hidden checked)', filterSelectStats.hiddenChecked === 0, 'hiddenChecked=' + filterSelectStats.hiddenChecked);
  check('S4 Batch bar reflects exactly 10 selected', filterSelectStats.barText === '10 selected', filterSelectStats.barText);
  check('S5 Select All checkbox remains checked for current search', filterSelectStats.selAllChecked === true);

  console.log('\n--- 4. Clear Search and verify Select All state ---');
  await page.fill('#review-search', '');
  await page.waitForTimeout(350); // debounce

  const clearedSearchStats = await page.evaluate(function () {
    const selAllChecked = document.getElementById('select-all-checkbox').checked;
    const barCount = document.getElementById('batch-count').textContent;
    return {
      selAllChecked: selAllChecked,
      barText: barCount
    };
  });

  check('C1 Select All unticked because only 10/100 visible items are checked', clearedSearchStats.selAllChecked === false);
  check('C2 Batch bar continues to show 10 selected', clearedSearchStats.barText === '10 selected', clearedSearchStats.barText);

  check('D1 no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));

  await browser.close();
  console.log(failures ? ('\n== FAILURES: ' + failures) : '\n== ALL PASS 🎉');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });

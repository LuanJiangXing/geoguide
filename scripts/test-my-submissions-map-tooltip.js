// Contract verification for /my-submissions map tooltip title jump & hover action bar
'use strict';

const { firefox } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3998;
const BASE = `http://127.0.0.1:${PORT}`;

let failures = 0;
function check(name, ok, detail) {
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL'), name + (detail === undefined ? '' : '  ' + JSON.stringify(detail)));
}

function servePublic(port) {
  const pub = path.join(__dirname, '..', 'public');
  const server = http.createServer((req, res) => {
    let reqPath = req.url.split('?')[0];
    if (reqPath === '/' || reqPath === '/my-submissions') reqPath = '/my-submissions.html';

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

const mockSubmissions = [
  {
    id: 101,
    name: 'Approved Park',
    country_id: 'south-africa',
    status: 'approved',
    is_hidden: 0,
    is_deleted: 0,
    geojson: { type: 'Feature', geometry: { type: 'Point', coordinates: [18.42, -33.92] } }
  },
  {
    id: 102,
    name: 'Pending Mountain',
    country_id: 'south-africa',
    status: 'pending',
    is_hidden: 0,
    is_deleted: 0,
    geojson: { type: 'Feature', geometry: { type: 'Point', coordinates: [18.45, -33.95] } }
  },
  {
    id: 103,
    name: 'Hidden Beach',
    country_id: 'south-africa',
    status: 'approved',
    is_hidden: 1,
    is_deleted: 0,
    geojson: { type: 'Feature', geometry: { type: 'Point', coordinates: [18.48, -33.98] } }
  },
  {
    id: 104,
    name: 'Trash Cave',
    country_id: 'south-africa',
    status: 'rejected',
    is_hidden: 0,
    is_deleted: 1,
    geojson: { type: 'Feature', geometry: { type: 'Point', coordinates: [18.50, -34.00] } }
  }
];

async function run() {
  const server = await servePublic(PORT);

  const browser = await firefox.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  // Short-circuit external networks (unpkg, flagcdn, OSM tiles)
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith(BASE) || u.startsWith('data:')) return r.continue();
    if (u.includes('leaflet.js')) {
      return r.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.L = {
            map: () => ({ setView: () => {}, on: () => {}, off: () => {}, invalidateSize: () => {}, fitBounds: () => {}, once: () => {}, remove: () => {} }),
            tileLayer: () => ({ addTo: () => {} }),
            layerGroup: () => ({ addTo: () => {}, clearLayers: () => {}, addLayer: () => {} }),
            geoJSON: () => ({ addTo: () => {}, bindTooltip: () => {}, off: () => {}, on: () => {}, getBounds: () => ({ isValid: () => false }) }),
            latLngBounds: () => ({ extend: () => {}, isValid: () => false }),
            divIcon: () => ({}),
            marker: () => ({})
          };
        `
      });
    }
    return r.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });

  // Mock API endpoints
  await ctx.route(/\/api\/auth/, (r) => {
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: { id: 1, email: 'tester@example.com', role: 'admin' } })
    });
  });

  await ctx.route(/\/api\/countries/, (r) => {
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        countries: [
          { id: 'south-africa', name: 'South Africa', flag: 'za' },
          { id: 'france', name: 'France', flag: 'fr' }
        ]
      })
    });
  });

  await ctx.route(/\/api\/user-submissions/, (r) => {
    const u = new URL(r.request().url());
    const action = u.searchParams.get('action');
    if (action === 'map') {
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ submissions: mockSubmissions })
      });
    }
    if (action === 'countries') {
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ countries: ['south-africa'] })
      });
    }
    return r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ submissions: [], total: 0, page: 1, pageSize: 18 })
    });
  });

  const page = await ctx.newPage();
  await page.goto(`${BASE}/my-submissions.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#controls-wrap', { state: 'visible' });

  // Evaluate the tooltip rendering in page context for all 4 submission states
  const tooltipsData = await page.evaluate((subs) => {
    return subs.map((s) => {
      const bucket = window.submissionBucket ? window.submissionBucket(s) : null;
      const mockLayer = {
        _mapCloseTimer: null,
        closeTooltip: function() {}
      };
      const tipNode = window.buildMapTooltip(s, bucket, mockLayer);

      const titleA = tipNode.querySelector('.my-map-tooltip__head a');
      const titleStrong = tipNode.querySelector('.my-map-tooltip__head strong');
      const moreBtn = tipNode.querySelector('.my-map-tooltip__more');
      const menu = tipNode.querySelector('.my-map-tooltip__menu');
      const actionsContainer = tipNode.querySelector('.my-map-tooltip__actions');
      const actionBtns = actionsContainer ? Array.from(actionsContainer.querySelectorAll('.my-map-tooltip__action-btn')) : [];

      return {
        id: s.id,
        bucketKey: bucket.key,
        hasTitleLink: !!titleA,
        titleLinkHref: titleA ? titleA.getAttribute('href') : null,
        titleLinkText: titleA ? titleA.textContent : null,
        titleLinkTitle: titleA ? titleA.getAttribute('title') : null,
        titleStrongText: titleStrong ? titleStrong.textContent : null,
        titleStrongTitle: titleStrong ? titleStrong.getAttribute('title') : null,
        hasMoreBtn: !!moreBtn,
        hasMenu: !!menu,
        hasActionsContainer: !!actionsContainer,
        actionKinds: actionBtns.map(b => {
          const match = b.className.match(/my-map-tooltip__action-btn--([a-z-]+)/);
          return match ? match[1] : '';
        }),
        actionAriaLabels: actionBtns.map(b => b.getAttribute('aria-label')),
        actionTitles: actionBtns.map(b => b.getAttribute('title')),
        actionSvgCount: actionBtns.filter(b => !!b.querySelector('svg')).length
      };
    });
  }, mockSubmissions);

  console.log('--- 1) Approved Tooltip ---');
  const appTip = tooltipsData.find(t => t.id === 101);
  check('Approved title is an anchor link', appTip.hasTitleLink === true);
  check('Approved link href is /explore?country=south-africa&region=101', appTip.titleLinkHref === '/explore?country=south-africa&region=101');
  check('Approved link includes accessible suffix', appTip.titleLinkText.includes('— view on Explore'));
  check('Approved link has title set to name', appTip.titleLinkTitle === 'Approved Park');
  check('Old more button (⋯) is removed', appTip.hasMoreBtn === false);
  check('Old dropdown menu is removed', appTip.hasMenu === false);
  check('Row 3 actions container exists', appTip.hasActionsContainer === true);
  check('Approved action buttons are [edit, share, hide, delete]',
    JSON.stringify(appTip.actionKinds) === JSON.stringify(['edit', 'share', 'hide', 'delete']),
    appTip.actionKinds
  );
  check('All action buttons have SVGs', appTip.actionSvgCount === 4);
  check('All action buttons have aria-label and title',
    appTip.actionAriaLabels.every(l => l && l.length > 0) && appTip.actionTitles.every(t => t && t.length > 0)
  );

  console.log('--- 2) Pending Tooltip ---');
  const penTip = tooltipsData.find(t => t.id === 102);
  check('Pending title is NOT a link', penTip.hasTitleLink === false);
  check('Pending title is <strong>', penTip.titleStrongText === 'Pending Mountain');
  check('Pending title attribute explains reason', penTip.titleStrongTitle === 'Not on Explore yet — pending review');
  check('Pending action buttons are [edit, hide, delete]',
    JSON.stringify(penTip.actionKinds) === JSON.stringify(['edit', 'hide', 'delete']),
    penTip.actionKinds
  );

  console.log('--- 3) Hidden Tooltip ---');
  const hidTip = tooltipsData.find(t => t.id === 103);
  check('Hidden title is NOT a link', hidTip.hasTitleLink === false);
  check('Hidden title attribute explains reason', hidTip.titleStrongTitle === 'Not on Explore — hidden submissions are private');
  check('Hidden action buttons are [edit, unhide, delete]',
    JSON.stringify(hidTip.actionKinds) === JSON.stringify(['edit', 'unhide', 'delete']),
    hidTip.actionKinds
  );

  console.log('--- 4) Trash Tooltip ---');
  const traTip = tooltipsData.find(t => t.id === 104);
  check('Trash title is NOT a link', traTip.hasTitleLink === false);
  check('Trash title attribute explains reason', traTip.titleStrongTitle === 'Not on Explore — this submission is in Trash');
  check('Trash action buttons are [restore]',
    JSON.stringify(traTip.actionKinds) === JSON.stringify(['restore']),
    traTip.actionKinds
  );

  console.log('--- 5) Interactive behavior and CSS styling ---');
  const styles = await page.evaluate(() => {
    const tip = document.createElement('div');
    tip.className = 'leaflet-tooltip my-map-tooltip';
    tip.innerHTML = `
      <div class="my-map-tooltip__inner">
        <div class="my-map-tooltip__head">
          <a class="my-map-tooltip__title-link" href="#">Test Link</a>
        </div>
        <div class="my-map-tooltip__actions">
          <button class="my-map-tooltip__action-btn my-map-tooltip__action-btn--edit"><svg></svg></button>
        </div>
      </div>
    `;
    document.body.appendChild(tip);
    const link = tip.querySelector('.my-map-tooltip__title-link');
    const btn = tip.querySelector('.my-map-tooltip__action-btn');
    const csLink = getComputedStyle(link);
    const csBtn = getComputedStyle(btn);
    const result = {
      linkTextDecoration: csLink.textDecorationLine,
      linkCursor: csLink.cursor,
      btnWidth: Math.round(parseFloat(csBtn.width)),
      btnHeight: Math.round(parseFloat(csBtn.height)),
      btnCursor: csBtn.cursor
    };
    tip.remove();
    return result;
  });

  check('Link cursor is pointer', styles.linkCursor === 'pointer');
  check('Action button dimensions are 28x28', styles.btnWidth === 28 && styles.btnHeight === 28, [styles.btnWidth, styles.btnHeight]);
  check('Action button cursor is pointer', styles.btnCursor === 'pointer');

  await browser.close();
  server.close();

  if (failures > 0) {
    console.error(`\n== FAILURES: ${failures}`);
    process.exit(1);
  } else {
    console.log('\n== ALL PASS');
    process.exit(0);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

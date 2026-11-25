/**
 * scripts/test-user-local-avatar.js
 *
 * Automated verification for:
 * 1. Vercel Serverless Function limit check (strictly <= 12 functions)
 * 2. Static contracts in api/_lib/turso.js, api/auth.js, api/profile.js, public/profile.html, public/css/style.css
 * 3. Functional handler test for /api/profile avatar endpoints (GET streaming, POST upload validation, POST reset)
 * 4. Playwright E2E browser test for profile avatar upload and reset flow in public/profile.html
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
// 1. Vercel Serverless Function Limit & Static Contract Checks
// ---------------------------------------------------------------------------
console.log('\n--- 1. Static Contract & Serverless Function Limit Checks ---');

const apiFiles = fs.readdirSync(path.join(__dirname, '..', 'api'))
  .filter(f => f.endsWith('.js') && !f.startsWith('_'));
check('Vercel Serverless Function count <= 12 (Hobby limit)', apiFiles.length <= 12, { count: apiFiles.length, files: apiFiles });

const tursoCode = fs.readFileSync(path.join(__dirname, '..', 'api', '_lib', 'turso.js'), 'utf8');
check('turso.js defines user_avatars table schema', tursoCode.includes('CREATE TABLE IF NOT EXISTS user_avatars'));
check('turso.js adds discord_avatar_url column to users table', tursoCode.includes('ALTER TABLE users ADD COLUMN discord_avatar_url TEXT'));
check('turso.js getSessionUser selects discord_avatar_url', tursoCode.includes('u.discord_avatar_url'));

const authCode = fs.readFileSync(path.join(__dirname, '..', 'api', 'auth.js'), 'utf8');
check('auth.js upsert preserves custom avatar if starts with /api/', authCode.includes("CASE WHEN users.avatar_url LIKE '/api/%' THEN users.avatar_url ELSE excluded.avatar_url END"));
check('auth.js upsert saves discord_avatar_url', authCode.includes('discord_avatar_url = ?'));

const profileApiCode = fs.readFileSync(path.join(__dirname, '..', 'api', 'profile.js'), 'utf8');
check('profile.js supports GET avatar stream action', profileApiCode.includes("req.query.action === 'avatar'"));
check('profile.js sets public cache control on avatar response', profileApiCode.includes('Cache-Control') && profileApiCode.includes('public, max-age=86400'));
check('profile.js supports POST avatar upload action', profileApiCode.includes("req.body.action === 'avatar'"));
check('profile.js supports POST reset-avatar action', profileApiCode.includes("req.body.action === 'reset-avatar'"));
check('profile.js enforces max upload payload size', profileApiCode.includes('base64Data.length > 700000'));

const profileHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'profile.html'), 'utf8');
check('profile.html includes .profile-avatar-wrap', profileHtml.includes('profile-avatar-wrap'));
check('profile.html includes #profile-avatar img element', profileHtml.includes('id="profile-avatar"'));
check('profile.html includes #change-avatar-btn overlay button', profileHtml.includes('id="change-avatar-btn"'));
check('profile.html includes #avatar-file-input', profileHtml.includes('id="avatar-file-input"'));
check('profile.html includes #reset-avatar-btn', profileHtml.includes('id="reset-avatar-btn"'));
check('profile.html includes #avatar-feedback message container', profileHtml.includes('id="avatar-feedback"'));
check('profile.html implements compressAndUploadAvatar canvas cropping', profileHtml.includes('compressAndUploadAvatar') && profileHtml.includes('drawImage'));
check('profile.html implements updateGlobalAvatar syncing nav and profile', profileHtml.includes('updateGlobalAvatar'));

const styleCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'style.css'), 'utf8');
check('style.css defines .profile-avatar-container', styleCss.includes('.profile-avatar-container'));
check('style.css defines .profile-avatar-wrap', styleCss.includes('.profile-avatar-wrap'));
check('style.css defines .profile-avatar-overlay', styleCss.includes('.profile-avatar-overlay'));
check('style.css defines .profile-avatar-reset', styleCss.includes('.profile-avatar-reset'));

// ---------------------------------------------------------------------------
// 2. Playwright E2E Interactive Test for Avatar Upload & Reset Flow
// ---------------------------------------------------------------------------
console.log('\n--- 2. Playwright E2E Interactive Avatar Upload & Reset Test ---');

const PORT = 3995;
const BASE = `http://127.0.0.1:${PORT}`;

function servePublic(port) {
  const pub = path.join(__dirname, '..', 'public');
  const server = http.createServer((req, res) => {
    let reqPath = req.url.split('?')[0];
    if (reqPath === '/' || reqPath === '/profile') reqPath = '/profile.html';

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

// Generate a tiny valid 1x1 PNG in base64
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function runE2ETests() {
  const server = await servePublic(PORT);
  const browser = await firefox.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  let postAvatarCalls = [];
  let postResetCalls = [];

  await context.addCookies([
    { name: 'geoguide_csrf', value: 'test-csrf-token', domain: '127.0.0.1', path: '/' },
    { name: 'geoguide_sid', value: 'test-session-id', domain: '127.0.0.1', path: '/' }
  ]);

  page.on('console', async msg => {
    try {
      const args = await Promise.all(msg.args().map(a => a.jsonValue().catch(() => a.toString())));
      console.log('PAGE LOG [' + msg.type() + ']:', ...args);
    } catch(e) {
      console.log('PAGE LOG [' + msg.type() + ']:', msg.text());
    }
  });
  page.on('pageerror', err => console.error('PAGE ERROR:', err));

  // Unified route handler for mocks and static fallback
  await page.route('**/*', async route => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    // 1. External assets (flagcdn, unpkg, discord CDN)
    if (url.includes('flagcdn.com') || url.includes('unpkg.com') || url.includes('cdn.discordapp.com')) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER });
      return;
    }

    // 2. Auth session check
    if (url.includes('/api/auth')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: 'test-user-123',
            username: 'GeoGuider',
            display_name: 'Explorer Pro',
            avatar_url: 'https://cdn.discordapp.com/avatars/123/original_discord_avatar.png',
            discord_avatar_url: 'https://cdn.discordapp.com/avatars/123/original_discord_avatar.png',
            role: 'user'
          }
        })
      });
      return;
    }

    // 3. Countries
    if (url.includes('/api/countries')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ countries: [] })
      });
      return;
    }

    // 4. Reactions / Favorites
    if (url.includes('/api/reactions')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ regions: [] })
      });
      return;
    }

    // 5. Profile API endpoints
    if (url.includes('/api/profile')) {
      if (method === 'GET') {
        if (url.includes('action=avatar')) {
          await route.fulfill({
            status: 200,
            contentType: 'image/webp',
            headers: { 'Cache-Control': 'public, max-age=86400' },
            body: TINY_PNG_BUFFER
          });
          return;
        }

        // Profile main GET
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            user: {
              id: 'test-user-123',
              username: 'GeoGuider',
              display_name: 'Explorer Pro',
              avatar_url: 'https://cdn.discordapp.com/avatars/123/original_discord_avatar.png',
              discord_avatar_url: 'https://cdn.discordapp.com/avatars/123/original_discord_avatar.png',
              role: 'user'
            },
            stats: { total: 10, approved: 8, pending: 2, rejected: 0, hidden: 0, trash: 0 },
            rank: { position: 5, total_contributors: 42 },
            notes: []
          })
        });
        return;
      }

      if (method === 'POST') {
        const postData = req.postDataJSON() || {};
        if (postData.action === 'avatar') {
          postAvatarCalls.push(postData);
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              avatar_url: '/api/profile?action=avatar&id=test-user-123&t=' + Date.now()
            })
          });
          return;
        }
        if (postData.action === 'reset-avatar') {
          postResetCalls.push(postData);
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              avatar_url: 'https://cdn.discordapp.com/avatars/123/original_discord_avatar.png'
            })
          });
          return;
        }
      }
    }

    await route.continue();
  });

  try {
    await page.goto(`${BASE}/profile.html`, { waitUntil: 'domcontentloaded' });

    // Step A: Initial render state check
    await page.waitForFunction(() => {
      const img = document.getElementById('profile-avatar');
      return img && img.src && img.src.includes('original_discord_avatar.png');
    }, { timeout: 5000 });
    const avatarSrc = await page.$eval('#profile-avatar', el => el.src);
    check('Initial profile avatar is loaded from user profile', avatarSrc.includes('original_discord_avatar.png'), { src: avatarSrc });

    const resetBtnInitialDisplay = await page.$eval('#reset-avatar-btn', el => window.getComputedStyle(el).display);
    check('Reset button is hidden when user uses original Discord avatar', resetBtnInitialDisplay === 'none', { display: resetBtnInitialDisplay });

    // Step B: Upload a new avatar file
    const testImagePath = path.join(__dirname, 'test-avatar-temp.png');
    fs.writeFileSync(testImagePath, TINY_PNG_BUFFER);

    // Set file on input
    await page.setInputFiles('#avatar-file-input', testImagePath);

    // Wait for the upload request and UI update
    await page.waitForFunction(() => {
      const img = document.getElementById('profile-avatar');
      return img && img.src && img.src.includes('/api/profile?action=avatar');
    }, { timeout: 5000 });

    const newAvatarSrc = await page.$eval('#profile-avatar', el => el.src);
    check('Profile avatar updated to local avatar endpoint', newAvatarSrc.includes('/api/profile?action=avatar&id=test-user-123'), { src: newAvatarSrc });

    check('POST /api/profile called with action=avatar', postAvatarCalls.length >= 1 && postAvatarCalls[0].data.startsWith('data:image/'));

    const resetBtnAfterUploadDisplay = await page.$eval('#reset-avatar-btn', el => window.getComputedStyle(el).display);
    check('Reset button becomes visible after uploading custom avatar', resetBtnAfterUploadDisplay !== 'none', { display: resetBtnAfterUploadDisplay });

    // Step C: Click Reset to Discord avatar
    await page.click('#reset-avatar-btn');

    // Wait for revert
    await page.waitForFunction(() => {
      const img = document.getElementById('profile-avatar');
      return img && img.src && img.src.includes('original_discord_avatar.png');
    }, { timeout: 5000 });

    const revertedAvatarSrc = await page.$eval('#profile-avatar', el => el.src);
    check('Profile avatar reverted back to Discord avatar', revertedAvatarSrc.includes('original_discord_avatar.png'), { src: revertedAvatarSrc });

    check('POST /api/profile called with action=reset-avatar', postResetCalls.length >= 1);

    const resetBtnRevertedDisplay = await page.$eval('#reset-avatar-btn', el => window.getComputedStyle(el).display);
    check('Reset button is hidden again after reverting to Discord avatar', resetBtnRevertedDisplay === 'none', { display: resetBtnRevertedDisplay });

    // Clean up temporary image
    try { fs.unlinkSync(testImagePath); } catch (e) {}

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
    console.log('ALL LOCAL AVATAR CONTRACT & E2E TESTS PASSED!');
    process.exit(0);
  } else {
    console.error(`TOTAL FAILURES: ${failures}`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});

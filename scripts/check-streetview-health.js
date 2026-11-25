#!/usr/bin/env node
'use strict';

/**
 * scripts/check-streetview-health.js
 *
 * Daily health check & repair script for Google Street View panoramas in GeoGuide.
 *
 * Detects whether historical pano IDs stored in the database have been deleted,
 * unlisted, or expired by Google (which causes Embed API to fail with "No Street View available").
 *
 * Usage:
 *   node scripts/check-streetview-health.js                  # Dry run / report only
 *   node scripts/check-streetview-health.js --apply          # Auto-remove broken panos (fall back to coords)
 *   node scripts/check-streetview-health.js --country montenegro  # Check specific country
 *   node scripts/check-streetview-health.js --limit 10       # Check first N records
 *   node scripts/check-streetview-health.js --key <API_KEY>  # Provide Google API key explicitly
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Load environment variables (.env.local or .env.production)
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  content.split('\n').forEach(line => {
    const idx = line.indexOf('=');
    if (idx > 0 && !line.startsWith('#')) {
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key] || process.env[key] === '""' || process.env[key] === "''") {
        process.env[key] = val;
      }
    }
  });
}

loadEnvFile(path.join(__dirname, '..', '.env.local'));
loadEnvFile(path.join(__dirname, '..', '.env.production'));

const { tursoFetch, normalizeStreetview } = require('../api/_lib/turso.js');

// Parse CLI args
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const COUNTRY_IDX = args.indexOf('--country');
const TARGET_COUNTRY = COUNTRY_IDX > -1 ? args[COUNTRY_IDX + 1] : null;
const LIMIT_IDX = args.indexOf('--limit');
const LIMIT = LIMIT_IDX > -1 ? parseInt(args[LIMIT_IDX + 1], 10) || 0 : 0;
const KEY_IDX = args.indexOf('--key');
const API_KEY = (KEY_IDX > -1 ? args[KEY_IDX + 1] : null) || process.env.GOOGLE_MAPS_API_KEY || '';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Query Google Maps Street View Metadata API for a panorama ID.
 * Uses curl to seamlessly respect local proxy settings (http_proxy/https_proxy) on dev environments.
 */
function checkPanoMetadata(panoId, key) {
  const url = `https://maps.googleapis.com/maps/api/streetview/metadata?pano=${encodeURIComponent(panoId)}&key=${encodeURIComponent(key)}`;
  try {
    const out = execFileSync(
      'curl',
      ['-sL', '--max-time', '10', url],
      { encoding: 'utf8', timeout: 15000 }
    );
    return JSON.parse(out);
  } catch (err) {
    return { status: 'ERROR', message: err.message };
  }
}

async function main() {
  console.log('=== GeoGuide Street View Health Check ===');
  console.log(`Mode: ${APPLY ? 'APPLY (will repair broken panos in DB)' : 'CHECK (dry-run report only)'}`);
  if (TARGET_COUNTRY) console.log(`Country Filter: ${TARGET_COUNTRY}`);
  if (LIMIT) console.log(`Limit: ${LIMIT}`);

  if (!API_KEY) {
    console.error('\n[ERROR] Google Maps API Key is required to check Street View metadata.');
    console.error('Please specify --key <API_KEY> or set GOOGLE_MAPS_API_KEY in .env.local / .env.production.');
    process.exit(1);
  }

  // 1. Fetch submissions from Turso
  let sql = 'SELECT id, name, country_id, streetview FROM submissions WHERE is_deleted = 0';
  const params = [];
  if (TARGET_COUNTRY) {
    sql += ' AND country_id = ?';
    params.push(TARGET_COUNTRY);
  }
  sql += ' ORDER BY created_at DESC';

  const res = await tursoFetch(sql, params);
  let rows = res.rows || [];
  if (LIMIT > 0) {
    rows = rows.slice(0, LIMIT);
  }

  console.log(`Fetched ${rows.length} submissions to inspect.\n`);

  let checkedPanos = 0;
  let okPanos = 0;
  let brokenPanos = [];
  let updatedSubmissions = 0;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const id = row[0].value;
    const name = row[1].value;
    const country = row[2].value;
    const svRaw = row[3].value;

    const streetviews = normalizeStreetview(svRaw);
    let submissionNeedsUpdate = false;
    let modifiedSv = false;

    for (let i = 0; i < streetviews.length; i++) {
      const sv = streetviews[i];
      if (!sv || !sv.pano) continue;

      checkedPanos++;
      const panoId = sv.pano;

      const meta = checkPanoMetadata(panoId, API_KEY);

      if (meta.status === 'OK') {
        okPanos++;
      } else if (meta.status === 'ZERO_RESULTS' || meta.status === 'INVALID_REQUEST' || meta.status === 'NOT_FOUND') {
        console.warn(`[BROKEN PANO] Submission: "${name}" (${id}) | Country: ${country} | Pano: ${panoId}`);
        brokenPanos.push({
          submissionId: id,
          submissionName: name,
          country: country,
          panoIndex: i,
          panoId: panoId,
          coords: `${sv.lat},${sv.lng}`,
          status: meta.status
        });

        if (APPLY) {
          // Remove the stale pano so it gracefully falls back to location coordinates
          delete sv.pano;
          modifiedSv = true;
          submissionNeedsUpdate = true;
        }
      } else {
        console.warn(`[API WARNING] Submission: "${name}" | Pano: ${panoId} | Status: ${meta.status} ${meta.error_message || ''}`);
        if (meta.status === 'REQUEST_DENIED' || meta.status === 'OVER_QUERY_LIMIT') {
          console.error(`Stopping due to API error: ${meta.status}`);
          process.exit(2);
        }
      }

      // Small delay between API calls to avoid bursting
      await sleep(50);
    }

    if (APPLY && submissionNeedsUpdate && modifiedSv) {
      await tursoFetch(
        'UPDATE submissions SET streetview = ? WHERE id = ?',
        [JSON.stringify(streetviews), id]
      );
      updatedSubmissions++;
      console.log(`[REPAIRED] Cleaned broken pano for "${name}" (${id})`);
    }
  }

  console.log('\n================ Summary ================');
  console.log(`Total panos checked: ${checkedPanos}`);
  console.log(`Healthy panos (OK):  ${okPanos}`);
  console.log(`Broken panos:        ${brokenPanos.length}`);
  if (APPLY) {
    console.log(`Submissions updated: ${updatedSubmissions}`);
  }

  if (brokenPanos.length > 0 && !APPLY) {
    console.log('\nTo auto-repair these broken panos (fallback to coordinates), run:');
    console.log(`  node scripts/check-streetview-health.js --apply ${TARGET_COUNTRY ? '--country ' + TARGET_COUNTRY : ''}`);
  }
  console.log('=========================================\n');

  if (brokenPanos.length > 0) {
    process.exitCode = 1; // Non-zero exit code indicates issues found (useful for CI/cron alerts)
  }
}

main().catch(err => {
  console.error('[FATAL ERROR]', err);
  process.exit(1);
});

'use strict';

const fs = require('fs');
const path = require('path');

let _catalog = null;

function loadCountryCatalog() {
  if (_catalog) return _catalog;
  const catalogPath = path.join(__dirname, '..', '..', 'public', 'data', 'country-prefill.json');
  try {
    _catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  } catch (e) {
    console.error('Failed to load country-prefill.json:', e.message);
    _catalog = { _aka: {} };
  }
  return _catalog;
}

/**
 * Resolve a slug against country-prefill.json (including _aka aliases).
 * Returns { id, name, flag, sw, ne } or null.
 */
function getCatalogEntry(rawId) {
  if (!rawId || typeof rawId !== 'string') return null;
  const key = rawId.trim().toLowerCase();
  if (!key || key === '_aka') return null;
  const catalog = loadCountryCatalog();
  const aka = (catalog && catalog._aka) || {};
  const canonical = catalog[key] ? key : (aka[key] && catalog[aka[key]] ? aka[key] : null);
  if (!canonical) return null;
  const c = catalog[canonical];
  return {
    id: canonical,
    name: c.name,
    flag: c.flag,
    sw: c.sw,
    ne: c.ne
  };
}

/**
 * Find any reverse alias in _aka that points to canonicalId (e.g. turkiye -> turkey).
 */
function getAliasesFor(canonicalId) {
  const catalog = loadCountryCatalog();
  const aka = (catalog && catalog._aka) || {};
  const out = [];
  Object.keys(aka).forEach(function(alias) {
    if (aka[alias] === canonicalId) out.push(alias);
  });
  return out;
}

/**
 * Validate and normalize a country_id for submission.
 * Priority:
 *   1. Exact match in live `countries` table (even if inactive).
 *   2. Match in country-prefill.json (or _aka alias), preferring any existing DB row
 *      whose id is the canonical slug or an alias (e.g. legacy `turkey` over `turkiye`).
 * Returns { valid: boolean, id?: string, inDb?: boolean, entry?: object }.
 */
async function resolveCountryId(rawId, tursoFetch) {
  if (!rawId || typeof rawId !== 'string') return { valid: false };
  const clean = rawId.trim().toLowerCase();
  if (!clean || clean.length > 60) return { valid: false };

  const exactDb = await tursoFetch('SELECT id FROM countries WHERE id = ?', [clean]);
  if (exactDb && exactDb.rows && exactDb.rows.length > 0) {
    return { valid: true, id: exactDb.rows[0][0].value, inDb: true };
  }

  const entry = getCatalogEntry(clean);
  if (!entry) return { valid: false };

  // Check if canonical id or any alias already exists in DB (avoids turkey vs turkiye duplicates)
  const candidates = [entry.id].concat(getAliasesFor(entry.id));
  const placeholders = candidates.map(function() { return '?'; }).join(',');
  const existingDb = await tursoFetch(
    'SELECT id FROM countries WHERE id IN (' + placeholders + ') LIMIT 1',
    candidates
  );
  if (existingDb && existingDb.rows && existingDb.rows.length > 0) {
    return { valid: true, id: existingDb.rows[0][0].value, inDb: true, entry: entry };
  }

  return { valid: true, id: entry.id, inDb: false, entry: entry };
}

/**
 * Ensure country_id exists in `countries` table with active = 1.
 * Called when a submission becomes `approved` (admin approve, batch approve,
 * inline edit approve, or trusted user direct publish).
 */
async function ensureCountryActive(rawId, tursoFetch) {
  if (!rawId || typeof rawId !== 'string') return { activated: false };
  const clean = rawId.trim().toLowerCase();
  if (!clean) return { activated: false };

  const existing = await tursoFetch('SELECT id, active FROM countries WHERE id = ?', [clean]);
  if (existing && existing.rows && existing.rows.length > 0) {
    const dbId = existing.rows[0][0].value;
    const isActive = parseInt(existing.rows[0][1].value, 10) === 1;
    if (!isActive) {
      await tursoFetch('UPDATE countries SET active = 1 WHERE id = ?', [dbId]);
      return { activated: true, created: false, id: dbId };
    }
    return { activated: false, created: false, id: dbId };
  }

  const entry = getCatalogEntry(clean);
  if (!entry) return { activated: false };

  const maxRes = await tursoFetch('SELECT COALESCE(MAX(sort_order), -1) + 1 FROM countries', []);
  const nextOrder = (maxRes && maxRes.rows && maxRes.rows[0] && maxRes.rows[0][0].value != null)
    ? parseInt(maxRes.rows[0][0].value, 10)
    : 999;

  await tursoFetch(
    'INSERT OR IGNORE INTO countries (id, name, flag, bounds_sw, bounds_ne, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [entry.id, entry.name, entry.flag, JSON.stringify(entry.sw), JSON.stringify(entry.ne), String(nextOrder)]
  );
  return { activated: true, created: true, id: entry.id };
}

module.exports = {
  loadCountryCatalog,
  getCatalogEntry,
  resolveCountryId,
  ensureCountryActive
};

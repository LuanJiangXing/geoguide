const { tursoFetch, tursoBatch, ensureSchema, getSessionUser, checkCsrf, checkRateLimit, checkAdminPassword, checkAdmin, uuid, cleanupTrash } = require('./_lib/turso.js');

var BASE_COUNTRIES = [
  { id: 'south-africa',  name: 'South Africa',  flag: 'za',    bounds_sw: [-34.5, 17.0],   bounds_ne: [-22.5, 32.5],   sort_order: 0 },
  { id: 'paraguay',      name: 'Paraguay',       flag: 'py',    bounds_sw: [-27.6, -62.6],  bounds_ne: [-19.3, -54.3],  sort_order: 1 },
  { id: 'canada',        name: 'Canada',         flag: 'ca',    bounds_sw: [36.0, -142.0],  bounds_ne: [73.0, -50.0],   sort_order: 2 },
  { id: 'united-states', name: 'United States',  flag: 'us',    bounds_sw: [24.5, -125.0],  bounds_ne: [49.5, -66.9],   sort_order: 3 },
  { id: 'hawaii',        name: 'Hawaii',         flag: 'us-hi', bounds_sw: [18.5, -160.5],  bounds_ne: [22.5, -154.5],  sort_order: 4 },
  { id: 'turkey',        name: 'Turkey',         flag: 'tr',    bounds_sw: [36.0, 26.0],    bounds_ne: [42.0, 45.0],    sort_order: 5 }
];

module.exports = async function handler(req, res) {
  try {

    await ensureSchema();
    // Trash cleanup is a maintenance DELETE — skip on GET to keep reads fast.
    if (req.method !== 'GET') await cleanupTrash();

    if (req.method === 'GET') {
      var isAdmin = !!(req.query && req.query.admin);
      var whereClause = isAdmin ? '1=1' : "c.active = 1";

      var isSuperAdmin = false;
      if (isAdmin) {
        var adminCheck = await checkAdmin(req);
        if (!adminCheck) {
          return res.status(401).json({ error: 'Admin access required' });
        }
        var superAdminDiscordId = (process.env.super_admin_discord_id || '').trim();
        var actorResult = await tursoFetch("SELECT discord_id FROM users WHERE id = ?", [adminCheck.id]);
        var actorDiscordId = (actorResult.rows[0] && actorResult.rows[0][0].value) || '';
        isSuperAdmin = !!(superAdminDiscordId && actorDiscordId === superAdminDiscordId);
      }

      // Automatically order countries by approved meta count (desc), then newest approved
      // submission timestamp (desc), then alphabetical name (asc). Single grouped scan of
      // approved submissions keeps both public and admin reads fast and always in sync.
      var selectSql =
        "SELECT c.id, c.name, c.flag, c.bounds_sw, c.bounds_ne, c.active, " +
        "COALESCE(s.region_count, 0) AS region_count, " +
        "COALESCE(s.latest_submission_at, '') AS latest_submission_at " +
        "FROM countries c " +
        "LEFT JOIN (" +
        "  SELECT country_id, COUNT(*) AS region_count, " +
        "         MAX(REPLACE(COALESCE(NULLIF(created_at, ''), reviewed_at, ''), ' ', 'T')) AS latest_submission_at " +
        "  FROM submissions " +
        "  WHERE status = 'approved' AND is_deleted = 0 AND is_hidden = 0 " +
        "  GROUP BY country_id" +
        ") s ON s.country_id = c.id " +
        "WHERE " + whereClause + " " +
        "ORDER BY region_count DESC, latest_submission_at DESC, c.name ASC";

      var result = await tursoFetch(selectSql, []);

      // Auto-seed if table is empty (survives even if setup hasn't been run)
      if (result.rows.length === 0) {
        for (var ci = 0; ci < BASE_COUNTRIES.length; ci++) {
          var c = BASE_COUNTRIES[ci];
          await tursoFetch(
            "INSERT OR IGNORE INTO countries (id, name, flag, bounds_sw, bounds_ne, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, ?)",
            [c.id, c.name, c.flag, JSON.stringify(c.bounds_sw), JSON.stringify(c.bounds_ne), String(c.sort_order)]
          );
        }
        // Re-query after seeding
        result = await tursoFetch(selectSql, []);
      }

      var countries = result.rows.map(function(row, idx) {
        return {
          id: row[0].value,
          name: row[1].value,
          flag: row[2].value,
          bounds_sw: JSON.parse(row[3].value),
          bounds_ne: JSON.parse(row[4].value),
          active: parseInt(row[5].value) === 1,
          sort_order: idx,
          region_count: parseInt(row[6].value) || 0
        };
      });

      var response = { countries: countries };
      if (isAdmin) {
        response.is_super_admin = isSuperAdmin;
      }

      // Countries change rarely — let Vercel's CDN cache the public GET response.
      // 60s freshness + stale-while-revalidate keeps the homepage's first batch fast
      // while still picking up admin edits within a minute.
      if (!isAdmin) {
        res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      }
      return res.status(200).json(response);
    }

    // All mutating methods require admin
    var adminUser = await checkAdmin(req);
    if (!adminUser) {
      return res.status(401).json({ error: 'Admin access required' });
    }

    if (req.method === 'POST') {
      if (!checkCsrf(req)) return res.status(403).json({ error: 'Invalid CSRF token' });
      if (await checkRateLimit('country_edits', 'user_id', adminUser.id, 'created_at', 20, 1, true)) return res.status(429).json({ error: 'Too many country edits. Slow down.' });

      var body = req.body;
      var id = (body.id || '').trim();
      var name = (body.name || '').trim();
      var flag = (body.flag || '').trim();
      var bounds_sw = body.bounds_sw;
      var bounds_ne = body.bounds_ne;
      var active = (body.active === false || body.active === 'false' || body.active === '0') ? 0 : 1;
      var sort_order = (body.sort_order !== undefined && body.sort_order !== '')
        ? (parseInt(body.sort_order) || 0)
        : null;

      if (!id || !name || !bounds_sw || !bounds_ne) {
        return res.status(400).json({ error: 'Missing required fields: id, name, bounds_sw, bounds_ne' });
      }
      if (id.length > 50 || name.length > 100) {
        return res.status(400).json({ error: 'id or name too long' });
      }
      if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(id)) {
        return res.status(400).json({ error: 'id must be a URL-safe slug (lowercase letters, numbers, hyphens)' });
      }
      if (!Array.isArray(bounds_sw) || bounds_sw.length !== 2 || !Array.isArray(bounds_ne) || bounds_ne.length !== 2) {
        return res.status(400).json({ error: 'bounds_sw and bounds_ne must be [lat, lng] arrays' });
      }

      // Check for duplicate id
      var existing = await tursoFetch("SELECT id FROM countries WHERE id = ?", [id]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: 'Country ID already exists' });
      }

      // Append to the end when no explicit sort_order is given, instead of
      // defaulting to 0 (which collides with the current first country and
      // drops the new country into the second slot).
      if (sort_order === null) {
        var maxResult = await tursoFetch("SELECT COALESCE(MAX(sort_order), 0) as m FROM countries", []);
        sort_order = (parseInt(maxResult.rows[0][0].value) || 0) + 1;
      }

      await tursoFetch(
        "INSERT INTO countries (id, name, flag, bounds_sw, bounds_ne, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, name, flag, JSON.stringify(bounds_sw), JSON.stringify(bounds_ne), String(active), String(sort_order)]
      );

      return res.status(200).json({ success: true });
    }

    if (req.method === 'PATCH') {
      if (!checkCsrf(req)) return res.status(403).json({ error: 'Invalid CSRF token' });
      if (await checkRateLimit('country_edits', 'user_id', adminUser.id, 'created_at', 20, 1, true)) return res.status(429).json({ error: 'Too many country edits. Slow down.' });

      var patchId = (req.body.id || '').trim();
      if (!patchId) return res.status(400).json({ error: 'Missing id' });

      // Fetch existing
      var existing = await tursoFetch("SELECT * FROM countries WHERE id = ?", [patchId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: 'Country not found' });
      }
      var row = existing.rows[0];

      // Map column index to value — SELECT * returns: id(0), name(1), flag(2), bounds_sw(3), bounds_ne(4), active(5), sort_order(6)
      var cur = {
        name: row[1].value,
        flag: row[2].value,
        bounds_sw: row[3].value,
        bounds_ne: row[4].value,
        active: parseInt(row[5].value),
        sort_order: parseInt(row[6].value)
      };

      var newName = req.body.name !== undefined ? (req.body.name || '').trim() : cur.name;
      var newFlag = req.body.flag !== undefined ? (req.body.flag || '').trim() : cur.flag;
      var newBoundsSw = req.body.bounds_sw !== undefined ? JSON.stringify(req.body.bounds_sw) : cur.bounds_sw;
      var newBoundsNe = req.body.bounds_ne !== undefined ? JSON.stringify(req.body.bounds_ne) : cur.bounds_ne;
      var newActive = req.body.active !== undefined ? (req.body.active && req.body.active !== 'false' && req.body.active !== '0' ? '1' : '0') : String(cur.active);
      var newSortOrder = req.body.sort_order !== undefined ? String(parseInt(req.body.sort_order) || 0) : String(cur.sort_order);

      if (!newName) return res.status(400).json({ error: 'name cannot be empty' });

      // Validate bounds if provided
      if (req.body.bounds_sw !== undefined) {
        if (!Array.isArray(req.body.bounds_sw) || req.body.bounds_sw.length !== 2) {
          return res.status(400).json({ error: 'bounds_sw must be [lat, lng] array' });
        }
      }
      if (req.body.bounds_ne !== undefined) {
        if (!Array.isArray(req.body.bounds_ne) || req.body.bounds_ne.length !== 2) {
          return res.status(400).json({ error: 'bounds_ne must be [lat, lng] array' });
        }
      }

      await tursoFetch(
        "UPDATE countries SET name = ?, flag = ?, bounds_sw = ?, bounds_ne = ?, active = ?, sort_order = ? WHERE id = ?",
        [newName, newFlag, newBoundsSw, newBoundsNe, newActive, newSortOrder, patchId]
      );

      return res.status(200).json({ success: true });
    }

    if (req.method === 'DELETE') {
      if (!checkCsrf(req)) return res.status(403).json({ error: 'Invalid CSRF token' });
      if (await checkRateLimit('country_edits', 'user_id', adminUser.id, 'created_at', 20, 1, true)) return res.status(429).json({ error: 'Too many country edits. Slow down.' });

      var delId = (req.query.id || '').trim();
      if (!delId) return res.status(400).json({ error: 'Missing id' });

      // Super admin check
      var superAdminDiscordId = (process.env.super_admin_discord_id || '').trim();
      var actorResult = await tursoFetch("SELECT discord_id FROM users WHERE id = ?", [adminUser.id]);
      var actorDiscordId = (actorResult.rows[0] && actorResult.rows[0][0].value) || '';
      var actorIsSuperAdmin = !!(superAdminDiscordId && actorDiscordId === superAdminDiscordId);
      if (!actorIsSuperAdmin) {
        return res.status(403).json({ error: 'Only the site owner can delete countries' });
      }

      // Check for approved submissions
      var subCount = await tursoFetch(
        "SELECT COUNT(*) as cnt FROM submissions WHERE country_id = ? AND status = 'approved'",
        [delId]
      );
      var count = parseInt((subCount.rows[0] && subCount.rows[0][0].value)) || 0;
      if (count > 0) {
        return res.status(400).json({ error: 'Cannot delete country with ' + count + ' approved submissions' });
      }

      await tursoFetch("DELETE FROM countries WHERE id = ?", [delId]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('countries error:', e.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

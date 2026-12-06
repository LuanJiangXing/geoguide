const { tursoFetch, tursoBatch, ensureSchema, normalizeStreetview, normalizeLink, cleanupTrash } = require('./_lib/turso.js');
const { handleOgPreview, handleOgImage } = require('./_lib/og.js');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {

    await ensureSchema();
    // submissions.js is read-only; trash cleanup runs on write endpoints (countries/reactions).
    if (req.method !== 'GET') await cleanupTrash();

    // --- GET /api/submissions?action=image (Proxy Street View image for Discord embed) ---
    if (req.query && req.query.action === 'image') {
      return await handleOgImage(req, res);
    }

    // --- GET /api/submissions?action=og (Open Graph metadata for crawler unfurls) ---
    if (req.query && (req.query.action === 'og' || req.query.action === 'share')) {
      return await handleOgPreview(req, res);
    }

    // --- GET /api/submissions?action=contributors ---
    if (req.query && req.query.action === 'contributors') {
      var limit = parseInt(req.query.limit, 10);
      if (isNaN(limit) || limit < 0) limit = 5;
      var limitClause = limit === 0 ? '' : ' LIMIT ' + limit;

      var country = (req.query.country || '').trim();
      var countryFilter = country ? " AND s.country_id = ?" : "";
      var countryArgs = country ? [country] : [];

      var noteSelect = country ? ", MAX(cn.note) as note" : "";
      var noteJoin = country
        ? " LEFT JOIN country_notes cn ON cn.user_id = s.user_id AND cn.country_id = ? AND cn.status = 'approved'"
        : "";

      var batched = await tursoBatch([
        { sql: "SELECT COUNT(DISTINCT s.user_id) as total FROM submissions s INNER JOIN users u ON s.user_id = u.id WHERE s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0" + countryFilter,
          args: countryArgs },
        { sql: "SELECT s.user_id, COALESCE(NULLIF(u.display_name,''), u.username) as username, u.avatar_url, COUNT(*) as cnt, u.equipped_title, u.equipped_tier" + noteSelect +
               " FROM submissions s INNER JOIN users u ON s.user_id = u.id" + noteJoin +
               " WHERE s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0" + countryFilter +
               " GROUP BY s.user_id ORDER BY cnt DESC" + limitClause,
          args: noteJoin ? [country].concat(countryArgs) : countryArgs },
        { sql: "SELECT s.user_id, s.country_id, COUNT(*) AS cnt" +
               " FROM submissions s INNER JOIN users u ON s.user_id = u.id" +
               " WHERE s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0" + countryFilter +
               " GROUP BY s.user_id, s.country_id ORDER BY s.user_id, cnt DESC, s.country_id ASC",
          args: countryArgs }
      ]);
      var totalResult = batched[0];
      var result = batched[1];
      var countryResult = batched[2];

      var total = totalResult.rows.length > 0 ? Number(totalResult.rows[0][0].value) || 0 : 0;

      var byUser = {};
      (countryResult.rows || []).forEach(function(row) {
        var uid = (row[0] && row[0].value) || '';
        var cid = (row[1] && row[1].value) || '';
        if (!uid || !cid) return;
        var list = byUser[uid] || (byUser[uid] = []);
        if (list.length < 3) list.push(cid);
      });

      var contributors = (result.rows || []).map(function(row) {
        var uid = row[0].value || '';
        var c = {
          user_id: uid,
          username: (row[1] && row[1].value) || 'Unknown',
          avatar_url: (row[2] && row[2].value) || '',
          count: Number(row[3].value) || 0,
          equipped_title: (row[4] && row[4].value) || null,
          equipped_tier: (row[5] && row[5].value) || null,
          countries: byUser[uid] || []
        };
        if (country) c.note = (row[6] && row[6].value) || null;
        return c;
      });

      return res.status(200).json({ contributors: contributors, total: total });
    }

    // --- GET /api/submissions (with optional ?country= / ?order=) ---
    //
    var ORDER_CREATED = ' ORDER BY s.created_at DESC';
    var ORDER_APPROVED = " ORDER BY COALESCE(NULLIF(s.first_approved_at, ''), NULLIF(s.reviewed_at, ''), s.created_at) DESC";
    var orderClause = (req.query && req.query.order === 'approved') ? ORDER_APPROVED : ORDER_CREATED;

    var country = (req.query && req.query.country ? String(req.query.country).trim() : '');
    var countryClause = country ? ' AND s.country_id = ?' : '';
    var queryArgs = country ? [country] : [];

    var result = await tursoFetch(
      "SELECT s.id, s.name, s.description, s.tags, s.geojson, s.streetview, s.link, s.country_id, s.created_at, s.user_id, COALESCE(NULLIF(u.display_name,''), u.username, '') as submitted_by, s.detailed_description, s.source_type, s.source_url, s.first_approved_at, s.scope FROM submissions s LEFT JOIN users u ON s.user_id = u.id WHERE s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0" + countryClause + orderClause,
      queryArgs
    );

    var submissions = result.rows.map(function(row) {
      var id = row[0].value;
      var name = row[1].value;
      var description = row[2].value;
      var tagsRaw = row[3].value;
      var geojsonRaw = row[4].value;
      var streetviewRaw = row[5].value;
      var link = row[6].value;
      link = normalizeLink(link);
      var countryId = row[7].value;
      var createdAt = row[8] ? row[8].value : '';
      var userId = row[9] ? row[9].value : '';
      var submittedBy = row[10] ? row[10].value : '';
      var detailedDescription = row[11] ? row[11].value : '';
      var sourceType = row[12] ? row[12].value : '';
      var sourceUrl = row[13] ? row[13].value : '';
      var firstApprovedAt = row[14] ? row[14].value : '';
      var scope = row[15] ? row[15].value : '';

      // Parse JSON text fields
      var tags = [];
      try { tags = JSON.parse(tagsRaw || '[]'); } catch(e) { tags = []; }
      if (!Array.isArray(tags)) tags = [];

      var geojson = {};
      try { geojson = JSON.parse(geojsonRaw || '{}'); } catch(e) { geojson = {}; }

      var streetview = {};
      try { streetview = JSON.parse(streetviewRaw || '{}'); } catch(e) { streetview = {}; }
      streetview = normalizeStreetview(streetview);

      return {
        id: id,
        name: name,
        description: description,
        detailed_description: detailedDescription || '',
        source_type: sourceType || '',
        source_url: sourceUrl || '',
        tags: tags,
        geojson: geojson,
        streetview: streetview,
        link: link,
        region: countryId || 'south-africa',
        created_at: createdAt || '',
        first_approved_at: firstApprovedAt || '',
        scope: scope || 'region',
        user_id: userId || '',
        submitted_by: submittedBy || ''
      };
    });

    if (typeof res.setHeader === 'function') {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
    }
    return res.status(200).json(submissions);
  } catch(e) {
    console.error('submissions error:', e.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

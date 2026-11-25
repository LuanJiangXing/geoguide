const { tursoFetch, tursoBatch, getSessionUser, checkCsrf, uuid, ensureSchema } = require('./_lib/turso.js');
const { calculateUserTitles, verifyTitleOwnership } = require('./_lib/titles.js');

module.exports = async function handler(req, res) {
  try {
    await ensureSchema();

    // Public avatar serving: GET /api/profile?action=avatar&id=<userId>
    if (req.method === 'GET' && req.query && req.query.action === 'avatar') {
      var targetId = String(req.query.id || '').trim();
      if (!targetId) {
        return res.status(400).json({ error: 'Missing user id' });
      }

      var avatarResult = await tursoFetch(
        "SELECT mime_type, data, updated_at FROM user_avatars WHERE user_id = ?",
        [targetId]
      );
      if (avatarResult.rows && avatarResult.rows.length > 0) {
        var aRow = avatarResult.rows[0];
        var mimeType = (aRow[0] && aRow[0].value) || 'image/webp';
        var b64Data = (aRow[1] && aRow[1].value) || '';
        var updatedAt = (aRow[2] && aRow[2].value) || '';

        var imgBuf = Buffer.from(b64Data, 'base64');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
        res.setHeader('ETag', '"avatar-' + targetId + '-' + updatedAt + '"');
        return res.status(200).send(imgBuf);
      }

      // Fallback: check users table for Discord avatar URL
      var uResult = await tursoFetch(
        "SELECT avatar_url, discord_avatar_url FROM users WHERE id = ?",
        [targetId]
      );
      if (uResult.rows && uResult.rows.length > 0) {
        var uRow = uResult.rows[0];
        var extUrl = (uRow[1] && uRow[1].value) || (uRow[0] && uRow[0].value);
        if (extUrl && !extUrl.startsWith('/api/') && !extUrl.includes('cdn.discordapp.com/embed/avatars')) {
          return res.redirect(302, extUrl);
        }
      }

      return res.status(404).json({ error: 'Avatar not found' });
    }

    var user = await getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Login required' });
    }

    if (req.method === 'GET' && req.query && req.query.action === 'titles') {
      var titlesData = await calculateUserTitles(user.id, tursoBatch);
      return res.status(200).json(titlesData);
    }

    if (req.method === 'GET') {
      // Unified single batch round-trip: stats, titles & flags, submissions for rank, user reactions, and notes
      var batchQueries = [
        // 0: Active submissions by status
        { sql: "SELECT status, COUNT(*) as cnt FROM submissions WHERE user_id = ? AND is_deleted = 0 AND is_hidden = 0 GROUP BY status", args: [user.id] },
        // 1: Hidden count
        { sql: "SELECT COUNT(*) as cnt FROM submissions WHERE user_id = ? AND is_hidden = 1 AND is_deleted = 0", args: [user.id] },
        // 2: Trash count
        { sql: "SELECT COUNT(*) as cnt FROM submissions WHERE user_id = ? AND is_deleted = 1", args: [user.id] },
        // 3: Countries for titles & flags
        { sql: "SELECT id, name, flag FROM countries WHERE active = 1 ORDER BY sort_order ASC, name ASC", args: [] },
        // 4: Approved submissions per country and user (for titles & in-memory rank)
        { sql: "SELECT country_id, user_id, COUNT(*) as cnt FROM submissions WHERE status = 'approved' AND is_deleted = 0 AND is_hidden = 0 GROUP BY country_id, user_id ORDER BY country_id, cnt DESC", args: [] },
        // 5: User's top positive reactions on a single submission (for mastermind title)
        { sql: "SELECT s.id, COUNT(r.user_id) as r_cnt FROM submissions s JOIN reactions r ON s.id = r.region_id WHERE s.user_id = ? AND s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0 AND r.type IN ('useful', 'goat', 'heart') GROUP BY s.id ORDER BY r_cnt DESC LIMIT 1", args: [user.id] },
        // 6: Country notes (user can write note if >=3 approved)
        { sql: "SELECT s.country_id, c.name, COUNT(*) as cnt, cn.note, cn.status FROM submissions s JOIN countries c ON c.id = s.country_id LEFT JOIN country_notes cn ON cn.user_id = s.user_id AND cn.country_id = s.country_id WHERE s.user_id = ? AND s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0 GROUP BY s.country_id HAVING COUNT(*) >= 3 ORDER BY cnt DESC", args: [user.id] }
      ];

      var batchResults = await tursoBatch(batchQueries);

      var stats = { total: 0, approved: 0, pending: 0, rejected: 0, hidden: 0, trash: 0 };
      // Active submissions by status
      (batchResults[0].rows || []).forEach(function(row) {
        var status = row[0].value;
        var cnt = Number(row[1].value) || 0;
        stats[status] = cnt;
      });
      // Hidden count
      stats.hidden = Number((batchResults[1].rows[0] && batchResults[1].rows[0][0].value)) || 0;
      // Trash count
      stats.trash = Number((batchResults[2].rows[0] && batchResults[2].rows[0][0].value)) || 0;
      // Total includes everything
      stats.total = stats.approved + stats.pending + stats.rejected + stats.hidden + stats.trash;

      // Compute titles synchronously from the batch results (zero extra network calls)
      var titlesData = await calculateUserTitles(user.id, null, {
        preloadedResults: [
          { rows: [[{ value: user.equipped_title }, { value: user.equipped_tier }]] },
          batchResults[3],
          batchResults[4],
          batchResults[5]
        ],
        equippedTitle: user.equipped_title,
        equippedTier: user.equipped_tier
      });

      // Synchronize database if auto-promotion or demotion adjusted the slots
      var finalTitle = titlesData.equipped_title;
      var finalTier = titlesData.equipped_tier;
      if (finalTitle !== user.equipped_title || finalTier !== user.equipped_tier) {
        try {
          await tursoFetch("UPDATE users SET equipped_title = ?, equipped_tier = ? WHERE id = ?", [finalTitle, finalTier, user.id]);
          user.equipped_title = finalTitle;
          user.equipped_tier = finalTier;
        } catch(e) { /* best-effort update */ }
      }

      // Rank: computed in-memory from contributor totals across GeoGuide
      var rank = { position: null, total_contributors: 0 };
      var userTotals = titlesData.user_totals || {};
      var contributorKeys = Object.keys(userTotals);
      rank.total_contributors = contributorKeys.length;

      if (stats.approved >= 3) {
        var pos = 1;
        contributorKeys.forEach(function(uId) {
          if ((userTotals[uId] || 0) > stats.approved) {
            pos++;
          }
        });
        rank.position = pos;
      }

      // User info from getSessionUser — no extra query needed
      var profileUser = {
        id: user.id,
        username: user.username || '',
        avatar_url: user.avatar_url || '',
        discord_avatar_url: user.discord_avatar_url || null,
        equipped_title: user.equipped_title || null,
        equipped_tier: user.equipped_tier || null,
        role: user.role || 'user',
        display_name: user.display_name || null
      };

      // Countries this user can write a note for (>=3 approved) + their existing note
      var notes = [];
      try {
        var noteResult = batchResults[6];
        notes = (noteResult.rows || []).map(function(row) {
          var obj = {};
          noteResult.cols.forEach(function(c, i) {
            var cell = row[i];
            obj[c.name] = (cell && cell.value != null) ? cell.value : '';
          });
          return {
            country_id: obj.country_id,
            name: obj.name || obj.country_id,
            count: Number(obj.cnt) || 0,
            note: obj.note || '',
            status: obj.status || ''
          };
        });
      } catch (e) { /* country_notes fallback */ }

      return res.status(200).json({
        user: profileUser,
        stats: stats,
        rank: rank,
        notes: notes,
        titles: titlesData.titles,
        tiers: titlesData.tiers,
        equipped_title: user.equipped_title || null,
        equipped_tier: user.equipped_tier || null,
        highest_tier: titlesData.highest_tier || null
      });
    }

    if (req.method === 'POST') {
      if (!checkCsrf(req)) return res.status(403).json({ error: 'Invalid CSRF token' });

      // --- Avatar upload ---
      if (req.body && req.body.action === 'avatar') {
        var rawData = req.body.data;
        if (!rawData || typeof rawData !== 'string') {
          return res.status(400).json({ error: 'Missing avatar image data' });
        }
        var mime = String(req.body.mime || 'image/webp').toLowerCase();
        var allowedMimes = ['image/webp', 'image/png', 'image/jpeg', 'image/gif'];
        if (allowedMimes.indexOf(mime) === -1) {
          return res.status(400).json({ error: 'Unsupported image format' });
        }

        var base64Data = rawData.replace(/^data:[^;]+;base64,/, '');
        if (base64Data.length > 700000) {
          return res.status(400).json({ error: 'Avatar image too large (max 500KB)' });
        }

        var now = new Date().toISOString();
        var ts = Date.now();

        await tursoFetch(
          "INSERT INTO user_avatars (user_id, mime_type, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET mime_type = excluded.mime_type, data = excluded.data, updated_at = excluded.updated_at",
          [user.id, mime, base64Data, now]
        );

        var newAvatarUrl = '/api/profile?action=avatar&id=' + encodeURIComponent(user.id) + '&t=' + ts;
        await tursoFetch(
          "UPDATE users SET avatar_url = ? WHERE id = ?",
          [newAvatarUrl, user.id]
        );

        return res.status(200).json({ success: true, avatar_url: newAvatarUrl });
      }

      // --- Reset avatar to Discord original ---
      if (req.body && req.body.action === 'reset-avatar') {
        var uRows = await tursoFetch(
          "SELECT discord_avatar_url, avatar_url FROM users WHERE id = ?",
          [user.id]
        );
        var origDiscordAvatar = (uRows.rows && uRows.rows[0] && uRows.rows[0][0].value) || null;
        var currentAvatar = (uRows.rows && uRows.rows[0] && uRows.rows[0][1].value) || null;

        if (!origDiscordAvatar && currentAvatar && currentAvatar.startsWith('https://cdn.discordapp.com/avatars/')) {
          origDiscordAvatar = currentAvatar;
        }

        // If origDiscordAvatar was Discord embed avatar, clear it so GeoGuide's default initial avatar is used
        if (origDiscordAvatar && origDiscordAvatar.includes('cdn.discordapp.com/embed/avatars')) {
          origDiscordAvatar = null;
        }

        await tursoFetch("DELETE FROM user_avatars WHERE user_id = ?", [user.id]);
        await tursoFetch("UPDATE users SET avatar_url = ? WHERE id = ?", [origDiscordAvatar, user.id]);

        return res.status(200).json({ success: true, avatar_url: origDiscordAvatar });
      }

      // --- Equip or Unequip title / tier ---
      if (req.body && (req.body.action === 'equip-title' || req.body.action === 'equip-tier')) {
        var rawTitleId = req.body.title_id;
        var rawTierId = req.body.tier_id;
        var isEquipTier = req.body.action === 'equip-tier' || (rawTierId !== undefined) || (rawTitleId && (String(rawTitleId).startsWith('tier:') || rawTitleId === 'pioneer'));

        if (isEquipTier) {
          var targetTier = (rawTierId !== undefined ? rawTierId : rawTitleId);
          var targetTierId = (!targetTier || targetTier === 'none') ? null : String(targetTier).trim();
          var verifyTierRes = await verifyTitleOwnership(user.id, targetTierId, tursoBatch, true);
          if (!verifyTierRes.ok) {
            return res.status(400).json({ error: verifyTierRes.error || 'Cannot equip this tier' });
          }
          await tursoFetch("UPDATE users SET equipped_tier = ? WHERE id = ?", [targetTierId, user.id]);
          return res.status(200).json({ success: true, equipped_tier: targetTierId, slot: 'tier' });
        } else {
          var targetTitleId = (!rawTitleId || rawTitleId === 'none') ? null : String(rawTitleId).trim();
          var verifyTitleRes = await verifyTitleOwnership(user.id, targetTitleId, tursoBatch, false);
          if (!verifyTitleRes.ok) {
            return res.status(400).json({ error: verifyTitleRes.error || 'Cannot equip this title' });
          }
          await tursoFetch("UPDATE users SET equipped_title = ? WHERE id = ?", [targetTitleId, user.id]);
          return res.status(200).json({ success: true, equipped_title: targetTitleId, slot: 'honor' });
        }
      }
      // --- Country notes ---
      if (req.body && req.body.action === 'note') {
        var noteCountryId = (req.body.country_id || '').trim();
        var noteText = String(req.body.note == null ? '' : req.body.note).trim();
        if (!noteCountryId) return res.status(400).json({ error: 'Missing country_id' });

        var qualResult = await tursoFetch(
          "SELECT COUNT(*) as cnt FROM submissions WHERE user_id = ? AND country_id = ? AND status = 'approved' AND is_deleted = 0 AND is_hidden = 0",
          [user.id, noteCountryId]
        );
        var qualCount = Number((qualResult.rows[0] && qualResult.rows[0][0].value)) || 0;
        if (qualCount < 3) {
          return res.status(400).json({ error: 'You need at least 3 approved submissions in this country to write a note.' });
        }

        if (noteText === '') {
          await tursoFetch("DELETE FROM country_notes WHERE user_id = ? AND country_id = ?", [user.id, noteCountryId]);
          return res.status(200).json({ success: true, note: '', status: null });
        }

        if (noteText.length > 200) {
          return res.status(400).json({ error: 'Note must be 200 characters or fewer.' });
        }

        var isTrusted = (user.role === 'trusted' || user.role === 'admin');
        var noteStatus = isTrusted ? 'approved' : 'pending';
        var now = new Date().toISOString();

        await tursoFetch(
          "INSERT INTO country_notes (id, user_id, country_id, note, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, country_id) DO UPDATE SET note = excluded.note, status = excluded.status, updated_at = excluded.updated_at",
          [uuid(), user.id, noteCountryId, noteText, noteStatus, now, now]
        );

        return res.status(200).json({ success: true, note: noteText, status: noteStatus });
      }

      if (req.body && req.body.action === 'note-delete') {
        var delCountryId = (req.body.country_id || '').trim();
        if (!delCountryId) return res.status(400).json({ error: 'Missing country_id' });
        await tursoFetch("DELETE FROM country_notes WHERE user_id = ? AND country_id = ?", [user.id, delCountryId]);
        return res.status(200).json({ success: true });
      }
      var displayName = (req.body && req.body.display_name) ? String(req.body.display_name).trim() : '';

      if (displayName.length === 0) {
        // Clear display name (revert to Discord username)
        await tursoFetch("UPDATE users SET display_name = NULL WHERE id = ?", [user.id]);
        return res.status(200).json({ success: true, display_name: null });
      }

      if (displayName.length < 2 || displayName.length > 20) {
        return res.status(400).json({ error: 'Display name must be 2–20 characters' });
      }

      await tursoFetch("UPDATE users SET display_name = ? WHERE id = ?", [displayName, user.id]);
      return res.status(200).json({ success: true, display_name: displayName });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('profile error:', e.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

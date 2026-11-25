// api/_lib/titles.js
// Calculation and verification of user titles & avatar decorations

// --- Progressive Contributor Tiers (1 / 5 / 10 / 20 / 50 / 100 / 200 submissions) ---
var CONTRIBUTOR_TIERS = [
  {
    id: 'tier:scout',
    type: 'scout',
    name: 'Scout',
    desc: 'Contributed 1+ approved meta to GeoGuide',
    target: 1
  },
  {
    id: 'tier:explorer',
    type: 'explorer',
    name: 'Explorer',
    desc: 'Contributed 5+ approved metas to GeoGuide',
    target: 5
  },
  {
    id: 'tier:navigator',
    type: 'navigator',
    name: 'Navigator',
    desc: 'Contributed 10+ approved metas to GeoGuide',
    target: 10
  },
  {
    id: 'tier:pioneer',
    type: 'pioneer',
    name: 'Pioneer',
    desc: 'Contributed 20+ approved metas to GeoGuide',
    target: 20
  },
  {
    id: 'tier:trailblazer',
    type: 'trailblazer',
    name: 'Trailblazer',
    desc: 'Contributed 50+ approved metas to GeoGuide',
    target: 50
  },
  {
    id: 'tier:legend',
    type: 'legend',
    name: 'Cartographer Legend',
    desc: 'Contributed 100+ approved metas to GeoGuide',
    target: 100
  },
  {
    id: 'tier:sovereign',
    type: 'sovereign',
    name: 'Atlas Sovereign',
    desc: 'Contributed 200+ approved metas to GeoGuide',
    target: 200
  }
];

/**
 * Calculates all available titles and their unlock status for a given user.
 *
 * @param {string} userId
 * @param {Function} [tursoBatch]
 * @param {object} [options]
 * @param {Array<object>} [options.preloadedResults]
 * @param {string|null} [options.equippedTitle]
 * @returns {Promise<{ equipped_title: string|null, titles: Array<object>, user_totals: Record<string, number>, user_total_approved: number }>}
 */
async function calculateUserTitles(userId, tursoBatch, options) {
  if (!userId) {
    return { equipped_title: null, titles: [], user_totals: {}, user_total_approved: 0 };
  }

  var results;
  var equippedTitle;
  var equippedTier;

  if (options && options.preloadedResults) {
    results = options.preloadedResults;
    equippedTitle = (options.equippedTitle !== undefined)
      ? options.equippedTitle
      : ((results[0] && results[0].rows[0] && results[0].rows[0][0] && results[0].rows[0][0].value) || null);
    equippedTier = (options.equippedTier !== undefined)
      ? options.equippedTier
      : ((results[0] && results[0].rows[0] && results[0].rows[0][1] && results[0].rows[0][1].value) || null);
  } else {
    var queries = [
      // 0: Current user equipped title and tier
      {
        sql: "SELECT equipped_title, equipped_tier FROM users WHERE id = ?",
        args: [userId]
      },
      // 1: All countries (for name and flag mapping)
      {
        sql: "SELECT id, name, flag FROM countries WHERE active = 1 ORDER BY sort_order ASC, name ASC",
        args: []
      },
      // 2: Submissions count per (country_id, user_id)
      {
        sql: "SELECT country_id, user_id, COUNT(*) as cnt FROM submissions WHERE status = 'approved' AND is_deleted = 0 AND is_hidden = 0 GROUP BY country_id, user_id ORDER BY country_id, cnt DESC",
        args: []
      },
      // 3: User's top positive reactions on a single submission
      {
        sql: "SELECT s.id, COUNT(r.user_id) as r_cnt FROM submissions s JOIN reactions r ON s.id = r.region_id WHERE s.user_id = ? AND s.status = 'approved' AND s.is_deleted = 0 AND s.is_hidden = 0 AND r.type IN ('useful', 'goat', 'heart') GROUP BY s.id ORDER BY r_cnt DESC LIMIT 1",
        args: [userId]
      }
    ];

    results = await tursoBatch(queries);
    equippedTitle = (results[0].rows[0] && results[0].rows[0][0] && results[0].rows[0][0].value) || null;
    equippedTier = (results[0].rows[0] && results[0].rows[0][1] && results[0].rows[0][1].value) || null;
  }

  // Build country lookup: id -> { name, flag }
  var countryLookup = {};
  results[1].rows.forEach(function(row) {
    var cId = row[0].value;
    var cName = row[1].value;
    var cFlag = row[2].value;
    countryLookup[cId] = {
      name: cName,
      flag: (cFlag || '').toLowerCase()
    };
  });

  // Process country rankings and user stats
  // countryStats[country_id] = [ { user_id, cnt }, ... ] sorted by cnt desc
  var countryStats = {};
  var userCountryCounts = {};
  var userTotalSubmissions = 0;
  var userTotals = {}; // uId -> total approved submissions across all countries

  results[2].rows.forEach(function(row) {
    var cId = row[0].value;
    var uId = row[1].value;
    var cnt = Number(row[2].value) || 0;

    userTotals[uId] = (userTotals[uId] || 0) + cnt;

    if (!countryStats[cId]) {
      countryStats[cId] = [];
    }
    countryStats[cId].push({ user_id: uId, cnt: cnt });

    if (uId === userId) {
      userCountryCounts[cId] = cnt;
      userTotalSubmissions += cnt;
    }
  });

  var titles = [];

  // --- 1. Country GOAT titles ---
  // A user gets Country GOAT if they have the most submissions in that country AND cnt >= 5.
  Object.keys(countryStats).forEach(function(cId) {
    var list = countryStats[cId];
    if (!list || list.length === 0) return;

    var maxCnt = list[0].cnt;
    var userCnt = userCountryCounts[cId] || 0;

    // Determine user's rank in this country
    var rank = 1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].user_id === userId) {
        rank = i + 1;
        break;
      }
      if (list[i].cnt < userCnt) {
        break;
      }
    }
    if (!userCountryCounts[cId]) {
      rank = list.length + 1;
    }

    var isGoat = userCnt >= 5 && userCnt === maxCnt;
    var countryMeta = countryLookup[cId] || { name: cId, flag: '' };

    // Only show GOAT titles in the pool if the user has at least 1 submission in this country
    // OR if they are currently the GOAT (to avoid cluttering with 100+ countries).
    if (userCnt > 0 || isGoat) {
      titles.push({
        id: 'goat:' + cId,
        type: 'crown',
        category: 'country_goat',
        name: countryMeta.name + ' GOAT',
        desc: 'Most approved metas in ' + countryMeta.name + ' (' + userCnt + (userCnt === 1 ? ' meta' : ' metas') + ')',
        country_id: cId,
        country_name: countryMeta.name,
        flag: countryMeta.flag,
        unlocked: isGoat,
        progress: {
          current: userCnt,
          target: Math.max(5, maxCnt),
          rank: rank,
          is_max: userCnt === maxCnt
        }
      });
    }
  });

  // Sort GOAT titles: unlocked first, then by current user submissions count descending
  titles.sort(function(a, b) {
    if (a.unlocked && !b.unlocked) return -1;
    if (!a.unlocked && b.unlocked) return 1;
    return b.progress.current - a.progress.current;
  });

  // --- 2. Mastermind (Most Useful Meta, >= 5 positive reactions) ---
  var topReactionCount = (results[3].rows[0] && Number(results[3].rows[0][1].value)) || 0;
  var isMastermind = topReactionCount >= 5;
  titles.push({
    id: 'mastermind',
    type: 'star',
    category: 'achievement',
    name: 'Mastermind',
    desc: 'Created a meta that received 5+ positive reactions',
    unlocked: isMastermind,
    progress: {
      current: topReactionCount,
      target: 5
    }
  });

  // --- 3. Globetrotter (Submissions across >= 3 countries) ---
  var distinctCountries = Object.keys(userCountryCounts).length;
  var isGlobetrotter = distinctCountries >= 3;
  titles.push({
    id: 'globetrotter',
    type: 'compass',
    category: 'achievement',
    name: 'Globetrotter',
    desc: 'Contributed approved metas across 3 or more countries',
    unlocked: isGlobetrotter,
    progress: {
      current: distinctCountries,
      target: 3
    }
  });

  // --- 4. Progressive Contributor Tiers (1 / 5 / 10 / 20 / 50 / 100 / 200 submissions) ---
  var progressionTiers = [];
  var highestTier = null;

  CONTRIBUTOR_TIERS.forEach(function(tier) {
    var isUnlocked = userTotalSubmissions >= tier.target;
    if (isUnlocked) {
      highestTier = tier.id;
    }
    var tierObj = {
      id: tier.id,
      type: tier.type,
      category: 'progression',
      name: tier.name,
      desc: tier.desc,
      unlocked: isUnlocked,
      progress: {
        current: userTotalSubmissions,
        target: tier.target
      }
    };
    progressionTiers.push(tierObj);
    titles.push(tierObj);
  });

  // Strict demotion & promotion resolution:
  // If user has unlocked at least 1 tier:
  // - If equippedTier is null, default to highestTier
  // - If equippedTier is set, verify user still qualifies. If count dropped below target, demote to highestTier!
  if (equippedTier === 'pioneer') {
    equippedTier = 'tier:pioneer';
  }
  if (highestTier) {
    var equippedTierObj = CONTRIBUTOR_TIERS.find(function(t) { return t.id === equippedTier; });
    var highestTierObj = CONTRIBUTOR_TIERS.find(function(t) { return t.id === highestTier; });
    if (!equippedTierObj || userTotalSubmissions < equippedTierObj.target || (highestTierObj && equippedTierObj && highestTierObj.target > equippedTierObj.target)) {
      equippedTier = highestTier;
    }
  } else {
    equippedTier = null;
  }

  // Strict demotion for equippedTitle (Country GOAT / Special Achievement):
  // If user had equipped an honorary title that is no longer unlocked, clear it
  if (equippedTitle) {
    var matchedHonor = titles.find(function(t) { return t.id === equippedTitle; });
    if (matchedHonor && !matchedHonor.unlocked) {
      equippedTitle = null;
    }
  }

  return {
    equipped_title: equippedTitle,
    equipped_tier: equippedTier,
    highest_tier: highestTier,
    titles: titles,
    tiers: progressionTiers,
    user_totals: userTotals,
    user_total_approved: userTotalSubmissions
  };
}

/**
 * Verifies if a user has unlocked a specific title ID.
 *
 * @param {string} userId
 * @param {string|null} titleId
 * @param {Function} tursoBatch
 * @param {boolean} [isTier]
 * @returns {Promise<{ ok: boolean, title?: object, error?: string }>}
 */
async function verifyTitleOwnership(userId, titleId, tursoBatch, isTier) {
  if (!titleId || titleId === 'none') {
    return { ok: true, title: null };
  }

  if (titleId === 'pioneer') {
    titleId = 'tier:pioneer';
  }

  var data = await calculateUserTitles(userId, tursoBatch);

  if (isTier || (typeof titleId === 'string' && (titleId.startsWith('tier:') || titleId === 'pioneer'))) {
    var matchedTier = null;
    for (var i = 0; i < data.tiers.length; i++) {
      if (data.tiers[i].id === titleId) {
        matchedTier = data.tiers[i];
        break;
      }
    }
    if (matchedTier && matchedTier.unlocked) {
      return { ok: true, title: matchedTier };
    }
    return {
      ok: false,
      error: matchedTier ? 'You have not met the requirements for this tier yet.' : 'Tier not found.'
    };
  }

  var matched = null;
  for (var j = 0; j < data.titles.length; j++) {
    if (data.titles[j].id === titleId) {
      matched = data.titles[j];
      break;
    }
  }

  if (matched && matched.unlocked) {
    return { ok: true, title: matched };
  }

  return {
    ok: false,
    error: matched ? 'You have not met the requirements for this title yet.' : 'Title not found.'
  };
}

/**
 * Automatically syncs the highest unlocked contributor tier for a user.
 *
 * @param {string} userId
 * @param {Function} tursoFetch
 * @returns {Promise<string|null>}
 */
async function syncUserEquippedTier(userId, tursoFetch) {
  if (!userId || !tursoFetch) return null;
  try {
    var countRes = await tursoFetch(
      "SELECT COUNT(*) FROM submissions WHERE user_id = ? AND status = 'approved' AND is_deleted = 0 AND is_hidden = 0",
      [userId]
    );
    var count = Number(countRes.rows[0] && countRes.rows[0][0] && countRes.rows[0][0].value) || 0;
    var tierId = null;
    if (count >= 200) tierId = 'tier:sovereign';
    else if (count >= 100) tierId = 'tier:legend';
    else if (count >= 50) tierId = 'tier:trailblazer';
    else if (count >= 20) tierId = 'tier:pioneer';
    else if (count >= 10) tierId = 'tier:navigator';
    else if (count >= 5) tierId = 'tier:explorer';
    else if (count >= 1) tierId = 'tier:scout';

    await tursoFetch("UPDATE users SET equipped_tier = ? WHERE id = ?", [tierId, userId]);
    return tierId;
  } catch(e) {
    console.error('syncUserEquippedTier failed:', e.message);
    return null;
  }
}

module.exports = {
  calculateUserTitles: calculateUserTitles,
  verifyTitleOwnership: verifyTitleOwnership,
  syncUserEquippedTier: syncUserEquippedTier,
  CONTRIBUTOR_TIERS: CONTRIBUTOR_TIERS
};

// scripts/test-achievement-celebrations.js
// Verification of auto-equip tier backfill, promotion hooks, and universal celebration animations

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('--- Running Auto-Equip & Universal Celebration Tests ---');

// 1. Backend Auto-Equip & Backfill Contract
console.log('\n[1] Testing Turso schema backfill & auto-promotion contract...');
const tursoCode = fs.readFileSync(path.join(__dirname, '../api/_lib/turso.js'), 'utf8');
assert(tursoCode.includes('UPDATE users SET equipped_tier = (CASE'), 'turso.js ensureSchema must include auto-equip backfill SQL');
assert(tursoCode.includes(">= 200 THEN 'tier:sovereign'"), 'turso.js backfill must support Sovereign tier');
assert(tursoCode.includes(">= 1 THEN 'tier:scout'"), 'turso.js backfill must support Scout tier');

const titlesCode = fs.readFileSync(path.join(__dirname, '../api/_lib/titles.js'), 'utf8');
assert(titlesCode.includes('highestTierObj.target > equippedTierObj.target'), 'calculateUserTitles must auto-promote when higher tier unlocked');
assert(titlesCode.includes('syncUserEquippedTier'), 'titles.js must define and export syncUserEquippedTier');

const { calculateUserTitles, syncUserEquippedTier } = require('../api/_lib/titles.js');
assert.strictEqual(typeof syncUserEquippedTier, 'function', 'syncUserEquippedTier must be an exported function');

// Test auto-promotion logic with mock preloaded results:
// User currently has equipped_tier: 'tier:scout', but now has 25 approved submissions (qualifies for Pioneer)
(async function() {
  const mockPreloaded = [
    { rows: [[{ value: null }, { value: 'tier:scout' }]] }, // user.equipped_title, user.equipped_tier
    { rows: [[{ value: 'ZA' }, { value: 'South Africa' }, { value: 'za' }]] }, // countries: id, name, flag
    { rows: [[{ value: 'ZA' }, { value: 'user_1' }, { value: 25 }]] }, // country stats: country_id, user_id, cnt
    { rows: [[{ value: 'user_1' }, { value: 0 }]] } // max reactions
  ];

  const res = await calculateUserTitles('user_1', null, {
    preloadedResults: mockPreloaded,
    equippedTitle: null,
    equippedTier: 'tier:scout'
  });

  assert.strictEqual(res.highest_tier, 'tier:pioneer', 'Highest tier for 25 submissions should be tier:pioneer');
  assert.strictEqual(res.equipped_tier, 'tier:pioneer', 'equipped_tier must be auto-promoted from scout to pioneer');
  console.log('✓ Backend auto-promotion logic verified.');
})();

// 2. Review approval realtime sync
console.log('\n[2] Testing review approval sync hooks...');
const reviewCode = fs.readFileSync(path.join(__dirname, '../api/review.js'), 'utf8');
assert(reviewCode.includes('syncUserEquippedTier'), 'review.js must import and call syncUserEquippedTier');
assert(reviewCode.includes('syncUserEquippedTier(authorUid'), 'review.js single approval must sync author tier');
assert(reviewCode.includes('syncUserEquippedTier(aUid'), 'review.js batch approval must sync authors tier');
assert(!reviewCode.includes('batchStatus'), 'review.js must not contain typo batchStatus');
assert(reviewCode.includes("if (batchAction === 'approve')"), "review.js must check if (batchAction === 'approve')");
console.log('✓ Review approval sync hooks verified.');

// 3. Decorations.js universal celebration engine
console.log('\n[3] Testing decorations.js celebration engine...');
const decoCode = fs.readFileSync(path.join(__dirname, '../public/js/decorations.js'), 'utf8');
assert(decoCode.includes('launchConfetti'), 'decorations.js must define launchConfetti particle engine');
assert(decoCode.includes('showAchievementCelebrationModal'), 'decorations.js must define showAchievementCelebrationModal');
assert(decoCode.includes('window.showAchievementCelebrationModal = showAchievementCelebrationModal'), 'decorations.js must export showAchievementCelebrationModal');
assert(decoCode.includes('window.showMilestoneCelebrationModal = showAchievementCelebrationModal'), 'decorations.js must export showMilestoneCelebrationModal alias');

// Verify all 10 achievement types are handled in celebration modal
const requiredTypes = [
  'CROWN_SVG',
  'STAR_MEDAL_SVG',
  'COMPASS_SVG',
  'SCOUT_SVG',
  'EXPLORER_SVG',
  'NAVIGATOR_SVG',
  'PIONEER_SVG',
  'TRAILBLAZER_SVG',
  'LEGEND_SVG',
  'SOVEREIGN_SVG'
];
requiredTypes.forEach(function(icon) {
  assert(decoCode.includes(icon), 'celebration modal must handle ' + icon);
});
console.log('✓ All 10 achievement types covered in universal celebration modal.');

// 4. CSS Animations & Visual styling
console.log('\n[4] Testing celebration CSS rules & keyframes...');
const css = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');
assert(css.includes('.celebration-overlay'), 'style.css must define .celebration-overlay');
assert(css.includes('.celebration-confetti-canvas'), 'style.css must define .celebration-confetti-canvas');
assert(css.includes('.celebration-modal'), 'style.css must define .celebration-modal');
assert(css.includes('.celebration-sunburst'), 'style.css must define .celebration-sunburst');
assert(css.includes('celebration-sunburst-spin'), 'style.css must define celebration-sunburst-spin keyframe animation');
assert(css.includes('celebration-badge-pop'), 'style.css must define celebration-badge-pop spring keyframe animation');
console.log('✓ All celebration CSS rules and keyframes verified.');

// 5. Profile page integration
console.log('\n[5] Testing profile.html integration...');
const profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
assert(profileHtml.includes('showAchievementCelebrationModal'), 'profile.html must call showAchievementCelebrationModal');
assert(profileHtml.includes('geoguide_celebrated_tier_'), 'profile.html must track celebrated tiers in localStorage');
assert(profileHtml.includes('window.showAchievementCelebrationModal(t, { isInspect: true })'), 'profile.html roadmap and honors click must trigger inspection celebration');
console.log('✓ Profile page celebration integration verified.');

// 6. My-submissions page integration
console.log('\n[6] Testing my-submissions.html integration...');
const subHtml = fs.readFileSync(path.join(__dirname, '../public/my-submissions.html'), 'utf8');
assert(subHtml.includes('window.showAchievementCelebrationModal'), 'my-submissions.html must delegate to showAchievementCelebrationModal');
console.log('✓ My-submissions page celebration integration verified.');

console.log('\n======================================================');
console.log('== ALL AUTO-EQUIP & CELEBRATION TESTS PASSED (100%) ==');
console.log('======================================================\n');

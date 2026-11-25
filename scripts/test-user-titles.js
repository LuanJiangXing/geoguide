#!/usr/bin/env node
/**
 * Test Suite: User Titles & Avatar Decorations
 * Verifies calculation rules, API contracts, client-side decorations, and CSS styling.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('--- Running User Titles & Avatar Decorations Tests ---');

// 1. Test calculation logic in api/_lib/titles.js
const { calculateUserTitles, verifyTitleOwnership } = require('../api/_lib/titles.js');

async function testTitlesCalculation() {
  console.log('\n[1] Testing calculateUserTitles & verifyTitleOwnership...');

  // Mock tursoBatch implementation
  var mockTursoBatch = async function(queries) {
    return [
      // 0: equipped_title
      { rows: [[{ value: 'goat:south-africa' }]] },
      // 1: countries
      {
        rows: [
          [{ value: 'south-africa' }, { value: 'South Africa' }, { value: 'za' }],
          [{ value: 'albania' }, { value: 'Albania' }, { value: 'al' }],
          [{ value: 'greece' }, { value: 'Greece' }, { value: 'gr' }]
        ]
      },
      // 2: submissions count per country, user
      {
        rows: [
          // South Africa: user-1 has 12 (top), user-2 has 4
          [{ value: 'south-africa' }, { value: 'user-1' }, { value: '12' }],
          [{ value: 'south-africa' }, { value: 'user-2' }, { value: '4' }],
          // Albania: user-2 has 8 (top), user-1 has 3 (< 5, not top)
          [{ value: 'albania' }, { value: 'user-2' }, { value: '8' }],
          [{ value: 'albania' }, { value: 'user-1' }, { value: '3' }],
          // Greece: user-1 has 6 (top, tie with user-3)
          [{ value: 'greece' }, { value: 'user-1' }, { value: '6' }],
          [{ value: 'greece' }, { value: 'user-3' }, { value: '6' }]
        ]
      },
      // 3: user top reactions
      {
        rows: [
          [{ value: 'sub-1' }, { value: '7' }]
        ]
      }
    ];
  };

  var data = await calculateUserTitles('user-1', mockTursoBatch);

  assert.strictEqual(data.equipped_title, 'goat:south-africa', 'equipped_title should be retrieved');
  assert(Array.isArray(data.titles), 'titles should be an array');

  // Check South Africa GOAT (unlocked: 12 >= 5, top)
  var zaGoat = data.titles.find(t => t.id === 'goat:south-africa');
  assert(zaGoat, 'South Africa GOAT title should exist');
  assert.strictEqual(zaGoat.unlocked, true, 'South Africa GOAT should be unlocked for user-1');
  assert.strictEqual(zaGoat.type, 'crown', 'GOAT should have crown type');
  assert.strictEqual(zaGoat.flag, 'za', 'Flag should be za');

  // Check Albania GOAT (locked: user-1 has 3, user-2 has 8)
  var alGoat = data.titles.find(t => t.id === 'goat:albania');
  assert(alGoat, 'Albania GOAT title should exist in progress pool');
  assert.strictEqual(alGoat.unlocked, false, 'Albania GOAT should be locked for user-1');
  assert.strictEqual(alGoat.progress.current, 3, 'User current progress should be 3');
  assert.strictEqual(alGoat.progress.target, 8, 'Target should be max count (8)');

  // Check Greece GOAT (unlocked: tie for top with 6 >= 5)
  var grGoat = data.titles.find(t => t.id === 'goat:greece');
  assert(grGoat, 'Greece GOAT title should exist');
  assert.strictEqual(grGoat.unlocked, true, 'Greece GOAT should be unlocked when tied for top >= 5');

  // Check Mastermind (unlocked: 7 reactions >= 5)
  var mm = data.titles.find(t => t.id === 'mastermind');
  assert(mm, 'Mastermind title should exist');
  assert.strictEqual(mm.unlocked, true, 'Mastermind should be unlocked with 7 positive reactions');
  assert.strictEqual(mm.type, 'star', 'Mastermind should have star type');

  // Check Globetrotter (unlocked: submissions in 3 countries: za, al, gr)
  var gt = data.titles.find(t => t.id === 'globetrotter');
  assert(gt, 'Globetrotter title should exist');
  assert.strictEqual(gt.unlocked, true, 'Globetrotter should be unlocked with 3 countries');
  assert.strictEqual(gt.type, 'compass', 'Globetrotter should have compass type');

  // Check Progressive Contributor Tiers (total submissions 12 + 3 + 6 = 21)
  var scout = data.titles.find(t => t.id === 'tier:scout');
  assert(scout, 'Scout tier (1 meta) should exist');
  assert.strictEqual(scout.unlocked, true, 'Scout should be unlocked with 21 submissions');
  assert.strictEqual(scout.progress.target, 1, 'Scout target should be 1');

  var explorer = data.titles.find(t => t.id === 'tier:explorer');
  assert(explorer, 'Explorer tier (5 metas) should exist');
  assert.strictEqual(explorer.unlocked, true, 'Explorer should be unlocked with 21 submissions');

  var navigator = data.titles.find(t => t.id === 'tier:navigator');
  assert(navigator, 'Navigator tier (10 metas) should exist');
  assert.strictEqual(navigator.unlocked, true, 'Navigator should be unlocked with 21 submissions');

  var pio = data.titles.find(t => t.id === 'tier:pioneer');
  assert(pio, 'Pioneer tier (20 metas) should exist');
  assert.strictEqual(pio.name, 'Pioneer', 'Pioneer name should simply be Pioneer');
  assert.strictEqual(pio.unlocked, true, 'Pioneer should be unlocked with 21 submissions');

  var trailblazer = data.titles.find(t => t.id === 'tier:trailblazer');
  assert(trailblazer, 'Trailblazer tier (50 metas) should exist');
  assert.strictEqual(trailblazer.unlocked, false, 'Trailblazer should be locked with 21 submissions');
  assert.strictEqual(trailblazer.progress.current, 21, 'Trailblazer current progress should be 21');
  assert.strictEqual(trailblazer.progress.target, 50, 'Trailblazer target should be 50');

  var legend = data.titles.find(t => t.id === 'tier:legend');
  assert(legend, 'Cartographer Legend tier (100 metas) should exist');
  assert.strictEqual(legend.unlocked, false, 'Legend should be locked with 21 submissions');
  assert.strictEqual(legend.progress.target, 100, 'Legend target should be 100');

  var sovereign = data.titles.find(t => t.id === 'tier:sovereign');
  assert(sovereign, 'Atlas Sovereign tier (200 metas) should exist');
  assert.strictEqual(sovereign.unlocked, false, 'Sovereign should be locked with 21 submissions');
  assert.strictEqual(sovereign.progress.target, 200, 'Sovereign target should be 200');

  // Check auto-promotion / demotion logic:
  // With 21 submissions, user-1 qualifies for Pioneer (20), but not Sovereign (200).
  // If user previously had 'tier:sovereign' equipped, it should demote to highest valid tier ('tier:pioneer').
  var demotedData = await calculateUserTitles('user-1', null, {
    preloadedResults: [
      { rows: [[{ value: 'goat:south-africa' }, { value: 'tier:sovereign' }]] },
      { rows: [[{ value: 'south-africa' }, { value: 'South Africa' }, { value: 'za' }]] },
      { rows: [[{ value: 'south-africa' }, { value: 'user-1' }, { value: '21' }]] },
      { rows: [] }
    ],
    equippedTitle: 'goat:south-africa',
    equippedTier: 'tier:sovereign'
  });
  assert.strictEqual(demotedData.equipped_tier, 'tier:pioneer', 'Equipped tier must strictly demote to highest valid tier (tier:pioneer) when submissions drop');
  assert.strictEqual(demotedData.highest_tier, 'tier:pioneer', 'Highest tier should be tier:pioneer');

  // Test verifyTitleOwnership
  var okEquip = await verifyTitleOwnership('user-1', 'goat:south-africa', mockTursoBatch);
  assert.strictEqual(okEquip.ok, true, 'Should allow equipping unlocked title');

  var okScout = await verifyTitleOwnership('user-1', 'tier:scout', mockTursoBatch, true);
  assert.strictEqual(okScout.ok, true, 'Should allow equipping unlocked Scout tier');

  var badTrailblazer = await verifyTitleOwnership('user-1', 'tier:trailblazer', mockTursoBatch, true);
  assert.strictEqual(badTrailblazer.ok, false, 'Should reject equipping locked Trailblazer tier');

  var badEquip = await verifyTitleOwnership('user-1', 'goat:albania', mockTursoBatch);
  assert.strictEqual(badEquip.ok, false, 'Should reject equipping locked title');

  var unequip = await verifyTitleOwnership('user-1', null, mockTursoBatch);
  assert.strictEqual(unequip.ok, true, 'Should allow unequipping');

  console.log('✓ All title calculation and ownership verification tests passed.');
}

// 2. Test client-side decorations.js module
function testClientDecorations() {
  console.log('\n[2] Testing decorations.js client module...');

  // Mock DOM environment for Node
  global.window = {
    _countryMap: {
      'south-africa': { name: 'South Africa', flag: 'za' },
      'albania': { name: 'Albania', flag: 'al' }
    }
  };
  global.document = {
    createElement: function(tag) {
      return {
        tagName: tag.toUpperCase(),
        className: '',
        classList: {
          _classes: new Set(),
          add: function(c) { this._classes.add(c); },
          remove: function(c) { this._classes.delete(c); },
          contains: function(c) { return this._classes.has(c); }
        },
        attributes: {},
        setAttribute: function(k, v) { this.attributes[k] = String(v); },
        getAttribute: function(k) { return this.attributes[k]; },
        removeAttribute: function(k) { delete this.attributes[k]; },
        children: [],
        appendChild: function(ch) { this.children.push(ch); ch.parentElement = this; return ch; },
        querySelector: function() { return null; },
        remove: function() {}
      };
    }
  };

  require('../public/js/decorations.js');

  assert(typeof window.parseTitle === 'function', 'parseTitle should be exported');
  assert(typeof window.applyAvatarDecoration === 'function', 'applyAvatarDecoration should be exported');
  assert(typeof window.createDecoratedAvatar === 'function', 'createDecoratedAvatar should be exported');
  assert(typeof window.formatAvatarTooltip === 'function', 'formatAvatarTooltip should be exported');

  // Test formatAvatarTooltip
  assert.strictEqual(window.formatAvatarTooltip('Alice', 'tier:pioneer'), 'Pioneer · Alice', 'Tooltip should format title and name');
  assert.strictEqual(window.formatAvatarTooltip('Alice', 'pioneer'), 'Pioneer · Alice', 'Tooltip should format legacy pioneer alias as Pioneer');
  assert.strictEqual(window.formatAvatarTooltip('Bob', 'tier:scout'), 'Scout · Bob', 'Tooltip should format Scout tier and name');
  assert.strictEqual(window.formatAvatarTooltip('Charlie', null), 'Charlie', 'Tooltip without title should be just name');

  // Test parseTitle
  var pCrown = window.parseTitle('goat:south-africa');
  assert.strictEqual(pCrown.type, 'crown', 'Should parse to crown');
  assert.strictEqual(pCrown.flag, 'za', 'Should have flag za');
  assert.strictEqual(pCrown.country_name, 'South Africa', 'Should have country name');

  var pStar = window.parseTitle('mastermind');
  assert.strictEqual(pStar.type, 'star', 'Should parse to star');

  var pCompass = window.parseTitle('globetrotter');
  assert.strictEqual(pCompass.type, 'compass', 'Should parse to compass');

  var pScout = window.parseTitle('tier:scout');
  assert.strictEqual(pScout.type, 'scout', 'Should parse to scout');
  assert.strictEqual(pScout.name, 'Scout', 'Should have name Scout');

  var pExplorer = window.parseTitle('tier:explorer');
  assert.strictEqual(pExplorer.type, 'explorer', 'Should parse to explorer');

  var pNav = window.parseTitle('tier:navigator');
  assert.strictEqual(pNav.type, 'navigator', 'Should parse to navigator');

  var pPioneer = window.parseTitle('tier:pioneer');
  assert.strictEqual(pPioneer.type, 'pioneer', 'Should parse to pioneer');
  assert.strictEqual(pPioneer.name, 'Pioneer', 'Should have name Pioneer');
  assert.strictEqual(pPioneer.id, 'tier:pioneer', 'Should have canonical id tier:pioneer');

  var pTrail = window.parseTitle('tier:trailblazer');
  assert.strictEqual(pTrail.type, 'trailblazer', 'Should parse to trailblazer');

  var pLegend = window.parseTitle('tier:legend');
  assert.strictEqual(pLegend.type, 'legend', 'Should parse to legend');

  var pSovereign = window.parseTitle('tier:sovereign');
  assert.strictEqual(pSovereign.type, 'sovereign', 'Should parse to sovereign');
  assert.strictEqual(pSovereign.name, 'Atlas Sovereign', 'Should have name Atlas Sovereign');

  assert.strictEqual(window.parseTitle('none'), null, 'none should parse to null');
  assert.strictEqual(window.parseTitle(''), null, 'empty should parse to null');

  // Test SVG templates
  assert(window.CROWN_SVG.includes('<svg') && window.CROWN_SVG.includes('crown-gold'), 'Crown SVG should be valid');
  assert(window.STAR_MEDAL_SVG.includes('<svg') && window.STAR_MEDAL_SVG.includes('star-gold'), 'Star Medal SVG should be valid');
  assert(window.COMPASS_SVG.includes('<svg') && window.COMPASS_SVG.includes('polygon'), 'Compass SVG should be valid');
  assert(window.PIONEER_SVG.includes('<svg') && window.PIONEER_SVG.includes('pioneer-gold'), 'Pioneer SVG should be valid');
  assert(window.SCOUT_SVG.includes('<svg'), 'Scout SVG should be valid');
  assert(window.EXPLORER_SVG.includes('<svg'), 'Explorer SVG should be valid');
  assert(window.NAVIGATOR_SVG.includes('<svg'), 'Navigator SVG should be valid');
  assert(window.TRAILBLAZER_SVG.includes('<svg'), 'Trailblazer SVG should be valid');
  assert(window.LEGEND_SVG.includes('<svg'), 'Legend SVG should be valid');
  assert(window.SOVEREIGN_SVG.includes('<svg') && window.SOVEREIGN_SVG.includes('sov-gold'), 'Sovereign SVG should be valid');

  // Test dual-slot tooltip format
  assert.strictEqual(
    window.formatAvatarTooltip('Alice', 'goat:south-africa', 'tier:pioneer'),
    'South Africa GOAT · Pioneer · Alice',
    'Tooltip should format honor, tier, and name simultaneously'
  );

  // Test decorating nav__user-btn directly with dual slots
  var mockNavBtn = {
    tagName: 'BUTTON',
    className: 'nav__user-btn',
    classList: {
      _classes: new Set(['nav__user-btn']),
      add: function(c) { this._classes.add(c); },
      remove: function(c) { this._classes.delete(c); },
      contains: function(c) { return this._classes.has(c); }
    },
    attributes: {},
    setAttribute: function(k, v) { this.attributes[k] = String(v); },
    getAttribute: function(k) { return this.attributes[k]; },
    removeAttribute: function(k) { delete this.attributes[k]; },
    children: [],
    appendChild: function(ch) { this.children.push(ch); ch.parentElement = this; return ch; },
    querySelector: function(sel) {
      return this.children.find(function(c) { return c.className && c.className.includes(sel.replace('.', '')); }) || null;
    }
  };

  var decoratedNav = window.applyAvatarDecoration(mockNavBtn, 'goat:south-africa', 'pioneer');
  assert.strictEqual(decoratedNav, mockNavBtn, 'Should decorate nav button in-place without wrapping in outer span');
  assert(mockNavBtn.classList.contains('avatar-frame--crown'), 'Should have avatar-frame--crown class');
  assert(mockNavBtn.classList.contains('avatar-frame--pioneer'), 'Should have avatar-frame--pioneer class');
  assert(mockNavBtn.classList.contains('is-pioneer'), 'Should have is-pioneer class');
  assert.strictEqual(mockNavBtn.getAttribute('data-equipped-title'), 'goat:south-africa');
  assert.strictEqual(mockNavBtn.getAttribute('data-equipped-tier'), 'tier:pioneer');

  console.log('✓ decorations.js module tests passed.');
}

// 3. Test CSS style rules in style.css
function testCssRules() {
  console.log('\n[3] Testing CSS rules in public/css/style.css...');
  var css = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');

  assert(css.includes('.avatar-frame'), 'Should define .avatar-frame');
  assert(css.includes('.avatar-deco--crown'), 'Should define .avatar-deco--crown');
  assert(css.includes('.avatar-deco--star'), 'Should define .avatar-deco--star');
  assert(css.includes('.avatar-deco--compass'), 'Should define .avatar-deco--compass');
  assert(css.includes('.avatar-deco--pioneer'), 'Should define .avatar-deco--pioneer');
  assert(css.includes('.avatar-deco--scout'), 'Should define .avatar-deco--scout');
  assert(css.includes('.avatar-deco--explorer'), 'Should define .avatar-deco--explorer');
  assert(css.includes('.avatar-deco--navigator'), 'Should define .avatar-deco--navigator');
  assert(css.includes('.avatar-deco--trailblazer'), 'Should define .avatar-deco--trailblazer');
  assert(css.includes('.avatar-deco--legend'), 'Should define .avatar-deco--legend');
  assert(css.includes('.avatar-deco--sovereign'), 'Should define .avatar-deco--sovereign');
  assert(css.includes('.avatar-frame--pioneer'), 'Should define .avatar-frame--pioneer');
  assert(css.includes('.avatar-frame--sovereign'), 'Should define .avatar-frame--sovereign');
  assert(css.includes('.journey-roadmap'), 'Should define .journey-roadmap for stepped progression');
  assert(css.includes('.journey-track'), 'Should define .journey-track');
  assert(css.includes('.journey-node'), 'Should define .journey-node');
  assert(css.includes('.journey-node.is-next-target'), 'Should define .journey-node.is-next-target for highlighted milestone');
  assert(css.includes('pulse-next-target'), 'Should define pulse-next-target animation');
  assert(css.includes('.journey-node__next-tag'), 'Should define .journey-node__next-tag');
  assert(css.includes('.journey-node__badge--next'), 'Should define .journey-node__badge--next');
  assert(css.includes('.journey-node__progress-bar'), 'Should define .journey-node__progress-bar for next challenge visual progress');
  assert(css.includes('.milestone-modal-overlay'), 'Should define .milestone-modal-overlay for celebration');
  assert(css.includes('.titles-grid'), 'Should define .titles-grid');
  assert(css.includes('.title-card'), 'Should define .title-card');
  assert(css.includes('.title-card.is-unlocked'), 'Should define .title-card.is-unlocked');
  assert(css.includes('.title-card.is-equipped'), 'Should define .title-card.is-equipped');
  assert(css.includes('.profile-top-toast'), 'Should define .profile-top-toast for top notifications');
  assert(css.includes('.hero__stats-avatars .avatar-frame'), 'Should define .hero__stats-avatars .avatar-frame for homepage hero');
  assert(css.includes('.contrib-panel__title-badge'), 'Should define .contrib-panel__title-badge for drawer');

  // Ensure .nav__user-btn is not overflow: hidden
  var navBtnMatch = css.match(/\.nav__user-btn\s*\{([^}]+)\}/);
  assert(navBtnMatch, '.nav__user-btn should be styled');
  assert(navBtnMatch[1].includes('overflow: visible'), '.nav__user-btn must have overflow: visible to show crowns');

  console.log('✓ CSS rule tests passed.');
}

// 4. Test API handlers integration
function testApiIntegrations() {
  console.log('\n[4] Testing API handlers integration...');
  var tursoCode = fs.readFileSync(path.join(__dirname, '../api/_lib/turso.js'), 'utf8');
  assert(tursoCode.includes('ALTER TABLE users ADD COLUMN equipped_title TEXT'), 'turso.js must contain equipped_title migration');
  assert(tursoCode.includes('ALTER TABLE users ADD COLUMN equipped_tier TEXT'), 'turso.js must contain equipped_tier migration');
  assert(tursoCode.includes('u.equipped_title'), 'getSessionUser must query u.equipped_title');
  assert(tursoCode.includes('u.equipped_tier'), 'getSessionUser must query u.equipped_tier');

  var profileCode = fs.readFileSync(path.join(__dirname, '../api/profile.js'), 'utf8');
  assert(profileCode.includes("action === 'titles'"), "profile.js must handle action === 'titles'");
  assert(profileCode.includes("action === 'equip-title'"), "profile.js must handle action === 'equip-title'");
  assert(profileCode.includes("action === 'equip-tier'"), "profile.js must handle action === 'equip-tier'");
  assert(profileCode.includes("titles: titlesData.titles"), "profile.js must return titles directly in GET /api/profile");
  assert(profileCode.includes("tiers: titlesData.tiers"), "profile.js must return tiers directly in GET /api/profile");
  assert(profileCode.includes("calculateUserTitles(user.id, null, {"), "profile.js must compute titles from batch results without redundant DB round-trip");

  var subCode = fs.readFileSync(path.join(__dirname, '../api/submissions.js'), 'utf8');
  assert(subCode.includes('u.equipped_title'), 'submissions.js must select u.equipped_title');
  assert(subCode.includes('u.equipped_tier'), 'submissions.js must select u.equipped_tier');
  assert(subCode.includes('equipped_title: (row[4] && row[4].value)'), 'submissions.js must map equipped_title');
  assert(subCode.includes('equipped_tier: (row[5] && row[5].value)'), 'submissions.js must map equipped_tier');

  var usersCode = fs.readFileSync(path.join(__dirname, '../api/users.js'), 'utf8');
  assert(usersCode.includes('equipped_title'), 'users.js must include equipped_title');
  assert(usersCode.includes('equipped_tier'), 'users.js must include equipped_tier');

  var profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
  assert(profileHtml.includes('id="titles-card"'), 'profile.html must contain titles-card');
  assert(profileHtml.includes('id="journey-section"'), 'profile.html must contain journey-section');
  assert(profileHtml.includes('id="honors-section"'), 'profile.html must contain honors-section');
  assert(profileHtml.includes('js/decorations.js'), 'profile.html must load decorations.js');
  assert(profileHtml.includes('initUserTitles'), 'profile.html must support synchronous initUserTitles');
  assert(profileHtml.includes('renderJourneyRoadmap'), 'profile.html must define renderJourneyRoadmap');
  assert(profileHtml.includes('is-next-target'), 'profile.html must assign is-next-target to immediate milestone');
  assert(profileHtml.includes('journey-node__next-tag'), 'profile.html must render Next Challenge tag for immediate milestone');
  assert(profileHtml.includes('journey-node__badge--next'), 'profile.html must render Next Challenge icon badge for immediate milestone');
  assert(profileHtml.includes('journey-node__progress-bar'), 'profile.html must render progress bar for next challenge');
  assert(!profileHtml.includes('🎯'), 'profile.html must NOT contain target emoji');
  assert(profileHtml.includes('loadUserTitles'), 'profile.html must call loadUserTitles as fallback');
  assert(profileHtml.includes('showTopToast'), 'profile.html must define showTopToast');
  assert(!profileHtml.includes('id="titles-feedback"'), 'profile.html should not have old bottom feedback element');

  var mySubHtml = fs.readFileSync(path.join(__dirname, '../public/my-submissions.html'), 'utf8');
  assert(mySubHtml.includes('checkMilestoneCelebration'), 'my-submissions.html must check for milestone celebrations');
  assert(mySubHtml.includes('showMilestoneCelebrationModal'), 'my-submissions.html must define showMilestoneCelebrationModal');

  // Verify atomic reveal: profile-content unhidden after rendering
  var unhideIdx = profileHtml.indexOf("document.getElementById('profile-content').style.display = ''");
  var renderDecoIdx = profileHtml.indexOf("renderProfileDecoration(u.equipped_title");
  var notesIdx = profileHtml.indexOf("renderCountryNotes(data.notes || [])");
  assert(unhideIdx > renderDecoIdx, 'profile-content must be unhidden after renderProfileDecoration');
  assert(unhideIdx > notesIdx, 'profile-content must be unhidden after renderCountryNotes');

  var indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  var decoIdx = indexHtml.indexOf('js/decorations.js');
  var authIdx = indexHtml.indexOf('js/auth.js');
  assert(decoIdx !== -1 && authIdx !== -1 && decoIdx < authIdx, 'index.html must load decorations.js before auth.js');

  var authJs = fs.readFileSync(path.join(__dirname, '../public/js/auth.js'), 'utf8');
  assert(authJs.includes('applyAvatarDecoration(userBtn'), 'auth.js must call applyAvatarDecoration on userBtn');

  var profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
  assert(profileHtml.includes('id="titles-card"'), 'profile.html must contain titles-card');
  assert(profileHtml.includes('js/decorations.js'), 'profile.html must load decorations.js');
  assert(profileHtml.includes('initUserTitles'), 'profile.html must support synchronous initUserTitles');
  assert(profileHtml.includes('loadUserTitles'), 'profile.html must call loadUserTitles as fallback');
  assert(profileHtml.includes('showTopToast'), 'profile.html must define showTopToast');
  assert(!profileHtml.includes('id="titles-feedback"'), 'profile.html should not have old bottom feedback element');

  // Verify atomic reveal: profile-content unhidden after rendering
  var unhideIdx = profileHtml.indexOf("document.getElementById('profile-content').style.display = ''");
  var renderDecoIdx = profileHtml.indexOf("renderProfileDecoration(u.equipped_title)");
  var notesIdx = profileHtml.indexOf("renderCountryNotes(data.notes || [])");
  assert(unhideIdx > renderDecoIdx, 'profile-content must be unhidden after renderProfileDecoration');
  assert(unhideIdx > notesIdx, 'profile-content must be unhidden after renderCountryNotes');

  var indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  var decoIdx = indexHtml.indexOf('js/decorations.js');
  var authIdx = indexHtml.indexOf('js/auth.js');
  assert(decoIdx !== -1 && authIdx !== -1 && decoIdx < authIdx, 'index.html must load decorations.js before auth.js');

  var authJs = fs.readFileSync(path.join(__dirname, '../public/js/auth.js'), 'utf8');
  assert(authJs.includes('applyAvatarDecoration(userBtn'), 'auth.js must call applyAvatarDecoration on userBtn');

  console.log('✓ API handlers integration tests passed.');
}

// 5. Test bundled GET /api/profile endpoint
async function testProfileHandlerBundledResponse() {
  console.log('\n[5] Testing profile handler bundled response...');
  var turso = require('../api/_lib/turso.js');

  var origGetSessionUser = turso.getSessionUser;
  var origTursoBatch = turso.tursoBatch;
  var origEnsureSchema = turso.ensureSchema;

  try {
    turso.ensureSchema = async function() {};
    turso.getSessionUser = async function() {
      return {
        id: 'u-tester',
        username: 'Tester',
        avatar_url: 'https://example.com/avatar.png',
        equipped_title: 'pioneer',
        role: 'user',
        display_name: 'SuperTester'
      };
    };
    turso.tursoBatch = async function(queries) {
      // Return mock results for the 7 batch queries in GET /api/profile
      return [
        // 0: status breakdown (approved: 22, pending: 1)
        { rows: [[{ value: 'approved' }, { value: '22' }], [{ value: 'pending' }, { value: '1' }]] },
        // 1: hidden
        { rows: [[{ value: '0' }]] },
        // 2: trash
        { rows: [[{ value: '0' }]] },
        // 3: countries
        { rows: [[{ value: 'japan' }, { value: 'Japan' }, { value: 'jp' }]] },
        // 4: submissions per country, user
        {
          rows: [
            [{ value: 'japan' }, { value: 'u-tester' }, { value: '22' }],
            [{ value: 'japan' }, { value: 'u-other' }, { value: '10' }]
          ]
        },
        // 5: top reaction
        { rows: [[{ value: 'sub-99' }, { value: '6' }]] },
        // 6: notes
        {
          cols: [{ name: 'country_id' }, { name: 'name' }, { name: 'cnt' }, { name: 'note' }, { name: 'status' }],
          rows: [
            [{ value: 'japan' }, { value: 'Japan' }, { value: '22' }, { value: 'Best poles in Japan' }, { value: 'approved' }]
          ]
        }
      ];
    };

    delete require.cache[require.resolve('../api/profile.js')];
    var profileHandler = require('../api/profile.js');

    var mockReq = { method: 'GET', query: {}, headers: {} };
    var mockRes = {
      statusCode: 200,
      headers: {},
      setHeader: function(k, v) { this.headers[k] = v; },
      status: function(code) { this.statusCode = code; return this; },
      json: function(payload) { this.body = payload; return this; }
    };

    await profileHandler(mockReq, mockRes);

    assert.strictEqual(mockRes.statusCode, 200, 'GET /api/profile should return 200');
    assert(mockRes.body, 'Response body should exist');
    assert.strictEqual(mockRes.body.user.username, 'Tester', 'Username should match');
    assert.strictEqual(mockRes.body.user.equipped_title, 'pioneer', 'equipped_title should be in user');
    assert.strictEqual(mockRes.body.stats.approved, 22, 'Approved stats should be 22');
    assert.strictEqual(mockRes.body.stats.total, 23, 'Total stats should be 23');
    assert.strictEqual(mockRes.body.rank.position, 1, 'User should be rank #1');
    assert.strictEqual(mockRes.body.rank.total_contributors, 2, 'Total contributors should be 2');
    assert.strictEqual(mockRes.body.notes.length, 1, 'Should return notes');
    assert.strictEqual(mockRes.body.notes[0].note, 'Best poles in Japan', 'Note text should match');

    // Key assertion: titles bundled directly in response
    assert(Array.isArray(mockRes.body.titles), 'titles must be bundled in GET /api/profile response');
    var pioneerTitle = mockRes.body.titles.find(t => t.id === 'tier:pioneer');
    assert(pioneerTitle, 'Pioneer title should exist');
    assert.strictEqual(pioneerTitle.unlocked, true, 'Pioneer title should be unlocked with 22 submissions');
    assert.strictEqual(pioneerTitle.name, 'Pioneer', 'Pioneer name should be Pioneer');

    console.log('✓ Profile handler bundled response and in-memory rank tests passed.');
  } finally {
    turso.getSessionUser = origGetSessionUser;
    turso.tursoBatch = origTursoBatch;
    turso.ensureSchema = origEnsureSchema;
  }
}

// 6. Test avatar reset, layout clearance, and fallback initial unification
function testAvatarResetAndFallbackUnification() {
  console.log('\n[6] Testing avatar reset, layout clearance, and fallback initial unification...');
  var profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
  var css = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');
  var authJs = fs.readFileSync(path.join(__dirname, '../public/js/auth.js'), 'utf8');
  var indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  var reviewHtml = fs.readFileSync(path.join(__dirname, '../public/review.html'), 'utf8');
  var decorationsJs = fs.readFileSync(path.join(__dirname, '../public/js/decorations.js'), 'utf8');
  var profileApi = fs.readFileSync(path.join(__dirname, '../api/profile.js'), 'utf8');
  var authApi = fs.readFileSync(path.join(__dirname, '../api/auth.js'), 'utf8');

  // 1. Top-toast notification for avatar feedback (no abrupt bottom popup)
  assert(profileHtml.includes('showTopToast(msg'), 'showAvatarFeedback must trigger showTopToast');

  // 2. Reset button layout clearance: isolated box + z-index: 10
  assert(profileHtml.includes('class="profile-avatar-box"'), 'profile.html must wrap avatar in .profile-avatar-box');
  assert(css.includes('.profile-avatar-box'), 'style.css must define .profile-avatar-box');
  var resetMatch = css.match(/\.profile-avatar-reset\s*\{([^}]+)\}/);
  assert(resetMatch && resetMatch[1].includes('z-index: 10'), '.profile-avatar-reset must have z-index: 10 to never be obscured');

  // 3. Default avatar & reset contract: never use Discord embed robot icons; use GeoGuide initial avatar badge
  assert(!authApi.includes("embed/avatars"), 'api/auth.js must NOT set Discord embed icons as avatarUrl');
  assert(profileApi.includes("cdn.discordapp.com/embed/avatars"), 'api/profile.js reset-avatar must clear Discord embed icons to null');

  // 4. Unified fallback initials: (display_name || username)
  assert(authJs.includes("user.display_name || user.username"), 'auth.js must prioritize display_name over username for nav initial');
  assert(authJs.includes("embed/avatars"), 'auth.js must treat embed/avatars as fallback initial');
  assert(profileHtml.includes("effectiveName.charAt(0)"), 'profile.html must derive avatar fallback initial from effective name');
  assert(profileHtml.includes("embed/avatars"), 'profile.html must treat embed/avatars as fallback initial');
  assert(indexHtml.includes("u.display_name || u.username"), 'index.html hero top contributors must prioritize display_name');
  assert(indexHtml.includes("embed/avatars"), 'index.html must treat embed/avatars as fallback initial');
  assert(indexHtml.includes("node.display_name || node.username"), 'index.html constellation canvas must prioritize display_name');
  assert(reviewHtml.includes("u.display_name || u.username"), 'review.html user card initial must prioritize display_name');
  assert(reviewHtml.includes("embed/avatars"), 'review.html must treat embed/avatars as fallback initial');
  assert(decorationsJs.includes("opts.displayName || opts.username"), 'decorations.js createDecoratedAvatar must prioritize displayName');
  assert(decorationsJs.includes("embed/avatars"), 'decorations.js must treat embed/avatars as fallback initial');

  // 5. Dynamic onboarding encouragement subtitle on profile page
  assert(profileHtml.includes('id="titles-desc"'), 'profile.html must define #titles-desc container');
  assert(profileHtml.includes('unlockedCount === 0'), 'profile.html must dynamically check unlockedCount for encouraging subtitle');
  assert(profileHtml.includes('Welcome, explorer!'), 'profile.html must display encouraging copy for 0-unlocked users');

  // 6. Unified avatar hover tooltips across all site touchpoints
  assert(decorationsJs.includes('formatAvatarTooltip'), 'decorations.js must export formatAvatarTooltip');
  assert(authJs.includes('formatAvatarTooltip'), 'auth.js nav button must use formatAvatarTooltip');
  assert(indexHtml.includes('formatAvatarTooltip'), 'index.html hero top contributors and canvas must use formatAvatarTooltip');
  assert(reviewHtml.includes('formatAvatarTooltip'), 'review.html user cards must use formatAvatarTooltip');
  assert(profileHtml.includes('formatAvatarTooltip'), 'profile.html hero avatar must use formatAvatarTooltip');

  console.log('✓ Avatar reset, layout clearance, fallback initial, and encouragement subtitle tests passed.');
}

async function main() {
  await testTitlesCalculation();
  testClientDecorations();
  testCssRules();
  testApiIntegrations();
  await testProfileHandlerBundledResponse();
  testAvatarResetAndFallbackUnification();
  console.log('\n========================================');
  console.log('== ALL USER TITLES TESTS PASSED (100%) ==');
  console.log('========================================');
}

main().catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});

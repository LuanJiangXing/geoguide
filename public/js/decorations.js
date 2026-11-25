/**
 * GeoGuide User Titles & Avatar Decorations
 * Elegant, vector-based cartographic badges and crowns (avoiding tacky system emojis).
 */
(function() {
  'use strict';

  // SVG Assets (Designed specifically for cartographic aesthetic: warm gold, bronze, crisp lines)
  var CROWN_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 40 28" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<defs>'
    + '  <linearGradient id="crown-gold" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#fae17d"/>'
    + '    <stop offset="50%" stop-color="#d4af37"/>'
    + '    <stop offset="100%" stop-color="#9a7b1c"/>'
    + '  </linearGradient>'
    + '  <linearGradient id="crown-shadow" x1="0%" y1="0%" x2="0%" y2="100%">'
    + '    <stop offset="0%" stop-color="#b8860b"/>'
    + '    <stop offset="100%" stop-color="#694605"/>'
    + '  </linearGradient>'
    + '</defs>'
    // Crown peaks: 3 prominent peaks with faceted shading
    + '<path d="M4 21L7 9L15 15L20 4L25 15L33 9L36 21Z" fill="url(#crown-gold)" stroke="#5c3f07" stroke-width="1.2" stroke-linejoin="round"/>'
    + '<path d="M15 15L20 4L25 15L20 18Z" fill="#fff" fill-opacity="0.25"/>'
    + '<path d="M7 9L4 21H12L15 15Z" fill="url(#crown-shadow)" fill-opacity="0.3"/>'
    + '<path d="M33 9L36 21H28L25 15Z" fill="url(#crown-shadow)" fill-opacity="0.3"/>'
    // Jewel beads on peaks
    + '<circle cx="4" cy="9" r="1.8" fill="#fff" stroke="#5c3f07" stroke-width="0.8"/>'
    + '<circle cx="20" cy="4" r="2.2" fill="#e63946" stroke="#5c3f07" stroke-width="0.8"/>'
    + '<circle cx="36" cy="9" r="1.8" fill="#fff" stroke="#5c3f07" stroke-width="0.8"/>'
    // Base headband
    + '<rect x="3" y="20.5" width="34" height="6.5" rx="1.5" fill="url(#crown-shadow)" stroke="#5c3f07" stroke-width="1"/>'
    + '<line x1="5" y1="23.5" x2="35" y2="23.5" stroke="#fae17d" stroke-width="0.8"/>'
    + '</svg>';

  var STAR_MEDAL_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<defs>'
    + '  <linearGradient id="star-gold-l" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#fff1a8"/>'
    + '    <stop offset="100%" stop-color="#d4af37"/>'
    + '  </linearGradient>'
    + '  <linearGradient id="star-gold-d" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#b8860b"/>'
    + '    <stop offset="100%" stop-color="#7a5204"/>'
    + '  </linearGradient>'
    + '</defs>'
    + '<circle cx="12" cy="12" r="10.5" fill="#2d2a26" stroke="#d4af37" stroke-width="1.5"/>'
    // 4-point faceted nautical star
    + '<path d="M12 2L14 9.5L12 12Z" fill="url(#star-gold-l)"/>'
    + '<path d="M12 2L10 9.5L12 12Z" fill="url(#star-gold-d)"/>'
    + '<path d="M22 12L14.5 14L12 12Z" fill="url(#star-gold-l)"/>'
    + '<path d="M22 12L14.5 10L12 12Z" fill="url(#star-gold-d)"/>'
    + '<path d="M12 22L10 14.5L12 12Z" fill="url(#star-gold-l)"/>'
    + '<path d="M12 22L14 14.5L12 12Z" fill="url(#star-gold-d)"/>'
    + '<path d="M2 12L9.5 10L12 12Z" fill="url(#star-gold-l)"/>'
    + '<path d="M2 12L9.5 14L12 12Z" fill="url(#star-gold-d)"/>'
    + '<circle cx="12" cy="12" r="2" fill="#fff" stroke="#7a5204" stroke-width="0.8"/>'
    + '</svg>';

  var COMPASS_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="12" cy="12" r="10.5" fill="#fcfaf7" stroke="#8c6221" stroke-width="1.5"/>'
    + '<circle cx="12" cy="12" r="8.5" fill="none" stroke="#d4af37" stroke-width="0.8" stroke-dasharray="1 1.5"/>'
    // Needle
    + '<polygon points="12,4 14.5,12 12,11" fill="#c62828"/>'
    + '<polygon points="12,4 9.5,12 12,11" fill="#e53935"/>'
    + '<polygon points="12,20 14.5,12 12,13" fill="#546e7a"/>'
    + '<polygon points="12,20 9.5,12 12,13" fill="#78909c"/>'
    + '<circle cx="12" cy="12" r="1.5" fill="#8c6221"/>'
    + '</svg>';

  var PIONEER_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<defs>'
    + '  <linearGradient id="pioneer-gold" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#fff6bd"/>'
    + '    <stop offset="35%" stop-color="#ffd700"/>'
    + '    <stop offset="70%" stop-color="#d4af37"/>'
    + '    <stop offset="100%" stop-color="#8a6713"/>'
    + '  </linearGradient>'
    + '  <linearGradient id="pioneer-emerald" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#1b4d2a"/>'
    + '    <stop offset="50%" stop-color="#0e341b"/>'
    + '    <stop offset="100%" stop-color="#071e0f"/>'
    + '  </linearGradient>'
    + '</defs>'
    // Gleaming sculpted gold laurel wreath (left branch)
    + '<path d="M5 21C3.5 17 4 12 7 8C7 11 8 13 9.5 14C7 16.5 6.5 19.5 8 23Z" fill="url(#pioneer-gold)"/>'
    + '<path d="M3 15C2.5 12 4 9 6 7C6 9.5 7 11 8 12C6 13.5 5 14.5 5.5 16.5Z" fill="#ffe270"/>'
    + '<path d="M7 11C6.2 8.5 7.5 6 9.5 4.5C9.5 7 10.5 8.5 11.5 9.5C9.8 10.5 8.2 11.5 7 11Z" fill="url(#pioneer-gold)"/>'
    // Gleaming sculpted gold laurel wreath (right branch)
    + '<path d="M27 21C28.5 17 28 12 25 8C25 11 24 13 22.5 14C25 16.5 25.5 19.5 24 23Z" fill="url(#pioneer-gold)"/>'
    + '<path d="M29 15C29.5 12 28 9 26 7C26 9.5 25 11 24 12C26 13.5 27 14.5 26.5 16.5Z" fill="#ffe270"/>'
    + '<path d="M25 11C25.8 8.5 24.5 6 22.5 4.5C22.5 7 21.5 8.5 20.5 9.5C22.2 10.5 23.8 11.5 25 11Z" fill="url(#pioneer-gold)"/>'
    // Imperial Emerald medallion with multi-layer gold bezel
    + '<circle cx="16" cy="16" r="11.5" fill="url(#pioneer-emerald)" stroke="url(#pioneer-gold)" stroke-width="1.8"/>'
    + '<circle cx="16" cy="16" r="9.2" fill="none" stroke="#fff3a8" stroke-width="0.75" stroke-dasharray="1.5 1"/>'
    // 8-point faceted radiant gold star
    + '<polygon points="16,6.2 14.2,14.2 16,16" fill="#fffbe0"/>'
    + '<polygon points="16,6.2 17.8,14.2 16,16" fill="#ffd700"/>'
    + '<polygon points="16,25.8 14.2,17.8 16,16" fill="#9e7514"/>'
    + '<polygon points="16,25.8 17.8,17.8 16,16" fill="#fffbe0"/>'
    + '<polygon points="25.8,16 17.8,14.2 16,16" fill="#fffbe0"/>'
    + '<polygon points="25.8,16 17.8,17.8 16,16" fill="#9e7514"/>'
    + '<polygon points="6.2,16 14.2,14.2 16,16" fill="#ffd700"/>'
    + '<polygon points="6.2,16 14.2,17.8 16,16" fill="#fffbe0"/>'
    + '<polygon points="16,16 17.2,14.8 22.8,9.2 16.2,15.8" fill="#ffe885"/>'
    + '<polygon points="16,16 14.8,14.8 9.2,9.2 15.8,15.8" fill="#d4af37"/>'
    + '<polygon points="16,16 17.2,17.2 22.8,22.8 16.2,16.2" fill="#8a6713"/>'
    + '<polygon points="16,16 14.8,17.2 9.2,22.8 15.8,16.2" fill="#ffd700"/>'
    // Center diamond gem core
    + '<circle cx="16" cy="16" r="2.4" fill="#ffffff" stroke="#9a7b1c" stroke-width="0.8"/>'
    + '<circle cx="15.3" cy="15.3" r="0.7" fill="#fff"/>'
    // Bottom regal ribbon bow
    + '<path d="M10.5 26.5C13 28.5 19 28.5 21.5 26.5C19 24.8 13 24.8 10.5 26.5Z" fill="url(#pioneer-gold)"/>'
    + '<circle cx="16" cy="26.2" r="1.3" fill="#fffbe0"/>'
    + '</svg>';

  // Tier 1 (1 meta): Scout (Bronze/olive seedling & compass marker)
  var SCOUT_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="12" cy="12" r="10.5" fill="#2d3b2d" stroke="#a4783b" stroke-width="1.5"/>'
    + '<circle cx="12" cy="12" r="8.5" fill="none" stroke="#d4af37" stroke-width="0.7" stroke-dasharray="1.5 1"/>'
    + '<path d="M12 4.5C12 4.5 15.5 8.5 15.5 12C15.5 14 14 15.5 12 15.5C10 15.5 8.5 14 8.5 12C8.5 8.5 12 4.5 12 4.5Z" fill="#529b52"/>'
    + '<path d="M12 4.5C12 4.5 12 12 12 15.5C10 15.5 8.5 14 8.5 12C8.5 8.5 12 4.5 12 4.5Z" fill="#3a703a"/>'
    + '<circle cx="12" cy="12" r="1.6" fill="#f4d06f" stroke="#5c3f07" stroke-width="0.6"/>'
    + '</svg>';

  // Tier 2 (5 metas): Explorer (Silver 4-point compass rose)
  var EXPLORER_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="12" cy="12" r="10.5" fill="#243342" stroke="#b0bec5" stroke-width="1.5"/>'
    + '<circle cx="12" cy="12" r="8.5" fill="none" stroke="#cfd8dc" stroke-width="0.75" stroke-dasharray="1 1.5"/>'
    + '<polygon points="12,3.5 13.8,10.2 12,12" fill="#eceff1"/>'
    + '<polygon points="12,3.5 10.2,10.2 12,12" fill="#90a4ae"/>'
    + '<polygon points="12,20.5 13.8,13.8 12,12" fill="#78909c"/>'
    + '<polygon points="12,20.5 10.2,13.8 12,12" fill="#b0bec5"/>'
    + '<polygon points="20.5,12 13.8,10.2 12,12" fill="#eceff1"/>'
    + '<polygon points="20.5,12 13.8,13.8 12,12" fill="#90a4ae"/>'
    + '<polygon points="3.5,12 10.2,10.2 12,12" fill="#b0bec5"/>'
    + '<polygon points="3.5,12 10.2,13.8 12,12" fill="#78909c"/>'
    + '<circle cx="12" cy="12" r="1.8" fill="#fff" stroke="#546e7a" stroke-width="0.8"/>'
    + '</svg>';

  // Tier 3 (10 metas): Navigator (Radiant Gold & cobalt 6-point celestial star)
  var NAVIGATOR_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="12" cy="12" r="10.5" fill="#152642" stroke="#d4af37" stroke-width="1.5"/>'
    + '<circle cx="12" cy="12" r="8.5" fill="none" stroke="#fae17d" stroke-width="0.8" stroke-dasharray="2 1"/>'
    + '<polygon points="12,3 13.5,9.5 12,12" fill="#fff5b8"/>'
    + '<polygon points="12,3 10.5,9.5 12,12" fill="#d4af37"/>'
    + '<polygon points="12,21 13.5,14.5 12,12" fill="#9e7514"/>'
    + '<polygon points="12,21 10.5,14.5 12,12" fill="#fff5b8"/>'
    + '<polygon points="19.8,7.5 14.8,11 12,12" fill="#fff5b8"/>'
    + '<polygon points="19.8,7.5 13.5,13.5 12,12" fill="#d4af37"/>'
    + '<polygon points="4.2,16.5 9.2,13 12,12" fill="#9e7514"/>'
    + '<polygon points="4.2,16.5 10.5,10.5 12,12" fill="#fff5b8"/>'
    + '<polygon points="19.8,16.5 13.5,13.5 12,12" fill="#d4af37"/>'
    + '<polygon points="19.8,16.5 14.8,11 12,12" fill="#9e7514"/>'
    + '<polygon points="4.2,7.5 10.5,10.5 12,12" fill="#fff5b8"/>'
    + '<polygon points="4.2,7.5 9.2,13 12,12" fill="#d4af37"/>'
    + '<circle cx="12" cy="12" r="2.2" fill="#fae17d" stroke="#5c3f07" stroke-width="0.8"/>'
    + '</svg>';

  // Tier 5 (50 metas): Trailblazer (Golden laurel wreath & radiant sapphire medallion)
  var TRAILBLAZER_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<path d="M5 21C3.5 17 4 12 7 8C7 11 8 13 9.5 14C7 16.5 6.5 19.5 8 23Z" fill="#b8860b"/>'
    + '<path d="M3 15C2.5 12 4 9 6 7C6 9.5 7 11 8 12C6 13.5 5 14.5 5.5 16.5Z" fill="#ffd700"/>'
    + '<path d="M27 21C28.5 17 28 12 25 8C25 11 24 13 22.5 14C25 16.5 25.5 19.5 24 23Z" fill="#b8860b"/>'
    + '<path d="M29 15C29.5 12 28 9 26 7C26 9.5 25 11 24 12C26 13.5 27 14.5 26.5 16.5Z" fill="#ffd700"/>'
    + '<circle cx="16" cy="16" r="11.5" fill="#0d2b59" stroke="#ffd700" stroke-width="1.8"/>'
    + '<circle cx="16" cy="16" r="9.2" fill="none" stroke="#fff1a8" stroke-width="0.75" stroke-dasharray="1.5 1"/>'
    + '<polygon points="16,7 14.4,14.4 16,16" fill="#ffffff"/>'
    + '<polygon points="16,7 17.6,14.4 16,16" fill="#ffd700"/>'
    + '<polygon points="16,25 14.4,17.6 16,16" fill="#8c6221"/>'
    + '<polygon points="16,25 17.6,17.6 16,16" fill="#ffffff"/>'
    + '<polygon points="25,16 17.6,14.4 16,16" fill="#ffffff"/>'
    + '<polygon points="25,16 17.6,17.6 16,16" fill="#8c6221"/>'
    + '<polygon points="7,16 14.4,14.4 16,16" fill="#ffd700"/>'
    + '<polygon points="7,16 14.4,17.6 16,16" fill="#ffffff"/>'
    + '<circle cx="16" cy="16" r="2.2" fill="#fff" stroke="#ffd700" stroke-width="0.8"/>'
    + '<path d="M11.5 26.5C13.5 28.2 18.5 28.2 20.5 26.5C18.5 25.2 13.5 25.2 11.5 26.5Z" fill="#ffd700"/>'
    + '</svg>';

  // Tier 6 (100 metas): Cartographer Legend (Imperial purple & celestial sunburst crown)
  var LEGEND_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<circle cx="16" cy="16" r="14.5" fill="#300d47" stroke="#ffd700" stroke-width="1.8"/>'
    + '<circle cx="16" cy="16" r="12.2" fill="none" stroke="#fae17d" stroke-width="0.8" stroke-dasharray="2 1"/>'
    + '<path d="M16 2L18 8L24 4L22 10L28 8L24 14L30 16L24 18L28 24L22 22L24 28L18 24L16 30L14 24L8 28L10 22L4 24L8 18L2 16L8 14L4 8L10 10L8 4L14 8Z" fill="#ffd700" fill-opacity="0.25"/>'
    + '<polygon points="16,5 14,14 16,16" fill="#ffffff"/>'
    + '<polygon points="16,5 18,14 16,16" fill="#ffd700"/>'
    + '<polygon points="16,27 14,18 16,16" fill="#b8860b"/>'
    + '<polygon points="16,27 18,18 16,16" fill="#ffffff"/>'
    + '<polygon points="27,16 18,14 16,16" fill="#ffffff"/>'
    + '<polygon points="27,16 18,18 16,16" fill="#b8860b"/>'
    + '<polygon points="5,16 14,14 16,16" fill="#ffd700"/>'
    + '<polygon points="5,16 14,18 16,16" fill="#ffffff"/>'
    + '<circle cx="16" cy="16" r="3.2" fill="#ffffff" stroke="#ffd700" stroke-width="1"/>'
    + '<circle cx="16" cy="16" r="1.4" fill="#a855f7"/>'
    + '</svg>';

  // Tier 7 (200 metas): Atlas Sovereign (Celestial armillary orbit & solar corona diamond crown)
  var SOVEREIGN_SVG = '<svg class="avatar-deco__svg" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">'
    + '<defs>'
    + '  <linearGradient id="sov-gold" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#fffbe0"/>'
    + '    <stop offset="30%" stop-color="#ffd700"/>'
    + '    <stop offset="70%" stop-color="#e6a100"/>'
    + '    <stop offset="100%" stop-color="#8f5c00"/>'
    + '  </linearGradient>'
    + '  <linearGradient id="sov-cosmos" x1="0%" y1="0%" x2="100%" y2="100%">'
    + '    <stop offset="0%" stop-color="#140f2d"/>'
    + '    <stop offset="50%" stop-color="#0b081a"/>'
    + '    <stop offset="100%" stop-color="#020108"/>'
    + '  </linearGradient>'
    + '</defs>'
    // 16-point Radiant Solar Corona / Astral Ray Burst
    + '<path d="M17 1L18.6 6.5L23.5 3.5L22.5 9.2L28.2 8.2L25.2 13.1L30.7 14.7L26.3 18.5L30.7 22.3L25.2 23.9L28.2 28.8L22.5 27.8L23.5 33.5L18.6 30.5L17 36L15.4 30.5L10.5 33.5L11.5 27.8L5.8 28.8L8.8 23.9L3.3 22.3L7.7 18.5L3.3 14.7L8.8 13.1L5.8 8.2L11.5 9.2L10.5 3.5L15.4 6.5Z" fill="url(#sov-gold)" fill-opacity="0.35"/>'
    // Orbital Armillary Ring 1 (Rotated ellipse)
    + '<ellipse cx="17" cy="17" rx="14.8" ry="6" transform="rotate(-30 17 17)" fill="none" stroke="url(#sov-gold)" stroke-width="1.1" stroke-dasharray="3 1.5"/>'
    // Orbital Armillary Ring 2 (Counter-rotated ellipse)
    + '<ellipse cx="17" cy="17" rx="14.8" ry="6" transform="rotate(30 17 17)" fill="none" stroke="#fff4b8" stroke-width="1.1" stroke-dasharray="3 1.5"/>'
    // Outer Beveled Golden Ring & Cosmic Disc
    + '<circle cx="17" cy="17" r="12.5" fill="url(#sov-cosmos)" stroke="url(#sov-gold)" stroke-width="2"/>'
    + '<circle cx="17" cy="17" r="10.2" fill="none" stroke="#ffe57f" stroke-width="0.8" stroke-dasharray="2 1"/>'
    // Celestial 8-point Royal Diamond Star
    + '<polygon points="17,7.2 15.2,15.2 17,17" fill="#ffffff"/>'
    + '<polygon points="17,7.2 18.8,15.2 17,17" fill="#ffd700"/>'
    + '<polygon points="17,26.8 15.2,18.8 17,17" fill="#b8860b"/>'
    + '<polygon points="17,26.8 18.8,18.8 17,17" fill="#ffffff"/>'
    + '<polygon points="26.8,17 18.8,15.2 17,17" fill="#ffffff"/>'
    + '<polygon points="26.8,17 18.8,18.8 17,17" fill="#b8860b"/>'
    + '<polygon points="7.2,17 15.2,15.2 17,17" fill="#ffd700"/>'
    + '<polygon points="7.2,17 15.2,18.8 17,17" fill="#ffffff"/>'
    + '<polygon points="17,17 18.2,15.8 23.5,10.5 17.2,16.8" fill="#fff5b8"/>'
    + '<polygon points="17,17 15.8,15.8 10.5,10.5 16.8,16.8" fill="#d4af37"/>'
    + '<polygon points="17,17 18.2,18.2 23.5,23.5 17.2,17.2" fill="#8f5c00"/>'
    + '<polygon points="17,17 15.8,18.2 10.5,23.5 16.8,17.2" fill="#ffd700"/>'
    // Center Radiant Diamond Core
    + '<circle cx="17" cy="17" r="3.2" fill="#ffffff" stroke="url(#sov-gold)" stroke-width="1"/>'
    + '<circle cx="17" cy="17" r="1.6" fill="#67e8f9"/>'
    + '<circle cx="16.3" cy="16.3" r="0.7" fill="#ffffff"/>'
    + '</svg>';

  /**
   * Standardized avatar hover tooltip:
   * Returns "[Honor Name] · [Tier Name] · [Effective Name]"
   * or whichever are equipped, or simply "[Effective Name]".
   *
   * @param {string} name
   * @param {string|null} [titleId]
   * @param {string|null} [tierId]
   * @returns {string}
   */
  function formatAvatarTooltip(name, titleId, tierId) {
    var effectiveName = (name || '').trim() || 'User';
    var parsedTitle = parseTitle(titleId);
    var parsedTier = parseTitle(tierId);

    // If titleId was actually a progression tier and tierId wasn't passed
    if (parsedTitle && parsedTitle.category === 'progression' && !parsedTier) {
      parsedTier = parsedTitle;
      parsedTitle = null;
    }

    var parts = [];
    if (parsedTitle && parsedTitle.name) parts.push(parsedTitle.name);
    if (parsedTier && parsedTier.name) parts.push(parsedTier.name);
    parts.push(effectiveName);

    return parts.join(' · ');
  }

  /**
   * Parse a titleId or tierId into a structured descriptor.
   */
  function parseTitle(titleId) {
    if (!titleId || typeof titleId !== 'string') return null;
    var trimmed = titleId.trim();
    if (!trimmed || trimmed === 'none') return null;

    if (trimmed.indexOf('goat:') === 0) {
      var countryId = trimmed.substring(5);
      var countryMeta = (window._countryMap && window._countryMap[countryId]) || {};
      var countryName = countryMeta.name || countryId.replace(/-/g, ' ').replace(/\b\w/g, function(l){ return l.toUpperCase(); });
      var flag = (countryMeta.flag || '').toLowerCase();
      // Fallback flag matching
      if (!flag && window.FLAG_OVERRIDES && window.FLAG_OVERRIDES[countryId]) {
        flag = window.FLAG_OVERRIDES[countryId];
      }
      return {
        id: trimmed,
        type: 'crown',
        category: 'honor',
        country_id: countryId,
        country_name: countryName,
        flag: flag,
        name: countryName + ' GOAT',
        tooltip: countryName + ' GOAT'
      };
    }

    if (trimmed === 'mastermind') {
      return {
        id: 'mastermind',
        type: 'star',
        category: 'honor',
        name: 'Mastermind',
        tooltip: 'Mastermind'
      };
    }

    if (trimmed === 'globetrotter') {
      return {
        id: 'globetrotter',
        type: 'compass',
        category: 'honor',
        name: 'Globetrotter',
        tooltip: 'Globetrotter'
      };
    }

    // Tier 1: Scout
    if (trimmed === 'tier:scout' || trimmed === 'scout') {
      return {
        id: 'tier:scout',
        type: 'scout',
        category: 'progression',
        name: 'Scout',
        tooltip: 'Scout'
      };
    }

    // Tier 2: Explorer
    if (trimmed === 'tier:explorer' || trimmed === 'explorer') {
      return {
        id: 'tier:explorer',
        type: 'explorer',
        category: 'progression',
        name: 'Explorer',
        tooltip: 'Explorer'
      };
    }

    // Tier 3: Navigator
    if (trimmed === 'tier:navigator' || trimmed === 'navigator') {
      return {
        id: 'tier:navigator',
        type: 'navigator',
        category: 'progression',
        name: 'Navigator',
        tooltip: 'Navigator'
      };
    }

    // Tier 4: Pioneer
    if (trimmed === 'tier:pioneer' || trimmed === 'pioneer') {
      return {
        id: 'tier:pioneer',
        type: 'pioneer',
        category: 'progression',
        name: 'Pioneer',
        tooltip: 'Pioneer'
      };
    }

    // Tier 5: Trailblazer
    if (trimmed === 'tier:trailblazer' || trimmed === 'trailblazer') {
      return {
        id: 'tier:trailblazer',
        type: 'trailblazer',
        category: 'progression',
        name: 'Trailblazer',
        tooltip: 'Trailblazer'
      };
    }

    // Tier 6: Cartographer Legend
    if (trimmed === 'tier:legend' || trimmed === 'legend') {
      return {
        id: 'tier:legend',
        type: 'legend',
        category: 'progression',
        name: 'Cartographer Legend',
        tooltip: 'Cartographer Legend'
      };
    }

    // Tier 7: Atlas Sovereign
    if (trimmed === 'tier:sovereign' || trimmed === 'sovereign') {
      return {
        id: 'tier:sovereign',
        type: 'sovereign',
        category: 'progression',
        name: 'Atlas Sovereign',
        tooltip: 'Atlas Sovereign'
      };
    }

    return null;
  }

  function _createDecoElement(parsed, isProfile) {
    if (!parsed) return null;
    var deco = document.createElement('span');
    deco.className = 'avatar-deco avatar-deco--' + parsed.type + (parsed.category === 'progression' ? ' avatar-deco--tier' : ' avatar-deco--honor');
    deco.setAttribute('aria-hidden', 'true');

    if (parsed.type === 'crown') {
      deco.innerHTML = CROWN_SVG;
      if (parsed.flag) {
        var flagImg = document.createElement('img');
        flagImg.className = 'avatar-deco__flag';
        flagImg.src = 'https://flagcdn.com/w40/' + encodeURIComponent(parsed.flag) + '.png';
        flagImg.alt = parsed.flag;
        flagImg.width = isProfile ? 28 : 16;
        flagImg.height = isProfile ? 19 : 11;
        flagImg.decoding = 'async';
        deco.appendChild(flagImg);
      }
    } else if (parsed.type === 'star') {
      deco.innerHTML = STAR_MEDAL_SVG;
    } else if (parsed.type === 'compass') {
      deco.innerHTML = COMPASS_SVG;
    } else if (parsed.type === 'pioneer') {
      deco.innerHTML = PIONEER_SVG;
    } else if (parsed.type === 'scout') {
      deco.innerHTML = SCOUT_SVG;
    } else if (parsed.type === 'explorer') {
      deco.innerHTML = EXPLORER_SVG;
    } else if (parsed.type === 'navigator') {
      deco.innerHTML = NAVIGATOR_SVG;
    } else if (parsed.type === 'trailblazer') {
      deco.innerHTML = TRAILBLAZER_SVG;
    } else if (parsed.type === 'legend') {
      deco.innerHTML = LEGEND_SVG;
    } else if (parsed.type === 'sovereign') {
      deco.innerHTML = SOVEREIGN_SVG;
    }

    return deco;
  }

  /**
   * Wrap an <img> avatar element (or a container) with an avatar frame and dual-slot decorations.
   *
   * @param {HTMLElement} avatarElement
   * @param {string|object|null} titleOrOpts  e.g. 'goat:south-africa', or options object
   * @param {string|object|null} [tierOrOpts]  e.g. 'tier:scout', or options object
   * @param {object} [maybeOpts]
   */
  function applyAvatarDecoration(avatarElement, titleOrOpts, tierOrOpts, maybeOpts) {
    if (!avatarElement) return;

    var titleId = null;
    var tierId = null;
    var options = {};

    if (titleOrOpts && typeof titleOrOpts === 'object' && !(titleOrOpts instanceof HTMLElement)) {
      titleId = titleOrOpts.equippedTitle || titleOrOpts.equipped_title || titleOrOpts.titleId || null;
      tierId = titleOrOpts.equippedTier || titleOrOpts.equipped_tier || titleOrOpts.tierId || null;
      options = titleOrOpts;
    } else {
      titleId = titleOrOpts || null;
      if (typeof tierOrOpts === 'string' || tierOrOpts === null) {
        tierId = tierOrOpts;
        options = maybeOpts || {};
      } else if (typeof tierOrOpts === 'object') {
        options = tierOrOpts || {};
        tierId = options.equippedTier || options.equipped_tier || options.tierId || null;
      }
    }

    // Route progression tier passed as titleId
    if (titleId && (String(titleId).indexOf('tier:') === 0 || titleId === 'pioneer')) {
      if (!tierId) {
        tierId = titleId;
        titleId = null;
      }
    }

    // Check if avatarElement is already a container (e.g. .nav__user-btn, .avatar-frame)
    var isContainer = avatarElement.classList.contains('nav__user-btn') || avatarElement.classList.contains('avatar-frame') || avatarElement.tagName === 'BUTTON';
    var targetFrame = isContainer ? avatarElement : (avatarElement.parentElement && avatarElement.parentElement.classList.contains('avatar-frame') ? avatarElement.parentElement : null);

    var userName = options.userName || options.displayName || (targetFrame ? targetFrame.getAttribute('data-user-name') : '') || '';

    if (!targetFrame) {
      var frame = document.createElement('span');
      frame.className = 'avatar-frame';
      if (avatarElement.parentNode) {
        avatarElement.parentNode.insertBefore(frame, avatarElement);
      }
      frame.appendChild(avatarElement);
      targetFrame = frame;
    }

    // Remove existing decorations
    var oldDecos = targetFrame.querySelectorAll ? targetFrame.querySelectorAll('.avatar-deco') : (targetFrame.querySelector && targetFrame.querySelector('.avatar-deco') ? [targetFrame.querySelector('.avatar-deco')] : []);
    for (var d = 0; d < oldDecos.length; d++) {
      if (oldDecos[d] && typeof oldDecos[d].remove === 'function') oldDecos[d].remove();
    }
    targetFrame.classList.remove(
      'avatar-frame--crown', 'avatar-frame--star', 'avatar-frame--compass',
      'avatar-frame--pioneer', 'is-pioneer',
      'avatar-frame--scout', 'avatar-frame--explorer', 'avatar-frame--navigator',
      'avatar-frame--trailblazer', 'avatar-frame--legend', 'avatar-frame--sovereign'
    );
    targetFrame.removeAttribute('data-equipped-title');
    targetFrame.removeAttribute('data-equipped-tier');

    var parsedTitle = parseTitle(titleId);
    var parsedTier = parseTitle(tierId);

    // Normalize if parsedTitle was actually a progression tier
    if (parsedTitle && parsedTitle.category === 'progression' && !parsedTier) {
      parsedTier = parsedTitle;
      parsedTitle = null;
    }

    if (!options.noTooltip) {
      var rawName = userName || targetFrame.getAttribute('data-user-name') || targetFrame.title || '';
      if (rawName && rawName.indexOf(' · ') >= 0) {
        var segs = rawName.split(' · ');
        rawName = segs[segs.length - 1];
      }
      var tt = formatAvatarTooltip(rawName, parsedTitle ? parsedTitle.id : null, parsedTier ? parsedTier.id : null);
      if (tt) targetFrame.setAttribute('title', tt);
      else if (!options.keepTooltip) targetFrame.removeAttribute('title');
    }

    if (parsedTitle) {
      targetFrame.classList.add('avatar-frame--' + parsedTitle.type);
      targetFrame.setAttribute('data-equipped-title', parsedTitle.id);
      var decoTitle = _createDecoElement(parsedTitle, false);
      if (decoTitle) targetFrame.appendChild(decoTitle);
    }

    if (parsedTier) {
      targetFrame.classList.add('avatar-frame--' + parsedTier.type);
      targetFrame.classList.add('is-pioneer');
      targetFrame.setAttribute('data-equipped-tier', parsedTier.id);
      var decoTier = _createDecoElement(parsedTier, false);
      if (decoTier) targetFrame.appendChild(decoTier);
    }

    return targetFrame;
  }

  /**
   * Helper to create a complete decorated avatar element from scratch.
   */
  function createDecoratedAvatar(opts) {
    opts = opts || {};
    var size = opts.size || 28;
    var avatarUrl = opts.avatarUrl || '';
    var effectiveName = opts.displayName || opts.username || 'User';
    var titleId = opts.equippedTitle || opts.equipped_title || null;
    var tierId = opts.equippedTier || opts.equipped_tier || null;

    var frame = document.createElement('span');
    frame.className = 'avatar-frame' + (opts.className ? ' ' + opts.className : '');
    frame.style.width = size + 'px';
    frame.style.height = size + 'px';
    frame.setAttribute('data-user-name', effectiveName);

    var hasValidAvatar = avatarUrl && !avatarUrl.includes('cdn.discordapp.com/embed/avatars');
    var initial = (effectiveName.charAt(0) || '?').toUpperCase();

    if (hasValidAvatar) {
      var img = document.createElement('img');
      img.className = 'avatar-img';
      img.src = avatarUrl;
      img.alt = effectiveName;
      img.width = size;
      img.height = size;
      img.loading = 'lazy';
      img.onerror = function() {
        this.remove();
        var placeholder = document.createElement('span');
        placeholder.className = 'avatar-img avatar-img--fallback';
        placeholder.textContent = initial;
        placeholder.style.fontSize = Math.round(size * 0.46) + 'px';
        frame.insertBefore(placeholder, frame.firstChild);
      };
      frame.appendChild(img);
    } else {
      var placeholder = document.createElement('span');
      placeholder.className = 'avatar-img avatar-img--fallback';
      placeholder.textContent = initial;
      placeholder.style.fontSize = Math.round(size * 0.46) + 'px';
      frame.appendChild(placeholder);
    }

    applyAvatarDecoration(frame, titleId, tierId, opts);
    return frame;
  }

  /**
   * Helper to mount or clear decorations specifically on the large Profile page avatar.
   */
  function renderProfileAvatarDecoration(container, wrap, titleId, tierId) {
    if (!container || !wrap) return;

    var targetBox = container.querySelector('.profile-avatar-box') || wrap.parentElement || container;
    var oldDecos = targetBox.querySelectorAll ? targetBox.querySelectorAll('.avatar-deco') : (targetBox.querySelector && targetBox.querySelector('.avatar-deco') ? [targetBox.querySelector('.avatar-deco')] : []);
    for (var d = 0; d < oldDecos.length; d++) {
      if (oldDecos[d] && typeof oldDecos[d].remove === 'function') oldDecos[d].remove();
    }
    wrap.classList.remove('is-pioneer');

    // Route tier passed as titleId
    if (titleId && (String(titleId).indexOf('tier:') === 0 || titleId === 'pioneer')) {
      if (!tierId) {
        tierId = titleId;
        titleId = null;
      }
    }

    var parsedTitle = parseTitle(titleId);
    var parsedTier = parseTitle(tierId);

    if (parsedTitle && parsedTitle.category === 'progression' && !parsedTier) {
      parsedTier = parsedTitle;
      parsedTitle = null;
    }

    if (parsedTitle) {
      var decoHonor = _createDecoElement(parsedTitle, true);
      if (decoHonor) targetBox.appendChild(decoHonor);
    }

    if (parsedTier) {
      wrap.classList.add('is-pioneer');
      var decoTier = _createDecoElement(parsedTier, true);
      if (decoTier) targetBox.appendChild(decoTier);
    }
  }

  /**
   * Launch a celebratory particle burst on a canvas.
   *
   * @param {HTMLCanvasElement} canvas
   * @returns {Function} cleanup
   */
  function launchConfetti(canvas) {
    if (!canvas || !canvas.getContext) return function() {};
    var ctx = canvas.getContext('2d');
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var width = (canvas.width = (typeof window !== 'undefined' ? window.innerWidth : 800) * dpr);
    var height = (canvas.height = (typeof window !== 'undefined' ? window.innerHeight : 600) * dpr);
    canvas.style.width = (typeof window !== 'undefined' ? window.innerWidth : 800) + 'px';
    canvas.style.height = (typeof window !== 'undefined' ? window.innerHeight : 600) + 'px';

    var colors = ['#f59e0b', '#d97706', '#10b981', '#3b82f6', '#ec4899', '#ffffff', '#e06d53', '#fbbf24', '#a855f7'];
    var particles = [];
    var count = 75;
    var originX = width / 2;
    var originY = height / 2 - 20 * dpr;

    for (var i = 0; i < count; i++) {
      var angle = (-Math.PI / 2) + (Math.random() - 0.5) * (Math.PI * 0.85);
      var speed = (8 + Math.random() * 12) * dpr;
      particles.push({
        x: originX + (Math.random() - 0.5) * 40 * dpr,
        y: originY + (Math.random() - 0.5) * 30 * dpr,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (5 + Math.random() * 6) * dpr,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.25,
        wobble: Math.random() * Math.PI,
        wobbleSpeed: 0.08 + Math.random() * 0.1,
        shape: Math.random() > 0.35 ? 'rect' : (Math.random() > 0.5 ? 'circle' : 'star'),
        opacity: 1,
        life: 0,
        maxLife: 180 + Math.floor(Math.random() * 80)
      });
    }

    var animId = null;
    var running = true;

    function render() {
      if (!running) return;
      ctx.clearRect(0, 0, width, height);

      var activeCount = 0;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.life++;
        if (p.life > p.maxLife) continue;

        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22 * dpr; // gravity
        p.vx *= 0.985; // drag
        p.rotation += p.rotationSpeed;
        p.wobble += p.wobbleSpeed;

        if (p.life > p.maxLife - 35) {
          p.opacity = Math.max(0, (p.maxLife - p.life) / 35);
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(Math.cos(p.wobble), 1);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          var s = p.size * 0.7;
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.3, -s * 0.3);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.3, s * 0.3);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.3, s * 0.3);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.3, -s * 0.3);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
        activeCount++;
      }

      if (activeCount > 0) {
        animId = requestAnimationFrame(render);
      }
    }

    render();

    return function cleanup() {
      running = false;
      if (animId) cancelAnimationFrame(animId);
      if (ctx) ctx.clearRect(0, 0, width, height);
    };
  }

  /**
   * Show universal celebration / achievement showcase modal with Confetti and Sunburst.
   *
   * @param {object|string} achievement
   * @param {object} [options]
   * @param {boolean} [options.isInspect]
   * @param {Function} [options.onClose]
   */
  function showAchievementCelebrationModal(achievement, options) {
    if (typeof document === 'undefined') return;
    if (!achievement) return;
    options = options || {};

    var existing = document.querySelector('.celebration-overlay, .milestone-modal-overlay');
    if (existing) existing.remove();

    var item = typeof achievement === 'string' ? parseTitle(achievement) : achievement;
    if (!item) return;

    var overlay = document.createElement('div');
    overlay.className = 'celebration-overlay milestone-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    var canvas = document.createElement('canvas');
    canvas.className = 'celebration-confetti-canvas';
    overlay.appendChild(canvas);

    var modal = document.createElement('div');
    modal.className = 'celebration-modal milestone-modal';

    var closeBtn = document.createElement('button');
    closeBtn.className = 'celebration-modal__close milestone-modal__close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close dialog');
    closeBtn.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>';
    modal.appendChild(closeBtn);

    var sunburst = document.createElement('div');
    sunburst.className = 'celebration-sunburst';
    sunburst.setAttribute('aria-hidden', 'true');
    modal.appendChild(sunburst);

    var stage = document.createElement('div');
    stage.className = 'celebration-badge-stage';
    var iconWrap = document.createElement('div');
    iconWrap.className = 'celebration-badge-wrap milestone-modal__icon-wrap';

    var type = item.type || '';
    var id = item.id || '';
    if (type === 'crown' || id.indexOf('goat:') === 0) {
      iconWrap.innerHTML = CROWN_SVG;
      var flag = item.flag;
      if (!flag && id.indexOf('goat:') === 0) {
        var cId = id.substring(5);
        flag = (window._countryMap && window._countryMap[cId] && window._countryMap[cId].flag) || (window.FLAG_OVERRIDES && window.FLAG_OVERRIDES[cId]) || '';
      }
      if (flag) {
        var flagImg = document.createElement('img');
        flagImg.className = 'celebration-badge__flag';
        flagImg.src = 'https://flagcdn.com/w40/' + encodeURIComponent(flag.toLowerCase()) + '.png';
        flagImg.alt = flag;
        flagImg.width = 34;
        flagImg.height = 23;
        flagImg.decoding = 'async';
        flagImg.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-10%);border-radius:2px;box-shadow:0 1px 4px rgba(0,0,0,0.35);z-index:2;';
        iconWrap.appendChild(flagImg);
      }
    } else if (type === 'star' || id === 'mastermind') {
      iconWrap.innerHTML = STAR_MEDAL_SVG;
    } else if (type === 'compass' || id === 'globetrotter') {
      iconWrap.innerHTML = COMPASS_SVG;
    } else if (type === 'scout' || id === 'tier:scout') {
      iconWrap.innerHTML = SCOUT_SVG;
    } else if (type === 'explorer' || id === 'tier:explorer') {
      iconWrap.innerHTML = EXPLORER_SVG;
    } else if (type === 'navigator' || id === 'tier:navigator') {
      iconWrap.innerHTML = NAVIGATOR_SVG;
    } else if (type === 'pioneer' || id === 'tier:pioneer') {
      iconWrap.innerHTML = PIONEER_SVG;
    } else if (type === 'trailblazer' || id === 'tier:trailblazer') {
      iconWrap.innerHTML = TRAILBLAZER_SVG;
    } else if (type === 'legend' || id === 'tier:legend') {
      iconWrap.innerHTML = LEGEND_SVG;
    } else if (type === 'sovereign' || id === 'tier:sovereign') {
      iconWrap.innerHTML = SOVEREIGN_SVG;
    }
    stage.appendChild(iconWrap);
    modal.appendChild(stage);

    var title = document.createElement('div');
    title.className = 'celebration-title milestone-modal__title';
    title.textContent = options.isInspect ? '🌟 Achievement Showcase' : '🎉 New Achievement Unlocked!';
    modal.appendChild(title);

    var pillTag = document.createElement('div');
    pillTag.className = 'celebration-pill-tag milestone-modal__tier-badge';
    var targetInfo = '';
    if (item.progress && item.progress.target) {
      targetInfo = ' (' + item.progress.target + '+ Metas)';
    } else if (item.target) {
      targetInfo = ' (' + item.target + '+ Metas)';
    }
    pillTag.textContent = (item.name || 'Honor') + targetInfo;
    modal.appendChild(pillTag);

    var desc = document.createElement('div');
    desc.className = 'celebration-desc milestone-modal__subtitle';
    desc.textContent = item.desc || 'Milestone achieved for remarkable contributions across GeoGuide.';
    modal.appendChild(desc);

    var notice = document.createElement('div');
    notice.className = 'celebration-footer-notice milestone-modal__desc';
    notice.textContent = options.isInspect
      ? '✨ Equipped and displayed on your avatar across GeoGuide!'
      : '✨ Automatically equipped to your avatar across GeoGuide!';
    modal.appendChild(notice);

    var actionBtn = document.createElement('button');
    actionBtn.className = 'celebration-btn milestone-modal__btn';
    actionBtn.type = 'button';
    actionBtn.textContent = options.isInspect ? 'Close' : 'Awesome! Continue';
    modal.appendChild(actionBtn);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    var stopConfetti = launchConfetti(canvas);

    function closeModal() {
      overlay.classList.remove('is-open');
      if (typeof stopConfetti === 'function') stopConfetti();
      setTimeout(function() {
        if (overlay.parentNode) overlay.remove();
        if (typeof options.onClose === 'function') options.onClose();
      }, 280);
    }

    closeBtn.addEventListener('click', closeModal);
    actionBtn.addEventListener('click', closeModal);
    overlay.addEventListener('click', function(e) {
      if (e.target === overlay) closeModal();
    });

    document.addEventListener('keydown', function escHandler(e) {
      if (e.key === 'Escape') {
        document.removeEventListener('keydown', escHandler);
        closeModal();
      }
    });

    requestAnimationFrame(function() {
      overlay.classList.add('is-open');
    });
  }

  window.CROWN_SVG = CROWN_SVG;
  window.STAR_MEDAL_SVG = STAR_MEDAL_SVG;
  window.COMPASS_SVG = COMPASS_SVG;
  window.PIONEER_SVG = PIONEER_SVG;
  window.SCOUT_SVG = SCOUT_SVG;
  window.EXPLORER_SVG = EXPLORER_SVG;
  window.NAVIGATOR_SVG = NAVIGATOR_SVG;
  window.TRAILBLAZER_SVG = TRAILBLAZER_SVG;
  window.LEGEND_SVG = LEGEND_SVG;
  window.SOVEREIGN_SVG = SOVEREIGN_SVG;
  window.formatAvatarTooltip = formatAvatarTooltip;
  window.parseTitle = parseTitle;
  window.applyAvatarDecoration = applyAvatarDecoration;
  window.createDecoratedAvatar = createDecoratedAvatar;
  window.renderProfileAvatarDecoration = renderProfileAvatarDecoration;
  window.showAchievementCelebrationModal = showAchievementCelebrationModal;
  window.showMilestoneCelebrationModal = showAchievementCelebrationModal;

  // Automatic sync hook for navbar user button across any page
  if (typeof document !== 'undefined') {
    function _syncNavAvatar() {
      if (typeof document.querySelector !== 'function') return;
      var navBtn = document.querySelector('.nav__user-btn');
      if (navBtn && window._user) {
        var eff = window._user.display_name || window._user.username || '';
        applyAvatarDecoration(navBtn, window._user.equipped_title, window._user.equipped_tier, { userName: eff });
      }
    }
    if (document.readyState === 'loading') {
      if (typeof document.addEventListener === 'function') {
        document.addEventListener('DOMContentLoaded', _syncNavAvatar);
      }
    } else {
      _syncNavAvatar();
    }
  }
})();

/**
 * GeoGuide Explore Country Scope Toggle
 * 切换探索页地图提交展示范围：全量漫游 ('all') vs 仅当前国家 ('current')
 * 并持久化到 localStorage['geoguide:explore_country_scope']
 */
(function() {
  'use strict';

  var KEY = 'geoguide:explore_country_scope';
  var VALID_SCOPES = ['all', 'current'];
  var DEFAULT_SCOPE = 'all';

  function readScope() {
    try {
      var v = localStorage.getItem(KEY);
      if (VALID_SCOPES.indexOf(v) >= 0) return v;
    } catch (e) {}
    return DEFAULT_SCOPE;
  }

  function writeScope(v) {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {}
  }

  var currentScope = readScope();

  var ICONS = {
    all: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
       + '<circle cx="12" cy="12" r="9"/>'
       + '<path d="M3.6 9h16.8M3.6 15h16.8"/>'
       + '<path d="M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18"/>'
       + '</svg>',
    current: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
       + '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/>'
       + '<line x1="4" y1="22" x2="4" y2="15"/>'
       + '</svg>'
  };

  var LABELS = {
    all: {
      label: 'Scope: All countries (click to show current country only)',
      title: 'Scope: All countries (click to show current country only)'
    },
    current: {
      label: 'Scope: Current country only (click to show all countries)',
      title: 'Scope: Current country only (click to show all countries)'
    }
  };

  function updateUI() {
    var btn = document.getElementById('country-scope-toggle');
    if (!btn) return;
    var info = LABELS[currentScope] || LABELS[DEFAULT_SCOPE];
    var icon = ICONS[currentScope] || ICONS[DEFAULT_SCOPE];
    btn.innerHTML = icon;
    btn.setAttribute('aria-label', info.label);
    btn.title = info.title;
    btn.setAttribute('data-scope', currentScope);
    btn.classList.toggle('is-current', currentScope === 'current');
  }

  function setScope(scope) {
    if (VALID_SCOPES.indexOf(scope) < 0) return;
    currentScope = scope;
    writeScope(currentScope);
    updateUI();
    document.dispatchEvent(new CustomEvent('countryscope:change', { detail: { scope: currentScope } }));
    if (typeof window.applyCountryScope === 'function') {
      window.applyCountryScope();
    }
  }

  function toggle() {
    setScope(currentScope === 'all' ? 'current' : 'all');
  }

  function init() {
    var root = document.getElementById('country-scope');
    if (!root) return;
    if (root.querySelector('#country-scope-toggle')) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'country-scope-toggle';
    btn.className = 'country-scope__toggle';
    btn.addEventListener('click', toggle);

    root.appendChild(btn);
    updateUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.__countryScope = {
    get: function() { return currentScope; },
    set: setScope,
    toggle: toggle,
    updateUI: updateUI
  };
})();

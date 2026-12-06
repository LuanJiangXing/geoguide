//
//
//
//
//   <html data-theme> ∈ 'light' | 'dark'
//
(function () {
  var KEY = 'geoguide_theme';
  var THEMES = ['light', 'dark'];
  var DEFAULT = 'light';
  var root = document.documentElement;

  function systemTheme() {
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark' : 'light';
  }

  function writePref(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { }
  }

  function readPref() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) { v = null; }
    if (v === 'auto') {
      v = systemTheme();
      writePref(v);
      return v;
    }
    return THEMES.indexOf(v) >= 0 ? v : DEFAULT;
  }

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    return theme;
  }

  var pref = readPref();
  apply(pref);

  function set(theme) {
    if (THEMES.indexOf(theme) < 0) return;
    pref = theme;
    writePref(pref);
    apply(pref);
    document.dispatchEvent(new CustomEvent('theme:change', { detail: { theme: pref } }));
  }

  function cycle() { set(pref === 'light' ? 'dark' : 'light'); }

  var LABEL = {
    light: { icon: '☀', title: 'Switch to dark mode' },   // ☀
    dark:  { icon: '☾', title: 'Switch to light mode' }   // ☾
  };

  function mount(parent) {
    if (!parent || parent.querySelector('.nav__theme')) return null;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav__theme';

    function sync() {
      var l = LABEL[pref];
      btn.textContent = l.icon;
      btn.title = l.title;
      btn.setAttribute('aria-label', l.title);
    }

    btn.addEventListener('click', cycle);
    document.addEventListener('theme:change', sync);
    sync();
    parent.appendChild(btn);
    return btn;
  }

  window.__theme = {
    get: function () { return pref; },
    theme: function () { return root.getAttribute('data-theme'); },
    set: set,
    cycle: cycle,
    mount: mount
  };
})();

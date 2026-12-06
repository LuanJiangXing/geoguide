(function() {
  'use strict';

  var FLAG_OVERRIDES = { 'us-hi': 'us' };
  var TERRITORY_PARENT = { 'hk': 'cn', 'tw': 'cn', 'mo': 'cn' };
  var TERRITORY_LABELS = (typeof window !== 'undefined' && window.GEOGUIDE_TERRITORY_LABELS) || {
    'hk': { name: 'Hong Kong SAR', id: 'hongkong' },
    'mo': { name: 'Macau SAR',     id: 'macau' },
    'tw': { name: 'Chinese Taipei', id: 'taiwan', noFlag: true }
  };

  function isoFor(flag) {
    var f = (flag || '').toLowerCase();
    return FLAG_OVERRIDES[f] || f;
  }

  var _injected = false;

  function setHomeView(view) {
    var isMap = view === 'map';
    var cards = document.getElementById('countries');
    var map = document.getElementById('world-map');
    var cardsBtn = document.getElementById('view-cards-btn');
    var mapBtn = document.getElementById('view-map-btn');
    if (cards) cards.hidden = isMap;
    if (map) map.hidden = !isMap;
    if (cardsBtn) { cardsBtn.classList.toggle('is-active', !isMap); cardsBtn.setAttribute('aria-selected', isMap ? 'false' : 'true'); }
    if (mapBtn) { mapBtn.classList.toggle('is-active', isMap); mapBtn.setAttribute('aria-selected', isMap ? 'true' : 'false'); }
  }

  function renderWorldMap(countryMap) {
    if (_injected) return;
    _injected = true;

    var section = document.getElementById('world-map');
    var host = document.getElementById('world-map-svg');
    if (!section || !host) return;

    countryMap = countryMap || window._countryMap || {};

    var cardsBtn = document.getElementById('view-cards-btn');
    var mapBtn = document.getElementById('view-map-btn');
    if (cardsBtn) cardsBtn.addEventListener('click', function() { setHomeView('cards'); });
    if (mapBtn) mapBtn.addEventListener('click', function() { setHomeView('map'); loadMap(); });
    window.showWorldMap = function() {
      setHomeView('map');
      loadMap();
    };

    var byIso = {};
    Object.keys(countryMap).forEach(function(id) {
      var c = countryMap[id];
      var iso = isoFor(c.flag);
      if (!iso) return;
      (byIso[iso] = byIso[iso] || []).push({
        id: id,
        name: c.name,
        flag: c.flag,
        region_count: c.region_count || 0
      });
    });

    function entryFor(iso) {
      var list = byIso[iso] || [];
      if (!list.length) {
        var parent = TERRITORY_PARENT[iso];
        if (parent) return entryFor(parent);
        return null;
      }
      for (var i = 0; i < list.length; i++) if (list[i].region_count > 0) return list[i];
      return list[0];
    }

    function addSmallCountryDots(svg) {
      var SMALL_AREA_THRESHOLD = 20;
      var NS = 'http://www.w3.org/2000/svg';
      var probe = document.createElement('div');
      probe.style.cssText = 'position:absolute;left:-10000px;top:0;width:900px;';
      document.body.appendChild(probe);
      probe.appendChild(svg);

      var count = 0;
      var placedDots = [];
      var DOT_MIN_SEP = 11;
      Array.prototype.forEach.call(svg.querySelectorAll('path'), function(p) {
        var bbox;
        try { bbox = p.getBBox(); } catch (e) { return; }
        if (!bbox || (bbox.width * bbox.height) > SMALL_AREA_THRESHOLD) return;
        if (p.getAttribute('data-territory-own') === '0') return;
        var isTerritory = !!TERRITORY_LABELS[p.getAttribute('id')];

        var cx = bbox.x + bbox.width / 2;
        var cy = bbox.y + bbox.height / 2;
        if (isTerritory) {
          for (var k = 0; k < placedDots.length; k++) {
            var dx = cx - placedDots[k].cx;
            var dy = cy - placedDots[k].cy;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < DOT_MIN_SEP) {
              var push = DOT_MIN_SEP - dist;
              if (dist < 0.5) { dx = -8; dy = 2; dist = Math.sqrt(68); }
              cx += dx / dist * push;
              cy += dy / dist * push;
            }
          }
          placedDots.push({ cx: cx, cy: cy });
        }

        var dot = document.createElementNS(NS, 'circle');
        dot.setAttribute('cx', cx);
        dot.setAttribute('cy', cy);
        dot.setAttribute('r', '6');
        dot.setAttribute('class', 'country-dot' + (p.classList.contains('has-regions') ? ' country-dot--has-regions' : ''));

        dot.setAttribute('data-flag', p.getAttribute('data-flag') || '');
        dot.setAttribute('data-name', p.getAttribute('data-name') || '');
        dot.setAttribute('data-regions', p.getAttribute('data-regions') || '0');
        if (p.hasAttribute('data-china-part')) dot.setAttribute('data-china-part', '1');
        var geoId = p.getAttribute('data-geo-id');
        if (geoId) {
          dot.setAttribute('data-geo-id', geoId);
          dot.setAttribute('tabindex', '0');
          dot.setAttribute('role', 'link');
          dot.setAttribute('aria-label', p.getAttribute('aria-label'));
        } else {
          var propose = p.getAttribute('data-propose');
          if (propose) {
            dot.setAttribute('data-propose', propose);
            if (p.hasAttribute('data-empty-iso')) dot.setAttribute('data-empty-iso', p.getAttribute('data-empty-iso'));
            if (p.hasAttribute('data-empty-id')) dot.setAttribute('data-empty-id', p.getAttribute('data-empty-id'));
            if (p.hasAttribute('data-no-flag')) dot.setAttribute('data-no-flag', p.getAttribute('data-no-flag'));
            dot.setAttribute('tabindex', '0');
            dot.setAttribute('role', 'button');
            dot.setAttribute('aria-label', p.getAttribute('aria-label') || ('Contribute meta for ' + propose));
          }
        }
        svg.appendChild(dot);
        count++;
      });

      probe.removeChild(svg);
      document.body.removeChild(probe);
      return count;
    }

    var _mapLoaded = false;
    var _loadingMap = false;
    function loadMap() {
      if (_mapLoaded || _loadingMap) return;
      _loadingMap = true;
      (window.__worldSvgPromise || fetch('images/world.svg?v=4').then(function(r) {
        if (!r.ok) throw new Error('world.svg HTTP ' + r.status);
        return r.text();
      }))
      .then(function(text) {
        var tmp = document.createElement('div');
        tmp.innerHTML = text;
        var svg = tmp.querySelector('svg');
        if (!svg) throw new Error('world.svg 解析失败');

        var ZOOM_MIN = 1, ZOOM_MAX = 16;
        var DOT_RADIUS = 6;
        var DOT_HIDE_SCALE = 4;
        var _zoom = { scale: 1, tx: 0, ty: 0 };
        var _drag = null;
        var _didPan = false;

        function regionTotal(iso) {
          var list = byIso[iso] || [];
          if (!list.length) {
            var parent = TERRITORY_PARENT[iso];
            if (parent) return regionTotal(parent);
            return 0;
          }
          return list.reduce(function(s, e) { return s + (e.region_count || 0); }, 0);
        }

        Array.prototype.forEach.call(svg.querySelectorAll('path'), function(p) {
          var iso = p.getAttribute('id');
          if (p.classList.contains('nine-dash-line') || iso === 'cn' || iso === 'hk' || iso === 'mo' || iso === 'tw') {
            p.setAttribute('data-china-part', '1');
          }
          if (p.classList.contains('nine-dash-line')) return;
          var entry = entryFor(iso);
          var total = regionTotal(iso);
          var own = (byIso[iso] || []).length > 0;
          var label = TERRITORY_LABELS[iso];
          if (TERRITORY_PARENT[iso]) {
            p.setAttribute('data-territory-own', own ? '1' : '0');
          }
          p.setAttribute('data-flag', entry ? entry.flag : iso);
          p.setAttribute('data-regions', total);
          if (entry && entry.region_count > 0) {
            p.classList.add('has-regions');
            p.setAttribute('data-geo-id', entry.id);
            p.setAttribute('data-name', entry.name);
            p.setAttribute('tabindex', '0');
            p.setAttribute('role', 'link');
            if (label && own) {
              p.setAttribute('data-name', label.name);
              if (label.id && countryMap[label.id]) p.setAttribute('data-geo-id', label.id);
              if (label.noFlag) p.setAttribute('data-no-flag', '1');
            }
            p.setAttribute('aria-label', 'View ' + p.getAttribute('data-name'));
          } else {
            var aria = p.getAttribute('aria-label') || '';
            var emptyName = (label && label.name) || (entry && entry.name) || aria;
            p.setAttribute('data-propose', emptyName);
            p.setAttribute('data-name', emptyName);
            p.setAttribute('data-empty-iso', entry ? entry.flag : iso);
            if (entry && entry.id) p.setAttribute('data-empty-id', entry.id);
            if (label && label.noFlag) p.setAttribute('data-no-flag', '1');
            p.setAttribute('tabindex', '0');
            p.setAttribute('role', 'button');
            p.setAttribute('aria-label', 'Contribute meta for ' + emptyName);
          }
        });

        addSmallCountryDots(svg);

        function activateMapCountry(el, viaKeyboard) {
          var geoId = el.getAttribute('data-geo-id');
          if (geoId) {
            window.location.href = '/explore?country=' + encodeURIComponent(geoId);
            return;
          }
          var name = el.getAttribute('data-propose');
          if (name && typeof window.openEmptyCountryModal === 'function') {
            if (!viaKeyboard && typeof el.blur === 'function') {
              el.blur();
              updateChinaHover(false);
            }
            window.openEmptyCountryModal({
              name: name,
              iso: el.getAttribute('data-empty-iso') || el.getAttribute('data-flag') || '',
              id: el.getAttribute('data-empty-id') || '',
              noFlag: el.getAttribute('data-no-flag') === '1'
            });
          } else if (name) {
            window.location.href = '/submit';
          }
        }

        svg.addEventListener('click', function(e) {
          if (_didPan) { _didPan = false; return; }
          var el = e.target && e.target.closest ? e.target.closest('[data-geo-id], [data-propose]') : null;
          if (!el) return;
          activateMapCountry(el, false);
        });
        svg.addEventListener('keydown', function(e) {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          var el = e.target && e.target.closest ? e.target.closest('[data-geo-id], [data-propose]') : null;
          if (!el) return;
          e.preventDefault();
          activateMapCountry(el, true);
        });

        var tip = document.createElement('div');
        tip.className = 'world-map__tooltip';
        tip.setAttribute('role', 'tooltip');
        tip.hidden = true;
        var tipFlag = document.createElement('img');
        tipFlag.className = 'world-map__tooltip__flag';
        tipFlag.alt = '';
        tipFlag.onerror = function() { this.style.display = 'none'; };
        var tipText = document.createElement('div');
        tipText.className = 'world-map__tooltip__text';
        var tipName = document.createElement('span');
        tipName.className = 'world-map__tooltip__name';
        var tipCount = document.createElement('span');
        tipCount.className = 'world-map__tooltip__count';
        tipText.appendChild(tipName);
        tipText.appendChild(tipCount);
        tip.appendChild(tipFlag);
        tip.appendChild(tipText);

        var _tipKey = null;
        function hideTip() { _tipKey = null; tip.hidden = true; }
        function positionTip(e) {
          var rect = host.getBoundingClientRect();
          var x = e.clientX - rect.left;
          var y = e.clientY - rect.top;
          var off = 14;
          var tw = tip.offsetWidth;
          var th = tip.offsetHeight;
          var left = x + off;
          var top = y + off;
          if (left + tw > rect.width && tw <= rect.width) left = x - off - tw;
          if (top + th > rect.height && th <= rect.height) top = y - off - th;
          if (left < 0) left = 0;
          if (top < 0) top = 0;
          tip.style.left = left + 'px';
          tip.style.top = top + 'px';
        }
        function showTip(el, e) {
          var flag = el.getAttribute('data-flag') || '';
          var name = el.getAttribute('data-name') || el.getAttribute('data-propose') || '';
          if (el.getAttribute('data-no-flag') === '1') flag = '';
          var regions = parseInt(el.getAttribute('data-regions') || '0', 10);
          var isEntry = el.hasAttribute('data-geo-id');
          tipFlag.src = flag ? ('https://flagcdn.com/w80/' + flag + '.png') : '';
          tipFlag.style.display = flag ? '' : 'none';
          tipFlag.alt = name;
          tipName.textContent = name;
          if (isEntry && regions > 0) {
            tipCount.textContent = regions + ' regions';
            tipCount.style.display = '';
          } else {
            tipCount.textContent = '';
            tipCount.style.display = 'none';
          }
          tip.hidden = false;
          positionTip(e);
        }

        var _chinaHovered = false;
        function updateChinaHover(hovered) {
          if (_chinaHovered === hovered) return;
          _chinaHovered = hovered;
          var parts = svg.querySelectorAll('[data-china-part="1"]');
          for (var i = 0; i < parts.length; i++) {
            parts[i].classList.toggle('is-china-hovered', hovered);
          }
        }

        svg.addEventListener('mousemove', function(e) {
          var el = e.target && e.target.closest ? e.target.closest('[data-geo-id], [data-propose]') : null;
          var isChina = !!(el && el.getAttribute('id') === 'cn');
          updateChinaHover(isChina);
          if (!el) { hideTip(); return; }
          var key = el.getAttribute('data-geo-id') || el.getAttribute('data-propose') || '';
          if (key !== _tipKey) { _tipKey = key; showTip(el, e); }
          else { positionTip(e); }
        });
        svg.addEventListener('mouseleave', function() {
          hideTip();
          updateChinaHover(false);
        });
        svg.addEventListener('focusin', function(e) {
          var el = e.target && e.target.closest ? e.target.closest('[data-geo-id], [data-propose]') : null;
          updateChinaHover(!!(el && el.getAttribute('id') === 'cn'));
        });
        svg.addEventListener('focusout', function() {
          updateChinaHover(false);
        });

        function clampScale(s) { return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, s)); }
        function applyZoom() {
          var W = host.clientWidth || 1;
          var H = host.clientHeight || 1;
          var s = _zoom.scale;
          _zoom.tx = Math.min(0, Math.max(W * (1 - s), _zoom.tx));
          _zoom.ty = Math.min(0, Math.max(H * (1 - s), _zoom.ty));
          svg.style.transformOrigin = '0 0';
          svg.style.transform = 'translate(' + _zoom.tx + 'px,' + _zoom.ty + 'px) scale(' + s + ')';
          updateDots(s);
        }
        function updateDots(s) {
          var hide = s >= DOT_HIDE_SCALE - 0.001;
          var r = DOT_RADIUS / s;
          Array.prototype.forEach.call(svg.querySelectorAll('.country-dot'), function(dot) {
            dot.style.display = hide ? 'none' : '';
            dot.setAttribute('r', String(r));
          });
        }
        function updateZoomButtons() {
          zoomIn.disabled = _zoom.scale >= ZOOM_MAX - 0.001;
          zoomOut.disabled = _zoom.scale <= ZOOM_MIN + 0.001;
        }
        function zoomAt(factor, cx, cy) {
          var ns = clampScale(_zoom.scale * factor);
          factor = ns / _zoom.scale;
          _zoom.tx = cx - factor * (cx - _zoom.tx);
          _zoom.ty = cy - factor * (cy - _zoom.ty);
          _zoom.scale = ns;
          applyZoom();
          updateZoomButtons();
        }

        var zoomCtrl = document.createElement('div');
        zoomCtrl.className = 'world-map__zoom';
        var zoomIn = document.createElement('button');
        zoomIn.type = 'button';
        zoomIn.setAttribute('aria-label', 'Zoom in');
        zoomIn.textContent = '+';
        var zoomOut = document.createElement('button');
        zoomOut.type = 'button';
        zoomOut.setAttribute('aria-label', 'Zoom out');
        zoomOut.textContent = '−';
        zoomCtrl.appendChild(zoomIn);
        zoomCtrl.appendChild(zoomOut);

        zoomIn.addEventListener('click', function(e) {
          e.stopPropagation();
          var rect = host.getBoundingClientRect();
          zoomAt(1.5, rect.width / 2, rect.height / 2);
        });
        zoomOut.addEventListener('click', function(e) {
          e.stopPropagation();
          var rect = host.getBoundingClientRect();
          zoomAt(1 / 1.5, rect.width / 2, rect.height / 2);
        });

        host.addEventListener('wheel', function(e) {
          e.preventDefault();
          var rect = host.getBoundingClientRect();
          zoomAt(e.deltaY < 0 ? 1.15 : 0.87, e.clientX - rect.left, e.clientY - rect.top);
        }, { passive: false });

        host.addEventListener('mousedown', function(e) {
          if (e.target && e.target.closest && e.target.closest('.world-map__zoom')) return;
          _didPan = false;
          if (_zoom.scale <= ZOOM_MIN + 0.001) return;
          _drag = { x: e.clientX, y: e.clientY, tx: _zoom.tx, ty: _zoom.ty };
        });
        window.addEventListener('mousemove', function(e) {
          if (!_drag) return;
          var dx = e.clientX - _drag.x, dy = e.clientY - _drag.y;
          if (Math.abs(dx) + Math.abs(dy) > 3) {
            _didPan = true;
            _zoom.tx = _drag.tx + dx;
            _zoom.ty = _drag.ty + dy;
            applyZoom();
          }
        });
        window.addEventListener('mouseup', function() { _drag = null; });

        updateZoomButtons();
        host.appendChild(zoomCtrl);
        host.appendChild(tip);
        host.appendChild(svg);
        _mapLoaded = true;
        _loadingMap = false;
      })
      .catch(function(err) {
        _loadingMap = false;
        console.warn('World map failed to load:', err && err.message);
        if (section) section.hidden = true;
        if (mapBtn) { mapBtn.disabled = true; mapBtn.title = 'Map unavailable'; }
        setHomeView('cards');
      });
    }
  }

  window.renderWorldMap = renderWorldMap;
})();

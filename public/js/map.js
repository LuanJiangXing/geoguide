
window._polygonLayers = new Map();   // id → L.GeoJSON layer

var _polygonLayers = window._polygonLayers;

var _hoverState = null;
var _hoverRegions = [];
var _hoverLatLng = null;
var _hoverRaf = false;
var _hoverContainerPoint = null;

var _overlapTabsState = {
  repositionBound: false,
  scrollBound: false,
  scrollUpdate: null
};

/**
 * Ray-casting point-in-polygon. Coords are GeoJSON [lng, lat].
 */
function pointInPolygon(lng, lat, ring) {
  var inside = false;
  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var xi = ring[i][0], yi = ring[i][1];
    var xj = ring[j][0], yj = ring[j][1];
    if ((yi > lat) !== (yj > lat) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Check if a lat/lng falls inside any geometry of a region.
 * Handles Polygon and MultiPolygon (area overlap).
 * LineString/MultiLineString overlap is left to Leaflet's built-in
 * hit testing — two overlapping LineStrings are rare in practice.
 */
function regionContainsPoint(region, lat, lng) {
  var geo = region.geojson;
  var geometries = Array.isArray(geo) ? geo : [geo];
  for (var i = 0; i < geometries.length; i++) {
    var g = geometries[i];
    if (!g || !g.type) continue;
    if (g.type === 'Polygon') {
      for (var j = 0; j < g.coordinates.length; j++) {
        if (pointInPolygon(lng, lat, g.coordinates[j])) return true;
      }
    } else if (g.type === 'MultiPolygon') {
      for (var j = 0; j < g.coordinates.length; j++) {
        for (var k = 0; k < g.coordinates[j].length; k++) {
          if (pointInPolygon(lng, lat, g.coordinates[j][k])) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Find all visible region IDs whose geometry covers (lat, lng), excluding excludeId.
 * Returns array of region IDs — empty if none overlap.
 */
function findOverlappingRegions(regions, lat, lng, excludeId) {
  var ids = [];
  for (var i = 0; i < regions.length; i++) {
    var r = regions[i];
    if (r.id === excludeId) continue;
    if (r._countryVisible === false || r._searchVisible === false) continue;
    if (regionContainsPoint(r, lat, lng)) ids.push(r.id);
  }
  return ids;
}

function getCountryBounds(countryId, regions) {
  var c = (window._countryMap || {})[countryId];
  if (c && c.bounds_sw && c.bounds_ne) return [c.bounds_sw, c.bounds_ne];

  var regList = regions || window._allRegions;
  if (Array.isArray(regList)) {
    var minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    var found = false;
    regList.forEach(function(r) {
      if ((r.region || r.country_id) === countryId && r.geojson) {
        var coords = r.geojson.coordinates;
        function walk(arr) {
          if (!Array.isArray(arr) || arr.length === 0) return;
          if (typeof arr[0] === 'number' && typeof arr[1] === 'number') {
            var lng = arr[0], lat = arr[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
            found = true;
          } else {
            for (var i = 0; i < arr.length; i++) walk(arr[i]);
          }
        }
        walk(coords);
      }
    });
    if (found && minLat <= maxLat && minLng <= maxLng) {
      return [[minLat, minLng], [maxLat, maxLng]];
    }
  }

  return [[-60.0, -180.0], [85.0, 180.0]];
}

function initMap(elementId, initialBounds) {
  var opts = { minZoom: 2, zoomSnap: 0.25, worldCopyJump: true };
  // If bounds are provided, pre-compute a center/zoom close to the fitBounds
  // result so the initial render is already near the correct view
  if (initialBounds) {
    opts.center = [
      (initialBounds[0][0] + initialBounds[1][0]) / 2,
      (initialBounds[0][1] + initialBounds[1][1]) / 2
    ];
    opts.zoom = 5; // fallback zoom — fitBounds will correct this
  } else {
    opts.center = [20.0, 0.0];
    opts.zoom = 2;
  }
  const map = L.map(elementId, opts);

  var osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    noWrap: false
  }).addTo(map);

  // Reset view button
  var ResetControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd: function() {
      var btn = L.DomUtil.create('button', 'map-reset-btn');
      btn.innerHTML = '⌂';
      btn.title = 'Reset view';
      btn.setAttribute('aria-label', 'Reset map view');
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.on(btn, 'click', function() {
        var bounds = getCountryBounds(_activeRegion);
        map.fitBounds(bounds, { padding: [20, 20] });
      });
      return btn;
    }
  });
  map.addControl(new ResetControl());

  // Contributors overview button
  var ContributorsControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd: function() {
      var btn = L.DomUtil.create('button', 'map-contrib-btn');
      btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>';
      btn.title = 'Contributors';
      btn.setAttribute('aria-label', 'Show contributors for this country');
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.on(btn, 'click', function() {
        openContributorsPanel(_activeRegion);
      });
      return btn;
    }
  });
  map.addControl(new ContributorsControl());

  // Scale bar (metric)
  L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

  // If bounds were provided, fit the map to them now — this overrides the initial
  // center/zoom guess and ensures the first frame is already at the correct view
  if (initialBounds) {
    map.fitBounds(initialBounds, { padding: [20, 20] });
  }

  if (typeof window.initBasemapSwitcher === 'function') {
    window.initBasemapSwitcher(map, osmLayer);
  }

  document.dispatchEvent(new CustomEvent('mapready'));

  return map;
}

// Expose getCountryBounds so app.js can pass the right bounds to initMap
window._getCountryBounds = getCountryBounds;

function pointPinIcon(colors) {
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">'
    + '<path d="M15 1C7.3 1 1 7.3 1 15c0 10.6 14 24 14 24s14-13.4 14-24C29 7.3 22.7 1 15 1z" '
    + 'fill="' + colors.fill + '" stroke="' + colors.stroke + '" stroke-width="1.5"/>'
    + '<circle cx="15" cy="14" r="5" fill="#fff"/></svg>';
  return L.divIcon({ className: 'region-point-pin', html: svg, iconSize: PIN_ICON_SIZE, iconAnchor: PIN_ICON_ANCHOR, tooltipAnchor: [0, -38] });
}

function renderRegions(map, regions) {
  const colorMap = assignRegionColors(regions);

  _hoverRegions = (window._allRegions && window._allRegions.length >= regions.length)
    ? window._allRegions
    : regions;
  if (!map._hoverManagerBound) {
    map._hoverManagerBound = true;
    map.on('mousemove', onMapHoverMove);
    map.on('mouseout', onMapHoverLeave);
    map.on('moveend', onMapMoveEnd);
  }
  regions.forEach(function(region) {
    if (_polygonLayers && _polygonLayers.has(region.id)) {
      var existingLayer = _polygonLayers.get(region.id);
      var prevRegion = existingLayer._region;
      if (prevRegion && prevRegion !== region) {
        if (prevRegion._countryVisible === false) region._countryVisible = false;
        if (prevRegion._scopeVisible === false) region._scopeVisible = false;
        if (prevRegion._searchVisible === false) region._searchVisible = false;
        if (prevRegion._activeDotLatLngs) region._activeDotLatLngs = prevRegion._activeDotLatLngs;
      }
      existingLayer._region = region;
      return;
    }
    const feature = geometryLayer(region.geojson, region);
    if (!feature) return;
    const colors = colorMap[region.id];

    var lw = computeLineWeight(map);
    var geoLayer = null;

    geoLayer = L.geoJSON(feature, {
      style: function(feat) {
        var fl = feat.geometry && feat.geometry.type === 'LineString';
        if (fl) {
          return { color: colors.stroke, weight: lw, opacity: 1, fillOpacity: 0 };
        }
        return { fillColor: colors.fill, color: colors.stroke, fillOpacity: 0.52, weight: 2.5 };
      },
      pointToLayer: function(feat, latlng) {
        var marker = L.marker(latlng, { icon: pointPinIcon(colors), interactive: true });
        marker._isPoint = true;
        return marker;
      },
      onEachFeature: function(feat, layer) {
        var featIsLine = feat.geometry && feat.geometry.type === 'LineString';
        var featHasArrow = featIsLine && feat.properties && feat.properties.arrow;

        // Add arrow decorators for arrow-enabled LineStrings
        // Defer to next tick: onEachFeature fires before layer is on map,
        // so polyline._parts aren't computed yet; polylineDecorator needs them.
        if (featHasArrow && typeof L.polylineDecorator !== 'undefined') {
          setTimeout(function() {
            try {
              // Flatten LatLngs (handles LineString, MultiLineString, and L.LatLng objects)
              function walk(arr, out) {
                if (!arr) return;
                // L.LatLng leaf object (has .lat and .lng)
                if (arr.lat !== undefined && arr.lng !== undefined) { out.push(arr); return; }
                if (!arr.length) return;
                // Raw coordinate array [lat, lng]
                if (typeof arr[0] === 'number') { out.push(arr); return; }
                for (var i = 0; i < arr.length; i++) walk(arr[i], out);
              }
              function linePixelLen() {
                var pts = []; walk(layer.getLatLngs(), pts);
                if (pts.length < 2) return 0;
                var total = 0;
                for (var i = 1; i < pts.length; i++) {
                  var a = map.latLngToContainerPoint(pts[i - 1]);
                  var b = map.latLngToContainerPoint(pts[i]);
                  total += Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
                }
                return total;
              }
              function makePattern() {
                var len = linePixelLen();
                var lw = computeLineWeight(map);
                var px = Math.max(5, Math.min(20, Math.round(lw * 2)));
                var sym = L.Symbol.arrowHead({ pixelSize: px, polygon: false, pathOptions: { color: colors.stroke, weight: 3 } });
                var repeatPx = Math.max(100, Math.min(450, Math.round(Math.max(len, 0) / 1.8)));
                var offsetPx;
                if (len < 3) {
                  // Extremely short line — any offset>0 risks falling
                  // beyond the projected path; put arrow at the start
                  offsetPx = 0;
                } else if (len < repeatPx) {
                  offsetPx = Math.round(len / 2);
                } else {
                  offsetPx = Math.round(repeatPx / 3);
                }
                return [{ offset: offsetPx, repeat: repeatPx, symbol: sym }];
              }
              // Create initial decorator; only add to map if this region is
              // currently visible (country + search) and not collapsed to a dot.
              // renderRegions runs before switchCountry on first load, so hidden
              // countries' decorators must not be added yet.
              var arrowDecorator = L.polylineDecorator(layer, {
                patterns: makePattern()
              });
              if (featureArrowsVisible(map, feat, region)) {
                arrowDecorator.addTo(map);
              }
              // When zoom changes, destroy and recreate so pixelSize stays
              // at true 14 screen-pixels (L.Symbol bakes geographic size at creation)
              var onZoom = function() {
                try {
                  if (arrowDecorator) map.removeLayer(arrowDecorator);
                  arrowDecorator = L.polylineDecorator(layer, {
                    patterns: makePattern()
                  });
                  // Only add to map if this region is currently visible and
                  // not collapsed to a dot
                  var curRegion = (geoLayer && geoLayer._region) || region;
                  if (featureArrowsVisible(map, feat, curRegion)) {
                    arrowDecorator.addTo(map);
                  }
                  layer._arrowDecorator = arrowDecorator;
                } catch(e) {}
              };
              map.on('zoomend', onZoom);
              layer._arrowDecorator = arrowDecorator;
            } catch(e) { console.error('arrow decorator error:', e); }
          }, 0);
        }

        // Store metadata for zoom-based style updates
        layer._isLine = featIsLine;
        layer._colors = colors;

        // For LineString features, the visible stroke can be too narrow to
        // click. Create an invisible wider polyline as the click target.
        var interactiveLayer = layer;
        if (featIsLine) {
          // Disable interaction on the visible (narrow) line
          layer.setStyle({ interactive: false });
          // Build transparent click target with minimum 28px width
          var coords = feat.geometry.coordinates;
          var latlngs;
          if (feat.geometry.type === 'MultiLineString') {
            latlngs = coords.map(function(cs) {
              return cs.map(function(c) { return [c[1], c[0]]; });
            });
          } else {
            latlngs = coords.map(function(c) { return [c[1], c[0]]; });
          }
          interactiveLayer = L.polyline(latlngs, {
            weight: Math.max(28, lw + 24),
            opacity: 0,
            fillOpacity: 0,
            interactive: true
          }).addTo(map);
          // Link layers for visibility toggling in switchCountry
          layer._clickTarget = interactiveLayer;
          interactiveLayer._visibleLayer = layer;
          // Mark as click target so zoomend can update its weight
          interactiveLayer._isClickTarget = true;
        }

        interactiveLayer.on({
          click: function(e) {
            var curRegion = (geoLayer && geoLayer._region) || region;
            var curRegions = window._allRegions || _hoverRegions || regions;
            handleRegionClick(curRegion, curRegions, e);
          }
        });

        if (feat.geometry) {
          const center = geometryCenter(feat.geometry);
          if (center) {
            const dot = L.circleMarker(center, {
              radius: DOT_BASE_RADIUS,
              fillColor: colors.fill,
              fillOpacity: 1,
              color: DOT_BASE_STROKE,
              weight: DOT_BASE_WEIGHT,
              opacity: 1,
              interactive: true
            });
            dot.on({
              click: function(e) {
                var curRegion = (geoLayer && geoLayer._region) || region;
                var curRegions = window._allRegions || _hoverRegions || regions;
                handleRegionClick(curRegion, curRegions, e);
              }
            });
            layer._dot = dot;
          }
        }
      }
    }).addTo(map);

    _polygonLayers.set(region.id, geoLayer);

    geoLayer._region = region;
    refreshRegionDot(map, geoLayer);
  });

  // Zoom listener: update line weights to scale with map zoom
  if (!map._lineWeightListener) {
    map._lineWeightListener = true;
    map.on('zoomend', function() {
      var lw = computeLineWeight(map);
      var clickWeight = Math.max(28, lw + 24);
      _polygonLayers.forEach(function(geoLayer) {
        geoLayer.eachLayer(function(l) {
          if (l._isLine) {
            l.setStyle({ weight: lw });
          }
          // Update invisible click target weight for LineStrings
          if (l._clickTarget && l._clickTarget._isClickTarget) {
            l._clickTarget.setStyle({ weight: clickWeight });
          }
        });
      });
    });
  }

  if (!map._dotListener) {
    map._dotListener = true;
    map.on('zoomend', function() {
      _polygonLayers.forEach(function(geoLayer) {
        refreshRegionDot(map, geoLayer);
      });
    });
  }
}

const DOT_THRESHOLD_PX = 12;

const POINT_DOT_ZOOM = 7;

const DOT_HIT_RADIUS = 12;

const DOT_BASE_RADIUS = 5;
const DOT_BASE_STROKE = '#ffffff';
const DOT_BASE_WEIGHT = 1.5;

const DOT_HOVER_RADIUS = 8;
const DOT_HOVER_WEIGHT = 2.5;

const PIN_ICON_SIZE = [30, 40];
const PIN_ICON_ANCHOR = [15, 40];

function geometryScreenDiagonalPx(map, geom) {
  const bbox = regionBBox(geom);
  if (!bbox) return null;
  const nw = map.latLngToContainerPoint([bbox.minLat, bbox.minLng]);
  const se = map.latLngToContainerPoint([bbox.maxLat, bbox.maxLng]);
  return Math.hypot(se.x - nw.x, se.y - nw.y);
}

function geometryCenter(geom) {
  const bbox = regionBBox(geom);
  if (!bbox) return null;
  return [(bbox.minLat + bbox.maxLat) / 2, (bbox.minLng + bbox.maxLng) / 2];
}

function trackActiveDot(region, dot) {
  if (!region._activeDotLatLngs) region._activeDotLatLngs = [];
  for (var i = 0; i < region._activeDotLatLngs.length; i++) {
    if (region._activeDotLatLngs[i].dot === dot) return;
  }
  region._activeDotLatLngs.push({ dot: dot, ll: dot.getLatLng() });
}

function untrackActiveDot(region, dot) {
  if (!region._activeDotLatLngs) return;
  region._activeDotLatLngs = region._activeDotLatLngs.filter(function(e) { return e.dot !== dot; });
}

function applyDotHover(dot, stroke) {
  if (!dot || !dot._map) return;
  dot.setRadius(stroke ? DOT_HOVER_RADIUS : DOT_BASE_RADIUS);
  dot.setStyle({
    color: stroke || DOT_BASE_STROKE,
    weight: stroke ? DOT_HOVER_WEIGHT : DOT_BASE_WEIGHT
  });
}

function hoverDotStroke(region) {
  var s = _hoverState;
  if (!s || !region) return null;
  var idx = s.ids.indexOf(region.id);
  if (idx < 0) return null;
  if (s.mode === 'stack') {
    var palette = buildPalette();
    return palette[idx % palette.length].stroke;
  }
  var stroke = null;
  var layer = _polygonLayers.get(region.id);
  if (layer) {
    layer.eachLayer(function(l) {
      if (stroke === null && l._colors) stroke = l._colors.stroke;
    });
  }
  return stroke;
}

function isRegionVisible(region) {
  return !!region && region._countryVisible !== false && region._scopeVisible !== false && region._searchVisible !== false;
}

function refreshRegionDot(map, geoLayer) {
  const region = geoLayer._region;
  const visible = isRegionVisible(region);
  geoLayer.eachLayer(function(l) {
    const dot = l._dot;
    const isPointLike = l._isPoint || (l.feature && l.feature.geometry && l.feature.geometry.type === 'MultiPoint');
    if (!dot) {
      if (!visible && isPointLike) setPointVisible(l, false);
      return;
    }
    if (!visible) {
      map.removeLayer(dot);
      untrackActiveDot(region, dot);
      if (isPointLike) setPointVisible(l, false);
      return;
    }
    let collapsed;
    if (isPointLike) {
      collapsed = map.getZoom() <= POINT_DOT_ZOOM;
    } else {
      const feat = l.feature;
      const diagPx = (feat && feat.geometry) ? geometryScreenDiagonalPx(map, feat.geometry) : null;
      collapsed = diagPx != null && diagPx < DOT_THRESHOLD_PX;
    }
    if (collapsed) {
      if (!map.hasLayer(dot)) {
        dot.addTo(map);
        applyDotHover(dot, hoverDotStroke(region));
      }
      trackActiveDot(region, dot);
      if (isPointLike) setPointVisible(l, false);
    } else {
      map.removeLayer(dot);
      untrackActiveDot(region, dot);
      if (isPointLike) setPointVisible(l, true);
    }
  });
}

function setPointVisible(marker, show) {
  if (!marker) return;
  if (typeof marker.setOpacity === 'function') {
    marker.setOpacity(show ? 1 : 0);
    var pe = marker.getElement && marker.getElement();
    if (pe) pe.style.pointerEvents = show ? 'auto' : 'none';
  } else if (typeof marker.eachLayer === 'function') {
    marker.eachLayer(function(child) { setPointVisible(child, show); });
  }
}

function featureArrowsVisible(map, feat, region) {
  if (!isRegionVisible(region)) return false;
  var diagPx = (feat && feat.geometry) ? geometryScreenDiagonalPx(map, feat.geometry) : null;
  return diagPx == null || diagPx >= DOT_THRESHOLD_PX;
}

function geometryLayer(geo, region) {
  // Normalize to array (backward compat: single geometry → [geometry])
  var geometries;
  if (Array.isArray(geo)) {
    geometries = geo;
  } else if (geo && geo.type) {
    geometries = [geo];
  } else {
    return null;
  }

  var features = geometries.map(function(g) {
    if (g && g.coordinates) wrapGeoCoordinates(g.coordinates);
    var feature = {
      type: 'Feature',
      properties: { id: region.id, name: region.name },
      geometry: g
    };
    // Per-geometry arrow flag (LineString only)
    if (g.type === 'LineString' && (g.arrow === true || (g.properties && g.properties.arrow === true))) {
      feature.properties.arrow = true;
    }
    return feature;
  });

  if (features.length === 1) return features[0];
  return { type: 'FeatureCollection', features: features };
}

function buildHoverContent(region, overlapCount, color) {
  const container = document.createElement('div');
  container.className = 'region-hover-card';
  if (color) container.style.borderLeftColor = color;

  const title = document.createElement('div');
  title.className = 'region-hover-card__title';
  title.textContent = displayName(region.name);

  const desc = document.createElement('div');
  desc.className = 'region-hover-card__desc';
  desc.textContent = region.description || '';

  container.appendChild(title);
  container.appendChild(desc);

  if (overlapCount && overlapCount > 0) {
    var under = document.createElement('div');
    under.className = 'region-hover-card__overlap';
    under.textContent = overlapCount + ' more beneath';
    container.appendChild(under);
  }

  return container;
}

function resolveRegions(regions, ids) {
  var out = [];
  if (!ids || !ids.length) return out;
  for (var i = 0; i < ids.length; i++) {
    for (var j = 0; j < regions.length; j++) {
      if (regions[j].id === ids[i]) { out.push(regions[j]); break; }
    }
  }
  return out;
}

function distToSegment(p, a, b) {
  var dx = b.x - a.x, dy = b.y - a.y;
  if (dx === 0 && dy === 0) return p.distanceTo(a);
  var t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  var cx = a.x + t * dx, cy = a.y + t * dy;
  return Math.sqrt((p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy));
}

function nearGeometry(region, lat, lng, map, tolPx) {
  var geo = region.geojson;
  var geometries = Array.isArray(geo) ? geo : [geo];
  var p = map.latLngToContainerPoint([lat, lng]);
  for (var i = 0; i < geometries.length; i++) {
    var g = geometries[i];
    if (!g || !g.type || !g.coordinates) continue;
    if (g.type === 'LineString' || g.type === 'MultiLineString') {
      var lines = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
      for (var li = 0; li < lines.length; li++) {
        var line = lines[li];
        for (var s = 0; s < line.length - 1; s++) {
          var a = map.latLngToContainerPoint([line[s][1], line[s][0]]);
          var b = map.latLngToContainerPoint([line[s + 1][1], line[s + 1][0]]);
          if (distToSegment(p, a, b) <= tolPx) return true;
        }
      }
    } else if (g.type === 'Point') {
      var q = map.latLngToContainerPoint([g.coordinates[1], g.coordinates[0]]);
      if (p.distanceTo(q) <= tolPx) return true;
    } else if (g.type === 'MultiPoint') {
      for (var pi = 0; pi < g.coordinates.length; pi++) {
        var q2 = map.latLngToContainerPoint([g.coordinates[pi][1], g.coordinates[pi][0]]);
        if (p.distanceTo(q2) <= tolPx) return true;
      }
    }
  }
  return false;
}

function dotAtPoint(region, containerPoint) {
  var dots = region._activeDotLatLngs;
  if (!dots || !dots.length) return false;
  var map = window._geoguideMap;
  for (var i = 0; i < dots.length; i++) {
    if (map.latLngToContainerPoint(dots[i].ll).distanceTo(containerPoint) <= DOT_HIT_RADIUS) return true;
  }
  return false;
}

function pinAtPoint(region, containerPoint) {
  var map = window._geoguideMap;
  if (!map || map.getZoom() <= POINT_DOT_ZOOM) return false;
  var geoLayer = window._polygonLayers && window._polygonLayers.get(region.id);
  if (!geoLayer) return false;
  var halfW = PIN_ICON_SIZE[0] / 2;
  var h = PIN_ICON_SIZE[1];
  var hit = false;
  geoLayer.eachLayer(function(l) {
    if (hit || !l._isPoint || !map.hasLayer(l)) return;
    var anchor = map.latLngToContainerPoint(l.getLatLng());
    if (containerPoint.x >= anchor.x - halfW && containerPoint.x <= anchor.x + halfW
        && containerPoint.y >= anchor.y - h && containerPoint.y <= anchor.y) {
      hit = true;
    }
  });
  return hit;
}

function regionsAtPoint(regions, lat, lng) {
  var map = window._geoguideMap;
  if (!map) return [];
  var hit = [];
  var p = map.latLngToContainerPoint([lat, lng]);
  for (var i = 0; i < regions.length; i++) {
    var r = regions[i];
    if (r._searchVisible === false) continue;
    if (r._scopeVisible === false) continue;
    if (!r.geojson) continue;
    if (regionContainsPoint(r, lat, lng) || nearGeometry(r, lat, lng, map, 12) || dotAtPoint(r, p) || pinAtPoint(r, p)) {
      hit.push(r);
    }
  }
  hit.reverse();
  return hit;
}

function onMapHoverMove(e) {
  _hoverLatLng = e.latlng;
  _hoverContainerPoint = e.containerPoint;
  if (_hoverRaf) return;
  _hoverRaf = true;
  requestAnimationFrame(function() {
    _hoverRaf = false;
    var ll = _hoverLatLng;
    if (!ll) return;
    renderHover(regionsAtPoint(_hoverRegions, ll.lat, ll.lng), ll);
  });
}

function onMapHoverLeave() {
  _hoverLatLng = null;
  _hoverContainerPoint = null;
  clearHover();
}

function onMapMoveEnd() {
  var map = window._geoguideMap;
  if (!map || !_hoverContainerPoint) return;
  var ll = map.containerPointToLatLng(_hoverContainerPoint);
  _hoverLatLng = ll;
  renderHover(regionsAtPoint(_hoverRegions, ll.lat, ll.lng), ll);
}

function renderHover(set, latlng) {
  var ids = [];
  for (var i = 0; i < set.length; i++) ids.push(set[i].id);
  if (_hoverState && _hoverState.ids.length === ids.length) {
    var same = true;
    for (var s = 0; s < ids.length; s++) {
      if (_hoverState.ids[s] !== ids[s]) { same = false; break; }
    }
    if (same) {
      clampHoverToMap(window._geoguideMap, latlng);
      return;
    }
  }
  clearHover();
  if (set.length === 0) return;
  if (set.length === 1) showSingleHover(set[0], latlng);
  else showOverlapStack(set, latlng);
}

function clearHover() {
  if (_hoverState) {
    _hoverState.tooltips.forEach(function(t) {
      if (!t) return;
      if (t._map) t.remove();
      var el = t.getElement && t.getElement();
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    if (_hoverState.styled && _hoverState.styled.length) {
      restoreOverlapColors(_hoverState.styled);
    }
    _hoverState = null;
  }
}

var HOVER_EDGE_GAP = 6;

function hoverOccluder() {
  var panel = document.getElementById('tag-filter-panel');
  if (!panel || panel.hidden) return null;
  var r = panel.getBoundingClientRect();
  return (r.width && r.height) ? r : null;
}

function clampHoverToMap(map, latlng) {
  var s = _hoverState;
  if (!map || !s || !s.tooltips.length) return;
  var contRect = map.getContainer().getBoundingClientRect();
  var pt = map.latLngToContainerPoint(latlng);
  var cursorY = contRect.top + pt.y;
  var cursorX = contRect.left + pt.x;
  if (!s.deltas) {
    var top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    s.tooltips.forEach(function(t) {
      var el = t.getElement();
      if (!el) return;
      var r = el.getBoundingClientRect();
      top = Math.min(top, r.top - cursorY);
      bottom = Math.max(bottom, r.bottom - cursorY);
      left = Math.min(left, r.left - cursorX);
      right = Math.max(right, r.right - cursorX);
    });
    if (!isFinite(top)) return;
    s.deltas = { top: top, bottom: bottom, left: left, right: right };
  }
  var minShift = contRect.top + HOVER_EDGE_GAP - cursorY - s.deltas.top;
  var maxShift = contRect.bottom - HOVER_EDGE_GAP - cursorY - s.deltas.bottom;
  var occ = hoverOccluder();
  if (occ && cursorX + s.deltas.right > occ.left && cursorX + s.deltas.left < occ.right) {
    var belowOcc = occ.bottom + HOVER_EDGE_GAP - cursorY - s.deltas.top;
    if (belowOcc > minShift && belowOcc <= maxShift) minShift = belowOcc;
  }
  var shift = minShift > maxShift ? minShift : Math.min(Math.max(0, minShift), maxShift);
  if (shift === s.shift) {
    s.tooltips.forEach(function(t) { if (t && t._map) t.setLatLng(latlng); });
    return;
  }
  s.shift = shift;
  s.tooltips.forEach(function(t) {
    if (!t || !t._map) return;
    if (!t._hoverBaseOffset) {
      var o = t.options.offset || [0, 0];
      t._hoverBaseOffset = [o[0], o[1]];
    }
    t.options.offset = [t._hoverBaseOffset[0], t._hoverBaseOffset[1] + shift];
    t.setLatLng(latlng);
  });
}

function showSingleHover(region, latlng) {
  var map = window._geoguideMap;
  if (!map) return;
  var layer = _polygonLayers.get(region.id);
  if (layer) {
    layer.eachLayer(function(l) {
      applyDotHover(l._dot, (l._colors || {}).stroke);
      if (l._isPoint) return;
      var colors = l._colors || {};
      if (l._isLine) {
        l.setStyle({ color: colors.stroke, weight: computeLineWeight(map) + 2, opacity: 1, fillOpacity: 0 });
      } else {
        l.setStyle({ fillColor: colors.fill, color: colors.stroke, fillOpacity: 0.68, weight: 3.6 });
      }
    });
  }
  if (window._prefetchReactions) window._prefetchReactions(region.id);
  var tip = L.tooltip({ direction: 'auto', className: 'region-hover-shell', opacity: 1 });
  tip.setContent(buildHoverContent(region, 0));
  tip.setLatLng(latlng);
  tip.openOn(map);
  _hoverState = { ids: [region.id], mode: 'single', tooltips: [tip], styled: [region] };
  clampHoverToMap(map, latlng);
}

function showOverlapStack(overlap, latlng) {
  var map = window._geoguideMap;
  if (!map) return;
  var palette = buildPalette();
  var tooltips = [];
  var count = Math.min(5, overlap.length);
  for (var i = 0; i < count; i++) {
    var extra = (i === count - 1) ? Math.max(0, overlap.length - count) : 0;
    var border = palette[i % palette.length].stroke;
    var tip = L.tooltip({
      direction: 'top',
      className: 'region-hover-shell region-hover-shell--stack',
      opacity: 1,
      offset: [0, 0]
    });
    tip.setContent(buildHoverContent(overlap[i], extra, border));
    tip.setLatLng(latlng);
    tip.openOn(map);
    tooltips.push(tip);
  }
  var cards = tooltips.map(function(t) {
    var el = t.getElement();
    return el && el.querySelector('.region-hover-card');
  });
  var maxW = 0;
  cards.forEach(function(c) { if (c) maxW = Math.max(maxW, c.offsetWidth); });
  cards.forEach(function(c) { if (c) c.style.width = maxW + 'px'; });
  applyOverlapColors(overlap);
  if (window._prefetchReactions) window._prefetchReactions(overlap[0].id);
  var cum = 0;
  for (var i = 0; i < tooltips.length; i++) {
    var el = tooltips[i].getElement();
    var h = el ? el.getBoundingClientRect().height : 60;
    tooltips[i].options.offset = [0, -cum];
    tooltips[i].setLatLng(latlng);
    cum += h + 6;
  }
  var ids = [];
  for (var j = 0; j < overlap.length; j++) ids.push(overlap[j].id);
  _hoverState = { ids: ids, mode: 'stack', tooltips: tooltips, styled: overlap };
  clampHoverToMap(map, latlng);
}

function applyOverlapColors(overlap) {
  var map = window._geoguideMap;
  if (!map) return;
  var palette = buildPalette();
  overlap.forEach(function(region, i) {
    var stroke = palette[i % palette.length].stroke;
    var layer = _polygonLayers.get(region.id);
    if (!layer) return;
    layer.eachLayer(function(l) {
      applyDotHover(l._dot, stroke);
      if (l._isPoint) return;
      var base = l._colors || {};
      if (l._isLine) {
        l.setStyle({ color: stroke, weight: computeLineWeight(map) + 2, opacity: 1, fillOpacity: 0 });
      } else {
        l.setStyle({
          fillColor: base.fill,
          color: stroke,
          fillOpacity: Math.min(0.85, (typeof base.fillOpacity === 'number' ? base.fillOpacity : 0.52) + 0.2),
          weight: 4
        });
      }
    });
  });
}

function restoreOverlapColors(overlap) {
  var map = window._geoguideMap;
  overlap.forEach(function(region) {
    var layer = _polygonLayers.get(region.id);
    if (!layer) return;
    layer.eachLayer(function(l) {
      applyDotHover(l._dot, null);
      if (l._isPoint) return;
      var colors = l._colors;
      if (!colors) return;
      if (region._countryVisible === false || region._searchVisible === false) {
        l.setStyle(l._isLine ? { opacity: 0 } : { opacity: 0, fillOpacity: 0 });
      } else if (l._isLine) {
        l.setStyle({ color: colors.stroke, weight: computeLineWeight(map), opacity: 1, fillOpacity: 0 });
      } else {
        l.setStyle({ fillColor: colors.fill, color: colors.stroke, fillOpacity: 0.52, weight: 2.5 });
      }
    });
  });
}

function repositionOverlapTabs() {
  var container = document.getElementById('overlap-tabs');
  var modal = document.getElementById('modal');
  if (!container || container.hidden) return;
  if (!modal || modal.hidden) return;
  var rect = modal.getBoundingClientRect();
  var tabsH = container.offsetHeight || 42;
  container.style.left = rect.left + 'px';
  container.style.right = Math.max(0, window.innerWidth - rect.right) + 'px';
  if (rect.top < tabsH + 4) {
    container.style.top = Math.max(4, rect.top) + 'px';
    container.style.transform = 'none';
  } else {
    container.style.top = rect.top + 'px';
    container.style.transform = 'translateY(-100%)';
  }
  if (_overlapTabsState.scrollUpdate) _overlapTabsState.scrollUpdate();
}

function onModalTransitionEnd(e) {
  if (e.propertyName === 'transform') repositionOverlapTabs();
}

function showOverlapTabs(regions, overlapIds, currentId) {
  var container = document.getElementById('overlap-tabs');
  var track = document.getElementById('overlap-tabs-track');
  if (!container || !track) return;

  track.innerHTML = '';
  resolveRegions(regions, overlapIds).forEach(function(region) {
    var id = region.id;
    var btn = document.createElement('button');
    btn.className = 'overlap-tab' + (id === currentId ? ' is-active' : '');
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', id === currentId ? 'true' : 'false');
    btn.dataset.regionId = id;

    var rec = (window._countryMap || {})[region.region];
    if (rec && rec.flag) {
      var f = rec.flag;
      var flagImg = document.createElement('img');
      flagImg.className = 'overlap-tab__flag';
      flagImg.src = f.indexOf('http') === 0 ? f : 'https://flagcdn.com/w80/' + f + '.png';
      flagImg.alt = '';
      flagImg.setAttribute('aria-hidden', 'true');
      flagImg.decoding = 'async';
      btn.appendChild(flagImg);
    }

    var label = document.createElement('span');
    label.className = 'overlap-tab__label';
    label.textContent = displayName(region.name);
    btn.appendChild(label);
    btn.title = displayName(region.name);

    btn.addEventListener('click', function() {
      openModal(region);
      showOverlapTabs(regions, overlapIds, region.id);
    });

    track.appendChild(btn);
  });

  container.hidden = false;

  if (!_overlapTabsState.repositionBound) {
    window.addEventListener('resize', repositionOverlapTabs);
    _overlapTabsState.repositionBound = true;
  }

  if (!_overlapTabsState.scrollBound) {
    _overlapTabsState.scrollUpdate = setupHorizontalScroll(
      track,
      document.getElementById('overlap-tabs-left'),
      document.getElementById('overlap-tabs-right')
    );
    _overlapTabsState.scrollBound = true;
  }
  repositionOverlapTabs();

  requestAnimationFrame(repositionOverlapTabs);
  var modal = document.getElementById('modal');
  if (modal) {
    modal.removeEventListener('transitionend', onModalTransitionEnd);
    modal.addEventListener('transitionend', onModalTransitionEnd);
  }
}

function hideOverlapTabs() {
  var container = document.getElementById('overlap-tabs');
  if (container) container.hidden = true;
  if (_overlapTabsState.repositionBound) {
    window.removeEventListener('resize', repositionOverlapTabs);
    _overlapTabsState.repositionBound = false;
  }
  var modal = document.getElementById('modal');
  if (modal) modal.removeEventListener('transitionend', onModalTransitionEnd);
}
window.hideOverlapTabs = hideOverlapTabs;

function countryMetaFor(regions, countryId) {
  return (regions || []).filter(function(r) {
    return r.scope === 'country' && r.region === countryId;
  });
}

function updateCountryMetaEntry(regions, countryId) {
  var wrap = document.getElementById('country-meta-entry');
  if (!wrap) return;
  var btn = document.getElementById('country-meta-btn');
  var addBtn = document.getElementById('country-add-meta-btn');

  var list = countryMetaFor(regions, countryId);
  var has = list.length > 0;

  if (btn) {
    btn.hidden = !has;
    if (has) {
      btn._countryMetaIds = list.map(function(r) { return r.id; });
      btn.setAttribute('aria-label', list.length === 1
        ? 'Open the country-wide guide'
        : 'Open one of ' + list.length + ' country-wide guides');
    } else {
      btn._countryMetaIds = [];
    }
  }
  if (addBtn) {
    var info = (window._countryMap && countryId && window._countryMap[countryId]) || null;
    var label = (info && info.name) || (typeof countryNames !== 'undefined' && countryNames[countryId]) || '';
    addBtn._countryId = countryId || '';
    addBtn.title = label ? ('Add meta in ' + label) : 'Add meta';
    addBtn.setAttribute('aria-label', addBtn.title);
  }
  wrap.hidden = false;
}

function openExploreAddMetaModal(countryId) {
  if (!window.GeoUI || typeof window.GeoUI.modal !== 'function') {
    window.location.href = '/submit' + (countryId ? '?country=' + encodeURIComponent(countryId) : '');
    return;
  }
  var info = (window._countryMap && countryId && window._countryMap[countryId]) || null;
  var name = (info && info.name) || (typeof countryNames !== 'undefined' && countryNames[countryId]) || 'this country';
  var flag = (info && info.flag) || '';

  function buildScopeChoices(ctx) {
    var list = document.createElement('div');
    list.className = 'scope-choice';
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Submission scope');
    var items = [
      { scope: 'region', label: 'Specific area' },
      { scope: 'country', label: 'Whole country/region' }
    ];
    items.forEach(function(item) {
      var opt = document.createElement('label');
      opt.className = 'scope-choice__opt';
      opt.setAttribute('data-scope', item.scope);
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'explore-add-meta-scope';
      radio.value = item.scope;
      var text = document.createElement('span');
      text.textContent = item.label;
      opt.appendChild(radio);
      opt.appendChild(text);
      radio.addEventListener('change', function() {
        list.querySelectorAll('.scope-choice__opt').forEach(function(el) {
          el.classList.toggle('is-selected', el === opt);
        });
        var qs = [];
        if (countryId) qs.push('country=' + encodeURIComponent(countryId));
        qs.push('scope=' + encodeURIComponent(item.scope));
        var targetUrl = '/submit?' + qs.join('&');
        if (!window._user) {
          var loginHref = typeof window.buildLoginUrl === 'function'
            ? window.buildLoginUrl(targetUrl)
            : '/api/auth?action=login&return_to=' + encodeURIComponent(targetUrl);
          ctx.update({
            title: 'Sign in to continue',
            titleAddon: buildCountryBadge,
            beforeMessage: null,
            message: 'Sign in to contribute metas.',
            bodyContent: null,
            actions: [
              { id: 'login', label: 'Login with Discord', variant: 'primary', href: loginHref, autofocus: true }
            ]
          });
          return;
        }
        ctx.close(item.scope);
        window.location.href = targetUrl;
      });
      list.appendChild(opt);
    });
    return list;
  }

  function buildCountryBadge() {
    if (!countryId) return null;
    var chip = document.createElement('span');
    chip.className = 'gg-dialog__country-chip';
    if (flag) {
      var img = document.createElement('img');
      img.className = 'gg-dialog__country-flag';
      img.src = 'https://flagcdn.com/w40/' + encodeURIComponent(flag) + '.png';
      img.alt = '';
      img.setAttribute('aria-hidden', 'true');
      img.onerror = function() { this.style.display = 'none'; };
      chip.appendChild(img);
    }
    var span = document.createElement('span');
    span.textContent = name;
    chip.appendChild(span);
    return chip;
  }

  window.GeoUI.modal({
    id: 'explore-add-meta-dialog',
    className: 'empty-country-dialog',
    title: 'Add Meta',
    titleAddon: buildCountryBadge,
    bodyContent: buildScopeChoices,
    actions: []
  });
}

function openRegionById(id) {
  var region = null;
  for (var i = 0; i < _hoverRegions.length; i++) {
    if (_hoverRegions[i].id === id) { region = _hoverRegions[i]; break; }
  }
  if (!region) return false;

  var targetCid = region.region || region.country_id;
  if (targetCid && typeof syncActiveCountryTab === 'function') {
    syncActiveCountryTab(targetCid, _hoverRegions);
  }

  openModal(region);
  if (region.scope === 'country') {
    var list = countryMetaFor(_hoverRegions, region.region);
    if (list.length > 1) {
      showOverlapTabs(_hoverRegions, list.map(function(r) { return r.id; }), id);
      return true;
    }
  }
  return true;
}
window._openRegionById = openRegionById;

(function bindCountryMetaClick() {
  var btn = document.getElementById('country-meta-btn');
  if (btn) {
    btn.addEventListener('click', function() {
      var ids = btn._countryMetaIds || [];
      if (!ids.length) return;
      openRegionById(ids[0]);
    });
  }
  var addBtn = document.getElementById('country-add-meta-btn');
  if (addBtn) {
    addBtn.addEventListener('click', function() {
      openExploreAddMetaModal(addBtn._countryId || _activeRegion || '');
    });
  }
})();

//
(function bindCountryMetaShift() {
  var toggle = document.getElementById('map-search-toggle');
  var wrap = document.getElementById('country-meta-entry');
  if (!toggle || !wrap) return;
  var sync = function() {
    var shift = false;
    if (toggle.getAttribute('aria-expanded') === 'true') {
      var field = document.getElementById('map-search-field');
      if (field && !field.hidden) {
        shift = field.getBoundingClientRect().right > wrap.getBoundingClientRect().left;
      }
    }
    wrap.classList.toggle('is-shifted', shift);
  };
  new MutationObserver(sync).observe(toggle, { attributes: true, attributeFilter: ['aria-expanded'] });
  window.addEventListener('resize', sync);
  sync();
})();

let _activeRegion = null;
if (typeof window !== 'undefined') {
  window._getActiveRegion = function() { return _activeRegion; };
}

function syncActiveCountryTab(countryId, regions) {
  if (!countryId || countryId === _activeRegion) return;
  _activeRegion = countryId;
  if (typeof window !== 'undefined') window._activeRegion = countryId;
  if (typeof closeContributorsPanel === 'function') closeContributorsPanel();
  if (window._selectedContributors && window._selectedContributors.country_id !== countryId) {
    window._selectedContributors = null;
    document.dispatchEvent(new CustomEvent('contribfilter:change'));
  }
  document.querySelectorAll('.country-tab').forEach(function(btn) {
    btn.classList.toggle('is-active', btn.dataset.region === countryId);
  });
  if (typeof updateCountryMetaEntry === 'function') {
    updateCountryMetaEntry(regions || _hoverRegions || window._allRegions || [], countryId);
  }
  if (typeof window._prefetchContributors === 'function') {
    window._prefetchContributors(countryId);
  }
  document.dispatchEvent(new CustomEvent('countrychange', {
    detail: { country: countryId, regions: regions || _hoverRegions || window._allRegions || [] }
  }));
}

function handleRegionClick(region, regions, e) {
  if (region._searchVisible === false) return;
  if (region._scopeVisible === false) return;
  L.DomEvent.stopPropagation(e);
  if (window._compareBasket && window._compareBasket.getSlots().length > 0) {
    window._compareBasket.add(region);
    return;
  }
  var rawLat = e.latlng.lat;
  var rawLng = e.latlng.lng;
  var overlapping = [region.id].concat(
    findOverlappingRegions(regions, rawLat, rawLng, region.id)
  );

  var targetCid = region.region || region.country_id;
  if (targetCid) syncActiveCountryTab(targetCid, regions);

  openModal(region);
  if (overlapping.length > 1) {
    showOverlapTabs(regions, overlapping, region.id);
  } else {
    hideOverlapTabs();
  }
}

function initCountryTabs(regions, defaultRegion, skipUrlSync, skipFitBounds) {
  const bar = document.getElementById('country-bar');
  bar.innerHTML = '';

  var countryMap = window._countryMap || {};

  function flagUrl(rec) {
    var f = rec.flag;
    if (!f) return '';
    if (f.startsWith('http')) return f;
    return 'https://flagcdn.com/w80/' + f + '.png';
  }

  // Collect country ids that have data, plus all from _countryMap
  var ids = Object.keys(countryMap);
  if (ids.length === 0) {
    // Fallback: extract from regions data
    var seen = {};
    regions.forEach(function(r) { seen[r.region] = true; });
    ids = Object.keys(seen);
  }

  // Sort by _countryMap sort_order, then alphabetically
  ids = sortCountryIds(countryMap);

  ids.forEach(function(id) {
    var rec = countryMap[id];
    var displayName = rec ? rec.name : id;

    const btn = document.createElement('button');
    btn.className = 'country-tab';
    btn.setAttribute('role', 'tab');

    if (rec && rec.flag) {
      var flagImg = document.createElement('img');
      flagImg.className = 'country-tab__flag';
      flagImg.src = flagUrl(rec);
      flagImg.alt = '';
      flagImg.setAttribute('aria-hidden', 'true');
      flagImg.loading = 'lazy';
      flagImg.decoding = 'async';
      btn.appendChild(flagImg);
    }

    var label = document.createElement('span');
    label.textContent = displayName;
    btn.appendChild(label);

    btn.dataset.region = id;
    btn.addEventListener('click', function() {
      if (typeof window._onCountryTabClick === 'function') {
        window._onCountryTabClick(id);
      } else {
        switchCountry(regions, id);
      }
    });
    bar.appendChild(btn);

    if (id === defaultRegion) {
      btn.classList.add('is-active');
      _activeRegion = id;
    }
  });

  // If defaultRegion wasn't in the list, activate the first tab
  if (!_activeRegion && ids.length > 0) {
    _activeRegion = ids[0];
    var firstBtn = bar.querySelector('.country-tab');
    if (firstBtn) firstBtn.classList.add('is-active');
  }

  setupCountryScroll(bar);

  switchCountry(regions, _activeRegion || defaultRegion, skipUrlSync, skipFitBounds);
}

function setupHorizontalScroll(bar, left, right) {
  if (!bar || !left || !right) return function() {};

  function update() {
    const max = bar.scrollWidth - bar.clientWidth;
    const overflow = max > 1;
    left.hidden = !overflow;
    right.hidden = !overflow;
    if (!overflow) return;
    left.disabled = bar.scrollLeft <= 0;
    right.disabled = bar.scrollLeft >= max - 1;
  }

  const step = function() { return Math.max(120, bar.clientWidth * 0.7); };
  left.addEventListener('click', function() { bar.scrollBy({ left: -step(), behavior: 'smooth' }); });
  right.addEventListener('click', function() { bar.scrollBy({ left: step(), behavior: 'smooth' }); });

  bar.addEventListener('wheel', function(e) {
    const max = bar.scrollWidth - bar.clientWidth;
    if (max <= 0) return;
    const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    const target = bar.scrollLeft + delta;
    if (target < 0 || target > max) return;
    e.preventDefault();
    bar.scrollLeft = target;
  }, { passive: false });

  bar.addEventListener('scroll', update);
  window.addEventListener('resize', update);
  update();
  return update;
}

function setupCountryScroll(bar) {
  const row = bar.parentElement;
  return setupHorizontalScroll(
    bar,
    row && row.querySelector('.country-scroll--left'),
    row && row.querySelector('.country-scroll--right')
  );
}

function switchCountry(regions, regionName, skipUrlSync, skipFitBounds) {
  if (typeof clearHover === 'function') clearHover();
  _activeRegion = regionName;
  if (typeof window !== 'undefined') window._activeRegion = regionName;
  if (typeof closeContributorsPanel === 'function') closeContributorsPanel();

  if (typeof window._prefetchContributors === 'function') window._prefetchContributors(regionName);

  if (!skipUrlSync && window.history && window.history.replaceState) {
    var url = new URL(window.location);
    url.searchParams.set('country', regionName);
    window.history.replaceState(null, '', url.toString());
  }

  document.querySelectorAll('.country-tab').forEach(function(btn) {
    btn.classList.toggle('is-active', btn.dataset.region === regionName);
  });

  updateAllRegionLayersVisibility(regions, regionName);

  if (window._selectedContributors) {
    window._selectedContributors = null;
    document.dispatchEvent(new CustomEvent('contribfilter:change'));
  }

  var bounds = getCountryBounds(regionName, regions);
  if (!skipFitBounds && window._geoguideMap) {
    window._geoguideMap.fitBounds(bounds, { padding: [20, 20] });
  }

  updateCountryMetaEntry(regions, regionName);

  document.dispatchEvent(new CustomEvent('countryfilter:change', { detail: { country: regionName } }));
}

function setRegionLayerVisibility(region, layer, show) {
  if (!layer) return;
  var map = window._geoguideMap;
  layer.eachLayer(function(l) {
    var feat = l.feature;
    var geomType = feat && feat.geometry && feat.geometry.type;
    if (l._isPoint || geomType === 'MultiPoint') {
      setPointVisible(l, show);
      return;
    }
    var isLine = geomType === 'LineString';
    if (typeof l.setStyle === 'function') {
      if (isLine) {
        l.setStyle({ opacity: show ? 1 : 0 });
      } else {
        l.setStyle({ opacity: show ? 1 : 0, fillOpacity: show ? 0.52 : 0 });
      }
    }
    if (l._arrowDecorator) {
      if (show && map && featureArrowsVisible(map, feat, region)) {
        l._arrowDecorator.addTo(map);
      } else if (map) {
        map.removeLayer(l._arrowDecorator);
      }
    }
    if (l._path) {
      l._path.style.pointerEvents = (show && !isLine) ? 'auto' : 'none';
    }
    if (l._clickTarget) {
      if (show && map) {
        l._clickTarget.addTo(map);
      } else if (map) {
        map.removeLayer(l._clickTarget);
      }
    }
  });
  if (map) {
    refreshRegionDot(map, layer);
  }
}
window.setRegionLayerVisibility = setRegionLayerVisibility;

function updateAllRegionLayersVisibility(regions, activeCountry) {
  var list = regions || window._allRegions || [];
  var currentCountry = activeCountry || window._activeRegion;
  var scope = (window.__countryScope && typeof window.__countryScope.get === 'function')
    ? window.__countryScope.get()
    : 'all';

  var isCurrentOnly = (scope === 'current');

  list.forEach(function(r) {
    var cid = r.region || r.country_id;
    var scopeVisible = !isCurrentOnly || (cid === currentCountry);
    r._scopeVisible = scopeVisible;
    r._countryVisible = scopeVisible;

    var layer = _polygonLayers && _polygonLayers.get(r.id);
    if (!layer) return;

    var show = isRegionVisible(r);
    setRegionLayerVisibility(r, layer, show);
  });
}
window.updateAllRegionLayersVisibility = updateAllRegionLayersVisibility;

window.applyCountryScope = function() {
  if (typeof clearHover === 'function') clearHover();
  var regs = window._allRegions || [];
  updateAllRegionLayersVisibility(regs, window._activeRegion);
  var searchInput = document.getElementById('search-input');
  if (typeof applyFilters === 'function') {
    applyFilters(regs, searchInput ? searchInput.value : '');
  }
};

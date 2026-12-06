function initSearch(regions) {
  const searchInput = document.getElementById('search-input');

  var searchTimer = null;
  function runSearchNow() {
    clearTimeout(searchTimer);
    applyFilters(regions, searchInput.value);
  }
  searchInput.addEventListener('input', function(e) {
    if (e.isComposing) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function() { applyFilters(regions, searchInput.value); }, 180);
  });
  searchInput.addEventListener('compositionend', runSearchNow);
  searchInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) runSearchNow();
  });

  document.addEventListener('tagfilter:change', function() {
    applyFilters(regions, searchInput.value);
  });

  document.addEventListener('contribfilter:change', function() {
    applyFilters(regions, searchInput.value);
  });
}

function applyFilters(regions, query) {
  if (typeof clearHover === 'function') clearHover();
  const q = (query || '').toLowerCase().trim();
  const tagsByCategory = window._selectedTagsByCategory || {};
  let visibleCount = 0;

  var list = window._allRegions || regions || [];
  list.forEach(function(region) {
    let visible = true;

    if (q && region.name.toLowerCase().indexOf(q) === -1) {
      visible = false;
    }

    const activeCats = Object.keys(tagsByCategory).filter(function(c) {
      return tagsByCategory[c] && tagsByCategory[c].length > 0;
    });
    if (activeCats.length > 0) {
      const childrenMap = window._tagChildrenMap || {};
      const scopedChildren = window._scopedChildrenMap || {};
      const legacyTagToCats = window._legacyTagToCats || {};
      const matchAllCats = activeCats.every(function(catName) {
        const wanted = tagsByCategory[catName];
        const regionTags = region.tags || [];
        // OR within the category: region matches if it has ANY wanted tag
        return wanted.some(function(t) {
          return regionTags.some(function(rt) {
            var p = typeof parseTag === 'function' ? parseTag(rt) : { category: null, name: rt };
            var rtName = p.name;
            var rtCat = p.category;

            // Check if tag name matches wanted or a child of wanted
            var nameMatches = (rtName === t);
            if (!nameMatches) {
              var children = scopedChildren[catName + ':' + t] || childrenMap[t];
              if (children && children.length > 0) {
                nameMatches = children.indexOf(rtName) !== -1;
              }
            }
            if (!nameMatches) return false;

            // Name matches! Now verify category match
            if (rtCat) {
              // rt explicitly specified category: MUST match catName
              return rtCat === catName;
            } else {
              // Legacy tag without category prefix
              var cats = legacyTagToCats[rtName];
              if (cats && cats.length > 0) {
                return cats.indexOf(catName) !== -1;
              }
              // Fallback if not found in catalog
              return true;
            }
          });
        });
      });
      if (!matchAllCats) visible = false;
    }

    const contrib = window._selectedContributors;
    if (contrib) {
      const regionCid = region.region || region.country_id || '';
      if (!contrib.country_id || regionCid === contrib.country_id) {
        const uid = region.user_id || '';
        const selectedIds = contrib.user_ids || [];
        if (selectedIds.length === 0) {
          visible = false;
        } else if (uid && selectedIds.indexOf(uid) === -1) {
          visible = false;
        }
      }
    }

    region._searchVisible = visible;
    const layer = window._polygonLayers && window._polygonLayers.get(region.id);
    if (layer) {
      var show = visible && region._countryVisible !== false && region._scopeVisible !== false;
      if (typeof window.setRegionLayerVisibility === 'function') {
        window.setRegionLayerVisibility(region, layer, show);
      } else if (typeof refreshRegionDot === 'function' && window._geoguideMap) {
        refreshRegionDot(window._geoguideMap, layer);
      }
    }

    if (visible && region._countryVisible !== false && region._scopeVisible !== false) visibleCount++;
  });

  const statusEl = document.getElementById('filter-status');
  if (statusEl) {
    statusEl.textContent = visibleCount + ' / ' + list.length + ' regions visible';
  }
}

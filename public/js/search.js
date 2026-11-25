/**
 * 初始化搜索和标签筛选
 * @param {Array} regions — 全部区域数据
 */
function initSearch(regions) {
  const searchInput = document.getElementById('search-input');

  // 搜索输入:180ms 防抖 + IME 守卫。
  // 防抖:每敲一个字符 applyFilters 都要遍历全部 region 并逐个改 Leaflet 图层样式。
  // IME 守卫:中文组词过程中 input 会连发若干半截拼音,不过滤到中间态、也就不会闪。
  // 组词结束(compositionend)与回车立即结算,不等防抖。语义仍是 applyFilters(regions, value)。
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

  // 监听来自标签下拉菜单的筛选变化
  document.addEventListener('tagfilter:change', function() {
    applyFilters(regions, searchInput.value);
  });

  // 监听贡献者筛选变化
  document.addEventListener('contribfilter:change', function() {
    applyFilters(regions, searchInput.value);
  });
}

/**
 * 应用搜索 + 标签 + 国家三重筛选
 */
function applyFilters(regions, query) {
  if (typeof clearHover === 'function') clearHover();
  const q = (query || '').toLowerCase().trim();
  const tagsByCategory = window._selectedTagsByCategory || {};
  let visibleCount = 0;

  var list = window._allRegions || regions || [];
  list.forEach(function(region) {
    let visible = true;

    // 文本搜索
    if (q && region.name.toLowerCase().indexOf(q) === -1) {
      visible = false;
    }

    // 标签筛选：同 category 内 OR（任一 tag 命中即可），跨 category 为 AND。
    // 含子标签继承：选父标签 = 也匹配所有子标签。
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

    // 贡献者筛选：仅作用于 contrib.country_id（不误伤 scope==='all' 下的其他国家）。
    // 全不选（Deselect all，user_ids 为空）时隐藏该国全部条目（含无 user_id 历史条目）。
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

    // 国家筛选（由 countryTabs 模块控制，这里不覆盖）
    // 此处仅叠加搜索和标签条件

    // 更新地图图层可见性（共用 map.js 的 setRegionLayerVisibility，同步几何/图钉/箭头/_clickTarget/_dot）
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

  // 更新实时区域的可见区域计数
  const statusEl = document.getElementById('filter-status');
  if (statusEl) {
    statusEl.textContent = visibleCount + ' / ' + list.length + ' regions visible';
  }
}

/**
 * GeoGuide 应用入口
 * 加载数据 → 初始化地图 → 渲染区域 → 绑定交互
 */
(function() {
  'use strict';

  var _countrySubmissionsCache = new Map();
  var _countryPending = new Map();
  var _countrySwitchSeq = 0;

  function fetchCountrySubmissions(countryId) {
    if (_countrySubmissionsCache.has(countryId)) {
      return Promise.resolve(_countrySubmissionsCache.get(countryId));
    }
    if (_countryPending.has(countryId)) {
      return _countryPending.get(countryId);
    }
    var p = fetch('/api/submissions?country=' + encodeURIComponent(countryId))
      .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function(raw) {
        var records = normalizeRecords(raw);
        _countrySubmissionsCache.set(countryId, records);
        _countryPending.delete(countryId);
        return records;
      })
      .catch(function(err) {
        _countryPending.delete(countryId);
        throw err;
      });
    _countryPending.set(countryId, p);
    return p;
  }

  document.addEventListener('DOMContentLoaded', function() {
    var rawSearch = window.location.search ? window.location.search.replace(/^\?/, '').trim() : '';
    var urlParams = new URLSearchParams(window.location.search);

    // 提取 country 参数（兼容 ?country= 与简写 ?c=）
    var hasCountry = urlParams.has('country');
    var hasC = urlParams.has('c');
    var requestedCountry = null;
    var invalidToken = null;

    if (hasCountry || hasC) {
      var val = (hasCountry ? urlParams.get('country') : urlParams.get('c')) || '';
      val = val.trim();
      if (val) {
        requestedCountry = val;
      } else {
        // 传入了 ?c 或 ?country= 但未附带值，视同非法输入
        invalidToken = hasCountry ? 'country' : 'c';
      }
    } else if (rawSearch && !urlParams.has('region')) {
      // 存在未识别的非法参数（如 ?c, ?foo=bar 等），且不含合法的 region 深链
      var firstKey = '';
      var entries = urlParams.entries();
      var next = entries.next();
      if (!next.done && next.value && next.value[0]) {
        firstKey = next.value[0];
      } else {
        firstKey = rawSearch.split('&')[0].split('=')[0] || rawSearch;
      }
      invalidToken = firstKey;
    }

    var waitCountries = window._countriesReadyPromise || Promise.resolve(window._countryMap || {});

    waitCountries.then(function(countryMap) {
      countryMap = countryMap || window._countryMap || {};

      var res = resolveDefaultCountry(countryMap, null, requestedCountry);
      var defaultCountry = res.country;

      // 判定是否属于非法输入：
      // 1. invalidToken 存在（如 ?c, ?country=, ?foo）；
      // 2. requestedCountry 存在但未能命中候选国家（res.isFallback 为 true）。
      var isInvalidCountry = !!(invalidToken || (requestedCountry && res.isFallback));
      var displayInvalidName = invalidToken || requestedCountry || '';

      var map;
      var loadedRegions = [];
      var regionsReady = false;
      var userStayed = false;

      function attachSubmissions(regions, targetCountry, skipFit, skipUrlSync) {
        if (!regions || regions.length === 0) return;
        renderRegions(map, regions);
        window._polygonLayers = window._polygonLayers || new Map();
        initCountryTabs(regions, targetCountry, !!skipUrlSync, skipFit);
        initSearch(regions);

        var regionParam = urlParams.get('region');
        if (regionParam) {
          setTimeout(function() {
            if (window._openRegionById) window._openRegionById(regionParam);
          }, 500);
        }
        console.log('GeoGuide ready — ' + regions.length + ' regions loaded.');
      }

      function scheduleIdlePreload(activeCountry) {
        var schedule = window.requestIdleCallback || function(cb) { setTimeout(cb, 1000); };
        schedule(function() {
          fetch('/api/submissions')
            .then(function(r) { return r.json(); })
            .then(function(allData) {
              var allRecords = normalizeRecords(allData);
              if (!allRecords || allRecords.length === 0) return;

              allRecords.forEach(function(r) {
                var cid = r.region || r.country_id;
                r._countryVisible = true;
                r._searchVisible = true;
                if (cid) {
                  if (!_countrySubmissionsCache.has(cid)) _countrySubmissionsCache.set(cid, []);
                  var existing = _countrySubmissionsCache.get(cid);
                  if (!existing.some(function(item) { return item.id === r.id; })) {
                    existing.push(r);
                  }
                }
              });

              window._allRegions = allRecords;
              window._allSubmissionsLoaded = true;

              if (window._geoguideMap) {
                renderRegions(window._geoguideMap, allRecords);
                if (typeof updateCountryMetaEntry === 'function') {
                  updateCountryMetaEntry(allRecords, window._activeRegion || activeCountry);
                }
                if (typeof window.updateAllRegionLayersVisibility === 'function') {
                  window.updateAllRegionLayersVisibility(allRecords, window._activeRegion || activeCountry);
                }
                if (typeof applyFilters === 'function') {
                  var searchInput = document.getElementById('search-input');
                  applyFilters(allRecords, searchInput ? searchInput.value : '');
                }
              }
            })
            .catch(function(err) {
              console.warn('Background submissions preload warning:', err);
            });
        });
      }

      window._onCountryTabClick = function(countryId) {
        var seq = ++_countrySwitchSeq;
        if (window._allSubmissionsLoaded) {
          switchCountry(window._allRegions, countryId);
          return;
        }

        if (_countrySubmissionsCache.has(countryId)) {
          var cached = _countrySubmissionsCache.get(countryId);
          if (cached && cached.length > 0 && window._geoguideMap) {
            renderRegions(window._geoguideMap, cached);
          }
          switchCountry(window._allRegions || cached, countryId);
          return;
        }

        fetchCountrySubmissions(countryId).then(function(countryRecords) {
          countryRecords.forEach(function(r) {
            r._countryVisible = true;
            r._searchVisible = true;
          });
          if (window._geoguideMap) {
            renderRegions(window._geoguideMap, countryRecords);
          }
          if (window._allRegions) {
            countryRecords.forEach(function(cr) {
              if (!window._allRegions.some(function(item) { return item.id === cr.id; })) {
                window._allRegions.push(cr);
              }
            });
          } else {
            window._allRegions = countryRecords;
          }
          if (seq !== _countrySwitchSeq) return;
          switchCountry(window._allRegions, countryId);
        }).catch(function(err) {
          console.error('Failed to load submissions for ' + countryId + ':', err);
          if (seq !== _countrySwitchSeq) return;
          switchCountry(window._allRegions || [], countryId);
        });
      };

      if (isInvalidCountry) {
        // 非法 country/url 参数（如 ?country=1 或 ?c）：
        // 1. 首屏立即展示中性全球底图，消除白屏，背景绝不预先渲染候选国；
        // 2. 立即弹出 404 引导卡片，提供国家选择下拉栏与搜索、Propose 国家入口
        map = initMap('map', [[-60.0, -180.0], [85.0, 180.0]]);
        window._geoguideMap = map;

        showCountryNotFoundModal(displayInvalidName, countryMap, function onSelectCountry(chosenCountry) {
          isInvalidCountry = false;
          if (window.history && window.history.replaceState) {
            var normUrl = new URL(window.location);
            var regionParam = normUrl.searchParams.get('region');
            normUrl.search = '';
            normUrl.searchParams.set('country', chosenCountry);
            if (regionParam) normUrl.searchParams.set('region', regionParam);
            window.history.replaceState(null, '', normUrl.toString());
          }

          fetchCountrySubmissions(chosenCountry).then(function(countryRecords) {
            countryRecords.forEach(function(r) {
              r._countryVisible = true;
              r._searchVisible = true;
            });
            loadedRegions = countryRecords;
            window._allRegions = countryRecords;
            regionsReady = true;

            var bounds = getCountryBounds(chosenCountry, countryRecords);
            map.fitBounds(bounds, { padding: [20, 20] });
            attachSubmissions(countryRecords, chosenCountry);
            scheduleIdlePreload(chosenCountry);
          });
        }, function onDismiss() {
          isInvalidCountry = false;
          userStayed = true;
        });
      } else {
        // 正常访问或合法国家参数：
        // 按需拉取目标国家（体积缩减 90%+），同步初始化首屏，并在后台空闲静默预取其他国家
        var targetCountry = requestedCountry || defaultCountry;

        fetchCountrySubmissions(targetCountry).then(function(countryRecords) {
          var regions = countryRecords;
          window._allRegions = regions;
          regions.forEach(function(r) {
            r._countryVisible = true;
            r._searchVisible = true;
          });

          loadedRegions = regions;
          regionsReady = true;

          if (window.history && window.history.replaceState) {
            var normUrl = new URL(window.location);
            if (!hasCountry || hasC) {
              normUrl.searchParams.delete('c');
              normUrl.searchParams.set('country', targetCountry);
              window.history.replaceState(null, '', normUrl.toString());
            }
          }

          var bounds = getCountryBounds(targetCountry, loadedRegions);
          map = initMap('map', bounds);
          window._geoguideMap = map;

          attachSubmissions(loadedRegions, targetCountry);
          scheduleIdlePreload(targetCountry);
        }).catch(function(err) {
          var el = document.getElementById('load-error');
          var msg = document.getElementById('load-error-msg');
          if (el && msg) {
            msg.textContent = '无法加载数据文件：' + err.message
              + '。请确保通过本地静态服务器访问（非 file:// 协议）。';
            el.hidden = false;
          }
          console.error('GeoGuide data load failed:', err);
          document.dispatchEvent(new CustomEvent('mapready'));
        });
      }
    });
  });

  /**
   * 兼容多种 JSON 结构
   */
  function normalizeRecords(raw) {
    if (Array.isArray(raw)) return raw;
    if (raw && raw.regions) return raw.regions;
    if (raw && raw.items) return raw.items;
    if (raw && raw.type === 'FeatureCollection') {
      return raw.features.map(function(f) { return f.properties || f; });
    }
    return [raw];
  }

  /**
   * 非法国家参数 404 引导卡片：提供国家选择下拉栏与搜索、Propose 国家入口
   */
  function showCountryNotFoundModal(requestedCountry, countryMap, onSelectCountry, onDismiss) {
    var modal = document.getElementById('country-404-modal');
    if (!modal) return;

    var desc = document.getElementById('country-404-desc');
    var searchInput = document.getElementById('country-404-search');
    var selectEl = document.getElementById('country-404-select');
    var goBtn = document.getElementById('country-404-go');
    var backdrop = document.getElementById('country-404-backdrop');

    if (desc) {
      desc.textContent = 'The requested country "' + requestedCountry + '" does not exist or has not been documented yet.';
    }

    var proposeLink = document.getElementById('country-404-propose');
    var proposeLabel = document.getElementById('country-404-propose-label');
    if (proposeLink) {
      proposeLink.href = '/submit';
      proposeLink.textContent = 'Contribute the first meta →';
    }
    if (proposeLabel) {
      proposeLabel.textContent = 'Want to unlock a new country?';
    }
    if (requestedCountry && typeof window._loadCountryCatalog === 'function') {
      window._loadCountryCatalog().then(function(cat) {
        var hit = typeof window._lookupCountryCatalog === 'function'
          ? window._lookupCountryCatalog(requestedCountry, cat)
          : null;
        if (hit && proposeLink) {
          proposeLink.href = '/submit?country=' + encodeURIComponent(hit.id);
          proposeLink.textContent = 'Contribute the first meta for ' + hit.name + ' →';
          if (proposeLabel) proposeLabel.textContent = 'No metas yet —';
        }
      });
    }

    // 提取所有活跃国家，按名称首字母升序排列（同 submit 页逻辑）
    var ids = Object.keys(countryMap || {}).filter(function(id) {
      var c = countryMap[id];
      return c && c.active !== 0 && c.active !== false && c.active !== '0';
    }).sort(function(a, b) {
      var nameA = (countryMap[a] && countryMap[a].name) || a;
      var nameB = (countryMap[b] && countryMap[b].name) || b;
      return nameA.localeCompare(nameB);
    });

    function populateOptions(filterText) {
      if (!selectEl) return;
      selectEl.innerHTML = '<option value="">-- Select country / region --</option>';
      var query = (filterText || '').toLowerCase().trim();
      var matchCount = 0;
      var lastMatchedId = '';

      ids.forEach(function(id) {
        var c = countryMap[id];
        var name = (c && c.name) || id;
        if (!query || name.toLowerCase().indexOf(query) !== -1 || id.toLowerCase().indexOf(query) !== -1) {
          var opt = document.createElement('option');
          opt.value = id;
          var count = (c && c.region_count != null) ? ' (' + c.region_count + ')' : '';
          opt.textContent = name + count;
          selectEl.appendChild(opt);
          matchCount++;
          lastMatchedId = id;
        }
      });

      // 底部追加直接投稿新国家选项
      var proposeOpt = document.createElement('option');
      proposeOpt.value = '__propose__';
      proposeOpt.textContent = '+ Unlock a new country — submit the first meta...';
      selectEl.appendChild(proposeOpt);

      if (query && matchCount === 1) {
        selectEl.value = lastMatchedId;
      }
      updateGoState();
    }

    function updateGoState() {
      if (!goBtn || !selectEl) return;
      var val = selectEl.value;
      if (val && val !== '__propose__') {
        var name = (countryMap[val] && countryMap[val].name) || val;
        goBtn.textContent = 'Explore ' + name;
        goBtn.disabled = false;
      } else {
        goBtn.textContent = 'Explore Country';
        goBtn.disabled = true;
      }
    }

    if (searchInput) {
      searchInput.value = '';
      searchInput.oninput = function() {
        populateOptions(searchInput.value);
      };
      searchInput.onkeydown = function(e) {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
          e.preventDefault();
          if (selectEl && selectEl.value && selectEl.value !== '__propose__') {
            doSubmit();
          }
        }
      };
    }

    if (selectEl) {
      selectEl.onchange = function() {
        if (selectEl.value === '__propose__') {
          window.location.href = (proposeLink && proposeLink.href) ? proposeLink.href : '/submit';
          return;
        }
        updateGoState();
      };
    }

    function doSubmit() {
      var chosen = selectEl ? selectEl.value : '';
      if (!chosen || chosen === '__propose__') return;
      modal.hidden = true;
      if (typeof onSelectCountry === 'function') {
        onSelectCountry(chosen);
      }
    }

    function doDismiss() {
      modal.hidden = true;
      if (typeof onDismiss === 'function') {
        onDismiss();
      }
    }

    if (goBtn) {
      goBtn.onclick = doSubmit;
    }
    if (backdrop) {
      backdrop.onclick = doDismiss;
    }

    var onKey = function(e) {
      if (e.key === 'Escape' && !modal.hidden) {
        doDismiss();
        document.removeEventListener('keydown', onKey);
      }
    };
    document.addEventListener('keydown', onKey);

    populateOptions('');
    modal.hidden = false;
  }
})();

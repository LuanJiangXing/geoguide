(function () {
  var _gmapsCbCounter = 0;

  function initBasemapSwitcher(map, osmLayer) {
    if (!map || !osmLayer) return;

    var key = window.__GEOCONFIG__ && window.__GEOCONFIG__.GOOGLE_MAPS_API_KEY;
    var googleLayer = null;
    var loadPromise = null;
    var preloadScheduled = false;
    var selectionToken = 0;
    var btnOsm = null;
    var btnGoogle = null;

    function notify(msg) {
      if (window.GeoUI && typeof window.GeoUI.toast === 'function') {
        window.GeoUI.toast(msg, { id: 'basemap-toast', type: 'warning', duration: 3500 });
        return;
      }
      var el = document.createElement('div');
      el.className = 'basemap-toast';
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 3500);
    }

    function loadGoogleMaps() {
      if (window.google && window.google.maps) return Promise.resolve();
      if (loadPromise) return loadPromise;
      loadPromise = new Promise(function (resolve, reject) {
        var cb = '__ggGmapsReady' + (++_gmapsCbCounter);
        window[cb] = function () {
          try { delete window[cb]; } catch (e) { window[cb] = undefined; }
          resolve();
        };
        var s = document.createElement('script');
        s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&callback=' + cb + '&loading=async';
        s.async = true;
        s.onerror = function () {
          try { delete window[cb]; } catch (e) {}
          loadPromise = null;
          reject(new Error('Google Maps script failed to load'));
        };
        document.head.appendChild(s);
      });
      return loadPromise;
    }

    function getGoogleLayer() {
      if (googleLayer) return Promise.resolve(googleLayer);
      return loadGoogleMaps().then(function () {
        if (!googleLayer) {
          googleLayer = L.gridLayer.googleMutant({ type: 'roadmap', maxZoom: 21 });
        }
        return googleLayer;
      });
    }

    function schedulePreload() {
      if (preloadScheduled) return;
      preloadScheduled = true;
      if (!key) return;
      var doLoad = function () {
        loadGoogleMaps().catch(function () { });
      };
      if (window.requestIdleCallback) {
        window.requestIdleCallback(doLoad, { timeout: 3000 });
      } else {
        setTimeout(doLoad, 2000);
      }
    }

    function setActive(which) {
      if (btnOsm) btnOsm.classList.toggle('is-active', which === 'osm');
      if (btnGoogle) btnGoogle.classList.toggle('is-active', which === 'google');
      if (document.body) document.body.classList.toggle('basemap-google', which === 'google');
    }

    function showGoogle() {
      if (!key) {
        notify('未配置 Google Maps API Key');
        return;
      }
      var token = ++selectionToken;
      getGoogleLayer().then(function (layer) {
        if (token !== selectionToken) return;
        if (map.hasLayer(osmLayer)) map.removeLayer(osmLayer);
        if (!map.hasLayer(layer)) map.addLayer(layer);
        setActive('google');
      }).catch(function () {
        if (token !== selectionToken) return;
        if (!map.hasLayer(osmLayer)) map.addLayer(osmLayer);
        setActive('osm');
        notify('Google Maps 加载失败，已切回 OSM');
      });
    }

    function showOsm() {
      selectionToken++;
      if (googleLayer && map.hasLayer(googleLayer)) map.removeLayer(googleLayer);
      if (!map.hasLayer(osmLayer)) map.addLayer(osmLayer);
      setActive('osm');
    }

    window.gm_authFailure = function () {
      showOsm();
      notify('Google Maps 认证失败，已切回 OSM');
    };

    var Switcher = L.Control.extend({
      options: { position: 'topright' },
      onAdd: function () {
        var wrap = L.DomUtil.create('div', 'basemap-switch');

        btnOsm = L.DomUtil.create('button', 'basemap-switch__btn is-active');
        btnOsm.type = 'button';
        btnOsm.textContent = 'OSM';
        btnOsm.setAttribute('aria-label', 'Switch to OpenStreetMap basemap');

        btnGoogle = L.DomUtil.create('button', 'basemap-switch__btn');
        btnGoogle.type = 'button';
        btnGoogle.textContent = 'Google';
        btnGoogle.setAttribute('aria-label', 'Switch to Google roadmap basemap');

        L.DomEvent.disableClickPropagation(wrap);
        L.DomEvent.disableScrollPropagation(wrap);

        L.DomEvent.on(btnOsm, 'click', function () { showOsm(); });
        L.DomEvent.on(btnGoogle, 'click', function () { showGoogle(); });

        wrap.appendChild(btnOsm);
        wrap.appendChild(btnGoogle);
        return wrap;
      }
    });
    map.addControl(new Switcher());

    schedulePreload();
  }

  window.initBasemapSwitcher = initBasemapSwitcher;
})();

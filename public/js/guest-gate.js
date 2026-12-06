/**
 * js/guest-gate.js — Guest explore limits and login prompt module
 *
 * Requirements:
 * 1. Logged-in users (window._user) completely bypass all gates and prompts.
 * 2. 2-Minute Browsing Time Prompt (Soft Gate):
 *    - Prompts guest users with an English toast after 2 minutes (120s) cumulative active browsing.
 *    - Top-right X closes the current toast; "Maybe Later" snoozes the prompt for 24h.
 * 3. Daily Explore Quota (Hard Gate):
 *    - Limits guest users to 10 location views per calendar day.
 *    - Opening 11th location displays an English Gate Modal and suppresses loading the location details.
 *    - Resets automatically on the next calendar day.
 */
(function() {
  'use strict';

  var DAILY_LIMIT = 10;
  var TIME_PROMPT_SECONDS = 120; // 2 minutes

  var STORAGE_QUOTA_KEY = 'geoguide_guest_quota';
  var STORAGE_TIME_KEY = 'geoguide_guest_browse_time';
  var STORAGE_DISMISSED_KEY = 'geoguide_guest_time_dismissed';

  var _timerInterval = null;
  var _isGateInitialized = false;

  function getTodayString() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1);
    if (m.length < 2) m = '0' + m;
    var d = String(now.getDate());
    if (d.length < 2) d = '0' + d;
    return y + '-' + m + '-' + d;
  }

  function getGuestQuota() {
    var today = getTodayString();
    try {
      var raw = localStorage.getItem(STORAGE_QUOTA_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && data.date === today && typeof data.count === 'number') {
          if (!Array.isArray(data.viewed)) data.viewed = [];
          return data;
        }
      }
    } catch(e) {}
    return { date: today, count: 0, viewed: [] };
  }

  function saveGuestQuota(quota) {
    try {
      localStorage.setItem(STORAGE_QUOTA_KEY, JSON.stringify(quota));
    } catch(e) {}
  }

  function getBrowseSeconds() {
    try {
      var sec = parseInt(localStorage.getItem(STORAGE_TIME_KEY) || '0', 10);
      return isNaN(sec) ? 0 : sec;
    } catch(e) {
      return 0;
    }
  }

  function saveBrowseSeconds(sec) {
    try {
      localStorage.setItem(STORAGE_TIME_KEY, String(sec));
    } catch(e) {}
  }

  function isTimePromptDismissed() {
    try {
      var dismissed = parseInt(localStorage.getItem(STORAGE_DISMISSED_KEY) || '0', 10);
      if (dismissed && (Date.now() - dismissed) < 24 * 60 * 60 * 1000) {
        return true;
      }
    } catch(e) {}
    return false;
  }

  function dismissTimePrompt() {
    try {
      localStorage.setItem(STORAGE_DISMISSED_KEY, String(Date.now()));
    } catch(e) {}
    hideGuestTimePrompt();
  }

  // --- Soft Prompt Toast (2 minutes cumulative browsing) ---
  // Reuses shared Compass Twin-Arc close button (.gg-toast__close) & .modal-btn variants.
  // X closes the current toast; "Maybe Later" snoozes the prompt for 24h.
  function showGuestTimePrompt() {
    if (window._user) return;
    if (isTimePromptDismissed()) return;

    var existing = document.getElementById('guest-time-toast');
    if (existing) {
      existing.hidden = false;
      return;
    }

    var loginHref = typeof window.buildLoginUrl === 'function' ? window.buildLoginUrl() : '/api/auth?action=login';
    var closeSvg = (window.GeoUI && window.GeoUI.toastCloseSvg)
      ? window.GeoUI.toastCloseSvg
      : '<svg class="gg-toast__close-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><g class="gg-toast__close-arcs" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2 A10 10 0 0 1 22 12"/><path d="M12 22 A10 10 0 0 1 2 12"/></g><g class="gg-toast__close-x" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="15.5" y1="8.5" x2="8.5" y2="15.5"/><line x1="8.5" y1="8.5" x2="15.5" y2="15.5"/></g></svg>';

    var toast = document.createElement('div');
    toast.id = 'guest-time-toast';
    toast.className = 'guest-time-toast';
    toast.setAttribute('role', 'status');
    toast.innerHTML = [
      '<div class="guest-time-toast__header">',
      '  <div class="guest-time-toast__badge">Enjoying GeoGuide?</div>',
      '  <button type="button" class="gg-toast__close" aria-label="Close">' + closeSvg + '</button>',
      '</div>',
      '<p class="guest-time-toast__body">Sign in to save favorites, unlock titles, and share metas.</p>',
      '<div class="guest-time-toast__actions">',
      '  <button type="button" class="modal-btn modal-btn--ghost guest-time-toast__later-btn">Maybe Later</button>',
      '  <a href="' + loginHref + '" class="modal-btn modal-btn--primary guest-time-toast__cta">Login with Discord</a>',
      '</div>'
    ].join('\n');

    toast.querySelector('.gg-toast__close').addEventListener('click', hideGuestTimePrompt);
    toast.querySelector('.guest-time-toast__later-btn').addEventListener('click', dismissTimePrompt);
    document.body.appendChild(toast);
  }

  function hideGuestTimePrompt() {
    var toast = document.getElementById('guest-time-toast');
    if (toast) toast.remove();
  }

  // --- Hard Gate Modal (10 location views limit) ---
  // Reuses unified native <dialog> via window.GeoUI.modal (no bespoke backdrop/dialog or duplicate close button).
  function showGuestQuotaModal() {
    if (window._user) return;
    if (document.getElementById('guest-quota-modal')) return;

    var loginHref = typeof window.buildLoginUrl === 'function' ? window.buildLoginUrl() : '/api/auth?action=login';
    if (window.GeoUI && typeof window.GeoUI.modal === 'function') {
      window.GeoUI.modal({
        id: 'guest-quota-modal',
        title: 'Daily Limit Reached',
        message: "You've viewed 10 locations today. Sign in for unlimited access.",
        actions: [
          { id: 'login', label: 'Login with Discord', variant: 'primary', href: loginHref, autofocus: true }
        ]
      });
      return;
    }
    window.location.href = loginHref;
  }

  function hideGuestQuotaModal() {
    var modal = document.getElementById('guest-quota-modal');
    if (modal) {
      if (typeof modal.close === 'function' && modal.open) modal.close();
      else modal.remove();
    }
  }

  /**
   * Main gate interceptor called when a location detail modal is requested.
   * Returns true to allow opening the modal; returns false to suppress opening.
   */
  function checkGuestExploreLimit(region) {
    // 1. Logged-in users bypass completely
    if (window._user) return true;

    var quota = getGuestQuota();
    var regionId = region && region.id ? region.id : null;

    // 2. If daily limit is already reached, block and show gate modal
    if (quota.count >= DAILY_LIMIT) {
      showGuestQuotaModal();
      return false;
    }

    // 3. Haven't reached limit yet: increment count if this location was not yet viewed today
    var alreadyViewed = regionId && quota.viewed.indexOf(regionId) !== -1;
    if (!alreadyViewed) {
      quota.count++;
      if (regionId) quota.viewed.push(regionId);
      saveGuestQuota(quota);
    }

    return true;
  }

  function startBrowseTimer() {
    if (_timerInterval) return;
    if (isTimePromptDismissed()) return;

    var accumulated = getBrowseSeconds();
    if (accumulated >= TIME_PROMPT_SECONDS) {
      showGuestTimePrompt();
      return;
    }

    _timerInterval = setInterval(function() {
      if (window._user) {
        clearInterval(_timerInterval);
        _timerInterval = null;
        return;
      }
      if (document.visibilityState === 'visible') {
        accumulated += 5;
        saveBrowseSeconds(accumulated);
        if (accumulated >= TIME_PROMPT_SECONDS) {
          clearInterval(_timerInterval);
          _timerInterval = null;
          showGuestTimePrompt();
        }
      }
    }, 5000);
  }

  function initGuestGate() {
    if (_isGateInitialized) return;
    _isGateInitialized = true;

    if (window._authReady) {
      window._authReady.then(function(user) {
        if (user) {
          // Logged in: clean up any guest gate UI
          hideGuestTimePrompt();
          hideGuestQuotaModal();
          if (_timerInterval) {
            clearInterval(_timerInterval);
            _timerInterval = null;
          }
          return;
        }
        startBrowseTimer();
      });
    } else {
      startBrowseTimer();
    }
  }

  // Export on window for app usage and test suite
  window.GUEST_GATE_CONFIG = {
    DAILY_LIMIT: DAILY_LIMIT,
    TIME_PROMPT_SECONDS: TIME_PROMPT_SECONDS
  };
  window.initGuestGate = initGuestGate;
  window.checkGuestExploreLimit = checkGuestExploreLimit;
  window.showGuestTimePrompt = showGuestTimePrompt;
  window.hideGuestTimePrompt = hideGuestTimePrompt;
  window.showGuestQuotaModal = showGuestQuotaModal;
  window.hideGuestQuotaModal = hideGuestQuotaModal;
  window.getGuestQuota = getGuestQuota;
  window.saveGuestQuota = saveGuestQuota;
  window.getGuestBrowseSeconds = getBrowseSeconds;
  window.saveGuestBrowseSeconds = saveBrowseSeconds;
  window.dismissGuestTimePrompt = dismissTimePrompt;

  // Auto-init on script load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGuestGate);
  } else {
    initGuestGate();
  }
})();

/**
 * js/guest-gate.js — Guest explore limits and login prompt module
 *
 * Requirements:
 * 1. Logged-in users (window._user) completely bypass all gates and prompts.
 * 2. 5-Minute Browsing Time Prompt (Soft Gate):
 *    - Prompts guest users with an English toast after 5 minutes (300s) cumulative active browsing.
 *    - Dismissible with "Maybe Later" or close button (suppresses for 24h).
 * 3. Daily Explore Quota (Hard Gate):
 *    - Limits guest users to 20 location views per calendar day.
 *    - Opening 21st location displays an English Gate Modal and suppresses loading the location details.
 *    - Resets automatically on the next calendar day.
 */
(function() {
  'use strict';

  var DAILY_LIMIT = 20;
  var TIME_PROMPT_SECONDS = 300; // 5 minutes

  var STORAGE_QUOTA_KEY = 'geoguide_guest_quota';
  var STORAGE_TIME_KEY = 'geoguide_guest_browse_time';
  var STORAGE_DISMISSED_KEY = 'geoguide_guest_time_dismissed';

  var DISCORD_ICON_SVG = '<svg class="guest-gate__discord-icon" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>';
  var COMPASS_ICON_SVG = '<svg class="guest-gate__compass-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor" fill-opacity="0.18"/></svg>';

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

  // --- Soft Prompt Toast (5 minutes cumulative browsing) ---
  function showGuestTimePrompt() {
    if (window._user) return;
    if (isTimePromptDismissed()) return;

    var existing = document.getElementById('guest-time-toast');
    if (existing) {
      existing.hidden = false;
      return;
    }

    var toast = document.createElement('div');
    toast.id = 'guest-time-toast';
    toast.className = 'guest-time-toast';
    toast.setAttribute('role', 'alert');
    toast.innerHTML = [
      '<div class="guest-time-toast__content">',
      '  <div class="guest-time-toast__header">',
      '    <div class="guest-time-toast__badge">Enjoying GeoGuide?</div>',
      '    <button class="guest-time-toast__close" aria-label="Dismiss prompt">&times;</button>',
      '  </div>',
      '  <p class="guest-time-toast__body">',
      '    Sign in with Discord to save favorite spots, earn contributor titles, and submit new discoveries!',
      '  </p>',
      '  <div class="guest-time-toast__actions">',
      '    <a href="/api/auth?action=login" class="btn guest-time-toast__login-btn">' + DISCORD_ICON_SVG + '<span>Login with Discord</span></a>',
      '    <button class="btn guest-time-toast__later-btn">Maybe Later</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    toast.querySelector('.guest-time-toast__close').addEventListener('click', dismissTimePrompt);
    toast.querySelector('.guest-time-toast__later-btn').addEventListener('click', dismissTimePrompt);

    document.body.appendChild(toast);
  }

  function hideGuestTimePrompt() {
    var toast = document.getElementById('guest-time-toast');
    if (toast) toast.remove();
  }

  // --- Hard Gate Modal (20 location views limit) ---
  function showGuestQuotaModal() {
    if (window._user) return;

    var existing = document.getElementById('guest-quota-modal');
    if (existing) {
      existing.hidden = false;
      return;
    }

    var modal = document.createElement('div');
    modal.id = 'guest-quota-modal';
    modal.className = 'guest-quota-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'guest-quota-title');

    modal.innerHTML = [
      '<div class="guest-quota-modal__backdrop"></div>',
      '<div class="guest-quota-modal__dialog">',
      '  <div class="guest-quota-modal__icon">' + COMPASS_ICON_SVG + '</div>',
      '  <h2 id="guest-quota-title" class="guest-quota-modal__title">Daily Exploration Limit Reached</h2>',
      '  <p class="guest-quota-modal__desc">',
      '    You have viewed 20 locations today. Sign in with Discord to unlock unlimited exploration, bookmark your favorite metas, and join our contributor community!',
      '  </p>',
      '  <div class="guest-quota-modal__stats">',
      '    <span class="guest-quota-modal__stat-pill">Daily Guest Quota: 20 / 20 Views</span>',
      '  </div>',
      '  <div class="guest-quota-modal__actions">',
      '    <a href="/api/auth?action=login" class="btn guest-quota-modal__login-btn">' + DISCORD_ICON_SVG + '<span>Login with Discord</span></a>',
      '    <button class="btn guest-quota-modal__close-btn">Keep Browsing Map</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    function onKeyDown(e) {
      if (e.key === 'Escape') closeModal();
    }

    function closeModal() {
      document.removeEventListener('keydown', onKeyDown);
      modal.remove();
    }

    modal.querySelector('.guest-quota-modal__backdrop').addEventListener('click', closeModal);
    modal.querySelector('.guest-quota-modal__close-btn').addEventListener('click', closeModal);
    document.addEventListener('keydown', onKeyDown);

    document.body.appendChild(modal);
    var closeBtn = modal.querySelector('.guest-quota-modal__close-btn');
    if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus();
  }

  function hideGuestQuotaModal() {
    var modal = document.getElementById('guest-quota-modal');
    if (modal) modal.remove();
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

// js/auth.js — shared auth state module
(function() {
  // CSRF token from cookie (set by server on login)
  function getCsrfToken() {
    var match = document.cookie.match(/(^|; )geoguide_csrf=([^;]*)/);
    return match ? match[2] : '';
  }
  window._csrfToken = getCsrfToken();

  window._user = null;

  function currentRelativeUrl() {
    return (window.location.pathname || '/') + (window.location.search || '');
  }

  function buildLoginUrl(returnTo, cancelTo) {
    var ret = (typeof returnTo === 'string' && returnTo.charAt(0) === '/') ? returnTo : currentRelativeUrl();
    var cancel = (typeof cancelTo === 'string' && cancelTo.charAt(0) === '/') ? cancelTo : currentRelativeUrl();
    var url = '/api/auth?action=login';
    if (ret && ret !== '/') url += '&return_to=' + encodeURIComponent(ret);
    if (cancel && cancel !== '/') url += '&cancel_to=' + encodeURIComponent(cancel);
    return url;
  }
  window.buildLoginUrl = buildLoginUrl;

  function openLoginModal(opts) {
    opts = opts || {};
    var loginHref = buildLoginUrl(opts.returnTo, opts.cancelTo);
    if (window.GeoUI && typeof window.GeoUI.modal === 'function') {
      window.GeoUI.modal({
        id: 'gg-login-prompt',
        title: opts.title || 'Sign in to continue',
        titleAddon: opts.titleAddon || null,
        message: opts.message || 'Sign in to contribute metas.',
        actions: [
          { id: 'login', label: 'Login with Discord', variant: 'primary', href: loginHref, autofocus: true }
        ]
      });
      return;
    }
    window.location.href = loginHref;
  }
  window.openLoginModal = openLoginModal;

  window._authReady = new Promise(function(resolve) {
    var req = window.__authMePromise || fetch('/api/auth?action=me').then(function(r) { return r.json(); });
    req
      .then(function(data) {
        window._user = data && data.user ? data.user : null;
        try { sessionStorage.setItem('geoguide_logged_in', window._user ? '1' : '0'); } catch (_) {}
        resolve(window._user);
        initNav();
      })
      .catch(function() {
        window._user = null;
        try { sessionStorage.removeItem('geoguide_logged_in'); } catch (_) {}
        resolve(null);
        initNav();
      });
  });

  function initNav() {
    var user = window._user;
    var nav = document.querySelector('.nav');
    if (!nav) return;

    // Clear existing nav links (keep logo)
    var logo = nav.querySelector('.nav__logo');
    nav.innerHTML = '';
    if (logo) nav.appendChild(logo);

    var links = document.createElement('div');
    links.className = 'nav__links';

    // Home is always shown
    var homeLink = document.createElement('a');
    homeLink.href = '/';
    homeLink.className = 'nav__link';
    homeLink.textContent = 'Home';
    if (window.location.pathname === '/' || window.location.pathname === '') {
      homeLink.classList.add('is-active');
    }
    links.appendChild(homeLink);

    // Submit is visible to both guests and signed-in users so visitors know contributions are open.
    // Guests get an in-place login modal instead of navigating to /submit and flashing a login gate.
    var submitLink = document.createElement('a');
    submitLink.href = user ? '/submit' : buildLoginUrl('/submit');
    submitLink.className = 'nav__link';
    submitLink.textContent = 'Submit';
    if (window.location.pathname === '/submit') {
      submitLink.classList.add('is-active');
    }
    if (!user) {
      submitLink.addEventListener('click', function(e) {
        if (window._user) return;
        e.preventDefault();
        openLoginModal({ returnTo: '/submit', cancelTo: currentRelativeUrl() });
      });
    }
    links.appendChild(submitLink);

    if (user) {
      // Logged in: My Submissions + user menu
      var mySubLink = document.createElement('a');
      mySubLink.href = '/my-submissions';
      mySubLink.className = 'nav__link';
      mySubLink.id = 'nav-my-submissions';

      var mySubText = document.createTextNode('My Submissions');
      mySubLink.appendChild(mySubText);

      // Badge for unread notifications
      var badge = document.createElement('span');
      badge.className = 'nav__badge';
      badge.id = 'nav-notification-badge';
      badge.textContent = '';
      badge.style.display = 'none';
      mySubLink.appendChild(badge);

      if (window.location.pathname === '/my-submissions') {
        mySubLink.classList.add('is-active');
      }
      links.appendChild(mySubLink);

      // Fetch unread count
      // v=11: notification badge fetches from /api/user-submissions?action=notifications
      fetch('/api/user-submissions?action=notifications')
        .then(function(r) { return r.json(); })
        .then(function(data) {
          window._unreadCount = data.unread || 0;
          if (window._unreadCount > 0) {
            badge.textContent = window._unreadCount > 99 ? '99+' : String(window._unreadCount);
            badge.style.display = '';
          }
        })
        .catch(function() { /* notifications unavailable, badge stays hidden */ });

      // User menu with avatar + dropdown
      var userMenu = document.createElement('div');
      userMenu.className = 'nav__user-menu';

      var userBtn = document.createElement('button');
      userBtn.className = 'nav__user-btn';
      var effectiveName = user.display_name || user.username || 'User';
      userBtn.setAttribute('data-user-name', effectiveName);
      userBtn.title = (typeof window.formatAvatarTooltip === 'function')
        ? window.formatAvatarTooltip(effectiveName, user.equipped_title)
        : effectiveName;
      var hasCustomImage = user.avatar_url && !user.avatar_url.includes('cdn.discordapp.com/embed/avatars');
      if (hasCustomImage) {
        var avatar = document.createElement('img');
        avatar.className = 'nav__avatar';
        avatar.src = user.avatar_url;
        avatar.alt = effectiveName;
        avatar.width = 28;
        avatar.height = 28;
        avatar.onerror = function() {
          userBtn.innerHTML = '';
          userBtn.textContent = (effectiveName.charAt(0) || '?').toUpperCase();
          if ((user.equipped_title || user.equipped_tier) && typeof window.applyAvatarDecoration === 'function') {
            window.applyAvatarDecoration(userBtn, user.equipped_title, user.equipped_tier, { userName: effectiveName });
          }
        };
        userBtn.appendChild(avatar);
      } else {
        userBtn.textContent = (effectiveName.charAt(0) || '?').toUpperCase();
      }

      var dropdown = document.createElement('div');
      dropdown.className = 'nav__dropdown';

      var profileLink = document.createElement('a');
      profileLink.href = '/profile';
      profileLink.className = 'nav__dropdown-link';
      profileLink.textContent = 'Profile';
      dropdown.appendChild(profileLink);

      var logoutBtn = document.createElement('button');
      logoutBtn.className = 'nav__dropdown-logout';
      logoutBtn.textContent = 'Log Out';
      logoutBtn.addEventListener('click', function() {
        try { sessionStorage.removeItem('geoguide_logged_in'); } catch (_) {}
        fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrfToken || '' },
          body: JSON.stringify({ action: 'logout' }),
        }).then(function() {
          window.location.href = '/';
        });
      });
      dropdown.appendChild(logoutBtn);

      userBtn.addEventListener('click', function(e) {
        e.preventDefault();
        dropdown.classList.toggle('is-open');
      });

      // Close dropdown on outside click
      document.addEventListener('click', function(e) {
        if (!userMenu.contains(e.target)) {
          dropdown.classList.remove('is-open');
        }
      });

      userMenu.appendChild(userBtn);
      userMenu.appendChild(dropdown);
      links.appendChild(userMenu);

      if (user.equipped_title || user.equipped_tier) {
        if (typeof window.applyAvatarDecoration === 'function') {
          window.applyAvatarDecoration(userBtn, user.equipped_title, user.equipped_tier, { userName: effectiveName });
        } else {
          document.addEventListener('DOMContentLoaded', function() {
            if (typeof window.applyAvatarDecoration === 'function') {
              window.applyAvatarDecoration(userBtn, user.equipped_title, user.equipped_tier, { userName: effectiveName });
            }
          });
        }
      }
    } else {
      // Not logged in: Login button returns to current page after OAuth
      var loginLink = document.createElement('a');
      loginLink.href = buildLoginUrl();
      loginLink.className = 'nav__link nav__link--login';
      loginLink.textContent = 'Login with Discord';
      links.appendChild(loginLink);
    }

    // 主题切换按钮。⚠️ 必须挂在这里，不能写在 HTML 的 <nav> 里 ——
    // 本函数上面那句 `nav.innerHTML = ''` 会把写死的节点全抹掉。
    if (window.__theme && window.__theme.mount) window.__theme.mount(links);

    nav.appendChild(links);
  }

  // Expose logout for inline scripts
  window._logout = function() {
    try { sessionStorage.removeItem('geoguide_logged_in'); } catch (_) {}
    fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': window._csrfToken || '' },
      body: JSON.stringify({ action: 'logout' }),
    }).then(function() {
      window.location.href = '/';
    });
  };
})();

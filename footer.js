   b
/* MERRYTask GLOBAL LFOOTER — ACTIVATION-GATED */
(() => {
  'use strict';

  const ROOT_ID = 'merrytask-global-footer';
  const STYLE_ID = 'merrytask-global-footer-css';

  const ACCOUNT_KEY = 'merrytask_frontend_account_v1';
  const LOGGED_OUT_KEY = 'merrytask_logged_out_v1';
  const THEME_KEY = 'merrytask_theme_v1';
  const APP_THEME_KEY = 'merrytask_app_theme_v1';

  if (document.getElementById(ROOT_ID)) return;

  const $ = (selector, root = document) => root.querySelector(selector);

  function getAccount() {
    try {
      return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function isActivated() {
    return getAccount().activated === true;
  }

  function isLoggedOut() {
    try {
      return sessionStorage.getItem(LOGGED_OUT_KEY) === '1';
    } catch {
      return false;
    }
  }

  function canNavigate(page) {
    if (isLoggedOut()) {
      location.hash = '#login';
      return false;
    }

    if (!isActivated()) {
      if (page !== 'activation') location.hash = '#activation';

      document.dispatchEvent(new CustomEvent('merrytask:navigate', {
        detail: { page: 'activation' }
      }));

      return false;
    }

    return true;
  }

  const css = document.createElement('style');
  css.id = STYLE_ID;

  css.textContent = `
    #${ROOT_ID} {
      --ft-bg: #ffffff;
      --ft-border: #e6e7ed;
      --ft-muted: #747987;
      --ft-active: #15143f;
      --ft-gold: #ffbf32;
      --ft-active-bg: #15143f;

      position: fixed;
      z-index: 9999;
      left: 50%;
      bottom: 0;
      transform: translateX(-50%);
      width: 100%;
      max-width: 900px;
      height: calc(72px + env(safe-area-inset-bottom));
      padding: 4px 12px env(safe-area-inset-bottom);
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      align-items: center;
      background: var(--ft-bg);
      border-top: 1px solid var(--ft-border);
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
      box-sizing: border-box;
      -webkit-font-smoothing: antialiased;
    }

    :root[data-theme="dark"] #${ROOT_ID} {
      --ft-bg: #191b23;
      --ft-border: #303440;
      --ft-muted: #a4a8b5;
      --ft-active: #f0f1f5;
      --ft-gold: #e9b84f;
      --ft-active-bg: #34394b;
    }

    #${ROOT_ID} *,
    #${ROOT_ID} *::before,
    #${ROOT_ID} *::after {
      box-sizing: border-box;
    }

    #${ROOT_ID} .ft-item {
      position: relative;
      min-width: 0;
      width: 100%;
      height: 100%;
      padding: 3px 0 2px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: 0;
      background: transparent;
      color: var(--ft-muted);
      cursor: pointer;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
    }

    #${ROOT_ID} .ft-icon-wrap {
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      flex-shrink: 0;
      transition: background .2s ease, color .2s ease;
    }

    #${ROOT_ID} .ft-icon {
      width: 23px;
      height: 23px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    #${ROOT_ID} .ft-label {
      font-size: 12px;
      font-weight: 750;
      line-height: 1;
      letter-spacing: -.3px;
      white-space: nowrap;
    }

    #${ROOT_ID} .ft-item.active {
      color: var(--ft-active);
    }

    #${ROOT_ID} .ft-item.active .ft-icon-wrap {
      width: 43px;
      height: 43px;
      color: #ffffff;
      background: var(--ft-active-bg);
    }

    :root[data-theme="dark"] #${ROOT_ID} .ft-item.active .ft-icon-wrap {
      color: #171a2b;
      background: var(--ft-gold);
    }

    #${ROOT_ID} .ft-item.active .ft-icon {
      width: 23px;
      height: 23px;
      stroke-width: 2.1;
    }

    #${ROOT_ID} .ft-item.loan-item {
      justify-content: flex-start;
      gap: 3px;
      padding-top: 0;
    }

    #${ROOT_ID} .ft-item.loan-item .ft-icon-wrap {
      width: 60px;
      height: 60px;
      margin-top: -20px;
      color: #15143f;
      background: var(--ft-gold);
      border: 6px solid var(--ft-bg);
      box-shadow: 0 5px 18px rgba(21, 20, 63, .09);
    }

    #${ROOT_ID} .ft-item.loan-item .ft-icon {
      width: 34px;
      height: 34px;
      stroke-width: 1.9;
    }

    #${ROOT_ID} .ft-item.loan-item.active {
      color: var(--ft-active);
    }

    #${ROOT_ID} .ft-item.loan-item.active .ft-icon-wrap {
      color: #15143f;
      background: var(--ft-gold);
    }

    @media (max-width: 540px) {
      #${ROOT_ID} {
        height: calc(70px + env(safe-area-inset-bottom));
        padding-left: 7px;
        padding-right: 7px;
      }

      #${ROOT_ID} .ft-icon-wrap {
        width: 32px;
        height: 32px;
      }

      #${ROOT_ID} .ft-icon {
        width: 22px;
        height: 22px;
      }

      #${ROOT_ID} .ft-label {
        font-size: 11px;
      }

      #${ROOT_ID} .ft-item.active .ft-icon-wrap {
        width: 41px;
        height: 41px;
      }

      #${ROOT_ID} .ft-item.loan-item .ft-icon-wrap {
        width: 58px;
        height: 58px;
      }
    }

    @media (max-width: 380px) {
      #${ROOT_ID} .ft-label {
        font-size: 10px;
      }

      #${ROOT_ID} .ft-item.loan-item .ft-icon-wrap {
        width: 54px;
        height: 54px;
      }
    }
  `;

  document.head.appendChild(css);

  const icons = {
    home: `
      <path d="M3 10.5 12 3l9 7.5"/>
      <path d="M5 9.5V21h14V9.5"/>
      <path d="M9.5 21v-7h5v7"/>
    `,

    earn: `
      <rect x="3" y="3" width="18" height="18" rx="4"/>
      <path d="M7 16.5v-3"/>
      <path d="M12 16.5V9"/>
      <path d="M17 16.5V6"/>
      <path d="m6.5 9 3.2-2.5 3.1 1.8 4.7-3"/>
      <path d="M15.5 5.3h2v2"/>
    `,

    loan: `
      <path d="M12 4c-2.2 0-3.4 1-3.4 2.3 0 1.4 1.4 2 3.4 2.5 2 .4 3.4 1.1 3.4 2.6 0 1.4-1.4 2.5-3.4 2.5s-3.4-1.1-3.4-2.5"/>
      <path d="M12 2.5v16"/>
      <path d="M8.5 5 7 6"/>
      <path d="M15.5 5 17 6"/>
      <path d="M5.5 9c-1.3 2-2 4.3-2 6.6 0 4.1 3.8 6.4 8.5 6.4s8.5-2.3 8.5-6.4c0-2.3-.7-4.6-2-6.6"/>
    `,

    refer: `
      <circle cx="9" cy="7" r="3.3"/>
      <path d="M2.5 20c.4-4 2.8-6 6.5-6"/>
      <circle cx="18" cy="15" r="3.5"/>
      <path d="M18 12.8v4.4M15.8 15h4.4"/>
    `,

    me: `
      <circle cx="12" cy="7" r="4"/>
      <path d="M3.5 21c.6-5 3.5-7.5 8.5-7.5s7.9 2.5 8.5 7.5"/>
    `
  };

  const navigation = [
    { page: 'dashboard', label: 'Home', icon: 'home' },
    { page: 'earn', label: 'Earn', icon: 'earn' },
    { page: 'loan', label: 'Loan', icon: 'loan', special: true },
    { page: 'refer', label: 'Refer', icon: 'refer' },
    { page: 'profile', label: 'Me', icon: 'me' }
  ];

  const footer = document.createElement('nav');
  footer.id = ROOT_ID;
  footer.setAttribute('aria-label', 'Main navigation');

  footer.innerHTML = navigation.map(item => `
    <button
      type="button"
      class="ft-item ${item.special ? 'loan-item' : ''}"
      data-page="${item.page}"
      aria-label="${item.label}"
    >
      <span class="ft-icon-wrap">
        <svg class="ft-icon" viewBox="0 0 24 24" aria-hidden="true">
          ${icons[item.icon]}
        </svg>
      </span>
      <span class="ft-label">${item.label}</span>
    </button>
  `).join('');

  document.body.appendChild(footer);

  function getCurrentPage() {
    return location.hash.replace(/^#/, '').split('?')[0] || 'dashboard';
  }

  function updateActive() {
    let page = getCurrentPage();

    if (isLoggedOut()) {
      page = 'login';
    } else if (!isActivated() && page !== 'activation') {
      page = 'activation';
    }

    footer.querySelectorAll('[data-page]').forEach(button => {
      const active = button.dataset.page === page;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function navigate(page) {
    if (!canNavigate(page)) {
      updateActive();
      return;
    }

    location.hash = '#' + page;

    document.dispatchEvent(new CustomEvent('merrytask:navigate', {
      detail: { page }
    }));

    updateActive();
  }

  footer.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;

    navigate(button.dataset.page);
  });

  function syncTheme() {
    const theme =
      localStorage.getItem(APP_THEME_KEY) ||
      localStorage.getItem(THEME_KEY) ||
      'light';

    document.documentElement.dataset.theme = theme;
  }

  function enforceRoute() {
    const page = getCurrentPage();

    if (isLoggedOut()) {
      if (page !== 'login') location.hash = '#login';
      updateActive();
      return;
    }

    if (!isActivated() && page !== 'activation' && page !== 'login') {
      location.hash = '#activation';

      document.dispatchEvent(new CustomEvent('merrytask:navigate', {
        detail: { page: 'activation' }
      }));
    }

    updateActive();
  }

  window.addEventListener('hashchange', () => {
    enforceRoute();
  });

  window.addEventListener('storage', event => {
    if (
      event.key === ACCOUNT_KEY ||
      event.key === LOGGED_OUT_KEY
    ) {
      enforceRoute();
    }

    if (
      event.key === THEME_KEY ||
      event.key === APP_THEME_KEY
    ) {
      syncTheme();
    }
  });

  document.addEventListener('merrytask:theme-changed', syncTheme);

  document.addEventListener('merrytask:account-activated', () => {
    updateActive();
  });

  document.addEventListener('merrytask:login-success', () => {
    updateActive();
  });

  document.addEventListener('merrytask:logout', () => {
    updateActive();
  });

  syncTheme();
  enforceRoute();

  window.MerrytaskFooter = {
    refresh: enforceRoute,
    setActive: page => {
      if (canNavigate(page)) updateActive();
    },
    element: footer
  };
})();

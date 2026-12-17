
/* MERRYTASK GLOBAL FOOTER V2 */
(() => {
  'use strict';

  const ROOT_ID = 'merrytask-global-footer';
  const STYLE_ID = 'merrytask-global-footer-css';

  if (document.getElementById(ROOT_ID)) return;

  const css = document.createElement('style');
  css.id = STYLE_ID;

  css.textContent = `
    #${ROOT_ID} {
      --ft-bg: var(--card, #ffffff);
      --ft-border: var(--line, #e6e7ed);
      --ft-muted: #898d99;
      --ft-active: var(--navy, #15143f);
      --ft-gold: var(--gold, #ffbf32);

      position: fixed;
      z-index: 9999;
      left: 50%;
      bottom: 0;
      transform: translateX(-50%);
      width: 100%;
      max-width: 900px;
      height: 76px;
      padding: 4px 12px env(safe-area-inset-bottom);
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      align-items: center;
      background: var(--ft-bg);
      border-top: 1px solid var(--ft-border);
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
      box-sizing: border-box;
    }

    :root[data-theme="dark"] #${ROOT_ID} {
      --ft-bg: #191b23;
      --ft-border: #303440;
      --ft-muted: #a4a8b5;
      --ft-active: #f5f0e6;
      --ft-gold: #f8b719;
    }

    #${ROOT_ID} *,
    #${ROOT_ID} *::before,
    #${ROOT_ID} *::after {
      box-sizing: border-box;
    }

    #${ROOT_ID} .ft-item {
      position: relative;
      width: 100%;
      height: 100%;
      min-width: 0;
      padding: 3px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      border: 0;
      background: transparent;
      color: var(--ft-muted);
      cursor: pointer;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
    }

    #${ROOT_ID} .ft-icon-wrap {
      width: 38px;
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      flex-shrink: 0;
      transition: background .2s ease, color .2s ease;
    }

    #${ROOT_ID} .ft-icon {
      width: 25px;
      height: 25px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    #${ROOT_ID} .ft-label {
      font-size: 14px;
      font-weight: 750;
      line-height: 1;
      letter-spacing: -.35px;
    }

    #${ROOT_ID} .ft-item.active {
      color: var(--ft-active);
    }

    #${ROOT_ID} .ft-item.active .ft-icon-wrap {
      width: 48px;
      height: 48px;
      color: #ffffff;
      background: #171442;
    }

    :root[data-theme="dark"] #${ROOT_ID} .ft-item.active .ft-icon-wrap {
      color: #171442;
      background: #f8b719;
    }

    #${ROOT_ID} .ft-item.active .ft-icon {
      width: 26px;
      height: 26px;
    }

    /* Center Loan icon */
    #${ROOT_ID} .ft-item.loan-item {
      justify-content: flex-start;
      gap: 3px;
      padding-top: 0;
    }

    #${ROOT_ID} .ft-item.loan-item .ft-icon-wrap {
      width: 66px;
      height: 66px;
      margin-top: -20px;
      color: #171442;
      background: var(--ft-gold);
      border: 7px solid var(--ft-bg);
      box-shadow: 0 5px 18px rgba(20, 20, 40, .08);
    }

    #${ROOT_ID} .ft-item.loan-item .ft-icon {
      width: 37px;
      height: 37px;
      stroke-width: 1.9;
    }

    #${ROOT_ID} .ft-item.loan-item .ft-label {
      margin-top: 0;
    }

    #${ROOT_ID} .ft-item.loan-item.active {
      color: var(--ft-active);
    }

    #${ROOT_ID} .ft-item.loan-item.active .ft-icon-wrap {
      color: #171442;
      background: var(--ft-gold);
    }

    @media (min-width: 541px) {
      #${ROOT_ID} {
        padding-left: 34px;
        padding-right: 34px;
      }
    }

    @media (max-width: 540px) {
      #${ROOT_ID} {
        height: 72px;
        padding-left: 9px;
        padding-right: 9px;
      }

      #${ROOT_ID} .ft-label {
        font-size: 13px;
      }

      #${ROOT_ID} .ft-icon-wrap {
        width: 35px;
        height: 35px;
      }

      #${ROOT_ID} .ft-icon {
        width: 24px;
        height: 24px;
      }

      #${ROOT_ID} .ft-item.active .ft-icon-wrap {
        width: 46px;
        height: 46px;
      }

      #${ROOT_ID} .ft-item.loan-item .ft-icon-wrap {
        width: 66px;
        height: 66px;
      }
    }

    @media (max-width: 380px) {
      #${ROOT_ID} .ft-label {
        font-size: 12px;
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

    /* Modern Earn icon: simple rising activity bars with trend arrow */
    earn: `
      <path d="M4 19V13"/>
      <path d="M10 19V9"/>
      <path d="M16 19V5"/>
      <path d="m4 9 5-4 5 2 6-5"/>
      <path d="M15 2h5v5"/>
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
    const page = getCurrentPage();

    footer.querySelectorAll('[data-page]').forEach(button => {
      const active = button.dataset.page === page;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  footer.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;

    const page = button.dataset.page;

    location.hash = '#' + page;

    document.dispatchEvent(
      new CustomEvent('merrytask:navigate', {
        detail: { page }
      })
    );

    updateActive();
  });

  function syncTheme() {
    const theme = localStorage.getItem('merrytask_theme_v1') || 'light';
    document.documentElement.dataset.theme = theme;
  }

  window.addEventListener('hashchange', updateActive);

  window.addEventListener('storage', event => {
    if (event.key === 'merrytask_theme_v1') syncTheme();
  });

  document.addEventListener('merrytask:theme-changed', syncTheme);

  syncTheme();
  updateActive();

  window.MerrytaskFooter = {
    refresh: updateActive,
    element: footer
  };
})();

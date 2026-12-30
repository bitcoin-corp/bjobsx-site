/** The bOfficeX menu: jump between the apps. See README.md. */
(() => {
  'use strict';
  const APPS = [
    { name: 'bWriterX', what: 'Documents', at: 'https://app.bwriterx.com/', colour: '#f5b800', open: true, art: ['M17 10h19l11 11v31a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3Z'], b: [15, 16, .27] },
    { name: 'bSheetsX', what: 'Spreadsheets', at: 'https://bsheetsx.com/app', colour: '#4c6fff', open: true, art: ['M13 10h38a4 4 0 0 1 4 4v36a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4Z'], lines: 'M9 22H55M24 10V54', b: [25, 23.500, .25] },
    { name: 'bMailX', what: 'Letters', at: 'https://app.bmailx.com/', colour: '#f25f5c', open: true, art: ['M13 14h38a6 6 0 0 1 6 6v25a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6Z'], lines: 'm9 18.500 23 17 23-17', seal: true, b: [16.88, 18.76, 0.252] },
    { name: 'bDriveX', what: 'Files', at: 'https://app.bdrivex.com/', colour: '#22c55e', open: true, art: ['M11 13h14l6 6h22a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V17a4 4 0 0 1 4-4Z'], b: [17.500, 18.500, .25] },
    { name: 'bPhoneX', what: 'Calls', at: 'https://app.bphonex.com/', colour: '#22b8cf', open: true, art: ['M21 6h22a6 6 0 0 1 6 6v40a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z'], lines: 'M28 12h8', b: [17.500, 17.500, .25] },
    { name: 'bCalX', what: 'Dates', at: 'https://bcalx.com/', colour: '#8b5cf6', open: false, art: ['M13 14h38a4 4 0 0 1 4 4v33a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4ZM18 8h5v9h-5ZM41 8h5v9h-5Z'], lines: 'M9 24H55', b: [18.500, 24.500, .24] },
    { name: 'bMoneyX', what: 'Money', at: 'https://bmoneyx.com/app', colour: '#0b6b43', ink: '#6cc79b', mark: '#a9e5c8', open: true, art: ['M32 9a23 23 0 1 1 0 46a23 23 0 1 1 0-46Z'], lines: 'M32 12.500a19.500 19.500 0 1 1 0 39a19.500 19.500 0 1 1 0-39Z', b: [17, 17.400, .25] },
    { name: 'bTerminalX', what: 'Command line', at: 'https://bterminalx.com/', colour: '#000', ink: '#fff', mark: '#fff', open: true, art: ['M13 10h38a5 5 0 0 1 5 5v34a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5Z'], b: [11, 11.300, .35] }, // white on black (RB, 29 Dec 2026)
    { name: 'bMessageX', what: 'Team chat', at: 'https://bmessagex.com/', colour: '#f27ad3', open: true, art: ['M14 8h36a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H31L20 56V44h-6a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z'], b: [17, 11.4, .25] },
    // The rest of the family that bwalletx.com/family calls Live, in its colours.
    { name: 'bChatX', what: 'Rooms', at: 'https://www.bchatx.com/', colour: '#c9ced8', open: true, art: ['M14 9h36a7 7 0 0 1 7 7v24a7 7 0 0 1-7 7H32L19 57V47h-5a7 7 0 0 1-7-7V16a7 7 0 0 1 7-7Z'], b: [17, 13.400, .25] },
    { name: 'bSignX', what: 'Contracts', at: 'https://bsignx.com/', colour: '#f4f4f2', ink: '#f5b800', open: true, art: ['M16 7h32a4 4 0 0 1 4 4v42a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4Z'], lines: 'M19 48c4-7 7-7 7-1 2-4 5-4 6 0 3-3 6-2 13-1', b: [17, 11, .25] },
    { name: 'bMarketX', what: 'Buy and sell', at: 'https://bmarketx.com/', colour: '#fff', four: true, open: true, art: ['M12 20h40l3 32a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z', 'M20 22v-4a12 12 0 0 1 24 0v4h-4v-4a8 8 0 0 0-16 0v4Z'], b: [17, 23.500, .25] },
    { name: 'bJobsX', what: 'Paid work', at: 'https://bjobsx.com/', colour: '#2fd4c4', open: true, art: ['M11 19h42a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V23a4 4 0 0 1 4-4Z', 'M21 20v-6a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v6h-4v-6a2 2 0 0 0-2-2H27a2 2 0 0 0-2 2v6Z'], b: [17, 22.400, .25] },
  ];
  const B = 'M45 12V42.6A33 33 0 1 1 27 72V30ZM60 57a15 15 0 1 0 0 30a15 15 0 0 0 0-30Z';
  const STYLE = `
    :host { position: relative; display: inline-flex; flex: none; font: 13px/1.35 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; -webkit-app-region: no-drag; }
    button { display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; opacity: .72; cursor: pointer; }
    button:hover, button[aria-expanded=true] { opacity: 1; background: color-mix(in srgb, currentColor 9%, transparent); }
    button svg { width: 18px; height: 18px; fill: currentColor; }
    :focus-visible { outline: 2px solid var(--office, #f5b800); outline-offset: 1px; }
    nav { position: fixed; inset: auto; margin: 0; border: 0; width: 300px; max-width: calc(100vw - 16px); padding: 10px; box-sizing: border-box; border-radius: 16px; background: #17181b; color: #eceae8; box-shadow: 0 0 0 1px rgba(255,255,255,.13), 0 28px 70px -12px rgba(0,0,0,.8); animation: in .16s cubic-bezier(.16,1,.3,1); }
    nav:not(:popover-open) { display: none; }
    @keyframes in { from { opacity: 0; transform: translateY(-6px); } }
    @media (prefers-reduced-motion: reduce) { nav { animation: none; } }
    .apps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
    a { color: inherit; text-decoration: none; }
    .apps a { display: grid; justify-items: center; padding: 12px 4px 10px; border-radius: 11px; text-align: center; }
    .apps a:hover { background: rgba(255,255,255,.07); }
    .apps a[aria-current] { background: color-mix(in srgb, var(--k) 15%, transparent); }
    .apps svg { width: 46px; height: 46px; margin-bottom: 7px; }
    b { font-weight: 650; } b i { font-style: normal; color: var(--k); }
    .four b i { display: inline-block; background: conic-gradient(from -45deg, #f0484e 90deg, #2d86f0 0 180deg, #f5af02 0 270deg, #86b817 0); -webkit-background-clip: text; background-clip: text; color: transparent; }
    small { color: #a9a7a5; font-size: 11.5px; }
    .all { display: flex; justify-content: space-between; margin-top: 8px; padding: 11px 10px 5px; border-top: 1px solid rgba(255,255,255,.1); color: #a9a7a5; font-size: 12.5px; }
    .all:hover { color: #fff; }`;
  // bMarketX's four colours, from bmarketx.com's own mark (RB, 30 Dec 2026).
  const FOUR = [[.18, '#e53238'], [.34, '#2d86f0'], [.47, '#2d86f0'], [.58, '#f5af02'], [.7, '#f5af02'], [.84, '#86b817']];
  const NS = 'http://www.w3.org/2000/svg';
  const shape = (tag, props, ...kids) => { const el = document.createElementNS(NS, tag); for (const k in props) el.setAttribute(k, props[k]); el.append(...kids); return el; };
  const make = (tag, props, ...kids) => { const el = document.createElement(tag); for (const k in props) el.setAttribute(k, props[k]); el.append(...kids); return el; };
  const drawing = (app) => {
    const dark = app.mark ?? '#0b0c0f', [x, y, s] = app.b;
    return shape('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' },
      ...(app.four ? [shape('linearGradient', { id: 'four', gradientUnits: 'userSpaceOnUse', x1: 10, y1: 8, x2: 54, y2: 56 }, ...FOUR.map(([offset, c]) => shape('stop', { offset, 'stop-color': c })))] : []),
      ...app.art.map((d) => shape('path', { d, fill: app.four ? 'url(#four)' : app.colour })),
      ...(app.lines ? [shape('path', { d: app.lines, fill: 'none', stroke: dark, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-opacity': app.seal ? 1 : .55 })] : []),
      ...(app.seal ? [shape('circle', { cx: 32, cy: 33.5, r: 15.4, fill: dark })] : []),
      shape('path', { d: B, 'fill-rule': 'evenodd', fill: app.seal ? app.colour : dark, transform: `translate(${x} ${y}) scale(${s})` }));
  };

  /** `bar`: where the button goes, first. `here`: this app's name. `apps`: only for showing the design. */
  window.officeMenu = (bar, here, apps = APPS.filter((a) => a.open || a.name === here)) => {
    const host = document.createElement('span');
    const root = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLE);
    root.adoptedStyleSheets = [sheet];
    const button = make('button', { type: 'button', title: 'Your apps', 'aria-label': 'Your apps', 'aria-expanded': 'false' },
      shape('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' }, ...[2, 7.2, 12.4].flatMap((y) => [2, 7.2, 12.4].map((x) => shape('rect', { x, y, width: 3.6, height: 3.6, rx: 1.1 })))));
    const links = apps.map((a) => {
      const current = a.name === here;
      const link = make('a', { href: current ? '#' : a.at, ...(current ? { 'aria-current': 'page' } : { target: '_blank', rel: 'noopener' }) }, drawing(a), make('b', {}, a.name.slice(0, -1), make('i', {}, 'X')), make('small', {}, a.what));
      link.style.setProperty('--k', a.ink ?? a.colour);
      if (a.four) link.classList.add('four');
      if (current) link.addEventListener('click', (e) => { e.preventDefault(); shut(); });
      return link;
    });
    const all = make('a', { class: 'all', href: 'https://bofficex.com/', target: '_blank', rel: 'noopener' }, make('span', {}, 'bOfficeX'), make('span', {}, 'See all'));
    const panel = make('nav', { 'aria-label': 'Your apps', popover: 'manual' }, make('div', { class: 'apps' }, ...links), all);
    root.append(button, panel);
    const isOpen = () => panel.matches(':popover-open');
    const stops = [...links, all];
    const away = (e) => { if (!e.composedPath().includes(host)) shut(false); };
    const blur = () => shut(false);
    function show() {
      const at = button.getBoundingClientRect();
      panel.style.top = `${at.bottom + 8}px`;
      panel.style.left = `${Math.max(8, Math.min(at.left, innerWidth - 308))}px`;
      panel.showPopover(); // above everything the app draws, whatever its layers
      button.setAttribute('aria-expanded', 'true');
      addEventListener('pointerdown', away, true);
      addEventListener('blur', blur);
      (links.find((l) => !l.hasAttribute('aria-current')) ?? all).focus({ focusVisible: false });
    }
    function shut(back = true) {
      if (!isOpen()) return;
      panel.hidePopover();
      button.setAttribute('aria-expanded', 'false');
      removeEventListener('pointerdown', away, true);
      removeEventListener('blur', blur);
      if (back) button.focus({ focusVisible: false });
    }
    button.addEventListener('click', () => (isOpen() ? shut() : show()));
    for (const l of stops) l.addEventListener('click', () => shut(false));
    root.addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
      if (e.key === 'Escape') shut();
      else if (by) stops[Math.max(0, Math.min(stops.length - 1, stops.indexOf(root.activeElement) + by))].focus();
      else return;
      e.preventDefault();
      e.stopPropagation(); // the app has its own keys
    });
    bar.prepend(host);
    return { host, show, shut };
  };
  window.officeMenu.apps = APPS;
})();

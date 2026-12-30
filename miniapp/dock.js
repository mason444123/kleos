(() => {
  'use strict';

  const nav = document.querySelector('.tabs');
  const rail = nav && nav.querySelector('.tabs-in');
  if (!rail || rail.querySelector('.dock-lens')) return;
  const tabs = Array.from(rail.children).filter(el => el.matches('.tab'));
  if (!tabs.length) return;

  if (!nav.hasAttribute('aria-label') && !nav.hasAttribute('aria-labelledby')) {
    nav.setAttribute('aria-label', 'Основная навигация');
  }
  for (const tab of tabs) {
    const icon = tab.querySelector('svg');
    if (icon) icon.setAttribute('aria-hidden', 'true');
  }

  const lens = document.createElement('span');
  lens.className = 'dock-lens';
  lens.setAttribute('aria-hidden', 'true');
  rail.prepend(lens);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = null;
  let x = 0;
  let width = 0;
  let motion;

  // go() owns navigation. The same observer handles clicks, programmatic go(),
  // and settings (where there is deliberately no primary tab selected).
  function sync() {
    const next = tabs.find(tab => tab.classList.contains('on')) || null;
    for (const tab of tabs) {
      if (tab === next) {
        if (tab.getAttribute('aria-current') !== 'page') tab.setAttribute('aria-current', 'page');
      } else {
        tab.removeAttribute('aria-current');
      }
    }

    const bounds = next && next.getBoundingClientRect();
    const nextWidth = bounds ? bounds.width : 0;
    const nextX = nextWidth ? bounds.left - rail.getBoundingClientRect().left : 0;
    if (next === current && nextWidth === width && nextX === x) return;

    const slide = current && next && current !== next && width && nextWidth && !reduced.matches && lens.animate;
    // Capture the in-flight transform before interrupting rapid switches.
    const from = slide && getComputedStyle(lens).transform;
    if (motion) motion.cancel();
    current = next;
    x = nextX;
    width = nextWidth;
    const end = `translateX(${x}px)`;
    rail.style.setProperty('--dock-lens-x', `${x}px`);
    rail.style.setProperty('--dock-lens-width', `${width}px`);
    rail.classList.toggle('dock-has-lens', width > 0);
    if (slide) {
      motion = lens.animate([
        { transform: from, easing: 'cubic-bezier(.18,.65,.25,1)' },
        { transform: `${end} scale(1.055,.94)`, offset: .68, easing: 'ease-out' },
        { transform: `${end} scale(.99,1.015)`, offset: .87, easing: 'ease-out' },
        { transform: end }
      ], { duration: 370 });
    }
  }

  const observer = new MutationObserver(sync);
  for (const tab of tabs) observer.observe(tab, { attributes: true, attributeFilter: ['class'] });
  const stopMotion = event => { if (event.matches && motion) motion.cancel(); };
  if (reduced.addEventListener) reduced.addEventListener('change', stopMotion);
  else if (reduced.addListener) reduced.addListener(stopMotion);

  // Optical reference only: rdev/liquid-glass-react (MIT). No borrowed code.
  // Chromium supports SVG filters on backdrop pixels; parsing alone is not a
  // sufficient capability test in Gecko/WebKit, including branded iOS browsers.
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const filterId = 'kleos-dock-refraction';
  const svgNS = 'http://www.w3.org/2000/svg';
  const optical = !iOS && /\b(?:Chrome|Chromium|HeadlessChrome)\/\d+/.test(ua) && window.CSS &&
    CSS.supports('backdrop-filter', `url(#${filterId}) grayscale(1)`);
  let updateOptics = () => {};

  if (optical) {
    const element = (tag, attrs) => {
      const el = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
      return el;
    };
    const svg = element('svg', { class: 'dock-filter', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
    const defs = element('defs', {});
    const filter = element('filter', { id: filterId, x: 0, y: 0, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    const map = element('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'bevel' });
    const displacement = element('feDisplacementMap', { in: 'SourceGraphic', in2: 'bevel', scale: 28, xChannelSelector: 'R', yChannelSelector: 'G' });
    filter.append(map, displacement);
    defs.append(filter);
    svg.append(defs);
    rail.prepend(svg);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let lastW = 0;
    let lastH = 0;
    if (ctx) updateOptics = () => {
      const w = rail.clientWidth;
      const h = rail.clientHeight;
      if (!w || !h || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;
      canvas.width = Math.ceil(w / 2);
      canvas.height = Math.ceil(h / 2);
      const cols = canvas.width;
      const rows = canvas.height;
      const image = ctx.createImageData(cols, rows);
      const radius = h / 2;
      const halfStraight = Math.max(0, w / 2 - radius);
      // Signed distance to the horizontal capsule. Only the ~11px rim bends
      // the image; gradient vectors sample inward, not beyond the clipped edge.
      for (let row = 0, i = 0; row < rows; row++) {
        const dy = (row + .5) * h / rows - radius;
        for (let col = 0; col < cols; col++, i += 4) {
          const px = (col + .5) * w / cols - w / 2;
          const dx = px - Math.max(-halfStraight, Math.min(halfStraight, px));
          const length = Math.hypot(dx, dy);
          const depth = radius - length;
          let bend = 0;
          if (length && depth >= 0 && depth < 11) {
            const t = 1 - depth / 11;
            bend = 9 * t * t * (3 - 2 * t) / length;
          }
          image.data[i] = Math.round((.5 - dx * bend / 28) * 255);
          image.data[i + 1] = Math.round((.5 - dy * bend / 28) * 255);
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      for (const el of [filter, map]) {
        el.setAttribute('width', w);
        el.setAttribute('height', h);
      }
      map.setAttribute('href', canvas.toDataURL());
      rail.classList.add('dock-refracts');
    };
  }

  function layout() {
    sync();
    updateOptics();
  }
  layout();
  if (window.ResizeObserver) new ResizeObserver(layout).observe(rail);
  else window.addEventListener('resize', layout, { passive: true });
})();

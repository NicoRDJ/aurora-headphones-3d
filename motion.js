// Small dependency-free motion layer. Configure with data-attributes on the script tag.
(() => {
  const cfg = document.currentScript.dataset;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('motion');
  const all = s => s ? [...document.querySelectorAll(s)] : [];
  const add = (cls, parent = document.body) => { const d = document.createElement('div'); d.className = cls; parent.append(d); return d; };

  if (cfg.brand) { const c = add('curtain'); c.innerHTML = `<span>${cfg.brand}</span>`; setTimeout(() => c.remove(), 1500); }

  // Kinetic headlines: wrap each word so it can rise into place.
  const split = el => {
    let i = 0;
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part.trim()) return frag.append(part);
          const w = document.createElement('span'); w.className = 'w';
          const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--d', `${i++ * 70}ms`);
          w.append(inner); frag.append(w);
        });
        n.replaceWith(frag);
      } else if (n.tagName !== 'BR') walk(n);
    });
    walk(el); el.classList.add('split');
  };

  const delay = +(cfg.brand ? 750 : 0);
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    setTimeout(() => {
      e.target.classList.add('in');
      // Release the element once shown, so hover and tilt transforms work normally.
      if (e.target.classList.contains('rv')) setTimeout(() => e.target.classList.remove('rv', 'in'), 1500);
    }, performance.now() < delay ? delay - performance.now() : 0);
  }), { threshold: 0.12 });

  all(cfg.split).forEach(el => { split(el); io.observe(el); });
  all(cfg.reveal).forEach(el => {
    const i = [...el.parentElement.children].indexOf(el);
    el.style.setProperty('--d', `${Math.min(i, 6) * 90}ms`);
    el.classList.add('rv'); io.observe(el);
  });

  all(cfg.tilt).forEach(el => {
    el.style.transition = 'transform .25s ease-out';
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${-y * 7}deg) rotateY(${x * 9}deg) translateY(-4px)`;
    });
    el.addEventListener('pointerleave', () => el.style.transform = '');
  });

  all(cfg.magnetic).forEach(el => {
    el.style.transition = 'translate .2s ease-out';
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.22}px ${(e.clientY - r.top - r.height / 2) * 0.32}px`; });
    el.addEventListener('pointerleave', () => el.style.translate = '');
  });

  if ('glow' in cfg) { const g = add('glow'); addEventListener('pointermove', e => { g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; }); }
  if ('progress' in cfg) { const p = add('progress'); addEventListener('scroll', () => p.style.transform = `scaleX(${scrollY / Math.max(1, document.body.scrollHeight - innerHeight)})`, { passive: true }); }
})();

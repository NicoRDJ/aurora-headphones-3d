import { createLab } from './audio.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const src = name => `assets/renders/${name}.webp`;

/* ---------- finishes ---------- */
const FINISHES = {
  midnight: { name: 'Midnight', swatch: '#3d4c72', accent: '#34446e', glow: '#aab8dd' },
  sand: { name: 'Sand', swatch: '#d3c2a6', accent: '#8a6c42', glow: '#e3d3b8' },
  ember: { name: 'Ember', swatch: '#b8472f', accent: '#a53d27', glow: '#f0b3a2' },
  forest: { name: 'Forest', swatch: '#38604f', accent: '#2f5a49', glow: '#a9cdbd' },
};
let finish = 'midnight';

$$('[data-swatches]').forEach((set, i) => {
  for (const [key, f] of Object.entries(FINISHES)) {
    set.insertAdjacentHTML('beforeend', `<label style="--c:${f.swatch}" title="${f.name}"><input type="radio" name="finish${i}" value="${key}" ${key === finish ? 'checked' : ''} aria-label="${f.name}"></label>`);
  }
  set.addEventListener('change', e => setFinish(e.target.value));
});

function setFinish(key) {
  finish = key;
  const f = FINISHES[key];
  document.documentElement.style.setProperty('--finish', f.accent);
  document.documentElement.style.setProperty('--glow', f.glow);
  $$('[data-finish-name]').forEach(n => (n.textContent = f.name));
  $$(`[data-swatches] input[value="${key}"]`).forEach(n => (n.checked = true));
  for (const img of [$('#hero-img'), $('#buy-img')]) {
    const next = new Image();
    next.src = src(`hero-${key}`);
    img.classList.add('swap');
    next.decode().catch(() => {}).then(() => {
      if (finish !== key) return;
      img.src = next.src;
      img.alt = `Aurora One headphones in ${f.name}`;
      img.classList.remove('swap');
    });
  }
}

/* ---------- hero parallax ---------- */
if (!calm && matchMedia('(pointer: fine)').matches) {
  $('.hero').addEventListener('pointermove', e => {
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    $('#hero-img').style.transform = `translate(${x * -22}px, ${y * -16}px) rotate(${x * 2.5}deg)`;
  });
}

/* ---------- image sequences ---------- */
function sequence(canvas, prefix, count, zoom = () => 1) {
  const ctx = canvas.getContext('2d');
  const frames = [];
  let current = 0, loading = false;
  function draw() {
    const img = frames[current];
    if (!img?.complete || !img.naturalWidth) return;
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const k = Math.min(w / img.naturalWidth, h / img.naturalHeight) * zoom();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  }
  function load() {
    if (loading) return;
    loading = true;
    for (let i = 0; i < count; i++) {
      const img = new Image();
      img.onload = () => i === current && draw();
      img.src = src(`${prefix}-${String(i).padStart(2, '0')}`);
      frames[i] = img;
    }
  }
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { load(); o.disconnect(); } }, { rootMargin: '900px' }).observe(canvas);
  addEventListener('resize', draw);
  return { show(i) { current = ((i % count) + count) % count; draw(); }, get index() { return current; } };
}

/* exploded view follows the scroll */
let shown = 0;
const explode = sequence($('#explode'), 'explode', 30, () => 1.08 + Math.min(1, shown / .82) * .3);
const inside = $('#inside'), layers = $$('#layers li');
let target = 0, raf = 0;
function tick() {
  shown += (target - shown) * (calm ? 1 : .18);
  if (Math.abs(target - shown) < .001) shown = target;
  explode.show(Math.round(Math.min(1, shown / .82) * 29));
  const step = Math.min(layers.length - 1, Math.floor(shown * layers.length));
  layers.forEach((li, i) => li.classList.toggle('on', i === step));
  raf = shown === target ? 0 : requestAnimationFrame(tick);
}
function onScroll() {
  const r = inside.getBoundingClientRect();
  target = Math.max(0, Math.min(1, -r.top / (r.height - innerHeight)));
  raf ||= requestAnimationFrame(tick);
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* 360 turntable */
const spin = sequence($('#spin'), 'spin', 36);
const turn = $('#turn'), angle = $('#angle');
let touched = false;
function rotate(i) {
  spin.show(i);
  angle.value = spin.index;
  turn.setAttribute('aria-valuenow', spin.index * 10);
}
let drag = null;
turn.addEventListener('pointerdown', e => { touched = true; drag = { x: e.clientX, from: spin.index }; turn.setPointerCapture(e.pointerId); });
turn.addEventListener('pointermove', e => drag && rotate(drag.from + Math.round((e.clientX - drag.x) / 12)));
turn.addEventListener('pointerup', () => (drag = null));
turn.addEventListener('pointercancel', () => (drag = null));
turn.addEventListener('keydown', e => {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); touched = true; rotate(spin.index + d); }
});
angle.addEventListener('input', () => { touched = true; rotate(+angle.value); });
new IntersectionObserver((e, o) => {
  if (!e[0].isIntersecting) return;
  o.disconnect();
  if (calm) return rotate(0);
  let i = 0;
  const t = setInterval(() => { if (touched || i > 36) return clearInterval(t); rotate(i++); }, 70);
}, { threshold: .5 }).observe(turn);

/* the bar turns dark while it sits over a dark section */
const nav = $('.nav'), darks = $$('.inside, .silence, .foot');
function tint() {
  const y = nav.getBoundingClientRect().bottom - 20;
  nav.classList.toggle('dark', darks.some(s => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom >= y; }));
}
addEventListener('scroll', tint, { passive: true });
tint();

/* ---------- reveals ---------- */
const reveal = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
}), { threshold: .15 });
$$('.reveal').forEach(el => reveal.observe(el));

/* ---------- noise-cancelling lab ---------- */
createLab({ canvas: $('#spectrum'), play: $('#play'), scene: $('#scene'), mode: $('#mode'), readout: $('#db') });

/* ---------- bag and demo checkout ---------- */
const money = n => `$${n}`;
let bag = [];
try { bag = JSON.parse(localStorage.getItem('aurora-bag')) || []; } catch { /* start empty */ }
bag = bag.filter(i => FINISHES[i.finish] && i.qty > 0);
const unit = i => 249 + (i.care ? 29 : 0);
const total = () => bag.reduce((s, i) => s + unit(i) * i.qty, 0);

function renderBag() {
  localStorage.setItem('aurora-bag', JSON.stringify(bag));
  $('#bag-count').textContent = bag.reduce((s, i) => s + i.qty, 0);
  $('#bag-items').innerHTML = bag.map((i, n) => `<li>
    <img src="${src(`hero-${i.finish}`)}" alt="" width="84" height="84">
    <div><b>Aurora One</b><small>${FINISHES[i.finish].name}${i.care ? ' · care plan' : ''}</small>
      <div class="qty"><button data-n="${n}" data-d="-1" aria-label="Remove one">−</button>${i.qty}<button data-n="${n}" data-d="1" aria-label="Add one">+</button></div></div>
    <b>${money(unit(i) * i.qty)}</b></li>`).join('');
  $('#bag-empty').hidden = bag.length > 0;
  $('#bag-items').hidden = $('#bag-foot').hidden = bag.length === 0;
  $('#total').textContent = $('#pay-total').textContent = money(total());
}
$('#bag-items').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const item = bag[+b.dataset.n];
  item.qty += +b.dataset.d;
  if (item.qty < 1) bag.splice(+b.dataset.n, 1);
  renderBag();
});

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}

$('#config').addEventListener('submit', e => {
  e.preventDefault();
  const care = $('#care').checked;
  const line = bag.find(i => i.finish === finish && i.care === care);
  if (line) line.qty++; else bag.push({ finish, care, qty: 1 });
  renderBag();
  toast(`Added: Aurora One in ${FINISHES[finish].name}`);
  $('#bag').showModal();
});

$('#open-bag').addEventListener('click', () => $('#bag').showModal());
$$('dialog').forEach(d => d.addEventListener('click', e => {
  if (e.target === d || e.target.closest('[data-close]')) d.close();
}));

const steps = $$('#pay [data-step]'), marks = $$('.steps li');
function step(n) {
  steps.forEach((s, i) => (s.hidden = i !== n));
  marks.forEach((m, i) => (i === n ? m.setAttribute('aria-current', 'step') : m.removeAttribute('aria-current')));
}
$('#checkout').addEventListener('click', () => { $('#bag').close(); step(0); $('#pay').showModal(); });
steps[0].addEventListener('submit', e => { e.preventDefault(); step(1); });
steps[1].addEventListener('submit', e => {
  e.preventDefault();
  const name = new FormData(steps[0]).get('name').trim().split(/\s+/)[0];
  $('#thanks').textContent = `Thanks, ${name || 'friend'}.`;
  $('#order').textContent = `Demo order AU-${Math.floor(10000 + Math.random() * 90000)} is confirmed. Nothing was charged or shipped.`;
  bag = [];
  renderBag();
  steps[0].reset();
  step(2);
});
renderBag();

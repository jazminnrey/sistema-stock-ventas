/* Inicio con fondo fotográfico continuo (devolución 05). Prototipo aislado; datos FICTICIOS. */
const $ = (s, r = document) => r.querySelector(s)
const money = (n) => '$ ' + n.toLocaleString('es-AR')
const state = { device: 'pc', role: 'OWNER' }

const USERS = { EMPLOYEE: { name: 'Zoe', rol: 'Empleada' }, OWNER: { name: 'María', rol: 'Jefa' } }
const SALES = [
  { h: '17:42', what: 'Vestido lino, arena, M', pay: 'Efectivo', total: 32500, by: 'Zoe' },
  { h: '17:05', what: 'Remera rib, blanca, S ×2', pay: 'Transferencia', total: 27800, by: 'Angy' },
  { h: '16:31', what: 'Jean mom, celeste, 38', pay: 'Crédito 3 cuotas', total: 41900, by: 'Zoe' },
  { h: '15:58', what: 'Blazer, verde, M', pay: 'Débito', total: 48600, by: 'Angy' },
  { h: '13:20', what: 'Top de brillos, rojo, S', pay: 'QR', total: 19900, by: 'Zoe' },
  { h: '11:47', what: 'Musculosa, negra, L', pay: 'Efectivo', total: 9800, by: 'Angy' },
  { h: '10:22', what: 'Short, beige, M', pay: 'Efectivo y transferencia', total: 15900, by: 'Zoe' },
]
const TOTAL = SALES.reduce((a, s) => a + s.total, 0)

const P = {
  inicio: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>',
  venta: '<path d="M3.5 12.2 11.8 4h7.7v7.7l-8.3 8.3a1 1 0 0 1-1.4 0l-6.3-6.4a1 1 0 0 1 0-1.4Z"/><circle cx="15.6" cy="7.9" r="1.4"/>',
  stock: '<path d="M12 7.2a1.9 1.9 0 1 1 1.9-1.9c0 1.2-1.9 1.4-1.9 2.6"/><path d="m12 7.9-8.2 6.3c-.9.7-.4 1.8.7 1.8h15c1.1 0 1.6-1.1.7-1.8L12 7.9"/>',
  mercaderia: '<path d="M4 8.5 12 4.5l8 4v8l-8 4-8-4Z"/><path d="m4 8.5 8 4 8-4M12 12.5v8"/>',
  ventas: '<path d="M6 3.5h12v17l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 19Z"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/>',
  mes: '<path d="M4.5 19.5h15"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
  usuarias: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14.3c1.6.7 2.6 2.4 3 4.7"/>',
  config: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  salir: '<path d="M14 4.5H6.5v15H14"/><path d="M10.5 12H20m-3-3 3 3-3 3"/>',
  puntos: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  aviso: '<path d="M12 4 21 19.5H3Z"/><path d="M12 10v4.5M12 17v.2"/>',
  carrito: '<path d="M3.5 5h2.2l2 10.5h10.6l1.9-7.5H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',
  capas: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
  campana: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  usuario: '<circle cx="12" cy="9" r="3.4"/><path d="M5.5 19.5c1-3.3 3.5-5 6.5-5s5.5 1.7 6.5 5"/>',
  bajar: '<path d="m7 10 5 5 5-5"/>',
  bolsa: '<path d="M5.5 8.5h13l-1 11.5h-11Z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
}
const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`

const MENU = [
  { k: 'inicio', label: 'Inicio', g: 0, roles: ['OWNER', 'EMPLOYEE'] },
  { k: 'venta', label: 'Nueva venta', g: 0, roles: ['OWNER', 'EMPLOYEE'], gold: true },
  { k: 'stock', label: 'Stock', g: 1, roles: ['OWNER', 'EMPLOYEE'] },
  { k: 'mercaderia', label: 'Mercadería', g: 1, roles: ['OWNER', 'EMPLOYEE'] },
  { k: 'ventas', label: 'Ventas', g: 1, roles: ['OWNER', 'EMPLOYEE'] },
  { k: 'mes', label: 'Ventas por mes', g: 2, roles: ['OWNER'] },
  { k: 'usuarias', label: 'Usuarias', g: 2, roles: ['OWNER'] },
  { k: 'config', label: 'Configuración', g: 2, roles: ['OWNER'] },
]

function indicators() {
  const items = [
    { i: 'bolsa', label: 'Ventas de hoy', value: String(SALES.length), sub: money(TOTAL) },
    { i: 'capas', label: 'Stock', value: '1.162', sub: 'unidades' },
    { i: 'campana', label: 'Alertas', value: '5', sub: 'con poco stock' },
  ]
  if (state.role === 'OWNER') items.push({ i: 'mes', label: 'Mes', value: money(2418000), sub: 'vendido' })
  return `<div class="stats">${items
    .map((x) => `<div class="glass stat"><span class="stat-l">${icon(x.i)}${x.label}</span><b class="num">${x.value}</b><small>${x.sub}</small></div>`)
    .join('')}</div>`
}

function dock() {
  const items = MENU.filter((m) => m.roles.includes(state.role))
  let html = '', g = -1
  items.forEach((m) => {
    if (g !== -1 && m.g !== g) html += '<li class="sep" aria-hidden="true"></li>'
    g = m.g
    html += `<li><button data-k="${m.k}" class="d-item${m.gold ? ' gold' : ''}" ${m.k === 'inicio' ? 'aria-current="page"' : ''} aria-label="${m.label}"><span class="d-tile">${icon(m.k)}</span><span class="d-label">${m.label}</span></button></li>`
  })
  const mob = state.role === 'OWNER' ? ['inicio', 'stock', 'venta', 'ventas', 'mas'] : ['inicio', 'stock', 'venta', 'mercaderia', 'ventas']
  const ml = { inicio: 'Inicio', stock: 'Stock', venta: 'Vender', ventas: 'Ventas', mercaderia: 'Mercadería', mas: 'Más' }
  const mobile = `<ul class="m-row">${mob.map((k) => `<li><button data-k="${k}" class="m-item${k === 'venta' ? ' gold' : ''}" ${k === 'inicio' ? 'aria-current="page"' : ''} ${k === 'mas' ? 'data-more aria-expanded="false"' : ''}><span class="m-tile">${icon(k === 'mas' ? 'puntos' : k)}</span><span>${ml[k]}</span></button></li>`).join('')}</ul>
    ${state.role === 'OWNER' ? `<div class="m-sheet glass" hidden><p>Administración</p>${['mercaderia', 'mes', 'usuarias', 'config'].map((k) => `<button data-k="${k}">${icon(k)}<span>${MENU.find((m) => m.k === k).label}</span></button>`).join('')}</div>` : ''}`
  return `<nav class="dock" aria-label="Menú principal"><ul class="d-row"><span class="d-shine"></span>${html}</ul>${mobile}</nav>`
}

function page() {
  const u = USERS[state.role]
  return `
  <div class="bg" aria-hidden="true"><img src="fondo-boutique.webp" alt=""><div class="veil"></div></div>
  <div class="scroller">
    <header class="top">
      <div class="brand"><b>Chicas Bonitas</b><span class="bar"></span><span class="tag">Inventario y ventas</span></div>
      <button class="user" aria-label="Cuenta de ${u.name}">${icon('usuario')}<span>${u.name}</span><small>${u.rol}</small>${icon('bajar')}</button>
    </header>
    <section class="hero" data-tilt-host>
      <div class="tagstage">
        <h1 class="sr">Chicas Bonitas</h1>
        <div class="cord" aria-hidden="true"><i></i><i></i></div>
        <div class="spinner" aria-hidden="true"><i class="ply" style="--z:-3px"></i><i class="ply" style="--z:-2px"></i><i class="ply" style="--z:-1px"></i><i class="ply" style="--z:0px"></i><i class="ply" style="--z:1px"></i><i class="ply" style="--z:2px"></i><i class="ply" style="--z:3px"></i><div class="face front"><span class="hole"></span><span class="logo" role="presentation"></span><span class="sub">Indumentaria femenina</span></div><div class="face back"><span class="hole"></span><span class="logo" role="presentation"></span><span class="sub">Indumentaria femenina</span></div><span class="loop a"></span><span class="loop b"></span></div>
        <span class="ground" aria-hidden="true"></span>
        <button class="spin-toggle" type="button" aria-pressed="false">Pausar giro</button>
      </div>
      <div class="hello">
        <div class="hello-plate">
          <p class="greet"><span class="rule"></span><span>Buenas tardes, ${u.name}</span><span class="rule"></span></p>
          <p class="date">Domingo 21 de diciembre</p>
        </div>
        <button class="cta">${icon('carrito')}<span>Nueva venta</span></button>
      </div>
      ${indicators()}
    </section>
    <section class="today">
      <div class="glass sales-panel">
        <div class="sp-head"><h2>Ventas de hoy</h2><a class="more">Ver todas</a></div>
        <ol class="sales">${SALES.map((s) => `<li><time>${s.h}</time><span>${s.what}<small>${s.pay}${state.role === 'OWNER' ? ', ' + s.by : ''}</small></span><b class="num">${money(s.total)}</b></li>`).join('')}</ol>
      </div>
    </section>
    ${dock()}
  </div>`
}

/* Dock: lupa progresiva con resorte, elevación y brillo (igual que la versión aprobada) */
function setupDock(app) {
  const row = app.querySelector('.d-row')
  if (!row) return () => {}
  const items = [...row.querySelectorAll('.d-item')]
  const BASE = 50, MAX = 1.5, RANGE = 170
  const cur = items.map(() => 1), vel = items.map(() => 0), tgt = items.map(() => 1)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf = 0
  const centers = () => items.map((it) => { const r = it.getBoundingClientRect(); return r.left + r.width / 2 })
  function targets(x) {
    const c = centers()
    items.forEach((_, i) => { const d = x == null ? Infinity : Math.abs(x - c[i]); tgt[i] = d > RANGE ? 1 : 1 + (MAX - 1) * Math.pow(Math.cos((d / RANGE) * (Math.PI / 2)), 2) })
  }
  function frame() {
    raf = 0; let moving = false
    items.forEach((it, i) => {
      if (reduce) cur[i] = tgt[i]; else { vel[i] += (tgt[i] - cur[i]) * 0.22; vel[i] *= 0.62; cur[i] += vel[i] }
      if (Math.abs(vel[i]) > 1e-4 || Math.abs(tgt[i] - cur[i]) > 1e-3) moving = true
      it.style.setProperty('--size', (BASE * cur[i]).toFixed(2) + 'px')
      it.style.setProperty('--lift', (-(cur[i] - 1) * 22).toFixed(2) + 'px')
      it.classList.toggle('near', cur[i] > MAX - 0.08)
    })
    if (moving) raf = requestAnimationFrame(frame)
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame) }
  const move = (e) => { if (state.device !== 'pc' || !matchMedia('(hover: hover)').matches) return; targets(e.clientX); go(); const r = row.getBoundingClientRect(); row.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%') }
  const leave = () => { targets(null); go() }
  const focus = (e) => { const it = e.target.closest('.d-item'); if (!it) return; const r = it.getBoundingClientRect(); targets(r.left + r.width / 2); go() }
  row.addEventListener('pointermove', move); row.addEventListener('pointerleave', leave)
  row.addEventListener('focusin', focus); row.addEventListener('focusout', leave)
  targets(null); frame()
  if (state.dockDemo) requestAnimationFrame(() => { const c = centers(); targets(c[3] + 8); go() })
  return () => { cancelAnimationFrame(raf); row.removeEventListener('pointermove', move); row.removeEventListener('pointerleave', leave) }
}

/* Giro de la etiqueta: pausa manual y movimiento reducido (arranca quieta si la persona lo pidió) */
function setupSpin(app) {
  const btn = app.querySelector('.spin-toggle'), hero = app.querySelector('.hero')
  let running = !matchMedia('(prefers-reduced-motion: reduce)').matches || state.forceSpin
  const update = () => { hero.classList.toggle('spin-paused', !running); hero.classList.toggle('spin-on', running); btn.textContent = running ? 'Pausar giro' : 'Reanudar giro'; btn.setAttribute('aria-pressed', String(!running)) }
  const click = () => { running = !running; update() }
  btn.addEventListener('click', click); update()
  // se pausa cuando no está a la vista
  const io = new IntersectionObserver(([e]) => hero.classList.toggle('offscreen', !e.isIntersecting)); io.observe(app.querySelector(".tagstage"))
  return () => { btn.removeEventListener('click', click); io.disconnect() }
}

/* Fondo: casi quieto. Al bajar se mueve 4% de lo que se baja; con el mouse, 5 px como máximo. */
function setupBg(app, h3d) {
  const sc = app.querySelector('.scroller'), img = app.querySelector('.bg img'), hero = app.querySelector('.hero')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let sy = 0, mx = 0, my = 0
  const paint = () => { if (!reduce) img.style.transform = `translate3d(${mx}px, ${my - sy * 0.04}px, 0) scale(1.03)` }
  const onScroll = () => { sy = sc.scrollTop; h3d && h3d.setScroll(Math.min(1, sy / hero.offsetHeight) * 0.6); paint() }
  const onMove = (e) => { if (state.device !== 'pc') return; const r = app.getBoundingClientRect(); mx = -((e.clientX - r.left) / r.width - 0.5) * 10; my = -((e.clientY - r.top) / r.height - 0.5) * 6; paint() }
  sc.addEventListener('scroll', onScroll, { passive: true }); app.addEventListener('pointermove', onMove)
  paint()
  return () => { sc.removeEventListener('scroll', onScroll); app.removeEventListener('pointermove', onMove) }
}

let disposers = []
function render() {
  disposers.forEach((d) => d()); disposers = []
  const app = $('#app')
  $('#device').dataset.device = state.device
  app.innerHTML = page()
  app.classList.remove('intro'); void app.offsetWidth; app.classList.add('intro')
  const h3d = null
  disposers.push(setupSpin(app))
  disposers.push(setupBg(app, h3d), setupDock(app))
  document.querySelectorAll('[data-set]').forEach((b) => { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(state[k] === v)) })
}

document.addEventListener('click', (e) => {
  const set = e.target.closest('[data-set]')
  if (set) { const [k, v] = set.dataset.set.split(':'); state[k] = v; render(); return }
  if (e.target.closest('#replay')) { render(); return }
  if (e.target.closest('#specbtn')) { document.body.classList.toggle('spec-open'); return }
  if (e.target.closest('[data-close]')) { document.body.classList.remove('spec-open'); return }
  const go = e.target.closest('[data-k]')
  if (go && go.dataset.k !== 'mas' && embed) { parent.postMessage({ go: go.dataset.k }, '*'); return }
  if (e.target.closest('.cta') && embed) { parent.postMessage({ go: 'venta' }, '*'); return }
  if (e.target.closest('.more') && embed) { parent.postMessage({ go: 'ventas' }, '*'); return }
  const more = e.target.closest('[data-more]')
  if (more) { const s = $('.m-sheet'); s.hidden = !s.hidden; more.setAttribute('aria-expanded', String(!s.hidden)) }
})

const q = new URLSearchParams(location.search)
const embed = q.get('embed') === '1'
if (embed) document.documentElement.classList.add('embed')
;['device', 'role'].forEach((k) => q.get(k) && (state[k] = q.get(k)))
state.dockDemo = q.get('dock') === '1'
if (q.get('still')) document.documentElement.classList.add('still')
if (q.get('angle')) document.documentElement.style.setProperty('--angle-delay', `-${(+q.get('angle') / 360) * 14}s`)
if (q.get('spec') === '1') document.body.classList.add('spec-open')
addEventListener('DOMContentLoaded', render)

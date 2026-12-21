/* Apartados en vidrio (dirección 10). Prototipo aislado; datos FICTICIOS. Misma información y reglas que la app. */
const $ = (s, r = document) => r.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const money = (n) => '$ ' + Math.round(n).toLocaleString('es-AR')
const state = {
  device: 'pc', role: 'OWNER', view: 'ok', screen: 'stock',
  q: '', cat: '', size: '', color: '', status: '', inactive: false, more: false,
  sale: null, dialog: null, notice: null,
  channel: 'STORE', method: 'CASH', inst: 1, mixed: false, cart: null, picked: null, saleQ: '',
  month: 11, newRows: 2, showPass: false,
}
const USERS = { EMPLOYEE: { name: 'Zoe', rol: 'Empleada' }, OWNER: { name: 'María', rol: 'Jefa' } }
const OWNER_ONLY = ['mes', 'usuarias', 'config', 'prenda', 'prenda-nueva']
const THRESHOLD = 2
const TOTAL = 214
/* v: [talle, color, stock, activo?] */
const RAW = [
  { code: 'CB-01-04', name: 'Vestido lino', cat: 'Vestidos', cash: 32500, card: 37400, v: [['S', '', 4], ['M', '', 2], ['L', '', 6]] },
  { code: 'CB-02-11', name: 'Remera rib', cat: 'Remeras', cash: 13900, card: 16000, v: [['S', 'Blanco', 5], ['M', 'Blanco', 3], ['L', 'Blanco', 0], ['S', 'Negro', 2], ['M', 'Negro', 6]] },
  { code: 'CB-03-02', name: 'Jean mom tiro alto', cat: 'Jeans', cash: 41900, card: 48200, promo: 36900, v: [['36', 'Celeste', 2], ['38', 'Celeste', 0], ['40', 'Celeste', 4], ['42', 'Celeste', 1], ['38', 'Negro', 3], ['40', 'Negro', 5]] },
  { code: 'CB-04-07', name: 'Blazer sastrero', cat: 'Abrigos', cash: 48600, card: 55900, v: [['M', 'Verde', 3], ['L', 'Verde', 1], ['M', 'Arena', 4], ['L', 'Arena', 2]] },
  { code: 'CB-05-01', name: 'Top de brillos', cat: 'Tops', cash: 19900, card: 22900, v: [['Único', '', 7]] },
  { code: 'CB-06-03', name: 'Short de lino', cat: 'Shorts', cash: 15900, card: 18300, v: [['S', '', 0], ['M', '', 0], ['L', '', 0]] },
  { code: 'CB-02-15', name: 'Musculosa básica', cat: 'Remeras', cash: 9800, card: 11300, promo: 7900, v: [['S', '', 9], ['M', '', 12], ['L', '', 4], ['XL', '', 2, false]] },
  { code: 'CB-01-09', name: 'Vestido midi satén', cat: 'Vestidos', cash: 52900, card: 60800, v: [['S', 'Champagne', 1], ['M', 'Champagne', 3], ['S', 'Negro', 2]] },
  { code: 'CB-07-02', name: 'Cárdigan de hilo', cat: 'Abrigos', cash: 34500, card: 39700, v: [['Único', 'Crudo', 6], ['Único', 'Gris', 0]] },
  { code: 'CB-03-05', name: 'Jean wide leg', cat: 'Jeans', cash: 44900, card: 51600, v: [['36', '', 3], ['38', '', 5], ['40', '', 2], ['42', '', 4], ['44', '', 1]] },
  { code: 'CB-08-01', name: 'Pollera plisada', cat: 'Polleras', cash: 27900, card: 32100, inactive: true, v: [['S', '', 0], ['M', '', 1]] },
]
const SIZE_ORDER = ['S', 'M', 'L', 'XL', '36', '38', '40', '42', '44', 'Único']
const PRODUCTS = RAW.map((p) => ({
  ...p,
  variants: p.v
    .map(([size, color, stock, active = true]) => ({ size, color, stock, active, status: !active ? 'OK' : stock === 0 ? 'OUT' : stock <= THRESHOLD ? 'LOW' : 'OK' }))
    .sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size)),
}))
const CATS = [...new Set(PRODUCTS.map((p) => p.cat))].sort()
const COLORS = [...new Set(PRODUCTS.flatMap((p) => p.variants.map((v) => v.color)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))

const P = {
  inicio: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>',
  venta: '<path d="M3.5 12.2 11.8 4h7.7v7.7l-8.3 8.3a1 1 0 0 1-1.4 0l-6.3-6.4a1 1 0 0 1 0-1.4Z"/><circle cx="15.6" cy="7.9" r="1.4"/>',
  stock: '<path d="M12 7.2a1.9 1.9 0 1 1 1.9-1.9c0 1.2-1.9 1.4-1.9 2.6"/><path d="m12 7.9-8.2 6.3c-.9.7-.4 1.8.7 1.8h15c1.1 0 1.6-1.1.7-1.8L12 7.9"/>',
  mercaderia: '<path d="M4 8.5 12 4.5l8 4v8l-8 4-8-4Z"/><path d="m4 8.5 8 4 8-4M12 12.5v8"/>',
  ventas: '<path d="M6 3.5h12v17l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 19Z"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/>',
  mes: '<path d="M4.5 19.5h15"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
  usuarias: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14.3c1.6.7 2.6 2.4 3 4.7"/>',
  config: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  puntos: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  usuario: '<circle cx="12" cy="9" r="3.4"/><path d="M5.5 19.5c1-3.3 3.5-5 6.5-5s5.5 1.7 6.5 5"/>',
  bajar: '<path d="m7 10 5 5 5-5"/>',
  lupa: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  descargar: '<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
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
const CURRENT = 'stock'

/* ---------- filtros (lo mismo que manda la app a GET /products) ---------- */
function filtered() {
  const owner = state.role === 'OWNER'
  const q = state.q.trim().toLowerCase()
  return PRODUCTS.filter((p) => owner && state.inactive ? true : !p.inactive)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
    .filter((p) => !state.cat || p.cat === state.cat)
    .map((p) => {
      let v = p.variants
      if (state.size) v = v.filter((x) => x.size === state.size)
      if (state.color === '__none') v = v.filter((x) => x.color === '')
      else if (state.color) v = v.filter((x) => x.color === state.color)
      if (state.status) v = v.filter((x) => x.active && x.status === state.status)
      return { ...p, variants: v }
    })
    .filter((p) => p.variants.length > 0)
}
const anyFilter = () => state.q || state.cat || state.size || state.color || state.status

/* ---------- tablita de talles (SizeGrid.tsx) ---------- */
function sizeGrid(variants) {
  const sizes = [...new Set(variants.map((v) => v.size))]
  const withColor = variants.some((v) => v.color !== '')
  const colors = withColor ? [...new Set(variants.map((v) => v.color))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'es'))) : ['']
  const head = `<tr>${withColor ? '<th scope="col" class="c-color">Color</th>' : ''}${sizes.map((s) => `<th scope="col">${esc(s)}</th>`).join('')}<th scope="col" class="c-total">Total</th></tr>`
  const rows = colors.map((c) => {
    const row = variants.filter((v) => v.color === c)
    const total = row.filter((v) => v.active).reduce((a, v) => a + v.stock, 0)
    const cells = sizes.map((s) => {
      const v = row.find((x) => x.size === s)
      if (!v) return '<td><span class="none" title="No existe">—</span></td>'
      if (!v.active) return `<td><s class="off" title="Dado de baja">${v.stock}<span class="sr"> (dado de baja)</span></s></td>`
      const txt = v.status === 'LOW' ? 'poco stock' : v.status === 'OUT' ? 'agotado' : ''
      return `<td><span class="q ${v.status.toLowerCase()}"${txt ? ` title="${txt}"` : ''}>${v.stock}${txt ? `<span class="sr"> (${txt})</span>` : ''}</span></td>`
    }).join('')
    return `<tr>${withColor ? `<th scope="row" class="c-color">${esc(c || 'Sin color')}</th>` : ''}${cells}<td class="c-total"><b>${total}</b></td></tr>`
  }).join('')
  return `<div class="sg-wrap"><table class="sg"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`
}

const nameCell = (p) => `<div class="p-name">${esc(p.name)}</div><div class="p-meta">${esc(p.code)} · ${esc(p.cat)}</div>${p.inactive ? '<span class="pill-off">Dada de baja</span>' : ''}`
function priceCell(p, compact) {
  return `<div class="pr-main">${p.promo ? '<span class="pill-promo">Promo</span>' : ''}<b class="num">${money(p.promo ?? p.cash)}</b></div>
  <div class="pr-sub num">${p.promo && !compact ? `<s>${money(p.cash)}</s> · ` : ''}Tarjeta ${money(p.card)}</div>`
}
const editBtn = () => '<a class="btn-edit" href="#" role="button">Editar</a>'

function filters() {
  const owner = state.role === 'OWNER'
  const sel = (key, label, opts, all) => `<label class="cap sel${state[key] ? ' on' : ''}"><span class="sr">${label}</span><select data-f="${key}" aria-label="${label}"><option value="">${state.device === 'celu' ? label : all}</option>${opts.map(([v, t]) => `<option value="${esc(v)}"${state[key] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${icon('bajar')}</label>`
  return `<div class="filters">
    <label class="cap search${state.q ? ' on' : ''}">${icon('lupa')}<span class="sr">Buscar</span><input type="search" data-f="q" placeholder="Buscá por nombre o código" value="${esc(state.q)}"></label>
    ${sel('cat', 'Categoría', CATS.map((c) => [c, c]), 'Todas las categorías')}
    ${sel('size', 'Talle', SIZE_ORDER.map((s) => [s, s]), 'Todos los talles')}
    ${sel('color', 'Color', [...COLORS.map((c) => [c, c]), ['__none', 'Sin color']], 'Todos los colores')}
    ${sel('status', 'Estado', [['LOW', 'Poco stock'], ['OUT', 'Agotado']], 'Todo el stock')}
    ${owner ? `<label class="cap check${state.inactive ? ' on' : ''}"><input type="checkbox" data-f="inactive"${state.inactive ? ' checked' : ''}><span>Mostrar dadas de baja</span></label>` : ''}
  </div>`
}

function body(items) {
  const owner = state.role === 'OWNER'
  if (state.view === 'loading') return `<p class="status-line" role="status">Cargando…</p><div class="skel" aria-hidden="true">${'<div class="sk-row"><i></i><i></i><i></i></div>'.repeat(5)}</div>`
  if (state.view === 'error') return `<p class="alert" role="alert">No hay conexión con el servidor.</p>`
  if (state.view === 'empty' || items.length === 0) return `<div class="empty glass-data"><p>No hay productos con esos filtros.</p></div>`
  const shown = state.more ? items : items.slice(0, 8)
  const count = anyFilter() ? items.length : TOTAL
  const table = `<table class="grid">
      <thead><tr><th scope="col" class="w-name">Prenda</th><th scope="col">Stock por talle</th><th scope="col" class="w-price">Precio</th>${owner ? '<th scope="col" class="w-act"><span class="sr">Acciones</span></th>' : ''}</tr></thead>
      <tbody>${shown.map((p, i) => `<tr class="row${p.inactive ? ' is-off' : ''}" style="--i:${i}"><th scope="row">${nameCell(p)}</th><td>${sizeGrid(p.variants)}</td><td class="r">${priceCell(p)}</td>${owner ? `<td class="r">${editBtn()}</td>` : ''}</tr>`).join('')}</tbody>
    </table>
    <ul class="cards">${shown.map((p, i) => `<li class="card glass-data${p.inactive ? ' is-off' : ''}" style="--i:${i}"><div class="c-top"><div>${nameCell(p)}</div><div class="r">${priceCell(p, true)}</div></div>${sizeGrid(p.variants)}${owner ? `<div class="r">${editBtn()}</div>` : ''}</li>`).join('')}</ul>`
  const foot = `<div class="foot">
      <div class="legend"><span><span class="q low">${THRESHOLD}</span>Quedan ${THRESHOLD} o menos</span><span><span class="q out">0</span>Agotado</span></div>
      <span class="shown">Mostrando 1 a ${shown.length} de ${count}</span>
      ${!state.more && items.length > 8 ? '<button class="btn-ghost" data-more-items>Ver más</button>' : ''}
    </div>`
  return table + foot
}


/* ---------- íconos que faltaban ---------- */
Object.assign(P, {
  volver: '<path d="M15 6 9 12l6 6"/>',
  carrito: '<path d="M3.5 5h2.2l2 10.5h10.6l1.9-7.5H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',
  ojo: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
})

/* ---------- datos ficticios ---------- */
const METHOD_LABEL = { CASH: 'Efectivo', TRANSFER: 'Transferencia', QR: 'QR', DEBIT: 'Débito', CREDIT: 'Crédito' }
const METHODS = ['CASH', 'TRANSFER', 'QR', 'DEBIT', 'CREDIT']
const SALES = [
  { id: 1047, h: '17:42', seller: 'Zoe', n: 1, methods: ['CASH'], total: 32500, items: [[1, 'Vestido lino', 'CB-01-04', 'M', '', 32500]], pays: [['CASH', null, 32500]] },
  { id: 1046, h: '17:05', seller: 'Angy', n: 2, methods: ['TRANSFER'], total: 27800, items: [[2, 'Remera rib', 'CB-02-11', 'S', 'Blanco', 13900]], pays: [['TRANSFER', null, 27800]] },
  { id: 1045, h: '16:31', seller: 'Zoe', n: 1, methods: ['CREDIT'], total: 48200, items: [[1, 'Jean mom tiro alto', 'CB-03-02', '40', 'Celeste', 48200]], pays: [['CREDIT', 3, 48200]] },
  { id: 1044, h: '15:58', seller: 'María', n: 1, methods: ['DEBIT'], total: 48600, channel: 'CORDOBA', note: 'Envío por correo, ya pagó', items: [[1, 'Blazer sastrero', 'CB-04-07', 'M', 'Verde', 48600]], pays: [['DEBIT', null, 48600]] },
  { id: 1043, h: '13:20', seller: 'Zoe', n: 1, methods: ['QR'], total: 19900, items: [[1, 'Top de brillos', 'CB-05-01', 'Único', '', 19900]], pays: [['QR', null, 19900]] },
  { id: 1042, h: '11:47', seller: 'Angy', n: 1, methods: ['CASH'], total: 9800, voided: true, items: [[1, 'Musculosa básica', 'CB-02-15', 'L', '', 9800]], pays: [['CASH', null, 9800]], voidInfo: ['21/12 12:05', 'María', 'Cambio de talle'] },
  { id: 1041, h: '10:22', seller: 'Zoe', n: 2, methods: ['CASH', 'TRANSFER'], total: 15900, items: [[1, 'Short de lino', 'CB-06-03', 'M', '', 15900]], pays: [['CASH', null, 10000], ['TRANSFER', null, 5900]] },
]
const MOVES = [
  ['21/12 17:42', 'Vestido lino', 'M', -1, 'SALE', 'Zoe', null, 1047],
  ['21/12 17:05', 'Remera rib', 'S · Blanco', -2, 'SALE', 'Angy', null, 1046],
  ['21/12 15:58', 'Blazer sastrero', 'M · Verde', -1, 'SALE_C', 'María', null, 1044],
  ['21/12 12:05', 'Musculosa básica', 'L', 1, 'SALE_VOID', 'María', 'Cambio de talle', 1042],
  ['21/12 10:10', 'Jean wide leg', '38', 4, 'RESTOCK', 'María', 'Compra a proveedor'],
  ['21/12 10:10', 'Jean wide leg', '40', 3, 'RESTOCK', 'María', 'Compra a proveedor'],
  ['20/12 19:30', 'Top de brillos', 'Único', -1, 'ADJUSTMENT', 'María', 'Ajuste por conteo'],
  ['15/12 09:00', 'Cárdigan de hilo', 'Único · Crudo', 6, 'INITIAL_LOAD', 'María', 'Planilla del local'],
]
const MOVE_LABEL = { SALE: 'Venta', SALE_C: 'Venta · Córdoba', SALE_VOID: 'Anulación', RESTOCK: 'Ingreso', ADJUSTMENT: 'Ajuste', INITIAL_LOAD: 'Carga inicial' }
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const MONTH_TOTALS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2418000]
const PEOPLE = [
  { name: 'María', user: 'maria', role: 'Jefa', me: true },
  { name: 'Zoe', user: 'zoe', role: 'Empleada' },
  { name: 'Angy', user: 'angy', role: 'Empleada' },
  { name: 'Luz', user: 'luz', role: 'Empleada', off: true },
]

/* ---------- piezas comunes ---------- */
const owner = () => state.role === 'OWNER'
const head = (title, sub, actions = '') => `<div class="head"><div><h1>${title}</h1>${sub ? `<p class="count">${sub}</p>` : ''}</div>${actions}</div>`
const fld = (label, control, cls = '') => `<label class="fld ${cls}"><span>${label}</span>${control}</label>`
const inp = (value = '', attrs = '') => `<input class="inp" value="${esc(value)}" ${attrs}>`
const sel = (opts, value = '', attrs = '') => `<span class="selw"><select class="inp" ${attrs}>${opts.map((o) => { const [v, t, d] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === value ? ' selected' : ''}${d ? ' disabled' : ''}>${esc(t)}</option>` }).join('')}</select>${icon('bajar')}</span>`
const opt = (label, on, attrs = '') => `<button type="button" class="opt" aria-pressed="${on}" ${attrs}>${label}</button>`
const notice = () => (state.notice ? `<p class="notice" role="status">${icon('check')}<span>${esc(state.notice)}</span></p>` : '')
const loadingOrError = () => state.view === 'loading' ? `<p class="status-line" role="status">Cargando…</p><div class="skel" aria-hidden="true">${'<div class="sk-row"><i></i><i></i><i></i></div>'.repeat(4)}</div>` : state.view === 'error' ? '<p class="alert" role="alert">No hay conexión con el servidor.</p>' : ''
const bars = (rows) => `<ul class="bars">${rows.map(([l, a, max]) => `<li><span>${l}</span><span class="bar" aria-hidden="true"><i style="width:${max ? (a / max) * 100 : 0}%"></i></span><b class="num">${money(a)}</b></li>`).join('')}</ul>`

/* ---------- Ingresar ---------- */
function screenLogin() {
  return `<div class="bg" aria-hidden="true"><img src="fondo-boutique.webp" alt=""></div>
  <div class="scroller login">
    <form class="login-card" onsubmit="return false">
      <h1 class="login-logo"><span class="sr">Chicas Bonitas</span><span class="logo-mask" aria-hidden="true"></span><small>Stock y ventas</small></h1>
      ${fld('Usuario', inp('', 'autocomplete="username" autocapitalize="none"'))}
      ${fld('Contraseña', `<span class="passw">${inp('', `type="${state.showPass ? 'text' : 'password'}" autocomplete="current-password"`)}<button type="button" class="eye" data-act="pass" aria-label="${state.showPass ? 'Ocultar' : 'Mostrar'} contraseña">${icon('ojo')}</button></span>`)}
      ${state.view === 'error' ? '<p class="err" role="alert">Usuario o contraseña incorrectos.</p>' : ''}
      <button class="btn-amber wide" data-go="inicio">${state.view === 'loading' ? 'Ingresando…' : 'Ingresar'}</button>
    </form>
    <p class="fict">Datos ficticios</p>
  </div>`
}

/* ---------- Nueva venta ---------- */
const PICKABLE = () => PRODUCTS.filter((p) => !p.inactive)
function cartLines() { return state.cart ?? [{ p: PRODUCTS[0], v: PRODUCTS[0].variants[1], q: 1 }, { p: PRODUCTS[6], v: PRODUCTS[6].variants[0], q: 2 }] }
function unit(line) { return state.method === 'CREDIT' ? line.p.card : line.p.promo ?? line.p.cash }
function screenSale() {
  const cart = cartLines()
  const total = cart.reduce((a, l) => a + unit(l) * l.q, 0)
  const q = state.saleQ.trim().toLowerCase()
  const results = q ? PICKABLE().filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)) : []
  const picked = state.picked != null ? PRODUCTS[state.picked] : null
  const vs = picked ? picked.variants.filter((v) => v.active) : []
  const first = vs.find((v) => v.stock > 0)
  const vlabel = (v) => (v.color ? `${v.size} · ${v.color}` : v.size)
  const left = `<div class="sub">
      <div class="row-gap"><span class="muted" id="ch">¿Dónde se vendió?</span><div class="opts" role="group" aria-labelledby="ch">${opt('En el local', state.channel === 'STORE', 'data-act="ch:STORE"')}${opt('Córdoba', state.channel === 'CORDOBA', 'data-act="ch:CORDOBA"')}</div></div>
      ${state.channel === 'CORDOBA' ? `${inp('', 'placeholder="Nota: clienta, envío, etc." aria-label="Nota" maxlength="200"')}<p class="hint">Las ventas de Córdoba salen del mismo stock y quedan marcadas para verlas aparte. Se cargan cuando la jefa avisa que la clienta ya pagó.</p>` : ''}
      ${fld('Prenda', `<span class="searchw">${icon('lupa')}<input class="inp" type="search" data-f="saleQ" placeholder="Buscá por nombre o código" value="${esc(state.saleQ)}"></span>`)}
      ${q && !picked ? (results.length ? `<ul class="results">${results.map((p) => `<li><button type="button" data-act="pick:${PRODUCTS.indexOf(p)}"><span><b>${esc(p.name)}</b><small>${esc(p.code)}${p.variants.every((v) => v.stock === 0) ? ' · Agotada' : ''}</small></span><span class="num">${p.promo ? `${money(p.promo)} <small>(promo)</small>` : money(p.cash)}</span></button></li>`).join('')}</ul>` : '<p class="hint">No hay prendas con ese nombre o código.</p>') : ''}
      ${picked ? `<div class="picked">
        <div class="picked-top"><div><b>${esc(picked.name)}</b><small>${esc(picked.code)} · ${picked.promo ? `${money(picked.promo)} (promo)` : money(picked.cash)}</small></div><button type="button" class="link" data-act="unpick">Cambiar</button></div>
        <div class="picked-row">${fld('Talle', sel(vs.map((v) => [vlabel(v), `${vlabel(v)} (${v.stock})`, v.stock === 0]), first ? vlabel(first) : ''), 'grow')}${fld('Cantidad', inp('1', 'type="number" inputmode="numeric" min="1"'), 'qty')}<button type="button" class="btn-ghost" data-act="add">Agregar</button></div>
        <p class="hint">${first ? `Quedan ${first.stock} en talle ${vlabel(first)}.` : 'Esta prenda está agotada en todos los talles.'}</p>
      </div>` : ''}
      <h2>Carrito</h2>
      ${cart.length ? `<ul class="lines">${cart.map((l, i) => `<li><div><p>${l.q} × ${esc(l.p.name)}</p><small>Talle ${vlabel(l.v)} · ${money(unit(l))} c/u${l.p.promo && state.method !== 'CREDIT' ? ' (promo)' : ''}</small></div><button type="button" class="link" data-act="rm:${i}" aria-label="Quitar ${esc(l.p.name)}">Quitar</button></li>`).join('')}</ul>` : '<p class="empty-in">Todavía no agregaste prendas.</p>'}
    </div>`
  const credit = state.method === 'CREDIT'
  const right = `<div class="sub pay">
      <h2>Forma de pago</h2>
      ${!state.mixed ? `<div class="opts grid3">${METHODS.map((m) => opt(METHOD_LABEL[m], state.method === m, `data-act="m:${m}"`)).join('')}</div>
      ${credit ? `<p class="lbl" id="cu">Cuotas</p><div class="opts grid3" role="group" aria-labelledby="cu">${[1, 3, 6].map((n) => opt(n === 1 ? '1 cuota' : `${n} cuotas`, state.inst === n, `data-act="i:${n}"`)).join('')}</div>` : ''}
      <button type="button" class="btn-ghost" data-act="mixed">Agregar otro medio</button>` : `
      ${[['CASH', '10.000'], ['TRANSFER', '']].map(([m, a], i) => `<div class="payrow">${fld('Medio', sel(METHODS.map((x) => [x, METHOD_LABEL[x]]), m), 'grow')}${fld('Monto', inp(a, 'inputmode="decimal"'), 'grow')}<div class="payrow-act"><button type="button" class="btn-ghost">Lo que falta</button><button type="button" class="link" ${i === 1 ? 'data-act="single"' : ''}>Quitar</button></div></div>`).join('')}`}
      <div class="summary" aria-live="polite">
        ${!cart.length ? '<p class="muted">El total aparece cuando agregás prendas.</p>' : state.view === 'error' ? '<p class="alert" role="alert">No hay conexión con el servidor.</p>' : state.view === 'loading' ? '<p class="muted">Calculando…</p>' : `
        ${state.mixed ? `<p class="line"><span>Falta cobrar</span><span class="num">${money(total - 10000)}</span></p>` : `<p class="line"><span>${credit ? `Crédito en ${state.inst === 1 ? '1 cuota' : state.inst + ' cuotas'}` : METHOD_LABEL[state.method]}</span><span class="num">${money(credit ? total / state.inst : total)}</span></p>`}
        <p class="line total"><span>Total</span><span class="num">${money(total)}</span></p>`}
      </div>
      <button class="btn-amber wide" data-act="confirm" ${!cart.length || state.mixed ? 'disabled' : ''}>Confirmar venta</button>
    </div>`
  return head('Nueva venta', 'Elegí la prenda y el talle, sumala al carrito y cobrá.') + notice() + `<div class="two">${left}${right}</div>`
}

/* ---------- Ventas ---------- */
function screenSales() {
  const shown = state.view === 'empty' ? [] : SALES
  const done = SALES.filter((s) => !s.voided)
  const sum = (m) => done.reduce((a, s) => a + s.pays.filter((p) => p[0] === m).reduce((b, p) => b + p[2], 0), 0)
  const max = Math.max(...METHODS.map(sum))
  const cor = done.filter((s) => s.channel === 'CORDOBA')
  const vo = SALES.filter((s) => s.voided)
  const filters = `<div class="filters labeled">
      ${fld('Desde', inp('2026-12-21', 'type="date"'))}${fld('Hasta', inp('2026-12-21', 'type="date"'))}
      ${owner() ? fld('Vendedora', sel([['', 'Todas'], 'María', 'Zoe', 'Angy'])) : ''}
      ${fld('Medio de pago', sel([['', 'Todos los medios'], ...METHODS.map((m) => [m, METHOD_LABEL[m]])]))}
      ${fld('Origen', sel([['', 'Local y Córdoba'], ['STORE', 'Local'], ['CORDOBA', 'Córdoba']]))}
      ${fld('Estado', sel([['', 'Todas'], ['COMPLETED', 'Completadas'], ['VOIDED', 'Anuladas']]))}
    </div>`
  const summary = `<div class="sub day">
      <h2>Por forma de pago</h2>
      <div class="kpis-in"><p><b class="num">${money(done.reduce((a, s) => a + s.total, 0))}</b>cobrado hoy</p><p><b class="num">${done.length}</b>ventas</p></div>
      ${bars(METHODS.map((m) => [METHOD_LABEL[m], sum(m), max]))}
      <div class="dash"><p>Córdoba: ${money(cor.reduce((a, s) => a + s.total, 0))} (${cor.length === 1 ? '1 venta' : cor.length + ' ventas'})</p><p class="muted">Anuladas: ${vo.length} (${money(vo.reduce((a, s) => a + s.total, 0))}), no suman</p></div>
    </div>`
  const tag = (s) => `${s.channel === 'CORDOBA' ? '<span class="tag">Córdoba</span>' : ''}${s.voided ? '<span class="tag">Anulada</span>' : ''}`
  const pays = (s) => s.methods.map((m) => METHOD_LABEL[m]).join(' + ')
  const list = state.view !== 'ok' && state.view !== 'empty' ? loadingOrError() : !shown.length ? '<div class="empty glass-data"><p>Todavía no hay ventas hoy. Cargá una en Nueva venta.</p></div>' : `
    <table class="grid flat"><thead><tr><th scope="col">Hora</th><th scope="col">Vendedora</th><th scope="col">Detalle</th><th scope="col">Pago</th><th scope="col" class="r">Total</th></tr></thead>
    <tbody>${shown.map((s, i) => `<tr class="row" style="--i:${i}"><td><a href="#" class="a" data-act="sale:${s.id}">${s.h}</a></td><td>${s.seller}</td><td>${s.n === 1 ? '1 prenda' : s.n + ' prendas'}${tag(s)}</td><td>${pays(s)}</td><td class="r num ${s.voided ? 'struck' : ''}">${money(s.total)}</td></tr>`).join('')}</tbody></table>
    <ul class="cards">${shown.map((s, i) => `<li style="--i:${i}"><a href="#" class="card glass-data link-card" data-act="sale:${s.id}"><div><b>${s.h} · ${s.seller}</b><small>${s.n === 1 ? '1 prenda' : s.n + ' prendas'}${tag(s)} · ${pays(s)}</small></div><span class="num ${s.voided ? 'struck' : ''}">${money(s.total)}</span></a></li>`).join('')}</ul>
    <div class="foot"><span>Mostrando ${shown.length} de ${shown.length}</span></div>`
  const actions = owner() ? '<div class="actions col"><button class="btn-ghost">' + icon('descargar') + 'Exportar ventas</button><small class="muted">Baja todas las ventas de esas fechas</small></div>' : ''
  return head('Ventas de hoy', '', actions) + notice() + filters + `<div class="sales-wrap">${state.view === 'ok' ? summary : ''}<div class="sales-list">${list}</div></div>`
}

function screenSale1() {
  const s = SALES.find((x) => x.id === state.sale) ?? SALES[0]
  const mixed = s.pays.length > 1
  return `<a href="#" class="back" data-go="ventas">${icon('volver')}Volver a las ventas</a>` + head(`Venta #${s.id}`, `21/12/2026 ${s.h} · Vendió ${s.seller}`) +
    `${s.channel === 'CORDOBA' ? `<p class="strong">Venta de Córdoba</p>${s.note ? `<p>Nota: ${esc(s.note)}</p>` : ''}` : ''}
    ${s.voided ? `<div class="sub voided"><b>Venta anulada</b><small>${s.voidInfo[0]} · Anuló ${s.voidInfo[1]}</small><small>Motivo: ${s.voidInfo[2]}</small></div>` : ''}
    <div class="sub detail">
      <h2>Prendas</h2>
      <ul class="lines">${s.items.map(([q, n, c, sz, col, u]) => `<li><div><p>${q} × ${esc(n)}</p><small>${c} · Talle ${sz}${col ? ' · ' + col : ''} · ${money(u)} c/u</small></div><span class="num">${money(q * u)}</span></li>`).join('')}</ul>
      <h2>Pago</h2>
      <ul class="pays">${s.pays.map(([m, n, a]) => `<li><span>${n ? `Crédito en ${n} cuotas` : METHOD_LABEL[m]}</span><span class="num">${money(mixed || !n ? a : a / n)}</span></li>`).join('')}</ul>
      <p class="line total"><span>Total</span><span class="num ${s.voided ? 'struck' : ''}">${money(s.total)}</span></p>
    </div>
    ${owner() && !s.voided ? '<button class="btn-ghost" data-act="void">Anular venta</button>' : ''}`
}

/* ---------- Mercadería ---------- */
function screenMoves() {
  const items = state.view === 'empty' ? [] : MOVES
  const filters = `<div class="sub"><div class="filters labeled two-col">
      ${fld('Prenda', `<span class="searchw">${icon('lupa')}<input class="inp" type="search" placeholder="Todas las prendas: buscá por nombre o código"></span>`, 'span2')}
      ${fld('Origen', sel([['', 'Local y Córdoba'], ['STORE', 'Solo el local'], ['CORDOBA', 'Solo Córdoba']]))}
      ${fld('Tipo de movimiento', sel([['', 'Todos los movimientos'], 'Ingreso', 'Ajuste', 'Venta', 'Anulación', 'Carga inicial']))}
      ${fld('Desde', inp('', 'type="date"'))}${fld('Hasta', inp('', 'type="date"'))}
    </div></div>`
  const q = (n) => `<b class="num ${n > 0 ? 'up' : 'down'}">${n > 0 ? '+' + n : '−' + Math.abs(n)}</b>`
  const mv = (m) => (m[7] ? `<a href="#" class="a" data-act="sale:${m[7]}">${MOVE_LABEL[m[4]]}</a>` : MOVE_LABEL[m[4]])
  const table = state.view === 'loading' || state.view === 'error' ? loadingOrError() : !items.length ? '<div class="empty glass-data"><p>No hay movimientos con esos filtros.</p></div>' : `
    <table class="grid flat"><thead><tr><th scope="col">Fecha</th><th scope="col">Prenda</th><th scope="col">Movimiento</th><th scope="col" class="r">Cant.</th><th scope="col">Quién</th><th scope="col">Motivo</th></tr></thead>
    <tbody>${items.map((m, i) => `<tr class="row" style="--i:${i}"><td class="nowrap">${m[0]}</td><td>${m[1]} <small class="muted">(${m[2]})</small></td><td>${mv(m)}</td><td class="r">${q(m[3])}</td><td>${m[5]}</td><td>${m[6] ?? '—'}</td></tr>`).join('')}</tbody></table>
    <ul class="cards">${items.map((m, i) => `<li class="card glass-data" style="--i:${i}"><div class="c-top"><div><p>${m[1]} <small class="muted">(${m[2]})</small></p><small class="muted">${mv(m)} · ${m[5]} · ${m[0]}</small><small class="muted">${m[6] ?? '—'}</small></div>${q(m[3])}</div></li>`).join('')}</ul>
    <div class="foot"><span>Mostrando ${items.length} de 1.203</span><button class="btn-ghost">Ver más</button></div>`
  const form = owner() ? `<div class="sub form">
      <h2>Cargar mercadería o ajustar</h2>
      ${notice()}
      ${fld('Movimiento', sel(['Ingreso de mercadería (suma)', 'Ajuste por conteo (resta)', 'Ajuste por conteo (suma)']))}
      ${fld('Prenda', `<span class="searchw">${icon('lupa')}<input class="inp" type="search" value="Jean wide leg" placeholder="Buscá por nombre o código"></span>`)}
      <div class="picked-row">${fld('Talle', sel(['38 (quedan 5)', '40 (quedan 2)', '42 (quedan 4)']), 'grow')}${fld('Cantidad', inp('4', 'type="number" min="1"'), 'qty')}<button type="button" class="btn-ghost">Sumar a la lista</button></div>
      <ul class="lines boxed"><li><span>Jean wide leg (38): <b>+4</b></span><button type="button" class="link">Quitar</button></li><li><span>Jean wide leg (40): <b>+3</b></span><button type="button" class="link">Quitar</button></li></ul>
      ${fld('Motivo', inp('Compra a proveedor', 'placeholder="Ej.: compra a proveedor" maxlength="200"'))}
      <button class="btn-amber wide" data-act="savemove">Guardar movimiento</button>
    </div>` : `<div class="sub form"><h2>Cargar mercadería</h2><p class="notice plain"><span><b>Solo la jefa</b> carga ingresos y ajustes. Las empleadas ven el historial; sus ventas y señas se anotan solas.</span></p></div>`
  return head('Mercadería', 'Cada vez que el stock cambia queda anotado: ingresos de mercadería, ventas, señas, devoluciones y ajustes, con fecha, quién lo hizo y por qué. Así se sabe siempre por qué una prenda tiene el número que tiene.') +
    `<div class="moves ${owner() ? 'is-owner' : ''}"><div class="moves-main">${filters}${table}</div><aside class="moves-side">${form}</aside></div>`
}

/* ---------- Prenda (editar y nueva) ---------- */
function productFields(p, editing) {
  return `<div class="frow">${fld('Código', inp(p ? p.code : '', 'placeholder="CB112-01" autocapitalize="characters"'), 'grow')}${fld('Nombre', inp(p ? p.name : '', 'placeholder="Ej.: Vestido lino blanco"'), 'grow2')}</div>
    ${fld('Categoría', sel([['', 'Elegí una categoría'], ...CATS], p ? p.cat : ''))}
    <div class="frow">${fld('Costo', inp(p ? '18.000' : '', 'inputmode="decimal"'), 'grow')}${fld('Efectivo', inp(p ? p.cash.toLocaleString('es-AR') : '', 'inputmode="decimal"'), 'grow')}${fld('Promo (opcional)', inp(p && p.promo ? p.promo.toLocaleString('es-AR') : '', 'placeholder="Sin promo" inputmode="decimal"'), 'grow')}</div>
    <div class="frow">${fld('Recargo tarjeta (%)', inp(p ? '15' : '', `${editing ? '' : 'placeholder="Vacío = el del local"'} inputmode="decimal"`), 'grow')}${fld('Precio tarjeta (opcional)', inp(p ? p.card.toLocaleString('es-AR') : '', 'inputmode="decimal"') + (editing ? '' : '<small class="hint">Si lo dejás vacío, se calcula solo</small>'), 'grow')}</div>`
}
function screenProduct() {
  const p = PRODUCTS[2]
  const vrow = (v) => { const st = v.status === 'LOW' ? 'poco stock' : v.status === 'OUT' ? 'agotado' : ''; return `<li class="${v.active ? '' : 'dim'}"><div><b>${v.size}</b>${v.color ? ` · ${v.color}` : ''}<small>${v.stock} en stock${st ? ` · <span class="q ${v.status.toLowerCase()}">${st}</span>` : ''}</small></div>${v.active && v.stock === 0 ? '<button type="button" class="link">Dar de baja</button>' : ''}</li>` }
  return head(esc(p.name), `${p.code} · ${p.cat}`) + notice() + `<div class="prod">
    <form class="sub form" onsubmit="return false">${productFields(p, true)}<div class="btns"><button class="btn-amber" data-act="saveprod">Guardar cambios</button></div></form>
    <div class="prod-side">
      <div class="sub form"><h2>Talles</h2><ul class="vlist">${p.variants.map(vrow).join('')}</ul>
        <h3>Agregar talle</h3><div class="picked-row">${fld('Talle', sel(['36', '38', '40', '42', '44']), 'grow')}${fld('Color (opcional)', inp(''), 'grow')}${fld('Cantidad', inp('', 'inputmode="numeric"'), 'qty')}<button type="button" class="btn-amber">Agregar</button></div></div>
      <div class="btns"><button class="btn-ghost" data-act="history">Ver historial de precios</button><button class="btn-ghost danger" data-act="deactivate">Dar de baja la prenda</button></div>
    </div></div>`
}
function screenNewProduct() {
  const rows = Array.from({ length: state.newRows }, (_, i) => `<div class="vrow">${fld('Talle', sel(['S', 'M', 'L', 'XL', '36', '38', '40', 'Único'], ['S', 'M', 'L'][i] ?? 'S'))}${fld('Color (opcional)', inp(''), 'grow')}${fld('Cantidad', inp(String([3, 4, 2][i] ?? ''), 'inputmode="numeric"'), 'qty')}<button type="button" class="link" data-act="rmrow">Quitar</button></div>`).join('')
  return head('Prenda nueva', '') + `<form class="sub form narrow" onsubmit="return false">${productFields(null, false)}
    <fieldset class="vset"><legend>Talles</legend>${rows}<button type="button" class="btn-ghost" data-act="addrow">+ Agregar talle</button></fieldset>
    <div class="btns"><button class="btn-amber" data-go="prenda">Guardar prenda</button><button type="button" class="btn-ghost" data-go="stock">Cancelar</button></div></form>`
}

/* ---------- Ventas por mes ---------- */
function screenMonth() {
  const m = state.month
  const max = Math.max(1, ...MONTH_TOTALS)
  const total = MONTH_TOTALS[m]
  const by = { CASH: 812000, TRANSFER: 655000, QR: 198000, DEBIT: 402000, CREDIT: 351000 }
  const k = total ? by : { CASH: 0, TRANSFER: 0, QR: 0, DEBIT: 0, CREDIT: 0 }
  const kmax = Math.max(...Object.values(k))
  const short = (n) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M` : n ? `$${Math.round(n / 1000)} mil` : '$0')
  const body = state.view === 'loading' || state.view === 'error' ? loadingOrError() : `
    <div class="sub chart"><div class="months">${MONTH_TOTALS.map((t, i) => `<button type="button" data-act="month:${i}" aria-pressed="${i === m}" aria-label="${MONTHS[i]}: ${money(t)}"><span class="col" style="height:${Math.max(4, (t / max) * 85)}%"><em>${short(t)}</em></span><small>${MONTHS[i].slice(0, 3)}</small></button>`).join('')}</div></div>
    <div class="kpis">${[[`Vendido en ${MONTHS[m].toLowerCase()}`, money(total)], ['Ventas', total ? '164' : '0'], ['Ticket promedio', total ? money(14744) : '—'], ['Contra el mes anterior', total ? '<span class="up">+18%</span>' : '—']].map(([t, v]) => `<div class="sub kpi"><p>${t}</p><b class="num">${v}</b></div>`).join('')}</div>
    <div class="sub"><h2>${MONTHS[m]} por forma de pago</h2>${bars(METHODS.map((x) => [METHOD_LABEL[x], k[x], kmax]))}
      <div class="dash between"><p>Ventas de Córdoba <span class="muted">(${total ? '6 ventas' : '0 ventas'})</span><small class="muted">también suman en el total</small></p><b class="num">${money(total ? 211400 : 0)}</b></div></div>`
  const pick = `<div class="actions ym">${fld('Año', sel(['2026'], '2026'))}${fld('Mes', sel(MONTHS.map((n, i) => [String(i), n]), String(m), 'data-f="month"'))}</div>`
  return head('Ventas por mes', 'Lo vendido desde la app, sin las anuladas. Tocá un mes para ver el detalle.', pick) + body
}

/* ---------- Usuarias ---------- */
function screenUsers() {
  return head('Usuarios', '') + notice() + `<div class="users">
    <ul class="ulist">${PEOPLE.map((u, i) => `<li class="sub urow ${u.off ? 'dim' : ''}" style="--i:${i}"><div class="who"><span class="avatar" aria-hidden="true">${u.name[0]}</span><div><b>${u.name}</b><small>@${u.user} · ${u.role}${u.off ? ' · dada de baja' : ''}</small></div></div>${u.me ? '' : `<div class="uact">${u.off ? '' : '<button class="link" data-act="pw">Cambiar contraseña</button>'}<button class="link">${u.off ? 'Reactivar' : 'Dar de baja'}</button></div>`}</li>`).join('')}</ul>
    <form class="sub form" onsubmit="return false"><h2>Nuevo usuario</h2>${fld('Nombre', inp('', 'placeholder="Nombre"'))}${fld('Usuario', inp('', 'placeholder="Usuario (ej.: zoe)" autocapitalize="none"'))}${fld('Contraseña', inp('', 'type="password" placeholder="Contraseña (mínimo 8)"'))}${fld('Rol', sel([['EMPLOYEE', 'Empleada'], ['OWNER', 'Jefa']]))}<button class="btn-amber wide">Crear usuario</button></form>
  </div>`
}

/* ---------- Configuración ---------- */
function screenConfig() {
  const body = state.view === 'loading' || state.view === 'error' ? loadingOrError() : `<form class="sub form narrow" onsubmit="return false">${notice()}
    ${fld('Recargo de tarjeta por defecto (%)', inp('15', 'inputmode="decimal"') + '<small class="hint">Se usa en las próximas prendas que cargues. Las que ya están no cambian.</small>', 'short')}
    ${fld('Mínimo de stock (unidades)', inp('2', 'inputmode="numeric"') + '<small class="hint">Un talle con esta cantidad o menos se marca como poco stock. Con 0, solo se marcan los agotados.</small>', 'short')}
    <div class="btns"><button class="btn-amber" data-act="saveconfig">Guardar</button></div></form>`
  return head('Configuración', '') + body
}

/* ---------- Diálogos ---------- */
function dialog() {
  if (!state.dialog) return ''
  const box = (title, desc, inner, actions) => `<div class="scrim" data-act="close"></div><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${title}</h2>${desc ? `<p class="muted">${desc}</p>` : ''}${inner}<div class="btns end">${actions}</div></div>`
  if (state.dialog === 'void') return box(`¿Anular la venta #${state.sale}?`, 'Las prendas vuelven al stock y la venta queda marcada como anulada. No se puede deshacer.', fld('Motivo', inp('', 'placeholder="Ej.: cambio de talle, error de carga" maxlength="200"')), '<button class="btn-ghost" data-act="close">Cancelar</button><button class="btn-amber" data-act="close">Anular venta</button>')
  if (state.dialog === 'history') return box('Historial de precios', 'Jean mom tiro alto', `<ol class="hist">${[['10/12/2026 11:20', '18.000', '41.900', '48.200', '36.900'], ['01/12/2026 09:00', '16.500', '38.900', '44.700', '—']].map(([d, c, e, t, p]) => `<li><b>${d}</b><dl><dt>Costo</dt><dd>$ ${c}</dd><dt>Efectivo</dt><dd>$ ${e}</dd><dt>Tarjeta</dt><dd>$ ${t}</dd><dt>Promo</dt><dd>${p === '—' ? '—' : '$ ' + p}</dd></dl></li>`).join('')}</ol>`, '<button class="btn-ghost" data-act="close">Cerrar</button>')
  if (state.dialog === 'deactivate') return box('¿Dar de baja Jean mom tiro alto?', 'Las empleadas dejan de verla. Podés reactivarla cuando quieras.', '', '<button class="btn-ghost" data-act="close">Cancelar</button><button class="btn-amber danger-solid" data-act="close">Dar de baja</button>')
  if (state.dialog === 'pw') return box('Cambiar contraseña de Zoe', 'Se va a cerrar su sesión y va a tener que ingresar con la nueva.', fld('Contraseña nueva', inp('', 'type="password" placeholder="Mínimo 8"')), '<button class="btn-ghost" data-act="close">Cancelar</button><button class="btn-amber" data-act="close">Cambiar contraseña</button>')
  return ''
}

/* ---------- Stock (aprobado) ---------- */
function screenStock() {
  const items = filtered()
  const n = state.view === 'empty' ? 0 : anyFilter() ? items.length : TOTAL
  return `<div class="head">
      <div><h1>Stock</h1>${state.view === 'ok' || state.view === 'empty' ? `<p class="count">${n === 1 ? '1 prenda' : `${n} prendas`}</p>` : ''}</div>
      ${owner() ? `<div class="actions"><button class="btn-ghost">${icon('descargar')}Exportar prendas y stock</button><button class="btn-amber" data-go="prenda-nueva">${icon('mas')}Cargar prenda nueva</button></div>` : ''}
    </div>${filters()}<div class="results">${body(items)}</div>`
}

const SCREENS = {
  stock: ['stock', screenStock], venta: ['venta', screenSale], ventas: ['ventas', screenSales], detalle: ['ventas', screenSale1],
  mercaderia: ['mercaderia', screenMoves], prenda: ['stock', screenProduct], 'prenda-nueva': ['stock', screenNewProduct],
  mes: ['mes', screenMonth], usuarias: ['usuarias', screenUsers], config: ['config', screenConfig],
}

function dock(current) {
  const items = MENU.filter((m) => m.roles.includes(state.role))
  let html = '', g = -1
  items.forEach((m) => {
    if (g !== -1 && m.g !== g) html += '<li class="sep" aria-hidden="true"></li>'
    g = m.g
    html += `<li><button data-go="${m.k}" class="d-item${m.gold ? ' gold' : ''}" ${m.k === current ? 'aria-current="page"' : ''} aria-label="${m.label}"><span class="d-tile">${icon(m.k)}</span><span class="d-label">${m.label}</span></button></li>`
  })
  const mob = owner() ? ['inicio', 'stock', 'venta', 'ventas', 'mas'] : ['inicio', 'stock', 'venta', 'mercaderia', 'ventas']
  const ml = { inicio: 'Inicio', stock: 'Stock', venta: 'Vender', ventas: 'Ventas', mercaderia: 'Mercadería', mas: 'Más' }
  const inMore = ['mercaderia', 'mes', 'usuarias', 'config'].includes(current)
  const mobile = `<ul class="m-row">${mob.map((k) => `<li><button class="m-item${k === 'venta' ? ' gold' : ''}" ${k === current || (k === 'mas' && owner() && inMore) ? 'aria-current="page"' : ''} ${k === 'mas' ? 'data-more aria-expanded="false"' : `data-go="${k}"`}><span class="m-tile">${icon(k === 'mas' ? 'puntos' : k)}</span><span>${ml[k]}</span></button></li>`).join('')}</ul>
    ${owner() ? `<div class="m-sheet" hidden><p>Administración</p>${['mercaderia', 'mes', 'usuarias', 'config'].map((k) => `<button data-go="${k}" ${k === current ? 'aria-current="page"' : ''}>${icon(k)}<span>${MENU.find((m) => m.k === k).label}</span></button>`).join('')}</div>` : ''}`
  return `<nav class="dock" aria-label="Menú principal"><ul class="d-row"><span class="d-shine"></span>${html}</ul>${mobile}</nav>`
}

function page() {
  if (state.screen === 'ingresar') return screenLogin()
  if (state.screen === 'inicio') return `<iframe class="inicio" title="Inicio" src="inicio/index.html?embed=1&device=${state.device}&role=${state.role}"></iframe>`
  const u = USERS[state.role]
  const [current, fn] = SCREENS[state.screen] ?? SCREENS.stock
  return `
  <div class="bg" aria-hidden="true"><img src="fondo-boutique.webp" alt=""></div>
  <div class="scroller">
    <header class="top">
      <div class="brand"><b>Chicas Bonitas</b><span class="bar"></span><span class="tag">Inventario y ventas</span></div>
      <button class="user" aria-label="Cuenta de ${u.name}">${icon('usuario')}<span>${u.name}</span><small>${u.rol}</small>${icon('bajar')}</button>
    </header>
    <section class="work"><div class="panel scr-${state.screen}">${fn()}</div><p class="fict">Datos ficticios</p></section>
    ${dock(current)}
  </div>${dialog()}`
}

/* ---------- Dock con lupa (igual que Inicio) ---------- */
function setupDock(app) {
  const row = app.querySelector('.d-row')
  if (!row) return () => {}
  const items = [...row.querySelectorAll('.d-item')]
  const BASE = 50, MAX = 1.5, RANGE = 170
  const cur = items.map(() => 1), vel = items.map(() => 0), tgt = items.map(() => 1)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf = 0
  const centers = () => items.map((it) => { const r = it.getBoundingClientRect(); return r.left + r.width / 2 })
  function targets(x) { const c = centers(); items.forEach((_, i) => { const d = x == null ? Infinity : Math.abs(x - c[i]); tgt[i] = d > RANGE ? 1 : 1 + (MAX - 1) * Math.pow(Math.cos((d / RANGE) * (Math.PI / 2)), 2) }) }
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
  return () => cancelAnimationFrame(raf)
}

function setupBg(app) {
  const img = app.querySelector('.bg img')
  if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  const onMove = (e) => { if (state.device !== 'pc') return; const r = app.getBoundingClientRect(); const x = -((e.clientX - r.left) / r.width - 0.5) * 12, y = -((e.clientY - r.top) / r.height - 0.5) * 8; img.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.08)` }
  app.addEventListener('pointermove', onMove)
  return () => app.removeEventListener('pointermove', onMove)
}

let disposers = [], first = true
function render(keepFocus) {
  disposers.forEach((d) => d()); disposers = []
  if (!owner() && OWNER_ONLY.includes(state.screen)) state.screen = 'stock'
  const app = $('#app')
  const focused = keepFocus && document.activeElement?.dataset?.f
  const caret = focused && document.activeElement.type === 'search' ? document.activeElement.selectionStart : null
  const scroll = app.querySelector('.scroller')?.scrollTop ?? 0
  $('#device').dataset.device = state.device
  app.innerHTML = page()
  app.classList.toggle('intro', first)
  first = false
  const sc = app.querySelector('.scroller')
  if (sc && keepFocus) sc.scrollTop = scroll
  if (focused) { const el = app.querySelector(`[data-f="${focused}"]`); el?.focus(); if (caret != null) el.setSelectionRange(caret, caret) }
  disposers.push(setupDock(app), setupBg(app))
  document.querySelectorAll('[data-set]').forEach((b) => { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(state[k] === v)) })
  const pick = $('#screen-pick')
  ;[...pick.options].forEach((o) => { o.hidden = !owner() && OWNER_ONLY.includes(o.value) })
  pick.value = state.screen
}

function goTo(screen) {
  state.screen = screen; state.notice = null; state.dialog = null; state.view = state.view === 'empty' ? 'ok' : state.view
  first = true; render()
}

addEventListener('message', (e) => { if (e.data && e.data.go) goTo(e.data.go === 'mas' ? 'inicio' : e.data.go) })

document.addEventListener('click', (e) => {
  const set = e.target.closest('[data-set]')
  if (set) { const [k, v] = set.dataset.set.split(':'); state[k] = v; first = true; render(); return }
  if (e.target.closest('#specbtn')) { document.body.classList.toggle('spec-open'); return }
  if (e.target.closest('[data-close]')) { document.body.classList.remove('spec-open'); return }
  const go = e.target.closest('[data-go]')
  if (go) { e.preventDefault(); goTo(go.dataset.go); return }
  if (e.target.closest('[data-more-items]')) { state.more = true; render(true); return }
  if (e.target.closest('.btn-edit')) { e.preventDefault(); goTo('prenda'); return }
  const more = e.target.closest('[data-more]')
  if (more) { const s = $('.m-sheet'); s.hidden = !s.hidden; more.setAttribute('aria-expanded', String(!s.hidden)); return }
  const act = e.target.closest('[data-act]')
  if (!act) return
  e.preventDefault()
  const [a, v] = act.dataset.act.split(':')
  const cart = cartLines()
  const acts = {
    ch: () => (state.channel = v),
    m: () => { state.method = v; state.inst = 1 },
    i: () => (state.inst = +v),
    mixed: () => (state.mixed = true),
    single: () => (state.mixed = false),
    pick: () => { state.picked = +v; state.saleQ = '' },
    unpick: () => (state.picked = null),
    add: () => { const p = PRODUCTS[state.picked]; const vv = p.variants.find((x) => x.active && x.stock > 0); if (vv) state.cart = [...cart, { p, v: vv, q: 1 }]; state.picked = null },
    rm: () => (state.cart = cart.filter((_, i) => i !== +v)),
    confirm: () => { const n = cart.reduce((s, l) => s + l.q, 0); const t = cart.reduce((s, l) => s + unit(l) * l.q, 0); state.notice = `${state.channel === 'CORDOBA' ? 'Venta de Córdoba' : 'Venta'} registrada: ${money(t)}. ${n > 1 ? `Se descontaron ${n} prendas` : 'Se descontó 1 prenda'} del stock.`; state.cart = []; state.channel = 'STORE' },
    sale: () => { state.sale = +v; state.screen = 'detalle'; first = true },
    void: () => (state.dialog = 'void'),
    history: () => (state.dialog = 'history'),
    deactivate: () => (state.dialog = 'deactivate'),
    pw: () => (state.dialog = 'pw'),
    close: () => (state.dialog = null),
    month: () => (state.month = +v),
    addrow: () => (state.newRows += 1),
    rmrow: () => (state.newRows = Math.max(1, state.newRows - 1)),
    pass: () => (state.showPass = !state.showPass),
    savemove: () => (state.notice = 'Guardado: +4 Jean wide leg (38), +3 Jean wide leg (40).'),
    saveprod: () => (state.notice = 'Cambios guardados.'),
    saveconfig: () => (state.notice = 'Configuración guardada.'),
  }
  if (acts[a]) { acts[a](); render(true) }
})
let timer
document.addEventListener('input', (e) => {
  const f = e.target.dataset?.f
  if (!f) return
  if (f === 'q' || f === 'saleQ') { clearTimeout(timer); const val = e.target.value; timer = setTimeout(() => { state[f] = val; if (f === 'saleQ') state.picked = null; render(true) }, 300); return }
  if (f === 'month') { state.month = +e.target.value; render(true); return }
  state[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value
  render(true)
})
document.addEventListener('change', (e) => { if (e.target.id === 'screen-pick') goTo(e.target.value) })
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.dialog) { state.dialog = null; render(true) } })

const qs = new URLSearchParams(location.search)
;['device', 'role', 'view', 'q', 'status', 'cat', 'screen', 'saleQ'].forEach((k) => qs.get(k) && (state[k] = qs.get(k)))
if (qs.get('sale')) state.sale = +qs.get('sale')
if (qs.get('dialog')) state.dialog = qs.get('dialog')
if (qs.get('method')) state.method = qs.get('method')
if (qs.get('inst')) state.inst = +qs.get('inst')
if (qs.get('picked')) state.picked = +qs.get('picked')
if (qs.get('inactive') === '1') state.inactive = true
if (qs.get('still')) document.documentElement.classList.add('still')
if (qs.get('spec') === '1') document.body.classList.add('spec-open')
addEventListener('DOMContentLoaded', () => render())

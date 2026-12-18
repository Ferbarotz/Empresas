'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null;
let cache = {};

async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' } };
  if (body) opts.body = JSON.stringify(body);
  let res = await fetch('/api' + path, opts);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const rr = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } });
    if (rr.ok) res = await fetch('/api' + path, opts);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Algo ha fallado. Inténtalo de nuevo.');
  return data;
}
async function lookups() {
  if (!cache.cats) {
    const [c, m] = await Promise.all([api('/categories'), api('/municipalities')]);
    cache = { cats: c.categories, munis: m.municipalities };
  }
  return cache;
}
const stars = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
const rating = (c) => c.ratingCount ? `<span class="stars" aria-hidden="true">${stars(c.ratingAvg)}</span> <strong>${c.ratingAvg.toFixed(1)}</strong> <span class="muted">(${c.ratingCount} reseñas)</span>` : '<span class="muted">Aún sin reseñas</span>';
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function renderAuth() {
  $('#auth').innerHTML = me
    ? `<span>Hola, ${esc(me.name.split(' ')[0])}</span> <button class="linkbtn" id="out">Salir</button>`
    : `<a href="#/entrar">Entrar</a> <a class="btn" href="#/registro">Crear cuenta</a>`;
  $('#out')?.addEventListener('click', async () => { await api('/auth/logout', { method: 'POST' }); me = null; renderAuth(); location.hash = '#/'; });
}

const SCENE = `<svg viewBox="0 0 520 380" role="img" aria-label="Ilustración de la costa cántabra con una casa y un faro">
  <rect width="520" height="380" fill="#0F3B4C"/>
  <circle cx="400" cy="90" r="34" fill="#F2B632"/>
  <path d="M0 250 Q90 190 190 235 T380 215 T520 240 V380 H0Z" fill="#3F7D4E"/>
  <path d="M0 290 Q120 240 240 280 T520 270 V380 H0Z" fill="#2E6540"/>
  <path d="M0 335 Q130 315 260 335 T520 330 V380 H0Z" fill="#165068"/>
  <rect x="96" y="222" width="86" height="58" fill="#F2F5F3"/>
  <path d="M86 224 L139 180 L192 224Z" fill="#B85C38"/>
  <rect x="128" y="246" width="22" height="34" fill="#0F3B4C"/>
  <rect x="104" y="236" width="16" height="16" fill="#9CC6D3"/><rect x="158" y="236" width="16" height="16" fill="#9CC6D3"/>
  <path d="M120 190 l12 12 22-24" fill="none" stroke="#F2B632" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" transform="translate(-1 6)"/>
  <rect x="338" y="150" width="24" height="86" fill="#F2F5F3"/><rect x="338" y="172" width="24" height="14" fill="#B3261E"/><rect x="338" y="198" width="24" height="14" fill="#B3261E"/>
  <rect x="334" y="136" width="32" height="14" fill="#1B2A30"/><path d="M338 136 L350 120 L362 136Z" fill="#B3261E"/>
  <path d="M300 160 L338 146 M412 160 L362 146" stroke="#F2B632" stroke-width="3" stroke-linecap="round" opacity=".7"/>
</svg>`;

async function home(el) {
  const { cats } = await lookups();
  el.innerHTML = `
  <section class="hero"><div class="wrap">
    <div>
      <h1>Tu casa, resuelta.</h1>
      <p class="lead">Fontaneros, electricistas, pintores y más profesionales de Cantabria, con valoraciones de vecinos reales.</p>
      <form class="search" id="sf" role="search">
        <input name="q" placeholder="¿Qué necesitas? Ej.: fontanero, pintor…" aria-label="Qué servicio necesitas" required maxlength="60">
        <button class="btn">Buscar</button>
      </form>
      <div class="chips">${cats.slice(0, 5).map((c) => `<a href="#/buscar?category=${esc(c.slug)}">${esc(c.name)}</a>`).join('')}</div>
    </div>
    ${SCENE}
  </div></section>
  <section class="sec"><div class="wrap">
    <h2>¿Qué necesitas resolver?</h2>
    <div class="cats">${cats.map((c) => `<a class="cat" href="#/buscar?category=${esc(c.slug)}"><b>${esc(c.name)}</b><span>${c.services.slice(0, 3).map((s) => esc(s.name)).join(', ')}</span></a>`).join('')}</div>
  </div></section>
  <section class="sec" style="padding-top:0"><div class="wrap">
    <h2>Así de sencillo</h2>
    <div class="steps">
      <div><h3>Busca</h3><p>Escribe lo que necesitas y elige tu municipio.</p></div>
      <div><h3>Compara</h3><p>Mira valoraciones, servicios y zona de cada empresa.</p></div>
      <div><h3>Contacta</h3><p>Entra en su perfil y habla directamente con ella.</p></div>
    </div>
  </div></section>
  <section class="band sec"><div class="wrap">
    <div><h2>¿Tienes una empresa en Cantabria?</h2><p>Inscríbete, muestra tu trabajo y recibe solicitudes de clientes de tu zona.</p></div>
    <a class="btn" href="#/registro?rol=COMPANY">Inscribir mi empresa</a>
  </div></section>`;
  $('#sf').addEventListener('submit', (e) => { e.preventDefault(); location.hash = '#/buscar?q=' + encodeURIComponent(new FormData(e.target).get('q')); });
}

async function search(el, params) {
  const { cats, munis } = await lookups();
  const v = (k) => params.get(k) || '';
  const opt = (arr, sel, label) => `<option value="">${label}</option>` + arr.map((x) => `<option value="${esc(x.slug)}" ${x.slug === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  el.innerHTML = `<div class="wrap layout">
    <form class="filters" id="ff" aria-label="Filtros">
      <label>Buscar<input name="q" value="${esc(v('q'))}" maxlength="60" placeholder="Servicio o empresa"></label>
      <label>Categoría<select name="category">${opt(cats, v('category'), 'Todas')}</select></label>
      <label>Municipio<select name="municipality">${opt(munis, v('municipality'), 'Toda Cantabria')}</select></label>
      <label>Valoración mínima<select name="minRating">${['', '3', '4', '4.5'].map((n) => `<option value="${n}" ${n === v('minRating') ? 'selected' : ''}>${n ? n + '★ o más' : 'Cualquiera'}</option>`).join('')}</select></label>
      <label>Ordenar por<select name="sort"><option value="rating">Mejor valoradas</option><option value="new" ${v('sort') === 'new' ? 'selected' : ''}>Más recientes</option></select></label>
      <button class="btn">Aplicar filtros</button>
    </form>
    <section aria-live="polite"><div class="list" id="res"><p class="muted">Buscando…</p></div></section></div>`;
  $('#ff').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, val] of new FormData(e.target)) if (val) p.set(k, val);
    location.hash = '#/buscar?' + p;
  });
  const qs = new URLSearchParams(params); 
  try {
    const d = await api('/companies?' + qs);
    $('#res').innerHTML = d.items.length ? `<p class="muted">${d.total} ${d.total === 1 ? 'empresa encontrada' : 'empresas encontradas'}</p>` + d.items.map((c) => `
      <article class="card">
        <div class="avatar" aria-hidden="true">${esc(initials(c.name))}</div>
        <div><h3>${esc(c.name)}${c.verified ? '<span class="badge">Verificada</span>' : ''}</h3>
          <div class="meta">${esc(c.municipality?.name || 'Cantabria')} · ${rating(c)}</div>
          <div class="tags">${c.services.map((s) => `<span class="tag">${esc(s.name)}</span>`).join('')}</div></div>
        <a class="btn sec" href="#/empresa/${esc(c.slug)}">Ver perfil</a>
      </article>`).join('') + (d.pages > 1 ? `<div class="pager">
        ${d.page > 1 ? `<a class="btn sec" href="#/buscar?${pageQs(qs, d.page - 1)}">Anterior</a>` : ''}<span>Página ${d.page} de ${d.pages}</span>
        ${d.page < d.pages ? `<a class="btn sec" href="#/buscar?${pageQs(qs, d.page + 1)}">Siguiente</a>` : ''}</div>` : '')
      : `<div class="empty"><h3>No hay resultados con estos filtros</h3><p class="muted">Prueba con otro municipio o quita la valoración mínima.</p></div>`;
  } catch (e) { $('#res').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
const pageQs = (qs, p) => { const n = new URLSearchParams(qs); n.set('page', p); return n; };

async function company(el, slug) {
  try {
    const { company: c } = await api('/companies/' + encodeURIComponent(slug));
    const wa = c.contact?.whatsapp ? c.contact.whatsapp.replace(/\D/g, '') : '';
    el.innerHTML = `
    <section class="pcover"><div class="wrap"><div class="avatar" aria-hidden="true">${esc(initials(c.name))}</div>
      <div><h1 style="font-size:2.2rem;margin:0">${esc(c.name)}${c.verified ? '<span class="badge">Verificada</span>' : ''}</h1>
      <div>${esc(c.municipality?.name || 'Cantabria')} · ${rating(c)}</div></div></div></section>
    <div class="wrap profile">
      <div>
        <h2>Sobre la empresa</h2><p>${esc(c.description || 'Esta empresa aún no ha añadido una descripción.')}</p>
        <h2>Servicios</h2><div class="tags">${c.services.map((s) => `<span class="tag">${esc(s.name)}</span>`).join('') || '<span class="muted">Sin servicios indicados.</span>'}</div>
        <h2 style="margin-top:32px">Reseñas</h2>
        ${c.reviews.length ? c.reviews.map((r) => `<div class="review"><span class="stars" aria-hidden="true">${stars(r.rating)}</span> <strong>${esc(r.client)}</strong> <span class="muted">· ${new Date(r.createdAt).toLocaleDateString('es-ES')}</span><p>${esc(r.comment)}</p>${r.reply ? `<p class="muted"><em>Respuesta de la empresa:</em> ${esc(r.reply)}</p>` : ''}</div>`).join('') : '<p class="muted">Todavía no hay reseñas detalladas. Las reseñas llegan en la siguiente fase y solo podrán dejarlas clientes con un servicio finalizado.</p>'}
      </div>
      <aside class="box"><h3>Contactar</h3>
        ${c.contact ? `<p>${c.contact.phone ? `<a class="btn" href="tel:${esc(c.contact.phone.replace(/[^\d+]/g, ''))}">Llamar · ${esc(c.contact.phone)}</a>` : ''}</p>
          ${wa ? `<p><a class="btn sec" rel="noopener" target="_blank" href="https://wa.me/${esc(wa)}">Escribir por WhatsApp</a></p>` : ''}`
          : `<p class="muted">Inicia sesión para ver el teléfono y escribir a esta empresa. Así protegemos a los profesionales del spam.</p><a class="btn" href="#/entrar">Entrar</a> <a class="btn sec" href="#/registro">Crear cuenta</a>`}
      </aside></div>`;
  } catch (e) { el.innerHTML = `<div class="wrap"><div class="empty" style="margin:40px 0"><h2>${esc(e.message)}</h2><a class="btn" href="#/buscar">Ver todas las empresas</a></div></div>`; }
}

function authForm(el, mode, params) {
  const reg = mode === 'registro';
  let role = params.get('rol') === 'COMPANY' ? 'COMPANY' : 'CLIENT';
  const draw = () => {
    el.innerHTML = `<form class="auth" id="af" novalidate>
      <h1 style="font-size:2rem;margin:0">${reg ? 'Crea tu cuenta' : 'Entra en tu cuenta'}</h1>
      ${reg ? `<div class="seg" role="group" aria-label="Tipo de cuenta"><button type="button" data-r="CLIENT" aria-pressed="${role === 'CLIENT'}">Soy cliente</button><button type="button" data-r="COMPANY" aria-pressed="${role === 'COMPANY'}">Soy una empresa</button></div>
      <label>Tu nombre<input name="name" autocomplete="name" required maxlength="80"></label>
      ${role === 'COMPANY' ? '<label>Nombre de la empresa<input name="companyName" required maxlength="100"></label>' : ''}` : ''}
      <label>Email<input name="email" type="email" autocomplete="email" required maxlength="120"></label>
      <label>Contraseña<input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required maxlength="128"></label>
      ${reg ? '<p class="muted" style="margin:0;font-size:.9rem">Mínimo 10 caracteres, con mayúscula, minúscula y número.</p>' : ''}
      <div class="err" id="err" role="alert"></div>
      <button class="btn" id="go">${reg ? 'Crear cuenta' : 'Entrar'}</button>
      <p class="muted" style="margin:0">${reg ? '¿Ya tienes cuenta? <a href="#/entrar">Entrar</a>' : '¿Eres nuevo? <a href="#/registro">Crear cuenta</a>'}</p>
    </form>`;
    el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { role = b.dataset.r; draw(); }));
    $('#af').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      $('#go').disabled = true; $('#err').textContent = '';
      try {
        const d = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: reg ? { ...f, role } : f });
        me = d.user; renderAuth();
        if (d.pending) { el.innerHTML = `<div class="auth"><h1 style="font-size:2rem;margin:0">¡Empresa registrada!</h1><div class="ok">Revisaremos tu perfil y lo publicaremos en cuanto esté aprobado.</div><a class="btn" href="#/">Ir al inicio</a></div>`; }
        else location.hash = '#/';
      } catch (er) { $('#err').textContent = er.message; $('#go').disabled = false; }
    });
  };
  draw();
}

async function route() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs || '');
  const el = $('#main');
  window.scrollTo(0, 0);
  try {
    if (path === '/') await home(el);
    else if (path === '/buscar') await search(el, params);
    else if (path.startsWith('/empresa/')) await company(el, path.split('/')[2]);
    else if (path === '/entrar') authForm(el, 'entrar', params);
    else if (path === '/registro') authForm(el, 'registro', params);
    else el.innerHTML = '<div class="wrap"><div class="empty" style="margin:40px 0"><h2>Página no encontrada</h2><a class="btn" href="#/">Volver al inicio</a></div></div>';
  } catch (e) { el.innerHTML = `<div class="wrap"><p class="err">${esc(e.message)}</p></div>`; }
  el.focus({ preventScroll: true });
}

window.addEventListener('hashchange', route);
(async () => {
  try { me = (await api('/auth/me')).user; }
  catch {
    try { await api('/auth/refresh', { method: 'POST' }); me = (await api('/auth/me')).user; } catch { me = null; }
  }
  renderAuth(); route();
})();

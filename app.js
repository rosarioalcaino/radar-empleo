/* Radar de Empleo — lógica de la página (sin dependencias, sin servidor). */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

const SENIORITY = { 1: 'Sin experiencia', 2: 'Junior', 3: 'Semi Senior', 4: 'Senior', 5: 'Experto' };
const MOD_LABEL = { remoto: 'Remoto', hibrido: 'Híbrido', presencial: 'Presencial' };

// Diccionario de habilidades para el puntaje de afinidad (se amplía con las que escribe el usuario).
const SKILL_DICT = [
  'excel', 'power bi', 'tableau', 'sql', 'python', 'r', 'sap', 'erp', 'crm', 'salesforce', 'hubspot', 'google analytics',
  'looker', 'qlik', 'vba', 'macros', 'power query', 'jira', 'notion', 'figma', 'aws', 'azure', 'gcp',
  'finanzas', 'contabilidad', 'control de gestion', 'presupuesto', 'costos', 'auditoria', 'tesoreria', 'ifrs', 'impuestos',
  'evaluacion de proyectos', 'modelos financieros', 'valorizacion', 'riesgo', 'credito', 'cobranza',
  'marketing', 'marketing digital', 'seo', 'sem', 'redes sociales', 'branding', 'e-commerce', 'ecommerce', 'growth',
  'ventas', 'comercial', 'key account', 'negociacion', 'atencion al cliente', 'customer success', 'retail',
  'logistica', 'supply chain', 'cadena de suministro', 'compras', 'abastecimiento', 'inventario', 'operaciones', 'lean', 'six sigma',
  'recursos humanos', 'reclutamiento', 'seleccion', 'remuneraciones', 'capacitacion', 'clima laboral', 'people',
  'gestion de proyectos', 'project manager', 'pmo', 'scrum', 'agile', 'kanban', 'product owner', 'product manager',
  'estrategia', 'planificacion', 'business intelligence', 'analisis de datos', 'data analytics', 'machine learning',
  'inteligencia artificial', 'kpi', 'okr', 'reporting', 'dashboard',
  'liderazgo', 'gestion de equipos', 'comunicacion', 'trabajo en equipo', 'stakeholders', 'mba',
  'ingles', 'english', 'portugues',
  'mineria', 'energia', 'salud', 'banca', 'seguros', 'retail', 'agroindustria', 'consultoria',
];

const state = {
  profile: LS.get('rp_profile', null),
  jobs: [],
  seen: LS.get('rp_seen', {}),          // id -> fecha en que se vio por primera vez
  tracker: LS.get('rp_tracker', {}),    // id -> {job, estado, fecha, notas}
  usdClp: null,
  scraped: null,
  lastRun: LS.get('rp_lastRun', null),
};

/* ---------- utilidades ---------- */
const norm = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const esc = (s) => (s ?? '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htmlToText = (h) => { if (!h) return ''; const d = new DOMParser().parseFromString(h, 'text/html'); return (d.body.textContent || '').replace(/\s+/g, ' ').trim(); };
const splitList = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
const fmtCLP = (n) => '$' + Math.round(n).toLocaleString('es-CL');
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const slugOf = (url) => (url || '').split('?')[0].replace(/\/$/, '').split('/').pop();

function hasTerm(textNorm, term) {
  const t = norm(term).trim();
  if (!t) return false;
  // límites de palabra para términos cortos (p. ej. "r", "sql")
  const re = new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])');
  return re.test(textNorm);
}

/* ---------- pestañas ---------- */
$$('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(id) {
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === id));
  if (id === 'postulaciones') renderTracker();
}

/* ---------- perfil ---------- */
function readProfileForm() {
  return {
    cv: $('#cv').value.trim(),
    skills: splitList($('#skills').value),
    queries: splitList($('#queries').value).slice(0, 5),
    mods: $$('input[name=mod]:checked').map((i) => i.value),
    sens: $$('input[name=sen]:checked').map((i) => Number(i.value)),
    minSalary: Number($('#minSalary').value) || 0,
    excludeNoSalary: $('#excludeNoSalary').checked,
    countries: splitList($('#countries').value),
    minScore: Number($('#minScore').value) || 0,
    srcGob: $('#srcGob').checked, srcJobicy: $('#srcJobicy').checked, srcScrap: $('#srcScrap').checked,
    autoDaily: $('#autoDaily').checked,
  };
}
function fillProfileForm(p) {
  if (!p) return;
  $('#cv').value = p.cv || '';
  $('#skills').value = (p.skills || []).join(', ');
  $('#queries').value = (p.queries || []).join(', ');
  $$('input[name=mod]').forEach((i) => (i.checked = (p.mods || []).includes(i.value)));
  $$('input[name=sen]').forEach((i) => (i.checked = (p.sens || []).includes(Number(i.value))));
  $('#minSalary').value = p.minSalary || '';
  $('#excludeNoSalary').checked = !!p.excludeNoSalary;
  $('#countries').value = (p.countries || []).join(', ');
  $('#minScore').value = p.minScore || 0; $('#minScoreVal').textContent = p.minScore || 0;
  $('#srcGob').checked = p.srcGob !== false; $('#srcJobicy').checked = p.srcJobicy !== false; $('#srcScrap').checked = p.srcScrap !== false;
  $('#autoDaily').checked = p.autoDaily !== false;
}
function profileSkills(p) {
  const cvN = norm(p.cv);
  const fromCv = SKILL_DICT.filter((s) => hasTerm(cvN, s));
  return [...new Set([...p.skills.map(norm), ...fromCv])];
}
function updateDetected() {
  const p = readProfileForm();
  const s = profileSkills(p);
  $('#skillsDetected').textContent = s.length ? 'Habilidades detectadas para comparar: ' + s.join(', ') : '';
}
$('#cv').addEventListener('input', updateDetected);
$('#skills').addEventListener('input', updateDetected);
$('#minScore').addEventListener('input', (e) => ($('#minScoreVal').textContent = e.target.value));
$('#apiKey').value = localStorage.getItem('rp_apiKey') || '';
$('#apiKey').addEventListener('change', (e) => localStorage.setItem('rp_apiKey', e.target.value.trim()));

$('#saveProfile').addEventListener('click', () => {
  const p = readProfileForm();
  if (!p.queries.length) { $('#saveMsg').textContent = 'Escribe al menos un cargo o palabra a buscar.'; return; }
  state.profile = p; LS.set('rp_profile', p);
  $('#saveMsg').textContent = 'Perfil guardado.';
  showTab('vacantes');
  runSearch();
});

/* ---------- fuentes de datos ---------- */
async function fetchJSON(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function loadIndicators() {
  try {
    const d = await fetchJSON('https://mindicador.cl/api/dolar');
    const s = d.serie[0];
    state.usdClp = s.valor;
    $('#indicators').textContent = `Dólar observado ${fmtCLP(s.valor)} · ${fmtDate(s.fecha)} · mindicador.cl`;
  } catch (e) {
    state.usdClp = null;
    $('#indicators').textContent = 'Dólar no disponible (mindicador.cl sin respuesta): sueldos se muestran en USD';
  }
}

function gobModality(rm) {
  if (rm === 'fully_remote' || rm === 'remote_local' || rm === 'temporarily_remote') return 'remoto';
  if (rm === 'hybrid') return 'hibrido';
  return 'presencial';
}
async function fromGetOnBoard(q) {
  const url = `https://www.getonbrd.com/api/v0/search/jobs?query=${encodeURIComponent(q)}&per_page=50&expand=${encodeURIComponent('["company"]')}`;
  const d = await fetchJSON(url);
  return (d.data || []).map((j) => {
    const a = j.attributes;
    const company = a.company?.data?.attributes?.name || '';
    const desc = [a.description, a.functions, a.desirable, a.benefits].map(htmlToText).join(' ');
    return {
      id: 'gob:' + j.id, slug: j.id, source: 'Get on Board API',
      title: a.title, company, url: j.links?.public_url || `https://www.getonbrd.com/jobs/${j.id}`,
      modality: gobModality(a.remote_modality), seniority: a.seniority?.data?.id ?? null,
      location: a.countries || '', minUSD: a.min_salary || null, maxUSD: a.max_salary || null,
      date: a.published_at ? a.published_at * 1000 : null, lang: a.lang, text: desc,
      category: a.category_name || '', query: q,
    };
  });
}
const JOBICY_LEVEL = { entry: 2, junior: 2, midweight: 3, mid: 3, senior: 4, manager: 5, director: 5, lead: 5 };
async function fromJobicy(q) {
  const url = `https://jobicy.com/api/v2/remote-jobs?count=50&geo=latam&tag=${encodeURIComponent(q)}`;
  const d = await fetchJSON(url);
  return (d.jobs || []).map((j) => ({
    id: 'jobicy:' + j.id, slug: String(j.id), source: 'Jobicy API',
    title: htmlToText(j.jobTitle), company: j.companyName, url: j.url,
    modality: 'remoto', seniority: JOBICY_LEVEL[norm(j.jobLevel)] ?? null,
    location: 'Remote · ' + (j.jobGeo || 'LATAM'),
    minUSD: monthlyUSD(j.annualSalaryMin ?? j.salaryMin, j.salaryCurrency, j.salaryPeriod),
    maxUSD: monthlyUSD(j.annualSalaryMax ?? j.salaryMax, j.salaryCurrency, j.salaryPeriod),
    date: j.pubDate ? Date.parse(j.pubDate) : null, text: htmlToText(j.jobDescription || j.jobExcerpt),
    category: Array.isArray(j.jobIndustry) ? j.jobIndustry.join(', ') : htmlToText(j.jobIndustry || ''), query: q,
  }));
}
function monthlyUSD(v, cur, period) {
  if (!v || (cur && cur !== 'USD')) return null;
  return period === 'monthly' ? v : Math.round(v / 12);
}
async function loadScraped() {
  if (state.scraped) return state.scraped;
  const d = await fetchJSON('data/vacantes_scraping.json');
  state.scraped = d;
  return d;
}
function fromScraped(d, queries) {
  const qs = queries.map(norm);
  return (d.vacantes || [])
    .filter((v) => qs.some((q) => norm(v.titulo + ' ' + v.resumen + ' ' + v.categoria).includes(q)))
    .map((v) => {
      const u = norm(v.ubicacion);
      return {
        id: 'scrap:' + slugOf(v.url), slug: slugOf(v.url), source: 'Get on Board (scraping)',
        title: v.titulo, company: v.empresa, url: v.url,
        modality: u.includes('remote') || u.includes('remoto') ? 'remoto' : (u.includes('hybrid') || u.includes('hibrido') ? 'hibrido' : 'presencial'),
        seniority: null, location: v.ubicacion, minUSD: null, maxUSD: null,
        date: d.extraido_el ? Date.parse(d.extraido_el) : null, text: v.resumen + ' ' + v.beneficios,
        category: v.categoria, query: '',
      };
    });
}

/* ---------- evaluación contra condiciones y CV ---------- */
function evaluate(job, p, mySkills) {
  const reasons = [];
  if (p.mods.length && !p.mods.includes(job.modality)) reasons.push(`Modalidad ${MOD_LABEL[job.modality]}`);
  if (job.seniority && p.sens.length && !p.sens.includes(job.seniority)) reasons.push(`Nivel ${SENIORITY[job.seniority]}`);
  const maxClp = job.maxUSD && state.usdClp ? job.maxUSD * state.usdClp : null;
  if (p.minSalary) {
    if (maxClp != null && maxClp < p.minSalary) reasons.push(`Sueldo bajo tu mínimo (${fmtCLP(maxClp)})`);
    if (maxClp == null && job.maxUSD && !state.usdClp && job.maxUSD * 950 < p.minSalary) reasons.push('Sueldo bajo tu mínimo');
  }
  if (p.excludeNoSalary && !job.maxUSD) reasons.push('Sin sueldo publicado');
  if (p.countries.length) {
    const loc = norm(job.location);
    if (!p.countries.some((c) => loc.includes(norm(c)) || (norm(c) === 'latam' && job.source === 'Jobicy API'))) reasons.push(`Ubicación ${job.location}`);
  }
  const textN = norm(job.title + ' ' + job.category + ' ' + job.text);
  const jobSkills = [...new Set([...SKILL_DICT, ...mySkills].filter((s) => hasTerm(textN, s)))];
  const matches = jobSkills.filter((s) => mySkills.includes(s));
  const gaps = jobSkills.filter((s) => !mySkills.includes(s));
  let score = jobSkills.length ? Math.round((100 * matches.length) / jobSkills.length) : 0;
  // bonificación si el cargo contiene alguna de tus búsquedas o habilidades
  const titleN = norm(job.title);
  if (p.queries.some((q) => titleN.includes(norm(q)))) score = Math.min(100, score + 15);
  if (!jobSkills.length && !p.cv) score = 0;
  if (score < p.minScore) reasons.push(`Afinidad ${score}% < ${p.minScore}%`);
  return { ...job, score, matches, gaps, reasons, ok: reasons.length === 0 };
}

/* ---------- búsqueda ---------- */
let running = false;
async function runSearch() {
  const p = state.profile;
  if (!p || running) return;
  running = true;
  const st = $('#status'); st.classList.remove('err');
  st.textContent = 'Buscando vacantes en las fuentes seleccionadas…';
  $('#results').innerHTML = '';
  const tasks = [];
  for (const q of p.queries) {
    if (p.srcGob) tasks.push(['Get on Board', fromGetOnBoard(q)]);
    if (p.srcJobicy && p.mods.includes('remoto')) tasks.push(['Jobicy', fromJobicy(q)]);
  }
  if (p.srcScrap) tasks.push(['Scraping', loadScraped().then((d) => fromScraped(d, p.queries))]);
  const settled = await Promise.allSettled(tasks.map((t) => t[1]));
  const errors = [];
  const byKey = new Map();
  settled.forEach((r, i) => {
    if (r.status === 'rejected') { errors.push(tasks[i][0]); return; }
    for (const j of r.value) {
      const key = j.source.startsWith('Get on Board') ? 'gob:' + j.slug : j.id;
      // preferimos la versión de la API (tiene más campos) sobre la del scraping
      if (!byKey.has(key) || byKey.get(key).source === 'Get on Board (scraping)') byKey.set(key, { ...j, id: key });
    }
  });
  const mySkills = profileSkills(p);
  const now = new Date().toISOString();
  let nuevas = 0;
  state.jobs = [...byKey.values()].map((j) => {
    const e = evaluate(j, p, mySkills);
    if (!state.seen[e.id]) { state.seen[e.id] = now; e.isNew = !!state.lastRun; if (e.isNew && e.ok) nuevas++; }
    return e;
  });
  LS.set('rp_seen', state.seen);
  state.lastRun = now; LS.set('rp_lastRun', now);
  const okCount = state.jobs.filter((j) => j.ok).length;
  st.textContent = `${state.jobs.length} vacantes encontradas · ${okCount} cumplen tus condiciones · ${nuevas} nuevas desde la última búsqueda · actualizado ${new Date().toLocaleString('es-CL')}`;
  if (errors.length) { st.textContent += ` · Sin respuesta de: ${[...new Set(errors)].join(', ')} (se muestran las demás fuentes)`; st.classList.add('err'); }
  const b = $('#badgeNuevas'); b.hidden = !nuevas; b.textContent = nuevas;
  running = false;
  renderResults();
}

function renderResults() {
  const p = state.profile;
  const f = norm($('#filterText').value);
  const showRej = $('#showRejected').checked;
  let list = state.jobs.filter((j) => (showRej || j.ok) && (!f || norm(j.title + ' ' + j.company + ' ' + j.text).includes(f)));
  const sort = $('#sortBy').value;
  list.sort((a, b) => sort === 'date' ? (b.date || 0) - (a.date || 0) : sort === 'salary' ? (b.maxUSD || 0) - (a.maxUSD || 0) : (b.score - a.score) || ((b.date || 0) - (a.date || 0)));
  if (!list.length) { $('#results').innerHTML = `<p class="status">No hay vacantes que mostrar${state.jobs.length ? ' con estos filtros. Prueba marcar «Mostrar las que no cumplen» o relajar tus condiciones.' : '.'}</p>`; return; }
  $('#results').innerHTML = list.map((j) => {
    const cls = j.score >= 60 ? 'hi' : j.score >= 30 ? 'mid' : 'lo';
    const sal = j.maxUSD ? (state.usdClp ? `${fmtCLP((j.minUSD || j.maxUSD) * state.usdClp)} – ${fmtCLP(j.maxUSD * state.usdClp)} / mes` : `USD ${j.minUSD || ''}–${j.maxUSD} / mes`) : 'Sueldo no publicado';
    const tr = state.tracker[j.id];
    return `<article class="job ${j.ok ? '' : 'rejected'}">
      <div class="score ${cls}" title="Afinidad con tu CV">${j.score}%</div>
      <div>
        <h3>${esc(j.title)}</h3>
        <div class="meta">${esc(j.company)} · ${esc(j.location)} · ${MOD_LABEL[j.modality]}${j.seniority ? ' · ' + SENIORITY[j.seniority] : ''} · ${sal}${j.date ? ' · ' + fmtDate(j.date) : ''}</div>
        <div class="tags">
          ${j.isNew ? '<span class="tag new">NUEVA</span>' : ''}
          <span class="tag src">${esc(j.source)}</span>
          ${j.matches.slice(0, 8).map((s) => `<span class="tag match">✓ ${esc(s)}</span>`).join('')}
          ${j.gaps.slice(0, 6).map((s) => `<span class="tag gap">✗ ${esc(s)}</span>`).join('')}
          ${tr ? `<span class="st st-${tr.estado}">${tr.estado}</span>` : ''}
        </div>
        ${j.reasons.length ? `<div class="reasons">No cumple: ${j.reasons.map(esc).join(' · ')}</div>` : ''}
      </div>
      <div class="jobactions">
        <button class="small primary" data-act="cv" data-id="${esc(j.id)}">✎ Adaptar CV</button>
        <button class="small" data-act="apply" data-id="${esc(j.id)}">↗ Postular</button>
        <button class="small" data-act="save" data-id="${esc(j.id)}">☆ Guardar</button>
      </div>
    </article>`;
  }).join('');
}
$('#filterText').addEventListener('input', renderResults);
$('#sortBy').addEventListener('change', renderResults);
$('#showRejected').addEventListener('change', renderResults);
$('#refresh').addEventListener('click', () => { if (!state.profile) { showTab('perfil'); return; } runSearch(); });

$('#results').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const job = state.jobs.find((j) => j.id === b.dataset.id); if (!job) return;
  if (b.dataset.act === 'cv') openCvModal(job);
  if (b.dataset.act === 'save') { track(job, 'guardada'); renderResults(); }
  if (b.dataset.act === 'apply') applyTo(job);
});

/* ---------- postulación y seguimiento ---------- */
function track(job, estado) {
  const prev = state.tracker[job.id];
  const { text, ...slim } = job;
  state.tracker[job.id] = { job: slim, estado, fecha: new Date().toISOString(), notas: prev?.notas || '' };
  LS.set('rp_tracker', state.tracker);
  updateTrackerBadge();
}
function applyTo(job) {
  window.open(job.url, '_blank', 'noopener');
  setTimeout(() => {
    if (confirm(`Se abrió la oferta «${job.title}» en su sitio original.\n\n¿Completaste la postulación? (Aceptar = marcar como postulada)`)) {
      track(job, 'postulada'); renderResults();
    } else if (!state.tracker[job.id]) { track(job, 'guardada'); renderResults(); }
  }, 600);
}
function updateTrackerBadge() {
  const n = Object.values(state.tracker).filter((t) => t.estado === 'postulada').length;
  const b = $('#badgePost'); b.hidden = !n; b.textContent = n;
}
function renderTracker() {
  const items = Object.entries(state.tracker).sort((a, b) => b[1].fecha.localeCompare(a[1].fecha));
  if (!items.length) { $('#tracker').innerHTML = '<p class="status">Aún no guardas ni postulas a ninguna oferta.</p>'; return; }
  $('#tracker').innerHTML = `<div class="tablewrap"><table><thead><tr><th>Cargo</th><th>Empresa</th><th>Fuente</th><th>Estado</th><th>Fecha</th><th>Notas</th><th></th></tr></thead><tbody>
    ${items.map(([id, t]) => `<tr>
      <td><a href="${esc(t.job.url)}" target="_blank" rel="noopener">${esc(t.job.title)}</a></td>
      <td>${esc(t.job.company)}</td><td>${esc(t.job.source)}</td>
      <td><select data-id="${esc(id)}" class="estado">${['guardada', 'postulada', 'entrevista', 'descartada'].map((s) => `<option ${s === t.estado ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td>${fmtDate(t.fecha)}</td>
      <td><input data-id="${esc(id)}" class="notas" value="${esc(t.notas)}" placeholder="Notas…"></td>
      <td><button class="small" data-del="${esc(id)}">Quitar</button></td></tr>`).join('')}
  </tbody></table></div>`;
}
$('#tracker').addEventListener('change', (e) => {
  const id = e.target.dataset.id; if (!id || !state.tracker[id]) return;
  if (e.target.classList.contains('estado')) state.tracker[id].estado = e.target.value;
  if (e.target.classList.contains('notas')) state.tracker[id].notas = e.target.value;
  LS.set('rp_tracker', state.tracker); updateTrackerBadge();
});
$('#tracker').addEventListener('click', (e) => {
  const id = e.target.dataset.del; if (!id) return;
  delete state.tracker[id]; LS.set('rp_tracker', state.tracker); updateTrackerBadge(); renderTracker();
});

/* ---------- adaptación del CV ---------- */
function localTailor(job, p) {
  const cvLines = p.cv.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const matchSet = job.matches;
  // Ordena las líneas del CV poniendo primero las que mencionan habilidades pedidas en la oferta.
  const scored = cvLines.map((l, i) => ({ l, i, s: matchSet.filter((m) => hasTerm(norm(l), m)).length }));
  const reordered = [...scored].sort((a, b) => b.s - a.s || a.i - b.i);
  const highlights = reordered.filter((x) => x.s > 0).map((x) => '• ' + x.l);
  const resumen = `Profesional con experiencia en ${matchSet.slice(0, 4).join(', ') || 'las áreas requeridas'}, con interés en el cargo de ${job.title} en ${job.company}. ` +
    `Aporto ${matchSet.slice(4, 7).length ? 'además dominio de ' + matchSet.slice(4, 7).join(', ') + ' y ' : ''}orientación a resultados medibles.`;
  const cvAdaptado = [
    'PERFIL PROFESIONAL', resumen, '',
    'COMPETENCIAS CLAVE PARA ESTE CARGO', matchSet.length ? matchSet.map((m) => '• ' + m).join('\n') : '• (Agrega habilidades a tu perfil para mejorar la coincidencia)', '',
    'EXPERIENCIA DESTACADA (relevante para la oferta)', highlights.length ? highlights.join('\n') : '(Ninguna línea de tu CV menciona las habilidades pedidas: revisa la redacción)', '',
    'CV COMPLETO (reordenado por relevancia)', reordered.map((x) => x.l).join('\n'),
  ].join('\n');
  const carta = `Estimado equipo de ${job.company}:\n\nLes escribo para postular al cargo de ${job.title}. ` +
    `Mi experiencia en ${matchSet.slice(0, 3).join(', ') || '[tus áreas]'} se alinea con lo que buscan, y me motiva aportar en ${job.company}.\n\n` +
    `[Agrega aquí un logro concreto con cifras que demuestre ${matchSet[0] || 'tu principal habilidad'}.]\n\n` +
    `Quedo disponible para conversar cuando estimen conveniente.\n\nSaludos cordiales,\n[Tu nombre]`;
  return { cvAdaptado, carta };
}

async function aiTailor(job, p, key) {
  const prompt = `Eres un asesor de carrera experto en reclutamiento en Chile. Adapta el CV del candidato a la oferta.
Reglas estrictas: NO inventes experiencia, cargos, cifras, títulos ni habilidades que no estén en el CV original. Solo reordena, reformula y destaca lo existente usando el vocabulario de la oferta. Si falta un requisito, menciónalo en "brechas", no lo agregues al CV. Escribe en español (o en inglés si la oferta está en inglés).

Devuelve SOLO un JSON válido con esta forma: {"cv": "texto del CV adaptado", "carta": "carta de presentación breve (máx. 180 palabras)", "brechas": ["requisito que falta", ...]}

<oferta>
Cargo: ${job.title}
Empresa: ${job.company}
Descripción: ${job.text.slice(0, 6000)}
</oferta>

<cv_original>
${p.cv.slice(0, 8000)}
</cv_original>`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 3000, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || 'HTTP ' + r.status);
  const txt = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('La IA no devolvió el formato esperado');
  return JSON.parse(m[0]);
}

function openCvModal(job) {
  const p = state.profile;
  const dlg = $('#cvModal');
  $('#cvModalTitle').textContent = `CV adaptado · ${job.title} — ${job.company}`;
  if (!p?.cv) {
    $('#cvModalBody').innerHTML = '<p>Primero pega tu CV en la pestaña «Mi perfil».</p>';
    dlg.showModal(); return;
  }
  const { cvAdaptado, carta } = localTailor(job, p);
  const key = localStorage.getItem('rp_apiKey');
  $('#cvModalBody').innerHTML = `
    <p class="hint">Afinidad: <strong>${job.score}%</strong>. Coinciden: ${job.matches.map(esc).join(', ') || '—'}. Te faltan o no mencionas: ${job.gaps.map(esc).join(', ') || '—'}.</p>
    ${job.gaps.length ? '<p class="hint">Si sí tienes alguna de las habilidades faltantes, agrégala a tu CV con un ejemplo concreto. Si no la tienes, no la incluyas.</p>' : ''}
    <div class="actions">${key ? '<button class="primary" id="aiBtn">✨ Mejorar con IA (Claude)</button>' : '<span class="hint">Versión automática por palabras clave. Para reescritura con IA, agrega tu API key en «Mi perfil».</span>'}<span class="hint" id="aiMsg"></span></div>
    <h3>CV adaptado</h3><textarea id="outCv" rows="14">${esc(cvAdaptado)}</textarea>
    <div class="actions"><button class="small" data-copy="outCv">Copiar</button><button class="small" data-dl="outCv">Descargar .txt</button></div>
    <h3>Carta de presentación</h3><textarea id="outCarta" rows="9">${esc(carta)}</textarea>
    <div class="actions"><button class="small" data-copy="outCarta">Copiar</button><button class="small" data-dl="outCarta">Descargar .txt</button>
    <button class="small primary" id="goApply">↗ Ir a postular</button></div>`;
  dlg.showModal();
  $('#goApply').onclick = () => { dlg.close(); applyTo(job); };
  const aiBtn = $('#aiBtn');
  if (aiBtn) aiBtn.onclick = async () => {
    aiBtn.disabled = true; $('#aiMsg').textContent = 'Adaptando con IA…';
    try {
      const out = await aiTailor(job, p, key);
      $('#outCv').value = out.cv || ''; $('#outCarta').value = out.carta || '';
      $('#aiMsg').textContent = out.brechas?.length ? 'Listo. Brechas detectadas: ' + out.brechas.join('; ') + '. Revisa el texto antes de usarlo.' : 'Listo. Revisa el texto antes de usarlo.';
    } catch (err) {
      $('#aiMsg').textContent = 'No se pudo usar la IA: ' + err.message + '. Se mantiene la versión automática.';
    } finally { aiBtn.disabled = false; }
  };
  $$('[data-copy]', dlg).forEach((b) => (b.onclick = () => { navigator.clipboard.writeText($('#' + b.dataset.copy).value); b.textContent = 'Copiado ✓'; }));
  $$('[data-dl]', dlg).forEach((b) => (b.onclick = () => download(`${b.dataset.dl === 'outCv' ? 'CV' : 'Carta'}_${job.company}.txt`.replace(/[^\w.\-]+/g, '_'), $('#' + b.dataset.dl).value, 'text/plain')));
}
$('#closeModal').addEventListener('click', () => $('#cvModal').close());

/* ---------- exportación ---------- */
function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + content], { type: type + ';charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csvCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
$('#exportCsv').addEventListener('click', () => {
  const rows = [['cargo', 'empresa', 'fuente', 'modalidad', 'nivel', 'ubicacion', 'sueldo_max_usd', 'afinidad', 'cumple', 'coincidencias', 'brechas', 'url']];
  state.jobs.forEach((j) => rows.push([j.title, j.company, j.source, MOD_LABEL[j.modality], SENIORITY[j.seniority] || '', j.location, j.maxUSD || '', j.score, j.ok ? 'sí' : 'no', j.matches.join('; '), j.gaps.join('; '), j.url]));
  download('vacantes.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
});
$('#exportTracker').addEventListener('click', () => {
  const rows = [['cargo', 'empresa', 'estado', 'fecha', 'notas', 'url']];
  Object.values(state.tracker).forEach((t) => rows.push([t.job.title, t.job.company, t.estado, t.fecha, t.notas, t.job.url]));
  download('postulaciones.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
});

/* ---------- pestaña de scraping ---------- */
async function renderScraped() {
  try {
    const d = await loadScraped();
    $('#scrapMeta').textContent = `Fuente: ${d.fuente} · ${d.total} vacantes · extraído el ${new Date(d.extraido_el).toLocaleString('es-CL')}`;
    const draw = () => {
      const f = norm($('#scrapFilter').value);
      const rows = d.vacantes.filter((v) => !f || norm(Object.values(v).join(' ')).includes(f));
      $('#scrapTable').innerHTML = `<thead><tr><th>Cargo</th><th>Empresa</th><th>Jornada</th><th>Ubicación</th><th>Beneficios</th></tr></thead><tbody>` +
        rows.map((v) => `<tr><td><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.titulo)}</a></td><td>${esc(v.empresa)}</td><td>${esc(v.jornada)}</td><td>${esc(v.ubicacion)}</td><td>${esc(v.beneficios)}</td></tr>`).join('') + '</tbody>';
    };
    $('#scrapFilter').addEventListener('input', draw);
    draw();
  } catch (e) {
    $('#scrapMeta').textContent = 'No se pudo cargar data/vacantes_scraping.json (' + e.message + '). Si abriste el archivo directamente, usa un servidor local o la URL publicada.';
  }
}

/* ---------- inicio ---------- */
(async function init() {
  fillProfileForm(state.profile);
  updateDetected();
  updateTrackerBadge();
  renderScraped();
  await loadIndicators();
  if (state.profile) {
    showTab('vacantes');
    // Búsqueda automática al abrir: las «nuevas» se calculan contra todo lo ya visto en días anteriores.
    if (state.profile.autoDaily) runSearch();
    else $('#status').textContent = `Última búsqueda: ${state.lastRun ? new Date(state.lastRun).toLocaleString('es-CL') : 'nunca'}. Presiona «Buscar ahora».`;
  }
})();

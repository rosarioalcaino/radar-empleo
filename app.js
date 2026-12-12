/* Radar de Empleo — busca vacantes, mide compatibilidad ATS con tus CV y adapta el CV a cada oferta.
   Todo corre en el navegador: sin servidor, sin credenciales en el código. */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};

const SENIORITY = { 1: 'Sin experiencia', 2: 'Junior', 3: 'Semi Senior', 4: 'Senior', 5: 'Experto' };
const MOD_LABEL = { remoto: 'Remoto', hibrido: 'Híbrido', presencial: 'Presencial' };

/* ---------- utilidades de texto ---------- */
const norm = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const esc = (s) => (s ?? '').toString().replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htmlToText = (h) => { if (!h) return ''; const d = new DOMParser().parseFromString(h, 'text/html'); return (d.body.textContent || '').replace(/\s+/g, ' ').trim(); };
const splitList = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
const fmtCLP = (n) => '$' + Math.round(n).toLocaleString('es-CL');
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('es-CL', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const slugOf = (url) => (url || '').split('?')[0].replace(/\/$/, '').split('/').pop();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hasTerm(textNorm, term) {
  const t = norm(term).trim();
  if (!t) return false;
  return new RegExp('(^|[^a-z0-9])' + reEsc(t) + '($|[^a-z0-9])').test(textNorm);
}

/* ---------- diccionario ATS: cada concepto con sus sinónimos (ES/EN) ---------- */
const KW = [
  ['Presupuesto', 'presupuesto', 'presupuestos', 'presupuestaria', 'presupuestario', 'budget', 'budgeting'],
  ['Budget vs. Actual', 'budget vs actual', 'budget vs. actual', 'real vs presupuesto', 'presupuesto vs real', 'control presupuestario', 'ejecucion presupuestaria'],
  ['Forecast', 'forecast', 'forecasting', 'proyecciones', 'proyeccion de cierre', 'proyecciones financieras', 'rolling forecast'],
  ['Análisis de desviaciones', 'desviaciones', 'analisis de desviaciones', 'variaciones', 'analisis de variaciones', 'variance analysis', 'brechas'],
  ['Control de gestión', 'control de gestion', 'management control', 'controlling', 'controller'],
  ['Planificación', 'planificacion', 'planificacion financiera', 'planning', 'planificacion estrategica'],
  ['FP&A', 'fp&a', 'fp & a', 'financial planning'],
  ['Costos', 'costos', 'costo', 'costeo', 'costs', 'costing', 'estructura de costos', 'analisis de costos', 'contabilidad de costos'],
  ['Centros de costo', 'centro de costo', 'centros de costo', 'centro de costos', 'centros de costos', 'cost center'],
  ['Prorrateo', 'prorrateo', 'asignacion de costos', 'distribucion de costos', 'allocation'],
  ['CAPEX', 'capex', 'inversiones', 'inversion'],
  ['OPEX', 'opex', 'gastos operacionales', 'gasto operacional'],
  ['KPIs', 'kpi', 'kpis', 'indicadores', 'indicadores de gestion', 'metricas'],
  ['Balanced Scorecard', 'balanced scorecard', 'cuadro de mando', 'cuadro de mando integral', 'bsc'],
  ['Dashboards', 'dashboard', 'dashboards', 'tableros', 'tablero', 'tableros de control'],
  ['Reportería de gestión', 'reporteria', 'reporting', 'reportes de gestion', 'informes de gestion', 'reportes financieros', 'reportes ejecutivos', 'reportes', 'informes'],
  ['Power BI', 'power bi', 'powerbi'],
  ['Excel', 'excel', 'excel avanzado', 'planillas'],
  ['Power Query', 'power query'],
  ['SQL', 'sql'],
  ['Python', 'python'],
  ['SAP', 'sap'],
  ['ERP', 'erp', 'softland', 'oracle', 'netsuite', 'defontana'],
  ['Tableau', 'tableau'],
  ['Macros / VBA', 'vba', 'macros'],
  ['Flujo de caja', 'flujo de caja', 'flujos de caja', 'cash flow'],
  ['Tesorería', 'tesoreria', 'treasury'],
  ['Conciliaciones bancarias', 'conciliacion bancaria', 'conciliaciones bancarias', 'conciliaciones', 'conciliacion'],
  ['Cuentas por pagar', 'cuentas por pagar', 'pago a proveedores', 'pagos a proveedores', 'accounts payable'],
  ['Contabilidad', 'contabilidad', 'contable', 'cierre contable', 'cierre mensual', 'cierres mensuales', 'estados financieros', 'eeff', 'ifrs'],
  ['Evaluación de proyectos', 'evaluacion de proyectos', 'van y tir', 'van/tir', 'valor actual neto', 'tasa interna de retorno', 'npv', 'irr', 'evaluacion economica'],
  ['Rentabilidad y márgenes', 'rentabilidad', 'margen', 'margenes', 'estado de resultados', 'eerr', 'p&l', 'punto de equilibrio', 'utilidad'],
  ['Análisis financiero', 'analisis financiero', 'modelos financieros', 'modelamiento financiero', 'modelo financiero', 'valorizacion'],
  ['Inventarios', 'inventario', 'inventarios', 'stock', 'existencias'],
  ['Activo fijo', 'activo fijo', 'activos fijos', 'control de activos'],
  ['Remuneraciones', 'remuneraciones', 'nomina', 'payroll'],
  ['Mejora continua', 'mejora continua', 'lean', 'six sigma', 'kaizen'],
  ['Productividad y eficiencia', 'productividad', 'eficiencia', 'optimizacion', 'reduccion de costos', 'ahorro'],
  ['Benchmarking', 'benchmarking', 'benchmark'],
  ['Control interno', 'control interno', 'auditoria', 'controles internos'],
  ['Automatización', 'automatizacion', 'automatizar', 'automatice', 'automatizado'],
  ['Inteligencia artificial', 'inteligencia artificial', 'herramientas de ia', 'ia generativa', 'con apoyo de ia'],
  ['Gestión de stakeholders', 'stakeholders', 'partes interesadas', 'coordinacion con areas', 'areas operativas'],
  ['Reportes a gerencia', 'gerencia', 'alta direccion', 'directorio', 'comite'],
  ['Inglés', 'ingles', 'english', 'bilingue'],
  ['Liderazgo', 'liderazgo', 'liderar', 'lidere', 'gestion de equipos'],
  ['Trabajo en equipo', 'trabajo en equipo', 'trabajo transversal', 'colaboracion'],
  ['Comunicación efectiva', 'comunicacion efectiva', 'habilidades de comunicacion', 'comunicacion'],
  ['Pensamiento analítico', 'pensamiento analitico', 'capacidad analitica', 'analitico', 'analitica'],
  ['Ingeniería Comercial', 'ingeniero comercial', 'ingeniera comercial', 'ingenieria comercial'],
  ['Ingeniería Civil Industrial', 'ingeniero civil industrial', 'ingeniera civil industrial', 'ingenieria civil industrial', 'ingenieria industrial'],
  ['Contador Auditor', 'contador auditor', 'contadora auditora', 'contador publico'],
  ['MBA / Magíster', 'mba', 'magister', 'master', 'postgrado', 'diplomado'],
  ['Agroindustria / Alimentos', 'agroindustria', 'agricola', 'alimentos', 'planta', 'faenadora', 'produccion'],
  ['Gestión de proyectos', 'gestion de proyectos', 'project management', 'pmo', 'proyectos'],
  ['Licencia de conducir', 'licencia de conducir', 'licencia clase b'],
  // --- Tecnología ---
  ['Desarrollo de software', 'desarrollo de software', 'desarrollador', 'programador', 'programacion', 'software developer', 'developer', 'ingenieria de software'],
  ['Java', 'java'], ['JavaScript', 'javascript', 'typescript'], ['React', 'react', 'reactjs'], ['PHP', 'php'], ['Laravel', 'laravel'],
  ['Node.js', 'node', 'nodejs', 'node.js'], ['Django', 'django'], ['.NET / C#', '.net', 'c#', 'dotnet'],
  ['Desarrollo web', 'desarrollo web', 'frontend', 'front-end', 'backend', 'back-end', 'full stack', 'fullstack', 'html', 'css', 'pagina web', 'sitio web'],
  ['Bases de datos', 'base de datos', 'bases de datos', 'mysql', 'postgresql', 'oracle db', 'mongodb'],
  ['Cloud', 'aws', 'azure', 'google cloud', 'gcp', 'cloud'], ['Git', 'git', 'github', 'gitlab'], ['APIs', 'api', 'apis', 'rest', 'integraciones'],
  ['Ciberseguridad', 'ciberseguridad', 'seguridad informatica', 'cybersecurity'], ['IoT y robótica', 'iot', 'arduino', 'robotica', 'internet de las cosas'],
  ['Machine learning / IA', 'machine learning', 'aprendizaje automatico', 'deep learning', 'ciencia de datos', 'data science'],
  ['Soporte TI', 'soporte tecnico', 'soporte ti', 'mesa de ayuda', 'helpdesk', 'service desk'], ['Metodologías ágiles', 'scrum', 'agile', 'agil', 'kanban', 'jira'],
  ['Arquitectura de software', 'arquitectura de software', 'patrones de diseno', 'microservicios'],
  // --- Educación y formación ---
  ['Docencia', 'docencia', 'docente', 'profesor', 'profesora', 'clases', 'relator', 'relatora'],
  ['E-learning / LMS', 'e-learning', 'elearning', 'lms', 'moodle', 'canvas', 'aula virtual', 'educacion a distancia'],
  ['Diseño instruccional', 'diseno instruccional', 'diseno tecnico pedagogico', 'contenidos educativos', 'desarrollo de contenidos', 'tecnico-pedagogico'],
  ['Gestión académica', 'gestion academica', 'coordinacion academica', 'titulacion', 'practicas profesionales', 'malla curricular', 'acreditacion'],
  ['Capacitación', 'capacitacion', 'capacitaciones', 'entrenamiento', 'training', 'tutor', 'tutoria'],
  // --- Comercial, retail y marketing ---
  ['Retail', 'retail', 'tienda', 'tiendas', 'sucursal', 'sucursales', 'punto de venta', 'local comercial'],
  ['Gestión comercial', 'metas comerciales', 'gestion comercial', 'estrategia comercial', 'cumplimiento de metas', 'indicadores de venta', 'venta', 'ventas'],
  ['Marketing', 'marketing', 'mercadeo', 'trade marketing', 'marketing digital'], ['Marca / branding', 'marca', 'branding', 'posicionamiento', 'posicionamiento de marca'],
  ['Product manager', 'product manager', 'producto manager', 'gestion de producto', 'jefe de producto', 'category manager'],
  ['Redes sociales', 'redes sociales', 'community manager', 'instagram', 'facebook', 'linkedin', 'contenido digital'],
  ['Eventos', 'eventos', 'ferias', 'activaciones', 'organizacion de eventos'], ['Investigación de mercado', 'investigacion de mercado', 'analisis de mercado', 'estudios de mercado'],
  ['E-commerce', 'e-commerce', 'ecommerce', 'comercio electronico', 'tienda online'], ['Atención al cliente', 'atencion al cliente', 'servicio al cliente', 'experiencia de cliente'],
  ['Merchandising', 'merchandising', 'visual merchandising', 'reposicion', 'layout'], ['Proveedores', 'proveedores', 'negociacion con proveedores'],
  // --- Personas y supervisión ---
  ['Gestión de personas', 'gestion de personas', 'gestion de personal', 'supervision de personal', 'supervisar', 'supervision', 'manejo de equipos', 'equipo a cargo'],
  ['Reclutamiento y selección', 'reclutamiento', 'seleccion de personal', 'atraccion de talento'],
  // --- Otras áreas frecuentes ---
  ['Salud', 'salud', 'clinica', 'hospital', 'paciente', 'pacientes', 'enfermeria'], ['Legal', 'legal', 'abogado', 'contratos', 'cumplimiento normativo', 'compliance'],
  ['Prevención de riesgos', 'prevencion de riesgos', 'seguridad laboral', 'sso', 'hse'], ['Sector público', 'sector publico', 'municipalidad', 'ministerio', 'servicio publico', 'licitaciones', 'mercado publico'],
].map(([label, ...v]) => ({ label, v: v.map(norm) }));

const STOP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'en', 'para', 'con', 'por', 'a', 'al', 'un', 'una', 'the', 'and', 'of', 'for', 'to', 'in', 'area', 'zona', 'sr', 'jr']);
const titleWords = (t) => norm(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));

// Recupera cómo está escrita la palabra en la oferta (con tildes y mayúsculas), para usar su redacción exacta.
const ACC = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòö]', u: '[uúùü]', n: '[nñ]' };
function originalWord(raw, variantNorm) {
  const pat = [...variantNorm].map((c) => ACC[c] || reEsc(c)).join('');
  const m = (raw || '').match(new RegExp('(?:^|[^\\p{L}\\p{N}])(' + pat + ')(?=$|[^\\p{L}\\p{N}])', 'iu'));
  return m ? m[1] : variantNorm;
}
function extrasAsKw(extra) { return extra.map((s) => ({ label: s, v: [norm(s)] })); }

// Competencias blandas o genéricas: un ATS las cuenta, pero pesan menos que las técnicas.
const SOFT = new Set(['Comunicación efectiva', 'Trabajo en equipo', 'Pensamiento analítico', 'Reportes a gerencia', 'Gestión de stakeholders', 'Liderazgo',
  'Licencia de conducir', 'Productividad y eficiencia', 'Gestión de proyectos', 'Agroindustria / Alimentos', 'MBA / Magíster', 'Reportería de gestión',
  'Excel', 'Inglés', 'Automatización', 'Inteligencia artificial', 'Planificación',
  'Atención al cliente', 'Capacitación', 'Gestión de personas', 'Eventos', 'Proveedores', 'Redes sociales']);
const weightOf = (r) => SOFT.has(r.label) ? 0.5 : 2;
// Lo que un ATS mira para el "cargo": tu título, tus cargos anteriores y los cargos que buscas.
const titleCache = new Map();
function cvTitleText(cvText) {
  if (!titleCache.has(cvText)) {
    const { head, sections } = parseCv(cvText);
    const roles = sections.flatMap((s) => s.lines.filter(isRole));
    titleCache.set(cvText, norm(head.slice(1, 3).join(' ') + ' ' + roles.join(' ')));
  }
  return titleCache.get(cvText);
}

/* Calce general por vocabulario: sirve para cualquier profesión aunque el término no esté en el diccionario.
   Toma las palabras más características de la oferta (sin palabras de relleno de avisos) y mide cuántas aparecen en el CV. */
const FILLER = new Set(('experiencia empresa trabajo trabajar equipo buscamos requisitos funciones cargo personas persona deseable deseables ' +
  'conocimiento conocimientos manejo nivel minimo minima anos ofrecemos beneficios oportunidad desarrollo profesional importante ' +
  'nuestro nuestra nuestros nuestras somos estamos parte areas area responsable principales empresa empresas laboral laborales ' +
  'contrato jornada horario remuneracion sueldo renta postular postulacion candidato candidatos perfil requerido requerida ' +
  'titulo titulado titulada carrera universitaria tecnico profesional orientacion capacidad habilidades habilidad ' +
  'apoyar apoyo realizar gestionar asegurar mantener participar entre sobre segun donde tambien ademas otros otras chile santiago ' +
  'region comuna lunes viernes semana meses tiempo completo modalidad presencial hibrido remoto oficina sector industria ' +
  'clientes cliente servicio servicios proceso procesos calidad mejora cumplimiento objetivos resultados forma parte ' +
  'with will your work team experience about the and our you for are this that from have years').split(' '));
const stem = (w) => w.slice(0, 6);
const tokensOf = (sN) => sN.replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter((w) => w.length >= 5 && !FILLER.has(w) && !/^\d+$/.test(w));
const cvStemCache = new Map();
function cvStems(cvN) { if (!cvStemCache.has(cvN)) cvStemCache.set(cvN, new Set(tokensOf(cvN).map(stem))); return cvStemCache.get(cvN); }
function vocabOverlap(jobN, cvN) {
  const freq = new Map();
  for (const w of tokensOf(jobN)) freq.set(stem(w), (freq.get(stem(w)) || 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s]) => s);
  if (top.length < 5) return 0;
  const cs = cvStems(cvN);
  return top.filter((s) => cs.has(s)).length / top.length;
}

/* Compatibilidad ATS de un CV con una oferta */
function atsScore(job, cvText, extra) {
  const jobN = norm(job.title + ' ' + (job.category || '') + ' ' + (job.text || ''));
  const cvN = norm(cvText + ' ' + extra.join(' '));
  const dict = [...KW, ...extrasAsKw(extra)];
  const req = [];
  for (const k of dict) {
    const found = k.v.find((v) => hasTerm(jobN, v));
    if (found && !req.some((r) => r.label === k.label)) req.push({ label: k.label, jobWord: originalWord(job.title + ' ' + (job.text || ''), found), v: k.v });
  }
  const matched = req.filter((r) => r.v.some((v) => hasTerm(cvN, v)));
  const missing = req.filter((r) => !matched.includes(r));
  const tw = titleWords(job.title);
  const tN = cvTitleText(cvText) + ' ' + norm(cvAreas().titleQ.join(' '));
  const titleHit = tw.filter((w) => tN.includes(w));
  const wTot = req.reduce((s, r) => s + weightOf(r), 0), wHit = matched.reduce((s, r) => s + weightOf(r), 0);
  const kwPct = req.length ? matched.length / req.length : 0;
  const kwW = wTot ? wHit / wTot : 0;
  const titlePct = tw.length ? titleHit.length / tw.length : 0;
  const hard = req.filter((r) => !SOFT.has(r.label)).length;
  const confidence = Math.min(1, (hard + 1) / 5); // pocas competencias técnicas = poca evidencia de calce
  // Vocabulario general: completa al diccionario para perfiles que este no cubre bien.
  const vocab = vocabOverlap(jobN, cvN);
  const kwPart = 0.65 * kwW * confidence + 0.35 * Math.min(1, vocab * 1.6);
  const score = Math.round(100 * (0.6 * kwPart + 0.4 * titlePct));
  const ym = jobN.match(/(\d{1,2})\s*\+?\s*anos? de experiencia|experiencia (?:minima |laboral )?(?:de |desde )?(\d{1,2})\s*anos?/);
  const years = ym ? Number(ym[1] || ym[2]) : null;
  return { score, matched, missing, kwPct, titlePct, titleWords: tw, titleHit, years };
}

/* ---------- estado ---------- */
const state = {
  profile: migrateProfile(LS.get('rp_profile', null)),
  jobs: [],
  seen: LS.get('rp_seen', {}),
  tracker: LS.get('rp_tracker', {}),
  usdClp: null,
  scraped: null,
  lastRun: LS.get('rp_lastRun', null),
  mailSync: LS.get('rp_mailSync', null),
  cvs: LS.get('rp_cvs', null),
};
if (!state.cvs) { state.cvs = state.profile?.cv ? [{ id: 'cv1', name: 'Mi CV', text: state.profile.cv }] : []; LS.set('rp_cvs', state.cvs); }
function migrateProfile(p) { return p; }
const saveCvs = () => LS.set('rp_cvs', state.cvs);

/* ---------- pestañas ---------- */
$$('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(id) {
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === id));
  if (id === 'postulaciones') renderTracker();
}

/* ---------- lectura de CV (PDF, Word, texto) ---------- */
const loaded = {};
function loadScript(src) {
  if (!loaded[src]) loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src)); document.head.appendChild(s); });
  return loaded[src];
}
async function pdfToText(buf) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    for (const it of c.items) { out += it.str; if (it.hasEOL) out += '\n'; }
    out += '\n';
  }
  return out;
}
async function docxToText(buf) {
  await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js');
  const r = await window.mammoth.extractRawText({ arrayBuffer: buf });
  return r.value;
}
/* Une líneas cortadas por el PDF y marca viñetas, para que el texto quede por párrafos. */
function tidyCv(raw) {
  const lines = raw.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = [];
  for (let l of lines) {
    const isBullet = /^[•\-–▪●◦·]\s*/.test(l);
    if (isBullet) { out.push('• ' + l.replace(/^[•\-–▪●◦·]\s*/, '')); continue; }
    const prev = out[out.length - 1];
    const cont = prev && !isHeader(l) && !isHeader(prev) && (/^[a-záéíóúñ(]/.test(l) || (prev.startsWith('• ') && !/[.:;]$/.test(prev)));
    if (cont) out[out.length - 1] = prev + ' ' + l; else out.push(l);
  }
  return out.join('\n');
}
async function fileToCv(file) {
  const buf = await file.arrayBuffer();
  const ext = file.name.split('.').pop().toLowerCase();
  let text;
  if (ext === 'pdf') text = await pdfToText(buf);
  else if (ext === 'docx') text = await docxToText(buf);
  else text = new TextDecoder().decode(buf);
  return { id: 'cv' + Date.now() + Math.random().toString(36).slice(2, 6), name: file.name.replace(/\.[^.]+$/, ''), text: tidyCv(text) };
}

/* ---------- gestión de versiones de CV ---------- */
let editingId = null;
function renderCvs() {
  const extra = splitList($('#skills').value);
  $('#cvList').innerHTML = state.cvs.length ? state.cvs.map((c) => {
    const n = KW.filter((k) => k.v.some((v) => hasTerm(norm(c.text), v))).length;
    return `<div class="cvitem"><div><strong>${esc(c.name)}</strong><span class="meta">${c.text.split(/\s+/).length} palabras · ${n} competencias reconocidas por el ATS</span></div>
      <div><button class="small" data-cvedit="${c.id}">Editar</button> <button class="small" data-cvdel="${c.id}">Quitar</button></div></div>`;
  }).join('') : '<p class="hint">Aún no subes ningún CV.</p>';
  const all = new Set();
  state.cvs.forEach((c) => KW.forEach((k) => { if (k.v.some((v) => hasTerm(norm(c.text), v))) all.add(k.label); }));
  extra.forEach((s) => all.add(s));
  $('#skillsDetected').textContent = all.size ? 'Competencias que el ATS reconoce en tus CV: ' + [...all].join(' · ') : '';
  renderAreas();
}
/* Qué buscar se deduce de los CV por ÁREAS de trabajo, no por cargos exactos:
   cada área tiene señales (palabras que la delatan en el CV) y varios términos de búsqueda afines.
   Las palabras de los cargos que la persona ha tenido pesan el triple que el resto del CV.
   Nunca se usan el nombre, el contacto ni el encabezado personal. */
const AREAS = [
  ['Control de gestión y finanzas', ['control de gestion', 'analista financiero', 'presupuesto'], ['control de gestion', 'controller', 'controlling', 'finanzas', 'financiero', 'financiera', 'presupuesto', 'presupuestos', 'forecast', 'fp&a', 'kpi', 'kpis']],
  ['Costos y contabilidad', ['analista de costos', 'contabilidad', 'tesoreria'], ['costos', 'costeo', 'contabilidad', 'contable', 'contador', 'tesoreria', 'conciliaciones']],
  ['Gestión de proyectos', ['jefe de proyectos', 'gestion de proyectos', 'coordinador de proyectos'], ['gestion de proyectos', 'jefe de proyectos', 'project manager', 'pmo', 'proyectos']],
  ['Operaciones y mejora continua', ['mejora continua', 'operaciones', 'ingeniero de procesos'], ['mejora continua', 'lean', 'six sigma', 'operaciones', 'procesos', 'produccion', 'planta', 'productividad']],
  ['Logística y abastecimiento', ['logistica', 'abastecimiento', 'compras'], ['logistica', 'supply chain', 'bodega', 'inventario', 'inventarios', 'abastecimiento', 'compras', 'adquisiciones']],
  ['Calidad y prevención', ['calidad', 'prevencion de riesgos'], ['calidad', 'aseguramiento de calidad', 'prevencion de riesgos', 'seguridad y salud', 'iso']],
  ['Mantenimiento', ['mantenimiento', 'planificador de mantenimiento'], ['mantenimiento', 'mantencion', 'confiabilidad']],
  ['Datos e inteligencia de negocios', ['analista de datos', 'business intelligence', 'analista bi'], ['power bi', 'sql', 'python', 'analisis de datos', 'data', 'dashboards', 'tableros']],
  ['Gestión académica y educación', ['coordinador academico', 'docente', 'diseñador instruccional'], ['academico', 'academica', 'estudiantes', 'alumnos', 'titulacion', 'docencia', 'docente', 'profesor', 'universidad', 'educacion', 'curricular', 'e-learning', 'moodle', 'lms', 'cursos', 'tutor', 'tutores', 'capacitacion', 'pedagogico']],
  ['Tecnología y desarrollo de software', ['desarrollador', 'programador', 'analista de sistemas'], ['programacion', 'desarrollo de software', 'software', 'java', 'javascript', 'react', 'php', 'laravel', 'python', 'django', 'informatica', 'desarrollador', 'programador', 'web', 'iot', 'ciberseguridad']],
  ['Retail y gestión de tiendas', ['jefe de tienda', 'supervisor de tiendas', 'retail'], ['tienda', 'tiendas', 'retail', 'sucursal', 'punto de venta', 'district manager', 'distrit manager', 'store', 'mercaderia', 'reposicion']],
  ['Administración y coordinación', ['administrativo', 'coordinador', 'asistente de gerencia'], ['administracion', 'administrativo', 'administrativa', 'secretario', 'secretaria', 'coordinador', 'coordinadora', 'coordinacion', 'asistente']],
  ['Personas y recursos humanos', ['recursos humanos', 'remuneraciones', 'reclutamiento'], ['recursos humanos', 'remuneraciones', 'reclutamiento', 'seleccion', 'personas', 'capacitacion']],
  ['Comercial y ventas', ['ejecutivo comercial', 'key account manager', 'jefe de ventas'], ['ventas', 'venta', 'comercial', 'comerciales', 'key account', 'clientes', 'cartera', 'metas']],
  ['Marketing y comunicaciones', ['marketing', 'product manager', 'brand manager'], ['marketing', 'comunicaciones', 'redes sociales', 'contenido', 'marca', 'branding', 'posicionamiento', 'eventos', 'product manager', 'producto manager', 'pagina web']],
  ['Atención y experiencia de clientes', ['atencion al cliente', 'experiencia de cliente'], ['atencion al cliente', 'servicio al cliente', 'experiencia de cliente', 'customer']],
];
const MONTHS = /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic|actualidad|actual|presente|hoy|a la fecha)\b/g;
function cvRoleTitles(text) {
  const { head, sections } = parseCv(text);
  const nameWords = new Set(titleWords(head[0] || ''));
  return sections.flatMap((s) => s.lines.filter(isRole)).map((l) => {
    // quita fechas y meses, y toma el tramo con letras: "2021 (Mar) – Actualidad : Producto Manager, Coexca" → "producto manager"
    const clean = norm(l).replace(/\(.*?\)/g, ' ').replace(MONTHS, ' ').replace(/\b(19|20)\d\d\b/g, ' ');
    const parts = clean.split(/\s*(?:—|–|-|\||:|,|·)\s*/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => /[a-z]{3}/.test(x));
    return parts[0] || '';
  }).filter((t) => t && t.split(' ').length <= 7 && !titleWords(t).some((w) => nameWords.has(w)));
}
/* Áreas vecinas: se suman a la búsqueda para no perder cargos con otro nombre. */
const NEIGHBORS = {
  'Control de gestión y finanzas': ['Costos y contabilidad', 'Datos e inteligencia de negocios', 'Gestión de proyectos'],
  'Costos y contabilidad': ['Control de gestión y finanzas', 'Administración y coordinación'],
  'Gestión de proyectos': ['Operaciones y mejora continua', 'Administración y coordinación'],
  'Operaciones y mejora continua': ['Gestión de proyectos', 'Logística y abastecimiento', 'Calidad y prevención'],
  'Logística y abastecimiento': ['Operaciones y mejora continua', 'Costos y contabilidad'],
  'Calidad y prevención': ['Operaciones y mejora continua', 'Mantenimiento'],
  'Mantenimiento': ['Operaciones y mejora continua', 'Calidad y prevención'],
  'Datos e inteligencia de negocios': ['Control de gestión y finanzas', 'Tecnología y desarrollo de software', 'Gestión de proyectos'],
  'Gestión académica y educación': ['Tecnología y desarrollo de software', 'Administración y coordinación', 'Personas y recursos humanos'],
  'Tecnología y desarrollo de software': ['Datos e inteligencia de negocios', 'Gestión de proyectos', 'Gestión académica y educación'],
  'Retail y gestión de tiendas': ['Comercial y ventas', 'Marketing y comunicaciones', 'Personas y recursos humanos'],
  'Administración y coordinación': ['Gestión de proyectos', 'Personas y recursos humanos'],
  'Personas y recursos humanos': ['Administración y coordinación'],
  'Comercial y ventas': ['Marketing y comunicaciones', 'Retail y gestión de tiendas', 'Atención y experiencia de clientes'],
  'Marketing y comunicaciones': ['Comercial y ventas', 'Retail y gestión de tiendas'],
  'Atención y experiencia de clientes': ['Comercial y ventas', 'Administración y coordinación'],
};
/* Cargos generales: traen ofertas de cualquier nombre; la afinidad con el CV decide cuáles se muestran. */
const GENERIC = ['analista', 'jefe', 'coordinador', 'encargado', 'ingeniero'];
const areaPrefs = () => LS.get('rp_areas', { on: [], off: [] });
let aqCache = { key: '' };
function cvAreas() {
  const prefs = areaPrefs();
  const key = state.cvs.map((c) => c.id + c.text.length).join('|') + JSON.stringify(prefs);
  if (aqCache.key === key) return aqCache;
  const t = norm(state.cvs.map((c) => c.text).join(' '));
  const roles = norm(state.cvs.flatMap((c) => cvRoleTitles(c.text)).join(' | '));
  const count = (s, w) => (s.match(new RegExp('(?:^|[^a-z0-9])' + reEsc(norm(w)) + '(?=$|[^a-z0-9])', 'g')) || []).length;
  const ranked = t.trim() ? AREAS.map(([area, search, sig]) => ({ area, search, n: sig.reduce((n, w) => n + count(t, w) + 3 * count(roles, w), 0) }))
    .filter((a) => a.n >= 2).sort((a, b) => b.n - a.n).filter((a, i, arr) => a.n >= arr[0].n * 0.4).slice(0, 3) : [];
  const detected = ranked.map((a) => a.area);
  const suggested = [...new Set(detected.flatMap((a) => NEIGHBORS[a] || []))].filter((a) => !detected.includes(a));
  const active = AREAS.map(([a]) => a).filter((a) => !prefs.off.includes(a) && (detected.includes(a) || suggested.includes(a) || prefs.on.includes(a)));
  const termsOf = (a) => AREAS.find(([x]) => x === a)[1];
  const main = [...new Set(detected.filter((a) => active.includes(a)).flatMap(termsOf))];
  const extra = [...new Set(active.filter((a) => !detected.includes(a)).map((a) => termsOf(a)[0]))];
  aqCache = {
    key, detected, suggested, active,
    titleQ: main, // para el calce del cargo solo cuentan las áreas de tu CV
    q: t.trim() ? [...new Set([...main, ...extra, ...GENERIC])] : [],
  };
  return aqCache;
}
const autoQueries = () => cvAreas().q;
function renderAreas() {
  const a = cvAreas();
  if (!state.cvs.length) { $('#autoQueries').textContent = 'Sube tus CV para saber en qué áreas buscar.'; return; }
  const chip = (x) => {
    const on = a.active.includes(x), why = a.detected.includes(x) ? 'de tu CV' : (a.suggested.includes(x) ? 'afín' : '');
    return `<button type="button" class="areachip ${on ? 'on' : ''}" data-area="${esc(x)}" title="${on ? 'Clic para no buscar en esta área' : 'Clic para sumar esta área'}">${on ? '✓ ' : '+ '}${esc(x)}${why ? ` <span class="meta">(${why})</span>` : ''}</button>`;
  };
  $('#autoQueries').innerHTML = `Busco amplio y te muestro solo lo que calza con tu CV. Áreas incluidas (clic para prender o apagar):
    <div class="chips">${AREAS.map(([x]) => x).sort((x, y) => a.active.includes(y) - a.active.includes(x)).map(chip).join('')}</div>
    <span class="meta">Además se buscan cargos generales (${GENERIC.join(', ')}) y todas las ofertas recientes del scraping; la afinidad con tu CV decide cuáles se muestran.</span>`;
}
$('#autoQueries').addEventListener('click', (e) => {
  const x = e.target.closest('[data-area]')?.dataset.area; if (!x) return;
  const p = areaPrefs(), on = cvAreas().active.includes(x);
  p.on = p.on.filter((y) => y !== x); p.off = p.off.filter((y) => y !== x);
  (on ? p.off : p.on).push(x);
  LS.set('rp_areas', p); renderAreas();
});
$('#cvFile').addEventListener('change', async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  for (const f of files) {
    $('#cvMsg').textContent = `Leyendo ${f.name}…`;
    try {
      const cv = await fileToCv(f);
      if (cv.text.length < 200) throw new Error('no se encontró texto (¿es un PDF escaneado como imagen?)');
      state.cvs.push(cv); saveCvs(); renderCvs();
      $('#cvMsg').textContent = `${f.name} cargado.`;
    } catch (err) { $('#cvMsg').textContent = `No se pudo leer ${f.name}: ${err.message}`; }
  }
});
$('#cvPasteBtn').addEventListener('click', () => { editingId = null; $('#cvName').value = ''; $('#cv').value = ''; $('#cvEditor').hidden = false; $('#cvName').focus(); });
$('#cvCancel').addEventListener('click', () => ($('#cvEditor').hidden = true));
$('#cvSave').addEventListener('click', () => {
  const text = tidyCv($('#cv').value), name = $('#cvName').value.trim() || 'CV ' + (state.cvs.length + 1);
  if (text.length < 50) { $('#cvMsg').textContent = 'Pega el texto completo del CV.'; return; }
  const ex = state.cvs.find((c) => c.id === editingId);
  if (ex) { ex.text = text; ex.name = name; } else state.cvs.push({ id: 'cv' + Date.now(), name, text });
  saveCvs(); $('#cvEditor').hidden = true; renderCvs();
});
$('#cvList').addEventListener('click', (e) => {
  const ed = e.target.dataset.cvedit, del = e.target.dataset.cvdel;
  if (ed) { const c = state.cvs.find((x) => x.id === ed); editingId = ed; $('#cvName').value = c.name; $('#cv').value = c.text; $('#cvEditor').hidden = false; }
  if (del && confirm('¿Quitar esta versión del CV de la plataforma?')) { state.cvs = state.cvs.filter((x) => x.id !== del); saveCvs(); renderCvs(); }
});
$('#skills').addEventListener('input', renderCvs);

/* ---------- perfil y condiciones ---------- */
function readProfileForm() {
  return {
    skills: splitList($('#skills').value),
    comunas: [...selComunas],
    mods: $$('input[name=mod]:checked').map((i) => i.value),
    minScore: Number($('#minScore').value) || 0,
    srcGob: $('#srcGob').checked, srcJobicy: $('#srcJobicy').checked, srcScrap: $('#srcScrap').checked,
    autoDaily: $('#autoDaily').checked,
  };
}
function fillProfileForm(p) {
  if (!p) return;
  $('#skills').value = (p.skills || []).join(', ');
  selComunas = new Set(p.comunas || p.cities || []); renderComunas();
  $$('input[name=mod]').forEach((i) => (i.checked = (p.mods || []).includes(i.value)));
  $('#minScore').value = p.minScore ?? 50; $('#minScoreVal').textContent = p.minScore ?? 50;
  $('#srcGob').checked = p.srcGob !== false; $('#srcJobicy').checked = p.srcJobicy !== false; $('#srcScrap').checked = p.srcScrap !== false;
  $('#autoDaily').checked = p.autoDaily !== false;
}
$('#minScore').addEventListener('input', (e) => ($('#minScoreVal').textContent = e.target.value));
$('#apiKey').value = localStorage.getItem('rp_apiKey') || '';
$('#apiKey').addEventListener('change', (e) => localStorage.setItem('rp_apiKey', e.target.value.trim()));
$('#saveProfile').addEventListener('click', () => {
  const p = readProfileForm();
  if (!state.cvs.length) { $('#saveMsg').textContent = 'Sube al menos una versión de tu CV.'; return; }
  if (!p.mods.length) { $('#saveMsg').textContent = 'Marca al menos una modalidad.'; return; }
  state.profile = p; LS.set('rp_profile', p);
  $('#saveMsg').textContent = 'Perfil guardado.';
  showTab('vacantes');
  runSearch();
});

/* ---------- fuentes de datos ---------- */
// Máximo 4 consultas a la vez y reintento si la API pide esperar (HTTP 429), para no saturar las fuentes.
let inFlight = 0; const waiting = [];
const slot = () => new Promise((res) => { if (inFlight < 4) { inFlight++; res(); } else waiting.push(res); });
const release = () => { const n = waiting.shift(); if (n) n(); else inFlight--; };
async function fetchJSON(url, timeoutMs = 20000) {
  await slot();
  try {
    for (let attempt = 0; ; attempt++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const r = await fetch(url, { signal: ctrl.signal });
        if (r.status === 429 && attempt < 3) { await new Promise((s) => setTimeout(s, 1500 * (attempt + 1))); continue; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } finally { clearTimeout(t); }
    }
  } finally { release(); }
}
async function loadIndicators() {
  try {
    const d = await fetchJSON('https://mindicador.cl/api/dolar'); const s = d.serie[0];
    state.usdClp = s.valor;
    $('#indicators').textContent = `Dólar observado ${fmtCLP(s.valor)} · ${fmtDate(s.fecha)} · mindicador.cl`;
  } catch { state.usdClp = null; $('#indicators').textContent = 'Dólar no disponible (mindicador.cl sin respuesta): sueldos en USD'; }
}
function gobModality(rm) {
  if (rm === 'fully_remote' || rm === 'remote_local' || rm === 'temporarily_remote') return 'remoto';
  if (rm === 'hybrid') return 'hibrido';
  return 'presencial';
}
async function fromGetOnBoard(q) {
  const url = `https://www.getonbrd.com/api/v0/search/jobs?query=${encodeURIComponent(q)}&per_page=50&expand=${encodeURIComponent('["company","location_cities"]')}`;
  const d = await fetchJSON(url);
  return (d.data || []).map((j) => {
    const a = j.attributes;
    const cities = (a.location_cities?.data || []).map((c) => c.attributes?.name).filter(Boolean);
    return {
      cities,
      id: 'gob:' + j.id, slug: j.id, source: 'Get on Board API',
      title: a.title, company: a.company?.data?.attributes?.name || '', url: j.links?.public_url || `https://www.getonbrd.com/jobs/${j.id}`,
      modality: gobModality(a.remote_modality), seniority: a.seniority?.data?.id ?? null,
      location: cities.join(', ') || [].concat(a.countries || []).join(', '), minUSD: a.min_salary || null, maxUSD: a.max_salary || null,
      date: a.published_at ? a.published_at * 1000 : null,
      text: [a.description, a.functions, a.desirable, a.benefits].map(htmlToText).join(' '),
      category: a.category_name || '',
    };
  });
}
const JOBICY_LEVEL = { entry: 2, junior: 2, midweight: 3, mid: 3, senior: 4, manager: 5, director: 5, lead: 5 };
function monthlyUSD(v, cur, period) { if (!v || (cur && cur !== 'USD')) return null; return period === 'monthly' ? v : Math.round(v / 12); }
async function fromJobicy(q) {
  const d = await fetchJSON(`https://jobicy.com/api/v2/remote-jobs?count=50&geo=latam&tag=${encodeURIComponent(q)}`);
  return (d.jobs || []).map((j) => ({
    id: 'jobicy:' + j.id, slug: String(j.id), source: 'Jobicy API',
    title: htmlToText(j.jobTitle), company: j.companyName, url: j.url,
    modality: 'remoto', seniority: JOBICY_LEVEL[norm(j.jobLevel)] ?? null, location: 'Remote · ' + (j.jobGeo || 'LATAM'),
    minUSD: monthlyUSD(j.annualSalaryMin ?? j.salaryMin, j.salaryCurrency, j.salaryPeriod),
    maxUSD: monthlyUSD(j.annualSalaryMax ?? j.salaryMax, j.salaryCurrency, j.salaryPeriod),
    date: j.pubDate ? Date.parse(j.pubDate) : null, text: htmlToText(j.jobDescription || j.jobExcerpt),
    category: Array.isArray(j.jobIndustry) ? j.jobIndustry.join(', ') : htmlToText(j.jobIndustry || ''),
  }));
}
async function loadScraped() { if (!state.scraped) state.scraped = await fetchJSON('data/vacantes_scraping.json'); return state.scraped; }
function fromScraped(d, queries) {
  const qs = queries ? queries.map(norm) : null;
  return (d.vacantes || []).filter((v) => !qs || qs.some((q) => norm(v.titulo + ' ' + v.resumen + ' ' + v.categoria).includes(q))).map((v) => {
    const u = norm(v.ubicacion);
    return {
      id: 'scrap:' + slugOf(v.url), slug: slugOf(v.url), source: 'Get on Board (scraping)', title: v.titulo, company: v.empresa, url: v.url,
      modality: u.includes('remote') || u.includes('remoto') ? 'remoto' : (u.includes('hybrid') || u.includes('hibrido') ? 'hibrido' : 'presencial'),
      seniority: null, location: v.ubicacion, minUSD: null, maxUSD: null, date: v.publicada ? Date.parse(v.publicada) : null,
      text: v.resumen + ' ' + v.beneficios, category: v.categoria,
    };
  });
}

/* ---------- evaluación: condiciones + mejor CV ---------- */
/* ---------- comunas ---------- */
const REG = window.REGIONES || [];
const COMUNA_REGION = new Map(REG.flatMap((r) => r.comunas.map((c) => [norm(c), r])));
let selComunas = new Set();
function renderComunas() {
  const sel = $('#regionSel');
  if (sel.options.length === 1) REG.forEach((r, i) => sel.add(new Option(r.region, i)));
  const r = REG[sel.value];
  $('#comunaList').innerHTML = r ? `<label class="chk"><input type="checkbox" data-allreg="${sel.value}" ${r.comunas.every((c) => selComunas.has(c)) ? 'checked' : ''}> <strong>Toda la región</strong></label>` +
    r.comunas.map((c) => `<label class="chk"><input type="checkbox" data-comuna="${esc(c)}" ${selComunas.has(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('') : '';
  if (state.profile) { state.profile.comunas = [...selComunas]; LS.set('rp_profile', state.profile); }
  $('#comunaChips').innerHTML = [...selComunas].map((c) => `<span class="chip">${esc(c)}<button type="button" data-rmcomuna="${esc(c)}" title="Quitar">×</button></span>`).join('');
}
$('#regionSel').addEventListener('change', renderComunas);
$('#comunaList').addEventListener('change', (e) => {
  const c = e.target.dataset.comuna, all = e.target.dataset.allreg;
  if (c) e.target.checked ? selComunas.add(c) : selComunas.delete(c);
  if (all != null) REG[all].comunas.forEach((x) => (e.target.checked ? selComunas.add(x) : selComunas.delete(x)));
  renderComunas();
});
$('#comunaChips').addEventListener('click', (e) => { const c = e.target.dataset.rmcomuna; if (c) { selComunas.delete(c); renderComunas(); } });
/* null = calza · 'unknown' = la oferta no dice el lugar · 'vaga:X' = solo dice la ciudad/región, no la comuna · otro texto = motivo de descarte */
function placeCheck(location, comunas) {
  if (!comunas.length) return null;
  const loc = norm(location || '');
  if (comunas.some((c) => hasTerm(loc, norm(c)))) return null;
  const anyComuna = [...COMUNA_REGION.keys()].some((c) => hasTerm(loc, c));
  const regs = new Set(comunas.map((c) => COMUNA_REGION.get(norm(c))).filter(Boolean));
  for (const r of regs) {
    const generic = hasTerm(loc, norm(r.region)) || (r.region.startsWith('Metropolitana') && /region metropolitana|\brm\b|gran santiago/.test(loc));
    if (generic || (hasTerm(loc, norm(r.capital)) && r.region.startsWith('Metropolitana'))) return 'vaga:' + r.capital;
  }
  if (!anyComuna && !/[a-z]/.test(loc.replace(/chile|remote|remoto|hybrid|hibrido|latam|presencial|[()·,]/g, ''))) return 'unknown';
  return `Comuna: ${location}`;
}

function evaluate(job, p) {
  const reasons = [];
  if (job.modality && p.mods.length && !p.mods.includes(job.modality)) reasons.push(`Modalidad ${MOD_LABEL[job.modality]}`);
  // Comuna: el trabajo remoto sirve desde cualquier comuna. Si la oferta no indica lugar, se mantiene y se avisa.
  job.cityUnknown = false; job.comunaVaga = '';
  const placeR = job.modality === 'remoto' ? null : placeCheck(job.location, p.comunas || p.cities || []);
  if (placeR === 'unknown') job.cityUnknown = true;
  else if (placeR && placeR.startsWith('vaga:')) job.comunaVaga = placeR.slice(5);
  else if (placeR) reasons.push(placeR);
  // Antigüedad máxima fija: un mes (el scraping trae la fecha de publicación de cada aviso).
  const maxAge = 30;
  if (job.date) {
    const days = Math.floor((Date.now() - job.date) / 864e5);
    job.ageDays = days;
    if (days > maxAge) reasons.push(`Publicada hace ${days} días`);
  }
  const byCv = state.cvs.map((c) => ({ cv: c, ...atsScore(job, c.text, p.skills) })).sort((a, b) => b.score - a.score);
  const best = byCv[0];
  const score = best ? best.score : 0;
  if (score < p.minScore) reasons.push(`Compatibilidad ${score}% < ${p.minScore}%`);
  return { ...job, byCv, best, score, reasons, ok: reasons.length === 0 };
}

/* ---------- búsqueda ---------- */
let running = false;
async function runSearch() {
  const p = state.profile;
  if (!p || running) return;
  running = true;
  const st = $('#status'); st.classList.remove('err');
  st.textContent = 'Buscando vacantes y midiendo compatibilidad con tus CV…';
  $('#results').innerHTML = '';
  const tasks = [];
  const queries = autoQueries();
  for (const q of queries) {
    if (p.srcGob) tasks.push(['Get on Board', fromGetOnBoard(q)]);
    if (p.srcJobicy && p.mods.includes('remoto')) tasks.push(['Jobicy', fromJobicy(q)]);
  }
  if (p.srcScrap) tasks.push(['Scraping', loadScraped().then((d) => fromScraped(d, null))]); // todas: decide la afinidad
  const settled = await Promise.allSettled(tasks.map((t) => t[1]));
  const errors = []; const byKey = new Map();
  settled.forEach((r, i) => {
    if (r.status === 'rejected') { errors.push(tasks[i][0]); return; }
    for (const j of r.value) {
      const key = j.source.startsWith('Get on Board') ? 'gob:' + j.slug : j.id;
      if (!byKey.has(key) || byKey.get(key).source === 'Get on Board (scraping)') byKey.set(key, { ...j, id: key });
    }
  });
  const now = new Date().toISOString(); let nuevas = 0;
  state.jobs = [...byKey.values()].map((j) => {
    const e = evaluate(j, p);
    if (!state.seen[e.id]) { state.seen[e.id] = now; e.isNew = !!state.lastRun; if (e.isNew && e.ok) nuevas++; }
    return e;
  });
  LS.set('rp_seen', state.seen); state.lastRun = now; LS.set('rp_lastRun', now);
  const okCount = state.jobs.filter((j) => j.ok).length;
  st.textContent = `${state.jobs.length} vacantes encontradas · ${okCount} cumplen tus condiciones · ${nuevas} nuevas · actualizado ${new Date().toLocaleString('es-CL')}`;
  renderFewHint(okCount);
  if (errors.length) { st.textContent += ` · Sin respuesta de: ${[...new Set(errors)].join(', ')} (se muestran las demás fuentes)`; st.classList.add('err'); }
  const b = $('#badgeNuevas'); b.hidden = !nuevas; b.textContent = nuevas;
  running = false;
  renderResults();
}

function renderResults() {
  const f = norm($('#filterText').value), showRej = $('#showRejected').checked, sort = $('#sortBy').value;
  const list = state.jobs.filter((j) => (showRej || j.ok) && (!f || norm(j.title + ' ' + j.company + ' ' + j.text).includes(f)));
  list.sort((a, b) => sort === 'date' ? (b.date || 0) - (a.date || 0) : sort === 'salary' ? (b.maxUSD || 0) - (a.maxUSD || 0) : (b.score - a.score) || ((b.date || 0) - (a.date || 0)));
  if (!list.length) { $('#results').innerHTML = `<p class="status">No hay vacantes que mostrar${state.jobs.length ? ' con estos filtros. Prueba «Mostrar las que no cumplen» o relaja tus condiciones.' : '.'}</p>`; return; }
  $('#results').innerHTML = list.map((j) => {
    const cls = j.score >= 60 ? 'hi' : j.score >= 35 ? 'mid' : 'lo';
    const sal = j.maxUSD ? (state.usdClp ? `${fmtCLP((j.minUSD || j.maxUSD) * state.usdClp)} – ${fmtCLP(j.maxUSD * state.usdClp)} / mes` : `USD ${j.minUSD || ''}–${j.maxUSD} / mes`) : 'Sueldo no publicado';
    const tr = state.tracker[j.id];
    const m = j.best?.matched || [], g = j.best?.missing || [];
    return `<article class="job ${j.ok ? '' : 'rejected'}">
      <div class="score ${cls}" title="Compatibilidad ATS con tu mejor CV">${j.score}%</div>
      <div>
        <h3>${esc(j.title)}</h3>
        <div class="meta">${esc(j.company)} · ${esc(j.location)} · ${MOD_LABEL[j.modality] || ''}${j.seniority ? ' · ' + SENIORITY[j.seniority] : ''} · ${sal}${j.date ? ' · ' + fmtDate(j.date) + (j.ageDays != null ? ` (hace ${j.ageDays} d)` : '') : ''}</div>
        ${j.best ? `<div class="bestcv">Mejor CV: ${esc(j.best.cv.name)}${j.byCv.length > 1 ? ` (de ${j.byCv.length} versiones)` : ''}</div>` : ''}
        <div class="tags">
          ${j.isNew ? '<span class="tag new">NUEVA</span>' : ''}${ageTag(j)}
          ${j.cityUnknown ? '<span class="tag gap">comuna no indicada</span>' : ''}${j.comunaVaga ? `<span class="tag gap">${esc(j.comunaVaga)} (comuna no indicada)</span>` : ''}
          <span class="tag src">${esc(j.source)}</span>
          ${m.slice(0, 8).map((s) => `<span class="tag match">✓ ${esc(s.label)}</span>`).join('')}
          ${g.slice(0, 6).map((s) => `<span class="tag gap">✗ ${esc(s.label)}</span>`).join('')}
          ${tr ? `<span class="st st-${tr.estado}">${tr.estado}</span>` : ''}
        </div>
        ${j.reasons.length ? `<div class="reasons">No cumple: ${j.reasons.map(esc).join(' · ')}</div>` : ''}
      </div>
      <div class="jobactions">
        <button class="small primary" data-act="cv" data-id="${esc(j.id)}">✎ CV para ATS</button>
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

/* ---------- oferta pegada a mano ---------- */
$('#pasteJob').addEventListener('click', () => $('#jobModal').showModal());
$('#closeJobModal').addEventListener('click', () => $('#jobModal').close());
$('#pjGo').addEventListener('click', () => {
  const title = $('#pjTitle').value.trim(), text = $('#pjText').value.trim();
  if (!state.cvs.length) { $('#pjMsg').textContent = 'Primero sube tu CV en «Mi perfil».'; return; }
  if (!title || text.length < 80) { $('#pjMsg').textContent = 'Escribe el cargo y pega la descripción completa.'; return; }
  const p = state.profile || readProfileForm();
  const job = evaluate({ id: 'manual:' + Date.now(), source: 'Oferta pegada', title, company: $('#pjCompany').value.trim() || 'la empresa', url: $('#pjUrl').value.trim(), modality: null, seniority: null, location: '', text, category: '' }, { ...p, minScore: 0, mods: [], comunas: [] });
  state.jobs.unshift(job); $('#jobModal').close(); renderResults(); openCvModal(job);
});

/* ---------- postulación y seguimiento ---------- */
function track(job, estado) {
  const prev = state.tracker[job.id];
  state.tracker[job.id] = { job: { id: job.id, title: job.title, company: job.company, source: job.source, url: job.url, score: job.score, cv: job.best?.cv.name }, estado, fecha: new Date().toISOString(), notas: prev?.notas || '' };
  LS.set('rp_tracker', state.tracker); updateTrackerBadge();
}
function applyTo(job) {
  if (job.url) window.open(job.url, '_blank', 'noopener');
  setTimeout(() => {
    if (confirm(`${job.url ? 'Se abrió la oferta en su sitio original.\n\n' : ''}¿Completaste la postulación a «${job.title}»? (Aceptar = marcar como postulada)`)) { track(job, 'postulada'); renderResults(); }
    else if (!state.tracker[job.id]) { track(job, 'guardada'); renderResults(); }
  }, 600);
}
const ESTADOS = ['guardada', 'postulada', 'en revisión', 'pruebas', 'entrevista', 'oferta', 'descartada', 'sin respuesta'];
const ACTIVE = new Set(['postulada', 'en revisión', 'pruebas', 'entrevista', 'oferta']);
function updateTrackerBadge() { const n = Object.values(state.tracker).filter((t) => ACTIVE.has(t.estado)).length; const b = $('#badgePost'); b.hidden = !n; b.textContent = n; }
const stClass = (s) => 'st-' + norm(s).replace(/\s+/g, '-');
function renderTracker() {
  const items = Object.entries(state.tracker).sort((a, b) => (b[1].ultima || b[1].fecha).localeCompare(a[1].ultima || a[1].fecha));
  const active = items.filter(([, t]) => ACTIVE.has(t.estado));
  const pend = items.filter(([, t]) => t.pendiente && ACTIVE.has(t.estado));
  const count = (s) => items.filter(([, t]) => t.estado === s).length;
  $('#trackerSummary').innerHTML = items.length ? `<strong>${active.length}</strong> procesos activos · ${count('pruebas')} con pruebas · ${count('entrevista')} en entrevista · ${count('oferta')} con oferta · ${count('descartada')} descartados${state.mailSync ? ` · correo sincronizado el ${new Date(state.mailSync).toLocaleString('es-CL')}` : ''}` +
    (pend.length ? `<div class="pending"><strong>Tienes ${pend.length} pendiente(s):</strong><ul>${pend.map(([, t]) => `<li><strong>${esc(t.job.company)}</strong> — ${esc(t.job.title)}: ${esc(t.pendiente)}</li>`).join('')}</ul></div>` : '') : '';
  if (!items.length) { $('#tracker').innerHTML = '<p class="status">Aún no hay postulaciones. Guarda ofertas desde «Vacantes» o importa el seguimiento de tu correo.</p>'; return; }
  $('#tracker').innerHTML = `<div class="tablewrap"><table><thead><tr><th>Cargo</th><th>Empresa</th><th>Portal</th><th>Estado</th><th>Etapa / próximo paso</th><th>Postulada</th><th>Última novedad</th><th>Notas</th><th></th></tr></thead><tbody>
    ${items.map(([id, t]) => `<tr>
      <td>${t.job.url ? `<a href="${esc(t.job.url)}" target="_blank" rel="noopener">${esc(t.job.title)}</a>` : esc(t.job.title)}${t.job.score != null ? `<div class="meta">Compat. ${t.job.score}%${t.job.cv ? ' · ' + esc(t.job.cv) : ''}</div>` : ''}</td>
      <td>${esc(t.job.company)}</td><td>${esc(t.job.source || '')}</td>
      <td><select data-id="${esc(id)}" class="estado ${stClass(t.estado)}">${[...new Set([...ESTADOS, t.estado])].map((s) => `<option ${s === t.estado ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td>${esc(t.etapa || '')}${t.pendiente ? `<div class="reasons">Pendiente: ${esc(t.pendiente)}</div>` : ''}</td>
      <td>${fmtDate(t.fecha)}</td>
      <td>${t.ultima ? fmtDate(t.ultima) : ''}${t.correo ? ` · <a href="${esc(t.correo)}" target="_blank" rel="noopener">ver correo</a>` : ''}</td>
      <td><input data-id="${esc(id)}" class="notas" value="${esc(t.notas)}" placeholder="Notas…"></td>
      <td><button class="small" data-del="${esc(id)}">Quitar</button></td></tr>`).join('')}
  </tbody></table></div>`;
}
/* Importa el seguimiento que la tarea diaria arma leyendo tu Gmail (seguimiento.json). */
$('#mailFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const list = Array.isArray(d) ? d : d.procesos || [];
    let nuevos = 0, act = 0;
    for (const p of list) {
      if (!p.empresa || !p.cargo) continue;
      const id = 'mail:' + norm(p.empresa + '|' + p.cargo).replace(/[^a-z0-9|]+/g, '-');
      const prev = state.tracker[id];
      prev ? act++ : nuevos++;
      state.tracker[id] = {
        job: { id, title: p.cargo, company: p.empresa, source: p.portal || 'Correo', url: p.link_oferta || prev?.job.url || '', score: prev?.job.score ?? null, cv: prev?.job.cv },
        estado: ESTADOS.includes(p.estado) ? p.estado : (prev?.estado || 'postulada'),
        etapa: p.etapa || '', pendiente: p.pendiente || '', fecha: p.fecha_postulacion || p.ultima_novedad || new Date().toISOString(),
        ultima: p.ultima_novedad || '', correo: p.link_correo || '', notas: prev?.notas || '',
      };
    }
    state.mailSync = d.actualizado || new Date().toISOString(); LS.set('rp_mailSync', state.mailSync);
    LS.set('rp_tracker', state.tracker); updateTrackerBadge(); renderTracker();
    $('#mailMsg').textContent = `Importado: ${nuevos} procesos nuevos, ${act} actualizados.`;
  } catch (err) { $('#mailMsg').textContent = 'No se pudo leer el archivo: ' + err.message; }
});
$('#tracker').addEventListener('change', (e) => {
  const id = e.target.dataset.id; if (!id || !state.tracker[id]) return;
  if (e.target.classList.contains('estado')) state.tracker[id].estado = e.target.value;
  if (e.target.classList.contains('notas')) state.tracker[id].notas = e.target.value;
  LS.set('rp_tracker', state.tracker); updateTrackerBadge();
});
$('#tracker').addEventListener('click', (e) => { const id = e.target.dataset.del; if (!id) return; delete state.tracker[id]; LS.set('rp_tracker', state.tracker); updateTrackerBadge(); renderTracker(); });

/* ---------- CV adaptado para ATS ---------- */
const SECTION_RE = /^(perfil( profesional)?|resumen( profesional)?|sobre mi|experiencia( laboral| profesional)?|formacion( academica)?|educacion|estudios|antecedentes academicos|cursos( y certificaciones)?|certificaciones|competencias( clave)?|habilidades|herramientas|idiomas|conocimientos|otros)\b/;
function isHeader(line) { const n = norm(line).trim(); return n.length < 45 && SECTION_RE.test(n) && !line.includes(':') && !/[.,;]$/.test(line.trim()); }
const isRole = (l) => (/(—|–| - |\|)/.test(l) && /(19|20)\d\d/.test(l) || /(19|20)\d\d\s*[-–—]\s*((19|20)\d\d|actual|present)/i.test(l)) && l.length < 160;

function parseCv(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const head = []; const sections = []; let cur = null;
  for (const l of lines) {
    if (isHeader(l)) { cur = { title: l.toUpperCase(), key: norm(l), lines: [] }; sections.push(cur); }
    else if (cur) cur.lines.push(l); else head.push(l);
  }
  return { head, sections };
}
const bulletHits = (l, req) => req.reduce((n, r) => n + (r.v.some((v) => hasTerm(norm(l), v)) ? 1 : 0), 0);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* Devuelve bloques [{t:'name'|'headline'|'contact'|'h'|'p'|'role'|'ctx'|'bullet', s}] */
function buildAtsBlocks(job, cv, confirmed, res) {
  const { head, sections } = parseCv(cv.text);
  const reqAll = [...res.matched, ...confirmed];
  const blocks = [];
  const name = head[0] || 'Nombre Apellido';
  const contact = head.find((l) => /@|\+?\d[\d\s]{7,}/.test(l)) || '';
  const origTitle = head.find((l) => l !== name && l !== contact) || '';
  blocks.push({ t: 'name', s: name });
  blocks.push({ t: 'headline', s: origTitle && !norm(origTitle).includes(norm(job.title)) ? `${job.title} | ${origTitle}` : (origTitle || job.title) });
  if (contact) blocks.push({ t: 'contact', s: contact });
  const perfil = sections.find((s) => /^(perfil|resumen|sobre mi)/.test(s.key));
  if (perfil) { blocks.push({ t: 'h', s: 'PERFIL PROFESIONAL' }); blocks.push({ t: 'p', s: perfil.lines.join(' ') }); }
  if (reqAll.length) {
    blocks.push({ t: 'h', s: 'COMPETENCIAS CLAVE PARA EL CARGO' });
    blocks.push({ t: 'p', s: reqAll.map((r) => cap(r.jobWord)).join(' · ') });
  }
  const exp = sections.find((s) => s.key.startsWith('experiencia'));
  if (exp) {
    blocks.push({ t: 'h', s: 'EXPERIENCIA LABORAL' });
    let group = null; const groups = [];
    for (const l of exp.lines) {
      if (isRole(l)) { group = { role: l, ctx: null, bullets: [] }; groups.push(group); continue; }
      if (!group) { group = { role: '', ctx: null, bullets: [] }; groups.push(group); }
      if (!group.ctx && !group.bullets.length && !l.startsWith('• ')) group.ctx = l;
      else group.bullets.push(l.replace(/^•\s*/, ''));
    }
    for (const g of groups) {
      if (g.role) blocks.push({ t: 'role', s: g.role });
      if (g.ctx) blocks.push({ t: 'ctx', s: g.ctx });
      g.bullets.map((b, i) => ({ b, i, h: bulletHits(b, reqAll) })).sort((a, b) => b.h - a.h || a.i - b.i).forEach((x) => blocks.push({ t: 'bullet', s: x.b }));
    }
  }
  for (const s of sections) {
    if (s === perfil || s === exp) continue;
    blocks.push({ t: 'h', s: s.title });
    s.lines.forEach((l) => blocks.push({ t: l.startsWith('• ') || s.lines.length > 1 ? 'bullet' : 'p', s: l.replace(/^•\s*/, '') }));
  }
  if (!sections.length) { blocks.push({ t: 'h', s: 'CONTENIDO DEL CV' }); cv.text.split('\n').slice(head.length).forEach((l) => blocks.push({ t: 'p', s: l })); }
  return blocks;
}
const blocksToText = (blocks) => blocks.map((b) => b.t === 'h' ? '\n' + b.s : b.t === 'bullet' ? '• ' + b.s : b.t === 'role' ? '\n' + b.s : b.s).join('\n').trim();

async function downloadDocx(blocks, filename) {
  await loadScript('https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js');
  const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } = window.docx;
  const font = 'Calibri';
  const para = (b) => {
    switch (b.t) {
      case 'name': return new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: b.s, bold: true, size: 32, font })] });
      case 'headline': return new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: b.s, size: 22, font })] });
      case 'contact': return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: b.s, size: 20, font })] });
      case 'h': return new Paragraph({ spacing: { before: 200, after: 80 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '1F4E8C', space: 1 } }, children: [new TextRun({ text: b.s, bold: true, size: 22, font, color: '1F4E8C' })] });
      case 'role': return new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: b.s, bold: true, size: 21, font })] });
      case 'ctx': return new Paragraph({ children: [new TextRun({ text: b.s, italics: true, size: 20, font })] });
      case 'bullet': return new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: b.s, size: 21, font })] });
      default: return new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: b.s, size: 21, font })] });
    }
  };
  const doc = new Document({ sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children: blocks.map(para) }] });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function coverLetter(job, res, name) {
  const top = res.matched.slice(0, 3).map((r) => r.jobWord);
  return `Estimado equipo de ${job.company}:\n\nLes escribo para postular al cargo de ${job.title}. ` +
    `Mi experiencia en ${top.join(', ') || '[tus áreas principales]'} se alinea con lo que buscan, y me motiva aportar en ${job.company}.\n\n` +
    `[Agrega aquí un logro concreto con cifras relacionado con ${top[0] || 'tu principal competencia'}.]\n\n` +
    `Quedo disponible para conversar cuando estimen conveniente.\n\nSaludos cordiales,\n${name}`;
}

async function aiTailor(job, cv, key, confirmed) {
  const prompt = `Eres experto en reclutamiento y en sistemas ATS en Chile. Adapta el CV a la oferta para maximizar su compatibilidad con el filtro ATS.
Reglas estrictas: NO inventes experiencia, cargos, cifras, títulos ni habilidades. Solo reordena, reformula y usa las palabras exactas de la oferta para describir lo que YA está en el CV. Puedes incluir estas habilidades que la persona confirmó tener: ${confirmed.map((c) => c.label).join(', ') || 'ninguna'}. Formato ATS: texto simple, secciones estándar (PERFIL PROFESIONAL, COMPETENCIAS CLAVE, EXPERIENCIA LABORAL, FORMACIÓN ACADÉMICA, CURSOS), viñetas con "• ", sin tablas ni columnas. Escribe en español (o inglés si la oferta está en inglés).
Devuelve SOLO un JSON válido: {"cv": "CV adaptado completo", "carta": "carta breve (máx. 180 palabras)", "brechas": ["requisito que falta", ...]}
<oferta>Cargo: ${job.title}\nEmpresa: ${job.company}\n${(job.text || '').slice(0, 6000)}</oferta>
<cv_original>${cv.text.slice(0, 9000)}</cv_original>`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || 'HTTP ' + r.status);
  const txt = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('La IA no devolvió el formato esperado');
  return JSON.parse(m[0]);
}

function openCvModal(job) {
  const dlg = $('#cvModal');
  $('#cvModalTitle').textContent = `CV para ATS · ${job.title} — ${job.company}`;
  if (!state.cvs.length) { $('#cvModalBody').innerHTML = '<p>Primero sube tu CV en la pestaña «Mi perfil».</p>'; dlg.showModal(); return; }
  const p = state.profile || readProfileForm();
  let sel = job.best.cv.id;
  const confirmed = new Set();
  const key = localStorage.getItem('rp_apiKey');

  const draw = () => {
    const r = job.byCv.find((x) => x.cv.id === sel);
    const conf = r.missing.filter((m) => confirmed.has(m.label));
    const blocks = buildAtsBlocks(job, r.cv, conf, r);
    const total = r.matched.length + r.missing.length;
    const newScore = atsScore(job, job.title + '\n' + r.cv.text, [...(p.skills || []), ...conf.map((c) => c.jobWord)]).score;
    const yearsLine = r.years ? `<li>ⓘ La oferta pide ${r.years} año(s) de experiencia: revisa que tu CV lo muestre claramente.</li>` : '';
    $('#cvModalBody').innerHTML = `
      <h3>Compatibilidad por versión de tu CV</h3>
      <div class="ats-grid">${job.byCv.map((x) => `<button class="ats-v ${x.cv.id === sel ? 'best' : ''}" data-sel="${x.cv.id}"><b>${x.score}%</b>${esc(x.cv.name)}${x.cv.id === job.best.cv.id ? ' · recomendada' : ''}</button>`).join('')}</div>
      <ul class="checks">
        <li>${r.kwPct >= 0.6 ? '✅' : '⚠️'} Palabras clave de la oferta en tu CV: <strong>${r.matched.length} de ${total}</strong> (los ATS suelen filtrar bajo ~60–70%).</li>
        <li>${r.titlePct >= 0.5 ? '✅' : '⚠️'} Cargo de la oferta en tu CV: ${r.titleHit.length}/${r.titleWords.length} palabras del título. La versión adaptada pone el cargo exacto en el encabezado.</li>
        ${yearsLine}
        <li>✅ Formato ATS: el .docx generado usa una columna, sin tablas, imágenes ni gráficos, con títulos de sección estándar.</li>
      </ul>
      <p><strong>Coinciden:</strong> ${r.matched.map((m) => `<span class="tag match">✓ ${esc(m.label)}</span>`).join(' ') || '—'}</p>
      ${r.missing.length ? `<p><strong>Faltan en tu CV</strong> — marca solo las que <u>sí tienes</u> para incluirlas con las palabras de la oferta:</p>
      <p>${r.missing.map((m) => `<label class="gapchk"><input type="checkbox" data-gap="${esc(m.label)}" ${confirmed.has(m.label) ? 'checked' : ''}> ${esc(m.label)}</label>`).join(' ')}</p>` : ''}
      <p class="hint">Compatibilidad estimada de la versión adaptada (cargo en el encabezado${conf.length ? " + habilidades que marcaste" : ""}): <strong>${Math.min(100, newScore)}%</strong> (antes ${r.score}%).</p>
      <div class="actions">${key ? '<button id="aiBtn">✨ Reescribir con IA (Claude)</button>' : '<span class="hint">Para reescritura con IA, agrega tu API key en «Mi perfil».</span>'}<span class="hint" id="aiMsg"></span></div>
      <h3>CV adaptado para el ATS (editable)</h3>
      <textarea id="outCv" rows="16">${esc(blocksToText(blocks))}</textarea>
      <div class="actions"><button class="small primary" id="dlDocx">⬇ Descargar .docx (ATS)</button><button class="small" data-copy="outCv">Copiar</button><button class="small" data-dl="outCv">Descargar .txt</button></div>
      <h3>Carta de presentación</h3><textarea id="outCarta" rows="8">${esc(coverLetter(job, r, blocks[0].s))}</textarea>
      <div class="actions"><button class="small" data-copy="outCarta">Copiar</button><button class="small" data-dl="outCarta">Descargar .txt</button>
      <button class="small primary" id="goApply">↗ Ir a postular</button></div>`;

    $$('[data-sel]', dlg).forEach((b) => (b.onclick = () => { sel = b.dataset.sel; draw(); }));
    $$('[data-gap]', dlg).forEach((c) => (c.onchange = () => { c.checked ? confirmed.add(c.dataset.gap) : confirmed.delete(c.dataset.gap); draw(); }));
    $('#goApply').onclick = () => { dlg.close(); job.best = r; applyTo(job); };
    $('#dlDocx').onclick = async () => {
      const edited = $('#outCv').value.trim() !== blocksToText(blocks);
      const bl = edited ? $('#outCv').value.split('\n').filter((l) => l.trim()).map((l) => ({ t: l.startsWith('• ') ? 'bullet' : (l === l.toUpperCase() && l.length < 45 ? 'h' : 'p'), s: l.replace(/^•\s*/, '') })) : blocks;
      try { await downloadDocx(bl, `CV_${blocks[0].s}_${job.company}.docx`.replace(/[^\wáéíóúñÁÉÍÓÚÑ.\-]+/g, '_')); } catch (e) { alert('No se pudo generar el .docx: ' + e.message); }
    };
    const aiBtn = $('#aiBtn');
    if (aiBtn) aiBtn.onclick = async () => {
      aiBtn.disabled = true; $('#aiMsg').textContent = 'Reescribiendo con IA…';
      try {
        const out = await aiTailor(job, r.cv, key, conf);
        $('#outCv').value = out.cv || ''; $('#outCarta').value = out.carta || '';
        $('#aiMsg').textContent = (out.brechas?.length ? 'Brechas: ' + out.brechas.join('; ') + '. ' : '') + 'Revisa el texto antes de usarlo.';
      } catch (err) { $('#aiMsg').textContent = 'No se pudo usar la IA: ' + err.message; } finally { aiBtn.disabled = false; }
    };
    $$('[data-copy]', dlg).forEach((b) => (b.onclick = () => { navigator.clipboard.writeText($('#' + b.dataset.copy).value); b.textContent = 'Copiado ✓'; }));
    $$('[data-dl]', dlg).forEach((b) => (b.onclick = () => download(`${b.dataset.dl === 'outCv' ? 'CV' : 'Carta'}_${job.company}.txt`.replace(/[^\w.\-]+/g, '_'), $('#' + b.dataset.dl).value, 'text/plain')));
  };
  draw();
  dlg.showModal();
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
  const rows = [['cargo', 'empresa', 'fuente', 'modalidad', 'nivel', 'ubicacion', 'sueldo_max_usd', 'compatibilidad_ats', 'mejor_cv', 'cumple', 'coincidencias', 'faltantes', 'url']];
  state.jobs.forEach((j) => rows.push([j.title, j.company, j.source, MOD_LABEL[j.modality] || '', SENIORITY[j.seniority] || '', j.location, j.maxUSD || '', j.score, j.best?.cv.name || '', j.ok ? 'sí' : 'no', (j.best?.matched || []).map((m) => m.label).join('; '), (j.best?.missing || []).map((m) => m.label).join('; '), j.url]));
  download('vacantes.csv', rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
});
$('#exportTracker').addEventListener('click', () => {
  const rows = [['cargo', 'empresa', 'portal', 'estado', 'etapa', 'pendiente', 'fecha_postulacion', 'ultima_novedad', 'cv_usado', 'compatibilidad', 'notas', 'url']];
  Object.values(state.tracker).forEach((t) => rows.push([t.job.title, t.job.company, t.job.source, t.estado, t.etapa, t.pendiente, t.fecha, t.ultima, t.job.cv, t.job.score, t.notas, t.job.url]));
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
    $('#scrapFilter').addEventListener('input', draw); draw();
  } catch (e) { $('#scrapMeta').textContent = 'No se pudo cargar data/vacantes_scraping.json (' + e.message + ').'; }
}

/* ---------- inicio ---------- */
(async function init() {
  fillProfileForm(state.profile); renderComunas();
  renderCvs();
  updateTrackerBadge();
  renderScraped();
  await loadIndicators();
  if (state.profile && state.cvs.length) {
    showTab('vacantes');
    if (state.profile.autoDaily) runSearch();
    else $('#status').textContent = `Última búsqueda: ${state.lastRun ? new Date(state.lastRun).toLocaleString('es-CL') : 'nunca'}. Presiona «Buscar ahora».`;
  }
})();

/* ---------- otras plataformas: enlaces de búsqueda (sin scraping) ---------- */
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const PORTALS = [
  ['LinkedIn', (q, c) => `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&location=${encodeURIComponent((c ? c + ', ' : '') + 'Chile')}&f_TPR=r2592000`],
  ['Indeed', (q, c) => `https://cl.indeed.com/jobs?q=${encodeURIComponent(q)}&l=${encodeURIComponent(c)}&fromage=30`],
  ['Computrabajo', (q, c) => `https://cl.computrabajo.com/trabajo-de-${slug(q)}${c ? '-en-' + slug(c) : ''}`],
  ['Laborum', (q, c) => `https://www.laborum.cl/empleos-busqueda-${slug(q + ' ' + c)}.html`],
  ['Trabajando', (q, c) => `https://www.trabajando.cl/trabajo-empleo/${encodeURIComponent((q + ' ' + c).trim())}`],
  ['Chiletrabajos', (q, c) => `https://www.chiletrabajos.cl/encuentra-un-empleo?2=${encodeURIComponent((q + ' ' + c).trim())}`],
];
function renderPortals() {
  const qs = [...cvAreas().titleQ, ...cvAreas().q.filter((x) => !GENERIC.includes(x))].filter((x, i, a) => a.indexOf(x) === i), cs = [...selComunas];
  const qSel = $('#ptQuery'), cSel = $('#ptComuna'); const q0 = qSel.value, c0 = cSel.value;
  qSel.innerHTML = qs.map((q) => `<option ${q === q0 ? 'selected' : ''}>${esc(q)}</option>`).join('') || '<option value="">(sube tus CV)</option>';
  cSel.innerHTML = '<option value="">Todo Chile</option>' + cs.map((c) => `<option ${c === c0 ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const q = qSel.value, c = cSel.value;
  $('#ptLinks').innerHTML = q ? PORTALS.map(([n, f]) => `<a class="btn small" href="${esc(f(q, c))}" target="_blank" rel="noopener">${n} ↗</a>`).join('') : '';
}
$('#ptQuery').addEventListener('change', renderPortals);
$('#ptComuna').addEventListener('change', renderPortals);
$('#portalsBox').addEventListener('toggle', renderPortals);

/* Buscador de comunas: escribir y elegir de la lista agrega la comuna directamente. */
(function setupComunaSearch() {
  const dl = $('#comunasDL');
  dl.innerHTML = REG.flatMap((r) => r.comunas.map((c) => `<option value="${esc(c)}">${esc(r.region)}</option>`)).join('');
  const add = () => {
    const v = norm($('#comunaSearch').value.trim()); if (!v) return;
    const r = COMUNA_REGION.get(v); if (!r) return;
    const c = r.comunas.find((x) => norm(x) === v);
    selComunas.add(c); $('#comunaSearch').value = '';
    $('#regionSel').value = String(REG.indexOf(r)); renderComunas();
  };
  $('#comunaSearch').addEventListener('change', add);
  $('#comunaSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
})();

/* Antigüedad visible en cada vacante */
function ageTag(j) {
  if (j.ageDays == null) return j.source === 'Oferta pegada' ? '' : '<span class="tag age unk">fecha de publicación no indicada</span>';
  const d = j.ageDays, txt = d <= 0 ? 'Publicada hoy' : d === 1 ? 'Publicada ayer' : `Publicada hace ${d} días`;
  return `<span class="tag age ${d <= 7 ? 'fresh' : d <= 30 ? '' : 'old'}">${txt}</span>`;
}

/* ---------- portales de empleo propios de empresas grandes (enlaces revisados el 12-12-2026) ---------- */
const COMPANIES = [
  ['Nestlé', 'https://www.nestle.cl/trabajos/buscar-trabajos'],
  ['Coca-Cola Andina', 'https://www.koandina.com/trabaja-con-nosotros/'],
  ['CCU', 'https://www.trabajaenccu.cl/'],
  ['Carozzi', 'https://carozzi.trabajando.cl/'],
  ['Agrosuper', 'https://www.agrosuper.cl/personas/'],
  ['CMPC', 'https://www.cmpc.com/trabaja-con-nosotros/'],
  ['Arauco', 'https://jobs.arauco.com/'],
  ['Codelco', 'https://www.codelco.com/trabaja-en-codelco'],
  ['Cencosud', 'http://empleos.cencosud.com/'],
  ['Walmart Chile', 'https://postulawalmartchile.cl/'],
  ['Falabella / Sodimac', ''], ['Concha y Toro', ''], ['Entel', ''], ['Copec', ''], ['Banco de Chile', ''], ['Santander', ''], ['BCI', ''],
  ['LATAM', ''], ['Enel', ''], ['Soprole', ''], ['Watt\'s', ''], ['Empresas SB', ''],
];
function renderCompanies() {
  const c = $('#ptComuna')?.value || '';
  const li = (n) => `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(n.split(' / ')[0])}&location=${encodeURIComponent((c ? c + ', ' : '') + 'Chile')}&f_TPR=r2592000`;
  $('#companyLinks').innerHTML = COMPANIES.map(([n, u]) => `<span class="company"><strong>${esc(n)}</strong>
    ${u ? `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener">Portal de empleo ↗</a>` : ''}
    <a class="btn small" href="${esc(li(n))}" target="_blank" rel="noopener">En LinkedIn ↗</a></span>`).join('') +
    `<span class="company"><strong>Sector público y bolsa estatal</strong> <a class="btn small" href="https://www.empleospublicos.cl/" target="_blank" rel="noopener">Empleos Públicos ↗</a> <a class="btn small" href="https://bne.gob.cl/buscar-empleo" target="_blank" rel="noopener">Bolsa Nacional de Empleo ↗</a></span>`;
}
$('#ptComuna').addEventListener('change', renderCompanies);
$('#portalsBox').addEventListener('toggle', renderCompanies);

/* Cuando las fuentes automáticas traen pocas vacantes para el perfil, se ofrecen a la vista los portales ya filtrados. */
function renderFewHint(okCount) {
  const box = $('#fewHint'); if (!box) return;
  if (okCount >= 5 || !state.cvs.length) { box.hidden = true; return; }
  const det = cvAreas().detected.map((a) => AREAS.find(([x]) => x === a)[1]);
  const terms = [...new Set([...det.map((t) => t[0]), ...det.map((t) => t[1])])].filter(Boolean).slice(0, 4);
  const comunas = [...selComunas].slice(0, 3); const places = comunas.length ? comunas : [''];
  const pick = ['LinkedIn', 'Indeed', 'Computrabajo', 'Laborum'];
  box.hidden = false;
  box.innerHTML = `<strong>Las fuentes automáticas (Get on Board y Jobicy, sobre todo de tecnología) tienen ${okCount ? 'pocas' : 'ninguna'} vacante${okCount === 1 ? '' : 's'} para tu perfil${comunas.length ? ' en tus comunas' : ''}.</strong>
    Los portales grandes no permiten que esta página los lea sola, pero aquí tienes sus buscadores ya filtrados con tu área y comuna (último mes):
    <div class="fewgrid">${terms.flatMap((t) => places.map((c) => `<div class="fewrow"><span><strong>${esc(t)}</strong>${c ? ' · ' + esc(c) : ''}</span>
      ${PORTALS.filter(([n]) => pick.includes(n)).map(([n, f]) => `<a class="btn small" href="${esc(f(t, c))}" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</div>`)).join('')}</div>
    <span class="meta">Más opciones: <a href="https://bne.gob.cl/buscar-empleo" target="_blank" rel="noopener">Bolsa Nacional de Empleo</a>, Trabajando, Chiletrabajos y portales de empresas en el recuadro «Buscar también en…».</span>`;
}

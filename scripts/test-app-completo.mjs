/**
 * PRUEBA COMPLETA DE LA APLICACIÓN (capa de datos y servicios)
 * Verifica cada paso que hace un usuario real.
 */

import { createClient } from '@supabase/supabase-js';

const URL = 'https://lizdcgchdwoejgvsywnn.supabase.co';
const ANON = 'sb_publishable_p4IjzNJ1U0sdXkCm0C78bw_3OC3LcoN';

// Cliente tal como lo usa el navegador (clave pública + RLS)
const sb = createClient(URL, ANON, { auth: { persistSession: false } });

let pass = 0, fail = 0;
const problems = [];

function ok(name, detail = '') {
  pass++;
  console.log(`  ✅ ${name}${detail ? ' — ' + detail : ''}`);
}
function ko(name, detail = '') {
  fail++;
  problems.push(`${name}: ${detail}`);
  console.log(`  ❌ ${name}${detail ? ' — ' + detail : ''}`);
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 1. CARGA DE EXÁMENES POR TITULACIÓN');
console.log('█'.repeat(70));

const LICENSE = ['PER', 'PNB', 'PY', 'CY'];
const examsByLicense = {};

for (const lic of LICENSE) {
  const { data, error } = await sb.from('exams')
    .select('id, title, region, year, month, pdf_url, pdf_url_navigation, solutions_url, license_type, license')
    .eq('is_active', true)
    .eq('license_type', lic);

  if (error) { ko(`${lic}: carga de exámenes`, error.message); continue; }
  examsByLicense[lic] = data || [];
  if (data.length > 0) ok(`${lic}: ${data.length} exámenes`);
  else ko(`${lic}: sin exámenes`);
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 2. PREGUNTAS DE UN EXAMEN REAL (lo que hace al pulsar "Empezar")');
console.log('█'.repeat(70));

for (const lic of LICENSE) {
  const exam = examsByLicense[lic]?.[0];
  if (!exam) continue;

  const { data: qs, error } = await sb.from('questions')
    .select('*')
    .eq('exam_id', exam.id);

  if (error) { ko(`${lic}: preguntas del examen`, error.message); continue; }
  if (!qs?.length) { ko(`${lic}: examen sin preguntas`, `exam ${exam.id}`); continue; }

  const conOpciones = qs.filter(q => {
    const v = Array.isArray(q.options) ? q.options : Object.values(q.options || {});
    return v.length === 4 && v.every(x => x && String(x).trim());
  }).length;
  const conRespuesta = qs.filter(q => q.correct_index !== null && q.correct_index !== undefined).length;
  const conModulo = qs.filter(q => q.module).length;

  const okAll = conOpciones === qs.length && conRespuesta === qs.length;
  if (okAll) {
    ok(`${lic}: ${qs.length} preguntas completas`, `${conModulo}/${qs.length} con módulo`);
  } else {
    ko(`${lic}: datos incompletos`,
       `opciones ${conOpciones}/${qs.length}, respuestas ${conRespuesta}/${qs.length}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 3. MODO ALEATORIO (RPC)');
console.log('█'.repeat(70));

for (const lic of LICENSE) {
  const { data, error } = await sb.rpc('get_random_questions', {
    p_limit: 10, p_region: 'all', p_license_type: lic,
  });
  if (error) { ko(`${lic}: RPC aleatorio`, error.message); continue; }
  const correctas = data.every(q => q.license_type === lic && !q.needs_material);
  if (data.length === 10 && correctas) ok(`${lic}: 10 preguntas aleatorias válidas`);
  else ko(`${lic}: RPC devuelve datos incorrectos`, `${data.length} preguntas`);
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 4. PRÁCTICA POR TEMA');
console.log('█'.repeat(70));

const TOPICS = {
  PER: ['Balizamiento', 'Reglamento (RIPA)', 'Meteorología'],
  PNB: ['Balizamiento', 'Seguridad'],
  PY: ['Seguridad en la mar', 'Navegación carta'],
  CY: ['Teoría de navegación', 'Inglés'],
};

for (const [lic, topics] of Object.entries(TOPICS)) {
  for (const t of topics) {
    const { data, count, error } = await sb.from('questions')
      .select('id', { count: 'exact' })
      .eq('license_type', lic)
      .ilike('module', `%${t}%`)
      .is('needs_material', null)
      .limit(5);
    if (error) { ko(`${lic} · ${t}`, error.message); continue; }
    if (count > 0) ok(`${lic} · ${t}: ${count} disponibles`);
    else ko(`${lic} · ${t}: 0 preguntas`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 5. TEMARIO Y TABLAS (archivos de Storage)');
console.log('█'.repeat(70));

const { data: syllabus } = await sb.from('syllabus_units').select('license_type, pdf_url');
if (syllabus?.length === 22) ok('Temario: 22 unidades en la BD');
else ko('Temario', `${syllabus?.length ?? 0} unidades`);

// Probar 2 PDFs
for (const u of (syllabus || []).slice(0, 2)) {
  try {
    const r = await fetch(u.pdf_url, { method: 'HEAD' });
    if (r.ok) ok(`Temario PDF accesible (${u.license_type})`);
    else ko('Temario PDF', `HTTP ${r.status}`);
  } catch (e) { ko('Temario PDF', e.message); }
}

const TABLAS = ['correcciones-altura', 'incrementos-correcciones', 'correcciones-luna'];
for (const t of TABLAS) {
  try {
    const r = await fetch(`${URL}/storage/v1/object/public/tablas-nauticas/${t}.pdf`, { method: 'HEAD' });
    if (r.ok) ok(`Tabla ${t}`);
    else ko(`Tabla ${t}`, `HTTP ${r.status}`);
  } catch (e) { ko(`Tabla ${t}`, e.message); }
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 6. SEGURIDAD (RLS)');
console.log('█'.repeat(70));

// anon NO debe ver perfiles
const { data: profiles } = await sb.from('profiles').select('id, email').limit(5);
if ((profiles?.length ?? 0) === 0) ok('Anon no puede leer profiles');
else ko('SEGURIDAD: anon lee profiles', `${profiles.length} filas`);

// anon SÍ debe ver exámenes activos
const { data: pubExams } = await sb.from('exams').select('id').eq('is_active', true).limit(3);
if (pubExams?.length > 0) ok('Anon puede leer exámenes activos');
else ko('Anon no puede leer exámenes');

// anon NO debe poder escribir en questions
// OJO: Supabase NO devuelve error cuando RLS filtra la escritura; devuelve
// 0 filas. Hay que comprobarlo con .select() sobre una fila REAL.
{
  const { data: real } = await sb.from('questions')
    .select('id, module')
    .eq('license_type', 'PER')
    .limit(1)
    .maybeSingle();

  if (!real) {
    ko('No se pudo obtener pregunta para probar escritura');
  } else {
    const { data: wrote, error: wErr } = await sb
      .from('questions')
      .update({ module: 'TEST_RLS_NO_DEBE_APLICARSE' })
      .eq('id', real.id)
      .select('id');

    if (wErr) {
      ok('Anon no puede escribir en questions (error de RLS)');
    } else if ((wrote?.length ?? 0) === 0) {
      ok('Anon no puede escribir en questions (0 filas afectadas)');
    } else {
      ko('SEGURIDAD: anon escribió en questions', `id ${real.id}`);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 7. EDGE FUNCTIONS');
console.log('█'.repeat(70));

// stripe-checkout sin token → 401
try {
  const r = await fetch(`${URL}/functions/v1/stripe-checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON },
    body: JSON.stringify({ plan: 'monthly' }),
  });
  if (r.status === 401) ok('stripe-checkout rechaza sin JWT');
  else ko('stripe-checkout', `status ${r.status}`);
} catch (e) { ko('stripe-checkout', e.message); }

// stripe-webhook sin firma → debe rechazar
try {
  const r = await fetch(`${URL}/functions/v1/stripe-webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'test' }),
  });
  if (r.status >= 400) ok(`stripe-webhook rechaza sin firma (${r.status})`);
  else ko('stripe-webhook acepta sin firma', `status ${r.status}`);
} catch (e) { ko('stripe-webhook', e.message); }

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log('█ 8. AUTENTICACIÓN');
console.log('█'.repeat(70));

// El endpoint de auth debe responder
try {
  const r = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: ANON } });
  if (r.ok) ok('Endpoint de auth responde');
  else ko('Auth health', `HTTP ${r.status}`);
} catch (e) { ko('Auth health', e.message); }

// Login con credenciales falsas → debe devolver error controlado
const { error: authErr } = await sb.auth.signInWithPassword({
  email: 'noexiste@test.com', password: 'x'.repeat(10),
});
if (authErr) ok('Login inválido devuelve error controlado');
else ko('Login acepta credenciales falsas');

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '█'.repeat(70));
console.log(`█ RESULTADO: ${pass} correctas · ${fail} fallos`);
console.log('█'.repeat(70));

if (problems.length) {
  console.log('\nPROBLEMAS DETECTADOS:');
  problems.forEach(p => console.log(`  · ${p}`));
} else {
  console.log('\n🎉 Todo correcto');
}

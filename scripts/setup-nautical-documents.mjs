import 'dotenv/config';
import { readFileSync } from 'fs';

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) { console.error('❌ Falta SUPABASE_ACCESS_TOKEN en el entorno (.env)'); process.exit(1); }
const ref = process.env.SUPABASE_PROJECT_REF || 'lizdcgchdwoejgvsywnn';

async function sql(query, label) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) { console.error(`❌ ${label}:`, text.substring(0, 600)); process.exit(1); }
  console.log(`✅ ${label}`);
  return text;
}

// ── Tabla de catálogo documental ────────────────────────────────────────
await sql(`
CREATE TABLE IF NOT EXISTS public.nautical_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  description       text,
  document_type     text NOT NULL,
  license_type      text,
  region            text,
  publication_year  integer,
  edition           text,
  storage_path      text,
  source_url        text,
  issuing_authority text,
  publication_date  date,
  is_active         boolean DEFAULT true,
  usage_rights      text NOT NULL DEFAULT 'solo_referencia',
  notes             text,
  created_at        timestamptz DEFAULT now()
);

ALTER TABLE public.nautical_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nautical_documents_read" ON public.nautical_documents;
CREATE POLICY "nautical_documents_read"
  ON public.nautical_documents FOR SELECT
  TO anon, authenticated
  USING (is_active = true);
`, 'Tabla nautical_documents');

// ── Poblar con los almanaques subidos ──────────────────────────────────
const subidos = JSON.parse(readFileSync('scripts/tmp-almanaques-subidos.json', 'utf8'));

const esc = s => String(s).replace(/'/g, "''");
const values = [];

for (const s of subidos) {
  if (s.año === 'anexo') {
    values.push(`(
      'Almanaque Náutico Perseis — Anexo de Tablas de Correcciones',
      'Tablas de interpolación para Aries, Sol, Luna y planetas.',
      'tablas_correccion', 'CY', NULL, NULL, NULL,
      '${esc(s.path)}',
      'https://drive.google.com/drive/folders/18E9xCNlZ7GIG1fNfelFoETy0DqIjp4u2',
      'Pedro Rosende', NULL, true, 'requiere_autorizacion',
      'Licencia no comercial. Autor: anperseis@mundo-r.com'
    )`);
  } else {
    values.push(`(
      'Almanaque Náutico Perseis ${s.año}',
      'Efemérides diarias, posiciones aparentes de estrellas, paso por el meridiano, azimuts de la Polar y correcciones de altura.',
      'almanaque_nautico', 'CY', NULL, ${s.año}, NULL,
      '${esc(s.path)}',
      'https://drive.google.com/drive/folders/18E9xCNlZ7GIG1fNfelFoETy0DqIjp4u2',
      'Pedro Rosende', NULL, true, 'requiere_autorizacion',
      'Licencia no comercial (© Pedro Rosende). Numeración de estrellas 1-57 idéntica a la de los exámenes oficiales.'
    )`);
  }
}

await sql(`
INSERT INTO public.nautical_documents
  (title, description, document_type, license_type, region, publication_year, edition,
   storage_path, source_url, issuing_authority, publication_date, is_active, usage_rights, notes)
VALUES
  ${values.join(',\n  ')}
ON CONFLICT DO NOTHING;
`, `Insertar ${values.length} documentos`);

const resumen = await sql(`
SELECT document_type, count(*) AS n, usage_rights
FROM public.nautical_documents
GROUP BY document_type, usage_rights
ORDER BY document_type;
`, 'Verificación');
console.log(resumen);


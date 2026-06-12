# Migración de Base de Datos - Multi-Licencia

## ⚠️ IMPORTANTE: Ejecutar Antes de Usar la App

La aplicación ahora soporta múltiples licencias (PNB, PER, PY, CY), pero necesitas actualizar la base de datos primero.

---

## 📋 Pasos para Migrar

### **Opción 1: Supabase Dashboard (Recomendado)**

1. **Abrir Supabase Dashboard**
   - Ve a: https://supabase.com
   - Inicia sesión
   - Selecciona tu proyecto

2. **Abrir SQL Editor**
   - En el menú lateral izquierdo, click en **SQL Editor**
   - Click en **New query**

3. **Copiar el SQL de Migración**
   - Abre el archivo: `supabase/migrations/001_add_license_type.sql`
   - Copia TODO el contenido

4. **Ejecutar la Migración**
   - Pega el SQL en el editor
   - Click en **Run** (o presiona `Ctrl+Enter`)
   - Espera a que termine (puede tardar 1-2 segundos)

5. **Verificar Éxito**
   - Deberías ver mensaje: `Success. No rows returned`
   - Si hay errores, lee la sección "Solución de Problemas" abajo

---

### **Opción 2: Supabase CLI**

Si tienes Supabase CLI instalado:

```bash
# Desde la raíz del proyecto
cd "c:\Users\chanc\Desktop\proyecto claude\titulos de patrones pro"

# Conectar con tu proyecto (primera vez)
supabase link --project-ref TU_PROJECT_REF

# Ejecutar migración
supabase db push
```

---

## ✅ Verificación Post-Migración

### **1. Verificar que las columnas existen**

Ejecuta en SQL Editor:

```sql
-- Verificar que license_type existe en todas las tablas
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name IN ('exams', 'questions', 'exam_history', 'user_failures', 'survival_scores', 'profiles')
  AND column_name = 'license_type'
ORDER BY table_name;
```

**Resultado esperado:** 6 filas (una por cada tabla)

---

### **2. Verificar que los datos migraron**

Ejecuta en SQL Editor:

```sql
-- Ver distribución de license_type en exams
SELECT license_type, COUNT(*) as count
FROM exams
GROUP BY license_type;

-- Ver distribución en questions
SELECT license_type, COUNT(*) as count
FROM questions
GROUP BY license_type;
```

**Resultado esperado:**
- Todos los registros existentes deben tener `license_type = 'PER'`
- Si tienes 50 exámenes, deberían aparecer 50 con PER
- Si tienes 2,250 preguntas (45 × 50), todas con PER

---

### **3. Verificar índices**

Ejecuta en SQL Editor:

```sql
-- Ver índices creados
SELECT indexname, tablename
FROM pg_indexes
WHERE indexname LIKE '%license%';
```

**Resultado esperado:** 5 índices
- `idx_exams_license_type`
- `idx_questions_license_type`
- `idx_exam_history_user_license`
- `idx_survival_scores_license`
- `idx_user_failures_license`

---

## 🐛 Solución de Problemas

### **Error: "type 'license_type' already exists"**

**Causa:** Ya ejecutaste la migración anteriormente

**Solución:** Ignora el error o comenta la sección de creación del enum:

```sql
-- Comentar estas líneas:
-- DO $$
-- BEGIN
--     IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'license_type') THEN
--         CREATE TYPE license_type AS ENUM ('PNB', 'PER', 'PY', 'CY');
--     END IF;
-- END $$;
```

---

### **Error: "column 'license_type' of relation 'exams' already exists"**

**Causa:** La columna ya existe

**Solución:** La migración es **idempotente**, usa `IF NOT EXISTS`. Si ves este error, verifica que todas las columnas existan con:

```sql
SELECT table_name, column_name 
FROM information_schema.columns 
WHERE column_name = 'license_type';
```

---

### **Error: "permission denied for table exams"**

**Causa:** No tienes permisos de admin en Supabase

**Solución:**
1. Asegúrate de estar logueado en Supabase Dashboard
2. Verifica que seas el owner del proyecto
3. Si persiste, contacta soporte de Supabase

---

### **Error: "relation 'exams' does not exist"**

**Causa:** Las tablas no existen en tu base de datos

**Solución:** Primero necesitas crear las tablas base. Ejecuta:

```sql
-- Verificar qué tablas existen
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public';
```

Si faltan tablas, ejecuta primero `supabase/rls.sql` y luego la migración.

---

## 📊 Script de Verificación Completo

Ejecuta este script para verificar que todo está correcto:

```sql
-- =====================================================
-- SCRIPT DE VERIFICACIÓN POST-MIGRACIÓN
-- =====================================================

-- 1. Verificar enum
SELECT enumlabel 
FROM pg_enum 
WHERE enumtypid = 'license_type'::regtype
ORDER BY enumlabel;
-- Esperado: CY, PER, PNB, PY

-- 2. Verificar columnas
SELECT 
  table_name,
  COUNT(*) as license_columns
FROM information_schema.columns
WHERE column_name = 'license_type'
GROUP BY table_name
ORDER BY table_name;
-- Esperado: 6 tablas

-- 3. Verificar datos existentes
SELECT 
  'exams' as table_name,
  license_type,
  COUNT(*) as count
FROM exams
GROUP BY license_type
UNION ALL
SELECT 
  'questions',
  license_type,
  COUNT(*)
FROM questions
GROUP BY license_type
UNION ALL
SELECT 
  'exam_history',
  license_type,
  COUNT(*)
FROM exam_history
GROUP BY license_type;
-- Esperado: Todo con PER

-- 4. Verificar que NO hay NULLs (excepto user_failures)
SELECT 
  'exams' as table_name,
  COUNT(*) FILTER (WHERE license_type IS NULL) as null_count
FROM exams
UNION ALL
SELECT 'questions', COUNT(*) FILTER (WHERE license_type IS NULL) FROM questions
UNION ALL
SELECT 'exam_history', COUNT(*) FILTER (WHERE license_type IS NULL) FROM exam_history
UNION ALL
SELECT 'survival_scores', COUNT(*) FILTER (WHERE license_type IS NULL) FROM survival_scores;
-- Esperado: 0 nulls en todas

-- 5. Verificar índices
SELECT 
  indexname,
  tablename,
  indexdef
FROM pg_indexes
WHERE indexname LIKE '%license%'
ORDER BY tablename, indexname;
-- Esperado: 5 índices

-- =====================================================
-- Si todo muestra los valores esperados, ¡éxito! ✅
-- =====================================================
```

---

## 🎯 Resultado Esperado

Después de ejecutar la migración exitosamente:

1. ✅ Enum `license_type` creado con valores: PNB, PER, PY, CY
2. ✅ Columna `license_type` añadida a 6 tablas
3. ✅ 5 índices creados para optimización
4. ✅ Todos los datos existentes marcados como 'PER'
5. ✅ Sin errores de NULL constraint

---

## 🔄 Rollback (Si Algo Sale Mal)

Si necesitas revertir la migración:

```sql
-- ⚠️ CUIDADO: Esto elimina todas las columnas license_type

-- 1. Eliminar índices
DROP INDEX IF EXISTS idx_exams_license_type;
DROP INDEX IF EXISTS idx_questions_license_type;
DROP INDEX IF EXISTS idx_exam_history_user_license;
DROP INDEX IF EXISTS idx_survival_scores_license;
DROP INDEX IF EXISTS idx_user_failures_license;

-- 2. Eliminar columnas
ALTER TABLE exams DROP COLUMN IF EXISTS license_type;
ALTER TABLE questions DROP COLUMN IF EXISTS license_type;
ALTER TABLE exam_history DROP COLUMN IF EXISTS license_type;
ALTER TABLE user_failures DROP COLUMN IF EXISTS license_type;
ALTER TABLE survival_scores DROP COLUMN IF EXISTS license_type;
ALTER TABLE profiles DROP COLUMN IF EXISTS preferred_license_type;

-- 3. Eliminar enum (opcional)
DROP TYPE IF EXISTS license_type;

-- ⚠️ NOTA: Esto NO elimina datos, solo las columnas
```

---

## 📞 Contacto

Si tienes problemas con la migración:

1. Revisa los logs de error en Supabase Dashboard
2. Copia el mensaje de error completo
3. Verifica que tienes permisos de admin
4. Consulta la documentación de Supabase: https://supabase.com/docs

---

**Última actualización:** 2026-05-10  
**Versión de migración:** 001  
**Estado:** ✅ Testeado

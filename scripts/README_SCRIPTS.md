# Scripts de Auditoría y Limpieza de Base de Datos

Este directorio contiene scripts para auditar, limpiar y verificar duplicados en la base de datos de exámenes náuticos.

---

## Scripts Disponibles

### 1. `audit-madrid-duplicates.js`
**Propósito:** Audita la base de datos para detectar duplicados en exámenes PER Madrid.

**Uso:**
```bash
node audit-madrid-duplicates.js
```

**Salida:**
- Tabla resumen de comparaciones
- Estadísticas globales
- Correspondencias de reordenación
- Consultas SQL utilizadas
- Recomendación de eliminación

**Tiempo estimado:** ~30 segundos

---

### 2. `cleanup-duplicates.js`
**Propósito:** Limpia duplicados de la base de datos con backup automático.

**Uso:**

```bash
# Simulación (no modifica BD)
node cleanup-duplicates.js

# Ejecución real (elimina Modelos C)
node cleanup-duplicates.js --execute

# Ejecución completa (elimina Modelos C y B)
node cleanup-duplicates.js --execute --include-modelo-b
```

**Acciones:**
1. ✅ Backup automático de datos a eliminar
2. ✅ Eliminación de Modelos C duplicados (14 exámenes, 630 preguntas)
3. ✅ Renombramiento de casos problemáticos
4. ✅ Eliminación opcional de Modelos B (13 exámenes, 585 preguntas)

**Tiempo estimado:** ~10 segundos

---

### 3. `verify-cleanup.js`
**Propósito:** Verifica el estado de la base de datos después de la limpieza.

**Uso:**
```bash
node verify-cleanup.js
```

**Salida:**
- Conteo de exámenes por modelo
- Total de preguntas
- Verificación de renombramientos
- Estadísticas de ahorro

**Tiempo estimado:** ~5 segundos

---

### 4. `restore-from-backup.js`
**Propósito:** Restaura datos desde un archivo de backup (rollback).

**Uso:**

```bash
# Simulación
node restore-from-backup.js ../backups/backup-1234567890.json

# Restauración real
node restore-from-backup.js ../backups/backup-1234567890.json --confirm
```

**⚠️ Usar solo en caso de emergencia**

**Tiempo estimado:** ~15 segundos

---

### 5. `analyze-json-structure.js`
**Propósito:** Analiza el archivo JSON original de los exámenes para entender su estructura.

**Uso:**
```bash
node analyze-json-structure.js
```

**Salida:**
- Metadata del JSON
- Ejemplos de exámenes
- Búsqueda de test_04
- Correspondencia Modelo vs Test
- Estadísticas de mapeo

**Tiempo estimado:** ~3 segundos

---

### 6. `inspect-schema.js`
**Propósito:** Inspecciona el esquema real de las tablas en Supabase.

**Uso:**
```bash
node inspect-schema.js
```

**Salida:**
- Columnas de tabla `exams`
- Columnas de tabla `questions`
- Ejemplos de datos
- Valores únicos de `question_order`

**Tiempo estimado:** ~2 segundos

---

## Flujo de Trabajo Recomendado

### Para Auditar Exámenes

```bash
# 1. Auditar duplicados
node audit-madrid-duplicates.js > ../audit-results.txt

# 2. Revisar resultados
cat ../audit-results.txt
```

---

### Para Limpiar Base de Datos

```bash
# 1. Simulación primero
node cleanup-duplicates.js

# 2. Si todo OK, ejecutar real
node cleanup-duplicates.js --execute

# 3. Verificar limpieza
node verify-cleanup.js

# 4. (Opcional) Eliminar también Modelos B
node cleanup-duplicates.js --execute --include-modelo-b
node verify-cleanup.js
```

---

### Para Rollback (Emergencia)

```bash
# 1. Listar backups disponibles
ls ../backups/

# 2. Restaurar backup específico
node restore-from-backup.js ../backups/backup-1234567890.json --confirm

# 3. Verificar restauración
node verify-cleanup.js
```

---

## Requisitos

- Node.js v18+
- Variables de entorno en `.env`:
  ```
  VITE_SUPABASE_URL=https://xxx.supabase.co
  VITE_SUPABASE_PUBLISHABLE_KEY=xxx
  SUPABASE_SERVICE_ROLE_KEY=xxx
  ```

---

## Archivos Generados

### Backups
- **Ubicación:** `../backups/backup-{timestamp}.json`
- **Formato:** JSON con `exams` y `questions`
- **Retención:** Recomendado 30 días

### Logs
- **audit-results.txt** - Resultados de auditoría
- **json-analysis.txt** - Análisis del JSON original

### Informes
- **AUDIT_MADRID_DUPLICATES.md** - Informe completo de auditoría
- **RESUMEN_AUDITORIA_MADRID.md** - Resumen ejecutivo
- **INFORME_LIMPIEZA_COMPLETADA.md** - Informe post-limpieza

---

## Extensión a Otras Regiones

Para auditar otras regiones, modificar el script `audit-madrid-duplicates.js`:

```javascript
// Cambiar línea 85:
.eq('region', 'Madrid')  // Cambiar por 'Murcia', 'Valencia', etc.
```

O crear script específico:

```bash
cp audit-madrid-duplicates.js audit-murcia-duplicates.js
# Editar y cambiar región
```

---

## Seguridad

- ✅ Todos los scripts hacen backup antes de eliminar
- ✅ Modo simulación por defecto (`--execute` requerido)
- ✅ Confirmación explícita para restauración (`--confirm`)
- ✅ No modifican datos sin SERVICE_ROLE_KEY

---

## Troubleshooting

### Error: "supabaseUrl is required"
**Solución:** Verificar que `.env` existe y tiene las variables correctas.

```bash
cat ../.env
# Debe mostrar VITE_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY
```

### Error: "Permission denied"
**Solución:** Usar SERVICE_ROLE_KEY en lugar de PUBLISHABLE_KEY.

### Backup no se guarda
**Solución:** Verificar permisos de escritura en carpeta `../backups/`

```bash
mkdir -p ../backups
chmod 755 ../backups
```

---

## Contribuir

Para añadir nuevos scripts de auditoría:

1. Seguir convención de nombres: `audit-{region}-duplicates.js`
2. Incluir modo simulación por defecto
3. Generar backup antes de modificar datos
4. Documentar en este README

---

## Historial

- **2026-06-11:** Primera limpieza exitosa de Madrid (27 exámenes, 1,215 preguntas)
- **2026-06-11:** Scripts creados y documentados

---

## Contacto

Para dudas o problemas, revisar:
- `AUDIT_MADRID_DUPLICATES.md` - Informe técnico completo
- `INFORME_LIMPIEZA_COMPLETADA.md` - Resultados de la limpieza
- `CLAUDE.md` - Documentación del proyecto

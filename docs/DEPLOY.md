# 🚀 Guía de Despliegue a Producción

## Limpieza Automatizada (Recomendado)

```bash
# Ejecutar script de limpieza
bash scripts/clean-for-production.sh
```

Este script eliminará automáticamente:
- `admin-scripts/` - Scripts de mantenimiento DB
- `docs/` - Documentación técnica  
- `.vscode/` - Configuración de VS Code
- `.claude/` - Configuración de Claude Code
- `.env` y `.env.local` - Variables locales
- `CLAUDE.md` y `README.md` - Docs de desarrollo

## Limpieza Manual

Si prefieres hacerlo manualmente:

### 📁 Carpetas a ELIMINAR:
```bash
rm -rf admin-scripts/
rm -rf docs/
rm -rf .vscode/
rm -rf .claude/
```

### 📝 Archivos a ELIMINAR:
```bash
rm .env
rm .env.local
rm CLAUDE.md
rm README.md
rm scripts/clean-for-production.sh
```

## Archivos que SÍ deben ir a producción

### ✅ Carpetas esenciales:
- `js/` - Todo el código de la aplicación
- `css/` - Estilos
- `public/` - Assets públicos
- `supabase/migrations/` - Migraciones de BD (si usas Supabase CLI)
- `scripts/check-*.mjs` - Scripts de validación de código (útiles para CI/CD)

### ✅ Archivos esenciales:
- `index.html` - Aplicación principal
- `admin.html` - Panel de administración
- `package.json` y `package-lock.json` - Dependencias
- `vite.config.js` - Configuración de build
- `.gitignore` - Excluir archivos sensibles
- `CLAUDE.md` - Documentación del proyecto
- `README.md` - Si lo tienes

## Variables de Entorno en Producción

En tu servidor de producción (Vercel, Netlify, etc.), configura:

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_anon_key_aquí
```

**NUNCA incluyas:**
- `SUPABASE_SERVICE_ROLE_KEY` en el frontend

## Build de Producción

```bash
# Instalar dependencias
npm install

# Crear build optimizado
npm run build

# La carpeta `dist/` contiene tu aplicación lista para desplegar
```

## Verificación Pre-Despliegue

✅ Checklist:
- [ ] `.env` y `.env.local` NO están en el repositorio
- [ ] `admin-scripts/` eliminada o en `.gitignore`
- [ ] Variables de entorno configuradas en el hosting
- [ ] Build funciona localmente: `npm run preview`
- [ ] No hay console.logs sensibles ni credenciales en el código

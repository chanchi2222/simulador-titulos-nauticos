# Simulador PER Nacional Pro

Plataforma de preparación de exámenes náuticos españoles (PER, PNB, Patrón de Yate, Capitán de Yate).

## 🚀 Inicio Rápido

```bash
# Instalar dependencias
npm install

# Desarrollo
npm run dev

# Build para producción
npm run build

# Preview del build
npm run preview
```

## 📁 Estructura del Proyecto

```
proyecto/
├── index.html              # App principal
├── admin.html             # Panel de administración
├── js/                    # Código fuente (producción)
│   ├── core/             # Motores de examen y supervivencia
│   ├── services/         # Servicios de BD y APIs
│   ├── ui/               # Componentes de interfaz
│   └── ...
├── css/                   # Estilos
├── public/               # Assets estáticos
├── scripts/              # Scripts de utilidad (check, validación)
├── supabase/             # Migraciones de BD
├── docs/                 # Documentación técnica
├── admin-scripts/        # Scripts de mantenimiento (NO producción)
└── CLAUDE.md            # Guía principal para desarrollo
```

## 🗑️ Limpieza para Producción

Antes de desplegar, elimina:

```bash
# Carpetas no necesarias en producción
rm -rf admin-scripts/
rm -rf docs/
rm -rf .vscode/
rm -rf .claude/

# Archivos de desarrollo
rm .env
rm .env.local
rm CLAUDE.md
rm README.md  # Este archivo
```

El build (`npm run build`) genera la carpeta `dist/` que es lo único que necesitas desplegar.

## 🔧 Variables de Entorno

En producción configura:

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_anon_key
```

## 📖 Documentación

- `CLAUDE.md` - Guía completa de desarrollo
- `docs/` - Documentación técnica adicional

## 🛠️ Tecnologías

- Vanilla JavaScript (sin frameworks)
- Vite (build tool)
- Supabase (backend)
- Tailwind CSS (estilos)
- Chart.js (gráficas)

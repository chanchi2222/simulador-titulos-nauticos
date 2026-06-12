#!/bin/bash

# Script para limpiar el proyecto antes de producción
# Uso: bash scripts/clean-for-production.sh

echo "🧹 Limpiando proyecto para producción..."
echo ""

# Eliminar carpetas de desarrollo
echo "📁 Eliminando carpetas de desarrollo..."
rm -rf admin-scripts/
rm -rf docs/
rm -rf .vscode/
rm -rf .claude/

# Eliminar archivos de configuración local
echo "🔧 Eliminando configuración local..."
rm -f .env
rm -f .env.local

# Eliminar documentación de desarrollo
echo "📝 Eliminando documentación de desarrollo..."
rm -f CLAUDE.md
rm -f README.md

# Eliminar este script
rm -f scripts/clean-for-production.sh

echo ""
echo "✅ Limpieza completada"
echo ""
echo "📦 Ahora ejecuta:"
echo "   npm run build"
echo ""
echo "📁 La carpeta 'dist/' contendrá tu aplicación lista para producción"

/**
 * scripts/create-ripa-images.js
 * Genera los SVGs de luces y señales de día del RIPA,
 * los sube a Supabase Storage y vincula las preguntas.
 *
 * USO: node scripts/create-ripa-images.js
 */

import { createClient } from '@supabase/supabase-js';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = 'ripa-images';
const IMAGE_DIR = join(process.cwd(), 'public', 'images', 'ripa');

if (!existsSync(IMAGE_DIR)) mkdirSync(IMAGE_DIR, { recursive: true });

// ─────────────────────────────────────────────────────────────────────────────
// SVG DEFINITIONS
// ─────────────────────────────────────────────────────────────────────────────
const SVGS = {

// ──────────── LUCES DE NOCHE ────────────

'motor-frente.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de frente -->
  <ellipse cx="80" cy="175" rx="50" ry="14" fill="#1e293b"/>
  <rect x="60" y="155" width="40" height="22" rx="3" fill="#334155"/>
  <!-- Proa -->
  <polygon points="80,168 70,190 90,190" fill="#475569"/>
  <!-- Mástil -->
  <line x1="80" y1="85" x2="80" y2="158" stroke="#64748b" stroke-width="2"/>
  <!-- Verga travesaña -->
  <line x1="50" y1="150" x2="110" y2="150" stroke="#475569" stroke-width="1.5"/>
  <!-- Halo tope blanca -->
  <circle cx="80" cy="80" r="20" fill="white" opacity="0.08"/>
  <circle cx="80" cy="80" r="12" fill="white" opacity="0.15"/>
  <!-- Tope blanca -->
  <circle cx="80" cy="80" r="7" fill="white"/>
  <!-- Halo babor rojo -->
  <circle cx="50" cy="150" r="14" fill="#dc2626" opacity="0.12"/>
  <!-- Babor rojo -->
  <circle cx="50" cy="150" r="8" fill="#dc2626"/>
  <circle cx="50" cy="150" r="4" fill="#fca5a5"/>
  <!-- Halo estribor verde -->
  <circle cx="110" cy="150" r="14" fill="#16a34a" opacity="0.12"/>
  <!-- Estribor verde -->
  <circle cx="110" cy="150" r="8" fill="#16a34a"/>
  <circle cx="110" cy="150" r="4" fill="#86efac"/>
  <!-- Agua -->
  <path d="M0,200 Q40,193 80,200 Q120,207 160,200 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="30" y="148" font-size="7" font-family="sans-serif" fill="#fca5a5">BABOR</text>
  <text x="117" y="148" font-size="7" font-family="sans-serif" fill="#86efac">ESTRIB.</text>
  <text x="90" y="82" font-size="7" font-family="sans-serif" fill="white">TOPE</text>
  <!-- Título -->
  <text x="80" y="220" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">MOTOR · DE FRENTE</text>
  <text x="80" y="232" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#94a3b8">Tope blanca + Costados R/G</text>
</svg>`,

'motor-popa.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de popa -->
  <ellipse cx="80" cy="175" rx="50" ry="14" fill="#1e293b"/>
  <rect x="55" y="155" width="50" height="22" rx="3" fill="#334155"/>
  <!-- Popa cuadrada -->
  <rect x="60" y="168" width="40" height="10" fill="#475569"/>
  <!-- Mástil -->
  <line x1="80" y1="85" x2="80" y2="158" stroke="#64748b" stroke-width="2"/>
  <!-- Halo tope blanca -->
  <circle cx="80" cy="80" r="20" fill="white" opacity="0.08"/>
  <circle cx="80" cy="80" r="12" fill="white" opacity="0.15"/>
  <!-- Tope blanca -->
  <circle cx="80" cy="80" r="7" fill="white"/>
  <!-- Halo alcance blanca (popa) -->
  <circle cx="80" cy="163" r="16" fill="white" opacity="0.08"/>
  <circle cx="80" cy="163" r="10" fill="white" opacity="0.15"/>
  <!-- Alcance blanca -->
  <circle cx="80" cy="163" r="7" fill="white"/>
  <!-- Agua -->
  <path d="M0,200 Q40,193 80,200 Q120,207 160,200 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="90" y="82" font-size="7" font-family="sans-serif" fill="white">TOPE</text>
  <text x="90" y="162" font-size="7" font-family="sans-serif" fill="white">ALCANCE</text>
  <!-- Título -->
  <text x="80" y="220" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">MOTOR · DE POPA</text>
  <text x="80" y="232" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#94a3b8">Tope + Alcance blancas (popa)</text>
</svg>`,

'vela-frente.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta velero de frente -->
  <ellipse cx="80" cy="175" rx="42" ry="12" fill="#1e293b"/>
  <!-- Casco -->
  <path d="M42,172 Q80,182 118,172 L113,163 Q80,170 47,163 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="75" x2="80" y2="165" stroke="#64748b" stroke-width="2"/>
  <!-- Velas -->
  <polygon points="80,80 80,160 40,155" fill="#f1f5f9" opacity="0.15" stroke="#475569" stroke-width="1"/>
  <polygon points="80,80 80,160 120,145" fill="#f1f5f9" opacity="0.1" stroke="#475569" stroke-width="1"/>
  <!-- Verga -->
  <line x1="50" y1="155" x2="110" y2="155" stroke="#475569" stroke-width="1.5"/>
  <!-- Halo babor rojo -->
  <circle cx="50" cy="155" r="14" fill="#dc2626" opacity="0.12"/>
  <!-- Babor rojo -->
  <circle cx="50" cy="155" r="8" fill="#dc2626"/>
  <circle cx="50" cy="155" r="4" fill="#fca5a5"/>
  <!-- Halo estribor verde -->
  <circle cx="110" cy="155" r="14" fill="#16a34a" opacity="0.12"/>
  <!-- Estribor verde -->
  <circle cx="110" cy="155" r="8" fill="#16a34a"/>
  <circle cx="110" cy="155" r="4" fill="#86efac"/>
  <!-- SIN luz de tope -->
  <text x="80" y="78" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#475569">— sin tope —</text>
  <!-- Agua -->
  <path d="M0,200 Q40,193 80,200 Q120,207 160,200 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="28" y="153" font-size="7" font-family="sans-serif" fill="#fca5a5">BABOR</text>
  <text x="117" y="153" font-size="7" font-family="sans-serif" fill="#86efac">ESTRIB.</text>
  <!-- Título -->
  <text x="80" y="220" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">VELA · DE FRENTE</text>
  <text x="80" y="232" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#94a3b8">Solo costados · Sin tope</text>
</svg>`,

'arrastre-verde-blanca.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta pesquero de frente -->
  <ellipse cx="80" cy="178" rx="48" ry="13" fill="#1e293b"/>
  <path d="M38,175 Q80,185 122,175 L117,165 Q80,172 43,165 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="80" x2="80" y2="168" stroke="#64748b" stroke-width="2"/>
  <!-- Verde sobre blanca (arrastre) -->
  <!-- Halo verde -->
  <circle cx="80" cy="100" r="18" fill="#16a34a" opacity="0.12"/>
  <circle cx="80" cy="100" r="11" fill="#16a34a" opacity="0.2"/>
  <!-- Verde -->
  <circle cx="80" cy="100" r="9" fill="#16a34a"/>
  <circle cx="80" cy="100" r="4" fill="#86efac"/>
  <!-- Separador -->
  <line x1="65" y1="120" x2="95" y2="120" stroke="#475569" stroke-width="1" stroke-dasharray="3,2"/>
  <!-- Halo blanca -->
  <circle cx="80" cy="138" r="18" fill="white" opacity="0.08"/>
  <circle cx="80" cy="138" r="11" fill="white" opacity="0.12"/>
  <!-- Blanca -->
  <circle cx="80" cy="138" r="9" fill="white"/>
  <circle cx="80" cy="138" r="4" fill="white"/>
  <!-- Costados -->
  <circle cx="40" cy="166" r="7" fill="#dc2626"/>
  <circle cx="120" cy="166" r="7" fill="#16a34a"/>
  <!-- Agua -->
  <path d="M0,200 Q40,193 80,200 Q120,207 160,200 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="93" y="103" font-size="7" font-family="sans-serif" fill="#86efac">VERDE</text>
  <text x="93" y="141" font-size="7" font-family="sans-serif" fill="white">BLANCA</text>
  <!-- Título -->
  <text x="80" y="220" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">PESCA ARRASTRE</text>
  <text x="80" y="232" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#86efac">Verde sobre blanca (vertical)</text>
</svg>`,

'no-arrastre-rojo-blanca.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta pesquero de frente -->
  <ellipse cx="80" cy="178" rx="48" ry="13" fill="#1e293b"/>
  <path d="M38,175 Q80,185 122,175 L117,165 Q80,172 43,165 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="80" x2="80" y2="168" stroke="#64748b" stroke-width="2"/>
  <!-- Rojo sobre blanca (no arrastre) -->
  <!-- Halo rojo -->
  <circle cx="80" cy="100" r="18" fill="#dc2626" opacity="0.12"/>
  <circle cx="80" cy="100" r="11" fill="#dc2626" opacity="0.2"/>
  <!-- Rojo -->
  <circle cx="80" cy="100" r="9" fill="#dc2626"/>
  <circle cx="80" cy="100" r="4" fill="#fca5a5"/>
  <!-- Separador -->
  <line x1="65" y1="120" x2="95" y2="120" stroke="#475569" stroke-width="1" stroke-dasharray="3,2"/>
  <!-- Halo blanca -->
  <circle cx="80" cy="138" r="18" fill="white" opacity="0.08"/>
  <!-- Blanca -->
  <circle cx="80" cy="138" r="9" fill="white"/>
  <circle cx="80" cy="138" r="4" fill="white"/>
  <!-- Costados -->
  <circle cx="40" cy="166" r="7" fill="#dc2626"/>
  <circle cx="120" cy="166" r="7" fill="#16a34a"/>
  <!-- Agua -->
  <path d="M0,200 Q40,193 80,200 Q120,207 160,200 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="93" y="103" font-size="7" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <text x="93" y="141" font-size="7" font-family="sans-serif" fill="white">BLANCA</text>
  <!-- Título -->
  <text x="80" y="220" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">PESCA NO ARRASTRE</text>
  <text x="80" y="232" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#fca5a5">Roja sobre blanca (vertical)</text>
</svg>`,

'sin-gobierno-2rojas.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de frente -->
  <ellipse cx="80" cy="185" rx="52" ry="13" fill="#1e293b"/>
  <path d="M34,182 Q80,192 126,182 L120,172 Q80,179 40,172 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="75" x2="80" y2="174" stroke="#64748b" stroke-width="2"/>
  <!-- 2 rojas verticales (sin gobierno) -->
  <!-- Halo rojo 1 -->
  <circle cx="80" cy="95" r="20" fill="#dc2626" opacity="0.1"/>
  <circle cx="80" cy="95" r="13" fill="#dc2626" opacity="0.18"/>
  <!-- Rojo 1 -->
  <circle cx="80" cy="95" r="10" fill="#dc2626"/>
  <circle cx="80" cy="95" r="5" fill="#fca5a5"/>
  <!-- Halo rojo 2 -->
  <circle cx="80" cy="135" r="20" fill="#dc2626" opacity="0.1"/>
  <circle cx="80" cy="135" r="13" fill="#dc2626" opacity="0.18"/>
  <!-- Rojo 2 -->
  <circle cx="80" cy="135" r="10" fill="#dc2626"/>
  <circle cx="80" cy="135" r="5" fill="#fca5a5"/>
  <!-- Agua -->
  <path d="M0,205 Q40,198 80,205 Q120,212 160,205 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="95" y="98" font-size="8" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <text x="95" y="138" font-size="8" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <!-- Regla -->
  <text x="80" y="60" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#475569">Regla 27(a)</text>
  <!-- Título -->
  <text x="80" y="222" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">SIN GOBIERNO</text>
  <text x="80" y="234" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#fca5a5">2 rojas todo horizonte (vertical)</text>
</svg>`,

'maniobra-restringida-rwr.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de frente -->
  <ellipse cx="80" cy="192" rx="52" ry="12" fill="#1e293b"/>
  <path d="M34,189 Q80,199 126,189 L120,179 Q80,186 40,179 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="68" x2="80" y2="181" stroke="#64748b" stroke-width="2"/>
  <!-- Roja-Blanca-Roja vertical (maniobra restringida) -->
  <!-- Rojo 1 (arriba) -->
  <circle cx="80" cy="85" r="16" fill="#dc2626" opacity="0.12"/>
  <circle cx="80" cy="85" r="9" fill="#dc2626"/>
  <circle cx="80" cy="85" r="4" fill="#fca5a5"/>
  <!-- Blanca (centro) -->
  <circle cx="80" cy="120" r="16" fill="white" opacity="0.08"/>
  <circle cx="80" cy="120" r="9" fill="white"/>
  <circle cx="80" cy="120" r="4" fill="white"/>
  <!-- Roja 2 (abajo) -->
  <circle cx="80" cy="155" r="16" fill="#dc2626" opacity="0.12"/>
  <circle cx="80" cy="155" r="9" fill="#dc2626"/>
  <circle cx="80" cy="155" r="4" fill="#fca5a5"/>
  <!-- Agua -->
  <path d="M0,208 Q40,201 80,208 Q120,215 160,208 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="93" y="88" font-size="7" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <text x="93" y="123" font-size="7" font-family="sans-serif" fill="white">BLANCA</text>
  <text x="93" y="158" font-size="7" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <!-- Regla -->
  <text x="80" y="55" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#475569">Regla 27(b)</text>
  <!-- Título -->
  <text x="80" y="224" text-anchor="middle" font-size="9" font-family="sans-serif" fill="white" font-weight="bold">MANIOBRA RESTRINGIDA</text>
  <text x="80" y="235" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#fca5a5">Roja · Blanca · Roja (vertical)</text>
</svg>`,

'fondeo-blanca.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de frente fondeado -->
  <ellipse cx="80" cy="182" rx="52" ry="13" fill="#1e293b"/>
  <path d="M34,179 Q80,189 126,179 L120,169 Q80,176 40,169 Z" fill="#334155"/>
  <!-- Cadena de fondeo -->
  <line x1="80" y1="192" x2="80" y2="220" stroke="#64748b" stroke-width="2" stroke-dasharray="4,3"/>
  <circle cx="80" cy="223" r="4" fill="#475569"/>
  <!-- Mástil -->
  <line x1="80" y1="80" x2="80" y2="171" stroke="#64748b" stroke-width="2"/>
  <!-- Halo luz blanca todo horizonte (grande, indica 360°) -->
  <circle cx="80" cy="88" r="30" fill="white" opacity="0.05"/>
  <circle cx="80" cy="88" r="20" fill="white" opacity="0.08"/>
  <circle cx="80" cy="88" r="13" fill="white" opacity="0.12"/>
  <!-- Blanca todo horizonte -->
  <circle cx="80" cy="88" r="9" fill="white"/>
  <circle cx="80" cy="88" r="5" fill="white"/>
  <!-- Arco 360 indicador -->
  <circle cx="80" cy="88" r="35" fill="none" stroke="white" stroke-width="1" stroke-dasharray="3,3" opacity="0.3"/>
  <!-- Texto 360° -->
  <text x="118" y="91" font-size="7" font-family="sans-serif" fill="white" opacity="0.5">360°</text>
  <!-- Agua -->
  <path d="M0,205 Q40,198 80,205 Q120,212 160,205 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Título -->
  <text x="80" y="222" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">BUQUE FONDEADO</text>
  <text x="80" y="234" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#94a3b8">Blanca todo horizonte (proa)</text>
</svg>`,

'practicaje-blanca-roja.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Silueta buque de frente -->
  <ellipse cx="80" cy="185" rx="50" ry="13" fill="#1e293b"/>
  <path d="M36,182 Q80,192 124,182 L118,172 Q80,179 42,172 Z" fill="#334155"/>
  <!-- Mástil -->
  <line x1="80" y1="80" x2="80" y2="174" stroke="#64748b" stroke-width="2"/>
  <!-- Blanca (arriba) - practicaje -->
  <circle cx="80" cy="98" r="16" fill="white" opacity="0.08"/>
  <circle cx="80" cy="98" r="10" fill="white"/>
  <circle cx="80" cy="98" r="5" fill="white"/>
  <!-- Roja (abajo) -->
  <circle cx="80" cy="138" r="16" fill="#dc2626" opacity="0.12"/>
  <circle cx="80" cy="138" r="10" fill="#dc2626"/>
  <circle cx="80" cy="138" r="5" fill="#fca5a5"/>
  <!-- Costados -->
  <circle cx="36" cy="173" r="7" fill="#dc2626"/>
  <circle cx="124" cy="173" r="7" fill="#16a34a"/>
  <!-- Bandera H (opcional) -->
  <rect x="90" y="75" width="20" height="12" fill="white"/>
  <rect x="100" y="75" width="10" height="12" fill="#dc2626"/>
  <!-- Agua -->
  <path d="M0,205 Q40,198 80,205 Q120,212 160,205 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Etiquetas -->
  <text x="94" y="101" font-size="7" font-family="sans-serif" fill="white">BLANCA</text>
  <text x="94" y="141" font-size="7" font-family="sans-serif" fill="#fca5a5">ROJA</text>
  <!-- Regla -->
  <text x="80" y="67" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#475569">Regla 29</text>
  <!-- Título -->
  <text x="80" y="222" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">BUQUE DE PRACTICAJE</text>
  <text x="80" y="234" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#94a3b8">Blanca sobre roja (vertical)</text>
</svg>`,

'remolque-amarilla.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <!-- Buque remolcador (izquierda) -->
  <path d="M15,185 Q45,195 70,185 L66,175 Q45,181 18,175 Z" fill="#334155"/>
  <!-- Mástil remolcador -->
  <line x1="42" y1="100" x2="42" y2="177" stroke="#64748b" stroke-width="1.5"/>
  <!-- Tope blanca 1 -->
  <circle cx="42" cy="108" r="7" fill="white"/>
  <!-- Tope blanca 2 (remolque >200m, más alto) -->
  <circle cx="42" cy="125" r="7" fill="white"/>
  <!-- Amarilla (luz de remolque, encima de alcance) -->
  <circle cx="42" cy="160" r="7" fill="#fbbf24"/>
  <circle cx="42" cy="160" r="3.5" fill="#fde68a"/>
  <!-- Alcance blanca -->
  <circle cx="42" cy="175" r="7" fill="white"/>
  <!-- Cable de remolque -->
  <path d="M70,183 Q110,192 140,183" stroke="#64748b" stroke-width="1.5" fill="none" stroke-dasharray="5,3"/>
  <!-- Buque remolcado (derecha) -->
  <path d="M105,185 Q130,195 155,185 L152,175 Q130,181 108,175 Z" fill="#475569"/>
  <!-- Agua -->
  <path d="M0,205 Q40,198 80,205 Q120,212 160,205 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Leyenda -->
  <text x="52" y="111" font-size="6" font-family="sans-serif" fill="white">TOPE</text>
  <text x="52" y="128" font-size="6" font-family="sans-serif" fill="white">TOPE</text>
  <text x="52" y="163" font-size="6" font-family="sans-serif" fill="#fde68a">AMAR.</text>
  <text x="52" y="178" font-size="6" font-family="sans-serif" fill="white">ALCAN.</text>
  <!-- Título -->
  <text x="80" y="222" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">BUQUE REMOLCANDO</text>
  <text x="80" y="234" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#fde68a">Amarilla sobre alcance (popa)</text>
</svg>`,

'arcos-luz.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240">
  <rect width="160" height="240" fill="#0f172a"/>
  <text x="80" y="22" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white" font-weight="bold">ARCOS DE LUZ</text>
  <!-- Vista cenital del buque -->
  <!-- Proa arriba -->
  <ellipse cx="80" cy="115" rx="18" ry="35" fill="#334155"/>
  <polygon points="80,80 74,88 86,88" fill="#475569"/>
  <!-- Texto proa/popa -->
  <text x="80" y="68" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#64748b">PROA</text>
  <text x="80" y="162" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#64748b">POPA</text>
  <!-- Arco LUZ DE TOPE 225° (blanca, desde 112.5° a babor hasta 112.5° a estribor por proa) -->
  <path d="M80,115 L30,60 A65,65 0 0,1 130,60 Z" fill="white" opacity="0.08"/>
  <path d="M30,60 A65,65 0 0,1 130,60" stroke="white" stroke-width="1.5" fill="none" opacity="0.4"/>
  <text x="80" y="50" text-anchor="middle" font-size="7" font-family="sans-serif" fill="white" opacity="0.6">225° tope</text>
  <!-- Arco BABOR 112.5° (rojo, desde proa hacia popa babor) -->
  <path d="M80,115 L30,60 A65,65 0 0,0 22,130 Z" fill="#dc2626" opacity="0.2"/>
  <text x="22" y="95" font-size="7" font-family="sans-serif" fill="#fca5a5">112.5°</text>
  <text x="18" y="104" font-size="7" font-family="sans-serif" fill="#fca5a5">BABOR</text>
  <!-- Arco ESTRIBOR 112.5° (verde, desde proa hacia popa estribor) -->
  <path d="M80,115 L130,60 A65,65 0 0,1 138,130 Z" fill="#16a34a" opacity="0.2"/>
  <text x="120" y="95" font-size="7" font-family="sans-serif" fill="#86efac">112.5°</text>
  <text x="116" y="104" font-size="7" font-family="sans-serif" fill="#86efac">ESTRIB.</text>
  <!-- Arco ALCANCE 135° (blanco, popa) -->
  <path d="M22,130 A65,65 0 0,0 138,130" stroke="white" stroke-width="1.5" fill="none" stroke-dasharray="4,2" opacity="0.4"/>
  <text x="80" y="178" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#94a3b8">135° alcance (popa)</text>
  <!-- Agua -->
  <path d="M0,205 Q40,198 80,205 Q120,212 160,205 V240 H0 Z" fill="#1e3a5f" opacity="0.6"/>
  <!-- Título abajo -->
  <text x="80" y="222" text-anchor="middle" font-size="9" font-family="sans-serif" fill="white" font-weight="bold">ARCOS VISIBILIDAD</text>
  <text x="80" y="234" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#94a3b8">Vista cenital (desde arriba)</text>
</svg>`,

// ──────────── SEÑALES DE DÍA ────────────

'cono-abajo.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="30" width="4" height="130" fill="#334155"/>
  <!-- Cono negro vértice abajo -->
  <polygon points="70,90 50,55 90,55" fill="#1a1a1a"/>
  <!-- Línea divisora con la base del cono -->
  <line x1="50" y1="55" x2="90" y2="55" stroke="#333" stroke-width="1.5"/>
  <!-- Silueta velero pequeño -->
  <path d="M20,165 Q50,178 80,165 L76,157 Q50,163 23,157 Z" fill="#475569"/>
  <!-- Vela indicativa -->
  <polygon points="72,58 72,155 100,150" fill="#f8fafc" stroke="#94a3b8" stroke-width="1" opacity="0.7"/>
  <!-- Texto regla -->
  <text x="70" y="25" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 25(e)</text>
  <!-- Título -->
  <text x="70" y="190" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">VELERO A MOTOR</text>
  <text x="70" y="204" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">Cono negro · vértice abajo</text>
</svg>`,

'2conos-arrastre.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="25" width="4" height="135" fill="#334155"/>
  <!-- 2 conos negros vértices juntos (arrastre) -->
  <!-- Cono superior vértice abajo -->
  <polygon points="70,75 50,50 90,50" fill="#1a1a1a"/>
  <!-- Cono inferior vértice arriba (boca arriba desde el vértice) -->
  <polygon points="70,75 50,100 90,100" fill="#1a1a1a"/>
  <!-- Barco pesquero -->
  <path d="M15,165 Q55,178 90,165 L86,155 Q55,161 18,155 Z" fill="#475569"/>
  <!-- Red indicativa -->
  <line x1="90" y1="165" x2="125" y2="175" stroke="#64748b" stroke-width="1.5" stroke-dasharray="3,2"/>
  <!-- Texto regla -->
  <text x="70" y="20" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 26(b)</text>
  <!-- Título -->
  <text x="70" y="192" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">PESCA ARRASTRE</text>
  <text x="70" y="206" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">2 conos vértices juntos</text>
</svg>`,

'bicono.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="25" width="4" height="135" fill="#334155"/>
  <!-- Bicono: cono arriba (vértice arriba) + cono abajo (vértice abajo) = doble cono base con base juntas -->
  <!-- Cono superior (vértice arriba) -->
  <polygon points="70,50 50,85 90,85" fill="#1a1a1a"/>
  <!-- Cono inferior (vértice abajo) -->
  <polygon points="70,115 50,80 90,80" fill="#1a1a1a"/>
  <!-- Base común marcada -->
  <line x1="50" y1="82" x2="90" y2="82" stroke="#333" stroke-width="1"/>
  <!-- Barco pesquero -->
  <path d="M15,165 Q55,178 90,165 L86,155 Q55,161 18,155 Z" fill="#475569"/>
  <!-- Texto regla -->
  <text x="70" y="20" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 26(c)</text>
  <!-- Título -->
  <text x="70" y="192" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">PESCA NO ARRASTRE</text>
  <text x="70" y="206" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">Bicono (vértices enfrentados)</text>
</svg>`,

'2esferas-sin-gobierno.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="25" width="4" height="135" fill="#334155"/>
  <!-- 2 esferas negras verticales -->
  <circle cx="70" cy="55" r="18" fill="#1a1a1a"/>
  <circle cx="70" cy="97" r="18" fill="#1a1a1a"/>
  <!-- Buque varado/encallado -->
  <path d="M20,165 Q55,178 90,165 L86,155 Q55,161 23,155 Z" fill="#475569"/>
  <!-- Fondo marino indicativo -->
  <path d="M10,180 Q55,185 100,180" stroke="#b45309" stroke-width="2" fill="none" stroke-dasharray="4,3" opacity="0.5"/>
  <!-- Texto regla -->
  <text x="70" y="20" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 27(a)</text>
  <!-- Título -->
  <text x="70" y="192" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">SIN GOBIERNO</text>
  <text x="70" y="206" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">2 esferas negras verticales</text>
</svg>`,

'esfera-bicono-esfera.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="22" width="4" height="140" fill="#334155"/>
  <!-- Esfera superior -->
  <circle cx="70" cy="40" r="13" fill="#1a1a1a"/>
  <!-- Bicono (centro) -->
  <polygon points="70,70 52,87 88,87" fill="#1a1a1a"/>
  <polygon points="70,104 52,87 88,87" fill="#1a1a1a"/>
  <!-- Esfera inferior -->
  <circle cx="70" cy="120" r="13" fill="#1a1a1a"/>
  <!-- Barco con equipamiento especial -->
  <path d="M18,165 Q55,178 92,165 L88,155 Q55,161 21,155 Z" fill="#475569"/>
  <!-- Grúa/equipo submarino -->
  <line x1="88" y1="155" x2="110" y2="168" stroke="#64748b" stroke-width="2"/>
  <line x1="110" y1="168" x2="110" y2="182" stroke="#64748b" stroke-width="1.5" stroke-dasharray="2,2"/>
  <!-- Texto regla -->
  <text x="70" y="17" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 27(b)</text>
  <!-- Título -->
  <text x="70" y="192" text-anchor="middle" font-size="9" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">MANIOBRA RESTRINGIDA</text>
  <text x="70" y="206" text-anchor="middle" font-size="7" font-family="sans-serif" fill="#475569">Esfera · Bicono · Esfera</text>
</svg>`,

'3esferas-varado.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="22" width="4" height="130" fill="#334155"/>
  <!-- 3 esferas negras verticales -->
  <circle cx="70" cy="42" r="14" fill="#1a1a1a"/>
  <circle cx="70" cy="78" r="14" fill="#1a1a1a"/>
  <circle cx="70" cy="114" r="14" fill="#1a1a1a"/>
  <!-- Buque encallado (inclinado) -->
  <g transform="rotate(-8 70 165)">
    <path d="M20,163 Q55,175 90,163 L86,153 Q55,159 23,153 Z" fill="#475569"/>
  </g>
  <!-- Fondo marino (encallado) -->
  <path d="M5,175 Q70,170 135,175" stroke="#b45309" stroke-width="3" fill="none" opacity="0.6"/>
  <!-- Texto regla -->
  <text x="70" y="17" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 30(d)</text>
  <!-- Título -->
  <text x="70" y="195" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">BUQUE VARADO</text>
  <text x="70" y="209" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">3 esferas negras verticales</text>
</svg>`,

'cilindro-calado.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 220" width="140" height="220">
  <rect width="140" height="220" fill="#e0f2fe"/>
  <!-- Mástil -->
  <rect x="68" y="25" width="4" height="130" fill="#334155"/>
  <!-- Cilindro negro -->
  <ellipse cx="70" cy="58" rx="22" ry="8" fill="#1a1a1a"/>
  <rect x="48" y="58" width="44" height="40" fill="#1a1a1a"/>
  <ellipse cx="70" cy="98" rx="22" ry="8" fill="#333"/>
  <!-- Buque grande (tanquero) -->
  <path d="M8,165 Q55,180 105,165 L100,152 Q55,160 12,152 Z" fill="#475569"/>
  <!-- Superestructura -->
  <rect x="50" y="147" width="30" height="10" fill="#334155" rx="2"/>
  <!-- Texto regla -->
  <text x="70" y="20" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#1e3a5f">Regla 28</text>
  <!-- Título -->
  <text x="70" y="190" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#1e3a5f" font-weight="bold">CONDICIONADO CALADO</text>
  <text x="70" y="204" text-anchor="middle" font-size="8" font-family="sans-serif" fill="#475569">Cilindro negro</text>
</svg>`,

};

// ─────────────────────────────────────────────────────────────────────────────
// KEYWORD → SVG MAPPING
// ─────────────────────────────────────────────────────────────────────────────
const RIPA_KEYWORDS = [
  // LUCES - Motor
  { file: 'motor-frente.svg', patterns: ['luz de tope', 'luces de tope y.*costado', 'luz blanca.*proa', 'tope y.*costado.*frente', 'regla 23.*luz', 'luz.*arco.*225', 'buque.*motor.*luz', 'propulsión mecánica.*luz', 'eslora.*luces'] },
  // LUCES - Popa / alcance
  { file: 'motor-popa.svg', patterns: ['luz de alcance', 'alcance.*blanca', 'luz.*popa.*blanca', 'regla 21.*alcance'] },
  // LUCES - Vela
  { file: 'vela-frente.svg', patterns: ['buque.*vela.*luz', 'velero.*luces', 'navegando a vela.*luz', 'sin.*tope.*vela', 'regla 25.*luz.*vela'] },
  // LUCES - Arrastre
  { file: 'arrastre-verde-blanca.svg', patterns: ['verde.*blanca.*vertical', 'arrastre.*luz', 'verde sobre blanca', 'luz.*arrastre', 'pesca.*arrastre.*luz', 'regla 26.*luz', 'verde encima.*blanca', 'arrastrero.*luz'] },
  // LUCES - No arrastre
  { file: 'no-arrastre-rojo-blanca.svg', patterns: ['roja.*blanca.*vertical', 'no.*arrastre.*luz', 'rojo sobre blanca', 'pesquero.*no arrastre.*luz', 'red calada.*luz'] },
  // LUCES - Sin gobierno
  { file: 'sin-gobierno-2rojas.svg', patterns: ['dos.*rojas.*vertical', '2.*rojas.*vertical', 'dos luces rojas', 'sin gobierno.*luz', 'not under command.*luz', 'regla 27.*sin gobierno', 'dos.*rojas.*horizonte.*vertical'] },
  // LUCES - Maniobra restringida
  { file: 'maniobra-restringida-rwr.svg', patterns: ['roja.*blanca.*roja', 'maniobra restringida.*luz', 'restricted.*ability.*luz', 'regla 27.*restringida', 'roja-blanca-roja', 'blanca entre.*roj'] },
  // LUCES - Fondeado
  { file: 'fondeo-blanca.svg', patterns: ['fondeado.*luz', 'buque.*fondeo.*luz', 'anclado.*luz', 'regla 30.*luz', 'blanca.*todo horizonte.*fondeo', 'anchor.*light'] },
  // LUCES - Practicaje
  { file: 'practicaje-blanca-roja.svg', patterns: ['practicaje.*luz', 'piloto.*luz', 'blanca.*roja.*vertical.*practicaje', 'regla 29', 'pilot.*light'] },
  // LUCES - Remolque
  { file: 'remolque-amarilla.svg', patterns: ['remolque.*luz', 'remolcando.*luz', 'luz.*amarilla.*towing', 'amarilla.*alcance', 'regla 24.*luz', 'tow.*light'] },
  // ARCOS
  { file: 'arcos-luz.svg', patterns: ['arco.*visibilidad', 'arco.*horizonte.*112', 'arco.*225', '112,5 grados', '112.5.*grados', 'arco de.*luz.*costado', 'arco.*luz.*tope', 'cuántos grados.*luz', 'grados.*luz.*costado'] },

  // SEÑALES DE DÍA - Velero a motor
  { file: 'cono-abajo.svg', patterns: ['cono.*vértice.*abajo', 'cono.*abajo.*vela', 'vela.*motor.*cono', 'velero.*propulsando.*mecánicament', 'velero.*motor.*señal', 'regla 25.*cono', 'cono.*punta.*abajo', 'marca.*cono.*velero'] },
  // SEÑALES DE DÍA - Arrastre
  { file: '2conos-arrastre.svg', patterns: ['dos conos.*vértice.*juntos', '2 conos.*juntos', 'cono.*arrastre.*señal', 'arrastre.*cono.*señal', 'regla 26.*cono', 'conos.*unidos.*base', 'conos.*punta.*punta'] },
  // SEÑALES DE DÍA - Bicono (no arrastre)
  { file: 'bicono.svg', patterns: ['bicono', 'dos conos.*vértice.*enfrent', 'cono.*enfrentados', 'conos.*unidos.*vértice.*señal.*pesca', 'regla 26.*bicono', 'dos conos.*opuestos.*vértice', 'una marca.*dos conos'] },
  // SEÑALES DE DÍA - Sin gobierno 2 esferas
  { file: '2esferas-sin-gobierno.svg', patterns: ['dos esferas.*sin gobierno', '2 esferas.*verticales', 'dos esferas.*negras', 'sin gobierno.*esferas', 'regla 27.*esfera.*sin gobierno'] },
  // SEÑALES DE DÍA - Maniobra restringida
  { file: 'esfera-bicono-esfera.svg', patterns: ['esfera.*bicono.*esfera', 'esfera-bicono-esfera', 'maniobra restringida.*esfera', 'esfera.*rombo.*esfera', 'regla 27.*esfera.*bicono', 'capacidad.*maniobra.*esfera'] },
  // SEÑALES DE DÍA - Varado
  { file: '3esferas-varado.svg', patterns: ['tres esferas', '3 esferas', 'varado.*esfera', 'encallado.*esfera', 'regla 30.*esfera', 'tres bolas.*varado'] },
  // SEÑALES DE DÍA - Calado
  { file: 'cilindro-calado.svg', patterns: ['cilindro.*calado', 'condicionado.*calado.*cilindro', 'regla 28', 'cylinder.*draft', 'constrained.*draft', 'calado.*cilindro'] },
];

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  console.log('✍️  Escribiendo SVGs en disco...\n');
  for (const [name, content] of Object.entries(SVGS)) {
    writeFileSync(join(IMAGE_DIR, name), content, 'utf8');
    console.log(`  ✅ ${name}`);
  }

  console.log(`\n📦 Subiendo ${Object.keys(SVGS).length} SVGs a Supabase Storage (bucket: ${BUCKET})...\n`);

  // Crear bucket si no existe
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.find(b => b.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (error) console.warn('⚠️ Bucket:', error.message);
    else console.log(`✅ Bucket "${BUCKET}" creado`);
  }

  // Subir cada SVG
  const uploadedUrls = {};
  for (const [name, content] of Object.entries(SVGS)) {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(name, Buffer.from(content, 'utf8'), { contentType: 'image/svg+xml', upsert: true });
    if (error) { console.error(`❌ Error subiendo ${name}:`, error.message); continue; }
    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(name);
    uploadedUrls[name] = urlData.publicUrl;
    console.log(`  ✅ ${name}`);
  }

  console.log(`\n🔗 Vinculando imágenes a preguntas RIPA...\n`);

  let totalUpdated = 0;
  const updatedIds = new Set();

  for (const { file, patterns } of RIPA_KEYWORDS) {
    const url = uploadedUrls[file];
    if (!url) continue;

    for (const pattern of patterns) {
      let page = 0;
      while (true) {
        const { data: questions, error } = await supabase
          .from('questions')
          .select('id, question_text')
          .is('image_url', null)
          .ilike('module', '%RIPA%')
          .ilike('question_text', `%${pattern}%`)
          .range(page * 50, page * 50 + 49);

        if (error || !questions?.length) break;

        for (const q of questions) {
          if (updatedIds.has(q.id)) continue;
          const { error: updateErr } = await supabase
            .from('questions')
            .update({ image_url: url })
            .eq('id', q.id);
          if (!updateErr) {
            updatedIds.add(q.id);
            totalUpdated++;
            if (totalUpdated <= 30 || totalUpdated % 50 === 0) {
              console.log(`  🔗 [${file}] "${q.question_text.substring(0, 65)}..."`);
            }
          }
        }
        if (questions.length < 50) break;
        page++;
      }
    }
  }

  // Contar totales
  const { count: totalRipa } = await supabase.from('questions').select('id', { count: 'exact', head: true }).ilike('module', '%RIPA%');
  const { count: conImagen } = await supabase.from('questions').select('id', { count: 'exact', head: true }).ilike('module', '%RIPA%').not('image_url', 'is', null);

  console.log(`\n✅ LISTO:`);
  console.log(`   Preguntas actualizadas esta sesión: ${totalUpdated}`);
  console.log(`   Total preguntas RIPA con imagen: ${conImagen} / ${totalRipa} (${Math.round(conImagen/totalRipa*100)}%)`);
}

main().catch(e => { console.error('Error:', e); process.exit(1); });

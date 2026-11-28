/**
 * scripts/pdf-extractor.js
 * Descarga un PDF desde una URL (o lee uno local) y extrae el texto.
 * Usa pdf-parse (ya incluido en package.json).
 */

import fs from 'fs';
import path from 'path';
import https from 'https';
import http from 'http';

/**
 * Descarga un PDF desde una URL y devuelve el Buffer.
 * @param {string} url
 * @returns {Promise<Buffer>}
 */
export function downloadPdf(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const chunks = [];

    protocol.get(url, (res) => {
      // Seguir redirecciones
      if (res.statusCode === 301 || res.statusCode === 302) {
        return downloadPdf(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} al descargar ${url}`));
      }
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/**
 * Extrae el texto de un Buffer PDF.
 * @param {Buffer} pdfBuffer
 * @returns {Promise<string>}
 */
export async function extractTextFromBuffer(pdfBuffer) {
  // Import dinámico para compatibilidad ESM
  const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
  const data = await pdfParse(pdfBuffer);
  return data.text;
}

/**
 * Descarga y extrae texto de un PDF remoto.
 * @param {string} url
 * @returns {Promise<{ text: string, buffer: Buffer }>}
 */
export async function extractTextFromUrl(url) {
  console.log(`📥 Descargando PDF: ${url}`);
  const buffer = await downloadPdf(url);
  console.log(`✅ Descargado (${(buffer.length / 1024).toFixed(1)} KB)`);
  const text = await extractTextFromBuffer(buffer);
  console.log(`📄 Texto extraído (${text.length} caracteres)`);
  return { text, buffer };
}

/**
 * Lee y extrae texto de un PDF local.
 * @param {string} filePath
 * @returns {Promise<{ text: string, buffer: Buffer }>}
 */
export async function extractTextFromFile(filePath) {
  const buffer = fs.readFileSync(path.resolve(filePath));
  const text = await extractTextFromBuffer(buffer);
  return { text, buffer };
}

/**
 * Guarda el buffer del PDF en disco para referencia.
 * @param {Buffer} buffer
 * @param {string} filename
 * @returns {string} ruta guardada
 */
export function savePdfLocally(buffer, filename) {
  const dir = path.resolve('scripts', 'downloaded-pdfs');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, filename);
  fs.writeFileSync(dest, buffer);
  console.log(`💾 PDF guardado en: ${dest}`);
  return dest;
}

#!/usr/bin/env node
/**
 * read-answer-sheet-local.mjs
 * 
 * Reads an OMR answer sheet image (JPG/PNG) locally using Claude vision.
 * Delegates to a subagent since this tool's model might not have vision.
 * 
 * Usage:
 *   node read-answer-sheet-local.mjs <image-path>
 */

import fs from 'fs';
import path from 'path';

async function readAnswerSheet(imagePath) {
  if (!fs.existsSync(imagePath)) {
    console.error(`❌ File not found: ${imagePath}`);
    process.exit(1);
  }

  console.log(`📸 Analyzing answer sheet: ${imagePath}`);
  
  // Read image file and encode as base64
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = imageBuffer.toString('base64');
  
  // Determine media type
  const ext = path.extname(imagePath).toLowerCase();
  const mediaType = ext === '.png' ? 'image/png' : 'image/jpeg';

  const prompt = `You are reading a Spanish OMR (Optical Mark Recognition) answer sheet for a nautical exam.

The sheet typically has 4 blocks of 25 questions each (100 questions total), arranged side by side.
Each block has columns labeled A, B, C, D for the 4 answer options.
Filled bubbles are marked with dark dots or checkmarks inside.

**Task:** Extract ALL visible filled answers.

**Output format:** Return ONLY valid JSON (no markdown, no explanations, no extra text):
{
  "answers": {
    "1": "a",
    "2": "b",
    "3": "c",
    ...
  },
  "total_marked": 45,
  "notes": "Blocks 3-4 appear blank" or similar
}

Rules:
- Only include questions where you clearly see a filled bubble
- Use lowercase letters: a, b, c, d
- If uncertain about a bubble, skip it
- If the page appears to be a question sheet (not an answer sheet), return empty answers object`;

  // For now, just show instructions
  console.log('\n📋 Prompt sent to vision model:');
  console.log(prompt);
  console.log('\n📸 Image (base64 length):', base64Image.length);
  console.log('\n⚠️  To use this, call the agent with the image attached.');
  console.log('\nExample usage from your model:');
  console.log('  Read the JPG and extract ALL filled bubbles.');
  console.log('  Return JSON with answers object (question number -> letter).');
}

const imagePath = process.argv[2];
if (!imagePath) {
  console.error('Usage: node read-answer-sheet-local.mjs <image-path>');
  process.exit(1);
}

await readAnswerSheet(imagePath);

#!/usr/bin/env node
/**
 * read-answer-sheet.mjs
 * 
 * Reads an OMR answer sheet PDF (Andalucía scanned form) and extracts answers visually.
 * Supports 4-block 100-question layout (but only reads filled bubbles).
 * 
 * Usage:
 *   node read-answer-sheet.mjs <input-pdf>
 *   node read-answer-sheet.mjs --file solutions.pdf
 *   node read-answer-sheet.mjs --url https://example.com/solutions.pdf
 */

import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk';
import 'dotenv/config';

const execAsync = promisify(exec);

async function convertPdfToJpg(pdfPath, outputPath) {
  console.log(`📄 Converting PDF to JPG: ${pdfPath}`);
  
  // Use pdftoppm to convert PDF to JPG (page 1 only)
  const cmd = `pdftoppm -jpeg -f 1 -l 1 -r 150 "${pdfPath}" "${outputPath.replace(/\.jpg$/, '')}"`;
  
  try {
    await execAsync(cmd);
    const jpgFile = outputPath.replace(/\.jpg$/, '-1.jpg');
    if (fs.existsSync(jpgFile)) {
      fs.renameSync(jpgFile, outputPath);
      console.log(`✅ Converted: ${outputPath}`);
      return outputPath;
    }
  } catch (err) {
    console.error('❌ pdftoppm failed, trying ImageMagick:', err.message);
    const convertCmd = `convert "${pdfPath}[0]" -quality 90 "${outputPath}"`;
    await execAsync(convertCmd);
    console.log(`✅ Converted with ImageMagick: ${outputPath}`);
    return outputPath;
  }
}

async function readAnswersWithVision(jpgPath) {
  console.log(`👁️  Reading answer sheet with vision model...`);
  
  const client = new AnthropicBedrock({
    apiKey: process.env.BEDROCK_API_KEY,
    awsRegion: 'eu-west-1',
  });
  
  // Read image file and encode as base64
  const imageBuffer = fs.readFileSync(jpgPath);
  const base64Image = imageBuffer.toString('base64');
  
  const prompt = `You are reading a Spanish OMR (Optical Mark Recognition) answer sheet for a nautical exam.

The sheet has 4 blocks of 25 questions each (100 questions total), arranged side by side.
Each block has columns labeled A, B, C, D for the 4 answer options.
Filled bubbles are marked with dark dots or checkmarks inside.

**Task:** Extract ALL visible filled answers.

**Output format:** Return ONLY a JSON object (no markdown, no explanations):
{
  "answers": {
    "1": "a",
    "2": "b",
    "3": "c",
    ...
    "100": "d"
  },
  "total_marked": 45,
  "notes": "Blocks 3-4 appear blank" or similar
}

If a question row has no bubble filled, omit it from the answers object.
Only include questions where you clearly see a filled bubble.

**Important:** Be precise. If you're unsure about a bubble, skip it rather than guess.`;

  try {
    const message = await client.messages.create({
      model: 'eu.anthropic.claude-haiku-4-5-20251001-v1:0',
      max_tokens: 2048,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: base64Image,
              },
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
        },
      ],
    });

    const responseText = message.content[0].type === 'text' ? message.content[0].text : '';
    
    // Parse JSON from response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('❌ No JSON found in response');
      console.error('Response:', responseText);
      return null;
    }
    
    const result = JSON.parse(jsonMatch[0]);
    console.log(`✅ Extracted ${Object.keys(result.answers || {}).length} answers`);
    if (result.notes) console.log(`   📝 ${result.notes}`);
    
    return result;
  } catch (err) {
    console.error('❌ Vision API error:', err.message);
    throw err;
  }
}

async function main() {
  const args = process.argv.slice(2);
  let inputFile = args[0];
  
  if (!inputFile) {
    console.error('Usage: node read-answer-sheet.mjs <pdf-or-jpg-file>');
    process.exit(1);
  }
  
  // Handle --file and --url flags
  if (inputFile === '--file' || inputFile === '--url') {
    inputFile = args[1];
  }
  
  if (!fs.existsSync(inputFile)) {
    console.error(`❌ File not found: ${inputFile}`);
    process.exit(1);
  }
  
  // Convert PDF to JPG if needed, otherwise use JPG directly
  let jpgPath = inputFile;
  if (inputFile.toLowerCase().endsWith('.pdf')) {
    jpgPath = inputFile.replace(/\.pdf$/i, '_answers.jpg');
    await convertPdfToJpg(inputFile, jpgPath);
  } else {
    console.log(`✅ Using JPG directly: ${jpgPath}`);
  }
  
  // Read answers with vision
  const result = await readAnswersWithVision(jpgPath);
  
  if (!result) {
    process.exit(1);
  }
  
  // Output as JSON and formatted
  console.log('\n📋 Raw JSON:');
  console.log(JSON.stringify(result, null, 2));
  
  // Format as space-separated answer key
  const answers = result.answers || {};
  const ordered = Object.keys(answers)
    .map(Number)
    .sort((a, b) => a - b);
  
  console.log('\n🔑 Answer Key:');
  console.log(ordered.map(n => `${n}${answers[n]}`).join(' '));
  
  // Write to file
  const outputFile = inputFile.replace(/\.pdf$/i, '_answers.json');
  fs.writeFileSync(outputFile, JSON.stringify(result, null, 2));
  console.log(`\n💾 Saved to: ${outputFile}`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});

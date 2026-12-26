#!/usr/bin/env node
/**
 * CLI de BPM Studio:
 *   node server/cli.mjs generate <spec.json> [salida.bpmn]
 *   node server/cli.mjs validate <archivo.bpmn>
 *   node server/cli.mjs doc <archivo.bpmn> [salida.md]
 *   node server/cli.mjs templates
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  generateBpmnXml,
  generateMarkdownDoc,
  validateBpmnXml
} from '../src/core/bpmnEngine.mjs';
import { BPMN_TEMPLATES } from '../src/core/templates.mjs';

const [, , cmd, arg1, arg2] = process.argv;

function usage() {
  console.log(`Uso:
  npm run cli -- generate <spec.json> [salida.bpmn]
  npm run cli -- validate <archivo.bpmn>
  npm run cli -- doc <archivo.bpmn> [salida.md]
  npm run cli -- templates`);
}

if (!cmd || cmd === '--help' || cmd === '-h') {
  usage();
  process.exit(0);
}

if (cmd === 'templates') {
  for (const t of BPMN_TEMPLATES) {
    console.log(`- ${t.key}: ${t.title} — ${t.description}`);
  }
  process.exit(0);
}

if (cmd === 'generate') {
  if (!arg1) {
    console.error('Error: indica la ruta al archivo spec.json');
    process.exit(1);
  }
  const spec = JSON.parse(fs.readFileSync(path.resolve(arg1), 'utf8'));
  const xml = generateBpmnXml(spec);
  if (arg2) {
    const outPath = path.resolve(arg2);
    fs.writeFileSync(outPath, xml, 'utf8');
    console.log(`Generado: ${outPath}`);
  } else {
    process.stdout.write(xml);
  }
  process.exit(0);
}

if (cmd === 'validate') {
  if (!arg1) {
    console.error('Error: indica la ruta al archivo .bpmn');
    process.exit(1);
  }
  const xml = fs.readFileSync(path.resolve(arg1), 'utf8');
  const issues = validateBpmnXml(xml);
  if (issues.length === 0) {
    console.log('OK: diagrama BPMN 2.0 válido sin errores ni advertencias.');
    process.exit(0);
  }
  for (const issue of issues) {
    console.log(`[${issue.severity.toUpperCase()}] ${issue.code}: ${issue.message}`);
  }
  const hasErrors = issues.some((i) => i.severity === 'error');
  process.exit(hasErrors ? 2 : 0);
}

if (cmd === 'doc') {
  if (!arg1) {
    console.error('Error: indica la ruta al archivo .bpmn');
    process.exit(1);
  }
  const xml = fs.readFileSync(path.resolve(arg1), 'utf8');
  const summary = generateMarkdownDoc(xml);
  if (arg2) {
    const outPath = path.resolve(arg2);
    fs.writeFileSync(outPath, summary.markdown, 'utf8');
    console.log(`Documentación generada: ${outPath}`);
  } else {
    process.stdout.write(summary.markdown + '\n');
  }
  process.exit(0);
}

console.error(`Comando desconocido: ${cmd}`);
usage();
process.exit(1);

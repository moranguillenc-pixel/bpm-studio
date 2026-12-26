#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP Server for BPM Studio.
 * Protocol: JSON-RPC 2.0 over newline-delimited stdin/stdout (MCP 2024-11-05).
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {
  generateBpmnXml,
  generateMarkdownDoc,
  validateBpmnXml
} from '../src/core/bpmnEngine.mjs';
import { BPMN_TEMPLATES } from '../src/core/templates.mjs';

const SERVER_INFO = {
  name: 'bpm-studio-mcp',
  version: '0.1.0'
};

const TOOLS = [
  {
    name: 'create_bpmn_from_spec',
    description:
      'Genera un archivo BPMN 2.0 XML (.bpmn) válido con auto-layout BPMNDI compatible con Bizagi Modeler y bpmn-js.',
    inputSchema: {
      type: 'object',
      properties: {
        spec: {
          type: 'object',
          description:
            'Especificación del proceso: { name, poolName?, lanes: [{id,name}], nodes: [{id,type,name,laneId?,documentation?}], flows: [{id,source,target,name?}] }'
        },
        outputPath: {
          type: 'string',
          description: 'Ruta opcional donde guardar el archivo .bpmn.'
        }
      },
      required: ['spec']
    }
  },
  {
    name: 'validate_bpmn_file',
    description:
      'Valida un archivo .bpmn (o string XML) con reglas estilo Bizagi (inicio/fin, nodos desconectados, compuertas sin etiqueta).',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Ruta al archivo .bpmn' },
        xml: { type: 'string', description: 'Contenido XML directo si no se pasa filePath' }
      }
    }
  },
  {
    name: 'summarize_bpmn_file',
    description:
      'Genera documentación en Markdown (roles, actividades, compuertas y flujos) a partir de un archivo .bpmn o XML.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Ruta al archivo .bpmn' },
        xml: { type: 'string', description: 'Contenido XML directo si no se pasa filePath' }
      }
    }
  },
  {
    name: 'list_bpmn_templates',
    description: 'Lista las plantillas BPMN 2.0 listas para usar como base.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

function readXmlInput(args) {
  if (args?.xml) return String(args.xml);
  if (args?.filePath) return fs.readFileSync(path.resolve(args.filePath), 'utf8');
  throw new Error('Debes indicar "filePath" o "xml".');
}

function callTool(name, args = {}) {
  switch (name) {
    case 'list_bpmn_templates': {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(BPMN_TEMPLATES, null, 2)
          }
        ]
      };
    }

    case 'create_bpmn_from_spec': {
      const xml = generateBpmnXml(args.spec);
      const issues = validateBpmnXml(xml);
      let savedTo = null;
      if (args.outputPath) {
        savedTo = path.resolve(args.outputPath);
        fs.mkdirSync(path.dirname(savedTo), { recursive: true });
        fs.writeFileSync(savedTo, xml, 'utf8');
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                savedTo,
                issueCount: issues.length,
                issues,
                xmlBytes: Buffer.byteLength(xml, 'utf8'),
                xml: savedTo ? undefined : xml
              },
              null,
              2
            )
          }
        ]
      };
    }

    case 'validate_bpmn_file': {
      const xml = readXmlInput(args);
      const issues = validateBpmnXml(xml);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                valid: !issues.some((i) => i.severity === 'error'),
                errorCount: issues.filter((i) => i.severity === 'error').length,
                warningCount: issues.filter((i) => i.severity === 'warning').length,
                issues
              },
              null,
              2
            )
          }
        ]
      };
    }

    case 'summarize_bpmn_file': {
      const xml = readXmlInput(args);
      const summary = generateMarkdownDoc(xml);
      return {
        content: [
          {
            type: 'text',
            text: summary.markdown
          }
        ]
      };
    }

    default:
      throw new Error(`Herramienta desconocida: ${name}`);
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      }
    });
    return;
  }

  if (method === 'notifications/initialized') {
    return;
  }

  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS }
    });
    return;
  }

  if (method === 'tools/call') {
    try {
      const result = callTool(params?.name, params?.arguments);
      send({ jsonrpc: '2.0', id, result });
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err?.message ?? String(err) }]
        }
      });
    }
    return;
  }

  if (id !== undefined) {
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    });
  }
});

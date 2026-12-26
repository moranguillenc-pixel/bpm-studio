#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP Server for BPM Studio.
 * Protocol: JSON-RPC 2.0 over newline-delimited stdin/stdout (MCP 2024-11-05).
 * Includes live Supabase room sync: pull_bpmn_from_room & push_bpmn_to_room.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {
  generateBpmnXml,
  generateMarkdownDoc,
  parseBpmnXml,
  validateBpmnXml
} from '../src/core/bpmnEngine.mjs';
import { BPMN_TEMPLATES } from '../src/core/templates.mjs';

const SERVER_INFO = {
  name: 'bpm-studio-mcp',
  version: '0.3.0'
};

const SUPABASE_URL =
  process.env.BPM_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://oysvscthvrnxiwshpssk.supabase.co';
const SUPABASE_KEY =
  process.env.BPM_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_6nfNqAsEhd8AuG00ohvCOg_vfIbrArN';

function normalizePin(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

async function supabaseRpc(fnName, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase RPC ${fnName} (${res.status}): ${errText}`);
  }
  return res.json();
}

async function broadcastRoomUpdate(pin, payload) {
  const cleanPin = normalizePin(pin);
  try {
    await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `bpm-room:${cleanPin}`,
            event: 'diagram_update',
            payload
          }
        ]
      })
    });
  } catch {
    // Non-fatal: diagram is already persisted in Postgres
  }
}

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
    name: 'create_room_and_push',
    description:
      'Crea automáticamente una nueva sala compartida en BPM Studio, sube el diagrama BPMN 2.0 y devuelve el PIN y el enlace directo listo para abrir o compartir.',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Nombre del trabajo o proceso.'
        },
        adminName: {
          type: 'string',
          description: 'Nombre del administrador (por defecto: "Carlos").'
        },
        spec: {
          type: 'object',
          description: 'Especificación JSON del proceso (si no se envía xml).'
        },
        xml: {
          type: 'string',
          description: 'XML BPMN 2.0 directo (alternativa a spec).'
        }
      },
      required: ['title']
    }
  },
  {
    name: 'push_bpmn_to_room',
    description:
      'Genera o sube un diagrama BPMN 2.0 directo a una sala compartida de BPM Studio por su PIN y lo actualiza en tiempo real para todos los integrantes.',
    inputSchema: {
      type: 'object',
      properties: {
        pin: {
          type: 'string',
          description: 'PIN de 6 caracteres de la sala (ej. ABC-123).'
        },
        spec: {
          type: 'object',
          description: 'Especificación JSON del proceso (si no se envía xml).'
        },
        xml: {
          type: 'string',
          description: 'XML BPMN 2.0 directo (alternativa a spec).'
        },
        title: {
          type: 'string',
          description: 'Título opcional para actualizar el nombre de la sala.'
        },
        senderName: {
          type: 'string',
          description: 'Nombre que verán los compañeros (por defecto: "Agente IA").'
        }
      },
      required: ['pin']
    }
  },
  {
    name: 'pull_bpmn_from_room',
    description:
      'Lee el diagrama BPMN actual de una sala compartida por su PIN para analizarlo, validarlo o modificarlo.',
    inputSchema: {
      type: 'object',
      properties: {
        pin: {
          type: 'string',
          description: 'PIN de 6 caracteres de la sala (ej. ABC-123).'
        }
      },
      required: ['pin']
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

async function callTool(name, args = {}) {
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

    case 'create_room_and_push': {
      const title = String(args.title || args.spec?.name || 'Nuevo Proceso').trim();
      const adminName = String(args.adminName || 'Carlos').trim();
      const xml = args.xml ? String(args.xml) : generateBpmnXml(args.spec);
      const issues = validateBpmnXml(xml);

      const created = await supabaseRpc('create_room', {
        p_title: title,
        p_admin_name: adminName,
        p_xml: xml
      });

      const formattedPin =
        created.pin.length === 6
          ? `${created.pin.slice(0, 3)}-${created.pin.slice(3)}`
          : created.pin;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                pin: formattedPin,
                rawPin: created.pin,
                title: created.title,
                admin_name: created.admin_name,
                url: `https://bpm-studio-jade.vercel.app/?pin=${created.pin}`,
                issueCount: issues.length,
                issues
              },
              null,
              2
            )
          }
        ]
      };
    }

    case 'pull_bpmn_from_room': {
      const cleanPin = normalizePin(args.pin);
      if (cleanPin.length !== 6) throw new Error('PIN inválido (debe tener 6 caracteres).');
      const room = await supabaseRpc('join_room_by_pin', { p_pin: cleanPin });
      if (!room) throw new Error(`No existe ninguna sala con el PIN ${cleanPin}.`);
      const parsed = parseBpmnXml(room.xml || '');
      const issues = validateBpmnXml(room.xml || '');
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                pin: room.pin,
                title: room.title,
                admin_name: room.admin_name,
                version: room.version,
                updated_at: room.updated_at,
                spec: parsed,
                issues,
                xml: room.xml
              },
              null,
              2
            )
          }
        ]
      };
    }

    case 'push_bpmn_to_room': {
      const cleanPin = normalizePin(args.pin);
      if (cleanPin.length !== 6) throw new Error('PIN inválido (debe tener 6 caracteres).');
      const xml = args.xml ? String(args.xml) : generateBpmnXml(args.spec);
      const title = String(args.title || args.spec?.name || '').trim();
      const senderName = String(args.senderName || 'Agente IA').trim();
      const issues = validateBpmnXml(xml);

      const updated = await supabaseRpc('update_room_diagram', {
        p_pin: cleanPin,
        p_title: title,
        p_xml: xml
      });

      await broadcastRoomUpdate(cleanPin, {
        xml,
        title: title || 'Proceso BPMN',
        senderId: `mcp-agent-${Date.now()}`,
        senderName
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                pin: cleanPin,
                version: updated.version,
                updated_at: updated.updated_at,
                issueCount: issues.length,
                issues,
                url: `https://bpm-studio-jade.vercel.app/?pin=${cleanPin}`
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

rl.on('line', async (line) => {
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
      const result = await callTool(params?.name, params?.arguments);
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

/**
 * Clean-room BPMN 2.0 XML Generator, Auto-Layout, Validator, and Documentation Exporter.
 * Output conforms to OMG BPMN 2.0 + BPMNDI so it opens directly in Bizagi Modeler and bpmn-js.
 */

const VALID_NODE_TYPES = new Set([
  'startEvent',
  'endEvent',
  'intermediateThrowEvent',
  'task',
  'userTask',
  'serviceTask',
  'scriptTask',
  'manualTask',
  'sendTask',
  'receiveTask',
  'businessRuleTask',
  'subProcess',
  'callActivity',
  'exclusiveGateway',
  'parallelGateway',
  'inclusiveGateway'
]);

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(value) {
  return String(value ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function sanitizeId(raw, fallback) {
  const cleaned = String(raw ?? fallback)
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (!cleaned) return fallback;
  return /^[a-zA-Z_]/.test(cleaned) ? cleaned : `id_${cleaned}`;
}

function getDimensions(type) {
  if (type === 'startEvent' || type === 'endEvent' || type === 'intermediateThrowEvent') {
    return { width: 36, height: 36 };
  }
  if (type.endsWith('Gateway')) {
    return { width: 50, height: 50 };
  }
  return { width: 130, height: 76 };
}

/**
 * Computes topological column depths using BFS from start events (fallback to zero in-degree).
 */
function computeColumns(nodes, flows) {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const incoming = new Map();
  const outgoing = new Map();
  for (const n of nodes) {
    incoming.set(n.id, []);
    outgoing.set(n.id, []);
  }
  for (const f of flows) {
    if (nodeIds.has(f.source) && nodeIds.has(f.target)) {
      outgoing.get(f.source).push(f.target);
      incoming.get(f.target).push(f.source);
    }
  }

  const col = new Map();
  const queue = [];

  for (const n of nodes) {
    if (n.type === 'startEvent' || (incoming.get(n.id)?.length ?? 0) === 0) {
      col.set(n.id, 0);
      queue.push(n.id);
    }
  }

  // BFS with loop protection
  let head = 0;
  const maxDepth = nodes.length + 2;
  while (head < queue.length) {
    const curr = queue[head++];
    const currCol = col.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      const candidate = Math.min(currCol + 1, maxDepth);
      if (!col.has(next) || (col.get(next) < candidate && candidate <= maxDepth)) {
        // Guard against cycles pushing forever
        if (col.has(next) && candidate > nodes.length) continue;
        col.set(next, candidate);
        queue.push(next);
      }
    }
  }

  for (const n of nodes) {
    if (!col.has(n.id)) col.set(n.id, 0);
  }
  return col;
}

/**
 * Generates a full BPMN 2.0 XML document with BPMNDI shapes and orthogonal edge waypoints.
 */
export function generateBpmnXml(rawSpec) {
  if (!rawSpec || !Array.isArray(rawSpec.nodes) || rawSpec.nodes.length === 0) {
    throw new Error('El proceso requiere al menos un nodo en spec.nodes.');
  }

  const processName = String(rawSpec.name || 'Proceso sin título').trim();
  const poolName = String(rawSpec.poolName || processName).trim();
  const baseId = sanitizeId(rawSpec.id, 'Process_Main');
  const processId = `Process_${baseId}`;
  const collabId = `Collaboration_${baseId}`;
  const participantId = `Participant_${baseId}`;
  const diagramId = `BPMNDiagram_${baseId}`;
  const planeId = `BPMNPlane_${baseId}`;

  // Normalize lanes
  const hasExplicitLanes = Array.isArray(rawSpec.lanes) && rawSpec.lanes.length > 0;
  const lanes = hasExplicitLanes
    ? rawSpec.lanes.map((l, idx) => ({
        id: sanitizeId(l.id, `Lane_${idx + 1}`),
        name: String(l.name || `Rol ${idx + 1}`).trim()
      }))
    : [];

  const laneIdSet = new Set(lanes.map((l) => l.id));

  // Normalize nodes
  const idMap = new Map();
  const nodes = rawSpec.nodes.map((n, idx) => {
    const id = sanitizeId(n.id, `Node_${idx + 1}`);
    idMap.set(n.id, id);
    const type = VALID_NODE_TYPES.has(n.type) ? n.type : 'task';
    let laneId = n.laneId ? sanitizeId(n.laneId, '') : undefined;
    if (lanes.length > 0 && (!laneId || !laneIdSet.has(laneId))) {
      laneId = lanes[0].id;
    }
    return {
      id,
      type,
      name: String(n.name || '').trim(),
      laneId,
      documentation: n.documentation ? String(n.documentation).trim() : ''
    };
  });

  // Normalize flows
  const validNodeIds = new Set(nodes.map((n) => n.id));
  const flows = (Array.isArray(rawSpec.flows) ? rawSpec.flows : [])
    .map((f, idx) => ({
      id: sanitizeId(f.id, `Flow_${idx + 1}`),
      source: idMap.get(f.source) ?? sanitizeId(f.source, ''),
      target: idMap.get(f.target) ?? sanitizeId(f.target, ''),
      name: f.name ? String(f.name).trim() : ''
    }))
    .filter((f) => validNodeIds.has(f.source) && validNodeIds.has(f.target));

  // Compute adjacency
  const incomingMap = new Map();
  const outgoingMap = new Map();
  for (const n of nodes) {
    incomingMap.set(n.id, []);
    outgoingMap.set(n.id, []);
  }
  for (const f of flows) {
    outgoingMap.get(f.source).push(f.id);
    incomingMap.get(f.target).push(f.id);
  }

  // Compute layout
  const colMap = computeColumns(nodes, flows);
  const maxCol = Math.max(0, ...Array.from(colMap.values()));

  const colSpacing = 195;
  const startX = hasExplicitLanes ? 235 : 175;
  const laneHeaderWidth = 30;
  const poolHeaderWidth = 30;
  const poolOriginX = 110;
  const poolOriginY = 90;
  const rowHeight = 135;
  const lanePadY = 24;

  // Group nodes per lane (or single virtual lane)
  const effectiveLanes = hasExplicitLanes
    ? lanes
    : [{ id: '__default__', name: poolName }];

  const laneBounds = new Map();
  const nodeBounds = new Map();
  let currentY = poolOriginY;

  for (const lane of effectiveLanes) {
    const laneNodes = hasExplicitLanes
      ? nodes.filter((n) => n.laneId === lane.id)
      : nodes;

    // Count max stacked nodes in the same column for this lane
    const byCol = new Map();
    for (const n of laneNodes) {
      const c = colMap.get(n.id) ?? 0;
      if (!byCol.has(c)) byCol.set(c, []);
      byCol.get(c).push(n);
    }

    let maxStack = 1;
    for (const list of byCol.values()) {
      if (list.length > maxStack) maxStack = list.length;
    }

    const height = Math.max(150, maxStack * rowHeight + lanePadY);
    laneBounds.set(lane.id, { y: currentY, height });

    for (const [c, list] of byCol.entries()) {
      const slotH = height / list.length;
      list.forEach((n, idx) => {
        const dims = getDimensions(n.type);
        const centerX = startX + c * colSpacing;
        const centerY = currentY + slotH * idx + slotH / 2;
        nodeBounds.set(n.id, {
          x: Math.round(centerX - dims.width / 2),
          y: Math.round(centerY - dims.height / 2),
          width: dims.width,
          height: dims.height
        });
      });
    }

    currentY += height;
  }

  const totalWidth = Math.max(900, startX + (maxCol + 1) * colSpacing + 70 - poolOriginX);
  const totalHeight = Math.max(260, currentY - poolOriginY);

  // Build XML sections
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    '<bpmn:definitions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
      ' xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"' +
      ' xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"' +
      ' xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"' +
      ' xmlns:di="http://www.omg.org/spec/DD/20100524/DI"' +
      ` id="Definitions_${baseId}" targetNamespace="http://bpmn.io/schema/bpmn"` +
      ' exporter="BPM Studio" exporterVersion="0.1.0">'
  );

  lines.push(`  <bpmn:collaboration id="${collabId}">`);
  lines.push(
    `    <bpmn:participant id="${participantId}" name="${escapeXml(poolName)}" processRef="${processId}" />`
  );
  lines.push('  </bpmn:collaboration>');

  lines.push(`  <bpmn:process id="${processId}" name="${escapeXml(processName)}" isExecutable="false">`);

  if (hasExplicitLanes) {
    lines.push(`    <bpmn:laneSet id="LaneSet_${baseId}">`);
    for (const lane of lanes) {
      lines.push(`      <bpmn:lane id="${lane.id}" name="${escapeXml(lane.name)}">`);
      for (const n of nodes.filter((x) => x.laneId === lane.id)) {
        lines.push(`        <bpmn:flowNodeRef>${n.id}</bpmn:flowNodeRef>`);
      }
      lines.push('      </bpmn:lane>');
    }
    lines.push('    </bpmn:laneSet>');
  }

  for (const n of nodes) {
    const nameAttr = n.name ? ` name="${escapeXml(n.name)}"` : '';
    const inc = incomingMap.get(n.id) ?? [];
    const out = outgoingMap.get(n.id) ?? [];
    const hasChildren = inc.length > 0 || out.length > 0 || Boolean(n.documentation);

    if (!hasChildren) {
      lines.push(`    <bpmn:${n.type} id="${n.id}"${nameAttr} />`);
    } else {
      lines.push(`    <bpmn:${n.type} id="${n.id}"${nameAttr}>`);
      if (n.documentation) {
        lines.push(`      <bpmn:documentation>${escapeXml(n.documentation)}</bpmn:documentation>`);
      }
      for (const fid of inc) lines.push(`      <bpmn:incoming>${fid}</bpmn:incoming>`);
      for (const fid of out) lines.push(`      <bpmn:outgoing>${fid}</bpmn:outgoing>`);
      lines.push(`    </bpmn:${n.type}>`);
    }
  }

  for (const f of flows) {
    const nameAttr = f.name ? ` name="${escapeXml(f.name)}"` : '';
    lines.push(
      `    <bpmn:sequenceFlow id="${f.id}" sourceRef="${f.source}" targetRef="${f.target}"${nameAttr} />`
    );
  }

  lines.push('  </bpmn:process>');

  // BPMNDI section
  lines.push(`  <bpmndi:BPMNDiagram id="${diagramId}">`);
  lines.push(`    <bpmndi:BPMNPlane id="${planeId}" bpmnElement="${collabId}">`);

  lines.push(`      <bpmndi:BPMNShape id="${participantId}_di" bpmnElement="${participantId}" isHorizontal="true">`);
  lines.push(
    `        <dc:Bounds x="${poolOriginX}" y="${poolOriginY}" width="${totalWidth}" height="${totalHeight}" />`
  );
  lines.push('        <bpmndi:BPMNLabel />');
  lines.push('      </bpmndi:BPMNShape>');

  if (hasExplicitLanes) {
    for (const lane of lanes) {
      const lb = laneBounds.get(lane.id);
      lines.push(`      <bpmndi:BPMNShape id="${lane.id}_di" bpmnElement="${lane.id}" isHorizontal="true">`);
      lines.push(
        `        <dc:Bounds x="${poolOriginX + poolHeaderWidth}" y="${lb.y}" width="${totalWidth - laneHeaderWidth}" height="${lb.height}" />`
      );
      lines.push('        <bpmndi:BPMNLabel />');
      lines.push('      </bpmndi:BPMNShape>');
    }
  }

  for (const n of nodes) {
    const b = nodeBounds.get(n.id);
    const isMarker = n.type === 'exclusiveGateway';
    const markerAttr = isMarker ? ' isMarkerVisible="true"' : '';
    lines.push(`      <bpmndi:BPMNShape id="${n.id}_di" bpmnElement="${n.id}"${markerAttr}>`);
    lines.push(`        <dc:Bounds x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" />`);
    if (n.name) {
      lines.push('        <bpmndi:BPMNLabel />');
    }
    lines.push('      </bpmndi:BPMNShape>');
  }

  for (const f of flows) {
    const sb = nodeBounds.get(f.source);
    const tb = nodeBounds.get(f.target);
    const sCx = Math.round(sb.x + sb.width / 2);
    const sCy = Math.round(sb.y + sb.height / 2);
    const tCx = Math.round(tb.x + tb.width / 2);
    const tCy = Math.round(tb.y + tb.height / 2);

    let waypoints;
    if (tb.x >= sb.x + sb.width - 10) {
      // Forward left-to-right orthogonal route
      const sx = sb.x + sb.width;
      const sy = sCy;
      const tx = tb.x;
      const ty = tCy;
      if (Math.abs(sy - ty) <= 4) {
        waypoints = [
          [sx, sy],
          [tx, ty]
        ];
      } else {
        const midX = Math.round((sx + tx) / 2);
        waypoints = [
          [sx, sy],
          [midX, sy],
          [midX, ty],
          [tx, ty]
        ];
      }
    } else if (Math.abs(sCx - tCx) < 60) {
      // Vertical transition between lanes
      const down = tCy > sCy;
      waypoints = [
        [sCx, down ? sb.y + sb.height : sb.y],
        [tCx, down ? tb.y : tb.y + tb.height]
      ];
    } else {
      // Loop-back route underneath/above
      const sx = sCx;
      const sy = sb.y + sb.height;
      const loopY = Math.max(sb.y + sb.height, tb.y + tb.height) + 32;
      const tx = tCx;
      const ty = tb.y + tb.height;
      waypoints = [
        [sx, sy],
        [sx, loopY],
        [tx, loopY],
        [tx, ty]
      ];
    }

    lines.push(`      <bpmndi:BPMNEdge id="${f.id}_di" bpmnElement="${f.id}">`);
    for (const [wx, wy] of waypoints) {
      lines.push(`        <di:waypoint x="${wx}" y="${wy}" />`);
    }
    if (f.name) {
      lines.push('        <bpmndi:BPMNLabel />');
    }
    lines.push('      </bpmndi:BPMNEdge>');
  }

  lines.push('    </bpmndi:BPMNPlane>');
  lines.push('  </bpmndi:BPMNDiagram>');
  lines.push('</bpmn:definitions>');

  return lines.join('\n') + '\n';
}

/**
 * Extracts structured elements from BPMN 2.0 XML (works in both Node and browser without DOMParser).
 */
export function parseBpmnXml(xml) {
  const processMatch = xml.match(/<(?:[\w-]+:)?process\b([^>]*)>/i);
  const processNameMatch = processMatch?.[1]?.match(/\bname="([^"]*)"/i);
  const processName = processNameMatch ? unescapeXml(processNameMatch[1]) : 'Proceso BPMN';

  // Lanes
  const lanes = [];
  const laneNodeMap = new Map();
  const laneRegex = /<(?:[\w-]+:)?lane\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?lane>/gi;
  let lm;
  while ((lm = laneRegex.exec(xml)) !== null) {
    const attrs = lm[1];
    const body = lm[2];
    const id = attrs.match(/\bid="([^"]*)"/i)?.[1] ?? '';
    const name = unescapeXml(attrs.match(/\bname="([^"]*)"/i)?.[1] ?? id);
    lanes.push({ id, name });
    const refRegex = /<(?:[\w-]+:)?flowNodeRef>\s*([^<\s]+)\s*<\/(?:[\w-]+:)?flowNodeRef>/gi;
    let rm;
    while ((rm = refRegex.exec(body)) !== null) {
      laneNodeMap.set(rm[1], id);
    }
  }

  // Flow nodes
  const nodes = [];
  const nodeTagPattern = Array.from(VALID_NODE_TYPES).join('|');
  const nodeRegex = new RegExp(
    `<(?:[\\w-]+:)?(${nodeTagPattern})\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?\\1>)`,
    'gi'
  );
  let nm;
  while ((nm = nodeRegex.exec(xml)) !== null) {
    const type = nm[1];
    const attrs = nm[2];
    const body = nm[3] ?? '';
    const id = attrs.match(/\bid="([^"]*)"/i)?.[1] ?? '';
    const name = unescapeXml(attrs.match(/\bname="([^"]*)"/i)?.[1] ?? '');
    const docMatch = body.match(/<(?:[\w-]+:)?documentation\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?documentation>/i);
    const documentation = docMatch ? unescapeXml(docMatch[1].trim()) : '';
    if (id) {
      nodes.push({
        id,
        type,
        name,
        laneId: laneNodeMap.get(id),
        documentation
      });
    }
  }

  // Sequence flows
  const flows = [];
  const flowRegex = /<(?:[\w-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:[\w-]+:)?sequenceFlow>)/gi;
  let fm;
  while ((fm = flowRegex.exec(xml)) !== null) {
    const attrs = fm[1];
    const id = attrs.match(/\bid="([^"]*)"/i)?.[1] ?? '';
    const source = attrs.match(/\bsourceRef="([^"]*)"/i)?.[1] ?? '';
    const target = attrs.match(/\btargetRef="([^"]*)"/i)?.[1] ?? '';
    const name = unescapeXml(attrs.match(/\bname="([^"]*)"/i)?.[1] ?? '');
    if (id && source && target) {
      flows.push({ id, source, target, name });
    }
  }

  return { name: processName, lanes, nodes, flows };
}

/**
 * Bizagi-style BPMN 2.0 validation rules.
 */
export function validateBpmnXml(xml) {
  const parsed = parseBpmnXml(xml);
  const issues = [];

  const starts = parsed.nodes.filter((n) => n.type === 'startEvent');
  const ends = parsed.nodes.filter((n) => n.type === 'endEvent');

  if (starts.length === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_START_EVENT',
      message: 'Falta un evento de inicio (Start Event).'
    });
  }
  if (ends.length === 0) {
    issues.push({
      severity: 'error',
      code: 'NO_END_EVENT',
      message: 'Falta un evento de fin (End Event).'
    });
  }

  const incoming = new Map();
  const outgoing = new Map();
  for (const n of parsed.nodes) {
    incoming.set(n.id, []);
    outgoing.set(n.id, []);
  }
  for (const f of parsed.flows) {
    if (outgoing.has(f.source)) outgoing.get(f.source).push(f);
    if (incoming.has(f.target)) incoming.get(f.target).push(f);
  }

  for (const n of parsed.nodes) {
    const inc = incoming.get(n.id) ?? [];
    const out = outgoing.get(n.id) ?? [];

    if (n.type !== 'startEvent' && inc.length === 0) {
      issues.push({
        severity: 'error',
        code: 'DISCONNECTED_INCOMING',
        elementId: n.id,
        elementName: n.name,
        message: `"${n.name || n.id}" no tiene flujo de entrada.`
      });
    }
    if (n.type !== 'endEvent' && out.length === 0) {
      issues.push({
        severity: 'error',
        code: 'DISCONNECTED_OUTGOING',
        elementId: n.id,
        elementName: n.name,
        message: `"${n.name || n.id}" no tiene flujo de salida.`
      });
    }
    if (n.type.toLowerCase().includes('task') && !n.name) {
      issues.push({
        severity: 'warning',
        code: 'UNNAMED_TASK',
        elementId: n.id,
        message: `La tarea (${n.id}) no tiene nombre.`
      });
    }
    if (n.type.endsWith('Gateway') && out.length > 1) {
      if (!n.name) {
        issues.push({
          severity: 'warning',
          code: 'UNNAMED_GATEWAY',
          elementId: n.id,
          message: `La compuerta de decisión (${n.id}) no tiene pregunta/nombre.`
        });
      }
      const unlabeled = out.filter((f) => !f.name);
      if (unlabeled.length > 0 && n.type !== 'parallelGateway') {
        issues.push({
          severity: 'warning',
          code: 'UNLABELED_BRANCH',
          elementId: n.id,
          elementName: n.name,
          message: `La compuerta "${n.name || n.id}" tiene ${unlabeled.length} rama(s) sin etiqueta (ej. Sí / No).`
        });
      }
    }
  }

  return issues;
}

/**
 * Generates a Markdown documentation report from BPMN 2.0 XML.
 */
export function generateMarkdownDoc(xml) {
  const parsed = parseBpmnXml(xml);
  const laneName = new Map(parsed.lanes.map((l) => [l.id, l.name]));
  const nodeName = new Map(parsed.nodes.map((n) => [n.id, n.name || n.id]));

  const out = [];
  out.push(`# ${parsed.name}`);
  out.push('');
  out.push(`- **Roles / Carriles:** ${parsed.lanes.length}`);
  out.push(`- **Elementos:** ${parsed.nodes.length}`);
  out.push(`- **Flujos de secuencia:** ${parsed.flows.length}`);
  out.push('');

  if (parsed.lanes.length > 0) {
    out.push('## 1. Roles (Lanes)');
    out.push('');
    for (const l of parsed.lanes) {
      out.push(`- **${l.name}** (\`${l.id}\`)`);
    }
    out.push('');
  }

  out.push('## 2. Actividades y Elementos');
  out.push('');
  out.push('| ID | Tipo | Nombre | Rol | Documentación |');
  out.push('| --- | --- | --- | --- | --- |');
  for (const n of parsed.nodes) {
    const role = n.laneId ? laneName.get(n.laneId) ?? n.laneId : 'General';
    out.push(
      `| \`${n.id}\` | \`${n.type}\` | ${n.name || '*(sin nombre)*'} | ${role} | ${n.documentation || '-'} |`
    );
  }
  out.push('');

  if (parsed.flows.length > 0) {
    out.push('## 3. Flujos de Secuencia');
    out.push('');
    out.push('| Origen | Etiqueta | Destino |');
    out.push('| --- | --- | --- |');
    for (const f of parsed.flows) {
      out.push(
        `| ${nodeName.get(f.source) ?? f.source} | ${f.name || '-'} | ${nodeName.get(f.target) ?? f.target} |`
      );
    }
    out.push('');
  }

  return {
    name: parsed.name,
    laneCount: parsed.lanes.length,
    nodeCount: parsed.nodes.length,
    flowCount: parsed.flows.length,
    markdown: out.join('\n')
  };
}

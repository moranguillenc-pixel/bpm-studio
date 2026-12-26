---
name: bpm-studio-architect
description: "Designs, validates, optimizes, and pushes OMG BPMN 2.0 diagrams into BPM Studio (web app at bpm-studio-jade.vercel.app) and Bizagi Modeler using strict Obsidian BPM theory. Reach for this whenever the user asks to create, fix, review, optimize (As-Is/To-Be), or push a BPM/BPMN process diagram, flow, JSON BpmnSpec, or room PIN in BPM Studio, or asks for Bizagi-compatible modeling. Do not use for generic flowcharts, UML, ER diagrams, or static HTML/SVG editorial diagrams."
---

# BPM Studio Architect

Builds valid, Bizagi-compatible **BPMN 2.0** process models for **BPM Studio** using the OMG BPMN 2.0 and Lean/ISO process rules from Carlos's Obsidian vault (`~/Cerebro/10_Tecsup/BPMN_Modelos_Bizagi/`).

## When to read `references/`
- Read `references/obsidian-bpmn-theory.md` when the user asks for **SIPOC**, **RACI**, **As-Is vs To-Be**, **Lean / 8 Mudas**, **KPIs**, **Bizagi simulation levels**, or **SOP / ISO 31000 risk matrices** alongside the diagram.

## Ordered Modeling Procedure

1. **Choose the delivery target:**
   - User gives a room PIN (e.g. `4EZ-983`) → use MCP `push_bpmn_to_room`.
   - User wants a brand-new shareable room without creating one manually → use MCP `create_room_and_push`.
   - User wants to inspect or refine an existing room → call `pull_bpmn_from_room` first, modify, then `push_bpmn_to_room`.
   - User asks for pasteable JSON → output valid `BpmnSpec` JSON matching the schema below.

2. **Define Pools and Lanes cleanly:**
   - Model each **internal role, area, or system** as a **Lane** (`lanes[]`) inside a single Pool (`poolName`).
   - *Failure prevented:* Sequence flows must never cross between separate Pools; keeping internal actors as Lanes avoids invalid BPMN XML in Bizagi.

3. **Name every activity strictly as `[Verbo en infinitivo] + [Objeto directo]`:**
   - Good: `Verificar stock en almacén`, `Emitir guía de remisión`, `Notificar cierre al usuario`.
   - Bad: `Stock`, `Revisión`, `Aprobado`, `Sistema`.
   - *Failure prevented:* Vague noun labels hide the real action and fail BPMN/Bizagi academic and audit reviews.

4. **Assign exact BPMN 2.0 element types (never default everything to `task`):**
   - **Tasks:**
     - `manualTask` — physical/offline work with zero software (e.g. *Empacar pedido*, *Desayunar*, *Firmar papel*).
     - `userTask` — human performing work inside a screen/system (e.g. *Aprobar solicitud*, *Evaluar expediente*).
     - `serviceTask` — automated backend/API/DB operation (e.g. *Registrar orden en BD*, *Validar RUC*).
     - `scriptTask` — internal rule/script executed automatically without user interaction.
     - `sendTask` / `receiveTask` — sending or waiting for an external message/notification.
     - `businessRuleTask` — decision table / scoring policy evaluation.
   - **Events:**
     - `startEvent` — always include at least one, named after the trigger (e.g. *Pedido recibido*).
     - `endEvent` — always include at least one, named after the outcome (e.g. *Pedido enviado*, *Pedido cancelado*).
     - `intermediateThrowEvent` — milestone or state change mid-flow.
   - **Gateways:**
     - `exclusiveGateway` (XOR) — formulate `name` as a **dichotomous question** (`¿...?`) with mutually exclusive labeled outgoing flows (`Sí` / `No` or explicit conditions).
     - `parallelGateway` (AND) — simultaneous branches with no condition labels.
     - `inclusiveGateway` (OR) — one, several, or all branches whose condition holds.
   - *Failure prevented:* Untyped tasks and unlabeled XOR branches cause immediate warnings in Bizagi and hide automation opportunities.

5. **Enrich `documentation` for value & auditability:**
   - Add concise notes on business rules, SLA/time, software used, or Lean value class (`VA` / `BVA` / `NVA`).
   - For **As-Is**, flag silos (`Excel`, `WhatsApp`, `papel`). For **To-Be**, convert automatable manual steps to `serviceTask` and parallelize independent checks with `parallelGateway`.

6. **Validate before returning or pushing:**
   - Every node except `startEvent` must have >= 1 incoming flow.
   - Every node except `endEvent` must have >= 1 outgoing flow.
   - Every task must have a non-empty infinitive verb name.
   - Every diverging `exclusiveGateway` / `inclusiveGateway` must have a question name AND labels on every outgoing flow.
   - Ensure `issueCount === 0` (`errors === 0`, `warnings === 0`) when calling MCP `push_bpmn_to_room` / `create_room_and_push`.

## `BpmnSpec` JSON Contract (BPM Studio)
```json
{
  "id": "UniqueProcessId",
  "name": "Nombre del proceso",
  "poolName": "Organización o sistema",
  "lanes": [{ "id": "Lane_Rol", "name": "Rol / Área" }],
  "nodes": [
    {
      "id": "Start_1",
      "type": "startEvent",
      "name": "Evento disparador",
      "laneId": "Lane_Rol",
      "documentation": "Opcional: SLA, regla o VA/BVA/NVA"
    }
  ],
  "flows": [
    { "id": "F1", "source": "Start_1", "target": "Task_1", "name": "Sí" }
  ]
}
```

## MCP Server Reference
- Local server path: `/home/carlosmg/.gemini/antigravity/scratch/bpm-studio/server/mcp-server.mjs`
- Tools: `create_room_and_push`, `push_bpmn_to_room`, `pull_bpmn_from_room`, `create_bpmn_from_spec`, `validate_bpmn_file`, `summarize_bpmn_file`, `list_bpmn_templates`.
- Web app: `https://bpm-studio-jade.vercel.app/?pin=<PIN>`
- Export path for Bizagi Modeler: **Guardar `.bpmn`** → in Bizagi: *Importar → BPMN 2.0*.

## Never
- Never use nouns instead of `[Verbo en infinitivo] + [Objeto directo]` for tasks.
- Never push a diagram with `disconnected` nodes, missing start/end events, or unlabeled XOR branches.
- Never invent fake BPMN node types outside the BPM Studio engine contract (`startEvent`, `endEvent`, `intermediateThrowEvent`, `task`, `userTask`, `serviceTask`, `scriptTask`, `manualTask`, `sendTask`, `receiveTask`, `exclusiveGateway`, `parallelGateway`, `inclusiveGateway`).
- Never suggest reverse-engineering Bizagi's proprietary `.bpm` binary; always interoperate via standard `.bpmn` (BPMN 2.0 XML).

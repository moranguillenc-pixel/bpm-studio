# BPM Studio (Linux • BPMN 2.0 compatible con Bizagi + MCP IA)

Modelador BPMN 2.0 *clean-room* para Linux inspirado en las funciones clave de Bizagi Modeler, sin ingeniería inversa de binarios propietarios.

## Qué incluye
- **Lienzo BPMN 2.0 (`bpmn-js`)**: Pools, carriles (lanes), eventos, tareas (usuario, servicio, script, manual, envío/recepción), compuertas exclusivas/paralelas/inclusivas, flujos y edición directa de etiquetas.
- **Interoperabilidad con Bizagi Modeler**: Importa y exporta `.bpmn` estándar con coordenadas `bpmndi:BPMNDiagram`. Para abrir en Bizagi: *Importar → BPMN 2.0*.
- **Panel Inspector estilo Bizagi**:
  - **Props**: Editar nombre y documentación del elemento seleccionado.
  - **Validar**: Detecta inicio/fin faltantes, nodos desconectados, tareas sin nombre y compuertas sin etiqueta. Clic para enfocar el nodo.
  - **Docs**: Genera informe en Markdown listo para descargar o pegar en reportes.
  - **IA / MCP**: Generador JSON → BPMN con auto-layout + config lista para conectar agentes IA.
- **CLI y Servidor MCP (`server/`)**: Sin dependencias externas extra (JSON-RPC 2.0 stdio).

## Uso rápido en Linux
```bash
cd /home/carlosmg/.gemini/antigravity/scratch/bpm-studio
npm install
npm run dev
```

## CLI
```bash
npm run cli -- templates
npm run cli -- generate ejemplo.json salida.bpmn
npm run cli -- validate salida.bpmn
npm run cli -- doc salida.bpmn salida.md
```

## Integración MCP con agentes IA
Agrega esto a tu config MCP:
```json
{
  "mcpServers": {
    "bpm-studio": {
      "command": "node",
      "args": ["/home/carlosmg/.gemini/antigravity/scratch/bpm-studio/server/mcp-server.mjs"]
    }
  }
}
```
Herramientas expuestas:
- `create_bpmn_from_spec`
- `validate_bpmn_file`
- `summarize_bpmn_file`
- `list_bpmn_templates`

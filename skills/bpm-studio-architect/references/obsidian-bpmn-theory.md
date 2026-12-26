# Teoría BPM & Bizagi (Resumen de la bóveda Obsidian)

Destilado de `/home/carlosmg/Cerebro/10_Tecsup/BPMN_Modelos_Bizagi/06_Arsenal_Super_Skills_Procesos_Bizagi.md` y `README.md`.

## 1. BPMN 2.0 estricto (Bizagi Modeler)
- **Nomenclatura de tareas:** `[Verbo en infinitivo] + [Objeto directo]` (ej. *Verificar disponibilidad de flota*, *Emitir guía de remisión*).
- **Regla de Pools:** nunca cruzar flujos de secuencia (línea continua) entre Pools distintos; entre Pools solo van flujos de mensaje (línea punteada). Los actores internos van como **Lanes** dentro de un mismo Pool.
- **Compuertas XOR:** pregunta dicotómica (`¿Orden aprobada?`), ramas mutuamente excluyentes y ruta por defecto.

## 2. SIPOC & RACI (ISO 9001:2015 Cláusula 4.4)
- **SIPOC:**
  - `P` (Proceso): 4 a 7 macro-etapas secuenciales como acciones.
  - `I` / `O` (Entradas / Salidas): estrictamente sustantivos tangibles o digitales (cero verbos).
  - Trazabilidad horizontal: Proveedor → Entrada → Etapa → Salida → Cliente.
- **RACI:**
  - **Exactamente una sola `A` (Accountable)** por fila/actividad (cero dilución de responsabilidad).
  - Al menos una `R` (Responsible) por actividad.
  - Auditar verticalmente para evitar roles sobrecargados o cuellos de botella directivos.

## 3. Reingeniería As-Is → To-Be & Lean Six Sigma (DMAIC)
- **Diagnóstico As-Is:** identificar cuellos de botella (TOC), silos manuales (Excel, WhatsApp, firmas en papel) y puntos únicos de fallo (SPOF).
- **Clasificación de valor:**
  - `VA` — Valor Agregado para el cliente final.
  - `BVA` — Valor Agregado para el negocio / regulatorio (SUNAT, auditorías).
  - `NVA` — Desperdicio puro a eliminar (las 8 Mudas DOWNTIME).
- **Causa raíz:** Ishikawa 6M + 5 Porqués con validación inversa.
- **Diseño To-Be:** convertir tareas manuales repetitivas a `serviceTask`, paralelizar tareas independientes con `parallelGateway` (AND), control por excepción y tabla comparativa As-Is vs To-Be (*Lead Time*, *Touch Time*, tasa de reproceso, costo unitario).

## 4. Mapa de Procesos (3 niveles) y KPIs
1. **Estratégicos:** Dirección, Planeamiento, Calidad, Cumplimiento.
2. **Misionales / Core:** Cadena de valor de entrada a salida.
3. **Soporte / Apoyo:** TI, RR.HH., Compras, Finanzas, Legal, Mantenimiento.
- **Ficha KPI:** alineación BSC, fórmula exacta, unidad, frecuencia, fuente de datos (ERP/CRM/BD), meta y semáforo Verde / Amarillo / Rojo.

## 5. Simulación Bizagi BSS (4 niveles)
1. **Nivel 1 (Validación):** probabilidades en compuertas XOR que suman exactamente `100%`.
2. **Nivel 2 (Tiempo):** tasa de llegadas (Exp/Normal) y tiempo de ciclo por actividad.
3. **Nivel 3 (Recursos):** costos horarios, roles por Lane y detección de cuellos de botella (`> 85%` de utilización).
4. **Nivel 4 (Calendarios):** turnos 24/7 vs horario de oficina.

## 6. Documentación SOP / MAPRO & Riesgos ISO 31000
- Control de versiones, Objetivo, Alcance, Definiciones, Normativa, Responsabilidades y tabla paso a paso (Paso, Puesto, Acción, Software, Registro).
- Matriz de riesgos: `Probabilidad × Impacto = Riesgo Inherente`, control mitigante y enlace a la tarea/compuerta BPMN correspondiente.

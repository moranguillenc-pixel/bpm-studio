import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Rows3 } from 'lucide-react';

interface PaletteSubItem {
  id: string;
  label: string;
  desc: string;
  iconClass: string;
  type: string;
  eventDefinitionType?: string;
  isExpanded?: boolean;
}

interface PaletteGroupDef {
  id: string;
  label: string;
  iconClass: string;
  type: string;
  eventDefinitionType?: string;
  isExpanded?: boolean;
  subItems?: PaletteSubItem[];
}

const TOOL_BUTTONS = [
  { id: 'hand', title: 'Mover lienzo (Hand)', iconClass: 'bpmn-icon-hand-tool' },
  { id: 'lasso', title: 'Seleccionar varios (Lasso)', iconClass: 'bpmn-icon-lasso-tool' },
  { id: 'space', title: 'Mover espacio (Space)', iconClass: 'bpmn-icon-space-tool' },
  { id: 'connect', title: 'Conectar flujo (Flecha)', iconClass: 'bpmn-icon-connection-multi' }
];

const PALETTE_GROUPS: PaletteGroupDef[] = [
  {
    id: 'start-event',
    label: 'Evento de Inicio',
    iconClass: 'bpmn-icon-start-event-none',
    type: 'bpmn:StartEvent',
    subItems: [
      {
        id: 'start-none',
        label: 'Inicio Simple',
        desc: 'Arranca de forma manual o sin disparador específico.',
        iconClass: 'bpmn-icon-start-event-none',
        type: 'bpmn:StartEvent'
      },
      {
        id: 'start-message',
        label: 'Inicio por Mensaje',
        desc: 'Al recibir un correo, pedido o formulario externo.',
        iconClass: 'bpmn-icon-start-event-message',
        type: 'bpmn:StartEvent',
        eventDefinitionType: 'bpmn:MessageEventDefinition'
      },
      {
        id: 'start-timer',
        label: 'Inicio por Tiempo',
        desc: 'Se dispara en una fecha o frecuencia fija.',
        iconClass: 'bpmn-icon-start-event-timer',
        type: 'bpmn:StartEvent',
        eventDefinitionType: 'bpmn:TimerEventDefinition'
      },
      {
        id: 'start-signal',
        label: 'Inicio por Señal',
        desc: 'Cuando otro proceso emite una señal general.',
        iconClass: 'bpmn-icon-start-event-signal',
        type: 'bpmn:StartEvent',
        eventDefinitionType: 'bpmn:SignalEventDefinition'
      }
    ]
  },
  {
    id: 'intermediate-event',
    label: 'Evento Intermedio',
    iconClass: 'bpmn-icon-intermediate-event-none',
    type: 'bpmn:IntermediateThrowEvent',
    subItems: [
      {
        id: 'inter-none',
        label: 'Intermedio Simple',
        desc: 'Hito o cambio de estado en medio del proceso.',
        iconClass: 'bpmn-icon-intermediate-event-none',
        type: 'bpmn:IntermediateThrowEvent'
      },
      {
        id: 'inter-msg-catch',
        label: 'Recibir Mensaje',
        desc: 'Espera confirmación o respuesta externa.',
        iconClass: 'bpmn-icon-intermediate-event-catch-message',
        type: 'bpmn:IntermediateCatchEvent',
        eventDefinitionType: 'bpmn:MessageEventDefinition'
      },
      {
        id: 'inter-msg-throw',
        label: 'Enviar Mensaje',
        desc: 'Lanza un mensaje o aviso a mitad del flujo.',
        iconClass: 'bpmn-icon-intermediate-event-throw-message',
        type: 'bpmn:IntermediateThrowEvent',
        eventDefinitionType: 'bpmn:MessageEventDefinition'
      },
      {
        id: 'inter-timer',
        label: 'Tiempo (Timer)',
        desc: 'Espera un plazo definido (ej. 48 horas).',
        iconClass: 'bpmn-icon-intermediate-event-catch-timer',
        type: 'bpmn:IntermediateCatchEvent',
        eventDefinitionType: 'bpmn:TimerEventDefinition'
      },
      {
        id: 'inter-signal-throw',
        label: 'Lanzar Señal',
        desc: 'Emite una señal que otros procesos escuchan.',
        iconClass: 'bpmn-icon-intermediate-event-throw-signal',
        type: 'bpmn:IntermediateThrowEvent',
        eventDefinitionType: 'bpmn:SignalEventDefinition'
      }
    ]
  },
  {
    id: 'end-event',
    label: 'Evento de Fin',
    iconClass: 'bpmn-icon-end-event-none',
    type: 'bpmn:EndEvent',
    subItems: [
      {
        id: 'end-none',
        label: 'Fin Simple',
        desc: 'Termina esa rama del proceso normalmente.',
        iconClass: 'bpmn-icon-end-event-none',
        type: 'bpmn:EndEvent'
      },
      {
        id: 'end-message',
        label: 'Fin con Mensaje',
        desc: 'Finaliza enviando una notificación final.',
        iconClass: 'bpmn-icon-end-event-message',
        type: 'bpmn:EndEvent',
        eventDefinitionType: 'bpmn:MessageEventDefinition'
      },
      {
        id: 'end-error',
        label: 'Fin por Error',
        desc: 'Finaliza indicando un fallo o excepción.',
        iconClass: 'bpmn-icon-end-event-error',
        type: 'bpmn:EndEvent',
        eventDefinitionType: 'bpmn:ErrorEventDefinition'
      },
      {
        id: 'end-terminate',
        label: 'Fin Terminación Total',
        desc: 'Detiene de golpe todas las ramas activas.',
        iconClass: 'bpmn-icon-end-event-terminate',
        type: 'bpmn:EndEvent',
        eventDefinitionType: 'bpmn:TerminateEventDefinition'
      }
    ]
  },
  {
    id: 'gateway',
    label: 'Compuerta',
    iconClass: 'bpmn-icon-gateway-none',
    type: 'bpmn:ExclusiveGateway',
    subItems: [
      {
        id: 'gw-xor',
        label: 'Exclusiva (XOR)',
        desc: 'Toma SOLO un camino según una condición.',
        iconClass: 'bpmn-icon-gateway-xor',
        type: 'bpmn:ExclusiveGateway'
      },
      {
        id: 'gw-and',
        label: 'Paralela (AND)',
        desc: 'Divide o une caminos simultáneos sin condición.',
        iconClass: 'bpmn-icon-gateway-parallel',
        type: 'bpmn:ParallelGateway'
      },
      {
        id: 'gw-or',
        label: 'Inclusiva (OR)',
        desc: 'Activa uno, varios o todos los caminos válidos.',
        iconClass: 'bpmn-icon-gateway-or',
        type: 'bpmn:InclusiveGateway'
      },
      {
        id: 'gw-event',
        label: 'Por Eventos',
        desc: 'Sigue el camino del evento que ocurra primero.',
        iconClass: 'bpmn-icon-gateway-eventbased',
        type: 'bpmn:EventBasedGateway'
      }
    ]
  },
  {
    id: 'task',
    label: 'Tarea / Actividad',
    iconClass: 'bpmn-icon-task',
    type: 'bpmn:Task',
    subItems: [
      {
        id: 't-simple',
        label: 'Tarea Simple',
        desc: 'Actividad genérica sin tipo definido aún.',
        iconClass: 'bpmn-icon-task',
        type: 'bpmn:Task'
      },
      {
        id: 't-manual',
        label: 'Tarea Manual',
        desc: 'Física, sin software (empacar, firmar papel).',
        iconClass: 'bpmn-icon-manual-task',
        type: 'bpmn:ManualTask'
      },
      {
        id: 't-user',
        label: 'Tarea de Usuario',
        desc: 'Una persona la hace en una pantalla o sistema.',
        iconClass: 'bpmn-icon-user-task',
        type: 'bpmn:UserTask'
      },
      {
        id: 't-service',
        label: 'Tarea de Servicio',
        desc: 'Automática del sistema (API, BD, cálculo).',
        iconClass: 'bpmn-icon-service-task',
        type: 'bpmn:ServiceTask'
      },
      {
        id: 't-script',
        label: 'Tarea de Script',
        desc: 'Ejecuta código o regla interna automática.',
        iconClass: 'bpmn-icon-script-task',
        type: 'bpmn:ScriptTask'
      },
      {
        id: 't-send',
        label: 'Tarea de Envío',
        desc: 'Envía un mensaje o correo a otro participante.',
        iconClass: 'bpmn-icon-send-task',
        type: 'bpmn:SendTask'
      },
      {
        id: 't-receive',
        label: 'Tarea de Recepción',
        desc: 'Espera recibir un mensaje externo.',
        iconClass: 'bpmn-icon-receive-task',
        type: 'bpmn:ReceiveTask'
      },
      {
        id: 't-rule',
        label: 'Regla de Negocio',
        desc: 'Evalúa una tabla de decisión automática.',
        iconClass: 'bpmn-icon-business-rule-task',
        type: 'bpmn:BusinessRuleTask'
      }
    ]
  },
  {
    id: 'subprocess',
    label: 'Subproceso',
    iconClass: 'bpmn-icon-subprocess-expanded',
    type: 'bpmn:SubProcess',
    isExpanded: true,
    subItems: [
      {
        id: 'sub-expanded',
        label: 'Subproceso Expandido',
        desc: 'Contenedor grande para dibujar pasos dentro.',
        iconClass: 'bpmn-icon-subprocess-expanded',
        type: 'bpmn:SubProcess',
        isExpanded: true
      },
      {
        id: 'sub-collapsed',
        label: 'Subproceso Colapsado (+)',
        desc: 'Caja compacta con (+) que puedes expandir luego.',
        iconClass: 'bpmn-icon-subprocess-collapsed',
        type: 'bpmn:SubProcess',
        isExpanded: false
      },
      {
        id: 'sub-call',
        label: 'Actividad de Llamada',
        desc: 'Invoca otro proceso reutilizable (borde grueso).',
        iconClass: 'bpmn-icon-call-activity',
        type: 'bpmn:CallActivity'
      }
    ]
  },
  {
    id: 'data-object',
    label: 'Objeto de Datos',
    iconClass: 'bpmn-icon-data-object',
    type: 'bpmn:DataObjectReference'
  },
  {
    id: 'data-store',
    label: 'Base de Datos',
    iconClass: 'bpmn-icon-data-store',
    type: 'bpmn:DataStoreReference'
  },
  {
    id: 'participant',
    label: 'Pool / Participante',
    iconClass: 'bpmn-icon-participant',
    type: 'bpmn:Participant'
  },
  {
    id: 'group',
    label: 'Grupo',
    iconClass: 'bpmn-icon-group',
    type: 'bpmn:Group'
  }
];

interface BizagiPaletteProps {
  modelerRef: React.MutableRefObject<any>;
}

export default function BizagiPalette({ modelerRef }: BizagiPaletteProps) {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openGroupId) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroupId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [openGroupId]);

  const activateTool = (toolId: string, e: React.MouseEvent) => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    setOpenGroupId(null);
    const nativeEvent = e.nativeEvent;
    if (toolId === 'hand') modeler.get('handTool').activateHand(nativeEvent);
    if (toolId === 'lasso') modeler.get('lassoTool').activateSelection(nativeEvent);
    if (toolId === 'space') modeler.get('spaceTool').activateSelection(nativeEvent);
    if (toolId === 'connect') modeler.get('globalConnect').start(nativeEvent);
  };

  const startCreate = (
    e: React.MouseEvent | React.PointerEvent,
    def: { type: string; eventDefinitionType?: string; isExpanded?: boolean }
  ) => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    setOpenGroupId(null);

    const create = modeler.get('create');
    const elementFactory = modeler.get('elementFactory');

    if (def.type === 'bpmn:Participant') {
      const shape = elementFactory.createParticipantShape();
      create.start(e.nativeEvent, shape);
      return;
    }

    const attrs: Record<string, any> = { type: def.type };
    if (def.eventDefinitionType) attrs.eventDefinitionType = def.eventDefinitionType;
    if (typeof def.isExpanded === 'boolean') attrs.isExpanded = def.isExpanded;

    const shape = elementFactory.createShape(attrs);
    if (def.type === 'bpmn:SubProcess' && def.isExpanded) {
      shape.width = 320;
      shape.height = 180;
    }
    create.start(e.nativeEvent, shape);
  };

  const addLaneToPool = () => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    setOpenGroupId(null);
    try {
      const registry = modeler.get('elementRegistry');
      const modeling = modeler.get('modeling');
      const selection = modeler.get('selection');
      const selected = selection.get()?.[0];

      const finalizeNewLane = (added: any) => {
        if (!added) return;
        modeling.updateProperties(added, { name: 'Nueva área' });
        selection.select(added);
        try {
          const directEditing = modeler.get('directEditing');
          window.setTimeout(() => {
            try {
              directEditing.activate(added);
            } catch {
              // fallback: user edits in floating name input
            }
          }, 40);
        } catch {
          // ignore
        }
      };

      // 1) If a Lane is selected, add a sibling lane right below it
      if (selected && selected.type === 'bpmn:Lane') {
        finalizeNewLane(modeling.addLane(selected, 'bottom'));
        return;
      }

      // 2) If a Pool/Participant is selected, add a lane at the bottom of that pool
      const pools = registry.filter((el: any) => el.type === 'bpmn:Participant');
      if (selected && selected.type === 'bpmn:Participant') {
        finalizeNewLane(modeling.addLane(selected, 'bottom'));
        return;
      }

      if (pools.length === 0) return;

      // 3) Otherwise append below the lowest direct lane of the first pool
      const pool = pools[0];
      const directLanes = (pool.children || []).filter((c: any) => c.type === 'bpmn:Lane');
      if (directLanes.length === 0) {
        finalizeNewLane(modeling.addLane(pool, 'bottom'));
      } else {
        const bottomLane = directLanes.reduce((acc: any, curr: any) =>
          curr.y > acc.y ? curr : acc
        );
        finalizeNewLane(modeling.addLane(bottomLane, 'bottom'));
      }
    } catch (err) {
      console.error('Error al agregar carril:', err);
    }
  };

  return (
    <div className="bz-palette" ref={rootRef} aria-label="Paleta BPMN">
      <div className="bz-palette-tools">
        {TOOL_BUTTONS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="bz-pal-btn"
            title={t.title}
            onClick={(e) => activateTool(t.id, e)}
          >
            <i className={`bpmn-icon ${t.iconClass}`} />
          </button>
        ))}
      </div>

      <div className="bz-palette-sep" />

      <div className="bz-palette-elements">
        {PALETTE_GROUPS.map((group) => {
          const hasSub = Boolean(group.subItems && group.subItems.length > 0);
          const isOpen = openGroupId === group.id;
          return (
            <div key={group.id} className="bz-pal-row">
              <button
                type="button"
                className={`bz-pal-btn ${isOpen ? 'open' : ''}`}
                title={
                  hasSub
                    ? `${group.label} — clic para ver tipos o arrastra`
                    : group.label
                }
                onClick={(e) => {
                  if (hasSub) {
                    setOpenGroupId((curr) => (curr === group.id ? null : group.id));
                  } else {
                    startCreate(e, group);
                  }
                }}
              >
                <i className={`bpmn-icon ${group.iconClass}`} />
                {hasSub && (
                  <span className="bz-pal-arrow" aria-hidden="true">
                    <ChevronRight size={9} />
                  </span>
                )}
              </button>

              {hasSub && isOpen && group.subItems && (
                <div className="bz-pal-flyout" role="menu">
                  <div className="bz-pal-flyout-title">{group.label}</div>
                  {group.subItems.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      className="bz-pal-subitem"
                      onClick={(e) => startCreate(e, sub)}
                    >
                      <span className="bz-pal-subicon">
                        <i className={`bpmn-icon ${sub.iconClass}`} />
                      </span>
                      <span className="bz-pal-subtext">
                        <strong>{sub.label}</strong>
                        <small>{sub.desc}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div className="bz-palette-sep" />
        <button
          type="button"
          className="bz-pal-btn bz-pal-lane"
          title="Añadir carril (Rol / Lane) al pool"
          onClick={addLaneToPool}
        >
          <Rows3 size={18} />
          <span className="bz-pal-plus">+</span>
        </button>
      </div>
    </div>
  );
}

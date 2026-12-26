export interface BpmnTypeOption {
  key: string;
  type: string;
  eventDefinitionType?: string;
  label: string;
  shortTag: string;
  description: string;
  group: 'task' | 'gateway' | 'subprocess' | 'event-start' | 'event-intermediate' | 'event-end';
}

export const TASK_OPTIONS: BpmnTypeOption[] = [
  {
    key: 'task',
    type: 'bpmn:Task',
    label: 'Tarea Simple (Abstracta)',
    shortTag: 'Simple',
    description: 'Actividad genérica cuando aún no defines quién ni cómo se ejecuta.',
    group: 'task'
  },
  {
    key: 'manualTask',
    type: 'bpmn:ManualTask',
    label: 'Tarea Manual',
    shortTag: 'Manual',
    description: 'Se hace físicamente sin sistema ni software (ej. empacar un pedido, firmar un papel).',
    group: 'task'
  },
  {
    key: 'userTask',
    type: 'bpmn:UserTask',
    label: 'Tarea de Usuario',
    shortTag: 'Usuario',
    description: 'Una persona la realiza usando una pantalla o sistema (ej. aprobar solicitud en la web).',
    group: 'task'
  },
  {
    key: 'serviceTask',
    type: 'bpmn:ServiceTask',
    label: 'Tarea de Servicio',
    shortTag: 'Servicio',
    description: 'El sistema la ejecuta solo de forma automática (API, base de datos, cálculo).',
    group: 'task'
  },
  {
    key: 'scriptTask',
    type: 'bpmn:ScriptTask',
    label: 'Tarea de Script',
    shortTag: 'Script',
    description: 'Ejecuta una regla o código interno automático sin intervención humana.',
    group: 'task'
  },
  {
    key: 'sendTask',
    type: 'bpmn:SendTask',
    label: 'Tarea de Envío',
    shortTag: 'Envío',
    description: 'Envía un mensaje, correo o notificación a otro participante externo.',
    group: 'task'
  },
  {
    key: 'receiveTask',
    type: 'bpmn:ReceiveTask',
    label: 'Tarea de Recepción',
    shortTag: 'Recepción',
    description: 'Espera a recibir un mensaje o respuesta externa para continuar el flujo.',
    group: 'task'
  },
  {
    key: 'businessRuleTask',
    type: 'bpmn:BusinessRuleTask',
    label: 'Regla de Negocio',
    shortTag: 'Regla',
    description: 'Evalúa una tabla de decisión o política automática (ej. aprobar crédito según score).',
    group: 'task'
  }
];

export const GATEWAY_OPTIONS: BpmnTypeOption[] = [
  {
    key: 'exclusiveGateway',
    type: 'bpmn:ExclusiveGateway',
    label: 'Compuerta Exclusiva (XOR)',
    shortTag: 'XOR',
    description: 'Toma SOLO un camino según una condición (ej. ¿Hay stock? → Sí o No).',
    group: 'gateway'
  },
  {
    key: 'parallelGateway',
    type: 'bpmn:ParallelGateway',
    label: 'Compuerta Paralela (AND)',
    shortTag: 'AND',
    description: 'Divide o une caminos que ocurren TODOS al mismo tiempo sin condición.',
    group: 'gateway'
  },
  {
    key: 'inclusiveGateway',
    type: 'bpmn:InclusiveGateway',
    label: 'Compuerta Inclusiva (OR)',
    shortTag: 'OR',
    description: 'Activa uno, varios o todos los caminos cuyas condiciones se cumplan.',
    group: 'gateway'
  },
  {
    key: 'eventBasedGateway',
    type: 'bpmn:EventBasedGateway',
    label: 'Compuerta por Eventos',
    shortTag: 'Eventos',
    description: 'Elige el camino según cuál evento ocurra primero (ej. respuesta o tiempo vencido).',
    group: 'gateway'
  }
];

export const EVENT_OPTIONS: BpmnTypeOption[] = [
  // Inicio
  {
    key: 'start-none',
    type: 'bpmn:StartEvent',
    label: 'Inicio Simple',
    shortTag: 'Inicio',
    description: 'El proceso comienza de forma manual o sin un disparador específico.',
    group: 'event-start'
  },
  {
    key: 'start-message',
    type: 'bpmn:StartEvent',
    eventDefinitionType: 'bpmn:MessageEventDefinition',
    label: 'Inicio por Mensaje',
    shortTag: 'Mensaje',
    description: 'Arranca al recibir un correo, pedido, formulario o llamada externa.',
    group: 'event-start'
  },
  {
    key: 'start-timer',
    type: 'bpmn:StartEvent',
    eventDefinitionType: 'bpmn:TimerEventDefinition',
    label: 'Inicio por Tiempo',
    shortTag: 'Tiempo',
    description: 'Se dispara en una fecha o frecuencia fija (ej. cada lunes a las 8:00 AM).',
    group: 'event-start'
  },
  {
    key: 'start-signal',
    type: 'bpmn:StartEvent',
    eventDefinitionType: 'bpmn:SignalEventDefinition',
    label: 'Inicio por Señal',
    shortTag: 'Señal',
    description: 'Inicia cuando otro proceso emite una señal o aviso general.',
    group: 'event-start'
  },
  // Intermedio
  {
    key: 'inter-none',
    type: 'bpmn:IntermediateThrowEvent',
    label: 'Intermedio Simple',
    shortTag: 'Intermedio',
    description: 'Marca un hito o cambio de estado en medio del proceso.',
    group: 'event-intermediate'
  },
  {
    key: 'inter-message-catch',
    type: 'bpmn:IntermediateCatchEvent',
    eventDefinitionType: 'bpmn:MessageEventDefinition',
    label: 'Esperar Mensaje',
    shortTag: 'Recibir Msg',
    description: 'Pausa el flujo hasta recibir un mensaje o confirmación externa.',
    group: 'event-intermediate'
  },
  {
    key: 'inter-message-throw',
    type: 'bpmn:IntermediateThrowEvent',
    eventDefinitionType: 'bpmn:MessageEventDefinition',
    label: 'Enviar Mensaje',
    shortTag: 'Enviar Msg',
    description: 'Lanza un mensaje o correo a mitad del flujo sin detener el proceso.',
    group: 'event-intermediate'
  },
  {
    key: 'inter-timer',
    type: 'bpmn:IntermediateCatchEvent',
    eventDefinitionType: 'bpmn:TimerEventDefinition',
    label: 'Espera de Tiempo (Timer)',
    shortTag: 'Timer',
    description: 'Espera un plazo definido antes de seguir (ej. esperar 48 horas).',
    group: 'event-intermediate'
  },
  {
    key: 'inter-signal-throw',
    type: 'bpmn:IntermediateThrowEvent',
    eventDefinitionType: 'bpmn:SignalEventDefinition',
    label: 'Lanzar Señal',
    shortTag: 'Señal',
    description: 'Emite una señal que otros procesos pueden escuchar.',
    group: 'event-intermediate'
  },
  // Fin
  {
    key: 'end-none',
    type: 'bpmn:EndEvent',
    label: 'Fin Simple',
    shortTag: 'Fin',
    description: 'Termina esa rama del proceso de forma normal.',
    group: 'event-end'
  },
  {
    key: 'end-message',
    type: 'bpmn:EndEvent',
    eventDefinitionType: 'bpmn:MessageEventDefinition',
    label: 'Fin con Mensaje',
    shortTag: 'Fin Msg',
    description: 'Termina el flujo enviando una notificación o respuesta final.',
    group: 'event-end'
  },
  {
    key: 'end-error',
    type: 'bpmn:EndEvent',
    eventDefinitionType: 'bpmn:ErrorEventDefinition',
    label: 'Fin por Error',
    shortTag: 'Error',
    description: 'Finaliza indicando un fallo o excepción que debe manejarse.',
    group: 'event-end'
  },
  {
    key: 'end-terminate',
    type: 'bpmn:EndEvent',
    eventDefinitionType: 'bpmn:TerminateEventDefinition',
    label: 'Fin Terminación Total',
    shortTag: 'Terminar',
    description: 'Detiene INMEDIATAMENTE todas las ramas activas del proceso.',
    group: 'event-end'
  }
];

export const SUBPROCESS_OPTIONS: BpmnTypeOption[] = [
  {
    key: 'sub-expanded',
    type: 'bpmn:SubProcess',
    label: 'Subproceso Expandido',
    shortTag: 'Expandido',
    description: 'Caja grande donde puedes arrastrar y dibujar tareas dentro directamente.',
    group: 'subprocess'
  },
  {
    key: 'sub-collapsed',
    type: 'bpmn:SubProcess',
    label: 'Subproceso Colapsado (+)',
    shortTag: 'Colapsado',
    description: 'Se ve compacto con un signo (+); ideal para procesos muy grandes.',
    group: 'subprocess'
  },
  {
    key: 'call-activity',
    type: 'bpmn:CallActivity',
    label: 'Actividad de Llamada (Reutilizable)',
    shortTag: 'Llamada',
    description: 'Invoca otro proceso externo reutilizable (borde grueso).',
    group: 'subprocess'
  }
];

export const ALL_OPTIONS: BpmnTypeOption[] = [
  ...TASK_OPTIONS,
  ...GATEWAY_OPTIONS,
  ...SUBPROCESS_OPTIONS,
  ...EVENT_OPTIONS
];

export function getOptionsForElement(elementType: string): BpmnTypeOption[] {
  if (elementType.endsWith('Task')) return TASK_OPTIONS;
  if (elementType.endsWith('Gateway')) return GATEWAY_OPTIONS;
  if (elementType === 'bpmn:SubProcess' || elementType === 'bpmn:CallActivity') {
    return SUBPROCESS_OPTIONS;
  }
  if (elementType.includes('Event')) return EVENT_OPTIONS;
  return [];
}

export function findCurrentOption(
  elementType: string,
  eventDefinitionType?: string
): BpmnTypeOption | undefined {
  return (
    ALL_OPTIONS.find(
      (o) =>
        o.type === elementType &&
        (o.eventDefinitionType || undefined) === (eventDefinitionType || undefined)
    ) || ALL_OPTIONS.find((o) => o.type === elementType)
  );
}

export const EVENT_GROUP_LABELS: Record<string, string> = {
  'event-start': 'Eventos de Inicio',
  'event-intermediate': 'Eventos Intermedios',
  'event-end': 'Eventos de Fin'
};

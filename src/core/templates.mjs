/**
 * Starter BPMN process templates compatible with Bizagi Modeler.
 */

export const BPMN_TEMPLATES = [
  {
    key: 'ecommerce-order',
    title: 'Pedido E-Commerce',
    description: 'Flujo con 3 roles (Cliente, Ventas, Almacén) y compuerta de stock.',
    spec: {
      id: 'EcommerceOrder',
      name: 'Gestión de Pedido E-Commerce',
      poolName: 'Tienda Online',
      lanes: [
        { id: 'Lane_Cliente', name: 'Cliente' },
        { id: 'Lane_Ventas', name: 'Sistema de Ventas' },
        { id: 'Lane_Almacen', name: 'Almacén' }
      ],
      nodes: [
        { id: 'Start_Pedido', type: 'startEvent', name: 'Pedido recibido', laneId: 'Lane_Cliente' },
        { id: 'Task_Registrar', type: 'serviceTask', name: 'Registrar orden', laneId: 'Lane_Ventas', documentation: 'Guarda cabecera y detalle del pedido en BD.' },
        { id: 'Task_Stock', type: 'serviceTask', name: 'Verificar stock', laneId: 'Lane_Almacen' },
        { id: 'Gw_Stock', type: 'exclusiveGateway', name: '¿Hay stock?', laneId: 'Lane_Almacen' },
        { id: 'Task_Preparar', type: 'userTask', name: 'Preparar paquete', laneId: 'Lane_Almacen' },
        { id: 'Task_Despachar', type: 'manualTask', name: 'Despachar pedido', laneId: 'Lane_Almacen' },
        { id: 'Task_NotificarSinStock', type: 'sendTask', name: 'Notificar falta de stock', laneId: 'Lane_Ventas' },
        { id: 'End_Entregado', type: 'endEvent', name: 'Pedido enviado', laneId: 'Lane_Cliente' },
        { id: 'End_Cancelado', type: 'endEvent', name: 'Pedido cancelado', laneId: 'Lane_Cliente' }
      ],
      flows: [
        { id: 'F1', source: 'Start_Pedido', target: 'Task_Registrar' },
        { id: 'F2', source: 'Task_Registrar', target: 'Task_Stock' },
        { id: 'F3', source: 'Task_Stock', target: 'Gw_Stock' },
        { id: 'F4', source: 'Gw_Stock', target: 'Task_Preparar', name: 'Sí' },
        { id: 'F5', source: 'Gw_Stock', target: 'Task_NotificarSinStock', name: 'No' },
        { id: 'F6', source: 'Task_Preparar', target: 'Task_Despachar' },
        { id: 'F7', source: 'Task_Despachar', target: 'End_Entregado' },
        { id: 'F8', source: 'Task_NotificarSinStock', target: 'End_Cancelado' }
      ]
    }
  },
  {
    key: 'leave-request',
    title: 'Solicitud de Permiso',
    description: 'Proceso clásico de aprobación por jefatura y registro en RR.HH.',
    spec: {
      id: 'LeaveRequest',
      name: 'Solicitud de Permiso Laboral',
      poolName: 'Recursos Humanos',
      lanes: [
        { id: 'Lane_Colaborador', name: 'Colaborador' },
        { id: 'Lane_Jefatura', name: 'Jefe Directo' },
        { id: 'Lane_RRHH', name: 'RR.HH.' }
      ],
      nodes: [
        { id: 'Start_Sol', type: 'startEvent', name: 'Necesidad de permiso', laneId: 'Lane_Colaborador' },
        { id: 'Task_EnviarSol', type: 'userTask', name: 'Registrar solicitud', laneId: 'Lane_Colaborador' },
        { id: 'Task_Evaluar', type: 'userTask', name: 'Evaluar solicitud', laneId: 'Lane_Jefatura' },
        { id: 'Gw_Aprobado', type: 'exclusiveGateway', name: '¿Aprobado?', laneId: 'Lane_Jefatura' },
        { id: 'Task_RegistrarRRHH', type: 'serviceTask', name: 'Registrar en asistencia', laneId: 'Lane_RRHH' },
        { id: 'Task_Rechazo', type: 'sendTask', name: 'Comunicar rechazo', laneId: 'Lane_Jefatura' },
        { id: 'End_Aprobado', type: 'endEvent', name: 'Permiso otorgado', laneId: 'Lane_Colaborador' },
        { id: 'End_Rechazado', type: 'endEvent', name: 'Permiso denegado', laneId: 'Lane_Colaborador' }
      ],
      flows: [
        { id: 'L1', source: 'Start_Sol', target: 'Task_EnviarSol' },
        { id: 'L2', source: 'Task_EnviarSol', target: 'Task_Evaluar' },
        { id: 'L3', source: 'Task_Evaluar', target: 'Gw_Aprobado' },
        { id: 'L4', source: 'Gw_Aprobado', target: 'Task_RegistrarRRHH', name: 'Sí' },
        { id: 'L5', source: 'Gw_Aprobado', target: 'Task_Rechazo', name: 'No' },
        { id: 'L6', source: 'Task_RegistrarRRHH', target: 'End_Aprobado' },
        { id: 'L7', source: 'Task_Rechazo', target: 'End_Rechazado' }
      ]
    }
  },
  {
    key: 'blank',
    title: 'Diagrama en Blanco',
    description: 'Pool simple con evento de inicio y tarea inicial.',
    spec: {
      id: 'BlankProcess',
      name: 'Nuevo Proceso',
      poolName: 'Organización',
      lanes: [{ id: 'Lane_General', name: 'Responsable' }],
      nodes: [
        { id: 'Start_1', type: 'startEvent', name: 'Inicio', laneId: 'Lane_General' },
        { id: 'Task_1', type: 'userTask', name: 'Primera actividad', laneId: 'Lane_General' },
        { id: 'End_1', type: 'endEvent', name: 'Fin', laneId: 'Lane_General' }
      ],
      flows: [
        { id: 'Flow_1', source: 'Start_1', target: 'Task_1' },
        { id: 'Flow_2', source: 'Task_1', target: 'End_1' }
      ]
    }
  }
];

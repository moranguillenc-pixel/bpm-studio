export type BpmnNodeType =
  | 'startEvent'
  | 'endEvent'
  | 'intermediateThrowEvent'
  | 'task'
  | 'userTask'
  | 'serviceTask'
  | 'scriptTask'
  | 'manualTask'
  | 'sendTask'
  | 'receiveTask'
  | 'exclusiveGateway'
  | 'parallelGateway'
  | 'inclusiveGateway';

export interface BpmnLane {
  id: string;
  name: string;
}

export interface BpmnNode {
  id: string;
  type: BpmnNodeType;
  name: string;
  laneId?: string;
  documentation?: string;
}

export interface BpmnFlow {
  id: string;
  source: string;
  target: string;
  name?: string;
}

export interface BpmnSpec {
  id?: string;
  name: string;
  poolName?: string;
  lanes: BpmnLane[];
  nodes: BpmnNode[];
  flows: BpmnFlow[];
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  elementId?: string;
  elementName?: string;
  message: string;
}

export interface ProcessSummary {
  name: string;
  laneCount: number;
  nodeCount: number;
  flowCount: number;
  markdown: string;
}

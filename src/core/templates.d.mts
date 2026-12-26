import type { BpmnSpec } from './types';

export interface BpmnTemplate {
  key: string;
  title: string;
  description: string;
  spec: BpmnSpec;
}

export const BPMN_TEMPLATES: BpmnTemplate[];

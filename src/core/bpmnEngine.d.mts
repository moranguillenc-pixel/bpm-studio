import type { BpmnSpec, ProcessSummary, ValidationIssue } from './types';

export function escapeXml(value: unknown): string;
export function generateBpmnXml(rawSpec: BpmnSpec): string;
export function parseBpmnXml(xml: string): BpmnSpec;
export function validateBpmnXml(xml: string): ValidationIssue[];
export function generateMarkdownDoc(xml: string): ProcessSummary;

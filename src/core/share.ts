/**
 * Zero-dependency URL hash compression & localStorage persistence for BPM Studio.
 * Uses native CompressionStream('deflate-raw') with safe fallback.
 */

const STORAGE_KEY = 'bpm-studio:last-diagram:v1';
const HASH_PREFIX = '#bpmn=';

export interface StoredSheet {
  id: string;
  name: string;
  xml: string;
}

export interface SavedDiagram {
  name: string;
  xml: string;
  sheets?: StoredSheet[];
  activeSheetId?: string;
  updatedAt: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function encodeDiagramToHash(name: string, xml: string): Promise<string> {
  const payload = JSON.stringify({ name, xml });
  const input = new TextEncoder().encode(payload);

  if (typeof CompressionStream !== 'undefined') {
    const stream = new Blob([input])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    return `${HASH_PREFIX}z.${bytesToBase64Url(compressed)}`;
  }

  return `${HASH_PREFIX}u.${bytesToBase64Url(input)}`;
}

export async function decodeDiagramFromHash(
  hash: string
): Promise<{ name?: string; xml: string } | null> {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const raw = hash.slice(HASH_PREFIX.length);
  const dot = raw.indexOf('.');
  if (dot < 0) return null;

  const mode = raw.slice(0, dot);
  const data = raw.slice(dot + 1);
  if (!data) return null;

  const bytes = base64UrlToBytes(data);
  let jsonText: string;

  if (mode === 'z' && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes.slice().buffer])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const decompressed = new Uint8Array(await new Response(stream).arrayBuffer());
    jsonText = new TextDecoder().decode(decompressed);
  } else if (mode === 'u') {
    jsonText = new TextDecoder().decode(bytes);
  } else {
    return null;
  }

  const parsed = JSON.parse(jsonText) as { name?: string; xml?: string };
  if (!parsed?.xml || typeof parsed.xml !== 'string') return null;
  return { name: parsed.name, xml: parsed.xml };
}

export function saveDiagramLocal(
  name: string,
  xml: string,
  sheets?: StoredSheet[],
  activeSheetId?: string
): void {
  try {
    const entry: SavedDiagram = { name, xml, sheets, activeSheetId, updatedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDiagramLocal(): SavedDiagram | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDiagram;
    if (!parsed?.xml || typeof parsed.xml !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

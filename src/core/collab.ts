import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Supabase no está configurado en este entorno.');
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      }
    });
  }
  return client;
}

export interface DiagramSheet {
  id: string;
  name: string;
  xml: string;
}

export interface RoomRecord {
  id: string;
  pin: string;
  title: string;
  admin_name: string;
  admin_token?: string;
  xml: string;
  sheets?: DiagramSheet[] | null;
  version: number;
  updated_at: string;
}

export interface RoomParticipant {
  clientId: string;
  name: string;
  isAdmin: boolean;
  color: string;
  selectedId?: string | null;
  selectedName?: string | null;
}

export interface RoomSession {
  pin: string;
  title: string;
  adminName: string;
  userName: string;
  isAdmin: boolean;
  clientId: string;
  color: string;
}

const AVATAR_COLORS = [
  '#0ea5e9',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#f97316'
];

export function pickUserColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function normalizePin(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function formatPin(pin: string): string {
  const clean = normalizePin(pin);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export function getClientId(): string {
  const key = 'bpm-studio:client-id';
  let existing = sessionStorage.getItem(key);
  if (!existing) {
    existing =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(key, existing);
  }
  return existing;
}

export function getSavedUserName(): string {
  return localStorage.getItem('bpm-studio:user-name') || '';
}

export function saveUserName(name: string): void {
  try {
    localStorage.setItem('bpm-studio:user-name', name.trim());
  } catch {
    // ignore
  }
}

export function saveAdminToken(pin: string, token: string): void {
  try {
    localStorage.setItem(`bpm-studio:admin:${normalizePin(pin)}`, token);
  } catch {
    // ignore
  }
}

export function hasAdminToken(pin: string): boolean {
  try {
    return Boolean(localStorage.getItem(`bpm-studio:admin:${normalizePin(pin)}`));
  } catch {
    return false;
  }
}

export interface RecentRoom {
  pin: string;
  title: string;
  adminName: string;
  isAdmin: boolean;
  lastOpenedAt: number;
}

const RECENT_ROOMS_KEY = 'bpm-studio:recent-rooms:v1';

export function getRecentRooms(): RecentRoom[] {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentRoom(entry: Omit<RecentRoom, 'lastOpenedAt'>): void {
  try {
    const cleanPin = normalizePin(entry.pin);
    const list = getRecentRooms().filter((r) => normalizePin(r.pin) !== cleanPin);
    list.unshift({ ...entry, pin: cleanPin, lastOpenedAt: Date.now() });
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // ignore
  }
}

export function removeRecentRoom(pin: string): void {
  try {
    const cleanPin = normalizePin(pin);
    const list = getRecentRooms().filter((r) => normalizePin(r.pin) !== cleanPin);
    localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

/* ---------- Supabase Auth & "Mis Diagramas" ---------- */

export interface AuthUserSummary {
  id: string;
  email: string;
  displayName: string;
}

export interface CloudRoomSummary {
  id: string;
  pin: string;
  title: string;
  admin_name: string;
  version: number;
  updated_at: string;
  is_admin: boolean;
  role: 'admin' | 'editor';
}

function toUserSummary(user: { id: string; email?: string | null; user_metadata?: Record<string, any> } | null): AuthUserSummary | null {
  if (!user || !user.email) return null;
  const fallbackName = user.email.split('@')[0] || 'Usuario';
  return {
    id: user.id,
    email: user.email,
    displayName: String(user.user_metadata?.display_name || fallbackName)
  };
}

export async function getCurrentUser(): Promise<AuthUserSummary | null> {
  if (!isSupabaseConfigured) return null;
  const sb = getClient();
  const { data } = await sb.auth.getUser();
  return toUserSummary(data.user);
}

export function onAuthStateChange(
  callback: (user: AuthUserSummary | null) => void
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const sb = getClient();
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    callback(toUserSummary(session?.user ?? null));
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthUserSummary> {
  const sb = getClient();
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password
  });
  if (error) throw new Error(error.message);
  const summary = toUserSummary(data.user);
  if (!summary) throw new Error('No se pudo iniciar sesión.');
  saveUserName(summary.displayName);
  return summary;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: AuthUserSummary | null; needsConfirmation: boolean }> {
  const sb = getClient();
  const cleanName = displayName.trim() || email.split('@')[0] || 'Usuario';
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { display_name: cleanName }
    }
  });
  if (error) throw new Error(error.message);
  const summary = toUserSummary(data.user);
  if (summary) saveUserName(cleanName);
  return {
    user: summary,
    needsConfirmation: !data.session
  };
}

export async function signOutUser(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const sb = getClient();
  await sb.auth.signOut();
}

export async function listMyCloudRooms(): Promise<CloudRoomSummary[]> {
  if (!isSupabaseConfigured) return [];
  const sb = getClient();
  const { data, error } = await sb.rpc('list_my_rooms');
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as CloudRoomSummary[]) : [];
}

export async function createSharedRoom(
  title: string,
  adminName: string,
  xml: string
): Promise<RoomRecord> {
  const sb = getClient();
  const { data, error } = await sb.rpc('create_room', {
    p_title: title.trim(),
    p_admin_name: adminName.trim(),
    p_xml: xml
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('No se pudo crear la sala.');
  const room = data as RoomRecord;
  if (room.admin_token) {
    saveAdminToken(room.pin, room.admin_token);
  }
  saveUserName(adminName);
  return room;
}

export async function joinSharedRoom(pin: string): Promise<RoomRecord> {
  const clean = normalizePin(pin);
  if (clean.length !== 6) {
    throw new Error('El PIN debe tener 6 caracteres (ej. ABC-123).');
  }
  const sb = getClient();
  const { data, error } = await sb.rpc('join_room_by_pin', {
    p_pin: clean
  });
  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error(`No existe ninguna sala con el PIN ${formatPin(clean)}.`);
  }
  return data as RoomRecord;
}

export async function persistRoomDiagram(
  pin: string,
  title: string,
  xml: string
): Promise<{ version: number; updated_at: string }> {
  const sb = getClient();
  const { data, error } = await sb.rpc('update_room_diagram', {
    p_pin: normalizePin(pin),
    p_title: title,
    p_xml: xml
  });
  if (error) throw new Error(error.message);
  return data as { version: number; updated_at: string };
}

export async function persistRoomSheets(
  pin: string,
  title: string,
  xml: string,
  sheets: DiagramSheet[]
): Promise<{ version: number; updated_at: string }> {
  const sb = getClient();
  const { data, error } = await sb.rpc('update_room_sheets', {
    p_pin: normalizePin(pin),
    p_title: title,
    p_xml: xml,
    p_sheets: sheets
  });
  if (error) throw new Error(error.message);
  return data as { version: number; updated_at: string };
}

export interface RoomChannelHandle {
  broadcastDiagram: (payload: {
    xml: string;
    title: string;
    sheets?: DiagramSheet[];
    activeSheetId?: string;
    senderId: string;
    senderName: string;
  }) => void;
  updatePresence: (selectedId: string | null, selectedName: string | null) => void;
  leave: () => void;
}

export function connectRoomRealtime(
  session: RoomSession,
  callbacks: {
    onRemoteDiagram: (payload: {
      xml: string;
      title: string;
      sheets?: DiagramSheet[];
      activeSheetId?: string;
      senderName: string;
    }) => void;
    onParticipantsChange: (participants: RoomParticipant[]) => void;
    onStatusChange: (status: 'connecting' | 'connected' | 'error') => void;
  }
): RoomChannelHandle {
  const sb = getClient();
  const channelName = `bpm-room:${normalizePin(session.pin)}`;
  let currentSelectedId: string | null = null;
  let currentSelectedName: string | null = null;

  callbacks.onStatusChange('connecting');

  const channel: RealtimeChannel = sb.channel(channelName, {
    config: {
      broadcast: { self: false },
      presence: { key: session.clientId }
    }
  });

  const emitPresenceList = () => {
    const state = channel.presenceState<RoomParticipant>();
    const list: RoomParticipant[] = [];
    for (const entries of Object.values(state)) {
      if (Array.isArray(entries) && entries.length > 0) {
        list.push(entries[0]);
      }
    }
    // Admin first, then alphabetical
    list.sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.name.localeCompare(b.name));
    callbacks.onParticipantsChange(list);
  };

  channel
    .on('broadcast', { event: 'diagram_update' }, ({ payload }) => {
      if (!payload || payload.senderId === session.clientId) return;
      if (typeof payload.xml === 'string') {
        callbacks.onRemoteDiagram({
          xml: payload.xml,
          title: typeof payload.title === 'string' ? payload.title : session.title,
          sheets: Array.isArray(payload.sheets) ? (payload.sheets as DiagramSheet[]) : undefined,
          activeSheetId:
            typeof payload.activeSheetId === 'string' ? payload.activeSheetId : undefined,
          senderName: typeof payload.senderName === 'string' ? payload.senderName : 'Compañero'
        });
      }
    })
    .on('presence', { event: 'sync' }, emitPresenceList)
    .on('presence', { event: 'join' }, emitPresenceList)
    .on('presence', { event: 'leave' }, emitPresenceList)
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onStatusChange('connected');
        await channel.track({
          clientId: session.clientId,
          name: session.userName,
          isAdmin: session.isAdmin,
          color: session.color,
          selectedId: currentSelectedId,
          selectedName: currentSelectedName
        });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        callbacks.onStatusChange('error');
      }
    });

  return {
    broadcastDiagram(payload) {
      void channel.send({
        type: 'broadcast',
        event: 'diagram_update',
        payload
      });
    },
    updatePresence(selectedId, selectedName) {
      currentSelectedId = selectedId;
      currentSelectedName = selectedName;
      void channel.track({
        clientId: session.clientId,
        name: session.userName,
        isAdmin: session.isAdmin,
        color: session.color,
        selectedId,
        selectedName
      });
    },
    leave() {
      void sb.removeChannel(channel);
    }
  };
}

import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  Copy,
  Crown,
  FilePlus2,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  PlusCircle,
  Trash2,
  User,
  Users,
  X
} from 'lucide-react';
import {
  createSharedRoom,
  formatPin,
  getClientId,
  getRecentRooms,
  getSavedUserName,
  hasAdminToken,
  isSupabaseConfigured,
  joinSharedRoom,
  listMyCloudRooms,
  normalizePin,
  pickUserColor,
  removeRecentRoom,
  saveRecentRoom,
  saveUserName,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  type AuthUserSummary,
  type CloudRoomSummary,
  type RecentRoom,
  type RoomRecord,
  type RoomSession
} from '../core/collab';
import { generateBpmnXml } from '../core/bpmnEngine.mjs';
import { BPMN_TEMPLATES } from '../core/templates.mjs';

export type ModalView = 'home' | 'create' | 'join' | 'created' | 'auth';

interface RoomMenuModalProps {
  open: boolean;
  initialView?: ModalView;
  initialPin?: string;
  canClose: boolean;
  authUser: AuthUserSummary | null;
  onAuthChange: (user: AuthUserSummary | null) => void;
  currentXmlGetter: () => Promise<string | null>;
  currentProcessName: string;
  onClose: () => void;
  onSolo: () => void;
  onNewBlankSolo: () => void;
  onEnterRoom: (session: RoomSession, room: RoomRecord) => void;
}

const CREATE_OPTIONS = [
  {
    key: 'blank',
    label: 'Nuevo diagrama (en blanco)',
    hint: 'Empieza limpio con inicio, 1 tarea y fin'
  },
  {
    key: '__current__',
    label: 'Usar el diagrama actual del lienzo',
    hint: 'Sube a la sala lo que ya tienes dibujado'
  },
  {
    key: 'ecommerce-order',
    label: 'Plantilla: Pedido E-Commerce',
    hint: '3 carriles (Cliente, Ventas, Almacén)'
  },
  {
    key: 'leave-request',
    label: 'Plantilla: Solicitud de Permiso',
    hint: 'Flujo de aprobación RR.HH.'
  }
];

export default function RoomMenuModal({
  open,
  initialView = 'home',
  initialPin = '',
  canClose,
  authUser,
  onAuthChange,
  currentXmlGetter,
  currentProcessName,
  onClose,
  onSolo,
  onNewBlankSolo,
  onEnterRoom
}: RoomMenuModalProps) {
  const [view, setView] = useState<ModalView>(initialView);
  const [userName, setUserName] = useState(() => authUser?.displayName || getSavedUserName());
  const [workTitle, setWorkTitle] = useState(currentProcessName);
  const [templateKey, setTemplateKey] = useState<string>('blank');
  const [pinInput, setPinInput] = useState(initialPin ? formatPin(initialPin) : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [recentRooms, setRecentRooms] = useState<RecentRoom[]>([]);
  const [cloudRooms, setCloudRooms] = useState<CloudRoomSummary[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState(() => getSavedUserName());

  const [createdData, setCreatedData] = useState<{
    session: RoomSession;
    room: RoomRecord;
  } | null>(null);
  const [copied, setCopied] = useState<'pin' | 'link' | null>(null);

  useEffect(() => {
    if (!open) return;
    setView(initialView);
    setError('');
    setInfoMsg('');
    setCreatedData(null);
    setRecentRooms(getRecentRooms());
    setWorkTitle(currentProcessName || 'Nuevo Proceso');
    if (authUser?.displayName) setUserName(authUser.displayName);
    if (initialPin) setPinInput(formatPin(initialPin));
  }, [open, initialView, initialPin, currentProcessName, authUser]);

  useEffect(() => {
    if (!open || !authUser || !isSupabaseConfigured) {
      setCloudRooms([]);
      return;
    }
    let cancelled = false;
    setLoadingCloud(true);
    void listMyCloudRooms()
      .then((rows) => {
        if (!cancelled) setCloudRooms(rows);
      })
      .catch(() => {
        if (!cancelled) setCloudRooms([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, authUser]);

  if (!open) return null;

  const copyText = async (text: string, kind: 'pin' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (!authEmail.trim() || !authPassword) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }
    if (authPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setLoading(true);
    try {
      if (authMode === 'login') {
        const user = await signInWithEmail(authEmail, authPassword);
        onAuthChange(user);
        setUserName(user.displayName);
        setView('home');
      } else {
        const res = await signUpWithEmail(authEmail, authPassword, authName);
        if (res.needsConfirmation) {
          setInfoMsg(
            'Cuenta creada. Revisa tu correo para confirmar y luego inicia sesión.'
          );
          setAuthMode('login');
        } else if (res.user) {
          onAuthChange(res.user);
          setUserName(res.user.displayName);
          setView('home');
        }
      }
    } catch (err: any) {
      setError(err?.message ?? 'Error de autenticación.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onAuthChange(null);
    setCloudRooms([]);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userName.trim()) {
      setError('Escribe tu nombre (Admin).');
      return;
    }
    if (!workTitle.trim()) {
      setError('Escribe el nombre del trabajo o proceso.');
      return;
    }
    setLoading(true);
    try {
      let xml: string;
      if (templateKey === '__current__') {
        const current = await currentXmlGetter();
        xml = current || generateBpmnXml(BPMN_TEMPLATES[2].spec);
      } else {
        const tpl = BPMN_TEMPLATES.find((t) => t.key === templateKey) || BPMN_TEMPLATES[2];
        xml = generateBpmnXml({
          ...tpl.spec,
          name: workTitle.trim()
        });
      }

      const room = await createSharedRoom(workTitle.trim(), userName.trim(), xml);
      const clientId = getClientId();
      const session: RoomSession = {
        pin: room.pin,
        title: room.title,
        adminName: room.admin_name,
        userName: userName.trim(),
        isAdmin: true,
        clientId,
        color: pickUserColor(clientId)
      };
      saveRecentRoom({
        pin: room.pin,
        title: room.title,
        adminName: room.admin_name,
        isAdmin: true
      });
      setCreatedData({ session, room });
      setView('created');
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo crear la sala.');
    } finally {
      setLoading(false);
    }
  };

  const joinWithPin = async (pinToUse: string, nameToUse: string, forceAdmin = false) => {
    setError('');
    const cleanName = nameToUse.trim() || authUser?.displayName || getSavedUserName() || 'Invitado';
    const cleanPin = normalizePin(pinToUse);
    if (cleanPin.length !== 6) {
      setError('Ingresa el PIN de 6 caracteres (ej. K7M-9P2).');
      return;
    }
    setLoading(true);
    try {
      const room = await joinSharedRoom(cleanPin);
      saveUserName(cleanName);
      const clientId = getClientId();
      const isAdmin = forceAdmin || Boolean((room as any).is_owner) || hasAdminToken(room.pin);
      const session: RoomSession = {
        pin: room.pin,
        title: room.title,
        adminName: room.admin_name,
        userName: cleanName,
        isAdmin,
        clientId,
        color: pickUserColor(clientId)
      };
      saveRecentRoom({
        pin: room.pin,
        title: room.title,
        adminName: room.admin_name,
        isAdmin
      });
      onEnterRoom(session, room);
    } catch (err: any) {
      setError(err?.message ?? 'No se pudo unir a la sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) {
      setError('Escribe tu nombre para que tu equipo te vea en la sala.');
      return;
    }
    await joinWithPin(pinInput, userName);
  };

  const shareUrl = createdData
    ? `${window.location.origin}${window.location.pathname}?pin=${createdData.room.pin}`
    : '';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-brand">
            <div className="brand-mark">BP</div>
            <div>
              <h2>BPM Studio</h2>
              <p>Modelador BPMN 2.0 compatible con Bizagi • Tiempo real</p>
            </div>
          </div>
          {canClose && (
            <button className="modal-close" onClick={onClose} title="Cerrar">
              <X size={16} />
            </button>
          )}
        </div>

        {view === 'home' && (
          <div className="modal-body">
            {isSupabaseConfigured && (
              <div className="auth-banner">
                {authUser ? (
                  <>
                    <div className="auth-banner-info">
                      <Cloud size={15} color="#0284c7" />
                      <span>
                        <strong>{authUser.displayName}</strong> • {authUser.email}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="auth-banner-btn"
                      onClick={() => void handleSignOut()}
                      title="Cerrar sesión"
                    >
                      <LogOut size={13} />
                      Salir
                    </button>
                  </>
                ) : (
                  <>
                    <div className="auth-banner-info">
                      <Mail size={15} color="#475569" />
                      <span>Inicia sesión con tu correo para guardar <strong>Mis Diagramas</strong></span>
                    </div>
                    <button
                      type="button"
                      className="auth-banner-btn primary"
                      onClick={() => {
                        setError('');
                        setInfoMsg('');
                        setView('auth');
                      }}
                    >
                      Cuenta
                    </button>
                  </>
                )}
              </div>
            )}

            <div className="mode-grid">
              <button
                className="mode-card highlight"
                disabled={!isSupabaseConfigured}
                onClick={() => {
                  setError('');
                  setTemplateKey('blank');
                  setView('create');
                }}
              >
                <div className="mode-icon blue">
                  <PlusCircle size={20} />
                </div>
                <div className="mode-text">
                  <strong>Crear sala compartida</strong>
                  <span>Eres Admin, pones nombre al trabajo y recibes un PIN para tu equipo.</span>
                </div>
              </button>

              <button
                className="mode-card"
                disabled={!isSupabaseConfigured}
                onClick={() => {
                  setError('');
                  setView('join');
                }}
              >
                <div className="mode-icon green">
                  <LogIn size={20} />
                </div>
                <div className="mode-text">
                  <strong>Unirse a una sala</strong>
                  <span>Ingresa el PIN de 6 caracteres que te pasó el administrador.</span>
                </div>
              </button>

              <div className="solo-row">
                <button className="mode-card compact" onClick={onNewBlankSolo}>
                  <div className="mode-icon amber">
                    <FilePlus2 size={18} />
                  </div>
                  <div className="mode-text">
                    <strong>Nuevo diagrama</strong>
                    <span>Lienzo en blanco</span>
                  </div>
                </button>
                <button className="mode-card compact" onClick={onSolo}>
                  <div className="mode-icon slate">
                    <User size={18} />
                  </div>
                  <div className="mode-text">
                    <strong>Seguir en solitario</strong>
                    <span>Diagrama local</span>
                  </div>
                </button>
              </div>
            </div>

            {authUser && (
              <div className="recent-section">
                <div className="recent-title">
                  <Cloud size={12} />
                  <span>Mis Diagramas en la nube ({cloudRooms.length})</span>
                </div>
                {loadingCloud ? (
                  <div className="cloud-empty">
                    <Loader2 size={14} className="spin" /> Cargando tus diagramas…
                  </div>
                ) : cloudRooms.length === 0 ? (
                  <div className="cloud-empty">
                    Aún no tienes salas asociadas a tu correo. Crea una o únete con PIN.
                  </div>
                ) : (
                  <div className="recent-list">
                    {cloudRooms.map((r) => (
                      <div key={r.id} className="recent-item">
                        <button
                          type="button"
                          className="recent-open"
                          disabled={loading}
                          onClick={() =>
                            void joinWithPin(r.pin, authUser.displayName, r.is_admin)
                          }
                        >
                          <span className="recent-name">
                            {r.is_admin && <Crown size={11} color="#f59e0b" />}
                            {r.title}
                          </span>
                          <span className="recent-pin">{formatPin(r.pin)}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!authUser && isSupabaseConfigured && recentRooms.length > 0 && (
              <div className="recent-section">
                <div className="recent-title">
                  <Clock size={12} />
                  <span>Salas recientes en este navegador</span>
                </div>
                <div className="recent-list">
                  {recentRooms.map((r) => (
                    <div key={r.pin} className="recent-item">
                      <button
                        type="button"
                        className="recent-open"
                        disabled={loading}
                        onClick={() => void joinWithPin(r.pin, userName || r.adminName)}
                      >
                        <span className="recent-name">
                          {r.isAdmin && <Crown size={11} color="#f59e0b" />}
                          {r.title}
                        </span>
                        <span className="recent-pin">{formatPin(r.pin)}</span>
                      </button>
                      <button
                        type="button"
                        className="recent-del"
                        title="Quitar de recientes"
                        onClick={() => {
                          removeRecentRoom(r.pin);
                          setRecentRooms(getRecentRooms());
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && <div className="modal-error">{error}</div>}
          </div>
        )}

        {view === 'auth' && (
          <form className="modal-body" onSubmit={handleAuthSubmit}>
            <div className="modal-step-title">
              <Mail size={15} color="#0284c7" />
              <span>
                {authMode === 'login' ? 'Iniciar sesión con correo' : 'Crear cuenta de equipo'}
              </span>
            </div>

            {authMode === 'register' && (
              <div className="field-group">
                <label className="field-label" htmlFor="auth-name">
                  Tu nombre
                </label>
                <input
                  id="auth-name"
                  className="field-input"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Ej. Carlos Morán"
                  maxLength={80}
                />
              </div>
            )}

            <div className="field-group">
              <label className="field-label" htmlFor="auth-email">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                className="field-input"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="tucorreo@tecsup.edu.pe"
                autoFocus
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="auth-pass">
                Contraseña
              </label>
              <input
                id="auth-pass"
                type="password"
                className="field-input"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                minLength={6}
                required
              />
            </div>

            {infoMsg && <div className="modal-info">{infoMsg}</div>}
            {error && <div className="modal-error">{error}</div>}

            <div className="auth-switch">
              {authMode === 'login' ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthMode('register');
                    setError('');
                  }}
                >
                  ¿No tienes cuenta? Regístrate aquí
                </button>
              ) : (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAuthMode('login');
                    setError('');
                  }}
                >
                  ¿Ya tienes cuenta? Inicia sesión
                </button>
              )}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="panel-btn"
                onClick={() => setView('home')}
                disabled={loading}
              >
                Volver
              </button>
              <button type="submit" className="panel-btn primary" disabled={loading}>
                {loading && <Loader2 size={14} className="spin" />}
                {authMode === 'login' ? 'Entrar' : 'Crear cuenta'}
              </button>
            </div>
          </form>
        )}

        {view === 'create' && (
          <form className="modal-body" onSubmit={handleCreateSubmit}>
            <div className="modal-step-title">
              <Crown size={15} color="#f59e0b" />
              <span>Crear sala compartida (Admin)</span>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="room-admin-name">
                Tu nombre (Admin)
              </label>
              <input
                id="room-admin-name"
                className="field-input"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Ej. Carlos Morán"
                autoFocus
                maxLength={80}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="room-work-title">
                Nombre del trabajo / proceso
              </label>
              <input
                id="room-work-title"
                className="field-input"
                value={workTitle}
                onChange={(e) => setWorkTitle(e.target.value)}
                placeholder="Ej. Proceso de Matrícula TECSUP"
                maxLength={160}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Diagrama inicial</span>
              <div className="option-list">
                {CREATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`option-pill ${templateKey === opt.key ? 'selected' : ''}`}
                    onClick={() => setTemplateKey(opt.key)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && <div className="modal-error">{error}</div>}

            <div className="modal-actions">
              <button
                type="button"
                className="panel-btn"
                onClick={() => setView('home')}
                disabled={loading}
              >
                Volver
              </button>
              <button type="submit" className="panel-btn primary" disabled={loading}>
                {loading ? <Loader2 size={14} className="spin" /> : <Users size={14} />}
                {loading ? 'Creando sala…' : 'Crear y generar PIN'}
              </button>
            </div>
          </form>
        )}

        {view === 'created' && createdData && (
          <div className="modal-body">
            <div className="modal-step-title">
              <Check size={16} color="#059669" />
              <span>¡Sala lista! Comparte este PIN con tu equipo</span>
            </div>

            <div className="pin-hero">
              <span className="pin-hero-label">PIN DE LA SALA</span>
              <div className="pin-hero-code">{formatPin(createdData.room.pin)}</div>
              <span className="pin-hero-meta">
                {createdData.room.title} • Admin: {createdData.room.admin_name}
              </span>
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="panel-btn"
                style={{ flex: 1 }}
                onClick={() => void copyText(formatPin(createdData.room.pin), 'pin')}
              >
                {copied === 'pin' ? <Check size={14} /> : <Copy size={14} />}
                {copied === 'pin' ? 'PIN copiado' : 'Copiar PIN'}
              </button>
              <button
                type="button"
                className="panel-btn"
                style={{ flex: 1 }}
                onClick={() => void copyText(shareUrl, 'link')}
              >
                {copied === 'link' ? <Check size={14} /> : <Link2 size={14} />}
                {copied === 'link' ? 'Enlace copiado' : 'Copiar enlace directo'}
              </button>
            </div>

            <button
              type="button"
              className="panel-btn primary"
              style={{ width: '100%', padding: '10px 14px' }}
              onClick={() => onEnterRoom(createdData.session, createdData.room)}
            >
              Entrar a trabajar ahora
            </button>
          </div>
        )}

        {view === 'join' && (
          <form className="modal-body" onSubmit={handleJoinSubmit}>
            <div className="modal-step-title">
              <LogIn size={15} color="#059669" />
              <span>Unirse a una sala compartida</span>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="join-user-name">
                Tu nombre
              </label>
              <input
                id="join-user-name"
                className="field-input"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Ej. María López"
                autoFocus
                maxLength={80}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="join-pin">
                PIN de la sala
              </label>
              <input
                id="join-pin"
                className="field-input pin-input"
                value={pinInput}
                onChange={(e) => setPinInput(formatPin(e.target.value))}
                placeholder="ABC-123"
                maxLength={7}
              />
            </div>

            {error && <div className="modal-error">{error}</div>}

            <div className="modal-actions">
              <button
                type="button"
                className="panel-btn"
                onClick={() => setView('home')}
                disabled={loading}
              >
                Volver
              </button>
              <button type="submit" className="panel-btn primary" disabled={loading}>
                {loading ? <Loader2 size={14} className="spin" /> : <LogIn size={14} />}
                {loading ? 'Conectando…' : 'Unirse a la sala'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

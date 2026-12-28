import React, { useEffect, useMemo, useRef, useState } from 'react';
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { isExpanded as isBpmnExpanded } from 'bpmn-js/lib/util/DiUtil';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LogOut,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Presentation,
  Redo2,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Undo2,
  Users,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import BizagiPalette from './components/BizagiPalette';
import RoomMenuModal, { type ModalView } from './components/RoomMenuModal';
import TypeDropdown from './components/TypeDropdown';
import { getOptionsForElement, type BpmnTypeOption } from './core/bpmnCatalog';
import {
  connectRoomRealtime,
  formatPin,
  getCurrentUser,
  normalizePin,
  onAuthStateChange,
  persistRoomSheets,
  type AuthUserSummary,
  type DiagramSheet,
  type RoomChannelHandle,
  type RoomParticipant,
  type RoomRecord,
  type RoomSession
} from './core/collab';
import {
  generateBpmnXml,
  generateMarkdownDoc,
  validateBpmnXml
} from './core/bpmnEngine.mjs';
import {
  decodeDiagramFromHash,
  encodeDiagramToHash,
  loadDiagramLocal,
  saveDiagramLocal
} from './core/share';
import { BPMN_TEMPLATES } from './core/templates.mjs';
import type { BpmnSpec, ValidationIssue } from './core/types';

type DrawerTab = 'props' | 'validate' | 'docs' | 'ai';

interface SelectedInfo {
  id: string;
  type: string;
  eventDefinitionType?: string;
  isExpanded?: boolean;
  name: string;
  documentation: string;
  rawElement: any;
}

const DEFAULT_TEMPLATE = BPMN_TEMPLATES[0];

const ELEMENT_COLORS = [
  { label: 'Default', fill: '#ffffff', stroke: '#1e293b' },
  { label: 'Azul', fill: '#e0f2fe', stroke: '#0284c7' },
  { label: 'Verde', fill: '#dcfce7', stroke: '#15803d' },
  { label: 'Ámbar', fill: '#fef3c7', stroke: '#b45309' },
  { label: 'Rojo', fill: '#fee2e2', stroke: '#b91c1c' },
  { label: 'Morado', fill: '#f3e8ff', stroke: '#7e22ce' }
];

const TYPE_LABELS_ES: Record<string, string> = {
  'bpmn:Task': 'Tarea Simple',
  'bpmn:UserTask': 'Tarea de Usuario',
  'bpmn:ManualTask': 'Tarea Manual',
  'bpmn:ServiceTask': 'Tarea de Servicio',
  'bpmn:ScriptTask': 'Tarea de Script',
  'bpmn:SendTask': 'Tarea de Envío',
  'bpmn:ReceiveTask': 'Tarea de Recepción',
  'bpmn:BusinessRuleTask': 'Regla de Negocio',
  'bpmn:ExclusiveGateway': 'Compuerta Exclusiva (XOR)',
  'bpmn:ParallelGateway': 'Compuerta Paralela (AND)',
  'bpmn:InclusiveGateway': 'Compuerta Inclusiva (OR)',
  'bpmn:EventBasedGateway': 'Compuerta por Eventos',
  'bpmn:StartEvent': 'Evento de Inicio',
  'bpmn:EndEvent': 'Evento de Fin',
  'bpmn:IntermediateThrowEvent': 'Evento Intermedio',
  'bpmn:IntermediateCatchEvent': 'Evento Intermedio (Espera)',
  'bpmn:SequenceFlow': 'Flujo de Secuencia',
  'bpmn:Participant': 'Pool / Participante',
  'bpmn:Lane': 'Carril / Rol',
  'bpmn:SubProcess': 'Subproceso',
  'bpmn:CallActivity': 'Actividad de Llamada'
};

const MCP_SNIPPET = `{
  "mcpServers": {
    "bpm-studio": {
      "command": "node",
      "args": ["/home/carlosmg/.gemini/antigravity/scratch/bpm-studio/server/mcp-server.mjs"]
    }
  }
}`;

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'diagrama-bpmn'
  );
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const modelerRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [processName, setProcessName] = useState(DEFAULT_TEMPLATE.spec.name);
  const processNameRef = useRef(DEFAULT_TEMPLATE.spec.name);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [presenting, setPresenting] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Multi-diagram tabs (sheets)
  const [sheets, setSheets] = useState<DiagramSheet[]>(() => [
    { id: 'sheet-1', name: 'Diagrama 1', xml: '' }
  ]);
  const [activeSheetId, setActiveSheetId] = useState('sheet-1');
  const sheetsRef = useRef<DiagramSheet[]>([{ id: 'sheet-1', name: 'Diagrama 1', xml: '' }]);
  const activeSheetIdRef = useRef('sheet-1');
  const [editingSheetId, setEditingSheetId] = useState<string | null>(null);
  const [editingSheetName, setEditingSheetName] = useState('');

  // Collaborative room state
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [roomSession, setRoomSession] = useState<RoomSession | null>(null);
  const roomSessionRef = useRef<RoomSession | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [collabStatus, setCollabStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const roomChannelRef = useRef<RoomChannelHandle | null>(null);
  const teammateOverlayIdsRef = useRef<string[]>([]);
  const isApplyingRemoteRef = useRef(false);
  const remotePersistTimerRef = useRef<number | null>(null);

  // Room start menu modal
  const [roomModalOpen, setRoomModalOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (window.location.hash.startsWith('#bpmn=')) return false;
    return true;
  });
  const [roomModalView, setRoomModalView] = useState<ModalView>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('pin') ? 'join' : 'home';
  });
  const [initialPinParam] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizePin(params.get('pin') || '');
  });
  const [activeTab, setActiveTab] = useState<DrawerTab>('props');
  const [selected, setSelected] = useState<SelectedInfo | null>(null);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [docMarkdown, setDocMarkdown] = useState('');
  const [specJson, setSpecJson] = useState(() =>
    JSON.stringify(DEFAULT_TEMPLATE.spec, null, 2)
  );
  const [specError, setSpecError] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const syncAnalysis = async (persist = false) => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    try {
      const { xml } = await modeler.saveXML({ format: true });
      if (!xml) return;
      setIssues(validateBpmnXml(xml));
      const summary = generateMarkdownDoc(xml);
      setDocMarkdown(summary.markdown);
      // Update active sheet XML snapshot
      const currentSheetId = activeSheetIdRef.current;
      const nextSheets = sheetsRef.current.map((s) =>
        s.id === currentSheetId ? { ...s, xml } : s
      );
      sheetsRef.current = nextSheets;

      if (persist && !isApplyingRemoteRef.current) {
        setSheets(nextSheets);
        const activeRoom = roomSessionRef.current;
        if (activeRoom) {
          // Real-time broadcast to teammates
          roomChannelRef.current?.broadcastDiagram({
            xml,
            title: processNameRef.current,
            sheets: nextSheets,
            activeSheetId: currentSheetId,
            senderId: activeRoom.clientId,
            senderName: activeRoom.userName
          });
          // Debounced save to Postgres (saves both active xml & all tabs)
          if (remotePersistTimerRef.current) {
            window.clearTimeout(remotePersistTimerRef.current);
          }
          remotePersistTimerRef.current = window.setTimeout(() => {
            void persistRoomSheets(
              activeRoom.pin,
              processNameRef.current,
              xml,
              nextSheets
            )
              .then(() => {
                setLastSaved(
                  `Sala ${new Date().toLocaleTimeString('es-PE', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}`
                );
              })
              .catch(() => {
                // Keep quiet on transient network blips
              });
          }, 500);
        } else {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            saveDiagramLocal(processNameRef.current, xml, nextSheets, currentSheetId);
            setLastSaved(
              new Date().toLocaleTimeString('es-PE', {
                hour: '2-digit',
                minute: '2-digit'
              })
            );
          }, 350);
        }
      }
    } catch {
      // Ignore transient states during import
    }
  };

  const fitViewport = (modeler: any) => {
    const canvas = modeler?.get('canvas');
    if (!canvas) return;
    canvas.zoom('fit-viewport', 'auto');
    const viewbox = canvas.viewbox();
    if (!viewbox || !viewbox.outer || !viewbox.inner) return;
    const padLeft = 86;
    const padRight = 28;
    const padTop = 32;
    const padBottom = 56;
    const availW = Math.max(120, viewbox.outer.width - padLeft - padRight);
    const availH = Math.max(120, viewbox.outer.height - padTop - padBottom);
    const scale = Math.min(availW / viewbox.inner.width, availH / viewbox.inner.height, 1.15);
    canvas.viewbox({
      x: viewbox.inner.x - padLeft / scale,
      y: viewbox.inner.y - (viewbox.outer.height / scale - viewbox.inner.height) / 2,
      width: viewbox.outer.width / scale,
      height: viewbox.outer.height / scale
    });
  };

  const importXml = async (xml: string, fit = true, isCancelled?: () => boolean) => {
    const modeler = modelerRef.current;
    if (!modeler || isCancelled?.()) return;
    await modeler.importXML(xml);
    if (isCancelled?.() || modelerRef.current !== modeler) return;
    if (fit) {
      fitViewport(modeler);
    }
    await syncAnalysis();
  };

  useEffect(() => {
    processNameRef.current = processName;
  }, [processName]);

  useEffect(() => {
    sheetsRef.current = sheets;
  }, [sheets]);

  useEffect(() => {
    activeSheetIdRef.current = activeSheetId;
  }, [activeSheetId]);

  useEffect(() => {
    roomSessionRef.current = roomSession;
  }, [roomSession]);

  useEffect(() => {
    void getCurrentUser().then((u) => setAuthUser(u));
    return onAuthStateChange((u) => setAuthUser(u));
  }, []);

  useEffect(() => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    let overlays: any;
    let registry: any;
    try {
      overlays = modeler.get('overlays');
      registry = modeler.get('elementRegistry');
    } catch {
      return;
    }

    for (const id of teammateOverlayIdsRef.current) {
      try {
        overlays.remove(id);
      } catch {
        // ignore
      }
    }
    teammateOverlayIdsRef.current = [];

    if (!roomSession || presenting) return;

    for (const p of participants) {
      if (p.clientId === roomSession.clientId || !p.selectedId) continue;
      const el = registry.get(p.selectedId);
      if (!el) continue;
      const node = document.createElement('div');
      node.className = 'teammate-badge';
      node.style.backgroundColor = p.color;
      node.textContent = p.name;
      try {
        const oid = overlays.add(p.selectedId, {
          position: { top: -22, left: 0 },
          html: node
        });
        teammateOverlayIdsRef.current.push(oid);
      } catch {
        // ignore
      }
    }
  }, [participants, roomSession, presenting]);

  // Connect / disconnect Supabase Realtime channel when roomSession changes
  useEffect(() => {
    if (!roomSession) {
      roomChannelRef.current?.leave();
      roomChannelRef.current = null;
      setParticipants([]);
      setCollabStatus('idle');
      return;
    }

    const handle = connectRoomRealtime(roomSession, {
      onRemoteDiagram: async ({ xml, title, sheets: remoteSheets, activeSheetId: remoteActiveId, senderName }) => {
        const modeler = modelerRef.current;
        if (!modeler) return;
        isApplyingRemoteRef.current = true;
        try {
          if (title && title !== processNameRef.current) {
            setProcessName(title);
            processNameRef.current = title;
          }
          if (Array.isArray(remoteSheets) && remoteSheets.length > 0) {
            sheetsRef.current = remoteSheets;
            setSheets(remoteSheets);
          }
          if (remoteActiveId && remoteActiveId !== activeSheetIdRef.current) {
            activeSheetIdRef.current = remoteActiveId;
            setActiveSheetId(remoteActiveId);
          }
          await modeler.importXML(xml);
          await syncAnalysis(false);
          setLastSaved(`Editado por ${senderName}`);
        } catch {
          // Ignore malformed remote frame
        } finally {
          window.setTimeout(() => {
            isApplyingRemoteRef.current = false;
          }, 80);
        }
      },
      onParticipantsChange: (list) => setParticipants(list),
      onStatusChange: (status) => setCollabStatus(status)
    });

    roomChannelRef.current = handle;

    return () => {
      handle.leave();
      if (roomChannelRef.current === handle) {
        roomChannelRef.current = null;
      }
      if (remotePersistTimerRef.current) {
        window.clearTimeout(remotePersistTimerRef.current);
      }
    };
  }, [roomSession]);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
    };
    window.addEventListener('keydown', onKey);
    window.setTimeout(() => fitViewport(modelerRef.current), 60);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting]);

  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;

    const modeler = new BpmnModeler({
      container: containerRef.current
    });
    modelerRef.current = modeler;

    const eventBus = modeler.get<any>('eventBus');

    const handleSelection = (e: any) => {
      if (cancelled) return;
      const el = e.newSelection?.[0];
      if (!el || !el.businessObject) {
        setSelected(null);
        roomChannelRef.current?.updatePresence(null, null);
        return;
      }
      const bo = el.businessObject;
      const docText = bo.documentation?.[0]?.text ?? '';
      const evDef = bo.eventDefinitions?.[0]?.$type as string | undefined;
      roomChannelRef.current?.updatePresence(bo.id, bo.name || bo.id);
      setSelected({
        id: bo.id,
        type: bo.$type,
        eventDefinitionType: evDef,
        isExpanded: bo.$type === 'bpmn:SubProcess' ? Boolean(isBpmnExpanded(el)) : undefined,
        name: bo.name ?? '',
        documentation: docText,
        rawElement: el
      });
    };

    const handleChanged = () => {
      if (cancelled) return;
      void syncAnalysis(true);
    };

    eventBus.on('selection.changed', handleSelection);
    eventBus.on('commandStack.changed', handleChanged);

    // Priority: shared URL hash -> localStorage autosave -> default template
    const bootstrap = async () => {
      try {
        const fromHash = await decodeDiagramFromHash(window.location.hash);
        if (cancelled) return;
        if (fromHash) {
          const title = fromHash.name || DEFAULT_TEMPLATE.spec.name;
          setProcessName(title);
          processNameRef.current = title;
          await importXml(fromHash.xml, true, () => cancelled);
          if (!cancelled) notify('Diagrama cargado desde enlace compartido');
          return;
        }
      } catch {
        // Fallback if hash is corrupted
      }

      const local = loadDiagramLocal();
      if (local && !cancelled) {
        setProcessName(local.name || DEFAULT_TEMPLATE.spec.name);
        processNameRef.current = local.name || DEFAULT_TEMPLATE.spec.name;
        if (Array.isArray(local.sheets) && local.sheets.length > 0) {
          sheetsRef.current = local.sheets;
          setSheets(local.sheets);
          const targetId =
            local.activeSheetId && local.sheets.some((s) => s.id === local.activeSheetId)
              ? local.activeSheetId
              : local.sheets[0].id;
          activeSheetIdRef.current = targetId;
          setActiveSheetId(targetId);
          const targetSheet = local.sheets.find((s) => s.id === targetId) || local.sheets[0];
          await importXml(targetSheet.xml || local.xml, true, () => cancelled);
        } else {
          const single: DiagramSheet[] = [{ id: 'sheet-1', name: 'Diagrama 1', xml: local.xml }];
          sheetsRef.current = single;
          setSheets(single);
          activeSheetIdRef.current = 'sheet-1';
          setActiveSheetId('sheet-1');
          await importXml(local.xml, true, () => cancelled);
        }
        return;
      }

      const initialXml = generateBpmnXml(DEFAULT_TEMPLATE.spec);
      const initSheets: DiagramSheet[] = [{ id: 'sheet-1', name: 'Diagrama 1', xml: initialXml }];
      sheetsRef.current = initSheets;
      setSheets(initSheets);
      activeSheetIdRef.current = 'sheet-1';
      setActiveSheetId('sheet-1');
      await importXml(initialXml, true, () => cancelled);
    };

    void bootstrap().catch((err) => {
      if (cancelled) return;
      console.error('Error cargando diagrama inicial:', err);
      notify('Error al inicializar el diagrama');
    });

    return () => {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      eventBus.off('selection.changed', handleSelection);
      eventBus.off('commandStack.changed', handleChanged);
      if (modelerRef.current === modeler) {
        modelerRef.current = null;
      }
      modeler.destroy();
    };
  }, []);

  // Live process stats for empty Props inspector
  const processStats = useMemo(() => {
    const laneCount = docMarkdown.match(/\*\*Roles \/ Carriles:\*\*\s*(\d+)/)?.[1] ?? '0';
    const nodeCount = docMarkdown.match(/\*\*Elementos:\*\*\s*(\d+)/)?.[1] ?? '0';
    const flowCount = docMarkdown.match(/\*\*Flujos de secuencia:\*\*\s*(\d+)/)?.[1] ?? '0';
    return {
      lanes: Number(laneCount),
      nodes: Number(nodeCount),
      flows: Number(flowCount)
    };
  }, [docMarkdown]);

  const errorCount = useMemo(
    () => issues.filter((i) => i.severity === 'error').length,
    [issues]
  );
  const warningCount = useMemo(
    () => issues.filter((i) => i.severity === 'warning').length,
    [issues]
  );

  const handleNewBlankDiagram = async () => {
    const blankTpl = BPMN_TEMPLATES.find((t) => t.key === 'blank') || BPMN_TEMPLATES[0];
    const title = 'Nuevo Proceso';
    setProcessName(title);
    processNameRef.current = title;
    setSpecJson(JSON.stringify(blankTpl.spec, null, 2));
    setSpecError('');
    await importXml(generateBpmnXml(blankTpl.spec));
    await syncAnalysis(true);
    notify('Nuevo diagrama en blanco creado');
  };

  const handleToggleSubProcess = () => {
    if (!selected || !modelerRef.current || selected.type !== 'bpmn:SubProcess') return;
    try {
      const modeler = modelerRef.current;
      const bpmnReplace = modeler.get('bpmnReplace');
      const selection = modeler.get('selection');
      const el = selected.rawElement;
      const wasExpanded = Boolean(isBpmnExpanded(el));
      const nextExpanded = !wasExpanded;
      const nextEl = bpmnReplace.replaceElement(el, {
        type: 'bpmn:SubProcess',
        isExpanded: nextExpanded
      });
      if (nextEl) {
        selection.select(nextEl);
        const bo = nextEl.businessObject;
        setSelected({
          id: bo.id,
          type: bo.$type,
          eventDefinitionType: bo.eventDefinitions?.[0]?.$type,
          isExpanded: nextExpanded,
          name: bo.name ?? '',
          documentation: bo.documentation?.[0]?.text ?? '',
          rawElement: nextEl
        });
      }
      notify(nextExpanded ? 'Subproceso expandido' : 'Subproceso colapsado (+)');
    } catch (err: any) {
      notify(`No se pudo cambiar vista: ${err?.message ?? ''}`);
    }
  };

  const handleReplaceOption = (opt: BpmnTypeOption) => {
    if (!selected || !modelerRef.current) return;
    try {
      const modeler = modelerRef.current;
      const bpmnReplace = modeler.get('bpmnReplace');
      const selection = modeler.get('selection');
      const extra: Record<string, any> = {};
      if (opt.eventDefinitionType) extra.eventDefinitionType = opt.eventDefinitionType;
      if (opt.key === 'sub-expanded') extra.isExpanded = true;
      if (opt.key === 'sub-collapsed') extra.isExpanded = false;
      const nextEl = bpmnReplace.replaceElement(selected.rawElement, {
        type: opt.type,
        ...extra
      });
      if (nextEl) {
        selection.select(nextEl);
        const bo = nextEl.businessObject;
        setSelected({
          id: bo.id,
          type: bo.$type,
          eventDefinitionType: bo.eventDefinitions?.[0]?.$type,
          isExpanded: bo.$type === 'bpmn:SubProcess' ? Boolean(isBpmnExpanded(nextEl)) : undefined,
          name: bo.name ?? '',
          documentation: bo.documentation?.[0]?.text ?? '',
          rawElement: nextEl
        });
      }
      notify(`Cambiado a ${opt.label}`);
    } catch (err: any) {
      notify(`No se pudo cambiar el tipo: ${err?.message ?? ''}`);
    }
  };

  const handleSetColor = (fill: string, stroke: string) => {
    if (!selected || !modelerRef.current) return;
    try {
      const modeling = modelerRef.current.get('modeling');
      modeling.setColor([selected.rawElement], { fill, stroke });
    } catch {
      // ignore if element does not support colors
    }
  };

  const handleAddLaneFromProps = () => {
    if (!selected || !modelerRef.current) return;
    try {
      const modeler = modelerRef.current;
      const modeling = modeler.get('modeling');
      const selection = modeler.get('selection');
      const added = modeling.addLane(selected.rawElement, 'bottom');
      if (added) {
        modeling.updateProperties(added, { name: 'Nueva área' });
        selection.select(added);
        try {
          const directEditing = modeler.get('directEditing');
          window.setTimeout(() => {
            try {
              directEditing.activate(added);
            } catch {
              // ignore
            }
          }, 40);
        } catch {
          // ignore
        }
      }
      notify('Carril creado — escribe su nombre');
    } catch (err: any) {
      notify(`No se pudo agregar carril: ${err?.message ?? ''}`);
    }
  };

  const handleSplitLane = (count: number) => {
    if (!selected || !modelerRef.current) return;
    try {
      const modeler = modelerRef.current;
      const modeling = modeler.get('modeling');
      modeling.splitLane(selected.rawElement, count);
      notify(`Carril dividido en ${count} áreas`);
    } catch (err: any) {
      notify(`No se pudo dividir: ${err?.message ?? ''}`);
    }
  };

  const handleLoadTemplate = async (key: string) => {
    if (!key) return;
    const tpl = BPMN_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    try {
      setProcessName(tpl.spec.name);
      setSpecJson(JSON.stringify(tpl.spec, null, 2));
      setSpecError('');
      await importXml(generateBpmnXml(tpl.spec));
      notify(`Plantilla "${tpl.title}" cargada`);
    } catch (err: any) {
      notify(`Error: ${err?.message ?? 'no se pudo cargar'}`);
    }
  };

  const handleOpenFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const xml = String(reader.result ?? '');
        await importXml(xml);
        const match = xml.match(/<(?:[\w-]+:)?process\b[^>]*\bname="([^"]*)"/i);
        if (match?.[1]) setProcessName(match[1]);
        notify(`Archivo "${file.name}" importado`);
      } catch (err: any) {
        notify(`Error al abrir BPMN: ${err?.message ?? 'XML inválido'}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const persistSheetsSnapshot = (nextSheets: DiagramSheet[], nextActiveId: string, xml: string) => {
    sheetsRef.current = nextSheets;
    activeSheetIdRef.current = nextActiveId;
    setSheets(nextSheets);
    setActiveSheetId(nextActiveId);
    const activeRoom = roomSessionRef.current;
    if (activeRoom) {
      roomChannelRef.current?.broadcastDiagram({
        xml,
        title: processNameRef.current,
        sheets: nextSheets,
        activeSheetId: nextActiveId,
        senderId: activeRoom.clientId,
        senderName: activeRoom.userName
      });
      void persistRoomSheets(activeRoom.pin, processNameRef.current, xml, nextSheets).catch(() => {});
    } else {
      saveDiagramLocal(processNameRef.current, xml, nextSheets, nextActiveId);
    }
  };

  const handleSelectSheet = async (sheetId: string) => {
    if (sheetId === activeSheetIdRef.current) return;
    const currentXml = await getCurrentXml();
    const updated = sheetsRef.current.map((s) =>
      s.id === activeSheetIdRef.current && currentXml ? { ...s, xml: currentXml } : s
    );
    const target = updated.find((s) => s.id === sheetId);
    if (!target) return;
    sheetsRef.current = updated;
    activeSheetIdRef.current = target.id;
    setSheets(updated);
    setActiveSheetId(target.id);
    isApplyingRemoteRef.current = true;
    try {
      await importXml(target.xml, true);
    } finally {
      isApplyingRemoteRef.current = false;
    }
  };

  const handleAddSheet = async () => {
    const currentXml = await getCurrentXml();
    const savedCurrent = sheetsRef.current.map((s) =>
      s.id === activeSheetIdRef.current && currentXml ? { ...s, xml: currentXml } : s
    );
    const nextNum = savedCurrent.length + 1;
    const blankTpl = BPMN_TEMPLATES.find((t) => t.key === 'blank') || BPMN_TEMPLATES[0];
    const newId = `sheet-${Date.now()}`;
    const newName = `Diagrama ${nextNum}`;
    const newXml = generateBpmnXml({
      ...blankTpl.spec,
      id: `Sheet_${Date.now()}`,
      name: newName
    });
    const nextSheets = [...savedCurrent, { id: newId, name: newName, xml: newXml }];
    isApplyingRemoteRef.current = true;
    try {
      await importXml(newXml, true);
    } finally {
      isApplyingRemoteRef.current = false;
    }
    persistSheetsSnapshot(nextSheets, newId, newXml);
    notify(`Pestaña "${newName}" agregada`);
  };

  const handleCommitRenameSheet = async () => {
    if (!editingSheetId) return;
    const clean = editingSheetName.trim();
    const id = editingSheetId;
    setEditingSheetId(null);
    if (!clean) return;
    const nextSheets = sheetsRef.current.map((s) =>
      s.id === id ? { ...s, name: clean } : s
    );
    const xml = (await getCurrentXml()) || nextSheets.find((s) => s.id === activeSheetIdRef.current)?.xml || '';
    persistSheetsSnapshot(nextSheets, activeSheetIdRef.current, xml);
  };

  const handleDeleteSheet = async (sheetId: string) => {
    if (sheetsRef.current.length <= 1) return;
    const remaining = sheetsRef.current.filter((s) => s.id !== sheetId);
    const nextActive =
      sheetId === activeSheetIdRef.current ? remaining[0] : remaining.find((s) => s.id === activeSheetIdRef.current) || remaining[0];
    isApplyingRemoteRef.current = true;
    try {
      await importXml(nextActive.xml, true);
    } finally {
      isApplyingRemoteRef.current = false;
    }
    persistSheetsSnapshot(remaining, nextActive.id, nextActive.xml);
    notify('Pestaña eliminada');
  };

  const handleEnterRoom = async (session: RoomSession, room: RoomRecord) => {
    setRoomModalOpen(false);
    setProcessName(room.title);
    processNameRef.current = room.title;
    const incomingSheets: DiagramSheet[] =
      Array.isArray(room.sheets) && room.sheets.length > 0
        ? room.sheets
        : [{ id: 'sheet-1', name: 'Diagrama 1', xml: room.xml }];
    sheetsRef.current = incomingSheets;
    activeSheetIdRef.current = incomingSheets[0].id;
    setSheets(incomingSheets);
    setActiveSheetId(incomingSheets[0].id);
    isApplyingRemoteRef.current = true;
    try {
      await importXml(incomingSheets[0].xml || room.xml, true);
    } finally {
      isApplyingRemoteRef.current = false;
    }
    setRoomSession(session);
    const url = `${window.location.pathname}?pin=${room.pin}`;
    window.history.replaceState(null, '', url);
    notify(`Conectado a sala ${formatPin(room.pin)} (${session.isAdmin ? 'Admin' : 'Invitado'})`);
  };

  const handleLeaveRoom = () => {
    setRoomSession(null);
    window.history.replaceState(null, '', window.location.pathname);
    notify('Saliste de la sala compartida (modo solitario)');
  };

  const handleCopyRoomInvite = async () => {
    if (!roomSession) return;
    const url = `${window.location.origin}${window.location.pathname}?pin=${roomSession.pin}`;
    await handleCopy(
      `Sala BPM Studio: ${roomSession.title}\nPIN: ${formatPin(roomSession.pin)}\nEnlace: ${url}`,
      `PIN ${formatPin(roomSession.pin)}`
    );
  };

  const getCurrentXml = async (): Promise<string | null> => {
    const modeler = modelerRef.current;
    if (!modeler) return null;
    try {
      const { xml } = await modeler.saveXML({ format: true });
      return xml || null;
    } catch {
      return null;
    }
  };

  const handleShareLink = async () => {
    if (roomSession) {
      await handleCopyRoomInvite();
      return;
    }
    const modeler = modelerRef.current;
    if (!modeler) return;
    try {
      const { xml } = await modeler.saveXML({ format: false });
      if (!xml) return;
      const hash = await encodeDiagramToHash(processName, xml);
      window.history.replaceState(null, '', hash);
      saveDiagramLocal(processName, xml);
      const url = `${window.location.origin}${window.location.pathname}${hash}`;
      await navigator.clipboard.writeText(url);
      notify('Enlace compartible copiado al portapapeles');
    } catch {
      notify('No se pudo generar el enlace compartido');
    }
  };

  const handleSaveBpmn = async () => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    try {
      const { xml } = await modeler.saveXML({ format: true });
      if (!xml) return;
      const activeSheet = sheetsRef.current.find((s) => s.id === activeSheetIdRef.current);
      const base =
        sheetsRef.current.length > 1 && activeSheet
          ? `${slugify(processName)}-${slugify(activeSheet.name)}`
          : slugify(processName);
      downloadText(`${base}.bpmn`, xml, 'application/xml');
      notify(`Descargado ${base}.bpmn (compatible con Bizagi Modeler)`);
    } catch (err: any) {
      notify(`Error al descargar .bpmn: ${err?.message ?? ''}`);
    }
  };

  const handleSaveAllBpmn = async () => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    const currentXml = await getCurrentXml();
    const allSheets = sheetsRef.current.map((s) =>
      s.id === activeSheetIdRef.current && currentXml ? { ...s, xml: currentXml } : s
    );
    allSheets.forEach((sheet, idx) => {
      if (!sheet.xml) return;
      window.setTimeout(() => {
        const filename = `${slugify(processName)}-${slugify(sheet.name)}.bpmn`;
        downloadText(filename, sheet.xml, 'application/xml');
      }, idx * 180);
    });
    notify(`Descargando ${allSheets.length} archivo(s) .bpmn para Bizagi`);
  };

  const handleExportSvg = async () => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    const { svg } = await modeler.saveSVG();
    if (!svg) return;
    downloadText(`${slugify(processName)}.svg`, svg, 'image/svg+xml');
    notify('Diagrama exportado como SVG');
  };

  const handleExportPng = async () => {
    const modeler = modelerRef.current;
    if (!modeler) return;
    try {
      const { svg } = await modeler.saveSVG();
      if (!svg) return;
      const parser = new DOMParser();
      const doc = parser.parseFromString(svg, 'image/svg+xml');
      const svgEl = doc.documentElement;
      const vb = (svgEl.getAttribute('viewBox') || '0 0 1200 700').split(/\s+/).map(Number);
      const width = Math.max(400, Math.ceil(vb[2] || 1200));
      const height = Math.max(250, Math.ceil(vb[3] || 700));
      const scale = 2;

      const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => {
            if (!blob) return;
            const dlUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = dlUrl;
            a.download = `${slugify(processName)}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(dlUrl);
            notify('Imagen PNG HD descargada');
          }, 'image/png');
        }
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        notify('No se pudo renderizar el PNG');
      };
      img.src = url;
    } catch {
      notify('Error al exportar PNG');
    }
  };

  const handleExportMd = () => {
    downloadText(`${slugify(processName)}.md`, docMarkdown, 'text/markdown');
    notify('Documentación exportada como Markdown');
  };

  const handleUndo = () => modelerRef.current?.get('commandStack').undo();
  const handleRedo = () => modelerRef.current?.get('commandStack').redo();
  const handleZoom = (delta: number) => {
    const canvas = modelerRef.current?.get('canvas');
    if (!canvas) return;
    canvas.zoom(Math.max(0.25, Math.min(3, canvas.zoom() + delta)));
  };
  const handleFit = () => fitViewport(modelerRef.current);

  const handleUpdateProp = (field: 'name' | 'documentation', value: string) => {
    if (!selected || !modelerRef.current) return;
    const modeler = modelerRef.current;
    const modeling = modeler.get('modeling');
    const moddle = modeler.get('moddle');

    if (field === 'name') {
      modeling.updateProperties(selected.rawElement, { name: value });
      setSelected((prev) => (prev ? { ...prev, name: value } : null));
    } else {
      const docs = value.trim()
        ? [moddle.create('bpmn:Documentation', { text: value })]
        : [];
      modeling.updateProperties(selected.rawElement, { documentation: docs });
      setSelected((prev) => (prev ? { ...prev, documentation: value } : null));
    }
  };

  const handleFocusElement = (elementId?: string) => {
    if (!elementId || !modelerRef.current) return;
    const modeler = modelerRef.current;
    const registry = modeler.get('elementRegistry');
    const selection = modeler.get('selection');
    const canvas = modeler.get('canvas');
    const el = registry.get(elementId);
    if (!el) return;
    selection.select(el);
    canvas.scrollToElement(el);
  };

  const handleGenerateFromJson = async () => {
    setSpecError('');
    try {
      const parsed = JSON.parse(specJson) as BpmnSpec;
      const xml = generateBpmnXml(parsed);
      setProcessName(parsed.name || processName);
      await importXml(xml);
      notify('Diagrama generado y auto-ordenado desde JSON');
    } catch (err: any) {
      setSpecError(err?.message ?? 'JSON inválido');
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copiado`);
    } catch {
      notify('No se pudo copiar al portapapeles');
    }
  };

  return (
    <div className={`app-shell ${presenting ? 'presenting' : ''}`}>
      {!presenting && (
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-mark">BP</div>
            <span className="brand-title">BPM Studio</span>
            <span className="brand-badge">BPMN 2.0</span>
          </div>
          <input
            className="doc-title-input"
            value={processName}
            onChange={(e) => setProcessName(e.target.value)}
            aria-label="Nombre del proceso"
            title="Nombre del proceso"
          />
          <button
            className="tb-btn"
            onClick={() => void handleNewBlankDiagram()}
            title="Crear un nuevo diagrama en blanco"
          >
            <FilePlus2 size={15} />
            Nuevo
          </button>
          <select
            className="tb-select"
            defaultValue=""
            onChange={(e) => {
              void handleLoadTemplate(e.target.value);
              e.target.value = '';
            }}
            aria-label="Cargar plantilla"
          >
            <option value="" disabled>
              Plantillas…
            </option>
            {BPMN_TEMPLATES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.title}
              </option>
            ))}
          </select>
        </div>

        <div className="topbar-center">
          <button
            className="tb-btn icon-only"
            onClick={handleUndo}
            title="Deshacer (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            className="tb-btn icon-only"
            onClick={handleRedo}
            title="Rehacer (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
          <div className="tb-divider" />
          <button
            className="tb-btn icon-only"
            onClick={() => handleZoom(-0.15)}
            title="Alejar"
          >
            <ZoomOut size={15} />
          </button>
          <button
            className="tb-btn icon-only"
            onClick={() => handleZoom(0.15)}
            title="Acercar"
          >
            <ZoomIn size={15} />
          </button>
          <button
            className="tb-btn icon-only"
            onClick={handleFit}
            title="Ajustar diagrama"
          >
            <Maximize2 size={15} />
          </button>
        </div>

        <div className="topbar-right">
          {roomSession ? (
            <div className="room-pill-group">
              <button
                className="room-pin-pill"
                onClick={() => void handleCopyRoomInvite()}
                title="Clic para copiar el PIN y el enlace de la sala"
              >
                <span className={`live-dot ${collabStatus}`} />
                <span>PIN {formatPin(roomSession.pin)}</span>
                <Copy size={12} />
              </button>
              <div className="avatar-stack" title={participants.map((p) => `${p.name}${p.isAdmin ? ' (Admin)' : ''}${p.selectedName ? ` • editando ${p.selectedName}` : ''}`).join('\n')}>
                {participants.slice(0, 4).map((p) => (
                  <span
                    key={p.clientId}
                    className="avatar-chip"
                    style={{ backgroundColor: p.color }}
                    title={`${p.name}${p.isAdmin ? ' (Admin)' : ''}${p.selectedName ? ` — ${p.selectedName}` : ''}`}
                  >
                    {p.isAdmin && <Crown size={9} className="avatar-crown" />}
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                ))}
                {participants.length > 4 && (
                  <span className="avatar-chip extra">+{participants.length - 4}</span>
                )}
              </div>
              <button
                className="tb-btn icon-only"
                onClick={handleLeaveRoom}
                title="Salir de la sala compartida"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              className="tb-btn room-cta"
              onClick={() => {
                setRoomModalView('home');
                setRoomModalOpen(true);
              }}
              title="Crear sala compartida con PIN o unirse a una sala"
            >
              <Users size={15} />
              Salas
            </button>
          )}
          <div className="tb-divider" />
          <input
            ref={fileInputRef}
            type="file"
            accept=".bpmn,.xml"
            style={{ display: 'none' }}
            onChange={handleOpenFile}
          />
          <button
            className="tb-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Importar archivo .bpmn o .xml"
          >
            <FolderOpen size={15} />
            Abrir
          </button>
          <button
            className="tb-btn"
            onClick={handleExportSvg}
            title="Exportar imagen vectorial SVG"
          >
            <ImageIcon size={15} />
            SVG
          </button>
          <button
            className="tb-btn"
            onClick={() => void handleExportPng()}
            title="Exportar imagen PNG HD para informes o diapositivas"
          >
            PNG
          </button>
          <button
            className="tb-btn"
            onClick={() => void handleShareLink()}
            title="Copiar enlace con el diagrama incluido para compartir o presentar"
          >
            <Share2 size={15} />
            Compartir
          </button>
          <button
            className="tb-btn"
            onClick={() => setPresenting(true)}
            title="Modo presentación (Esc para salir)"
          >
            <Presentation size={15} />
            Presentar
          </button>
          <button
            className="tb-btn primary"
            onClick={handleSaveBpmn}
            title="Guardar BPMN 2.0 compatible con Bizagi Modeler"
          >
            <Download size={15} />
            Guardar .bpmn
          </button>
          <div className="tb-divider" />
          <button
            className={`tb-btn ${drawerOpen ? 'active' : ''}`}
            onClick={() => setDrawerOpen((v) => !v)}
            title="Mostrar/ocultar panel inspector"
          >
            {errorCount > 0 ? (
              <span className="pill-count err">{errorCount}</span>
            ) : warningCount > 0 ? (
              <span className="pill-count warn">{warningCount}</span>
            ) : (
              <span className="pill-count ok">✓</span>
            )}
            {drawerOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>
      )}

      {!presenting && (
        <div className="sheet-bar" role="tablist" aria-label="Diagramas del proyecto">
          {sheets.map((sheet) => {
            const isActive = sheet.id === activeSheetId;
            const isEditing = editingSheetId === sheet.id;
            return (
              <div
                key={sheet.id}
                role="tab"
                aria-selected={isActive}
                className={`sheet-tab ${isActive ? 'active' : ''}`}
                onClick={() => void handleSelectSheet(sheet.id)}
                onDoubleClick={() => {
                  setEditingSheetId(sheet.id);
                  setEditingSheetName(sheet.name);
                }}
                title="Clic para cambiar • Doble clic para renombrar"
              >
                {isEditing ? (
                  <input
                    className="sheet-rename-input"
                    value={editingSheetName}
                    autoFocus
                    onChange={(e) => setEditingSheetName(e.target.value)}
                    onBlur={() => void handleCommitRenameSheet()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleCommitRenameSheet();
                      if (e.key === 'Escape') setEditingSheetId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span>{sheet.name}</span>
                )}
                {sheets.length > 1 && !isEditing && (
                  <button
                    type="button"
                    className="sheet-close"
                    title="Eliminar esta pestaña"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteSheet(sheet.id);
                    }}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="sheet-add-btn"
            onClick={() => void handleAddSheet()}
            title="Agregar otra pestaña de diagrama dentro del mismo trabajo"
          >
            <Plus size={13} />
            Nueva pestaña
          </button>

          <div className="sheet-bar-spacer" />

          <button
            type="button"
            className="sheet-export-btn"
            onClick={() => void handleSaveBpmn()}
            title="Descargar la pestaña actual en formato BPMN 2.0 compatible con Bizagi Modeler"
          >
            <Download size={13} />
            Descargar .bpmn
          </button>
          {sheets.length > 1 && (
            <button
              type="button"
              className="sheet-export-btn secondary"
              onClick={() => void handleSaveAllBpmn()}
              title="Descargar todas las pestañas como archivos .bpmn separados"
            >
              Todas ({sheets.length})
            </button>
          )}
        </div>
      )}

      <main className="workspace">
        <div className="canvas-wrap">
          <div ref={containerRef} className="bpmn-canvas" />
          {!presenting && <BizagiPalette modelerRef={modelerRef} />}
          {!presenting && selected && (
            <div className="floating-type-bar">
              <span className="floating-type-kind">
                {TYPE_LABELS_ES[selected.type] || selected.type.replace('bpmn:', '')}
              </span>
              <input
                className="floating-name-input"
                value={selected.name}
                onChange={(e) => handleUpdateProp('name', e.target.value)}
                placeholder={
                  selected.type === 'bpmn:Lane'
                    ? 'Nombre del área / rol…'
                    : selected.type === 'bpmn:Participant'
                      ? 'Nombre del pool…'
                      : 'Nombre del elemento…'
                }
                aria-label="Nombre del elemento seleccionado"
              />
              {getOptionsForElement(selected.type).length > 0 && (
                <TypeDropdown
                  elementType={selected.type}
                  eventDefinitionType={selected.eventDefinitionType}
                  onSelect={handleReplaceOption}
                  compact
                />
              )}
              {selected.type === 'bpmn:SubProcess' && (
                <button
                  type="button"
                  className="floating-action-btn"
                  onClick={handleToggleSubProcess}
                  title="Expandir o colapsar el subproceso"
                >
                  {selected.isExpanded ? 'Colapsar (+)' : 'Expandir'}
                </button>
              )}
              {(selected.type === 'bpmn:Participant' || selected.type === 'bpmn:Lane') && (
                <button
                  type="button"
                  className="floating-action-btn"
                  onClick={handleAddLaneFromProps}
                  title="Agregar nuevo carril abajo"
                >
                  + Carril
                </button>
              )}
            </div>
          )}
          {presenting && (
            <div className="present-bar">
              <span>{processName}</span>
              <button
                className="present-exit"
                onClick={() => setPresenting(false)}
                title="Salir del modo presentación (Esc)"
              >
                <X size={14} />
                Salir
              </button>
            </div>
          )}
          {toast && (
            <div className="status-toast">
              <CheckCircle2 size={14} color="#38bdf8" />
              <span>{toast}</span>
            </div>
          )}
          {!presenting && (
            <div className="status-hint">
              <span className="status-chip">
                {processStats.lanes} carriles • {processStats.nodes} nodos • {processStats.flows} flujos
              </span>
              {lastSaved && <span className="status-sep">•</span>}
              {lastSaved && <span>{lastSaved}</span>}
              <span className="status-sep">•</span>
              <span>Bizagi BPMN 2.0</span>
            </div>
          )}
        </div>

        {!presenting && drawerOpen && (
          <aside className="drawer">
            <nav className="drawer-tabs">
              <button
                className={`drawer-tab ${activeTab === 'props' ? 'active' : ''}`}
                onClick={() => setActiveTab('props')}
              >
                <SlidersHorizontal size={15} />
                Props
              </button>
              <button
                className={`drawer-tab ${activeTab === 'validate' ? 'active' : ''}`}
                onClick={() => setActiveTab('validate')}
              >
                <ShieldCheck size={15} />
                Validar
              </button>
              <button
                className={`drawer-tab ${activeTab === 'docs' ? 'active' : ''}`}
                onClick={() => setActiveTab('docs')}
              >
                <FileText size={15} />
                Docs
              </button>
              <button
                className={`drawer-tab ${activeTab === 'ai' ? 'active' : ''}`}
                onClick={() => setActiveTab('ai')}
              >
                <Bot size={15} />
                IA / MCP
              </button>
            </nav>

            <div className="drawer-body">
              {activeTab === 'props' && (
                <>
                  {!selected ? (
                    <div className="inspector-overview">
                      <div className="overview-hero">
                        <div className="overview-hero-top">
                          <span className="overview-badge">Resumen en vivo</span>
                          <span
                            className={`overview-health ${
                              errorCount > 0 ? 'err' : warningCount > 0 ? 'warn' : 'ok'
                            }`}
                          >
                            {errorCount > 0
                              ? `${errorCount} error(es)`
                              : warningCount > 0
                                ? `${warningCount} aviso(s)`
                                : 'Válido'}
                          </span>
                        </div>
                        <h3 className="overview-title">{processName}</h3>
                        <div className="overview-stats">
                          <div className="stat-box">
                            <strong>{processStats.lanes}</strong>
                            <span>Carriles</span>
                          </div>
                          <div className="stat-box">
                            <strong>{processStats.nodes}</strong>
                            <span>Nodos</span>
                          </div>
                          <div className="stat-box">
                            <strong>{processStats.flows}</strong>
                            <span>Flujos</span>
                          </div>
                        </div>
                      </div>

                      <div className="overview-tips">
                        <span className="field-label">Atajos rápidos</span>
                        <div className="tip-row">
                          <kbd>Doble clic</kbd>
                          <span>Renombrar tarea, carril o pestaña</span>
                        </div>
                        <div className="tip-row">
                          <kbd>▸ Paleta</kbd>
                          <span>Ver tipos de eventos, tareas y compuertas</span>
                        </div>
                        <div className="tip-row">
                          <kbd>Ctrl + Z</kbd>
                          <span>Deshacer último cambio</span>
                        </div>
                        <div className="tip-row">
                          <kbd>+ Carril</kbd>
                          <span>Agregar nueva área o rol al pool</span>
                        </div>
                      </div>

                      <div className="btn-row">
                        <button
                          type="button"
                          className="panel-btn primary"
                          style={{ flex: 1 }}
                          onClick={() => void handleSaveBpmn()}
                        >
                          <Download size={14} />
                          Descargar .bpmn
                        </button>
                        <button
                          type="button"
                          className="panel-btn"
                          style={{ flex: 1 }}
                          onClick={() => void handleExportPng()}
                        >
                          <ImageIcon size={14} />
                          PNG
                        </button>
                      </div>
                      <button
                        type="button"
                        className="panel-btn"
                        style={{ width: '100%' }}
                        onClick={() => setActiveTab('ai')}
                      >
                        <Bot size={14} />
                        Generar o importar con IA / JSON
                      </button>
                    </div>
                  ) : (
                    <>
                      {getOptionsForElement(selected.type).length > 0 ? (
                        <div className="field-group">
                          <span className="field-label">Tipo de elemento (con descripción)</span>
                          <TypeDropdown
                            elementType={selected.type}
                            eventDefinitionType={selected.eventDefinitionType}
                            onSelect={handleReplaceOption}
                          />
                        </div>
                      ) : (
                        <div className="field-group">
                          <span className="field-label">Tipo actual</span>
                          <span className="meta-chip">
                            {TYPE_LABELS_ES[selected.type] || selected.type}
                          </span>
                        </div>
                      )}

                      {selected.type === 'bpmn:SubProcess' && (
                        <div className="field-group">
                          <span className="field-label">Vista del subproceso</span>
                          <button
                            type="button"
                            className="panel-btn primary"
                            style={{ width: '100%' }}
                            onClick={handleToggleSubProcess}
                          >
                            {selected.isExpanded
                              ? 'Colapsar subproceso (+)'
                              : 'Expandir subproceso'}
                          </button>
                        </div>
                      )}

                      {(selected.type === 'bpmn:Participant' || selected.type === 'bpmn:Lane') && (
                        <div className="field-group">
                          <span className="field-label">Carriles / Áreas (sin límite)</span>
                          <div className="btn-row">
                            <button
                              type="button"
                              className="panel-btn primary"
                              style={{ flex: 1 }}
                              onClick={handleAddLaneFromProps}
                            >
                              + Carril abajo
                            </button>
                            <button
                              type="button"
                              className="panel-btn"
                              style={{ flex: 1 }}
                              onClick={() => handleSplitLane(2)}
                            >
                              Dividir en 2
                            </button>
                          </div>
                        </div>
                      )}

                      {!selected.type.endsWith('Flow') && (
                        <div className="field-group">
                          <span className="field-label">Color del elemento</span>
                          <div className="color-row">
                            {ELEMENT_COLORS.map((c) => (
                              <button
                                key={c.label}
                                type="button"
                                className="color-swatch"
                                style={{ backgroundColor: c.fill, borderColor: c.stroke }}
                                title={c.label}
                                onClick={() => handleSetColor(c.fill, c.stroke)}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="field-group">
                        <span className="field-label">ID</span>
                        <span className="meta-chip">{selected.id}</span>
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="prop-name">
                          Nombre
                        </label>
                        <input
                          id="prop-name"
                          className="field-input"
                          value={selected.name}
                          onChange={(e) => handleUpdateProp('name', e.target.value)}
                          placeholder="Ej. Evaluar solicitud"
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="prop-doc">
                          Documentación
                        </label>
                        <textarea
                          id="prop-doc"
                          className="field-textarea"
                          rows={5}
                          value={selected.documentation}
                          onChange={(e) =>
                            handleUpdateProp('documentation', e.target.value)
                          }
                          placeholder="Reglas de negocio, SLA, responsable, entradas/salidas…"
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              {activeTab === 'validate' && (
                <>
                  <p className="helper-note">
                    Reglas estilo Bizagi antes de exportar o presentar el diagrama.
                  </p>
                  {issues.length === 0 ? (
                    <div className="issue-ok">
                      <CheckCircle2 size={18} />
                      <span>
                        Diagrama válido: sin errores ni advertencias estructurales.
                      </span>
                    </div>
                  ) : (
                    issues.map((issue, idx) => (
                      <div
                        key={`${issue.code}-${idx}`}
                        className={`issue-card ${issue.severity}`}
                        onClick={() => handleFocusElement(issue.elementId)}
                      >
                        <strong style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <AlertTriangle size={13} />
                          {issue.severity === 'error' ? 'Error' : 'Advertencia'} •{' '}
                          {issue.code}
                        </strong>
                        <span>{issue.message}</span>
                      </div>
                    ))
                  )}
                </>
              )}

              {activeTab === 'docs' && (
                <>
                  <p className="helper-note">
                    Resumen automático del proceso listo para informes o README.
                  </p>
                  <div className="btn-row">
                    <button
                      className="panel-btn"
                      onClick={() => handleCopy(docMarkdown, 'Markdown')}
                    >
                      <Copy size={13} />
                      Copiar
                    </button>
                    <button className="panel-btn primary" onClick={handleExportMd}>
                      <Download size={13} />
                      Descargar .md
                    </button>
                  </div>
                  <pre className="doc-preview">{docMarkdown}</pre>
                </>
              )}

              {activeTab === 'ai' && (
                <>
                  <div className="field-group">
                    <span className="field-label">
                      Generar diagrama desde JSON (auto-layout)
                    </span>
                    <textarea
                      className="field-textarea mono"
                      rows={11}
                      value={specJson}
                      onChange={(e) => setSpecJson(e.target.value)}
                    />
                    {specError && (
                      <div className="issue-card error" style={{ cursor: 'default' }}>
                        {specError}
                      </div>
                    )}
                    <button
                      className="panel-btn primary"
                      onClick={() => void handleGenerateFromJson()}
                    >
                      <FileCode2 size={14} />
                      Generar y auto-ordenar
                    </button>
                  </div>

                  <div className="field-group" style={{ marginTop: 6 }}>
                    <span className="field-label">Conectar con Agentes IA (MCP)</span>
                    <p className="helper-note">
                      Agrega este bloque a tu configuración MCP para que el agente
                      genere, valide y documente archivos <code>.bpmn</code> directo.
                    </p>
                    <pre className="mcp-card">{MCP_SNIPPET}</pre>
                    <button
                      className="panel-btn"
                      onClick={() => handleCopy(MCP_SNIPPET, 'Config MCP')}
                    >
                      <Copy size={13} />
                      Copiar config MCP
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
      </main>

      <RoomMenuModal
        open={roomModalOpen}
        initialView={roomModalView}
        initialPin={initialPinParam}
        canClose={true}
        authUser={authUser}
        onAuthChange={setAuthUser}
        currentXmlGetter={getCurrentXml}
        currentProcessName={processName}
        onClose={() => setRoomModalOpen(false)}
        onSolo={() => {
          setRoomModalOpen(false);
          notify('Modo solitario activo (autoguardado local)');
        }}
        onNewBlankSolo={() => {
          setRoomModalOpen(false);
          void handleNewBlankDiagram();
        }}
        onEnterRoom={(session, room) => void handleEnterRoom(session, room)}
      />
    </div>
  );
}

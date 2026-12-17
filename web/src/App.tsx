import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Cookie,
  Folder,
  FolderPlus,
  GitBranch,
  Globe,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Search,
  Settings2,
  Share2,
  SlidersHorizontal,
  Sun,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import {
  CodeSnippetModal,
  CollectionRunnerModal,
  CollectionSettingsModal,
  ConfirmDeleteModal,
  CookieJarModal,
  EnvironmentModal,
  ImportExportModal,
  NewCollectionModal,
  NewRequestModal,
  OnlineShareModal,
} from './components/Modals';
import { RequestPane, type StreamEventItem } from './components/RequestPane';
import { ResponsePane } from './components/ResponsePane';
import {
  Button,
  CustomSelect,
  Input,
  ToastContainer,
  type ToastItem,
} from './components/ui';
import { api } from './lib/api';
import { cn, getMethodTextColor } from './lib/utils';
import type {
  CollectionConfig,
  ExecutionResult,
  RequestSpec,
  WorkspacePayload,
} from './types';

function reqKey(r: Pick<RequestSpec, 'collection' | 'id'>): string {
  return `${r.collection}/${r.id}`;
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [activeEnv, setActiveEnv] = useState<string>('local');
  const [openTabs, setOpenTabs] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('teskur-open-tabs') ?? '[]');
      return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [activeTabKey, setActiveTabKey] = useState<string | null>(() => {
    return localStorage.getItem('teskur-active-tab') || null;
  });
  const [drafts, setDrafts] = useState<Record<string, RequestSpec>>({});
  const [dirtyMap, setDirtyMap] = useState<Record<string, boolean>>({});
  const [resultsByKey, setResultsByKey] = useState<Record<string, ExecutionResult>>({});
  const [runtimeVars, setRuntimeVars] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<ExecutionResult[]>([]);
  const [sending, setSending] = useState(false);

  const [sidebarQuery, setSidebarQuery] = useState('');
  const [collapsedCols, setCollapsedCols] = useState<Record<string, boolean>>({});

  // Collapsible & resizable left sidebar (NOT response panel)
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem('teskur-sidebar-open');
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('teskur-sidebar-width'));
    return Number.isFinite(saved) && saved >= 180 && saved <= 480 ? saved : 232;
  });

  // Collapsible & resizable right response panel
  const [responseOpen, setResponseOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem('teskur-response-open');
    if (saved !== null) return saved === 'true';
    return true;
  });
  const [responseWidth, setResponseWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('teskur-response-width'));
    return Number.isFinite(saved) && saved >= 260 && saved <= 760 ? saved : 460;
  });
  const [responseHeight, setResponseHeight] = useState<number>(() => {
    const saved = Number(localStorage.getItem('teskur-response-height'));
    return Number.isFinite(saved) && saved >= 180 && saved <= 650 ? saved : 300;
  });
  const [responsePosition, setResponsePosition] = useState<'right' | 'bottom'>(() => {
    const saved = localStorage.getItem('teskur-response-position');
    return saved === 'bottom' ? 'bottom' : 'right';
  });
  const [mobilePane, setMobilePane] = useState<'request' | 'response'>('request');

  const mainSplitRef = useRef<HTMLDivElement>(null);
  const draggingSidebar = useRef(false);
  const draggingResponse = useRef(false);

  // Modals, toasts & theme
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('teskur-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newRequestCol, setNewRequestCol] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'request' | 'collection';
    title: string;
    subtitle: string;
    req?: RequestSpec;
  } | null>(null);
  const [editingCollection, setEditingCollection] = useState<CollectionConfig | null>(null);
  const [runningCollection, setRunningCollection] = useState<CollectionConfig | null>(null);
  const [snippetModalOpen, setSnippetModalOpen] = useState(false);
  const [cookieModalOpen, setCookieModalOpen] = useState(false);
  const [cookieCount, setCookieCount] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Live WS/SSE streams
  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamMessages, setStreamMessages] = useState<StreamEventItem[]>([]);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('teskur-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('teskur-sidebar-open', String(sidebarOpen));
  }, [sidebarOpen]);

  useEffect(() => {
    localStorage.setItem('teskur-sidebar-width', String(sidebarWidth));
  }, [sidebarWidth]);

  useEffect(() => {
    localStorage.setItem('teskur-response-open', String(responseOpen));
  }, [responseOpen]);

  useEffect(() => {
    localStorage.setItem('teskur-response-width', String(responseWidth));
  }, [responseWidth]);

  useEffect(() => {
    localStorage.setItem('teskur-response-height', String(responseHeight));
  }, [responseHeight]);

  useEffect(() => {
    localStorage.setItem('teskur-response-position', responsePosition);
  }, [responsePosition]);

  useEffect(() => {
    localStorage.setItem('teskur-open-tabs', JSON.stringify(openTabs));
  }, [openTabs]);

  useEffect(() => {
    if (activeTabKey) {
      localStorage.setItem('teskur-active-tab', activeTabKey);
    } else {
      localStorage.removeItem('teskur-active-tab');
    }
  }, [activeTabKey]);

  useEffect(() => {
    api
      .getCookies(activeEnv)
      .then((res) => setCookieCount(res.cookies.length))
      .catch(() => {});
  }, [activeEnv]);

  const refreshWorkspace = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.getWorkspace();
      setWorkspace(data);
      setActiveEnv((prev) =>
        data.environments.some((e) => e.name === prev)
          ? prev
          : data.config.defaultEnvironment || data.environments[0]?.name || 'local',
      );
      if (data.requests.length > 0) {
        const validKeys = new Set(data.requests.map(reqKey));
        setOpenTabs((tabs) => {
          const validExisting = tabs.filter((t) => validKeys.has(t));
          if (validExisting.length > 0) {
            setActiveTabKey((curr) =>
              curr && validExisting.includes(curr) ? curr : validExisting[0],
            );
            return validExisting;
          }
          const firstKey = reqKey(data.requests[0]);
          setActiveTabKey(firstKey);
          return [firstKey];
        });
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    const res = await api.getHistory(undefined, 60);
    setHistory(res.items);
  }, []);

  useEffect(() => {
    void refreshWorkspace();
    void refreshHistory();

    const es = new EventSource('/api/workspace/events');
    es.addEventListener('workspace-changed', () => {
      void refreshWorkspace();
    });
    return () => es.close();
  }, [refreshWorkspace, refreshHistory]);

  const activeRequest: RequestSpec | null = useMemo(() => {
    if (!activeTabKey || !workspace) return null;
    if (drafts[activeTabKey]) return drafts[activeTabKey];
    return workspace.requests.find((r) => reqKey(r) === activeTabKey) ?? null;
  }, [activeTabKey, drafts, workspace]);

  const activeEnvVars = useMemo(() => {
    const env = workspace?.environments.find((e) => e.name === activeEnv);
    return { ...(env?.merged ?? {}), ...runtimeVars };
  }, [workspace, activeEnv, runtimeVars]);

  const selectRequest = useCallback((req: RequestSpec) => {
    const key = reqKey(req);
    setOpenTabs((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setActiveTabKey(key);
    // Auto-close overlay drawer on narrow mobile screens after picking endpoint
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  const closeTab = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenTabs((prev) => {
      const idx = prev.indexOf(key);
      const next = prev.filter((k) => k !== key);
      if (activeTabKey === key) {
        const fallback = next[Math.min(idx, next.length - 1)] ?? null;
        setActiveTabKey(fallback);
      }
      return next;
    });
  };

  const closeOtherTabs = () => {
    if (!activeTabKey) return;
    setOpenTabs([activeTabKey]);
  };

  const handleRequestChange = (next: RequestSpec) => {
    if (!activeTabKey) return;
    setDrafts((prev) => ({ ...prev, [activeTabKey]: next }));
    setDirtyMap((prev) => ({ ...prev, [activeTabKey]: true }));
  };

  const handleSave = useCallback(async () => {
    if (!activeRequest || !activeTabKey) return;
    const saved = await api.saveRequest(activeRequest);
    const savedKey = reqKey(saved);
    setDirtyMap((prev) => ({ ...prev, [activeTabKey]: false, [savedKey]: false }));
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[activeTabKey];
      copy[savedKey] = saved;
      return copy;
    });
    await refreshWorkspace();
    notify(`Saved ${saved.collection}/${saved.id}.yaml`, 'success');
  }, [activeRequest, activeTabKey, refreshWorkspace, notify]);

  const handleSend = useCallback(async () => {
    if (!activeRequest || !activeTabKey) return;
    setSending(true);
    try {
      const { result, runtimeVars: nextRuntime, cookieCount: nextCookies } = await api.runRequest(
        activeRequest,
        activeEnv,
        runtimeVars,
      );
      setRuntimeVars(nextRuntime);
      if (typeof nextCookies === 'number') setCookieCount(nextCookies);
      setResultsByKey((prev) => ({ ...prev, [activeTabKey]: result }));
      setResponseOpen(true);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobilePane('response');
      }
      void refreshHistory();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSending(false);
    }
  }, [activeRequest, activeTabKey, activeEnv, runtimeVars, refreshHistory, notify]);

  const disconnectStream = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
    sseRef.current?.close();
    sseRef.current = null;
    setStreamConnected(false);
  }, []);

  const connectStream = useCallback(() => {
    if (!activeRequest) return;
    disconnectStream();
    setStreamMessages([]);

    const pushMsg = (direction: StreamEventItem['direction'], payload: string) => {
      setStreamMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          direction,
          payload,
          at: new Date().toISOString(),
        },
      ]);
    };

    if (activeRequest.protocol === 'websocket') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws-proxy?target=${encodeURIComponent(activeRequest.url)}&env=${encodeURIComponent(activeEnv)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => setStreamConnected(true);
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'system') pushMsg('system', `${data.event} ${data.url ?? ''}`);
          else if (data.type === 'error') pushMsg('system', `Error: ${data.message}`);
          else pushMsg('in', data.payload ?? ev.data);
        } catch {
          pushMsg('in', String(ev.data));
        }
      };
      ws.onclose = () => {
        setStreamConnected(false);
        pushMsg('system', 'WebSocket disconnected');
      };
    } else if (activeRequest.protocol === 'sse') {
      const sseUrl = `/api/sse-proxy?url=${encodeURIComponent(activeRequest.url)}&env=${encodeURIComponent(activeEnv)}`;
      const es = new EventSource(sseUrl);
      sseRef.current = es;
      setStreamConnected(true);
      pushMsg('system', `Subscribed to SSE stream: ${activeRequest.url}`);

      es.onmessage = (ev) => {
        pushMsg('in', ev.data);
      };
      es.onerror = () => {
        pushMsg('system', 'SSE stream closed or errored');
        setStreamConnected(false);
        es.close();
      };
    }
  }, [activeRequest, activeEnv, disconnectStream]);

  const sendWsMessage = (payload: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(payload);
      setStreamMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          direction: 'out',
          payload,
          at: new Date().toISOString(),
        },
      ]);
    }
  };

  // Global keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+S, Cmd/Ctrl+Enter, Cmd/Ctrl+B, Cmd/Ctrl+J)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setResponseOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSend();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleSend]);

  // Drag resizing for Sidebar and Response panel
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (draggingSidebar.current) {
        const nextWidth = Math.min(480, Math.max(180, e.clientX));
        setSidebarWidth(nextWidth);
      } else if (draggingResponse.current && mainSplitRef.current) {
        const rect = mainSplitRef.current.getBoundingClientRect();
        if (responsePosition === 'bottom') {
          const maxH = Math.max(240, Math.floor(rect.height * 0.72));
          const nextH = Math.min(maxH, Math.max(180, rect.bottom - e.clientY));
          setResponseHeight(nextH);
        } else {
          const maxResp = Math.max(340, Math.floor(rect.width * 0.65));
          const nextResp = Math.min(maxResp, Math.max(260, rect.right - e.clientX));
          setResponseWidth(nextResp);
        }
      }
    };
    const onUp = () => {
      draggingSidebar.current = false;
      draggingResponse.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [responsePosition]);

  const filteredRequests = useMemo(() => {
    if (!workspace) return [];
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return workspace.requests;
    return workspace.requests.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.url.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q),
    );
  }, [workspace, sidebarQuery]);

  if (!workspace) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] p-6 text-center">
        {loadError ? (
          <>
            <div className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              Failed to load workspace
            </div>
            <p className="max-w-md font-mono text-xs text-[var(--text-muted)]">{loadError}</p>
            <Button variant="primary" size="sm" onClick={() => void refreshWorkspace()}>
              Retry
            </Button>
          </>
        ) : (
          <div className="text-xs text-[var(--text-muted)]">Loading teskur workspace...</div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Global Toolbar */}
      <header className="flex h-13 sm:h-14 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:px-4">
        {/* Left: Product & Project */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="/logo.png"
              alt="Teskur logo"
              className="h-7 w-7 rounded-[7px] object-contain shrink-0"
            />
            <span className="text-base sm:text-[17px] leading-6 font-bold tracking-[-0.025em] text-[var(--text-primary)]">
              Teskur
            </span>
          </div>

          {workspace.config.name &&
            workspace.config.name.trim().toLowerCase() !== 'teskur' && (
              <>
                <span className="hidden sm:inline text-sm text-[var(--text-muted)]">/</span>
                <span className="hidden sm:inline truncate max-w-[140px] text-xs font-medium text-[var(--text-secondary)]">
                  {workspace.config.name}
                </span>
              </>
            )}

          <span
            className="hidden xl:inline-flex items-center gap-[5px] rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-[7px] py-[2px] text-[11px] font-medium text-[var(--text-secondary)] shrink-0"
            title="Live .teskur/ YAML sync active"
          >
            <GitBranch className="h-[13px] w-[13px]" />
            Git-first
          </span>
        </div>

        {/* Center: Command Search */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="hidden md:flex h-[34px] w-[220px] lg:w-[284px] items-center justify-between rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-[9px] text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors shrink-0"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
            <span className="truncate">Jump to endpoint or command…</span>
          </span>
          <kbd className="rounded-[4px] bg-[var(--bg-surface)] px-[7px] py-[2px] font-sans text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
            ⌘K
          </kbd>
        </button>

        {/* Right: Global Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPaletteOpen(true)}
            title="Search endpoints (Cmd/Ctrl+K)"
            className="md:hidden w-[34px] px-0"
          >
            <Search className="h-4 w-4 text-[var(--text-secondary)]" />
          </Button>

          {/* Environment Selector */}
          <div className="flex h-[34px] items-center gap-1.5 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-[9px] pr-1">
            <Globe className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
            <CustomSelect
              compact
              value={activeEnv}
              onChange={(env) => {
                setActiveEnv(env);
                notify(`Switched environment to "${env}"`, 'info');
              }}
              options={workspace.environments.map((e) => ({
                value: e.name,
                label: e.name,
                colorClass: 'font-mono font-medium',
              }))}
              className="w-[78px] sm:w-[92px] [&_button]:border-none [&_button]:bg-transparent [&_button]:hover:bg-transparent [&_button]:px-0.5 [&_button]:h-7"
            />
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEnvModalOpen(true)}
            title="Manage Environments & Secrets"
            className="w-[34px] px-0"
          >
            <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            title="Import / Export"
            className="w-[34px] lg:w-auto px-0 lg:px-[10px]"
          >
            <Upload className="h-4 w-4 text-[var(--text-secondary)]" />
            <span className="hidden lg:inline">Import / Export</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShareModalOpen(true)}
            title="Share Online"
            className={cn(
              'w-[34px] sm:w-auto px-0 sm:px-[10px]',
              workspace.serverInfo?.shareMode &&
                'border-[#087957]/35 dark:border-[#75DBB0]/35 bg-[#E3F3EB] dark:bg-[#1F3833] text-[#087957] dark:text-[#75DBB0]',
            )}
          >
            {workspace.serverInfo?.shareMode ? (
              <span className="h-2 w-2 rounded-full bg-[var(--text-ready)] animate-pulse" />
            ) : (
              <Share2 className="h-4 w-4 text-[var(--text-secondary)]" />
            )}
            <span className="hidden sm:inline">
              {workspace.serverInfo?.isRemoteViewer
                ? `Remote (${workspace.serverInfo.shareAccessMode ?? 'readonly'})`
                : workspace.serverInfo?.shareMode
                  ? 'Live Online'
                  : 'Share Online'}
            </span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDarkMode((v) => !v)}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="h-8 w-8 px-0"
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-[var(--text-secondary)]" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--text-secondary)]" />
            )}
          </Button>
        </div>
      </header>

      {/* Main Workspace Row */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Mobile/Tablet Backdrop when Sidebar Drawer is open */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 top-13 sm:top-14 z-30 bg-[#151827]/40 dark:bg-black/60 backdrop-blur-[1px] lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Collapsible & Resizable Endpoint Explorer Sidebar */}
        {sidebarOpen && (
          <>
            <aside
              style={{ width: `${sidebarWidth}px` }}
              className={cn(
                'flex shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-3.5 gap-3',
                // Responsive: overlay drawer on < lg, inline resizable sidebar on lg+
                'fixed inset-y-0 top-13 sm:top-14 bottom-8 left-0 z-40 max-w-[85vw] shadow-2xl lg:static lg:inset-auto lg:z-auto lg:shadow-none',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.1018em] text-[var(--text-secondary)]">
                  ENDPOINTS
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setNewRequestCol(workspace.collections[0]?.id || 'core')}
                    title="New Endpoint"
                    className="h-7 w-7 px-0"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setNewCollectionOpen(true)}
                    title="New Collection"
                    className="h-7 w-7 px-0"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  </Button>
                  <button
                    onClick={() => setSidebarOpen(false)}
                    title="Hide Endpoints Sidebar (Cmd/Ctrl+B)"
                    className="group flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-all"
                  >
                    <PanelLeftClose className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <Input
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.target.value)}
                  placeholder="Filter endpoints…"
                  className="pl-8 bg-[var(--bg-surface)]"
                />
              </div>

              <div className="flex-1 overflow-y-auto pt-1 space-y-1 -mx-1 px-1">
                {workspace.collections.map((col) => {
                  const colRequests = filteredRequests.filter((r) => r.collection === col.id);
                  const collapsed = collapsedCols[col.id];
                  return (
                    <div key={col.id} className="space-y-1">
                      <div className="group flex h-8 items-center justify-between rounded-[6px] px-[5px] hover:bg-[var(--bg-hover)]/60 transition-colors">
                        <button
                          onClick={() =>
                            setCollapsedCols((prev) => ({ ...prev, [col.id]: !prev[col.id] }))
                          }
                          className="flex flex-1 items-center gap-[7px] text-left text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer min-w-0"
                        >
                          {collapsed ? (
                            <ChevronRight className="h-[13px] w-[13px] shrink-0 text-[var(--text-secondary)]" />
                          ) : (
                            <ChevronDown className="h-[13px] w-[13px] shrink-0 text-[var(--text-secondary)]" />
                          )}
                          <Folder className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                          <span className="truncate flex-1">{col.name}</span>
                          <span className="font-mono text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                            {colRequests.length}
                          </span>
                        </button>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity pl-1">
                          <button
                            onClick={() => setRunningCollection(col)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                            title="Run all requests in collection"
                          >
                            <Play className="h-3 w-3 fill-current" />
                          </button>
                          <button
                            onClick={() => setNewRequestCol(col.id)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Add request to collection"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setEditingCollection(col)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Collection Auth & 401 Hook"
                          >
                            <Settings2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {!collapsed && (
                        <div className="space-y-1">
                          {colRequests.map((req) => {
                            const key = reqKey(req);
                            const active = activeTabKey === key;
                            return (
                              <div
                                key={key}
                                onClick={() => selectRequest(req)}
                                className={cn(
                                  'group flex h-[38px] items-center justify-between gap-2 rounded-[6px] px-3 text-[13px] cursor-pointer transition-colors',
                                  active
                                    ? 'bg-[var(--bg-selected)] text-[var(--text-primary)] font-semibold'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--text-primary)]',
                                )}
                              >
                                <div className="flex items-center gap-[9px] min-w-0">
                                  <span
                                    className={cn(
                                      'shrink-0 font-mono text-[11px] font-medium uppercase',
                                      getMethodTextColor(req.method, req.protocol),
                                    )}
                                  >
                                    {req.protocol === 'http'
                                      ? req.method
                                      : req.protocol.toUpperCase()}
                                  </span>
                                  <span
                                    className={cn(
                                      'truncate',
                                      req.meta?.status === 'deprecated' && 'line-through opacity-60',
                                    )}
                                  >
                                    {req.name}
                                  </span>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget({
                                      kind: 'request',
                                      title: req.name,
                                      subtitle: `${req.collection}/${req.id}.yaml`,
                                      req,
                                    });
                                  }}
                                  className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                                  title="Delete request"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Desktop Sidebar Horizontal Resize Handle */}
            <div
              onMouseDown={() => {
                draggingSidebar.current = true;
              }}
              title="Drag to resize sidebar"
              className="hidden lg:flex w-1 shrink-0 cursor-col-resize items-center justify-center bg-transparent hover:bg-[var(--accent)]/35 active:bg-[var(--accent)]/50 transition-colors -ml-[2px] z-10"
            />
          </>
        )}

        {/* Request Workspace + Response Panel (Customizable Right/Bottom on lg+, clean segmented focus on < lg) */}
        <div
          ref={mainSplitRef}
          className={cn(
            'flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden',
            responsePosition === 'bottom' ? 'lg:flex-col' : 'lg:flex-row',
          )}
        >
          {/* Mobile / Tablet Pane Switcher (< 1024px) */}
          {responseOpen && (
            <div className="flex lg:hidden items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-1.5 shrink-0">
              <div className="flex items-center gap-2">
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    title="Show Endpoints Sidebar (Cmd/Ctrl+B)"
                    className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="inline-flex rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMobilePane('request')}
                    className={cn(
                      'rounded-[5px] px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                      mobilePane === 'request'
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePane('response')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                      mobilePane === 'response'
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span>Response</span>
                    {activeTabKey && resultsByKey[activeTabKey] && (
                      <span className="font-mono text-[10px] opacity-85 tabular-nums">
                        {resultsByKey[activeTabKey].response.status}
                      </span>
                    )}
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResponseOpen(false);
                  setMobilePane('request');
                }}
                className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Hide Response
              </button>
            </div>
          )}

          {/* Center: Request Workspace */}
          <main
            className={cn(
              'flex-1 flex-col min-w-0 min-h-0',
              responseOpen && mobilePane === 'response' ? 'hidden lg:flex' : 'flex',
            )}
          >
            {/* Open Requests Tab Strip (48px height, matching Figma) */}
            <div className="flex h-12 shrink-0 items-end gap-[3px] overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] pl-3 pr-3">
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  title="Show Endpoints Sidebar (Cmd/Ctrl+B)"
                  className={cn(
                    'group mb-1.5 mr-1.5 flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-all',
                    responseOpen && 'hidden lg:flex',
                  )}
                >
                  <PanelLeftOpen className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  <span className="hidden sm:inline">Endpoints</span>
                </button>
              )}
              {openTabs.map((key) => {
                const req = drafts[key] ?? workspace.requests.find((r) => reqKey(r) === key);
                if (!req) return null;
                const active = activeTabKey === key;
                return (
                  <div
                    key={key}
                    onClick={() => setActiveTabKey(key)}
                    onMouseDown={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        closeTab(key, e);
                      }
                    }}
                    className={cn(
                      'group flex h-[37px] min-w-[140px] max-w-[205px] items-center gap-[9px] rounded-t-[7px] border-x border-t px-[11px] text-xs cursor-pointer transition-colors shrink-0',
                      active
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold -mb-px pb-[1px]'
                        : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span
                      className={cn(
                        'font-mono text-[10px] font-medium uppercase shrink-0',
                        getMethodTextColor(req.method, req.protocol),
                      )}
                    >
                      {req.protocol === 'http' ? req.method : req.protocol.toUpperCase()}
                    </span>
                    <span className="truncate flex-1">{req.name}</span>
                    {dirtyMap[key] && (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                    )}
                    <button
                      onClick={(e) => closeTab(key, e)}
                      className="rounded p-0.5 opacity-60 hover:bg-[var(--bg-muted)] hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
              <button
                onClick={() => setNewRequestCol(workspace.collections[0]?.id || 'core')}
                title="New Request"
                className="mb-1 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[7px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>

              {openTabs.length > 1 && activeTabKey && (
                <button
                  onClick={closeOtherTabs}
                  title="Close other tabs"
                  className="mb-1.5 hidden sm:flex h-7 shrink-0 items-center rounded-[6px] px-2 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Close others
                </button>
              )}

              {!responseOpen && (
                <button
                  onClick={() => setResponseOpen(true)}
                  title="Show Response Panel (Cmd/Ctrl+J)"
                  className="ml-auto mb-1.5 flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-colors"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>Show Response</span>
                </button>
              )}
            </div>

            {activeRequest ? (
              <div className="flex-1 min-h-0 overflow-hidden">
                <RequestPane
                  request={activeRequest}
                  activeEnv={activeEnv}
                  envVars={activeEnvVars}
                  sending={sending}
                  dirty={Boolean(activeTabKey && dirtyMap[activeTabKey])}
                  streamConnected={streamConnected}
                  streamMessages={streamMessages}
                  lastResponse={activeTabKey ? resultsByKey[activeTabKey] ?? null : null}
                  onChange={handleRequestChange}
                  onSend={() => void handleSend()}
                  onSave={() => void handleSave()}
                  onConnectStream={connectStream}
                  onDisconnectStream={disconnectStream}
                  onSendWsMessage={sendWsMessage}
                  onOpenCodeSnippet={() => setSnippetModalOpen(true)}
                  onNotify={notify}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center p-8 bg-[var(--bg-surface)]">
                <div className="flex h-12 w-12 items-center justify-center rounded-[11px] bg-[var(--bg-selected)]">
                  <Terminal className="h-6 w-6 text-[var(--accent)]" />
                </div>
                <div className="text-base font-semibold">No endpoint selected</div>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">
                  Pick an endpoint from the explorer, press{' '}
                  <kbd className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px]">
                    ⌘K
                  </kbd>
                  , or create a new request.
                </p>
                <Button
                  variant="primary"
                  onClick={() => setNewRequestCol(workspace.collections[0]?.id || 'core')}
                >
                  <Plus className="h-3.5 w-3.5" /> New Request
                </Button>
              </div>
            )}
          </main>

          {responseOpen && (
            <>
              {/* Desktop Request <-> Response Resize Handle (Right or Bottom mode) */}
              {responsePosition === 'bottom' ? (
                <div
                  onMouseDown={() => {
                    draggingResponse.current = true;
                  }}
                  title="Drag to resize Response panel height"
                  className="hidden lg:flex h-1.5 shrink-0 cursor-row-resize items-center justify-center border-t border-[var(--border-secondary)] bg-[var(--bg-chrome)] hover:bg-[var(--accent)]/25 active:bg-[var(--accent)]/40 transition-colors z-10"
                >
                  <span className="h-0.5 w-10 rounded-full bg-[var(--border-strong)]" />
                </div>
              ) : (
                <div
                  onMouseDown={() => {
                    draggingResponse.current = true;
                  }}
                  title="Drag to resize Response panel width"
                  className="hidden lg:flex w-1 shrink-0 cursor-col-resize items-center justify-center bg-transparent hover:bg-[var(--accent)]/35 active:bg-[var(--accent)]/50 transition-colors -mr-[2px] z-10"
                />
              )}

              {/* Collapsible & Resizable Response Panel */}
              <section
                style={{
                  ['--resp-w' as string]: `${responseWidth}px`,
                  ['--resp-h' as string]: `${responseHeight}px`,
                }}
                className={cn(
                  'shrink-0 min-h-0 flex-1 lg:flex-none overflow-hidden',
                  responsePosition === 'bottom'
                    ? 'w-full lg:h-[var(--resp-h)]'
                    : 'w-full lg:w-[var(--resp-w)] lg:h-full lg:border-l border-[var(--border-secondary)]',
                  mobilePane === 'request' ? 'hidden lg:block' : 'block',
                )}
              >
                <ResponsePane
                  result={activeTabKey ? resultsByKey[activeTabKey] ?? null : null}
                  history={history}
                  onRefreshHistory={refreshHistory}
                  layoutPosition={responsePosition}
                  onToggleLayout={() =>
                    setResponsePosition((p) => (p === 'right' ? 'bottom' : 'right'))
                  }
                  onClose={() => {
                    setResponseOpen(false);
                    setMobilePane('request');
                  }}
                />
              </section>
            </>
          )}
        </div>
      </div>

      {/* Bottom Workspace Status Bar (32px height, matching Figma) */}
      <footer className="flex h-8 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-[15px] text-[11px]">
        <div className="flex items-center gap-[7px] text-[var(--text-secondary)]">
          <GitBranch className="h-[14px] w-[14px]" />
          <span className="font-medium">Git-first workspace</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCookieModalOpen(true)}
            title="Inspect or clear session cookies"
            className="inline-flex items-center gap-1.5 rounded-[5px] px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <Cookie className="h-3.5 w-3.5" />
            <span>Cookies</span>
            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              ({cookieCount})
            </span>
          </button>

          <div className="flex items-center gap-[7px]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-ready)]" />
            <span className="text-[var(--text-secondary)]">Environment:</span>
            <span className="font-mono font-medium text-[var(--text-primary)]">{activeEnv}</span>
          </div>
        </div>
      </footer>

      {/* Modals & Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        requests={workspace.requests}
        environments={workspace.environments.map((e) => e.name)}
        activeEnv={activeEnv}
        onSelectRequest={selectRequest}
        onSelectEnv={(env) => {
          setActiveEnv(env);
          notify(`Switched environment to "${env}"`, 'info');
        }}
        onNewRequest={() => setNewRequestCol(workspace.collections[0]?.id || 'core')}
        onOpenImportExport={() => setImportModalOpen(true)}
        onToggleTheme={() => setDarkMode((v) => !v)}
        darkMode={darkMode}
      />

      <NewCollectionModal
        open={newCollectionOpen}
        onClose={() => setNewCollectionOpen(false)}
        onCreated={async (col) => {
          await refreshWorkspace();
          notify(`Created collection "${col.name}"`, 'success');
        }}
      />

      <NewRequestModal
        open={newRequestCol !== null}
        onClose={() => setNewRequestCol(null)}
        collections={workspace.collections}
        defaultCollection={newRequestCol ?? workspace.collections[0]?.id ?? 'core'}
        onCreated={async (created) => {
          await refreshWorkspace();
          selectRequest(created);
          notify(`Created "${created.name}"`, 'success');
        }}
      />

      <ConfirmDeleteModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.kind === 'request' && deleteTarget.req) {
            const r = deleteTarget.req;
            await api.deleteRequest(r.collection, r.id);
            const key = reqKey(r);
            setOpenTabs((prev) => prev.filter((k) => k !== key));
            if (activeTabKey === key) setActiveTabKey(null);
            await refreshWorkspace();
            notify(`Deleted "${r.name}"`, 'info');
          }
        }}
      />

      <EnvironmentModal
        open={envModalOpen}
        onClose={() => setEnvModalOpen(false)}
        environments={workspace.environments}
        activeEnv={activeEnv}
        onSaved={async () => {
          await refreshWorkspace();
          notify('Environment variables saved', 'success');
        }}
      />

      <ImportExportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        activeCollection={activeRequest?.collection ?? workspace.collections[0]?.id ?? 'core'}
        activeEnv={activeEnv}
        onImported={async (created) => {
          await refreshWorkspace();
          if (created) selectRequest(created);
          notify('Import completed', 'success');
        }}
      />

      <CollectionSettingsModal
        open={Boolean(editingCollection)}
        onClose={() => setEditingCollection(null)}
        collection={editingCollection}
        requests={workspace.requests}
        onSaved={async () => {
          await refreshWorkspace();
          notify('Collection settings saved', 'success');
        }}
      />

      <OnlineShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        onStatusChanged={refreshWorkspace}
        onNotify={notify}
      />

      <CodeSnippetModal
        open={snippetModalOpen}
        onClose={() => setSnippetModalOpen(false)}
        request={activeRequest}
        activeEnv={activeEnv}
        onNotify={notify}
      />

      <CookieJarModal
        open={cookieModalOpen}
        onClose={() => setCookieModalOpen(false)}
        activeEnv={activeEnv}
        onUpdated={setCookieCount}
        onNotify={notify}
      />

      <CollectionRunnerModal
        open={Boolean(runningCollection)}
        onClose={() => setRunningCollection(null)}
        collection={runningCollection}
        requests={workspace.requests}
        activeEnv={activeEnv}
        runtimeVars={runtimeVars}
        onStepResult={(key, result, nextRuntime, nextCookieCount) => {
          setResultsByKey((prev) => ({ ...prev, [key]: result }));
          setRuntimeVars(nextRuntime);
          if (typeof nextCookieCount === 'number') setCookieCount(nextCookieCount);
          void refreshHistory();
        }}
        onInspectRequest={(req) => {
          selectRequest(req);
          setResponseOpen(true);
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setMobilePane('response');
          }
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

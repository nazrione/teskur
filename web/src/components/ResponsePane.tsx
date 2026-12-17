import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  GitCompare,
  History,
  Maximize2,
  PanelBottom,
  PanelBottomClose,
  PanelRight,
  PanelRightClose,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatBytes, getStatusColor } from '../lib/utils';
import type { ExecutionResult, ResponseDiffResult } from '../types';
import { JsonViewer } from './JsonViewer';
import { Button, CustomSelect, Modal } from './ui';

export function ResponsePane({
  result,
  history,
  onRefreshHistory,
  onClose,
  layoutPosition = 'right',
  onToggleLayout,
}: {
  result: ExecutionResult | null;
  history: ExecutionResult[];
  onRefreshHistory: () => Promise<void>;
  onClose?: () => void;
  layoutPosition?: 'right' | 'bottom';
  onToggleLayout?: () => void;
}) {
  const [tab, setTab] = useState<'pretty' | 'raw' | 'headers' | 'cookies' | 'assertions' | 'diff'>(
    'pretty',
  );
  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const [diff, setDiff] = useState<ResponseDiffResult | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [expandedBodyOpen, setExpandedBodyOpen] = useState(false);

  useEffect(() => {
    if (history.length >= 2 && (!leftId || !rightId)) {
      setRightId(history[0].id);
      setLeftId(history[1].id);
    } else if (history.length === 1 && !rightId) {
      setRightId(history[0].id);
      setLeftId(history[0].id);
    }
  }, [history, leftId, rightId]);

  const handleComputeDiff = async () => {
    if (!leftId || !rightId) return;
    setDiffError(null);
    try {
      const res = await api.diffRuns(leftId, rightId);
      setDiff(res);
    } catch (err) {
      setDiffError((err as Error).message);
    }
  };

  const handleSwapRuns = () => {
    setLeftId(rightId);
    setRightId(leftId);
  };

  const passedCount = result?.assertions.filter((a) => a.passed).length ?? 0;
  const totalCount = result?.assertions.length ?? 0;
  const showingDiff = tab === 'diff';

  const historyOptions = history.map((h) => ({
    value: h.id,
    label: `[${h.environment}] ${h.requestName} · ${h.response.status} (${new Date(h.timestamp).toLocaleTimeString()})`,
  }));

  return (
    <div className="@container flex h-full flex-col bg-[var(--bg-response)] min-w-0">
      {/* Response Top Bar — never wraps awkwardly even at 260px */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
            Response
          </span>
          {!result && (
            <span className="rounded-[4px] bg-[var(--bg-pending)] px-1.5 py-[1px] font-mono text-[10px] font-medium text-[var(--text-secondary)] shrink-0">
              Not sent
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setTab(showingDiff && result ? 'pretty' : 'diff')}
            title={showingDiff && result ? 'Back to Response' : 'Open History & Diff'}
            className={cn(
              'h-7 px-2',
              showingDiff && 'border-[var(--accent)] text-[var(--accent)]',
            )}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden @[360px]:inline">
              {showingDiff && result ? 'Response' : 'Diff'}
            </span>
            <span className="rounded-[4px] bg-[var(--bg-muted)] px-1.5 py-[1px] font-mono text-[10px] font-medium tabular-nums text-[var(--text-secondary)]">
              {history.length}
            </span>
          </Button>

          {result && !showingDiff && (
            <button
              onClick={() => setExpandedBodyOpen(true)}
              title="Expand Response in Modal"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          {onToggleLayout && (
            <button
              onClick={onToggleLayout}
              title={
                layoutPosition === 'right'
                  ? 'Dock Response to Bottom (Postman style)'
                  : 'Dock Response to Side (Default)'
              }
              className="hidden lg:flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] cursor-pointer transition-colors"
            >
              {layoutPosition === 'right' ? (
                <PanelBottom className="h-3.5 w-3.5" />
              ) : (
                <PanelRight className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              title="Hide Response Panel (Cmd/Ctrl+J)"
              className="group flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-all"
            >
              {layoutPosition === 'bottom' ? (
                <PanelBottomClose className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5" />
              ) : (
                <PanelRightClose className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Status & Metrics Strip when a result exists (container-aware, zero overlap) */}
      {result && !showingDiff && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 shrink-0">
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2.5 py-[2px] font-mono text-[11px] font-semibold tabular-nums max-w-full truncate',
              getStatusColor(result.response.status),
            )}
          >
            {result.response.status} {result.response.statusText}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
            {result.response.durationMs}ms
          </span>
          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {formatBytes(result.response.bodySizeBytes)}
          </span>
          <span className="rounded-[4px] bg-[var(--bg-muted)] px-1.5 py-[1px] font-mono text-[10px] text-[var(--text-secondary)]">
            {result.environment}
          </span>
          {result.refreshedAuth && (
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
              <RefreshCw className="h-2.5 w-2.5" /> 401
            </span>
          )}
          {totalCount > 0 && (
            <span
              className={cn(
                'inline-flex items-center rounded-[5px] border px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums',
                passedCount === totalCount
                  ? 'border-[#087957]/25 bg-[#E3F3EB] dark:bg-[#1F3833] text-[#087957] dark:text-[#75DBB0]'
                  : 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
              )}
            >
              {passedCount}/{totalCount}
            </span>
          )}
        </div>
      )}

      {/* Empty State when no response and not viewing diff */}
      {!result && !showingDiff ? (
        <div className="flex flex-1 flex-col items-center justify-center p-5 pb-10 text-center overflow-auto">
          <div
            style={{ boxShadow: 'var(--shadow-card)' }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-selected)] mb-3 shrink-0"
          >
            <Clock className="h-6 w-6 text-[var(--accent)]" />
          </div>
          <div className="text-[14px] leading-5 font-semibold text-[var(--text-primary)]">
            Ready to execute
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1 text-xs text-[var(--text-secondary)] max-w-[240px] leading-relaxed">
            <span>Send with</span>
            <kbd className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-[1px] font-mono text-[10px] font-medium text-[var(--text-primary)]">
              Cmd/Ctrl + Enter
            </kbd>
            <span>to view response.</span>
          </div>
        </div>
      ) : (
        <>
          {/* Response Sub-tabs */}
          <div className="flex items-center gap-3 overflow-x-auto border-b border-[var(--border-secondary)] bg-[var(--bg-chrome)] px-3 h-9 shrink-0">
            {[
              { id: 'pretty', label: 'Pretty', disabled: !result },
              { id: 'raw', label: 'Raw', disabled: !result },
              {
                id: 'headers',
                label: 'Headers',
                count: result ? Object.keys(result.response.headers).length : 0,
                disabled: !result,
              },
              {
                id: 'cookies',
                label: 'Cookies',
                count: result?.response.cookies.length ?? 0,
                disabled: !result,
              },
              {
                id: 'assertions',
                label: 'Tests',
                count: (result?.assertions.length ?? 0) + (result?.extracted.length ?? 0),
                disabled: !result,
              },
              { id: 'diff', label: 'History & Diff', count: history.length, disabled: false },
            ]
              .filter((item) => !item.disabled)
              .map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id as typeof tab)}
                    className={cn(
                      'flex h-full items-center gap-1 border-b-2 px-0.5 text-xs transition-colors cursor-pointer whitespace-nowrap',
                      active
                        ? 'border-[var(--accent)] font-semibold text-[var(--accent)]'
                        : 'border-transparent font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span>{item.label}</span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="rounded-[4px] bg-[var(--bg-muted)] px-1.5 py-[1px] font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          {/* Content */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {result && result.error && tab === 'pretty' && (
              <div className="h-full overflow-auto p-3">
                <div className="rounded-[7px] border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Request Error</span>
                  </div>
                  <pre className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {result.error}
                  </pre>
                </div>
              </div>
            )}

            {result && tab === 'pretty' && !result.error && (
              <JsonViewer text={result.response.body} isJson={result.response.isJson} />
            )}

            {result && tab === 'raw' && (
              <pre className="h-full overflow-auto p-3.5 font-mono text-[12px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {result.response.body}
              </pre>
            )}

            {result && tab === 'headers' && (
              <div className="h-full overflow-auto p-3">
                <div className="rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                  {Object.entries(result.response.headers).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex flex-col @[360px]:grid @[360px]:grid-cols-[minmax(95px,38%)_1fr] gap-0.5 @[360px]:gap-2.5 px-3 py-2 text-[11px] font-mono"
                    >
                      <span className="font-semibold @[360px]:font-medium text-[var(--text-secondary)] truncate min-w-0">
                        {k}
                      </span>
                      <span className="text-[var(--text-primary)] break-all min-w-0 [overflow-wrap:anywhere]">
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result && tab === 'cookies' && (
              <div className="h-full overflow-auto p-3">
                {result.response.cookies.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)] py-8 text-center">
                    No cookies returned in Set-Cookie headers.
                  </div>
                ) : (
                  <div className="rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                    {result.response.cookies.map((c, i) => (
                      <div
                        key={i}
                        className="flex flex-col @[360px]:grid @[360px]:grid-cols-[minmax(80px,30%)_1fr_auto] gap-1 @[360px]:gap-2 px-3 py-2 text-[11px] font-mono"
                      >
                        <span className="font-semibold truncate min-w-0">{c.name}</span>
                        <span className="break-all text-[var(--text-secondary)] min-w-0 [overflow-wrap:anywhere]">
                          {c.value}
                        </span>
                        {(c.httpOnly || c.secure) && (
                          <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                            {c.httpOnly ? 'HttpOnly ' : ''}
                            {c.secure ? 'Secure' : ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {result && tab === 'assertions' && (
              <div className="h-full overflow-auto p-3 space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold">Assertions</div>
                  {result.assertions.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)]">No assertions configured.</div>
                  ) : (
                    result.assertions.map((a, i) => (
                      <div
                        key={i}
                        className={cn(
                          'flex items-start gap-2 rounded-[7px] border px-3 py-2 text-xs',
                          a.passed
                            ? 'border-[#087957]/25 bg-[#E3F3EB] dark:bg-[#1F3833] text-[#087957] dark:text-[#75DBB0]'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                        )}
                      >
                        {a.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        )}
                        <span className="break-words min-w-0 [overflow-wrap:anywhere]">
                          {a.message}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold">Extracted Chained Variables</div>
                  {result.extracted.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)]">No variables extracted.</div>
                  ) : (
                    <div className="rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                      {result.extracted.map((ex, i) => (
                        <div
                          key={i}
                          className="flex flex-col @[340px]:flex-row @[340px]:items-center justify-between gap-1 px-3 py-2 font-mono text-[11px]"
                        >
                          <span className="text-[var(--accent)] shrink-0">{`{{${ex.var}}}`}</span>
                          <span className="break-all @[340px]:truncate text-[var(--text-secondary)] min-w-0">
                            {ex.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'diff' && (
              <div className="h-full overflow-auto p-3 space-y-3">
                {/* Compact, container-aware Diff Picker */}
                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-2">
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Baseline (Left)
                    </div>
                    <CustomSelect
                      compact
                      value={leftId}
                      onChange={setLeftId}
                      placeholder="Select baseline run..."
                      className="w-full min-w-0"
                      options={historyOptions}
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Compare (Right)
                      </span>
                      <button
                        type="button"
                        onClick={handleSwapRuns}
                        title="Swap Baseline and Compare"
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <ArrowLeftRight className="h-2.5 w-2.5" /> Swap
                      </button>
                    </div>
                    <CustomSelect
                      compact
                      value={rightId}
                      onChange={setRightId}
                      placeholder="Select comparison run..."
                      className="w-full min-w-0"
                      options={historyOptions}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={handleComputeDiff}
                      disabled={!leftId || !rightId}
                      className="flex-1 min-w-[100px]"
                    >
                      <GitCompare className="h-3.5 w-3.5" /> Compare
                    </Button>
                    <Button variant="secondary" size="xs" onClick={onRefreshHistory}>
                      <RefreshCw className="h-3 w-3" />
                    </Button>
                    {diff && (
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => setDiffModalOpen(true)}
                        title="Open Full Side-by-Side Diff"
                      >
                        <Maximize2 className="h-3 w-3" />
                        <span className="hidden @[340px]:inline">Side-by-Side</span>
                      </Button>
                    )}
                  </div>
                </div>

                {diffError && (
                  <div className="rounded-[7px] border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-600 dark:text-rose-300">
                    {diffError}
                  </div>
                )}

                {history.length < 2 && !diff && (
                  <div className="rounded-[7px] border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Run at least two requests (e.g. across local &amp; staging) to compare responses.
                  </div>
                )}

                {diff && (
                  <div className="space-y-2.5">
                    {/* 3-pill Summary Grid that stays crisp even at 260px */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                          Status
                        </div>
                        <div className="font-mono text-[11px] font-semibold tabular-nums mt-0.5 truncate">
                          {diff.leftStatus}→{diff.rightStatus}
                        </div>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                          Delta
                        </div>
                        <div className="font-mono text-[11px] font-semibold tabular-nums mt-0.5 truncate">
                          {diff.durationDeltaMs >= 0 ? '+' : ''}
                          {diff.durationDeltaMs}ms
                        </div>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                          Changes
                        </div>
                        <div className="font-mono text-[11px] font-semibold tabular-nums mt-0.5 truncate">
                          {diff.jsonDiffs.length}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-auto max-h-[380px] font-mono text-[11px]">
                      {diff.lineDiff.map((line, i) => (
                        <div
                          key={i}
                          className={cn(
                            'flex gap-1.5 px-2.5 py-0.5 leading-relaxed',
                            line.type === 'added' &&
                              'bg-[#E3F3EB] dark:bg-[#1F3833] text-[#087957] dark:text-[#75DBB0]',
                            line.type === 'removed' &&
                              'bg-rose-500/12 text-rose-700 dark:text-rose-300',
                            line.type === 'equal' && 'text-[var(--text-secondary)]',
                          )}
                        >
                          <span className="w-3 shrink-0 select-none opacity-65">
                            {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                          </span>
                          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                            {line.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Fullscreen / Expanded Response Body Modal */}
      {result && (
        <Modal
          open={expandedBodyOpen}
          onClose={() => setExpandedBodyOpen(false)}
          title={`${result.requestName} · ${result.response.status} ${result.response.statusText}`}
          subtitle={`${result.environment} · ${result.response.durationMs}ms · ${formatBytes(result.response.bodySizeBytes)}`}
          maxWidth="max-w-4xl"
        >
          <div className="h-[65vh] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden">
            <JsonViewer text={result.response.body} isJson={result.response.isJson} />
          </div>
        </Modal>
      )}

      {/* Full Side-by-Side Diff Modal */}
      {diff && (
        <Modal
          open={diffModalOpen}
          onClose={() => setDiffModalOpen(false)}
          title="Side-by-Side Response Diff"
          subtitle={`Status ${diff.leftStatus} → ${diff.rightStatus} · Latency delta ${diff.durationDeltaMs >= 0 ? '+' : ''}${diff.durationDeltaMs}ms · ${diff.jsonDiffs.length} JSON changes`}
          maxWidth="max-w-5xl"
        >
          <div className="space-y-4">
            {diff.jsonDiffs.length > 0 && (
              <div className="rounded-[8px] border border-[var(--border-subtle)] overflow-hidden">
                <div className="bg-[var(--bg-chrome)] px-3 py-1.5 text-[11px] font-semibold border-b border-[var(--border-subtle)]">
                  JSON Path Changes ({diff.jsonDiffs.length})
                </div>
                <div className="max-h-40 overflow-auto divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                  {diff.jsonDiffs.map((entry, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_1fr] gap-2 px-3 py-1.5"
                    >
                      <span className="font-medium text-[var(--accent)] break-all">
                        {entry.path}
                      </span>
                      <span className="text-rose-600 dark:text-rose-300 break-all">
                        - {entry.left !== undefined ? JSON.stringify(entry.left) : '—'}
                      </span>
                      <span className="text-[#087957] dark:text-[#75DBB0] break-all">
                        + {entry.right !== undefined ? JSON.stringify(entry.right) : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden">
                <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-1.5 text-[11px] font-semibold">
                  Baseline (Removed / Unchanged)
                </div>
                <div className="max-h-[48vh] overflow-auto font-mono text-[11px]">
                  {diff.lineDiff
                    .filter((l) => l.type !== 'added')
                    .map((line, i) => (
                      <div
                        key={i}
                        className={cn(
                          'flex gap-2 px-3 py-0.5',
                          line.type === 'removed'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : 'text-[var(--text-secondary)]',
                        )}
                      >
                        <span className="w-6 shrink-0 text-right opacity-50 tabular-nums">
                          {line.leftLine ?? ''}
                        </span>
                        <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {line.text}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden">
                <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-1.5 text-[11px] font-semibold">
                  Comparison (Added / Unchanged)
                </div>
                <div className="max-h-[48vh] overflow-auto font-mono text-[11px]">
                  {diff.lineDiff
                    .filter((l) => l.type !== 'removed')
                    .map((line, i) => (
                      <div
                        key={i}
                        className={cn(
                          'flex gap-2 px-3 py-0.5',
                          line.type === 'added'
                            ? 'bg-[#E3F3EB] dark:bg-[#1F3833] text-[#087957] dark:text-[#75DBB0]'
                            : 'text-[var(--text-secondary)]',
                        )}
                      >
                        <span className="w-6 shrink-0 text-right opacity-50 tabular-nums">
                          {line.rightLine ?? ''}
                        </span>
                        <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {line.text}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

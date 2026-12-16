import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { KeyValueItem } from '../types';
import { Button, Checkbox, CustomSelect, Input } from './ui';

export function KeyValueEditor({
  title,
  items,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value (supports {{VAR}})',
  emptyMessage = 'No parameters added.',
  allowFileType = false,
}: {
  title?: string;
  items: KeyValueItem[];
  onChange: (next: KeyValueItem[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  emptyMessage?: string;
  allowFileType?: boolean;
}) {
  const updateRow = (index: number, patch: Partial<KeyValueItem>) => {
    const next = items.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const addRow = () => {
    onChange([...items, { key: '', value: '', enabled: true, type: 'text', description: '' }]);
  };

  const removeRow = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="@container space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--text-primary)]">
          {title ?? 'Parameters'}
        </span>
        <Button variant="secondary" size="xs" onClick={addRow}>
          <Plus className="h-3.5 w-3.5" />
          Add row
        </Button>
      </div>

      <div className="rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Desktop / Wide Panel Column Headings */}
        <div className="hidden @[460px]:grid grid-cols-[36px_minmax(100px,1fr)_minmax(110px,1.1fr)_minmax(90px,1fr)_36px] items-center h-8 bg-[var(--bg-chrome)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
          <span />
          <span className="h-full flex items-center px-3 border-r border-[var(--border-subtle)]">
            Key
          </span>
          <span className="h-full flex items-center px-3 border-r border-[var(--border-subtle)]">
            Value
          </span>
          <span className="h-full flex items-center px-3">Description</span>
          <span />
        </div>

        {items.length === 0 ? (
          <div className="flex h-[38px] items-center px-3 text-xs text-[var(--text-secondary)]">
            {emptyMessage}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {items.map((item, idx) => (
              <div key={idx}>
                {/* Wide table row */}
                <div className="hidden @[460px]:grid grid-cols-[36px_minmax(100px,1fr)_minmax(110px,1.1fr)_minmax(90px,1fr)_36px] items-center hover:bg-[var(--bg-chrome)]/60 transition-colors">
                  <div className="flex justify-center py-1.5">
                    <Checkbox
                      checked={item.enabled}
                      onChange={(enabled) => updateRow(idx, { enabled })}
                    />
                  </div>
                  <div className="flex items-center gap-1 px-2 py-1 border-r border-[var(--border-subtle)] min-w-0">
                    <Input
                      value={item.key}
                      onChange={(e) => updateRow(idx, { key: e.target.value })}
                      placeholder={keyPlaceholder}
                      className="font-mono text-xs h-7 border-transparent bg-transparent focus:bg-[var(--bg-surface)] focus:border-[var(--accent)]"
                    />
                    {allowFileType && (
                      <CustomSelect
                        compact
                        value={item.type ?? 'text'}
                        onChange={(val) => updateRow(idx, { type: val as 'text' | 'file' })}
                        options={[
                          { value: 'text', label: 'Text' },
                          { value: 'file', label: 'File' },
                        ]}
                        className="w-20 shrink-0"
                      />
                    )}
                  </div>
                  <div className="px-2 py-1 border-r border-[var(--border-subtle)] min-w-0">
                    {allowFileType && item.type === 'file' ? (
                      <Input
                        value={item.filePath ?? ''}
                        onChange={(e) => updateRow(idx, { filePath: e.target.value })}
                        placeholder="./path/to/file.png"
                        className="font-mono text-xs h-7 border-transparent bg-transparent focus:bg-[var(--bg-surface)] focus:border-[var(--accent)]"
                      />
                    ) : (
                      <Input
                        value={item.value}
                        onChange={(e) => updateRow(idx, { value: e.target.value })}
                        placeholder={valuePlaceholder}
                        className="font-mono text-xs h-7 border-transparent bg-transparent focus:bg-[var(--bg-surface)] focus:border-[var(--accent)]"
                      />
                    )}
                  </div>
                  <div className="px-2 py-1 min-w-0">
                    <Input
                      value={item.description ?? ''}
                      onChange={(e) => updateRow(idx, { description: e.target.value })}
                      placeholder="Optional note..."
                      className="text-xs h-7 border-transparent bg-transparent focus:bg-[var(--bg-surface)] focus:border-[var(--accent)]"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => removeRow(idx)}
                    className="h-7 w-7 p-0 text-[var(--text-muted)] hover:text-rose-500 justify-self-center"
                    title="Remove row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Compact stacked card row when narrow (< 460px) */}
                <div className="@[460px]:hidden p-2.5 space-y-2 bg-[var(--bg-surface)]">
                  <div className="flex items-center justify-between gap-2">
                    <Checkbox
                      checked={item.enabled}
                      onChange={(enabled) => updateRow(idx, { enabled })}
                      label={`Row ${idx + 1}`}
                    />
                    <div className="flex items-center gap-1.5">
                      {allowFileType && (
                        <CustomSelect
                          compact
                          value={item.type ?? 'text'}
                          onChange={(val) => updateRow(idx, { type: val as 'text' | 'file' })}
                          options={[
                            { value: 'text', label: 'Text' },
                            { value: 'file', label: 'File' },
                          ]}
                          className="w-20"
                        />
                      )}
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => removeRow(idx)}
                        className="h-7 w-7 p-0 text-[var(--text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <Input
                    value={item.key}
                    onChange={(e) => updateRow(idx, { key: e.target.value })}
                    placeholder={keyPlaceholder}
                    className="font-mono text-xs h-8"
                  />
                  {allowFileType && item.type === 'file' ? (
                    <Input
                      value={item.filePath ?? ''}
                      onChange={(e) => updateRow(idx, { filePath: e.target.value })}
                      placeholder="./path/to/file.png"
                      className="font-mono text-xs h-8"
                    />
                  ) : (
                    <Input
                      value={item.value}
                      onChange={(e) => updateRow(idx, { value: e.target.value })}
                      placeholder={valuePlaceholder}
                      className="font-mono text-xs h-8"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

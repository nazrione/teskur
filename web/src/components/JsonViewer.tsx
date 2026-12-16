import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './ui';

function highlightJsonTokens(pretty: string): React.ReactNode[] {
  const tokenRegex =
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(pretty)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(pretty.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'text-amber-600 dark:text-amber-300'; // number
    if (token.startsWith('"')) {
      if (token.endsWith(':')) {
        cls = 'text-[var(--accent)] font-medium'; // key
      } else {
        cls = 'text-[var(--text-ready)]'; // string
      }
    } else if (token === 'true' || token === 'false') {
      cls = 'text-sky-600 dark:text-sky-300';
    } else if (token === 'null') {
      cls = 'text-zinc-500 italic';
    }

    nodes.push(
      <span key={keyCounter++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < pretty.length) {
    nodes.push(pretty.slice(lastIndex));
  }
  return nodes;
}

export function JsonViewer({ text, isJson }: { text: string; isJson: boolean }) {
  const [copied, setCopied] = useState(false);

  const formatted = useMemo(() => {
    if (!isJson) return text;
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }, [text, isJson]);

  const highlighted = useMemo(() => {
    if (!isJson || formatted.length > 100_000) return formatted;
    return highlightJsonTokens(formatted);
  }, [formatted, isJson]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex h-full flex-col min-w-0">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)]/60 bg-[var(--bg-response)] px-3.5 py-1.5 shrink-0">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          {isJson ? 'JSON' : 'Text'}
        </span>
        <Button variant="secondary" size="xs" onClick={handleCopy} className="h-6 px-2 text-[11px]">
          {copied ? (
            <Check className="h-3 w-3 text-[var(--text-ready)]" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="flex-1 overflow-auto p-3.5 font-mono text-[12px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
        {highlighted}
      </pre>
    </div>
  );
}

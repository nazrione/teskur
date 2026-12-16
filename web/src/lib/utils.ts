import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getMethodColor(method: string, protocol?: string): string {
  if (protocol === 'graphql') {
    return 'text-[#4A3ACB] dark:text-[#B5A9FF] bg-[#EBE8FA] dark:bg-[#2C2548] border-[#DFE2EB] dark:border-[#2C3040]';
  }
  if (protocol === 'websocket') {
    return 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/25';
  }
  if (protocol === 'sse') {
    return 'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/25';
  }

  switch (method.toUpperCase()) {
    case 'GET':
      return 'text-[#087957] dark:text-[#75DBB0] bg-[#E3F3EB] dark:bg-[#1F3833] border-[#087957]/20 dark:border-[#75DBB0]/20';
    case 'POST':
      return 'text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/25';
    case 'PUT':
    case 'PATCH':
      return 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25';
    case 'DELETE':
      return 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25';
    default:
      return 'text-[var(--text-secondary)] bg-[var(--bg-muted)] border-[var(--border-subtle)]';
  }
}

export function getMethodTextColor(method: string, protocol?: string): string {
  if (protocol === 'graphql') return 'text-[#4A3ACB] dark:text-[#B5A9FF]';
  if (protocol === 'websocket') return 'text-cyan-600 dark:text-cyan-400';
  if (protocol === 'sse') return 'text-teal-600 dark:text-teal-400';
  switch (method.toUpperCase()) {
    case 'GET':
      return 'text-[#087957] dark:text-[#75DBB0]';
    case 'POST':
      return 'text-blue-600 dark:text-blue-400';
    case 'PUT':
    case 'PATCH':
      return 'text-amber-600 dark:text-amber-400';
    case 'DELETE':
      return 'text-rose-600 dark:text-rose-400';
    default:
      return 'text-[var(--text-secondary)]';
  }
}

export function getStatusColor(status: number): string {
  if (status === 0) {
    return 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/30';
  }
  if (status >= 200 && status < 300) {
    return 'text-[#087957] dark:text-[#75DBB0] bg-[#E3F3EB] dark:bg-[#1F3833] border-[#087957]/25 dark:border-[#75DBB0]/25';
  }
  if (status >= 300 && status < 400) {
    return 'text-sky-700 dark:text-sky-300 bg-sky-500/12 border-sky-500/30';
  }
  if (status >= 400 && status < 500) {
    return 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30';
  }
  return 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/30';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

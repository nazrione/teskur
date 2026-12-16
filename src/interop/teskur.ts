import YAML from 'yaml';
import { z } from 'zod';
import {
  CollectionConfigSchema,
  RequestSpecSchema,
  WorkspaceConfigSchema,
  type CollectionConfig,
  type RequestSpec,
  type WorkspaceConfig,
  type WorkspaceSnapshot,
} from '../types/index.js';

export const TeskurBundleEnvSchema = z.object({
  name: z.string().min(1),
  shared: z.record(z.string()).default({}),
  local: z.record(z.string()).optional(),
});

export const TeskurBundleSchema = z.object({
  format: z.literal('teskur-bundle'),
  version: z.literal(1),
  exportedAt: z.string(),
  workspace: WorkspaceConfigSchema,
  collections: z.array(CollectionConfigSchema),
  requests: z.array(RequestSpecSchema),
  environments: z.array(TeskurBundleEnvSchema),
});

export type TeskurBundle = z.infer<typeof TeskurBundleSchema>;

export function exportTeskurBundle(
  snapshot: WorkspaceSnapshot,
  options?: { collectionId?: string; includeLocalSecrets?: boolean },
): TeskurBundle {
  const collections = options?.collectionId
    ? snapshot.collections.filter((c) => c.id === options.collectionId)
    : snapshot.collections;

  const requests = options?.collectionId
    ? snapshot.requests.filter((r) => r.collection === options.collectionId)
    : snapshot.requests;

  const environments = snapshot.environments.map((env) => ({
    name: env.name,
    shared: env.shared,
    ...(options?.includeLocalSecrets ? { local: env.local } : {}),
  }));

  return {
    format: 'teskur-bundle',
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace: snapshot.config,
    collections,
    requests,
    environments,
  };
}

export function importTeskurBundle(rawInput: unknown): {
  workspace: WorkspaceConfig;
  collections: CollectionConfig[];
  requests: RequestSpec[];
  environments: Array<{ name: string; shared: Record<string, string>; local?: Record<string, string> }>;
} {
  let doc: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    try {
      doc = JSON.parse(trimmed);
    } catch {
      doc = YAML.parse(trimmed);
    }
  }

  const parsed = TeskurBundleSchema.parse(doc);
  return {
    workspace: parsed.workspace,
    collections: parsed.collections,
    requests: parsed.requests,
    environments: parsed.environments,
  };
}

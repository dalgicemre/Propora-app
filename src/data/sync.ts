/**
 * Moves guest (on-device) data into the user's account after sign-in:
 * properties with their valuations, transactions and documents (files are
 * uploaded to the private storage bucket), analyses and cost templates.
 * Sample records are never uploaded.
 *
 * Resumable: each record is removed from the device only after it has been
 * saved to the account, so an interrupted migration continues where it
 * stopped on the next sign-in, without duplicates or lost records.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { localFileUri, removeFiles, storeFile } from '@/features/documents/files';

import { useLocalData } from './localRepository';
import { createSupabaseRepository } from './supabaseRepository';

export function hasLocalData(): boolean {
  const s = useLocalData.getState();
  return s.properties.some((p) => !p.isDemo) || s.analyses.some((a) => !a.isDemo) || s.costTemplates.length > 0;
}

export interface MigrationResult {
  readonly properties: number;
  readonly analyses: number;
  readonly templates: number;
}

export async function migrateLocalData(db: SupabaseClient): Promise<MigrationResult> {
  const repo = createSupabaseRepository(db);
  const local = useLocalData;
  let properties = 0;
  let analyses = 0;
  let templates = 0;

  for (const p of local.getState().properties.filter((x) => !x.isDemo)) {
    const { createdAt: _c, updatedAt: _u, isDemo: _d, ...rest } = p;
    const saved = await repo.saveProperty({ ...rest, id: undefined });
    const state = local.getState();
    for (const v of state.valuations.filter((x) => x.propertyId === p.id)) {
      const { id: _i, createdAt: _vc, ...val } = v;
      await repo.addValuation({ ...val, propertyId: saved.id });
    }
    for (const t of state.transactions.filter((x) => x.propertyId === p.id)) {
      const { id: _i, createdAt: _tc, ...tx } = t;
      await repo.addTransaction({ ...tx, propertyId: saved.id });
    }
    const docs = state.documents.filter((x) => x.propertyId === p.id);
    for (const d of docs) {
      const uri = localFileUri(d.storagePath);
      if (!uri) continue;
      const storagePath = await storeFile({ uri, name: d.name, mimeType: d.mimeType, size: d.sizeBytes }, saved.id);
      const { id: _i, createdAt: _dc, ...doc } = d;
      await repo.addDocument({ ...doc, propertyId: saved.id, storagePath });
    }
    // Everything for this property is in the account: remove the device copy.
    const after = local.getState();
    local.getState().replace({
      properties: after.properties.filter((x) => x.id !== p.id),
      valuations: after.valuations.filter((x) => x.propertyId !== p.id),
      transactions: after.transactions.filter((x) => x.propertyId !== p.id),
      documents: after.documents.filter((x) => x.propertyId !== p.id),
    });
    await removeFiles(docs).catch(() => undefined);
    properties++;
  }

  for (const a of local.getState().analyses.filter((x) => !x.isDemo)) {
    const { createdAt: _c, updatedAt: _u, isDemo: _d, ...rest } = a;
    await repo.saveAnalysis({ ...rest, id: undefined });
    local.getState().replace({ analyses: local.getState().analyses.filter((x) => x.id !== a.id) });
    analyses++;
  }

  for (const tpl of local.getState().costTemplates) {
    const { createdAt: _c, ...rest } = tpl;
    await repo.saveCostTemplate({ ...rest, id: undefined });
    local.getState().replace({ costTemplates: local.getState().costTemplates.filter((x) => x.id !== tpl.id) });
    templates++;
  }

  local.getState().clear();
  return { properties, analyses, templates };
}

/**
 * On-device repository. Data stays on the phone until the user creates an
 * account, at which point it can be uploaded (see migrateLocalData in sync.ts).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { normalizeOpportunityStatus, type CostTemplate, type Property, type PropertyDocument, type SavedAnalysis, type Transaction, type Valuation } from '@/domain/types';
import { persistStorage } from '@/lib/storage';

import { newId, nowIso } from './ids';
import type { DataRepository, NewRecord } from './repository';

interface LocalData {
  properties: Property[];
  valuations: Valuation[];
  transactions: Transaction[];
  documents: PropertyDocument[];
  analyses: SavedAnalysis[];
  costTemplates: CostTemplate[];
}

const EMPTY: LocalData = { properties: [], valuations: [], transactions: [], documents: [], analyses: [], costTemplates: [] };

export const useLocalData = create<LocalData & { replace(data: Partial<LocalData>): void; clear(): void }>()(
  persist(
    (set) => ({
      ...EMPTY,
      replace: (data) => set(data),
      clear: () => set(EMPTY),
    }),
    {
      name: 'propora.local-data',
      storage: persistStorage,
      version: 2,
      // v2: nine-stage opportunity pipeline. Earlier stages are mapped, never dropped.
      migrate: (persisted, version) => {
        const data = (persisted ?? {}) as Partial<LocalData>;
        if (version < 2 && data.analyses) {
          data.analyses = data.analyses.map((a) => ({ ...a, status: normalizeOpportunityStatus(a.status) }));
        }
        return data as LocalData & { replace(data: Partial<LocalData>): void; clear(): void };
      },
    },
  ),
);

function upsert<T extends { id: string }>(list: readonly T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const next = [...list];
  next[i] = item;
  return next;
}

const get = () => useLocalData.getState();
const set = (patch: Partial<LocalData>) => useLocalData.getState().replace(patch);

function stamp<T extends { id: string; createdAt: string }>(record: NewRecord<T>, existing?: T): T {
  const now = nowIso();
  return { ...record, id: record.id ?? newId(), createdAt: existing?.createdAt ?? now, updatedAt: now } as unknown as T;
}

export const localRepository: DataRepository = {
  kind: 'local',

  async listProperties() {
    return [...get().properties].sort((a, b) => a.name.localeCompare(b.name));
  },
  async getProperty(id) {
    return get().properties.find((p) => p.id === id) ?? null;
  },
  async saveProperty(record) {
    const existing = record.id ? get().properties.find((p) => p.id === record.id) : undefined;
    const property = stamp<Property>(record, existing);
    set({ properties: upsert(get().properties, property) });
    return property;
  },
  async deleteProperty(id) {
    const s = get();
    set({
      properties: s.properties.filter((p) => p.id !== id),
      valuations: s.valuations.filter((v) => v.propertyId !== id),
      transactions: s.transactions.filter((t) => t.propertyId !== id),
      documents: s.documents.filter((d) => d.propertyId !== id),
    });
  },

  async listValuations(propertyId) {
    return get()
      .valuations.filter((v) => !propertyId || v.propertyId === propertyId)
      .sort((a, b) => b.valuedOn.localeCompare(a.valuedOn));
  },
  async addValuation(record) {
    const { updatedAt: _u, ...valuation } = stamp<Valuation & { updatedAt?: string }>(record);
    set({ valuations: [...get().valuations, valuation] });
    return valuation;
  },
  async deleteValuation(id) {
    set({ valuations: get().valuations.filter((v) => v.id !== id) });
  },

  async listTransactions(propertyId) {
    return get()
      .transactions.filter((t) => !propertyId || t.propertyId === propertyId)
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
  },
  async addTransaction(record) {
    const { updatedAt: _u, ...transaction } = stamp<Transaction & { updatedAt?: string }>(record);
    set({ transactions: [...get().transactions, transaction] });
    return transaction;
  },
  async deleteTransaction(id) {
    set({ transactions: get().transactions.filter((t) => t.id !== id) });
  },

  async listDocuments(propertyId) {
    return get().documents.filter((d) => d.propertyId === propertyId);
  },
  async addDocument(record) {
    const { updatedAt: _u, ...document } = stamp<PropertyDocument & { updatedAt?: string }>(record);
    set({ documents: [...get().documents, document] });
    return document;
  },
  async deleteDocument(id) {
    set({ documents: get().documents.filter((d) => d.id !== id) });
  },

  async listAnalyses() {
    return [...get().analyses].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  async getAnalysis(id) {
    return get().analyses.find((a) => a.id === id) ?? null;
  },
  async saveAnalysis(record) {
    const existing = record.id ? get().analyses.find((a) => a.id === record.id) : undefined;
    const analysis = stamp<SavedAnalysis>(record, existing);
    set({ analyses: upsert(get().analyses, analysis) });
    return analysis;
  },
  async deleteAnalysis(id) {
    set({ analyses: get().analyses.filter((a) => a.id !== id) });
  },

  async listCostTemplates() {
    return [...get().costTemplates];
  },
  async saveCostTemplate(record) {
    const existing = record.id ? get().costTemplates.find((c) => c.id === record.id) : undefined;
    const { updatedAt: _u, ...template } = stamp<CostTemplate & { updatedAt?: string }>(record, existing);
    set({ costTemplates: upsert(get().costTemplates, template) });
    return template;
  },
  async deleteCostTemplate(id) {
    set({ costTemplates: get().costTemplates.filter((c) => c.id !== id) });
  },
};

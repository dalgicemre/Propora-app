/**
 * TanStack Query hooks over the active repository. Server state lives here;
 * Zustand holds only lightweight local UI state and settings.
 *
 * When the user turns on sample data, sample records are merged into query
 * results here, so they are never written to any storage. Writes to a sample
 * id are rejected with SampleReadOnlyError.
 */
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { CostTemplate, Property, PropertyDocument, SavedAnalysis, Transaction, Valuation } from '@/domain/types';
import { isSampleId, sampleData, SampleReadOnlyError, type SampleData } from '@/features/sample/sampleData';
import { useSettings } from '@/stores/settings';

import { useAuth } from './auth';
import { todayIso } from './ids';
import { localRepository } from './localRepository';
import type { DataRepository, NewRecord } from './repository';
import { supabase } from './supabase';
import { createSupabaseRepository } from './supabaseRepository';

export function useRepository(): DataRepository {
  const session = useAuth((s) => s.session);
  return useMemo(() => (session && supabase ? createSupabaseRepository(supabase) : localRepository), [session]);
}

/**
 * Query keys are scoped to the storage backend, user and sample-data switch,
 * so switching account never shows another account's cached data.
 */
function useScope(): string {
  const userId = useAuth((s) => s.session?.user.id);
  const sample = useSettings((s) => s.showSampleData);
  return `${userId ? `user:${userId}` : 'local'}${sample ? '+sample' : ''}`;
}

function useSample(): SampleData | null {
  const show = useSettings((s) => s.showSampleData);
  const today = todayIso();
  return useMemo(() => (show ? sampleData(today) : null), [show, today]);
}

const keys = {
  properties: (scope: string) => [scope, 'properties'] as const,
  property: (scope: string, id: string) => [scope, 'properties', id] as const,
  valuations: (scope: string, propertyId?: string) => [scope, 'valuations', propertyId ?? 'all'] as const,
  transactions: (scope: string, propertyId?: string) => [scope, 'transactions', propertyId ?? 'all'] as const,
  documents: (scope: string, propertyId: string) => [scope, 'documents', propertyId] as const,
  analyses: (scope: string) => [scope, 'analyses'] as const,
  analysis: (scope: string, id: string) => [scope, 'analyses', id] as const,
  templates: (scope: string) => [scope, 'templates'] as const,
};

function useInvalidate() {
  const qc = useQueryClient();
  const scope = useScope();
  return (...parts: string[]) => qc.invalidateQueries({ queryKey: [scope, ...parts] as QueryKey });
}

function assertWritable(id: string | undefined) {
  if (isSampleId(id)) throw new SampleReadOnlyError();
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

// Properties ---------------------------------------------------------------

export function useProperties() {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.properties(scope),
    queryFn: async () => [...(await repo.listProperties()), ...(sample?.properties ?? [])].sort(byName),
  });
}

export function useProperty(id: string | undefined) {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.property(scope, id ?? ''),
    queryFn: async () =>
      isSampleId(id) ? (sample?.properties.find((p) => p.id === id) ?? null) : repo.getProperty(id!),
    enabled: !!id,
  });
}

export function useSaveProperty() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (p: NewRecord<Property>) => {
      assertWritable(p.id);
      return repo.saveProperty(p);
    },
    onSuccess: () => invalidate('properties'),
  });
}

export function useDeleteProperty() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      assertWritable(id);
      return repo.deleteProperty(id);
    },
    onSuccess: async () => {
      await invalidate('properties');
      await invalidate('valuations');
      await invalidate('transactions');
      await invalidate('documents');
    },
  });
}

// Valuations ---------------------------------------------------------------

export function useValuations(propertyId?: string) {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.valuations(scope, propertyId),
    queryFn: async () => {
      const own = isSampleId(propertyId) ? [] : await repo.listValuations(propertyId);
      const extra = (sample?.valuations ?? []).filter((v) => !propertyId || v.propertyId === propertyId);
      return [...own, ...extra].sort((a, b) => a.valuedOn.localeCompare(b.valuedOn));
    },
  });
}

export function useAddValuation() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: NewRecord<Valuation>) => {
      assertWritable(v.propertyId);
      return repo.addValuation(v);
    },
    onSuccess: () => invalidate('valuations'),
  });
}

export function useDeleteValuation() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      assertWritable(id);
      return repo.deleteValuation(id);
    },
    onSuccess: () => invalidate('valuations'),
  });
}

// Transactions ---------------------------------------------------------------

export function useTransactions(propertyId?: string) {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.transactions(scope, propertyId),
    queryFn: async () => {
      const own = isSampleId(propertyId) ? [] : await repo.listTransactions(propertyId);
      const extra = (sample?.transactions ?? []).filter((t) => !propertyId || t.propertyId === propertyId);
      return [...own, ...extra].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
    },
  });
}

export function useAddTransaction() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (t: NewRecord<Transaction>) => {
      assertWritable(t.propertyId);
      return repo.addTransaction(t);
    },
    onSuccess: () => invalidate('transactions'),
  });
}

export function useDeleteTransaction() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      assertWritable(id);
      return repo.deleteTransaction(id);
    },
    onSuccess: () => invalidate('transactions'),
  });
}

// Documents ---------------------------------------------------------------

export function useDocuments(propertyId: string | undefined) {
  const repo = useRepository();
  const scope = useScope();
  return useQuery({
    queryKey: keys.documents(scope, propertyId ?? ''),
    queryFn: async () => (isSampleId(propertyId) ? [] : repo.listDocuments(propertyId!)),
    enabled: !!propertyId,
  });
}

/** Documents of every property, for expiry reminders. */
export function useAllDocuments(propertyIds: readonly string[]) {
  const repo = useRepository();
  const scope = useScope();
  const ids = propertyIds.filter((id) => !isSampleId(id));
  return useQuery({
    queryKey: [scope, 'documents', 'all', ...ids] as QueryKey,
    queryFn: async () => (await Promise.all(ids.map((id) => repo.listDocuments(id)))).flat(),
    enabled: ids.length > 0,
  });
}

export function useAddDocument() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (d: NewRecord<PropertyDocument>) => {
      assertWritable(d.propertyId);
      return repo.addDocument(d);
    },
    onSuccess: () => invalidate('documents'),
  });
}

export function useDeleteDocument() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => repo.deleteDocument(id), onSuccess: () => invalidate('documents') });
}

// Analyses ---------------------------------------------------------------

export function useAnalyses() {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.analyses(scope),
    queryFn: async () =>
      [...(await repo.listAnalyses()), ...(sample?.analyses ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  });
}

export function useAnalysis(id: string | undefined) {
  const repo = useRepository();
  const scope = useScope();
  const sample = useSample();
  return useQuery({
    queryKey: keys.analysis(scope, id ?? ''),
    queryFn: async () => (isSampleId(id) ? (sample?.analyses.find((a) => a.id === id) ?? null) : repo.getAnalysis(id!)),
    enabled: !!id,
  });
}

export function useSaveAnalysis() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (a: NewRecord<SavedAnalysis>) => {
      assertWritable(a.id);
      return repo.saveAnalysis(a);
    },
    onSuccess: () => invalidate('analyses'),
  });
}

export function useDeleteAnalysis() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      assertWritable(id);
      return repo.deleteAnalysis(id);
    },
    onSuccess: () => invalidate('analyses'),
  });
}

// Cost templates ---------------------------------------------------------------

export function useCostTemplates() {
  const repo = useRepository();
  const scope = useScope();
  return useQuery({ queryKey: keys.templates(scope), queryFn: () => repo.listCostTemplates() });
}

export function useSaveCostTemplate() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (c: NewRecord<CostTemplate>) => repo.saveCostTemplate(c),
    onSuccess: () => invalidate('templates'),
  });
}

export function useDeleteCostTemplate() {
  const repo = useRepository();
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => repo.deleteCostTemplate(id), onSuccess: () => invalidate('templates') });
}

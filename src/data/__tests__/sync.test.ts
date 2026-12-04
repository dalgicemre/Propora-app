import type { SupabaseClient } from '@supabase/supabase-js';

import { useLocalData } from '../localRepository';
import { hasLocalData, migrateLocalData } from '../sync';

const mockSaved: Record<string, unknown[]> = { properties: [], valuations: [], transactions: [], documents: [], analyses: [], templates: [] };
let mockFailAnalysisNamed: string | null = null;

jest.mock('../supabaseRepository', () => ({
  createSupabaseRepository: () => ({
    saveProperty: async (p: { name: string }) => {
      mockSaved.properties!.push(p);
      return { ...p, id: `remote-${p.name}` };
    },
    addValuation: async (v: unknown) => mockSaved.valuations!.push(v),
    addTransaction: async (t: unknown) => mockSaved.transactions!.push(t),
    addDocument: async (d: unknown) => mockSaved.documents!.push(d),
    saveAnalysis: async (a: { name: string }) => {
      if (a.name === mockFailAnalysisNamed) throw new Error('network');
      mockSaved.analyses!.push(a);
      return a;
    },
    saveCostTemplate: async (c: unknown) => mockSaved.templates!.push(c),
  }),
}));

jest.mock('@/features/documents/files', () => ({
  localFileUri: (path: string) => (path.startsWith('local:') ? path.slice(6) : null),
  storeFile: async (_file: unknown, propertyId: string) => `user/${propertyId}/deed.pdf`,
  removeFiles: async () => undefined,
}));

const db = {} as SupabaseClient;
const stamp = '2026-01-01T00:00:00Z';

function seed() {
  useLocalData.getState().replace({
    properties: [
      {
        id: 'p1',
        name: 'Flat',
        type: 'apartment',
        country: 'PT',
        currency: 'EUR',
        purchasePrice: '1',
        purchasePriceKind: 'transaction',
        ownershipShare: '1',
        occupancy: 'let',
        createdAt: stamp,
        updatedAt: stamp,
      },
    ],
    valuations: [{ id: 'v1', propertyId: 'p1', value: '2', currency: 'EUR', kind: 'appraisal', valuedOn: '2026-01-01', createdAt: stamp }],
    transactions: [],
    documents: [{ id: 'd1', propertyId: 'p1', name: 'Deed', kind: 'title_deed', storagePath: 'local:file:///deed.pdf', createdAt: stamp }],
    analyses: [
      { id: 'a1', name: 'First', status: 'researching', createdAt: stamp, updatedAt: stamp } as never,
      { id: 'a2', name: 'Second', status: 'researching', createdAt: stamp, updatedAt: stamp } as never,
    ],
    costTemplates: [{ id: 't1', name: 'Portugal', acquisition: {}, operatingExpenses: {}, createdAt: stamp }],
  });
}

beforeEach(() => {
  for (const k of Object.keys(mockSaved)) mockSaved[k] = [];
  mockFailAnalysisNamed = null;
  useLocalData.getState().clear();
});

describe('migrateLocalData', () => {
  it('moves every kind of record to the account and clears the device', async () => {
    seed();
    expect(hasLocalData()).toBe(true);
    const result = await migrateLocalData(db);
    expect(result).toEqual({ properties: 1, analyses: 2, templates: 1 });
    expect(mockSaved.valuations).toEqual([expect.objectContaining({ propertyId: 'remote-Flat', value: '2' })]);
    expect(mockSaved.documents).toEqual([expect.objectContaining({ propertyId: 'remote-Flat', storagePath: 'user/remote-Flat/deed.pdf' })]);
    expect(mockSaved.templates).toHaveLength(1);
    expect(hasLocalData()).toBe(false);
  });

  it('resumes after an interruption without duplicating or losing records', async () => {
    seed();
    mockFailAnalysisNamed = 'Second';
    await expect(migrateLocalData(db)).rejects.toThrow('network');
    // What was saved is gone from the device; what failed is still there.
    const left = useLocalData.getState();
    expect(left.properties).toHaveLength(0);
    expect(left.analyses.map((a) => a.id)).toEqual(['a2']);
    expect(left.costTemplates).toHaveLength(1);

    mockFailAnalysisNamed = null;
    await migrateLocalData(db);
    expect(mockSaved.properties).toHaveLength(1);
    expect(mockSaved.analyses!.map((a) => (a as { name: string }).name)).toEqual(['First', 'Second']);
    expect(mockSaved.templates).toHaveLength(1);
    expect(hasLocalData()).toBe(false);
  });

  it('never uploads sample records', async () => {
    useLocalData.getState().replace({
      analyses: [{ id: 'sample-x', name: 'Sample', isDemo: true, createdAt: stamp, updatedAt: stamp } as never],
    });
    expect(hasLocalData()).toBe(false);
    await migrateLocalData(db);
    expect(mockSaved.analyses).toHaveLength(0);
  });
});

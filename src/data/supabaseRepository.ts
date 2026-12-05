/**
 * Supabase-backed repository for signed-in users. Rows are isolated per user by
 * Row Level Security (supabase/migrations); user_id defaults to auth.uid().
 * Numeric columns come back from PostgREST as numbers or strings depending on
 * size, so they are normalized to decimal strings here.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  normalizeOpportunityStatus,
  type CostTemplate,
  type Property,
  type PropertyDocument,
  type SavedAnalysis,
  type Transaction,
  type Valuation,
} from '@/domain/types';

import type { DataRepository } from './repository';

type Row = Record<string, unknown>;

const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v));
const num = (v: unknown): number | undefined => (v === null || v === undefined ? undefined : Number(v));

function toProperty(r: Row): Property {
  return {
    id: String(r.id),
    name: String(r.name),
    type: r.type as Property['type'],
    country: String(r.country),
    city: str(r.city),
    neighborhood: str(r.neighborhood),
    address: str(r.address),
    currency: String(r.currency),
    purchaseDate: str(r.purchase_date),
    purchasePrice: String(r.purchase_price),
    purchasePriceKind: r.purchase_price_kind as Property['purchasePriceKind'],
    acquisitionCosts: str(r.acquisition_costs),
    ownershipShare: String(r.ownership_share),
    areaSqm: str(r.area_sqm),
    rooms: num(r.rooms),
    buildingYear: num(r.building_year),
    occupancy: r.occupancy as Property['occupancy'],
    monthlyRent: str(r.monthly_rent),
    monthlyOperatingExpenses: str(r.monthly_operating_expenses),
    rentDueDay: num(r.rent_due_day),
    mortgage: (r.mortgage as Property['mortgage']) ?? undefined,
    agentContact: str(r.agent_contact),
    notes: str(r.notes),
    photoUris: (r.photo_paths as string[] | null) ?? [],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function fromProperty(p: Partial<Property>): Row {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    country: p.country,
    city: p.city ?? null,
    neighborhood: p.neighborhood ?? null,
    address: p.address ?? null,
    currency: p.currency,
    purchase_date: p.purchaseDate ?? null,
    purchase_price: p.purchasePrice,
    purchase_price_kind: p.purchasePriceKind,
    acquisition_costs: p.acquisitionCosts ?? null,
    ownership_share: p.ownershipShare,
    area_sqm: p.areaSqm ?? null,
    rooms: p.rooms ?? null,
    building_year: p.buildingYear ?? null,
    occupancy: p.occupancy,
    monthly_rent: p.monthlyRent ?? null,
    monthly_operating_expenses: p.monthlyOperatingExpenses ?? null,
    rent_due_day: p.rentDueDay ?? null,
    mortgage: p.mortgage ?? null,
    agent_contact: p.agentContact ?? null,
    notes: p.notes ?? null,
    photo_paths: p.photoUris ?? [],
  };
}

const toValuation = (r: Row): Valuation => ({
  id: String(r.id),
  propertyId: String(r.property_id),
  value: String(r.value),
  currency: String(r.currency),
  kind: r.kind as Valuation['kind'],
  valuedOn: String(r.valued_on),
  source: str(r.source),
  note: str(r.note),
  createdAt: String(r.created_at),
});

const toTransaction = (r: Row): Transaction => ({
  id: String(r.id),
  propertyId: String(r.property_id),
  direction: r.direction as Transaction['direction'],
  category: r.category as Transaction['category'],
  amount: String(r.amount),
  currency: String(r.currency),
  occurredOn: String(r.occurred_on),
  note: str(r.note),
  createdAt: String(r.created_at),
});

const toDocument = (r: Row): PropertyDocument => ({
  id: String(r.id),
  propertyId: String(r.property_id),
  name: String(r.name),
  kind: r.kind as PropertyDocument['kind'],
  storagePath: String(r.storage_path),
  mimeType: str(r.mime_type),
  sizeBytes: num(r.size_bytes),
  expiresOn: str(r.expires_on),
  createdAt: String(r.created_at),
});

const toAnalysis = (r: Row): SavedAnalysis => ({
  id: String(r.id),
  name: String(r.name),
  propertyType: r.property_type as SavedAnalysis['propertyType'],
  country: str(r.country),
  city: str(r.city),
  neighborhood: str(r.neighborhood),
  address: str(r.address),
  listingUrl: str(r.listing_url),
  rooms: num(r.rooms),
  buildingYear: num(r.building_year),
  priceKind: r.price_kind as SavedAnalysis['priceKind'],
  inputs: r.inputs as SavedAnalysis['inputs'],
  provenance: (r.provenance as SavedAnalysis['provenance']) ?? {},
  status: normalizeOpportunityStatus(String(r.status)),
  notes: str(r.notes),
  listingOrigin: (r.listing_origin as SavedAnalysis['listingOrigin']) ?? undefined,
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at),
});

const toTemplate = (r: Row): CostTemplate => ({
  id: String(r.id),
  name: String(r.name),
  country: str(r.country),
  acquisition: (r.acquisition as CostTemplate['acquisition']) ?? {},
  operatingExpenses: (r.operating_expenses as CostTemplate['operatingExpenses']) ?? {},
  vacancyRate: str(r.vacancy_rate),
  createdAt: String(r.created_at),
});

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/** Drop undefined id so PostgreSQL generates one for new rows. */
function withoutUndefined(row: Row): Row {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
}

export function createSupabaseRepository(db: SupabaseClient): DataRepository {
  return {
    kind: 'supabase',

    async listProperties() {
      return check(await db.from('properties').select('*').order('name')).map(toProperty);
    },
    async getProperty(id) {
      const row = check(await db.from('properties').select('*').eq('id', id).maybeSingle());
      return row ? toProperty(row) : null;
    },
    async saveProperty(p) {
      return toProperty(check(await db.from('properties').upsert(withoutUndefined(fromProperty(p))).select().single()));
    },
    async deleteProperty(id) {
      check(await db.from('properties').delete().eq('id', id));
    },

    async listValuations(propertyId) {
      let q = db.from('property_valuations').select('*').order('valued_on', { ascending: false });
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q).map(toValuation);
    },
    async addValuation(v) {
      const row = withoutUndefined({
        id: v.id,
        property_id: v.propertyId,
        value: v.value,
        currency: v.currency,
        kind: v.kind,
        valued_on: v.valuedOn,
        source: v.source ?? null,
        note: v.note ?? null,
      });
      return toValuation(check(await db.from('property_valuations').insert(row).select().single()));
    },
    async deleteValuation(id) {
      check(await db.from('property_valuations').delete().eq('id', id));
    },

    async listTransactions(propertyId) {
      let q = db.from('transactions').select('*').order('occurred_on', { ascending: false });
      if (propertyId) q = q.eq('property_id', propertyId);
      return check(await q).map(toTransaction);
    },
    async addTransaction(t) {
      const row = withoutUndefined({
        id: t.id,
        property_id: t.propertyId,
        direction: t.direction,
        category: t.category,
        amount: t.amount,
        currency: t.currency,
        occurred_on: t.occurredOn,
        note: t.note ?? null,
      });
      return toTransaction(check(await db.from('transactions').insert(row).select().single()));
    },
    async deleteTransaction(id) {
      check(await db.from('transactions').delete().eq('id', id));
    },

    async listDocuments(propertyId) {
      return check(await db.from('property_documents').select('*').eq('property_id', propertyId)).map(toDocument);
    },
    async addDocument(d) {
      const row = withoutUndefined({
        id: d.id,
        property_id: d.propertyId,
        name: d.name,
        kind: d.kind,
        storage_path: d.storagePath,
        mime_type: d.mimeType ?? null,
        size_bytes: d.sizeBytes ?? null,
        expires_on: d.expiresOn ?? null,
      });
      return toDocument(check(await db.from('property_documents').insert(row).select().single()));
    },
    async deleteDocument(id) {
      check(await db.from('property_documents').delete().eq('id', id));
    },

    async listAnalyses() {
      return check(await db.from('analyses').select('*').order('updated_at', { ascending: false })).map(toAnalysis);
    },
    async getAnalysis(id) {
      const row = check(await db.from('analyses').select('*').eq('id', id).maybeSingle());
      return row ? toAnalysis(row) : null;
    },
    async saveAnalysis(a) {
      const row = withoutUndefined({
        id: a.id,
        name: a.name,
        property_type: a.propertyType,
        country: a.country ?? null,
        city: a.city ?? null,
        neighborhood: a.neighborhood ?? null,
        address: a.address ?? null,
        listing_url: a.listingUrl ?? null,
        rooms: a.rooms ?? null,
        building_year: a.buildingYear ?? null,
        price_kind: a.priceKind,
        inputs: a.inputs,
        provenance: a.provenance,
        status: a.status,
        notes: a.notes ?? null,
        listing_origin: a.listingOrigin ?? null,
      });
      return toAnalysis(check(await db.from('analyses').upsert(row).select().single()));
    },
    async deleteAnalysis(id) {
      check(await db.from('analyses').delete().eq('id', id));
    },

    async listCostTemplates() {
      return check(await db.from('cost_templates').select('*').order('name')).map(toTemplate);
    },
    async saveCostTemplate(c) {
      const row = withoutUndefined({
        id: c.id,
        name: c.name,
        country: c.country ?? null,
        acquisition: c.acquisition,
        operating_expenses: c.operatingExpenses,
        vacancy_rate: c.vacancyRate ?? null,
      });
      return toTemplate(check(await db.from('cost_templates').upsert(row).select().single()));
    },
    async deleteCostTemplate(id) {
      check(await db.from('cost_templates').delete().eq('id', id));
    },
  };
}

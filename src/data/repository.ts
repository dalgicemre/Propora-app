/**
 * Storage-agnostic data access. Two implementations:
 *  - localRepository: on-device storage for guest mode and when no backend
 *    is configured (the app is fully usable without an account);
 *  - supabaseRepository: the signed-in user's data in PostgreSQL, isolated
 *    by Row Level Security.
 */
import type { CostTemplate, Property, PropertyDocument, SavedAnalysis, Transaction, Valuation } from '@/domain/types';

export type NewRecord<T extends { id: string; createdAt: string }> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
};

export interface DataRepository {
  readonly kind: 'local' | 'supabase';

  listProperties(): Promise<Property[]>;
  getProperty(id: string): Promise<Property | null>;
  saveProperty(property: NewRecord<Property>): Promise<Property>;
  deleteProperty(id: string): Promise<void>;

  listValuations(propertyId?: string): Promise<Valuation[]>;
  addValuation(valuation: NewRecord<Valuation>): Promise<Valuation>;
  deleteValuation(id: string): Promise<void>;

  listTransactions(propertyId?: string): Promise<Transaction[]>;
  addTransaction(transaction: NewRecord<Transaction>): Promise<Transaction>;
  deleteTransaction(id: string): Promise<void>;

  listDocuments(propertyId: string): Promise<PropertyDocument[]>;
  addDocument(document: NewRecord<PropertyDocument>): Promise<PropertyDocument>;
  deleteDocument(id: string): Promise<void>;

  listAnalyses(): Promise<SavedAnalysis[]>;
  getAnalysis(id: string): Promise<SavedAnalysis | null>;
  saveAnalysis(analysis: NewRecord<SavedAnalysis>): Promise<SavedAnalysis>;
  deleteAnalysis(id: string): Promise<void>;

  listCostTemplates(): Promise<CostTemplate[]>;
  saveCostTemplate(template: NewRecord<CostTemplate>): Promise<CostTemplate>;
  deleteCostTemplate(id: string): Promise<void>;
}

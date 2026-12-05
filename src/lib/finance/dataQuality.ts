/**
 * Data completeness and source reliability.
 *
 * Users tag each key input as a confirmed fact, an estimate, or an
 * assumption. Values taken from a property listing are tagged as listing data:
 * stated by the seller or agent, not independently verified. These indicators are shown next to every analysis and used by
 * the comparison module, so a property analysed from guesses is never
 * presented with the same confidence as one analysed from documents.
 */
import { D, Decimal, ZERO } from './decimal';
import type { InvestmentInputs } from './inputs';

export type Provenance = 'confirmed' | 'listing' | 'estimate' | 'assumption';

/** How the purchase price was obtained. Asking prices are not transaction prices. */
export type PriceKind = 'asking' | 'offer' | 'agreed' | 'transaction';

/** How the current market value was obtained. */
export type ValuationKind = 'appraisal' | 'comparable_sales' | 'owner_estimate' | 'automated_estimate';

export type QualityField =
  | 'purchasePrice'
  | 'currentMarketValue'
  | 'areaSqm'
  | 'monthlyRent'
  | 'vacancyRate'
  | 'acquisitionCosts'
  | 'operatingExpenses'
  | 'financing';

/**
 * Weight of each field in the completeness and reliability scores. Price and
 * rent drive every headline metric, so they weigh most.
 */
export const QUALITY_FIELD_WEIGHTS: Readonly<Record<QualityField, number>> = {
  purchasePrice: 3,
  monthlyRent: 3,
  acquisitionCosts: 2,
  operatingExpenses: 2,
  vacancyRate: 1,
  currentMarketValue: 1,
  areaSqm: 1,
  financing: 1,
};

/** Reliability factor per provenance. Untagged values count as estimates. */
export const PROVENANCE_RELIABILITY: Readonly<Record<Provenance, number>> = {
  confirmed: 1,
  listing: 0.8,
  estimate: 0.6,
  assumption: 0.3,
};

export interface DataQualityInput {
  readonly inputs: InvestmentInputs;
  readonly provenance?: Partial<Record<QualityField, Provenance>>;
  /** Whether the investment uses a loan; when false, financing is not expected. */
  readonly expectsFinancing?: boolean;
}

export interface DataQuality {
  /** Weighted share of key fields that were provided (0–1). */
  readonly completeness: Decimal;
  /** Weighted reliability of the provided fields (0–1); 0 when nothing is provided. */
  readonly reliability: Decimal;
  readonly missing: readonly QualityField[];
  readonly provided: readonly QualityField[];
}

function isProvided(field: QualityField, inputs: InvestmentInputs): boolean {
  switch (field) {
    case 'purchasePrice':
      return D(inputs.purchasePrice).greaterThan(0);
    case 'monthlyRent':
      return D(inputs.monthlyRent).greaterThan(0);
    case 'currentMarketValue':
      return inputs.currentMarketValue !== undefined;
    case 'areaSqm':
      return inputs.areaSqm !== undefined;
    case 'vacancyRate':
      return inputs.vacancyRate !== undefined;
    case 'acquisitionCosts':
      return Object.values(inputs.acquisition ?? {}).some((v) => v !== undefined);
    case 'operatingExpenses':
      return Object.values(inputs.operatingExpenses ?? {}).some((v) => v !== undefined);
    case 'financing':
      return inputs.financing != null;
  }
}

export function assessDataQuality({ inputs, provenance = {}, expectsFinancing }: DataQualityInput): DataQuality {
  const leveraged = expectsFinancing ?? inputs.financing != null;
  const fields = (Object.keys(QUALITY_FIELD_WEIGHTS) as QualityField[]).filter((f) => f !== 'financing' || leveraged);

  let totalWeight = ZERO;
  let providedWeight = ZERO;
  let reliabilityWeighted = ZERO;
  const missing: QualityField[] = [];
  const provided: QualityField[] = [];

  for (const field of fields) {
    const weight = D(QUALITY_FIELD_WEIGHTS[field]);
    totalWeight = totalWeight.plus(weight);
    if (isProvided(field, inputs)) {
      provided.push(field);
      providedWeight = providedWeight.plus(weight);
      const factor = PROVENANCE_RELIABILITY[provenance[field] ?? 'estimate'];
      reliabilityWeighted = reliabilityWeighted.plus(weight.times(factor));
    } else {
      missing.push(field);
    }
  }

  return {
    completeness: totalWeight.isZero() ? ZERO : providedWeight.dividedBy(totalWeight),
    reliability: providedWeight.isZero() ? ZERO : reliabilityWeighted.dividedBy(providedWeight),
    missing,
    provided,
  };
}

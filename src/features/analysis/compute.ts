/**
 * Runs the deterministic engine for one analysis. Pure: the same inputs
 * always give the same results. No AI or network is involved.
 */
import {
  analyzeInvestment,
  assessDataQuality,
  assessRiskFlags,
  D,
  projectInvestment,
  runScenarios,
  type DataQuality,
  type InvestmentAnalysis,
  type InvestmentInputs,
  type PriceKind,
  type Projection,
  type Provenance,
  type QualityField,
  type RiskFlag,
  type ScenarioKind,
} from '@/lib/finance';

export interface AnalysisResults {
  readonly analysis: InvestmentAnalysis;
  readonly projection: Projection;
  readonly scenarios: Readonly<Record<ScenarioKind, Projection>> | null;
  readonly quality: DataQuality;
  readonly flags: readonly RiskFlag[];
}

export type ComputeOutcome = { readonly ok: true; readonly results: AnalysisResults } | { readonly ok: false; readonly error: Error };

export function computeResults(args: {
  inputs: InvestmentInputs;
  provenance?: Partial<Record<QualityField, Provenance>>;
  priceKind?: PriceKind;
  horizonYears: number;
  withScenarios: boolean;
}): ComputeOutcome {
  try {
    const { inputs } = args;
    const analysis = analyzeInvestment(inputs);
    const projection = projectInvestment(inputs, args.horizonYears);
    const quality = assessDataQuality({ inputs, provenance: args.provenance });
    const flags = assessRiskFlags({
      analysis,
      projection,
      dataQuality: quality,
      vacancyRate: inputs.vacancyRate === undefined ? undefined : D(inputs.vacancyRate),
      reportingCurrency: inputs.currencyContext?.reportingCurrency,
      rentProvenance: args.provenance?.monthlyRent,
      priceKind: args.priceKind,
    });
    const scenarios = args.withScenarios ? runScenarios(inputs, args.horizonYears) : null;
    return { ok: true, results: { analysis, projection, scenarios, quality, flags } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e : new Error(String(e)) };
  }
}

/** Holding period from the inputs, capped by the plan's projection limit. */
export function defaultHorizon(inputs: InvestmentInputs, maxYears: number): number {
  const wanted = inputs.assumptions?.holdingPeriodYears ?? 10;
  return Math.max(1, Math.min(wanted, maxYears));
}

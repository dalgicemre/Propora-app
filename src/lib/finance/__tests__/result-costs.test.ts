import { isOccupancyVariable, MissingCostBaseError, resolveCost } from '../costs';
import { D } from '../decimal';
import { mapMetric, ok, unavailable, valueOr } from '../result';

describe('metric results', () => {
  it('maps available values and preserves notes', () => {
    const m = mapMetric(ok(D(2), ['basis_purchase_price']), (v) => v.times(3));
    expect(m.ok && m.value.toString()).toBe('6');
    expect(m.ok && m.notes).toEqual(['basis_purchase_price']);
  });

  it('passes unavailable results through unchanged', () => {
    const m = mapMetric(unavailable<number>('no_debt', 'detail'), (v: number) => v + 1);
    expect(m).toEqual({ ok: false, reason: 'no_debt', detail: 'detail' });
    expect(valueOr(m, 0)).toBe(0);
    expect(valueOr(ok(5), 0)).toBe(5);
  });
});

describe('cost resolution', () => {
  it('resolves fixed and percentage costs', () => {
    expect(resolveCost(undefined, {}).isZero()).toBe(true);
    expect(resolveCost({ kind: 'fixed', amount: '99.5' }, {}).toString()).toBe('99.5');
    expect(resolveCost({ kind: 'percent', rate: '0.1', base: 'purchase_price' }, { purchase_price: D(1000) }).toString()).toBe(
      '100',
    );
  });

  it('throws when the base is not available in the context', () => {
    expect(() => resolveCost({ kind: 'percent', rate: '0.1', base: 'sale_price' }, {})).toThrow(MissingCostBaseError);
  });

  it('identifies occupancy-variable costs', () => {
    expect(isOccupancyVariable({ kind: 'percent', rate: 0.08, base: 'effective_rent' })).toBe(true);
    expect(isOccupancyVariable({ kind: 'percent', rate: 0.08, base: 'scheduled_rent' })).toBe(false);
    expect(isOccupancyVariable({ kind: 'fixed', amount: 1 })).toBe(false);
    expect(isOccupancyVariable(undefined)).toBe(false);
  });
});

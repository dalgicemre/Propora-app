import { emptyPropertyForm, propertyFormFrom, validatePropertyForm, withCountry, type PropertyForm } from '../form';

const valid = (): PropertyForm => ({
  ...emptyPropertyForm('EUR'),
  name: 'Lisbon flat',
  country: 'PT',
  purchasePrice: '250000',
});

describe('property form', () => {
  it('requires a name, country and positive price', () => {
    const result = validatePropertyForm(emptyPropertyForm('EUR'), 2026);
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors).toMatchObject({ name: 'required', country: 'required', purchasePrice: 'required' });
  });

  it('accepts a minimal property and trims text', () => {
    const result = validatePropertyForm({ ...valid(), name: '  Lisbon flat  ', city: ' ' }, 2026);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.record.name).toBe('Lisbon flat');
    expect(result.record.city).toBeUndefined();
    expect(result.record.mortgage).toBeUndefined();
  });

  it('keeps ownership share between 0 and 100%', () => {
    const result = validatePropertyForm({ ...valid(), ownershipShare: '1.5' }, 2026);
    expect(result.valid).toBe(false);
  });

  it('validates the mortgage only when the property has one', () => {
    const missing = validatePropertyForm({ ...valid(), hasMortgage: true }, 2026);
    expect(missing.valid).toBe(false);
    if (!missing.valid) {
      expect(missing.errors['mortgage.principal']).toBe('required');
      expect(missing.errors['mortgage.startDate']).toBe('required');
    }
    const ok = validatePropertyForm(
      { ...valid(), hasMortgage: true, mortgage: { ...valid().mortgage, principal: '150000', rate: '0.035', startDate: '2024-03-01' } },
      2026,
    );
    expect(ok.valid).toBe(true);
    if (ok.valid) expect(ok.record.mortgage).toMatchObject({ originalPrincipal: '150000', termYears: 25 });
  });

  it('rejects interest-only years longer than the term', () => {
    const result = validatePropertyForm(
      {
        ...valid(),
        hasMortgage: true,
        mortgage: { ...valid().mortgage, principal: '1', rate: '0.03', startDate: '2024-01-01', termYears: '10', interestOnlyYears: '12' },
      },
      2026,
    );
    expect(!result.valid && result.errors['mortgage.interestOnlyYears']).toBe('interest_only_exceeds_term');
  });

  it('returns the current value as an initial valuation only for new properties', () => {
    const created = validatePropertyForm({ ...valid(), currentValue: '270000' }, 2026);
    expect(created.valid && created.initialValuation).toBe('270000');
    const edited = validatePropertyForm({ ...valid(), id: 'p1', currentValue: '270000' }, 2026);
    expect(edited.valid && edited.initialValuation).toBeUndefined();
  });

  it('suggests the country currency until a price is entered', () => {
    expect(withCountry(emptyPropertyForm('EUR'), 'TR').currency).toBe('TRY');
    expect(withCountry({ ...emptyPropertyForm('EUR'), purchasePrice: '1' }, 'TR').currency).toBe('EUR');
  });

  it('round-trips a saved property', () => {
    const result = validatePropertyForm({ ...valid(), rooms: '3', rentDueDay: '5' }, 2026);
    if (!result.valid) throw new Error('expected valid');
    const p = { ...result.record, id: 'p1', createdAt: 'x', updatedAt: 'x' };
    const form = propertyFormFrom(p);
    expect(form.rooms).toBe('3');
    expect(form.rentDueDay).toBe('5');
    expect(validatePropertyForm(form, 2026).valid).toBe(true);
  });
});

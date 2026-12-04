import { normalizeOpportunityStatus, OPPORTUNITY_STATUSES } from '@/domain/types';

describe('opportunity pipeline stages', () => {
  it('has the nine stages in pipeline order', () => {
    expect(OPPORTUNITY_STATUSES).toEqual([
      'discovered',
      'under_review',
      'contacted_agent',
      'viewing_scheduled',
      'negotiating',
      'offer_submitted',
      'due_diligence',
      'purchased',
      'rejected',
    ]);
  });

  it('keeps current stages unchanged', () => {
    for (const s of OPPORTUNITY_STATUSES) expect(normalizeOpportunityStatus(s)).toBe(s);
  });

  it('maps stages saved by earlier builds, the same way as the database migration', () => {
    expect(normalizeOpportunityStatus('researching')).toBe('discovered');
    expect(normalizeOpportunityStatus('shortlisted')).toBe('under_review');
    expect(normalizeOpportunityStatus('offer_made')).toBe('offer_submitted');
  });

  it('never drops a record with an unknown stage', () => {
    expect(normalizeOpportunityStatus('something-else')).toBe('discovered');
  });
});

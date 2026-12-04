import { render, screen } from '@testing-library/react-native';

import { MetricTile } from '@/components/ui';
import '@/i18n';
import { ok, unavailable } from '@/lib/finance/result';

describe('MetricTile', () => {
  it('shows the formatted value', async () => {
    await render(<MetricTile label="Net yield" value="4.20%" metric={ok(0.042)} />);
    expect(screen.getByText('4.20%')).toBeTruthy();
  });

  it('explains why a metric is unavailable instead of showing zero', async () => {
    await render(<MetricTile label="IRR" value={null} metric={unavailable<number>('multiple_solutions', 'detail')} />);
    expect(screen.getByText('Not available')).toBeTruthy();
    expect(screen.getByText(/more than one rate fits/)).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });
});

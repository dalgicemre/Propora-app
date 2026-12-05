import { fireEvent, render, screen } from '@testing-library/react-native';

import { ListingCard } from '@/components/lists/ListingCard';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import type { Listing } from '@/features/listings/types';
import '@/i18n';

const demo = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === 'sofia-001')!;
const live: Listing = {
  ...demo,
  id: 'partner:123',
  externalId: '123',
  source: { id: 'partner', name: 'Licensed partner feed', kind: 'live' },
  url: 'https://example.com/listing/123',
  photos: [{ uri: 'https://example.com/photo.jpg' }],
};

describe('ListingCard', () => {
  it('shows the asking price, neighbourhood, area, bedrooms, parking and source', async () => {
    await render(<ListingCard listing={demo} onPress={() => {}} />);
    expect(screen.getByText('€129,000')).toBeTruthy();
    expect(screen.getByText('Mladost 1, Sofia')).toBeTruthy();
    expect(screen.getByText('64 m²')).toBeTruthy();
    expect(screen.getByText('1 bedroom')).toBeTruthy();
    expect(screen.getByText('Parking space')).toBeTruthy();
    expect(screen.getByText('Source: PROPORA demo listings')).toBeTruthy();
  });

  it('labels demo listings and shows a placeholder when there is no photo', async () => {
    await render(<ListingCard listing={demo} onPress={() => {}} />);
    expect(screen.getByText('Demo listing')).toBeTruthy();
    expect(screen.getByTestId('listing-no-photo')).toBeTruthy();
    expect(screen.queryByTestId('listing-photo')).toBeNull();
  });

  it('shows the photo when the listing has one, and no demo label for a live listing', async () => {
    await render(<ListingCard listing={live} onPress={() => {}} />);
    expect(screen.getByTestId('listing-photo')).toBeTruthy();
    expect(screen.queryByText('Demo listing')).toBeNull();
    expect(screen.getByText('Source: Licensed partner feed')).toBeTruthy();
  });

  it('opens the listing when tapped', async () => {
    const onPress = jest.fn();
    await render(<ListingCard listing={demo} onPress={onPress} />);
    fireEvent.press(screen.getByTestId('listing-sofia-001'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

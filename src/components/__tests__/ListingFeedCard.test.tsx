import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import { SOFIA_REFERENCE_LISTINGS } from '@/features/listings/demo/sofiaReference';
import { defaultFilters } from '@/features/listings/store';
import { i18n } from '@/i18n';

const [floor3] = SOFIA_REFERENCE_LISTINGS;
const madeUp = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === 'sofia-001')!;
const criteria = { ...defaultFilters(SOFIA), parking: 'preferred' as const };

beforeAll(async () => {
  await i18n.changeLanguage('tr');
});

describe('ListingFeedCard', () => {
  it('shows the price, price per m², place, facts, labelled floor plan and what the source states about parking', async () => {
    await render(<ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved={false} onOpen={() => {}} onOpenSource={() => {}} onToggleSave={() => {}} onSimilar={() => {}} />);
    expect(screen.getByTestId('card-price')).toHaveTextContent('139.584 €');
    expect(screen.getByTestId('card-per-sqm')).toHaveTextContent('2.400 €/m²');
    expect(screen.getByTestId('card-facts')).toHaveTextContent('1+1 · 58,16 m² · 3. kat · Lux Building 9');
    expect(screen.getByTestId('card-photo-kind')).toHaveTextContent('Kat planı');
    expect(screen.getByTestId('card-parking')).toHaveTextContent('Otopark bilgisi belirtilmemiş');
    expect(screen.getByTestId('card-source')).toHaveTextContent(/^Bulgarian Properties · örnek seçki, /);
  });

  it('opens the exact source listing, and says when it is saved', async () => {
    const onOpenSource = jest.fn();
    const { rerender } = await render(
      <ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved={false} onOpen={() => {}} onOpenSource={onOpenSource} onToggleSave={() => {}} />,
    );
    await fireEvent.press(screen.getByTestId('card-source-link'));
    expect(onOpenSource).toHaveBeenCalledWith(floor3!.url);
    expect(screen.queryByText('Kısa listende')).toBeNull();
    await rerender(<ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved onOpen={() => {}} onOpenSource={onOpenSource} onToggleSave={() => {}} />);
    expect(screen.getByText('Kısa listende')).toBeTruthy();
  });

  it('shows a neutral placeholder without a photo, and no source link where there is none', async () => {
    await render(<ListingFeedCard listing={madeUp} testID="card" criteria={criteria} saved={false} onOpen={() => {}} onOpenSource={() => {}} onToggleSave={() => {}} />);
    expect(screen.getByTestId('card-photo-none')).toHaveTextContent('Fotoğraf yok');
    expect(screen.queryByTestId('card-source-link')).toBeNull();
    expect(screen.getByTestId('card-source')).toHaveTextContent(/gerçek ilan değil · asıl ilana bağlantı yok$/);
  });
});

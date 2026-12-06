import { fireEvent, render, screen } from '@testing-library/react-native';

import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import { SOFIA_REFERENCE_LISTINGS } from '@/features/listings/demo/sofiaReference';
import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { defaultFilters } from '@/features/listings/store';
import { withinTerms } from '@/features/listings/terms';
import type { Listing } from '@/features/listings/types';
import { i18n } from '@/i18n';

const [floor3] = SOFIA_REFERENCE_LISTINGS;
const madeUp = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === 'sofia-001')!;
const criteria = { ...defaultFilters(SOFIA), parking: 'preferred' as const };

/** Made up for this test: a search result whose source allows only a title and a link (example.com is reserved for examples). */
const linkOnly: Listing = withinTerms({
  id: 'test-links:1',
  source: { id: 'test-links', name: 'Test Links', kind: 'live', terms: { show: [] } },
  externalId: '1',
  url: 'https://www.example.com/listing/1',
  title: 'Made-up two-room flat near a park',
  propertyType: 'apartment',
  market: 'test',
  country: 'PT',
  city: 'Lisbon',
  neighborhood: 'Alfama',
  price: '250000',
  currency: 'EUR',
  areaSqm: '60',
  bedrooms: 1,
  parking: 'garage',
  photos: [{ uri: 'https://www.example.com/photo.jpg' }],
  retrievedAt: '2026-12-05T09:00:00Z',
});

/** Made up for this test: a source that allows price and facts, but not its photos. */
const textOnly: Listing = withinTerms({ ...floor3!, id: 'test-text:1', source: { id: 'test-text', name: 'Test Text', kind: 'live', terms: { show: ['price', 'facts'] } } });

/** Made up for this test, in the shape the bailiffs' register gives: a public auction, its photos at the source. */
const auction: Listing = {
  id: 'bcpea:900001',
  source: { id: 'bcpea', name: 'BCPEA public sales register', kind: 'live', website: 'https://sales.bcpea.org', terms: { show: ['price', 'facts'] } },
  externalId: '900001',
  url: 'https://sales.bcpea.org/properties/900001',
  title: 'Двустаен апартамент',
  propertyType: 'apartment',
  market: 'sofia',
  country: 'BG',
  city: 'Sofia',
  neighborhood: 'Изгрев',
  price: '136880.00',
  currency: 'EUR',
  areaSqm: '64.40',
  rooms: 2,
  bedrooms: 1,
  floor: 18,
  parking: 'not_stated',
  photos: [],
  withheld: ['photos'],
  retrievedAt: '2026-12-06T10:52:12.910Z',
  sale: { kind: 'public_auction', biddingFrom: '2026-12-18', biddingTo: '2027-01-18', opensAt: '19.01.2027 09:00' },
};

beforeAll(async () => {
  await i18n.changeLanguage('tr');
});

const noop = () => {};

describe('ListingFeedCard', () => {
  it('shows the price, price per m², place, facts, labelled floor plan and what the source states about parking', async () => {
    await render(<ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={noop} onToggleSave={noop} onSimilar={noop} />);
    expect(screen.getByTestId('card-price')).toHaveTextContent('139.584 €');
    expect(screen.getByTestId('card-per-sqm')).toHaveTextContent('2.400 €/m²');
    expect(screen.getByTestId('card-facts')).toHaveTextContent('1+1 · 58,16 m² · 3. kat · Lux Building 9');
    expect(screen.getByTestId('card-photo-kind')).toHaveTextContent('Kat planı');
    expect(screen.getByTestId('card-parking')).toHaveTextContent('Otopark bilgisi belirtilmemiş');
    // The source by name, and the site the link goes to.
    expect(screen.getByTestId('card-source')).toHaveTextContent(/^Bulgarian Properties · bulgarianproperties\.com · örnek seçki, /);
  });

  it('opens the exact source listing, and says when it is saved', async () => {
    const onOpenSource = jest.fn();
    const { rerender } = await render(<ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={onOpenSource} onToggleSave={noop} />);
    await fireEvent.press(screen.getByTestId('card-source-link'));
    expect(onOpenSource).toHaveBeenCalledWith(floor3!.url);
    expect(screen.queryByText('Kısa listende')).toBeNull();
    await rerender(<ListingFeedCard listing={floor3!} testID="card" criteria={criteria} saved onOpen={noop} onOpenSource={onOpenSource} onToggleSave={noop} />);
    expect(screen.getByText('Kısa listende')).toBeTruthy();
  });

  it('sets a home without a photo as text, with no empty picture frame, and no source link where there is none', async () => {
    await render(<ListingFeedCard listing={madeUp} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={noop} onToggleSave={noop} onSimilar={noop} />);
    expect(screen.queryByTestId('card-photo')).toBeNull();
    expect(screen.getByTestId('card-panel')).toBeTruthy();
    expect(screen.getByTestId('card-absence')).toHaveTextContent('Fotoğraf yok');
    expect(screen.getByTestId('card-similar')).toBeTruthy();
    expect(screen.queryByTestId('card-source-link')).toBeNull();
    expect(screen.getByTestId('card-source')).toHaveTextContent(/gerçek ilan değil · asıl ilana bağlantı yok$/);
  });

  it('says the photos are at the source when its terms keep them off the app', async () => {
    await render(<ListingFeedCard listing={textOnly} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={noop} onToggleSave={noop} />);
    expect(screen.getByTestId('card-price')).toHaveTextContent('139.584 €');
    expect(screen.getByTestId('card-absence')).toHaveTextContent('Fotoğraflar ilanda');
    expect(screen.getByTestId('card-source-name')).toHaveTextContent('Test Text · bulgarianproperties.com');
  });

  it('shows a link-only result as its title, place, source and link, with nothing filled in', async () => {
    const onOpen = jest.fn();
    const onOpenSource = jest.fn();
    await render(<ListingFeedCard listing={linkOnly} testID="card" criteria={criteria} saved={false} onOpen={onOpen} onOpenSource={onOpenSource} onToggleSave={noop} onSimilar={noop} />);
    expect(screen.getByTestId('card-title')).toHaveTextContent('Made-up two-room flat near a park');
    expect(screen.getByTestId('card-place')).toHaveTextContent('Alfama, Lizbon');
    expect(screen.getByTestId('card-source-name')).toHaveTextContent('Test Links · example.com');
    // The price the source holds is not shown, and nothing stands in for it.
    expect(screen.getByTestId('card-price')).toHaveTextContent('Fiyat ilanda');
    expect(screen.queryByText(/250/)).toBeNull();
    expect(screen.getByTestId('card-absence')).toHaveTextContent('Fotoğraflar ve ayrıntılar ilanda');
    expect(screen.queryByTestId('card-facts')).toBeNull();
    // Nothing to compare on, so no "Benzerlerini bul"; tapping the card opens the source.
    expect(screen.queryByTestId('card-similar')).toBeNull();
    await fireEvent.press(screen.getByTestId('card-details'));
    expect(onOpenSource).toHaveBeenCalledWith('https://www.example.com/listing/1');
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.getByTestId('card-source-link')).toBeTruthy();
  });
  it('shows a public auction with its starting price, bidding dates, the source, its last check and the original link', async () => {
    const onOpenSource = jest.fn();
    await render(<ListingFeedCard listing={auction} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={onOpenSource} onToggleSave={noop} />);
    expect(screen.getByTestId('card-price')).toHaveTextContent('136.880 €');
    expect(screen.getByTestId('card-sale')).toHaveTextContent(/^İcra satışı · başlangıç fiyatı · Teklifler 18 Ara 2026 – 18 Oca 2027$/);
    expect(screen.getByTestId('card-place')).toHaveTextContent('Изгрев, Sofya');
    expect(screen.getByTestId('card-facts')).toHaveTextContent('1+1 · 64,40 m² · 18. kat');
    expect(screen.getByTestId('card-parking')).toHaveTextContent('Otopark bilgisi belirtilmemiş');
    expect(screen.getByTestId('card-absence')).toHaveTextContent('Fotoğraflar ilanda');
    expect(screen.getByTestId('card-source')).toHaveTextContent(/^BCPEA icra satış sicili · sales\.bcpea\.org · son kontrol 6 Ara 2026/);
    expect(screen.getByTestId('card-source-link')).toHaveTextContent('Orijinal ilanı aç');
    await fireEvent.press(screen.getByTestId('card-source-link'));
    expect(onOpenSource).toHaveBeenCalledWith('https://sales.bcpea.org/properties/900001');
  });

  it('says plainly when the source states no rooms or floor area', async () => {
    const { rooms: _r, bedrooms: _b, areaSqm: _a, ...unstated } = auction;
    await render(<ListingFeedCard listing={unstated} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={noop} onToggleSave={noop} />);
    expect(screen.getByTestId('card-facts')).toHaveTextContent('Oda sayısı belirtilmemiş · Alan belirtilmemiş · 18. kat');
  });

  it('keeps the link to every source of a merged home', async () => {
    const onOpenSource = jest.fn();
    const merged: Listing = { ...floor3!, alsoListedAt: [{ id: 'other:1', source: { id: 'other', name: 'Other Agency', kind: 'demo' }, url: 'https://www.example.com/other/1', price: '139000', currency: 'EUR' }] };
    await render(<ListingFeedCard listing={merged} testID="card" criteria={criteria} saved={false} onOpen={noop} onOpenSource={onOpenSource} onToggleSave={noop} />);
    expect(screen.getByTestId('card-source')).toHaveTextContent(/ve 1 kaynakta daha/);
    await fireEvent.press(screen.getByTestId('card-source-link'));
    await fireEvent.press(screen.getByTestId('card-copy-link-1'));
    expect(onOpenSource.mock.calls).toEqual([[floor3!.url], ['https://www.example.com/other/1']]);
    expect(screen.getByTestId('card-copy-link-1')).toHaveTextContent('Other Agency ilanını aç');
  });
});

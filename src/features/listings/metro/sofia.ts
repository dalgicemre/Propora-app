/**
 * Sofia metro stations, used to rank listings by distance to the metro.
 *
 * Source: the public GTFS data of the Sofia Urban Mobility Centre / Sofia
 * Municipality ("Transit data: Sofia Traffic / Sofia Municipality"), licensed
 * CC BY 4.0, which allows commercial use with attribution. The coordinates
 * were read on 5 December 2026 from the station pages of sofiametro.bg, which
 * show the GTFS station coordinates. Rounded to 5 decimals (about 1 m).
 *
 * Left out because no coordinates could be confirmed: Mladost 1 and
 * Inter Expo Center – Tsarigradsko Shose (their pages show none), and
 * Ovcha Kupel II (its page repeats the coordinates of Ovcha Kupel). A listing
 * near one of them is measured to the next station in this list, so its
 * distance can be overstated; the app says so when that station is nearest.
 *
 * Refresh from the official GTFS (stops.txt) before a live launch.
 */
export interface MetroStation {
  readonly id: string;
  readonly name: string;
  /** Bulgarian name as it appears on the network. */
  readonly nameBg: string;
  readonly lines: readonly ('M1' | 'M2' | 'M3' | 'M4')[];
  readonly lat: number;
  readonly lon: number;
}

export const METRO_ATTRIBUTION = 'Sofia Urban Mobility Centre / Sofia Municipality GTFS, CC BY 4.0';
export const METRO_DATA_DATE = '2026-12-05';

/** Stations without confirmed coordinates; see the note above. */
export const METRO_STATIONS_MISSING = ['Mladost 1', 'Inter Expo Center – Tsarigradsko Shose', 'Ovcha Kupel II'] as const;

export const SOFIA_METRO_STATIONS: readonly MetroStation[] = [
  { id: 'akad-teodorov-balan', name: 'Akad. Aleksandar Teodorov-Balan', nameBg: 'Акад. Ал. Теодоров - Балан', lines: ['M1'], lat: 42.64135, lon: 23.37299 },
  { id: 'aleksandar-malinov', name: 'Aleksandar Malinov', nameBg: 'Александър Малинов', lines: ['M1'], lat: 42.64685, lon: 23.37613 },
  { id: 'beli-dunav', name: 'Beli Dunav', nameBg: 'Бели Дунав', lines: ['M2'], lat: 42.7352, lon: 23.29313 },
  { id: 'bessarabia', name: 'Bessarabia', nameBg: 'Бесарабия', lines: ['M3'], lat: 42.70854, lon: 23.37114 },
  { id: 'bulgaria', name: 'Bulgaria', nameBg: 'Бул. България', lines: ['M3'], lat: 42.67939, lon: 23.30098 },
  { id: 'business-park', name: 'Business Park', nameBg: 'Бизнес парк', lines: ['M1'], lat: 42.62987, lon: 23.37307 },
  { id: 'central-railway-station', name: 'Central Railway Station', nameBg: 'Централна жп гара', lines: ['M2'], lat: 42.71017, lon: 23.32223 },
  { id: 'druzhba', name: 'Druzhba', nameBg: 'Дружба', lines: ['M4'], lat: 42.65874, lon: 23.39456 },
  { id: 'european-union', name: 'European Union', nameBg: 'Европейски съюз', lines: ['M2'], lat: 42.67854, lon: 23.32179 },
  { id: 'gm-dimitrov', name: 'G. M. Dimitrov', nameBg: 'Г. М. Димитров', lines: ['M1', 'M4'], lat: 42.66323, lon: 23.35722 },
  { id: 'gen-vladimir-vazov', name: 'Gen. Vladimir Vazov', nameBg: 'Ген. Владимир Вазов', lines: ['M3'], lat: 42.71068, lon: 23.38448 },
  { id: 'georgi-asparuhov-stadium', name: 'Georgi Asparuhov Stadium', nameBg: 'Стадион Георги Аспарухов', lines: ['M3'], lat: 42.7054, lon: 23.36001 },
  { id: 'gorna-banya', name: 'Gorna Banya', nameBg: 'Горна баня', lines: ['M3'], lat: 42.6827, lon: 23.24194 },
  { id: 'hadzhi-dimitar', name: 'Hadzhi Dimitar', nameBg: 'Хаджи Димитър', lines: ['M3'], lat: 42.70271, lon: 23.35265 },
  { id: 'han-kubrat', name: 'Han Kubrat', nameBg: 'Хан Кубрат', lines: ['M2'], lat: 42.72242, lon: 23.30705 },
  { id: 'iskarsko-shose', name: 'Iskarsko Shose', nameBg: 'Искърско шосе', lines: ['M4'], lat: 42.66806, lon: 23.40233 },
  { id: 'james-bourchier', name: 'James Bourchier', nameBg: 'Джеймс Баучер', lines: ['M2'], lat: 42.67225, lon: 23.32128 },
  { id: 'joliot-curie', name: 'Joliot-Curie', nameBg: 'Жолио Кюри', lines: ['M1', 'M4'], lat: 42.67146, lon: 23.35079 },
  { id: 'knyaginya-maria-luisa', name: 'Knyaginya Maria Luisa', nameBg: 'Княгиня Мария Луиза', lines: ['M2'], lat: 42.71418, lon: 23.31301 },
  { id: 'konstantin-velichkov', name: 'Konstantin Velichkov', nameBg: 'Константин Величков', lines: ['M1', 'M4'], lat: 42.70186, lon: 23.29825 },
  { id: 'lavov-most', name: 'Lavov Most', nameBg: 'Лъвов мост', lines: ['M2'], lat: 42.70494, lon: 23.32376 },
  { id: 'lomsko-shose', name: 'Lomsko Shose', nameBg: 'Ломско шосе', lines: ['M2'], lat: 42.74046, lon: 23.28734 },
  { id: 'lyulin', name: 'Lyulin', nameBg: 'Люлин', lines: ['M1', 'M4'], lat: 42.71861, lon: 23.25678 },
  { id: 'medical-university', name: 'Medical University', nameBg: 'Медицински университет', lines: ['M3'], lat: 42.68678, lon: 23.31025 },
  { id: 'miziya', name: 'Miziya', nameBg: 'Мизия', lines: ['M3'], lat: 42.68383, lon: 23.25562 },
  { id: 'mladost-3', name: 'Mladost 3', nameBg: 'Младост III', lines: ['M4'], lat: 42.64652, lon: 23.38363 },
  { id: 'musagenitsa', name: 'Musagenitsa', nameBg: 'Мусагеница', lines: ['M1', 'M4'], lat: 42.65828, lon: 23.36488 },
  { id: 'nadezhda', name: 'Nadezhda', nameBg: 'Надежда', lines: ['M2'], lat: 42.72802, lon: 23.30093 },
  { id: 'national-palace-of-culture', name: 'National Palace of Culture (NDK)', nameBg: 'Национален дворец на културата', lines: ['M2'], lat: 42.68788, lon: 23.31897 },
  { id: 'national-palace-of-culture-2', name: 'National Palace of Culture II', nameBg: 'Национален дворец на културата II', lines: ['M3'], lat: 42.68896, lon: 23.31815 },
  { id: 'obelya', name: 'Obelya', nameBg: 'Обеля', lines: ['M2'], lat: 42.74108, lon: 23.27654 },
  { id: 'opalchenska', name: 'Opalchenska', nameBg: 'Опълченска', lines: ['M1', 'M4'], lat: 42.69981, lon: 23.31047 },
  { id: 'orlov-most', name: 'Orlov Most', nameBg: 'Орлов мост', lines: ['M3'], lat: 42.69057, lon: 23.33618 },
  { id: 'ovcha-kupel', name: 'Ovcha Kupel', nameBg: 'Овча купел', lines: ['M3'], lat: 42.68369, lon: 23.26996 },
  { id: 'serdika', name: 'Serdika', nameBg: 'Сердика', lines: ['M1', 'M4'], lat: 42.6978, lon: 23.32136 },
  { id: 'serdika-2', name: 'Serdika II', nameBg: 'Сердика II', lines: ['M2'], lat: 42.69875, lon: 23.32208 },
  { id: 'slivnitsa', name: 'Slivnitsa', nameBg: 'Сливница', lines: ['M1', 'M4'], lat: 42.72661, lon: 23.26148 },
  { id: 'sofia-airport', name: 'Sofia Airport', nameBg: 'Летище София', lines: ['M4'], lat: 42.68806, lon: 23.41613 },
  { id: 'sofia-university', name: 'Sofia University St. Kliment Ohridski', nameBg: 'СУ Св. Климент Охридски', lines: ['M1', 'M4'], lat: 42.69217, lon: 23.33476 },
  { id: 'sofiyska-sveta-gora', name: 'Sofiyska Sveta Gora', nameBg: 'Софийска Света гора', lines: ['M4'], lat: 42.67621, lon: 23.40992 },
  { id: 'st-patriarch-evtimiy', name: 'St. Patriarch Evtimiy', nameBg: 'Св. Патриарх Евтимий', lines: ['M3'], lat: 42.68812, lon: 23.32733 },
  { id: 'teatralna', name: 'Teatralna', nameBg: 'Театрална', lines: ['M3'], lat: 42.69675, lon: 23.34687 },
  { id: 'tsar-boris-iii', name: 'Tsar Boris III / Krasno Selo', nameBg: 'Бул. Цар Борис III/Красно село', lines: ['M3'], lat: 42.67878, lon: 23.28407 },
  { id: 'vardar', name: 'Vardar', nameBg: 'Вардар', lines: ['M1', 'M4'], lat: 42.70588, lon: 23.28489 },
  { id: 'vasil-levski-stadium', name: 'Vasil Levski Stadium', nameBg: 'Стадион Васил Левски', lines: ['M1', 'M4'], lat: 42.68613, lon: 23.33218 },
  { id: 'vitosha', name: 'Vitosha', nameBg: 'Витоша', lines: ['M2'], lat: 42.65931, lon: 23.31646 },
  { id: 'zapaden-park', name: 'Zapaden Park', nameBg: 'Западен парк', lines: ['M1', 'M4'], lat: 42.71121, lon: 23.27039 },
];

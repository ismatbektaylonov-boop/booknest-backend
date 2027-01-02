// Coordinates and time zones are from GeoNames. Display descriptions are original.
type SeedCity = readonly [
  name: string,
  slug: string,
  latitude: number,
  longitude: number,
  description: string,
  timezone?: string,
];

interface SeedCountry {
  name: string;
  slug: string;
  code: string;
  currency: string;
  timezone: string;
  description: string;
  featured?: boolean;
  cities: readonly SeedCity[];
}

export const marketplaceDestinations: readonly SeedCountry[] = [
  {
    name: 'South Korea',
    slug: 'south-korea',
    code: 'KR',
    currency: 'KRW',
    timezone: 'Asia/Seoul',
    featured: true,
    description:
      'Palace districts, coastal markets, and island trails make for varied stays.',
    cities: [
      [
        'Seoul',
        'seoul',
        37.566,
        126.9784,
        'Explore palace courtyards and neighborhoods on both sides of the Han River.',
      ],
      [
        'Busan',
        'busan',
        35.10168,
        129.03004,
        'Stay near the waterfront for beaches, fish markets, and harbor views.',
      ],
      [
        'Jeju',
        'jeju',
        33.50972,
        126.52194,
        'Use Jeju City as a base for volcanic trails and the island’s northern coast.',
      ],
    ],
  },
  {
    name: 'Japan',
    slug: 'japan',
    code: 'JP',
    currency: 'JPY',
    timezone: 'Asia/Tokyo',
    featured: true,
    description:
      'Make time for neighborhood inns, railway journeys, and temple gardens.',
    cities: [
      [
        'Tokyo',
        'tokyo',
        35.6895,
        139.69171,
        'Choose a neighborhood base for food halls, gardens, and museums.',
      ],
      [
        'Osaka',
        'osaka',
        34.69379,
        135.50107,
        'Plan evenings around canal walks and a stop for street food.',
      ],
      [
        'Kyoto',
        'kyoto',
        35.02107,
        135.75385,
        'Take early walks through quiet temple grounds and old residential lanes.',
      ],
    ],
  },
  {
    name: 'United Arab Emirates',
    slug: 'united-arab-emirates',
    code: 'AE',
    currency: 'AED',
    timezone: 'Asia/Dubai',
    description:
      'Coastal cities offer contemporary architecture and easy access to desert landscapes.',
    cities: [
      [
        'Dubai',
        'dubai',
        25.07725,
        55.30927,
        'Explore the creek’s trading districts and the newer shoreline.',
      ],
      [
        'Abu Dhabi',
        'abu-dhabi',
        24.45118,
        54.39696,
        'Combine museum visits with quiet time by the gulf.',
      ],
    ],
  },
  {
    name: 'France',
    slug: 'france',
    code: 'FR',
    currency: 'EUR',
    timezone: 'Europe/Paris',
    featured: true,
    description:
      'Choose between neighborhood stays in Paris and slower days on the Mediterranean coast.',
    cities: [
      [
        'Paris',
        'paris',
        48.85341,
        2.3488,
        'Spend a morning by the Seine and an afternoon in a neighborhood café.',
      ],
      [
        'Nice',
        'nice',
        43.70313,
        7.26608,
        'Walk between the pebble shoreline and the old town’s market streets.',
      ],
      [
        'Cannes',
        'cannes',
        43.55135,
        7.01275,
        'Explore the old harbor, hillside lanes, and beachfront promenade.',
      ],
    ],
  },
  {
    name: 'United Kingdom',
    slug: 'united-kingdom',
    code: 'GB',
    currency: 'GBP',
    timezone: 'Europe/London',
    description:
      'Find lively arts districts and walkable historic centers across several distinct regions.',
    cities: [
      [
        'London',
        'london',
        51.50853,
        -0.12574,
        'Cross the Thames for galleries, food markets, and riverside walks.',
      ],
      [
        'Manchester',
        'manchester',
        53.48095,
        -2.23743,
        'Discover music venues, industrial landmarks, and converted warehouses.',
      ],
      [
        'Edinburgh',
        'edinburgh',
        55.95206,
        -3.19648,
        'Follow the old town’s slopes from the castle to the park at Holyrood.',
      ],
    ],
  },
  {
    name: 'Türkiye',
    slug: 'turkiye',
    code: 'TR',
    currency: 'TRY',
    timezone: 'Europe/Istanbul',
    description:
      'Combine waterside city stays, Mediterranean beaches, and mornings in Cappadocia.',
    cities: [
      [
        'Istanbul',
        'istanbul',
        41.01384,
        28.94966,
        'Take a ferry between neighborhoods and explore streets above the Bosphorus.',
      ],
      [
        'Antalya',
        'antalya',
        36.90812,
        30.69556,
        'Stay near the old harbor or spend the day along the Mediterranean shore.',
      ],
      [
        'Göreme',
        'goreme',
        38.64284,
        34.82885,
        'Start near the village for walks through Cappadocia’s carved rock valleys.',
      ],
    ],
  },
  {
    name: 'Italy',
    slug: 'italy',
    code: 'IT',
    currency: 'EUR',
    timezone: 'Europe/Rome',
    description:
      'Link historic city centers by rail, with time for markets and meals along the way.',
    cities: [
      [
        'Rome',
        'rome',
        41.89193,
        12.51133,
        'Explore layers of history by walking between churches, ruins, and piazzas.',
      ],
      [
        'Milan',
        'milan',
        45.46427,
        9.18951,
        'Spend the day among design districts, galleries, and canal-side cafés.',
      ],
      [
        'Venice',
        'venice',
        45.43713,
        12.33265,
        'Set out on foot or by boat to find small squares and quiet lagoon views.',
      ],
    ],
  },
  {
    name: 'Uzbekistan',
    slug: 'uzbekistan',
    code: 'UZ',
    currency: 'UZS',
    timezone: 'Asia/Samarkand',
    description:
      'Travel between Silk Road cities for tilework, courtyard stays, and covered markets.',
    cities: [
      [
        'Tashkent',
        'tashkent',
        41.26465,
        69.21627,
        'Explore market halls and metro stations in the capital.',
        'Asia/Tashkent',
      ],
      [
        'Samarkand',
        'samarkand',
        39.65456,
        66.96445,
        'Leave time for tiled monuments and a walk through the bazaar.',
      ],
      [
        'Bukhara',
        'bukhara',
        39.77026,
        64.43069,
        'Stay near the old center and explore its trading domes on foot.',
      ],
    ],
  },
  {
    name: 'United States',
    slug: 'united-states',
    code: 'US',
    currency: 'USD',
    timezone: 'America/New_York',
    description:
      'Plan a city break around New York’s museums, the Southern California coast, or Miami’s waterfront neighborhoods.',
    cities: [
      [
        'New York',
        'new-york',
        40.71427,
        -74.00597,
        'Spend a morning in Central Park, then cross the East River for skyline views and neighborhood cafés.',
      ],
      [
        'Los Angeles',
        'los-angeles',
        34.05223,
        -118.24368,
        'Pair the galleries and markets of downtown with a walk along the Pacific coast.',
        'America/Los_Angeles',
      ],
      [
        'Miami',
        'miami',
        25.77427,
        -80.19366,
        'Make time for Cuban cafés in Little Havana and a walk beside Biscayne Bay.',
      ],
    ],
  },
  {
    name: 'Germany',
    slug: 'germany',
    code: 'DE',
    currency: 'EUR',
    timezone: 'Europe/Berlin',
    description:
      'Travel by rail between Berlin’s museums, Munich’s market squares, and Hamburg’s historic waterfront.',
    cities: [
      [
        'Berlin',
        'berlin',
        52.52437,
        13.41053,
        'Start on Museum Island, then follow the Spree to riverside parks and lively neighborhoods.',
      ],
      [
        'Munich',
        'munich',
        48.13743,
        11.57549,
        'Explore the old town and its food market before a walk through the English Garden.',
      ],
      [
        'Hamburg',
        'hamburg',
        53.55073,
        9.99302,
        'Follow the canals past brick warehouses and take a harbor ferry for views of the Elbe.',
      ],
    ],
  },
];

export const russia: SeedCountry = {
  name: 'Russia',
  slug: 'russia',
  code: 'RU',
  currency: 'RUB',
  timezone: 'Europe/Moscow',
  description:
    'Russia spans eastern Europe and northern Asia. Moscow is the starting point for this destination guide.',
  cities: [
    [
      'Moscow',
      'moscow',
      55.75204,
      37.61781,
      'Explore Moscow through its historic squares, art galleries, and parks along the Moskva River.',
    ],
  ],
};

export const destinations = [...marketplaceDestinations, russia];

export const categories = [
  [
    'Luxury Hotels',
    'luxury-hotels',
    'Hotels with extensive amenities and attentive service.',
  ],
  [
    'Beach Resorts',
    'beach-resorts',
    'Leisure stays with easy access to the shoreline.',
  ],
  [
    'Business Hotels',
    'business-hotels',
    'Hotels equipped for work trips and meetings.',
  ],
  [
    'Boutique Hotels',
    'boutique-hotels',
    'Smaller hotels with distinct design and character.',
  ],
  [
    'Mountain Resorts',
    'mountain-resorts',
    'Stays near mountain trails, ski areas, or elevated retreats.',
  ],
  ['Private Villas', 'private-villas', 'Entire residences for a private stay.'],
] as const;

export function seedCategoryFilter(name: string, slug: string) {
  return { $or: [{ categorySlug: slug }, { categoryName: name }] };
}

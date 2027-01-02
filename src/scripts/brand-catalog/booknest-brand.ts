import {
  BrandStatus,
  LocationPrecision,
  PropertyClassification,
} from '../../hotel-brand/brand.enums.js';

export const booknestBrand = {
  slug: 'booknest-hotels-and-resorts',
  name: 'BookNest Hotels & Resorts',
  shortDescription:
    'A fictional portfolio of five culturally distinct hotel concepts.',
  description:
    'BookNest imagines a family of five hotels joined by a shared architectural language and shaped by their individual cities.',
  tagline: 'One Architecture. Five Cultures.',
  story:
    'The portfolio begins with a flagship concept in Seoul. Four further concepts explore how one architectural vocabulary adapts to local materials, crafts, and ways of gathering.',
  philosophy: 'Inspired by culture. United by hospitality.',
  disclosure:
    'BookNest Hotels & Resorts is a fictional concept. It has no physical properties, hotel operations, or fulfilled reservations.',
  isFictional: true,
  status: BrandStatus.DRAFT,
  design: {
    background: '#FAF9F6',
    secondary: '#EDE8DF',
    primary: '#183B35',
    accent: '#C3A36B',
    text: '#202724',
  },
  media: [],
  translations: {
    uz: {
      shortDescription:
        'Beshta madaniyatga xos xayoliy mehmonxona konsepsiyasi.',
      description:
        'BookNest bir me’moriy uslubni baham ko‘ruvchi, lekin o‘z shaharlari ta’sirida shakllangan beshta mehmonxonani tasavvur qiladi.',
      tagline: 'Bir me’moriy uslub. Besh madaniyat.',
      story:
        'To‘plam Seuldagi bosh konsepsiyadan boshlanadi. Yana to‘rtta konsepsiya umumiy me’moriy uslubni mahalliy materiallar, hunarmandchilik va uchrashuv an’analariga moslashtiradi.',
      philosophy: 'Madaniyatdan ilhomlanib, mehmondo‘stlikda birlashamiz.',
      disclosure:
        'BookNest Hotels & Resorts — xayoliy konsepsiya. U haqiqiy mehmonxonalarga ega emas, ularni boshqarmaydi va bandlovlarni bajarmaydi.',
    },
    ko: {
      shortDescription: '다섯 지역의 문화를 담은 가상의 호텔 콘셉트입니다.',
      description:
        'BookNest는 하나의 건축 언어를 공유하면서 각 도시의 개성을 담은 다섯 호텔을 상상합니다.',
      tagline: '하나의 건축, 다섯 가지 문화.',
      story:
        '서울의 플래그십 콘셉트에서 출발해, 네 도시에서 현지 소재와 공예, 사람들이 모이는 방식에 맞춰 같은 건축 언어를 풀어냅니다.',
      philosophy: '문화에서 영감을 얻고, 환대로 하나가 됩니다.',
      disclosure:
        'BookNest Hotels & Resorts는 가상의 콘셉트입니다. 실제 호텔을 보유하거나 운영하지 않으며 예약을 이행하지 않습니다.',
    },
    ru: {
      shortDescription:
        'Вымышленная коллекция из пяти гостиничных концепций, вдохновлённых местной культурой.',
      description:
        'BookNest представляет пять воображаемых отелей, объединённых общим архитектурным языком и особенностями своих городов.',
      tagline: 'Одна архитектура. Пять культур.',
      story:
        'Коллекция начинается с флагманского проекта в Сеуле. В четырёх других городах общий архитектурный язык переосмысляется через местные материалы, ремёсла и традиции общения.',
      philosophy: 'Вдохновлены культурой. Объединены гостеприимством.',
      disclosure:
        'BookNest Hotels & Resorts — вымышленная концепция. У неё нет реальных отелей, гостиничной деятельности или исполняемых бронирований.',
    },
    ja: {
      shortDescription: '五つの地域文化を取り入れた架空のホテル構想です。',
      description:
        'BookNestは、共通の建築様式をもちながら、それぞれの街の個性を反映した五つのホテルを構想しています。',
      tagline: '一つの建築、五つの文化。',
      story:
        'ソウルの旗艦コンセプトから始まり、ほかの四都市では共通の建築様式を地域の素材や工芸、人々の集い方に合わせて展開します。',
      philosophy: '文化に学び、もてなしでつながる。',
      disclosure:
        'BookNest Hotels & Resortsは架空の構想です。実在のホテルや運営事業はなく、宿泊予約は履行されません。',
    },
  },
} as const;

const propertyClassification = PropertyClassification.BRAND_DEMO;
const locationPrecision = LocationPrecision.CITY_LEVEL;
const architecture =
  'Shared rhythmic facades, quiet courtyards, and warm material transitions.';
const disclosure =
  'Fictional hotel concept. The map marker represents the city. BookNest offers demo reservations only.';

export const booknestBranches = [
  {
    name: 'BookNest Seoul',
    slug: 'booknest-seoul',
    country: 'KR',
    city: 'seoul',
    flagship: true,
    displayOrder: 1,
    currency: 'KRW',
    interior: 'Korean Contemporary Luxury',
  },
  {
    name: 'BookNest London',
    slug: 'booknest-london',
    country: 'GB',
    city: 'london',
    flagship: false,
    displayOrder: 2,
    currency: 'GBP',
    interior: 'British Timeless Elegance',
  },
  {
    name: 'BookNest Tashkent',
    slug: 'booknest-tashkent',
    country: 'UZ',
    city: 'tashkent',
    flagship: false,
    displayOrder: 3,
    currency: 'UZS',
    interior: 'Modern Silk Road Heritage',
  },
  {
    name: 'BookNest Tokyo',
    slug: 'booknest-tokyo',
    country: 'JP',
    city: 'tokyo',
    flagship: false,
    displayOrder: 4,
    currency: 'JPY',
    interior: 'Japanese Zen Luxury',
  },
  {
    name: 'BookNest Moscow',
    slug: 'booknest-moscow',
    country: 'RU',
    city: 'moscow',
    flagship: false,
    displayOrder: 5,
    currency: 'RUB',
    interior: 'Modern Imperial Elegance',
  },
].map((branch) => ({
  ...branch,
  architecture,
  disclosure,
  propertyClassification,
  locationPrecision,
}));

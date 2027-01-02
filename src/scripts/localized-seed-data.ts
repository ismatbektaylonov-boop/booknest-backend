import { Locale } from '../i18n/locale.js';
import type { Translations } from '../i18n/translated-text.js';

type Copy = readonly [name: string, description?: string];
type SeedText = Translations<'name' | 'description'>;

export function requireSeedText(
  copies: Readonly<Record<string, SeedText>>,
  key: string,
): SeedText {
  const copy = copies[key];
  if (!copy) throw new Error('Localization seed is missing an expected entry');
  return copy;
}

function texts(
  uz: Copy,
  ko: Copy,
  ru: Copy,
  ja: Copy,
): Translations<'name' | 'description'> {
  const text = ([name, description]: Copy) => ({
    name: name.normalize('NFC'),
    ...(description && { description: description.normalize('NFC') }),
  });
  return {
    [Locale.uz]: text(uz),
    [Locale.ko]: text(ko),
    [Locale.ru]: text(ru),
    [Locale.ja]: text(ja),
  };
}

function names(uz: string, ko: string, ru: string, ja: string) {
  return texts([uz], [ko], [ru], [ja]);
}

// English remains in the existing canonical seed data.
export const countryText = {
  RU: texts(
    [
      'Rossiya',
      'Rossiya Sharqiy Yevropa va Shimoliy Osiyo bo‘ylab cho‘zilgan. Bu yo‘nalish qo‘llanmasi Moskvadan boshlanadi.',
    ],
    [
      '러시아',
      '러시아는 동유럽과 북아시아에 걸쳐 있습니다. 이 여행 가이드는 모스크바에서 시작합니다.',
    ],
    [
      'Россия',
      'Россия простирается от Восточной Европы до Северной Азии. Этот путеводитель начинается с Москвы.',
    ],
    [
      'ロシア',
      'ロシアは東ヨーロッパから北アジアに広がります。この旅行ガイドはモスクワから始まります。',
    ],
  ),
  KR: texts(
    [
      'Janubiy Koreya',
      'Saroylar joylashgan mahallalar, sohil bozorlari va orol so‘qmoqlari turli sayohat imkoniyatlarini yaratadi.',
    ],
    [
      '대한민국',
      '궁궐이 있는 동네, 해안 시장, 섬의 산책로에서 다채로운 여행을 즐길 수 있습니다.',
    ],
    [
      'Южная Корея',
      'Дворцовые кварталы, прибрежные рынки и островные тропы сделают поездку разнообразной.',
    ],
    [
      '韓国',
      '宮殿のある街並み、海辺の市場、島の遊歩道でさまざまな滞在を楽しめます。',
    ],
  ),
  JP: texts(
    [
      'Yaponiya',
      'Mahalliy mehmonxonalar, poyezd sayohatlari va ibodatxona bog‘lariga vaqt ajrating.',
    ],
    ['일본', '동네의 작은 숙소에 머물고, 기차 여행과 사찰 정원을 즐겨 보세요.'],
    [
      'Япония',
      'Найдите время для местных гостиниц, поездок на поезде и храмовых садов.',
    ],
    ['日本', '街の小さな宿、鉄道の旅、寺院の庭園を楽しむ時間を取りましょう。'],
  ),
  AE: texts(
    [
      'Birlashgan Arab Amirliklari',
      'Sohil shaharlarida zamonaviy me’morchilikni ko‘rish va cho‘l manzaralariga oson yetib borish mumkin.',
    ],
    [
      '아랍에미리트',
      '해안 도시에서 현대 건축을 감상하고 사막 풍경을 쉽게 찾아갈 수 있습니다.',
    ],
    [
      'Объединённые Арабские Эмираты',
      'В прибрежных городах можно увидеть современную архитектуру и легко добраться до пустыни.',
    ],
    [
      'アラブ首長国連邦',
      '海沿いの都市では現代建築を楽しめ、砂漠の風景にも気軽に足を延ばせます。',
    ],
  ),
  FR: texts(
    [
      'Fransiya',
      'Parij mahallalarida turish yoki O‘rta yer dengizi sohilida sokin kunlar o‘tkazishni tanlang.',
    ],
    [
      '프랑스',
      '파리의 동네에 머물거나 지중해 연안에서 느긋한 시간을 보내 보세요.',
    ],
    [
      'Франция',
      'Выберите проживание в одном из районов Парижа или неторопливые дни на Средиземном море.',
    ],
    [
      'フランス',
      'パリの街に滞在するか、地中海沿岸でゆったり過ごすかを選べます。',
    ],
  ),
  GB: texts(
    [
      'Birlashgan Qirollik',
      'Turli hududlarda gavjum san’at mahallalari va piyoda kezish mumkin bo‘lgan tarixiy markazlarni kashf eting.',
    ],
    [
      '영국',
      '지역마다 개성 있는 예술 지구와 걸어서 둘러보기 좋은 역사 중심지가 있습니다.',
    ],
    [
      'Соединённое Королевство',
      'В разных регионах вас ждут оживлённые арт-кварталы и исторические центры, удобные для прогулок.',
    ],
    ['英国', '各地に活気あるアート地区や、歩いて巡れる歴史地区があります。'],
  ),
  TR: texts(
    [
      'Turkiya',
      'Suv bo‘yidagi shaharlarda turar joy, O‘rta yer dengizi plyajlari va Kapadokiyadagi tonglarni birlashtiring.',
    ],
    [
      '튀르키예',
      '물가의 도시에서 머물고 지중해 해변과 카파도키아의 아침을 함께 즐겨 보세요.',
    ],
    [
      'Турция',
      'Совместите пребывание в городах у воды, отдых на средиземноморских пляжах и утро в Каппадокии.',
    ],
    [
      'トルコ',
      '水辺の街での滞在、地中海のビーチ、カッパドキアの朝を一度に楽しめます。',
    ],
  ),
  IT: texts(
    [
      'Italiya',
      'Tarixiy shahar markazlari orasida poyezdda sayohat qilib, yo‘lda bozorlar va ovqatlanish uchun vaqt ajrating.',
    ],
    [
      '이탈리아',
      '기차로 역사적인 도심을 잇고, 길에서 시장과 식사를 즐길 시간을 내 보세요.',
    ],
    [
      'Италия',
      'Путешествуйте между историческими центрами на поезде, оставляя время на рынки и местную кухню.',
    ],
    [
      'イタリア',
      '鉄道で歴史ある街の中心部を巡り、途中で市場や食事を楽しみましょう。',
    ],
  ),
  UZ: texts(
    [
      'O‘zbekiston',
      'Ipak yo‘li shaharlarini kezib, koshinkor bezaklar, hovlili turar joylar va yopiq bozorlarni kashf eting.',
    ],
    [
      '우즈베키스탄',
      '실크로드 도시를 오가며 타일 장식과 안뜰이 있는 숙소, 지붕이 덮인 시장을 만나 보세요.',
    ],
    [
      'Узбекистан',
      'Путешествуйте по городам Шёлкового пути ради изразцов, жилья с внутренними дворами и крытых рынков.',
    ],
    [
      'ウズベキスタン',
      'シルクロードの街を巡り、タイル装飾、中庭のある宿、屋根付きの市場を楽しめます。',
    ],
  ),
  US: texts(
    [
      'Amerika Qo‘shma Shtatlari',
      'Nyu-York muzeylari, Janubiy Kaliforniya sohili yoki Mayamining suv bo‘yidagi mahallalariga sayohat rejalang.',
    ],
    [
      '미국',
      '뉴욕의 박물관, 남부 캘리포니아 해안, 마이애미의 수변 지역을 중심으로 도시 여행을 계획해 보세요.',
    ],
    [
      'Соединённые Штаты',
      'Спланируйте поездку вокруг музеев Нью-Йорка, побережья Южной Калифорнии или прибрежных районов Майами.',
    ],
    [
      'アメリカ合衆国',
      'ニューヨークの美術館、南カリフォルニアの海岸、マイアミの水辺の街を巡る旅を計画してみましょう。',
    ],
  ),
  DE: texts(
    [
      'Germaniya',
      'Berlin muzeylari, Myunxen bozor maydonlari va Gamburgning tarixiy suv bo‘yi hududlari orasida poyezdda sayohat qiling.',
    ],
    [
      '독일',
      '기차를 타고 베를린의 박물관, 뮌헨의 시장 광장, 함부르크의 역사적인 수변 지구를 둘러보세요.',
    ],
    [
      'Германия',
      'Путешествуйте на поезде между музеями Берлина, рыночными площадями Мюнхена и исторической набережной Гамбурга.',
    ],
    [
      'ドイツ',
      'ベルリンの博物館、ミュンヘンの市場広場、ハンブルクの歴史ある水辺を鉄道で巡りましょう。',
    ],
  ),
} as const;

export const cityText = {
  moscow: texts(
    [
      'Moskva',
      'Moskvani uning tarixiy maydonlari, san’at galereyalari va Moskva daryosi bo‘yidagi bog‘lar orqali kashf eting.',
    ],
    [
      '모스크바',
      '역사적인 광장과 미술관, 모스크바강을 따라 이어지는 공원에서 도시를 둘러보세요.',
    ],
    [
      'Москва',
      'Знакомьтесь с Москвой через её исторические площади, художественные галереи и парки вдоль Москвы-реки.',
    ],
    [
      'モスクワ',
      '歴史ある広場や美術館、モスクワ川沿いの公園を巡りながら、街を知ることができます。',
    ],
  ),
  seoul: texts(
    [
      'Seul',
      'Han daryosining ikki qirg‘og‘idagi mahallalar va saroy hovlilarini kashf eting.',
    ],
    ['서울', '한강 양쪽의 동네와 궁궐 뜰을 둘러보세요.'],
    [
      'Сеул',
      'Исследуйте дворцовые дворы и кварталы по обе стороны реки Ханган.',
    ],
    ['ソウル', '漢江の両岸にある街並みや、宮殿の中庭を巡ってみましょう。'],
  ),
  busan: texts(
    [
      'Busan',
      'Plyajlar, baliq bozorlari va bandargoh manzaralari uchun suv bo‘yida turing.',
    ],
    [
      '부산',
      '해변, 어시장, 항구 풍경을 즐기려면 바닷가 가까이에 머물러 보세요.',
    ],
    [
      'Пусан',
      'Остановитесь у воды, чтобы посетить пляжи и рыбные рынки и полюбоваться портом.',
    ],
    ['釜山', '海辺に滞在して、ビーチ、魚市場、港の眺めを楽しみましょう。'],
  ),
  jeju: texts(
    [
      'Jeju',
      'Jeju shahridan vulqon so‘qmoqlari va orolning shimoliy sohiliga yo‘l oling.',
    ],
    [
      '제주',
      '제주시를 거점으로 화산 지형의 산책로와 섬 북쪽 해안을 둘러보세요.',
    ],
    [
      'Чеджу',
      'Из города Чеджу удобно отправляться к вулканическим тропам и на северное побережье острова.',
    ],
    ['済州', '済州市を拠点に、火山地形の遊歩道や島の北海岸を巡りましょう。'],
  ),
  tokyo: texts(
    [
      'Tokio',
      'Ovqatlanish zallari, bog‘lar va muzeylarga borish uchun qulay mahallani tanlang.',
    ],
    [
      '도쿄',
      '푸드홀, 정원, 박물관을 둘러보기 편한 동네를 거점으로 삼아 보세요.',
    ],
    [
      'Токио',
      'Выберите район, из которого удобно посещать фуд-холлы, сады и музеи.',
    ],
    ['東京', 'フードホールや庭園、博物館を巡りやすい街を拠点にしましょう。'],
  ),
  osaka: texts(
    [
      'Osaka',
      'Kechqurun kanal bo‘ylab sayr qilib, ko‘cha taomlaridan tatib ko‘ring.',
    ],
    ['오사카', '저녁에는 운하를 따라 산책하고 길거리 음식을 맛보세요.'],
    ['Осака', 'Вечером прогуляйтесь вдоль каналов и попробуйте уличную еду.'],
    ['大阪', '夕方は運河沿いを散策し、屋台の味を楽しみましょう。'],
  ),
  kyoto: texts(
    [
      'Kioto',
      'Erta tongda sokin ibodatxona hududlari va eski turar joy ko‘chalarida sayr qiling.',
    ],
    [
      '교토',
      '이른 아침에 고요한 사찰 경내와 오래된 주택가 골목을 걸어 보세요.',
    ],
    [
      'Киото',
      'Рано утром прогуляйтесь по тихим храмовым территориям и старым жилым улочкам.',
    ],
    ['京都', '早朝に静かな寺院の境内や昔ながらの住宅街の路地を歩きましょう。'],
  ),
  dubai: texts(
    [
      'Dubay',
      'Dubay ko‘rfazi bo‘yidagi savdo mahallalari va yangi sohil hududlarini kashf eting.',
    ],
    [
      '두바이',
      '두바이 크리크 주변의 상업 지구와 새로 조성된 해안가를 둘러보세요.',
    ],
    [
      'Дубай',
      'Исследуйте торговые кварталы у бухты Дубай-Крик и новые прибрежные районы.',
    ],
    [
      'ドバイ',
      'ドバイ・クリーク沿いの商業地区と、新しく整備された海辺を巡りましょう。',
    ],
  ),
  'abu-dhabi': texts(
    [
      'Abu-Dabi',
      'Muzeylarga tashrifni ko‘rfaz bo‘yidagi sokin dam olish bilan birlashtiring.',
    ],
    ['아부다비', '박물관을 둘러보고 만을 바라보며 조용히 쉬어 보세요.'],
    ['Абу-Даби', 'Совместите посещение музеев с тихим отдыхом у залива.'],
    ['アブダビ', '博物館を訪れた後は、湾のそばで静かな時間を過ごしましょう。'],
  ),
  paris: texts(
    [
      'Parij',
      'Tongni Sena bo‘yida, tushdan keyingi vaqtni esa mahalla kafesida o‘tkazing.',
    ],
    ['파리', '아침에는 센강을 거닐고 오후에는 동네 카페에서 쉬어 보세요.'],
    ['Париж', 'Проведите утро у Сены, а день — в кафе одного из кварталов.'],
    ['パリ', '午前はセーヌ川のほとりで、午後は街のカフェで過ごしましょう。'],
  ),
  nice: texts(
    [
      'Nitssa',
      'Toshli sohil va eski shaharning bozor ko‘chalari oralig‘ida piyoda sayr qiling.',
    ],
    ['니스', '자갈 해변에서 구시가지의 시장 거리까지 걸어 보세요.'],
    [
      'Ницца',
      'Пройдитесь от галечного берега до рыночных улиц старого города.',
    ],
    ['ニース', '小石の海岸から旧市街の市場通りまで歩いてみましょう。'],
  ),
  cannes: texts(
    [
      'Kann',
      'Eski bandargoh, tepalik yonbag‘ridagi tor ko‘chalar va sohil bo‘yi sayrgohini o‘rganing.',
    ],
    ['칸', '옛 항구와 언덕의 골목, 해변 산책로를 둘러보세요.'],
    [
      'Канны',
      'Прогуляйтесь по старому порту, улочкам на склоне и набережной у пляжа.',
    ],
    ['カンヌ', '旧港、丘の路地、ビーチ沿いの遊歩道を巡りましょう。'],
  ),
  london: texts(
    [
      'London',
      'Galereyalar, oziq-ovqat bozorlari va daryo bo‘yi sayrlari uchun Temzadan o‘ting.',
    ],
    [
      '런던',
      '템스강을 건너 갤러리와 먹거리 시장을 둘러보고 강변을 산책하세요.',
    ],
    [
      'Лондон',
      'Перейдите Темзу, чтобы посетить галереи и продуктовые рынки и прогуляться вдоль реки.',
    ],
    [
      'ロンドン',
      'テムズ川を渡り、ギャラリーや食の市場に立ち寄り、川沿いを歩きましょう。',
    ],
  ),
  manchester: texts(
    [
      'Manchester',
      'Musiqa maskanlari, sanoat yodgorliklari va qayta moslashtirilgan omborlarni kashf eting.',
    ],
    ['맨체스터', '공연장, 산업 유산, 새롭게 활용되는 옛 창고를 둘러보세요.'],
    [
      'Манчестер',
      'Откройте для себя концертные площадки, памятники индустриальной эпохи и переоборудованные склады.',
    ],
    [
      'マンチェスター',
      '音楽会場や産業遺産、改装された倉庫を巡ってみましょう。',
    ],
  ),
  edinburgh: texts(
    [
      'Edinburg',
      'Qal’adan Holirud bog‘igacha eski shaharning qiyaliklari bo‘ylab yuring.',
    ],
    [
      '에든버러',
      '성에서 홀리루드 공원까지 구시가지의 비탈길을 따라 걸어 보세요.',
    ],
    [
      'Эдинбург',
      'Пройдите по склонам старого города от замка до парка Холируд.',
    ],
    [
      'エディンバラ',
      '城からホリールード公園まで、旧市街の坂道をたどりましょう。',
    ],
  ),
  istanbul: texts(
    [
      'Istanbul',
      'Mahallalar orasida paromda yuring va Bosfor bo‘yidagi baland ko‘chalarni kashf eting.',
    ],
    [
      '이스탄불',
      '페리로 동네를 오가고 보스포루스 해협을 내려다보는 거리를 둘러보세요.',
    ],
    [
      'Стамбул',
      'Прокатитесь на пароме между кварталами и погуляйте по улицам над Босфором.',
    ],
    [
      'イスタンブール',
      'フェリーで街を行き来し、ボスポラス海峡を見下ろす通りを歩きましょう。',
    ],
  ),
  antalya: texts(
    [
      'Antaliya',
      'Eski bandargoh yaqinida turing yoki kunni O‘rta yer dengizi sohilida o‘tkazing.',
    ],
    [
      '안탈리아',
      '옛 항구 가까이에 머물거나 지중해 해안에서 하루를 보내 보세요.',
    ],
    [
      'Анталья',
      'Остановитесь у старого порта или проведите день на средиземноморском берегу.',
    ],
    ['アンタルヤ', '旧港の近くに泊まるか、地中海の海岸で一日過ごしましょう。'],
  ),
  goreme: texts(
    [
      'Go‘reme',
      'Qishloq yaqinidan Kapadokiyaning qoya vodiylari bo‘ylab sayrga chiqing.',
    ],
    [
      '괴레메',
      '마을 근처에서 출발해 카파도키아의 깎인 바위 계곡을 걸어 보세요.',
    ],
    [
      'Гёреме',
      'Начните прогулку у деревни и отправляйтесь в долины Каппадокии с причудливыми скалами.',
    ],
    [
      'ギョレメ',
      '村の近くを出発して、カッパドキアの岩が削られてできた谷を歩きましょう。',
    ],
  ),
  rome: texts(
    [
      'Rim',
      'Cherkovlar, xarobalar va maydonlar orasida piyoda yurib, tarixning turli qatlamlarini kashf eting.',
    ],
    ['로마', '성당, 유적, 광장을 걸어서 잇고 여러 시대의 역사를 만나 보세요.'],
    [
      'Рим',
      'Откройте для себя разные эпохи, гуляя между церквями, руинами и площадями.',
    ],
    ['ローマ', '教会、遺跡、広場を歩いて巡り、歴史の重なりに触れましょう。'],
  ),
  milan: texts(
    [
      'Milan',
      'Kunni dizayn mahallalari, galereyalar va kanal bo‘yidagi kafelarda o‘tkazing.',
    ],
    [
      '밀라노',
      '디자인 지구와 갤러리, 운하변 카페를 둘러보며 하루를 보내 보세요.',
    ],
    [
      'Милан',
      'Проведите день в дизайнерских кварталах, галереях и кафе у каналов.',
    ],
    [
      'ミラノ',
      'デザイン地区やギャラリー、運河沿いのカフェで一日を過ごしましょう。',
    ],
  ),
  venice: texts(
    [
      'Venetsiya',
      'Piyoda yoki qayiqda yo‘lga chiqib, kichik maydonlar va lagunaning sokin manzaralarini kashf eting.',
    ],
    [
      '베네치아',
      '걸어서 또는 배를 타고 작은 광장과 고요한 석호 풍경을 찾아보세요.',
    ],
    [
      'Венеция',
      'Отправляйтесь пешком или на лодке, чтобы увидеть небольшие площади и спокойную лагуну.',
    ],
    [
      'ヴェネツィア',
      '徒歩や船で、小さな広場と静かな潟の景色を探してみましょう。',
    ],
  ),
  tashkent: texts(
    [
      'Toshkent',
      'Poytaxtdagi yopiq bozorlar va metro bekatlarini kashf eting.',
    ],
    ['타슈켄트', '수도의 시장 건물과 지하철역을 둘러보세요.'],
    ['Ташкент', 'Исследуйте крытые рынки и станции метро в столице.'],
    ['タシュケント', '首都の屋内市場や地下鉄の駅を巡りましょう。'],
  ),
  samarkand: texts(
    [
      'Samarqand',
      'Koshinlar bilan bezatilgan obidalar va bozor bo‘ylab sayr uchun vaqt ajrating.',
    ],
    [
      '사마르칸트',
      '타일로 장식된 유적을 둘러보고 바자르를 걸어 볼 시간을 마련하세요.',
    ],
    [
      'Самарканд',
      'Оставьте время на памятники с изразцами и прогулку по базару.',
    ],
    [
      'サマルカンド',
      'タイルで飾られた建造物を見学し、バザールを歩く時間を取りましょう。',
    ],
  ),
  bukhara: texts(
    [
      'Buxoro',
      'Eski markaz yaqinida turing va savdo gumbazlarini piyoda kezib chiqing.',
    ],
    ['부하라', '옛 도심 근처에 머물며 돔이 있는 옛 상가를 걸어서 둘러보세요.'],
    [
      'Бухара',
      'Остановитесь у старого центра и пешком исследуйте его торговые купола.',
    ],
    [
      'ブハラ',
      '旧市街の近くに泊まり、ドーム屋根の商店街を歩いて巡りましょう。',
    ],
  ),
  'new-york': texts(
    [
      'Nyu-York',
      'Tongni Markaziy bog‘da o‘tkazing, keyin Ist-Riverdan o‘tib shahar manzarasi va mahalla kafelaridan bahramand bo‘ling.',
    ],
    [
      '뉴욕',
      '센트럴 파크에서 아침을 보낸 뒤 이스트강을 건너 스카이라인을 감상하고 동네 카페를 찾아보세요.',
    ],
    [
      'Нью-Йорк',
      'Проведите утро в Центральном парке, затем пересеките Ист-Ривер ради вида на небоскрёбы и уютных местных кафе.',
    ],
    [
      'ニューヨーク',
      '朝はセントラルパークで過ごし、午後はイースト川を渡って高層ビル群の眺めや街角のカフェを楽しみましょう。',
    ],
  ),
  'los-angeles': texts(
    [
      'Los-Anjeles',
      'Shahar markazidagi galereyalar va bozorlarni tomosha qilib, Tinch okeani sohilida sayr qiling.',
    ],
    [
      '로스앤젤레스',
      '도심의 갤러리와 시장을 둘러본 뒤 태평양 해안을 따라 산책해 보세요.',
    ],
    [
      'Лос-Анджелес',
      'Посетите галереи и рынки в центре города, а затем прогуляйтесь вдоль побережья Тихого океана.',
    ],
    [
      'ロサンゼルス',
      'ダウンタウンのギャラリーや市場を巡ったら、太平洋沿いを散歩してみましょう。',
    ],
  ),
  miami: texts(
    [
      'Mayami',
      'Kichik Gavanadagi Kuba kafelariga kirib, Biskayn ko‘rfazi bo‘ylab sayr qilishga vaqt ajrating.',
    ],
    [
      '마이애미',
      '리틀 하바나의 쿠바식 카페에 들르고 비스케인만 해안을 따라 산책할 시간을 내 보세요.',
    ],
    [
      'Майами',
      'Загляните в кубинские кафе Маленькой Гаваны и прогуляйтесь вдоль залива Бискейн.',
    ],
    [
      'マイアミ',
      'リトルハバナのキューバ風カフェに立ち寄り、ビスケーン湾沿いを散歩してみましょう。',
    ],
  ),
  berlin: texts(
    [
      'Berlin',
      'Sayrni Muzeylar orolidan boshlang, keyin Shpre daryosi bo‘ylab bog‘lar va gavjum mahallalarga boring.',
    ],
    [
      '베를린',
      '박물관섬에서 시작해 슈프레강을 따라 강변 공원과 활기찬 동네를 둘러보세요.',
    ],
    [
      'Берлин',
      'Начните с Музейного острова, а затем пройдите вдоль Шпрее к прибрежным паркам и оживлённым кварталам.',
    ],
    [
      'ベルリン',
      '博物館島から出発し、シュプレー川に沿って川辺の公園やにぎやかな街を訪ねましょう。',
    ],
  ),
  munich: texts(
    [
      'Myunxen',
      'Eski shahar va uning oziq-ovqat bozorini aylanib, keyin Ingliz bog‘ida sayr qiling.',
    ],
    ['뮌헨', '구시가지와 식료품 시장을 둘러본 뒤 영국정원을 산책해 보세요.'],
    [
      'Мюнхен',
      'Осмотрите старый город и его продуктовый рынок, а затем прогуляйтесь по Английскому саду.',
    ],
    ['ミュンヘン', '旧市街と食料品市場を巡ったら、英国庭園を散歩しましょう。'],
  ),
  hamburg: texts(
    [
      'Gamburg',
      'Kanallar bo‘ylab g‘ishtin omborlar yonidan o‘ting, so‘ng port paromidan Elba daryosi manzarasini tomosha qiling.',
    ],
    [
      '함부르크',
      '운하를 따라 붉은 벽돌 창고를 지나고, 항구 페리를 타고 엘베강 풍경을 즐겨 보세요.',
    ],
    [
      'Гамбург',
      'Пройдите вдоль каналов мимо кирпичных складов, а затем сядьте на портовый паром, чтобы полюбоваться Эльбой.',
    ],
    [
      'ハンブルク',
      '運河沿いにレンガ造りの倉庫を巡り、港のフェリーからエルベ川の眺めを楽しみましょう。',
    ],
  ),
} as const;

export const categoryText = {
  'luxury-hotels': texts(
    [
      'Hashamatli mehmonxonalar',
      'Keng qulayliklar va e’tiborli xizmat ko‘rsatadigan mehmonxonalar.',
    ],
    ['럭셔리 호텔', '다양한 편의시설과 세심한 서비스를 제공하는 호텔입니다.'],
    [
      'Отели класса люкс',
      'Отели с широким набором удобств и внимательным обслуживанием.',
    ],
    [
      'ラグジュアリーホテル',
      '充実した設備ときめ細かなサービスを備えたホテルです。',
    ],
  ),
  'beach-resorts': texts(
    [
      'Sohil kurortlari',
      'Sohilga oson chiqish mumkin bo‘lgan dam olish maskanlari.',
    ],
    ['해변 리조트', '해안에 쉽게 갈 수 있는 휴양 숙소입니다.'],
    ['Пляжные курорты', 'Места для отдыха с удобным доступом к побережью.'],
    ['ビーチリゾート', '海岸へ気軽に行ける休暇向けの宿泊施設です。'],
  ),
  'business-hotels': texts(
    [
      'Biznes mehmonxonalar',
      'Xizmat safari va uchrashuvlar uchun jihozlangan mehmonxonalar.',
    ],
    ['비즈니스 호텔', '출장과 회의에 필요한 시설을 갖춘 호텔입니다.'],
    ['Бизнес-отели', 'Отели, оборудованные для деловых поездок и встреч.'],
    ['ビジネスホテル', '出張や会議に必要な設備を備えたホテルです。'],
  ),
  'boutique-hotels': texts(
    [
      'Butik mehmonxonalar',
      'O‘ziga xos dizayn va muhitga ega kichik mehmonxonalar.',
    ],
    ['부티크 호텔', '독특한 디자인과 개성을 지닌 소규모 호텔입니다.'],
    ['Бутик-отели', 'Небольшие отели с выразительным дизайном и характером.'],
    ['ブティックホテル', '独自のデザインと個性を持つ小規模なホテルです。'],
  ),
  'mountain-resorts': texts(
    [
      'Tog‘ kurortlari',
      'Tog‘ so‘qmoqlari, chang‘i hududlari yoki balandlikdagi dam olish joylari yaqinidagi maskanlar.',
    ],
    ['산악 리조트', '산길이나 스키장, 고지대의 휴양지에 가까운 숙소입니다.'],
    [
      'Горные курорты',
      'Варианты проживания у горных троп, горнолыжных зон или высокогорных мест отдыха.',
    ],
    ['山岳リゾート', '登山道、スキー場、高地の保養地に近い宿泊施設です。'],
  ),
  'private-villas': texts(
    [
      'Xususiy villalar',
      'Xususiy dam olish uchun butunlay ijaraga olinadigan uylar.',
    ],
    ['프라이빗 빌라', '주택 한 채를 단독으로 사용하는 숙소입니다.'],
    ['Частные виллы', 'Целые дома для уединённого проживания.'],
    ['プライベートヴィラ', '一棟を貸し切って過ごせる宿泊施設です。'],
  ),
} as const;

export const amenityText = {
  'free-wi-fi': names(
    'Bepul Wi-Fi',
    '무료 와이파이',
    'Бесплатный Wi-Fi',
    '無料Wi-Fi',
  ),
  'swimming-pool': names('Suzish havzasi', '수영장', 'Бассейн', 'プール'),
  'fitness-center': names(
    'Fitnes markazi',
    '피트니스 센터',
    'Фитнес-центр',
    'フィットネスセンター',
  ),
  restaurant: names('Restoran', '레스토랑', 'Ресторан', 'レストラン'),
  parking: names('Avtoturargoh', '주차장', 'Парковка', '駐車場'),
  'spa-wellness': names(
    'Spa va sog‘lomlashtirish',
    '스파 및 웰니스',
    'Спа и оздоровление',
    'スパ・ウェルネス',
  ),
  'airport-transfer': names(
    'Aeroport transferi',
    '공항 교통편',
    'Трансфер из аэропорта и обратно',
    '空港送迎',
  ),
  breakfast: names('Nonushta', '조식', 'Завтрак', '朝食'),
  'air-conditioning': names('Konditsioner', '에어컨', 'Кондиционер', '冷房'),
  'room-service': names(
    'Xonaga xizmat ko‘rsatish',
    '룸서비스',
    'Обслуживание номеров',
    'ルームサービス',
  ),
  accessibility: names(
    'To‘siqsiz muhit',
    '접근성',
    'Доступная среда',
    'バリアフリー対応',
  ),
  'pet-friendly': names(
    'Uy hayvonlari bilan joylashish mumkin',
    '반려동물 동반 가능',
    'Можно с питомцами',
    'ペット同伴可',
  ),
} as const;

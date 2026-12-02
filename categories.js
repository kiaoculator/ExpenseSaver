export const CATEGORIES = [
  { name: 'Food & Drink', color: '#E3793A' },
  { name: 'Groceries', color: '#5E9F3A' },
  { name: 'Transportation', color: '#3A7FC1' },
  { name: 'Rent & Utilities', color: '#7657C4' },
  { name: 'Shopping', color: '#D2558A' },
  { name: 'Entertainment', color: '#D9A72C' },
  { name: 'Subscriptions', color: '#1E9A95' },
  { name: 'School', color: '#4C5DA6' },
  { name: 'Health', color: '#C9524C' },
  { name: 'Other', color: '#8A8B84' },
];

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);

export function categoryColor(name) {
  return (CATEGORIES.find((c) => c.name === name) || CATEGORIES[CATEGORIES.length - 1]).color;
}

// Order matters: earlier categories win, so "uber eats" is food before "uber" is transportation,
// and "amazon prime" is a subscription before "amazon" is shopping.
const RULES = [
  ['Subscriptions', [
    'spotify', 'netflix', 'hulu', 'disney plus', 'disneyplus', 'disney+', 'hbo max', 'max.com', 'youtube premium',
    'youtube tv', 'youtubepremium', 'apple.com bill', 'apple music', 'apple tv', 'icloud', 'amazon prime', 'prime video',
    'audible', 'peacock', 'paramount', 'crunchyroll', 'chatgpt', 'openai', 'adobe', 'canva', 'notion', 'dropbox',
    'google one', 'google storage', 'patreon', 'twitch', 'game pass', 'playstation plus', 'nintendo online', 'duolingo',
    'headspace', 'calm.com', 'grammarly', 'siriusxm', 'tidal', 'pandora', 'microsoft 365', 'substack', 'nordvpn', 'expressvpn',
  ]],
  ['Food & Drink', [
    'uber eats', 'ubereats', 'doordash', 'grubhub', 'postmates', 'seamless', 'starbucks', 'dunkin', 'mcdonald', 'chipotle',
    'subway', 'taco bell', 'wendy', 'burger king', 'chick fil a', 'chickfila', 'panera', 'domino', 'pizza', 'sweetgreen',
    'cava', 'shake shack', 'five guys', 'panda express', 'popeyes', 'kfc', 'jimmy john', 'jersey mike', 'wingstop',
    'raising cane', 'in n out', 'coffee', 'cafe', 'café', 'espresso', 'restaurant', 'bar', 'pub', 'grill', 'kitchen',
    'bakery', 'boba', 'bubble tea', 'tea', 'dining', 'sushi', 'ramen', 'deli', 'bagel', 'donut', 'insomnia cookies',
    'tim hortons', 'dutch bros', 'peets', 'blue bottle', 'jamba', 'smoothie', 'tropical smoothie', 'noodles', 'taqueria',
    'burrito', 'wawa', 'sheetz', '7 eleven', 'dining hall', 'food truck', 'ice cream', 'crumbl',
  ]],
  ['Groceries', [
    'trader joe', 'whole foods', 'wholefds', 'safeway', 'kroger', 'aldi', 'publix', 'wegmans', 'h e b', 'heb', 'meijer',
    'food lion', 'giant', 'stop & shop', 'albertsons', 'costco', 'sams club', 'sprouts', 'instacart', 'grocery', 'grocer',
    'supermarket', 'market basket', 'harris teeter', 'ralphs', 'vons', 'hy vee', 'winco', 'fresh market', 'amazon fresh',
    'h mart', 'shoprite', 'piggly wiggly', 'save mart', 'lidl', 'jewel osco', 'fred meyer',
  ]],
  ['Rent & Utilities', [
    'rent', 'apartment', 'apartments', 'property management', 'leasing', 'residence life', 'housing', 'landlord',
    'comcast', 'xfinity', 'spectrum', 'verizon', 'at&t', 't mobile', 'tmobile', 'mint mobile', 'visible', 'cricket',
    'con edison', 'coned', 'pg&e', 'duke energy', 'electric', 'water bill', 'gas & electric', 'utility', 'utilities',
    'internet', 'national grid', 'eversource', 'dominion energy', 'georgia power', 'renters insurance', 'lemonade',
  ]],
  ['Transportation', [
    'uber', 'lyft', 'shell', 'chevron', 'exxon', 'mobil', 'bp', 'sunoco', 'citgo', 'valero', 'marathon', 'speedway',
    'arco', 'circle k', 'gas station', 'mta', 'mbta', 'bart', 'septa', 'ventra', 'wmata', 'metro', 'transit', 'clipper',
    'amtrak', 'greyhound', 'flixbus', 'megabus', 'parking', 'parkmobile', 'spothero', 'lime', 'bird', 'citi bike',
    'divvy', 'bluebikes', 'ezpass', 'e zpass', 'toll', 'delta air', 'united airlines', 'american airlines', 'southwest',
    'jetblue', 'spirit airl', 'frontier airl', 'alaska air', 'zipcar', 'turo', 'jiffy lube', 'car wash', 'autozone',
  ]],
  ['School', [
    'bookstore', 'textbook', 'tuition', 'university', 'college', 'chegg', 'pearson', 'mcgraw', 'cengage', 'coursera',
    'udemy', 'quizlet', 'barnes & noble', 'campus', 'registrar', 'print center', 'printing', 'course hero', 'wiley',
    'bartleby', 'turnitin', 'student activity', 'lab fee', 'iclicker', 'tophat', 'top hat',
  ]],
  ['Health', [
    'cvs', 'walgreens', 'rite aid', 'pharmacy', 'clinic', 'health', 'medical', 'dental', 'dentist', 'doctor', 'hospital',
    'urgent care', 'planet fitness', 'gym', 'fitness', 'yoga', 'ymca', 'crossfit', 'optometr', 'therapy', 'labcorp',
    'quest diagnostics', 'one medical', 'zocdoc', 'orangetheory', 'equinox', 'peloton', 'goodrx', 'hims', 'betterhelp',
  ]],
  ['Entertainment', [
    'amc', 'regal', 'cinemark', 'cinema', 'theatre', 'theater', 'ticketmaster', 'stubhub', 'eventbrite', 'seatgeek',
    'live nation', 'fandango', 'steam', 'steampowered', 'playstation', 'xbox', 'nintendo', 'epic games', 'riot games',
    'bowling', 'concert', 'museum', 'topgolf', 'dave & buster', 'arcade', 'mini golf', 'escape room', 'six flags',
    'karaoke', 'comedy club', 'spotify concert',
  ]],
  ['Shopping', [
    'amazon', 'amzn', 'target', 'walmart', 'best buy', 'apple store', 'ikea', 'h&m', 'zara', 'uniqlo', 'nike', 'adidas',
    'urban outfitters', 'shein', 'temu', 'etsy', 'ebay', 'tj maxx', 'tjmaxx', 'marshalls', 'ross', 'old navy', 'gap',
    'sephora', 'ulta', 'home depot', 'lowes', 'dollar tree', 'dollar general', 'five below', 'kohls', 'macys',
    'nordstrom', 'depop', 'poshmark', 'aritzia', 'lululemon', 'brandy melville', 'bath & body', 'staples', 'michaels',
    'hobby lobby', 'game stop', 'gamestop', 'bed bath', 'wayfair', 'forever 21', 'american eagle', 'abercrombie',
  ]],
];

const BANK_CATEGORY_RULES = [
  [/restaurant|dining|food & drink|fast food|coffee|bar|alcohol/i, 'Food & Drink'],
  [/grocer|supermarket/i, 'Groceries'],
  [/rent|mortgage|housing|utilit|phone|internet|bills/i, 'Rent & Utilities'],
  [/subscription|streaming/i, 'Subscriptions'],
  [/transport|gas|fuel|auto|travel|airline|parking|taxi|rideshare/i, 'Transportation'],
  [/educat|school|tuition|book/i, 'School'],
  [/health|medical|pharm|fitness|gym|personal care|wellness/i, 'Health'],
  [/entertain|movie|music|game|recreation|events/i, 'Entertainment'],
  [/shop|merchandise|retail|clothing|electronics|general|home/i, 'Shopping'],
];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const COMPILED = RULES.map(([category, keywords]) => [
  category,
  keywords.map((kw) => new RegExp(`(^|[^a-z0-9])${escapeRegex(kw)}${kw.length <= 4 ? '(?=$|[^a-z0-9])' : ''}`)),
]);

export function cleanText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9&+.é]+/g, ' ')
    .trim();
}

const KEY_STOPWORDS = new Set(['the', 'inc', 'llc', 'co', 'store', 'www', 'com', 'us', 'usa']);

export function merchantKey(merchant) {
  let t = String(merchant || '').toLowerCase().replace(/[’']/g, '');
  t = t.replace(/^(sq|tst|sp|pp|paypal|py|dd|ctlp|bt|ach|pos|debit|purchase)\s*[*:]?\s+/, '');
  t = t.replace(/^(sq|tst|sp|pp|py|dd)\s*\*/, '');
  t = t
    .replace(/\*/g, ' ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/\b\d[\d-]*\b/g, ' ')
    .replace(/[^a-z&+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = t.split(' ').filter((w) => w && !KEY_STOPWORDS.has(w));
  return words.slice(0, 2).join(' ') || String(merchant || '').toLowerCase().trim();
}

export function guessCategory(merchant) {
  const text = cleanText(merchant);
  for (const [category, patterns] of COMPILED) {
    if (patterns.some((re) => re.test(text))) return category;
  }
  return null;
}

export function mapBankCategory(bankCategory) {
  if (!bankCategory) return null;
  for (const [re, category] of BANK_CATEGORY_RULES) {
    if (re.test(bankCategory)) return category;
  }
  return null;
}

export function categorize(merchant, overrides = {}, bankCategory = '') {
  const remembered = overrides[merchantKey(merchant)];
  if (remembered) return remembered;
  return guessCategory(merchant) || mapBankCategory(bankCategory) || 'Other';
}

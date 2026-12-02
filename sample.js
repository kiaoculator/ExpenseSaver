import { categorize } from './categories.js';
import { daysInMonth, shiftMonth, todayISO } from './insights.js';
import { uid } from './store.js';

function seededRandom(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MONTHLY = [
  { merchant: 'Maple Court Apartments', day: 1, amount: 875 },
  { merchant: 'Mint Mobile', day: 3, amount: 15 },
  { merchant: 'Spotify Premium Student', day: 5, amount: 5.99 },
  { merchant: 'Headspace', day: 9, amount: 12.99 },
  { merchant: 'Xfinity Internet', day: 12, amount: 45 },
  { merchant: 'Planet Fitness', day: 17, amount: 15 },
  { merchant: 'Netflix.com', day: 18, amount: 15.49, raisedTo: 17.99 },
  { merchant: 'Apple.com/bill iCloud', day: 22, amount: 2.99 },
  { merchant: 'Chegg Study', day: 27, amount: 19.95 },
];

const VARIABLE = [
  { merchant: 'Starbucks Store #1142', perMonth: [6, 10], range: [4.25, 7.85] },
  { merchant: 'Chipotle Online', perMonth: [2, 4], range: [10.85, 14.2] },
  { merchant: 'Sweetgreen', perMonth: [1, 3], range: [13.5, 16.75] },
  { merchant: 'DoorDash *Thai Basil', perMonth: [1, 3], range: [18.4, 31.9] },
  { merchant: 'Insomnia Cookies', perMonth: [0, 2], range: [6.5, 12] },
  { merchant: "Trader Joe's #552", perMonth: [3, 4], range: [27, 58] },
  { merchant: 'Whole Foods Market', perMonth: [0, 2], range: [14, 36] },
  { merchant: 'Uber Trip', perMonth: [2, 4], range: [8.9, 23.5] },
  { merchant: 'Lyft Ride', perMonth: [0, 2], range: [7.5, 18] },
  { merchant: 'MBTA CharlieCard', perMonth: [1, 2], range: [10, 20] },
  { merchant: 'Amazon.com', perMonth: [1, 3], range: [11.99, 46.5] },
  { merchant: 'Target', perMonth: [1, 2], range: [14.3, 62] },
  { merchant: 'Urban Outfitters', perMonth: [0, 1], range: [28, 64] },
  { merchant: 'AMC Theatres', perMonth: [0, 2], range: [13.5, 19] },
  { merchant: 'Steam Purchase', perMonth: [0, 1], range: [9.99, 29.99] },
  { merchant: 'CVS Pharmacy', perMonth: [1, 2], range: [7.5, 26] },
  { merchant: 'Campus Print Center', perMonth: [0, 2], range: [2.5, 8] },
  { merchant: 'Venmo Payment', perMonth: [1, 2], range: [12, 40] },
];

const ONE_OFFS = [
  { monthsAgo: 3, day: 2, merchant: 'University Bookstore', amount: 148.6 },
  { monthsAgo: 3, day: 6, merchant: 'Ticketmaster', amount: 68.25 },
  { monthsAgo: 2, day: 14, merchant: 'Best Buy', amount: 39.99 },
  { monthsAgo: 1, day: 20, merchant: 'Amtrak', amount: 54 },
  { monthsAgo: 1, day: 24, merchant: 'Amazon.com Refund', amount: -18.99 },
];

export function makeSampleTransactions(now = new Date()) {
  const random = seededRandom(20260901);
  const between = (min, max) => min + random() * (max - min);
  const today = todayISO(now);
  const thisMonth = today.slice(0, 7);
  const out = [];
  const add = (month, day, merchant, amount) => {
    const date = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
    if (date > today) return;
    out.push({
      id: uid(),
      date,
      merchant,
      amount: Math.round(amount * 100) / 100,
      category: categorize(merchant),
      source: 'sample',
      fp: `sample|${date}|${merchant}|${out.length}`,
    });
  };

  for (let monthsAgo = 3; monthsAgo >= 0; monthsAgo--) {
    const month = shiftMonth(thisMonth, -monthsAgo);
    const dim = daysInMonth(month);
    for (const r of MONTHLY) {
      add(month, r.day, r.merchant, r.raisedTo && monthsAgo <= 1 ? r.raisedTo : r.amount);
    }
    // A busier month before the current one gives the comparison something to say.
    const busy = monthsAgo === 1 ? 1.35 : 1;
    for (const v of VARIABLE) {
      const count = Math.round(between(v.perMonth[0], v.perMonth[1]) * busy);
      for (let i = 0; i < count; i++) {
        add(month, 1 + Math.floor(random() * dim), v.merchant, between(v.range[0], v.range[1]));
      }
    }
    for (const o of ONE_OFFS) if (o.monthsAgo === monthsAgo) add(month, o.day, o.merchant, o.amount);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

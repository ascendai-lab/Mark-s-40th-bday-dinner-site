import type { MenuItem, Piece, PlanState, ShoppingItem, Task, TimelineItem } from './schema.ts';

/**
 * The first draft of the plan, so nobody starts from a blank page. It is saved once,
 * the first time a host signs in, and every line can be edited or removed.
 */
const task = (id: string, due: string, title: string, notes = ''): Task => ({
  id, due, title, notes, owner: '', done: false,
});

const tasks: Task[] = [
  task('t-hall', '2026-12-30', 'Confirm the hall booking in writing', 'Ask for: capacity, measurements, when you can get in to set up, when you must be out, and the deposit.'),
  task('t-measure', '2027-01-03', 'Measure the hall and take photos', 'Width, length, ceiling height, doors, outlets, kitchen. Then update the room size on the Hall page.'),
  task('t-inventory', '2027-01-03', 'Ask what the hall includes', 'Tables, chairs, kitchen use, trash removal, parking, heat, wheelchair access.'),
  task('t-list', '2027-01-04', 'Finish the guest list with phone numbers'),
  task('t-send', '2027-01-06', 'Text the invitation to everyone', 'Three weeks before the reply date.'),
  task('t-caterer', '2027-01-08', 'Get prices from two or three caterers', 'Ask about delivery, serving staff, and who cleans up.'),
  task('t-insure', '2027-01-10', 'Ask the hall whether they need event insurance'),
  task('t-prayer', '2027-01-15', 'Ask someone to say grace before dinner'),
  task('t-host', '2027-01-15', 'Choose who welcomes people and keeps the evening moving'),
  task('t-photo', '2027-01-15', 'Line up a photographer, or a friend with a good camera'),
  task('t-music', '2027-01-20', 'Put together a music playlist and test a speaker'),
  task('t-nudge', '2027-01-22', 'Text anyone who has not replied yet'),
  task('t-close', '2027-01-28', 'Lock the headcount', 'Replies close January 27.'),
  task('t-menu', '2027-01-30', 'Give the caterer the final count and food allergies'),
  task('t-linen', '2027-02-01', 'Order linens, plates and centerpieces'),
  task('t-cake', '2027-02-06', 'Order the cake'),
  task('t-seats', '2027-02-13', 'Finish the seating chart'),
  task('t-help', '2027-02-13', 'Ask four people to help set up and four to clean up'),
  task('t-remind', '2027-02-20', 'Text a reminder with the address and time'),
  task('t-weather', '2027-02-25', 'Check the forecast and pick a snow plan', 'It is February. Decide who texts everyone if the date has to move.'),
  task('t-pack', '2027-02-26', 'Pack the car: tape, scissors, lighter, trash bags, extension cords'),
  task('t-thanks', '2027-03-06', 'Send thank-you notes'),
];

const buy = (
  id: string, kind: ShoppingItem['kind'], name: string,
  perGuest: number, quantity: number, unit: string,
): ShoppingItem => ({
  id, kind, name, perGuest, quantity, unit, estimate: 0, actual: 0, bought: false, notes: '',
});

const shopping: ShoppingItem[] = [
  buy('s-cater', 'Food', 'Catered dinner', 1, 0, 'plates'),
  buy('s-cake', 'Food', 'Birthday cake', 1, 0, 'slices'),
  buy('s-water', 'Drinks', 'Water bottles', 2, 0, 'bottles'),
  buy('s-cider', 'Drinks', 'Sparkling cider for the toast', 0.17, 0, 'bottles'),
  buy('s-ice', 'Drinks', 'Ice', 1, 0, 'pounds'),
  buy('s-linen', 'Decor', 'Tablecloths', 0, 12, 'cloths'),
  buy('s-candles', 'Decor', 'Centerpiece candles (ask the hall about open flame)', 0, 24, 'candles'),
  buy('s-lights', 'Decor', 'String lights', 0, 6, 'strands'),
  buy('s-cards', 'Decor', 'Place cards', 1, 0, 'cards'),
  buy('s-plates', 'Tableware', 'Dinner plates', 1.2, 0, 'plates'),
  buy('s-dessert', 'Tableware', 'Dessert plates', 1.2, 0, 'plates'),
  buy('s-cutlery', 'Tableware', 'Cutlery sets', 1.2, 0, 'sets'),
  buy('s-glasses', 'Tableware', 'Glasses', 1.5, 0, 'glasses'),
  buy('s-napkins', 'Tableware', 'Napkins', 3, 0, 'napkins'),
  buy('s-hall', 'Rentals', 'Hall rental and deposit', 0, 1, 'booking'),
  buy('s-bags', 'Other', 'Heavy trash bags', 0, 20, 'bags'),
];

const dish = (id: string, course: MenuItem['course'], name: string, perGuest: number): MenuItem => ({
  id, course, name, perGuest, source: '', decided: false, notes: '',
});

const menu: MenuItem[] = [
  dish('m-salad', 'To start', 'Garden salad and warm rolls', 1),
  dish('m-chicken', 'Mains', 'Roasted chicken', 0.6),
  dish('m-beef', 'Mains', 'Carved beef', 0.4),
  dish('m-veg', 'Mains', 'A meatless main', 0.15),
  dish('m-potato', 'Sides', 'Roasted potatoes', 1),
  dish('m-greens', 'Sides', 'Green beans', 1),
  dish('m-cake', 'Dessert', 'Birthday cake', 1),
  dish('m-lemon', 'Drinks', 'Lemonade, iced tea and water', 2),
  dish('m-coffee', 'Drinks', 'Coffee and hot tea', 0.7),
];

const at = (id: string, time: string, title: string): TimelineItem => ({ id, time, title, owner: '' });
const timeline: TimelineItem[] = [
  at('d-setup', '12:00', 'Doors open for setup: tables, linens, lights'),
  at('d-food', '15:30', 'Food arrives'),
  at('d-check', '16:15', 'Sound check and final walk through'),
  at('d-doors', '17:00', 'Guests arrive, welcome at the door'),
  at('d-grace', '17:30', 'Welcome and grace'),
  at('d-dinner', '17:40', 'Dinner is served'),
  at('d-words', '18:45', 'Words from family and friends'),
  at('d-cake', '19:15', 'Cake and candles'),
  at('d-photo', '19:30', 'Group photo'),
  at('d-clean', '20:30', 'Clean up'),
];

const put = (
  id: string, kind: Piece['kind'], label: string, x: number, z: number, seats = 0, turn = 0,
): Piece => ({ id, kind, label, x, z, seats, turn });

const pieces: Piece[] = [
  put('p-head', 'head', 'Head table', 0, -23, 6),
  put('p-back', 'backdrop', 'Backdrop', 0, -28.4),
  ...[-12, 0, 12].flatMap((x, col) =>
    [-11, 0, 11].map((z, row) =>
      put(`p-r${row * 3 + col + 1}`, 'round', `Table ${row * 3 + col + 1}`, x, z, 8),
    ),
  ),
  put('p-buffet', 'buffet', 'Buffet', -9, 25.5),
  put('p-cake', 'cake', 'Cake', 14, -22),
  put('p-gifts', 'gifts', 'Gifts', 13.5, 26),
  put('p-podium', 'podium', 'Podium', -9, -22),
  put('p-door', 'door', 'Entrance', 5, 29.9, 0, 180),
  put('p-kitchen', 'kitchen', 'Kitchen', -19.9, 20, 0, 90),
];

export const STARTER = { tasks, shopping, menu, timeline, pieces } satisfies Partial<PlanState>;

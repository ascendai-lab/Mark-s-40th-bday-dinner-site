import type { MenuItem, Piece, PlanState, ShoppingItem, Task, TimelineItem } from './schema.ts';

/**
 * The first draft of the plan, so nobody starts from a blank page. It is saved once,
 * the first time a host signs in, and every line can be edited or removed.
 */
const task = (id: string, due: string, title: string, notes = ''): Task => ({
  id, due, title, notes, owner: '', done: false,
});

const tasks: Task[] = [
  task('t-hall', '2026-12-30', 'Get the hall details in writing', 'The hall is reserved. Ask for: capacity, measurements, when you can get in to set up, when you must be out, and how to give the $200 donation.'),
  task('t-measure', '2027-01-03', 'Measure the hall and take photos', 'Width, length, ceiling height, doors, outlets, kitchen. Then update the room size on the Hall page.'),
  task('t-inventory', '2027-01-03', 'Ask what the hall includes', 'Tables, chairs, kitchen use, trash removal, parking, heat, wheelchair access.'),
  task('t-list', '2027-01-04', 'Finish the guest list with phone numbers'),
  task('t-send', '2027-01-06', 'Text the invitation to everyone', 'Three weeks before the reply date.'),
  task('t-cooks', '2027-01-08', 'Settle the menu and who cooks each dish', 'Ask the hall about the oven, fridge space and outlets for warming trays.'),
  task('t-insure', '2027-01-10', 'Ask the hall whether they need event insurance'),
  task('t-prayer', '2027-01-15', 'Ask someone to say grace before dinner'),
  task('t-host', '2027-01-15', 'Choose who welcomes people and keeps the evening moving'),
  task('t-photo', '2027-01-15', 'Line up a photographer, or a friend with a good camera'),
  task('t-music', '2027-01-20', 'Go over the music with your brother-in-law', 'Songs, speakers, outlets and set-up time.'),
  task('t-games', '2027-01-20', 'Choose the games and who runs them', 'Pick ones that work in formal clothes, and count how many winners need a prize.'),
  task('t-nudge', '2027-01-22', 'Text anyone who has not replied yet'),
  task('t-close', '2027-01-28', 'Lock the headcount', 'Replies close January 27.'),
  task('t-menu', '2027-01-30', 'Work out food amounts from the final count', 'Check the allergies on the guest list first.'),
  task('t-shop', '2027-02-25', 'Shop for the fresh food'),
  task('t-cook', '2027-02-26', 'Cook what can be made a day ahead'),
  task('t-linen', '2027-02-01', 'Order linens, plates and centerpieces'),
  task('t-cake', '2027-02-06', 'Plan the cake', 'Order it or ask a baker in the family.'),
  task('t-prizes', '2027-02-13', 'Buy and wrap the prizes for the winners'),
  task('t-seats', '2027-02-13', 'Finish the seating chart'),
  task('t-help', '2027-02-13', 'Ask four people to help set up and four to clean up'),
  task('t-remind', '2027-02-20', 'Text a reminder with the address and time'),
  task('t-weather', '2027-02-25', 'Check the forecast and pick a snow plan', 'It is February. Decide who texts everyone if the date has to move.'),
  task('t-pack', '2027-02-26', 'Pack the car: tape, scissors, lighter, trash bags, extension cords'),
  task('t-thanks', '2027-03-06', 'Send thank-you notes'),
];

const buy = (
  id: string, kind: ShoppingItem['kind'], name: string,
  perGuest: number, quantity: number, unit: string, estimate: number,
): ShoppingItem => ({
  id, kind, name, perGuest, quantity, unit, estimate, actual: 0, bought: false, notes: '',
});

/**
 * The host's budget: hall donation $200, music $200, food and drinks $300, everything else $300.
 * How the last two are split between lines is a first guess.
 */
const shopping: ShoppingItem[] = [
  buy('s-hall', 'Rentals', 'Hall donation', 0, 1, 'donation', 200),
  buy('s-music', 'Other', 'Music', 0, 1, 'evening', 200),
  buy('s-mains', 'Food', 'Ingredients for the main dishes', 1, 0, 'servings', 160),
  buy('s-sides', 'Food', 'Ingredients for salad, rolls and sides', 1, 0, 'servings', 60),
  buy('s-cake', 'Food', 'Birthday cake', 1, 0, 'slices', 35),
  buy('s-water', 'Drinks', 'Water bottles', 2, 0, 'bottles', 15),
  buy('s-cider', 'Drinks', 'Sparkling cider for the toast', 0.17, 0, 'bottles', 20),
  buy('s-ice', 'Drinks', 'Ice', 1, 0, 'pounds', 10),
  buy('s-linen', 'Decor', 'Tablecloths', 0, 12, 'cloths', 50),
  buy('s-candles', 'Decor', 'Centerpiece candles (ask the hall about open flame)', 0, 24, 'candles', 15),
  buy('s-lights', 'Decor', 'String lights', 0, 6, 'strands', 35),
  buy('s-cards', 'Decor', 'Place cards', 1, 0, 'cards', 10),
  buy('s-plates', 'Tableware', 'Dinner plates', 1.2, 0, 'plates', 35),
  buy('s-dessert', 'Tableware', 'Dessert plates', 1.2, 0, 'plates', 20),
  buy('s-cutlery', 'Tableware', 'Cutlery sets', 1.2, 0, 'sets', 30),
  buy('s-glasses', 'Tableware', 'Glasses', 1.5, 0, 'glasses', 25),
  buy('s-napkins', 'Tableware', 'Napkins', 3, 0, 'napkins', 15),
  buy('s-trays', 'Tableware', 'Foil trays and warmers', 0, 8, 'trays', 15),
  buy('s-prizes', 'Other', 'Prizes for the game winners (no amount set)', 0, 1, 'set', 0),
  buy('s-spare', 'Other', 'Not assigned yet', 0, 1, 'amount', 40),
  buy('s-bags', 'Other', 'Heavy trash bags', 0, 20, 'bags', 10),
];

const dish = (id: string, course: MenuItem['course'], name: string, perGuest: number): MenuItem => ({
  id, course, name, perGuest, source: '', decided: false, notes: '',
});

const menu: MenuItem[] = [
  dish('m-salad', 'To start', 'Garden salad and warm rolls', 1),
  dish('m-chicken', 'Mains', 'Roasted chicken', 0.8),
  dish('m-ziti', 'Mains', 'Baked ziti, meatless', 0.5),
  dish('m-potato', 'Sides', 'Roasted potatoes', 1),
  dish('m-greens', 'Sides', 'Green beans', 1),
  dish('m-cake', 'Dessert', 'Birthday cake', 1),
  dish('m-lemon', 'Drinks', 'Lemonade, iced tea and water', 2),
  dish('m-coffee', 'Drinks', 'Coffee and hot tea', 0.7),
];

const at = (id: string, time: string, title: string): TimelineItem => ({ id, time, title, owner: '' });
const timeline: TimelineItem[] = [
  at('d-setup', '12:00', 'Doors open for setup: tables, linens, lights'),
  at('d-food', '15:30', 'Bring in the food and warm it up'),
  at('d-check', '16:15', 'Sound check and final walk through'),
  at('d-doors', '17:00', 'Guests arrive, welcome at the door'),
  at('d-grace', '17:30', 'Welcome and grace'),
  at('d-dinner', '17:40', 'Dinner is served'),
  at('d-words', '18:45', 'Words from family and friends'),
  at('d-cake', '19:15', 'Cake and candles'),
  at('d-photo', '19:30', 'Group photo'),
  at('d-games', '19:40', 'Games, then prizes for the winners'),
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

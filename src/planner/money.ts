import type { ShoppingItem } from '../../shared/schema.ts';

export function amountNeeded(item: Pick<ShoppingItem, 'perGuest' | 'quantity'>, headcount: number): number {
  // Rounding first keeps 0.6 x 60 at 36 instead of 37.
  return item.perGuest > 0
    ? Math.ceil(Number((item.perGuest * headcount).toFixed(6)))
    : item.quantity;
}

/** `expected` uses the real price once there is one, and the estimate until then. */
export function spending(items: ShoppingItem[]) {
  return items.reduce(
    (sum, i) => ({
      spent: sum.spent + (i.bought ? i.actual || i.estimate : 0),
      expected: sum.expected + (i.actual || i.estimate),
    }),
    { spent: 0, expected: 0 },
  );
}

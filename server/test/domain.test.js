import assert from 'node:assert/strict';
import { test } from 'node:test';
import { intersectsWindow, peakQuantity, rentalDays, transition } from '../domain.js';

test('stock follows the peak occupancy of half-open intervals', () => {
  const bookings = [
    { start_date: '2032-02-15', end_date: '2032-02-17', quantity: 2 },
    { start_date: '2032-02-17', end_date: '2032-02-21', quantity: 3 },
    { start_date: '2032-02-20', end_date: '2032-02-22', quantity: 2 },
  ];
  assert.equal(peakQuantity(bookings), 5);
  assert.equal(peakQuantity(bookings, '2032-02-16', '2032-02-20'), 3);
  assert.equal(peakQuantity(bookings, '2032-02-22', '2032-02-23'), 0);
  assert.equal(rentalDays('2032-02-28', '2032-03-01', false), 2);
  assert.throws(() => rentalDays('2032-02-29', '2032-02-29', false), { status: 422 });
  assert.equal(intersectsWindow({ available_from: '2032-02-15', available_to: '2032-02-20' },
    '2032-02-18', '2032-02-20'), true);
});

test('collection and return require both parties', () => {
  const booking = { owner_id: 1, renter_id: 2, status: 'confirmed', start_date: '2032-02-15' };
  assert.throws(() => transition(booking, 3, 'collect', '2032-02-15'), { status: 404 });
  assert.throws(() => transition(booking, 1, 'collect', '2032-02-14'), { status: 409 });
  const collected = transition(booking, 1, 'collect', '2032-02-15');
  assert.deepEqual(collected, { owner_collected: true, status: 'confirmed' });
  assert.throws(() => transition({ ...booking, ...collected }, 2, 'cancel'), { status: 409 });
  assert.deepEqual(transition({ ...booking, ...collected }, 2, 'collect', '2032-02-15'),
    { renter_collected: true, status: 'in_progress' });
  assert.deepEqual(transition({ ...booking, status: 'in_progress', owner_returned: true }, 2, 'return'),
    { renter_returned: true, status: 'returned' });
});

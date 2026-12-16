import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';

const derive = promisify(scrypt);
const scryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 ** 2 };
export const password = z.string().min(12).max(128);

export async function hashPassword(secret) {
  const salt = randomBytes(16).toString('hex');
  const digest = await derive(secret, salt, 64, scryptOptions);
  return salt + ':' + digest.toString('hex');
}

export async function verifyPassword(secret, stored) {
  const [salt, hex] = (stored || '00000000000000000000000000000000:' + '0'.repeat(128)).split(':');
  const digest = await derive(secret, salt, 64, scryptOptions);
  return timingSafeEqual(digest, Buffer.from(hex, 'hex')) && Boolean(stored);
}

export function requireRule(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export const id = z.union([z.number(), z.string().regex(/^[1-9]\d*$/).transform(Number)]).pipe(z.number().int().positive().max(4294967295));
export const text = (min, max) => z.string().trim().min(min).max(max);
export const condition = z.enum(['new', 'excellent', 'good', 'fair']);
export const quantity = z.number().int().min(1).max(1000);
export const price = z.number().int().min(1).max(100000000);
export const period = z.object({ start_date: z.iso.date(), end_date: z.iso.date() });
export const photo = z.string().regex(/^\/(?:media\/[a-f0-9-]{36}|demo\/[a-z0-9-]+)\.jpg$/);
export const statusLabels = {
  pending: 'En attente', confirmed: 'Confirmée', in_progress: 'En cours', returned: 'Restituée',
  completed: 'Clôturée', refused: 'Refusée', cancelled: 'Annulée',
};

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Casablanca' }).format(new Date());
}

export function rentalDays(start, end, future = true) {
  const days = (Date.parse(end) - Date.parse(start)) / 86400000;
  requireRule(Number.isInteger(days) && days > 0 && days <= 365 && (!future || start >= today()), 422,
    'Choisissez une période valide de 1 à 365 jours. La date de fin est exclue.');
  return days;
}

export function peakQuantity(bookings, start, end) {
  const events = [];
  for (const booking of bookings) {
    const from = start && booking.start_date < start ? start : booking.start_date;
    const to = end && booking.end_date > end ? end : booking.end_date;
    if (from < to) events.push([from, booking.quantity], [to, -booking.quantity]);
  }
  events.sort(([a, da], [b, db]) => a.localeCompare(b) || da - db);
  let current = 0;
  let peak = 0;
  for (const [, change] of events) {
    current += change;
    peak = Math.max(peak, current);
  }
  return peak;
}

export function intersectsWindow(resource, start, end) {
  return !resource.available_from || (resource.available_from <= start && end <= resource.available_to);
}

export function transition(reservation, actor, action, date = today()) {
  const { status, owner_id, renter_id } = reservation;
  requireRule(actor === owner_id || actor === renter_id, 404, 'Réservation introuvable.');
  const owner = actor === owner_id;
  if (status === 'pending' && owner && action === 'confirm') return { status: 'confirmed' };
  if (status === 'pending' && owner && action === 'refuse') return { status: 'refused' };
  if ((status === 'pending' || (status === 'confirmed' && !reservation.owner_collected && !reservation.renter_collected)) && action === 'cancel') {
    return { status: 'cancelled' };
  }
  if (status === 'confirmed' && action === 'collect' && date >= reservation.start_date) {
    return { [owner ? 'owner_collected' : 'renter_collected']: true,
      status: reservation[owner ? 'renter_collected' : 'owner_collected'] ? 'in_progress' : 'confirmed' };
  }
  if (status === 'in_progress' && action === 'return') {
    return { [owner ? 'owner_returned' : 'renter_returned']: true,
      status: reservation[owner ? 'renter_returned' : 'owner_returned'] ? 'returned' : 'in_progress' };
  }
  if (status === 'returned' && action === 'complete') return { status: 'completed' };
  requireRule(false, 409, 'Cette action est indisponible à cette étape de la réservation.');
}

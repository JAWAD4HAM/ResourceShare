import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, transaction } from './db.js';
import { condition, id, intersectsWindow, peakQuantity, period, photo, price, quantity, rentalDays, requireRule, text, today } from './domain.js';
import { ownedPhotos } from './media.js';

export const publicApi = Router();
export const resources = Router();
export const resourceInfo = `SELECT r.*,c.name AS company,cat.name AS category,u.suspended AS owner_suspended
  FROM resources r JOIN companies c ON c.id=r.owner_id JOIN users u ON u.id=c.id JOIN categories cat ON cat.id=r.category_id`;
const visible = "r.status='published' AND u.suspended=0";
const availableBooking = "status IN ('confirmed','in_progress')";
const resourceInput = z.object({
  title: text(3, 120), description: text(3, 3000), category_id: id, city: text(2, 100),
  daily_price: price, quantity, equipment_condition: condition, photos: z.array(photo).max(6),
  available_from: z.iso.date().nullable(), available_to: z.iso.date().nullable(),
});
const filters = z.object({
  q: text(0, 120).optional(), city: text(0, 100).optional(), category_id: id.optional(), condition: condition.optional(),
  min: z.coerce.number().int().min(0).max(100000000).optional(), max: z.coerce.number().int().min(0).max(100000000).optional(),
  start_date: z.iso.date().optional(), end_date: z.iso.date().optional(),
  quantity: z.coerce.number().int().min(1).max(1000).optional(),
  sort: z.enum(['recent', 'price_asc', 'price_desc']).default('recent'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export async function activeCategory(conn, categoryId) {
  requireRule(await one(conn, 'SELECT id FROM categories WHERE id=? AND active=1', [categoryId]), 422, 'Choisissez une catégorie active.');
}

export async function lockResource(conn, resourceId) {
  const resource = await one(conn, 'SELECT * FROM resources WHERE id=? FOR UPDATE', [resourceId]);
  requireRule(resource, 404, 'Ressource introuvable.');
  return resource;
}

export async function availableUnits(conn, resource, start, end) {
  if (!intersectsWindow(resource, start, end)) return 0;
  const bookings = await rows(conn, `SELECT start_date,end_date,quantity FROM reservations
    WHERE resource_id=? AND ${availableBooking} AND start_date<? AND end_date>?`, [resource.id, end, start]);
  return resource.quantity - peakQuantity(bookings, start, end);
}

export async function checkResource(conn, resource, start, end, count) {
  const owner = await one(conn, 'SELECT suspended FROM users WHERE id=? FOR SHARE', [resource.owner_id]);
  requireRule(resource.status === 'published' && !owner.suspended, 409, 'Cette ressource est indisponible.');
  requireRule(await availableUnits(conn, resource, start, end) >= count, 409,
    'La quantité souhaitée est indisponible pour cette période.');
}

publicApi.get('/health', async (_req, res) => {
  await one(db, 'SELECT 1');
  res.json({ ok: true });
});
publicApi.get('/categories', async (_req, res) => res.json(await rows(db, `SELECT cat.id,cat.name,COALESCE(counts.listing_count,0) AS listing_count
  FROM categories cat LEFT JOIN (
    SELECT r.category_id,COUNT(*) AS listing_count FROM resources r JOIN users u ON u.id=r.owner_id
    WHERE ${visible} AND (r.available_to IS NULL OR r.available_to>?) GROUP BY r.category_id
  ) counts ON counts.category_id=cat.id WHERE cat.active=1 ORDER BY cat.name`, [today()])));

publicApi.get('/resources', async (req, res) => {
  const f = filters.parse(req.query);
  requireRule(Boolean(f.start_date) === Boolean(f.end_date), 422, 'Indiquez les deux dates.');
  requireRule(f.min === undefined || f.max === undefined || f.min <= f.max, 422, 'Le prix minimum dépasse le prix maximum.');
  const args = [];
  const clauses = [visible];
  for (const [value, clause] of [
    [f.city, 'LOCATE(?,r.city)>0'], [f.category_id, 'r.category_id=?'], [f.condition, 'r.equipment_condition=?'],
    [f.min, 'r.daily_price>=?'], [f.max, 'r.daily_price<=?'],
  ]) {
    if (value !== undefined && value !== '') {
      clauses.push(clause);
      args.push(value);
    }
  }
  if (f.q) {
    clauses.push("LOCATE(?,CONCAT_WS(' ',r.title,r.description,cat.name))>0");
    args.push(f.q);
  }
  let prefix = '';
  let join = '';
  const dates = [];
  if (f.start_date) {
    rentalDays(f.start_date, f.end_date);
    prefix = `WITH overlapping AS (
      SELECT resource_id,GREATEST(start_date,?) AS starts,LEAST(end_date,?) AS ends,quantity
      FROM reservations WHERE ${availableBooking} AND start_date<? AND end_date>?
    ), changes AS (
      SELECT resource_id,starts AS day,quantity AS delta FROM overlapping
      UNION ALL SELECT resource_id,ends,-CAST(quantity AS SIGNED) FROM overlapping
    ), occupancy AS (
      SELECT resource_id,SUM(SUM(delta)) OVER (PARTITION BY resource_id ORDER BY day) AS used
      FROM changes GROUP BY resource_id,day
    ), peaks AS (SELECT resource_id,MAX(used) AS peak FROM occupancy GROUP BY resource_id) `;
    dates.push(f.start_date, f.end_date, f.end_date, f.start_date);
    join = ' LEFT JOIN peaks p ON p.resource_id=r.id';
    clauses.push('(r.available_from IS NULL OR (r.available_from<=? AND r.available_to>=?))',
      'r.quantity>=COALESCE(p.peak,0)+?');
    args.push(f.start_date, f.end_date, f.quantity || 1);
  } else {
    clauses.push('(r.available_to IS NULL OR r.available_to>?)', 'r.quantity>=?');
    args.push(today(), f.quantity || 1);
  }
  const order = { recent: 'r.created_at DESC,r.id DESC', price_asc: 'r.daily_price ASC,r.id DESC',
    price_desc: 'r.daily_price DESC,r.id DESC' }[f.sort];
  const result = await rows(db, prefix + resourceInfo + join + ` WHERE ${clauses.join(' AND ')} ORDER BY ${order} LIMIT 25 OFFSET ?`,
    [...dates, ...args, (f.page - 1) * 24]);
  res.json({ items: result.slice(0, 24), hasMore: result.length > 24 });
});

publicApi.get('/resources/cache', async (req, res) => {
  const ids = z.string().regex(/^\d+(,\d+){0,99}$/).max(1100).parse(req.query.ids).split(',').map((value) => id.parse(value));
  res.json(await rows(db, resourceInfo + ` WHERE ${visible} AND r.id IN (${ids.map(() => '?').join(',')})`, ids));
});

publicApi.get('/resources/:id', async (req, res) => {
  const result = await one(db, resourceInfo + ' WHERE r.id=? AND ' + visible, [id.parse(req.params.id)]);
  requireRule(result, 404, 'Cette annonce est indisponible.');
  res.json(result);
});

publicApi.get('/resources/:id/availability', async (req, res) => {
  const dates = period.parse(req.query);
  const days = rentalDays(dates.start_date, dates.end_date);
  const resource = await one(db, resourceInfo + ' WHERE r.id=? AND ' + visible, [id.parse(req.params.id)]);
  requireRule(resource, 404, 'Cette annonce est indisponible.');
  res.json({ days, quantity: await availableUnits(db, resource, dates.start_date, dates.end_date), daily_price: resource.daily_price });
});

publicApi.get('/resources/:id/calendar', async (req, res) => {
  const { start_date: start, end_date: end } = period.parse(req.query);
  const days = rentalDays(start, end, false);
  requireRule(days <= 31, 422, 'Consultez un mois à la fois.');
  const resource = await one(db, resourceInfo + ' WHERE r.id=? AND ' + visible, [id.parse(req.params.id)]);
  requireRule(resource, 404, 'Cette annonce est indisponible.');
  const bookings = await rows(db, `SELECT start_date,end_date,quantity FROM reservations
    WHERE resource_id=? AND ${availableBooking} AND start_date<? AND end_date>?`, [resource.id, end, start]);
  const dateAt = (offset) => new Date(Date.parse(start) + offset * 86400000).toISOString().slice(0, 10);
  res.json(Array.from({ length: days }, (_, index) => {
    const date = dateAt(index);
    const tomorrow = dateAt(index + 1);
    const quantity = date >= today() && intersectsWindow(resource, date, tomorrow)
      ? Math.max(0, resource.quantity - peakQuantity(bookings, date, tomorrow)) : 0;
    return { date, quantity };
  }));
});

publicApi.get('/companies/:id', async (req, res) => {
  const companyId = id.parse(req.params.id);
  const company = await one(db, `SELECT c.*,(SELECT AVG(rating) FROM reviews WHERE company_id=c.id) AS rating,
    (SELECT COUNT(*) FROM reviews WHERE company_id=c.id) AS review_count
    FROM companies c JOIN users u ON u.id=c.id WHERE c.id=? AND u.suspended=0`, [companyId]);
  requireRule(company, 404, 'Entreprise introuvable.');
  const reviews = await rows(db, `SELECT c.name AS author,r.rating,r.comment,r.created_at
    FROM reviews r JOIN companies c ON c.id=r.author_id WHERE r.company_id=? ORDER BY r.created_at DESC`, [companyId]);
  res.json({ ...company, reviews });
});

resources.get('/mine', async (req, res) => res.json(await rows(db, resourceInfo + ' WHERE r.owner_id=? ORDER BY r.id DESC', [req.user.id])));

resources.get('/favorites', async (req, res) => res.json(await rows(db, resourceInfo +
  ' JOIN favorites f ON f.resource_id=r.id WHERE f.company_id=? AND ' + visible + ' ORDER BY r.id DESC', [req.user.id])));

resources.put('/favorites/:id', async (req, res) => {
  const resourceId = id.parse(req.params.id);
  requireRule(await one(db, resourceInfo + ' WHERE r.id=? AND ' + visible, [resourceId]), 404, 'Cette annonce est indisponible.');
  await rows(db, 'INSERT IGNORE INTO favorites VALUES (?,?)', [req.user.id, resourceId]);
  res.sendStatus(204);
});

resources.delete('/favorites/:id', async (req, res) => {
  await rows(db, 'DELETE FROM favorites WHERE company_id=? AND resource_id=?', [req.user.id, id.parse(req.params.id)]);
  res.sendStatus(204);
});

async function saveResource(req, res, resourceId) {
  const input = resourceInput.parse(req.body);
  requireRule(Boolean(input.available_from) === Boolean(input.available_to), 422, 'Indiquez les deux dates de disponibilité ou laissez-les vides.');
  if (input.available_from) {
    requireRule(input.available_from >= '1000-01-01' && input.available_from < input.available_to, 422, 'La disponibilité doit se terminer après son début.');
  }
  const savedId = await transaction(async (conn) => {
    const previous = resourceId ? await lockResource(conn, resourceId) : null;
    if (previous) {
      requireRule(previous.owner_id === req.user.id, 404, 'Ressource introuvable.');
      requireRule(!['suspended', 'removed'].includes(previous.status), 409, 'Cette annonce est en cours de modération.');
      const bookings = await rows(conn, `SELECT start_date,end_date,quantity FROM reservations
        WHERE resource_id=? AND ${availableBooking} AND end_date>?`, [resourceId, today()]);
      requireRule(peakQuantity(bookings, today()) <= input.quantity &&
        bookings.every((booking) => intersectsWindow(input, booking.start_date, booking.end_date)), 409,
        'Le stock ou la disponibilité ne couvre plus les réservations confirmées.');
    }
    if (previous?.category_id !== input.category_id) await activeCategory(conn, input.category_id);
    await ownedPhotos(conn, req.user.id, input.photos, previous?.photos);
    const values = [input.title, input.description, input.category_id, input.city, input.daily_price, input.quantity,
      input.equipment_condition, JSON.stringify(input.photos), input.available_from, input.available_to];
    if (previous) {
      await rows(conn, `UPDATE resources SET title=?,description=?,category_id=?,city=?,daily_price=?,quantity=?,
        equipment_condition=?,photos=?,available_from=?,available_to=? WHERE id=?`, [...values, resourceId]);
      return resourceId;
    }
    return (await rows(conn, `INSERT INTO resources
      (title,description,category_id,city,daily_price,quantity,equipment_condition,photos,available_from,available_to,owner_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [...values, req.user.id])).insertId;
  });
  res.status(resourceId ? 200 : 201).json({ id: savedId });
}

resources.post('/', (req, res) => saveResource(req, res));
resources.put('/:id', (req, res) => saveResource(req, res, id.parse(req.params.id)));

resources.patch('/:id/status', async (req, res) => {
  const resourceId = id.parse(req.params.id);
  const { status } = z.object({ status: z.enum(['published', 'archived']) }).parse(req.body);
  await transaction(async (conn) => {
    const resource = await lockResource(conn, resourceId);
    requireRule(resource.owner_id === req.user.id, 404, 'Ressource introuvable.');
    requireRule(['published', 'archived'].includes(resource.status), 409, 'Cette annonce est en cours de modération.');
    if (status === 'published') await activeCategory(conn, resource.category_id);
    await rows(conn, 'UPDATE resources SET status=? WHERE id=?', [status, resourceId]);
  });
  res.sendStatus(204);
});

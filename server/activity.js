import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows } from './db.js';
import { id, requireRule, text } from './domain.js';

export const activity = Router();

activity.get('/dashboard', async (req, res) => {
  const company = req.user.id;
  const [resources, rentals, offers, reviews] = await Promise.all([
    one(db, "SELECT COUNT(*) AS listings,COUNT(CASE WHEN status='published' THEN 1 END) AS active FROM resources WHERE owner_id=?", [company]),
    one(db, `SELECT COUNT(CASE WHEN status='pending' THEN 1 END) AS pending,
      COUNT(CASE WHEN status IN ('confirmed','in_progress','returned') THEN 1 END) AS current,
      COUNT(CASE WHEN status='completed' THEN 1 END) AS completed,
      COALESCE(SUM(CASE WHEN status IN ('confirmed','in_progress','returned','completed') AND owner_id=? THEN total_price END),0) AS revenue
      FROM reservations WHERE owner_id=? OR renter_id=?`, [company, company, company]),
    one(db, 'SELECT COUNT(*) AS received FROM offers o JOIN needs n ON n.id=o.need_id WHERE n.company_id=?', [company]),
    one(db, 'SELECT AVG(rating) AS rating FROM reviews WHERE company_id=?', [company]),
  ]);
  res.json({ ...resources, ...rentals, ...offers, ...reviews });
});

activity.get('/notifications', async (req, res) => res.json(await rows(db,
  'SELECT id,message,target,target_id,read_at,created_at FROM notifications WHERE company_id=? ORDER BY id DESC', [req.user.id])));

activity.patch('/notifications/:id', async (req, res) => {
  await rows(db, 'UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE company_id=? AND id=?',
    [req.user.id, id.parse(req.params.id)]);
  res.sendStatus(204);
});

activity.post('/reports', async (req, res) => {
  const input = z.object({ resource_id: id, reason: text(5, 1000) }).parse(req.body);
  const resource = await one(db, "SELECT owner_id FROM resources WHERE id=? AND status='published'", [input.resource_id]);
  requireRule(resource && resource.owner_id !== req.user.id, 404, 'Annonce introuvable.');
  const { insertId } = await rows(db, 'INSERT INTO reports (company_id,resource_id,reason) VALUES (?,?,?)', [req.user.id, input.resource_id, input.reason]);
  res.status(201).json({ id: insertId });
});

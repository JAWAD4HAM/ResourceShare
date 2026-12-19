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

activity.get('/finances', async (req, res) => {
  const company = req.user.id;
  const [rentals, maintenance, deposits] = await Promise.all([
    rows(db, `SELECT DATE_FORMAT(end_date,'%Y-%m') AS month,
      SUM(CASE WHEN owner_id=? THEN total_price ELSE 0 END) AS income,
      SUM(CASE WHEN renter_id=? THEN total_price ELSE 0 END) AS rental_expense
      FROM reservations WHERE status='completed' AND (owner_id=? OR renter_id=?)
      AND end_date>=DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH),'%Y-%m-01')
      AND end_date<DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 1 MONTH),'%Y-%m-01')
      GROUP BY month ORDER BY month`, [company,company,company,company]),
    rows(db, `SELECT DATE_FORMAT(m.completed_at,'%Y-%m') AS month,SUM(m.cost) AS maintenance_expense
      FROM resource_maintenance m JOIN resources r ON r.id=m.resource_id
      WHERE r.owner_id=? AND m.status='completed'
      AND m.completed_at>=DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH),'%Y-%m-01')
      AND m.completed_at<DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 1 MONTH),'%Y-%m-01') GROUP BY month`, [company]),
    one(db, `SELECT COALESCE(SUM(CASE WHEN r.owner_id=? THEN d.amount END),0) AS received,
      COALESCE(SUM(CASE WHEN r.renter_id=? THEN d.amount END),0) AS paid
      FROM rental_deposits d JOIN reservations r ON r.id=d.reservation_id
      WHERE (r.owner_id=? OR r.renter_id=?) AND d.status IN ('held','return_pending')`, [company,company,company,company]),
  ]);
  const date = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth()-5+i,1)).toISOString().slice(0,7));
  res.json({ months: months.map((month) => {
    const due = rentals.find((r) => r.month === month);
    const expense = maintenance.find((m) => m.month === month);
    return { month, income: Number(due?.income || 0), rental_expense: Number(due?.rental_expense || 0),
      maintenance_expense: Number(expense?.maintenance_expense || 0) };
  }), deposits: { received: Number(deposits.received), paid: Number(deposits.paid) } });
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

import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, transaction } from './db.js';
import { id, requireRule, text } from './domain.js';
import { lockResource, resourceInfo } from './resources.js';

export const admin = Router();
const reason = text(5, 1000);

admin.get('/overview', async (_req, res) => res.json(await one(db, `SELECT
  (SELECT COUNT(*) FROM users WHERE role='company') AS accounts,
  (SELECT COUNT(*) FROM users WHERE suspended=1) AS suspended,
  (SELECT COUNT(*) FROM companies) AS companies,
  (SELECT COUNT(*) FROM resources WHERE status='published') AS listings,
  (SELECT COUNT(*) FROM reservations) AS rentals,
  (SELECT COUNT(*) FROM reports WHERE status='open') AS reports`)));

admin.get('/accounts', async (_req, res) => res.json(await rows(db, `SELECT u.id,u.email,u.name,u.suspended,u.created_at,c.name AS company
  FROM users u JOIN companies c ON c.id=u.id ORDER BY u.id DESC`)));
admin.get('/companies', async (_req, res) => res.json(await rows(db, `SELECT c.*,u.suspended
  FROM companies c JOIN users u ON u.id=c.id ORDER BY c.id DESC`)));
admin.get('/categories', async (_req, res) => res.json(await rows(db, 'SELECT * FROM categories ORDER BY id')));
admin.get('/resources', async (_req, res) => res.json(await rows(db, resourceInfo + ' ORDER BY r.id DESC')));
admin.get('/reports', async (_req, res) => res.json(await rows(db, `SELECT p.*,r.title AS resource,r.owner_id,c.name AS company
  FROM reports p JOIN resources r ON r.id=p.resource_id JOIN companies c ON c.id=p.company_id
  ORDER BY p.id DESC`)));
admin.get('/audit', async (_req, res) => res.json(await rows(db, `SELECT m.*,u.name AS admin
  FROM moderation m JOIN users u ON u.id=m.admin_id ORDER BY m.id DESC`)));

const record = (conn, req, target, targetId, action, why) => rows(conn,
  'INSERT INTO moderation (admin_id,target,target_id,action,reason) VALUES (?,?,?,?,?)', [req.user.id, target, targetId, action, why]);

admin.patch('/accounts/:id', async (req, res) => {
  const target = id.parse(req.params.id);
  const input = z.object({ suspended: z.boolean(), reason }).parse(req.body);
  await transaction(async (conn) => {
    const account = await one(conn, "SELECT suspended FROM users WHERE id=? AND role='company' FOR UPDATE", [target]);
    requireRule(account, 404, 'Compte introuvable.');
    if (Boolean(account.suspended) === input.suspended) return;
    await rows(conn, 'UPDATE users SET suspended=? WHERE id=?', [input.suspended, target]);
    if (input.suspended) await rows(conn, 'DELETE FROM sessions WHERE user_id=?', [target]);
    await record(conn, req, 'account', target, input.suspended ? 'suspend' : 'reactivate', input.reason);
  });
  res.sendStatus(204);
});

admin.patch('/resources/:id', async (req, res) => {
  const input = z.object({ status: z.enum(['published', 'suspended', 'removed']), reason }).parse(req.body);
  await transaction(async (conn) => {
    const resource = await lockResource(conn, id.parse(req.params.id));
    if (resource.status === input.status) return;
    requireRule(input.status !== 'published' || resource.status === 'suspended', 409, 'Seule une annonce suspendue peut être rétablie.');
    requireRule(resource.status !== 'removed', 409, 'L’annonce a déjà été retirée.');
    await rows(conn, 'UPDATE resources SET status=? WHERE id=?', [input.status, resource.id]);
    await record(conn, req, 'resource', resource.id, input.status, input.reason);
  });
  res.sendStatus(204);
});

admin.patch('/reports/:id', async (req, res) => {
  const target = id.parse(req.params.id);
  const input = z.object({ reason }).parse(req.body);
  await transaction(async (conn) => {
    const result = await rows(conn, "UPDATE reports SET status='closed' WHERE id=? AND status='open'", [target]);
    requireRule(result.affectedRows, 409, 'Signalement introuvable ou déjà traité.');
    await record(conn, req, 'report', target, 'close', input.reason);
  });
  res.sendStatus(204);
});

async function saveCategory(req, res, target) {
  const input = z.object({ name: text(2, 80), active: z.boolean(), reason }).parse(req.body);
  const categoryId = await transaction(async (conn) => {
    const result = target
      ? await rows(conn, 'UPDATE categories SET name=?,active=? WHERE id=?', [input.name, input.active, target])
      : await rows(conn, 'INSERT INTO categories (name,active) VALUES (?,?)', [input.name, input.active]);
    requireRule(result.affectedRows, 404, 'Catégorie introuvable.');
    const categoryId = target || result.insertId;
    await record(conn, req, 'category', categoryId, target ? 'update' : 'create', input.reason);
    return categoryId;
  });
  res.status(target ? 200 : 201).json({ id: categoryId });
}
admin.post('/categories', (req, res) => saveCategory(req, res));
admin.put('/categories/:id', (req, res) => saveCategory(req, res, id.parse(req.params.id)));

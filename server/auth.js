import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db, one, rows, transaction } from './db.js';
import { hashPassword, verifyPassword, requireRule, password, text, photo } from './domain.js';
import { ownedPhotos } from './media.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const credential = z.object({ email, password });
const registration = credential.extend({ name: text(2, 100), company: text(2, 120) });
const hashToken = (token) => createHash('sha256').update(token).digest();
const accountFields = 'u.id,u.email,u.name,u.role,u.suspended';
const privateAccount = (conn, id) => one(conn,
  `SELECT ${accountFields},c.name AS company,c.sector,c.description,c.city,c.contact,c.logo
  FROM users u LEFT JOIN companies c ON c.id=u.id WHERE u.id=?`, [id]);

async function session(conn, userId) {
  const token = randomBytes(32).toString('hex');
  await rows(conn, 'DELETE FROM sessions WHERE user_id=? AND expires_at<=UTC_TIMESTAMP()', [userId]);
  await rows(conn, 'INSERT INTO sessions VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 7 DAY)', [hashToken(token), userId]);
  return { token, user: await privateAccount(conn, userId) };
}

export async function authenticate(req, _res, next) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get('authorization') || '');
  requireRule(match, 401, 'Connectez-vous pour continuer.');
  req.tokenHash = hashToken(match[1]);
  req.user = await one(db, `SELECT ${accountFields} FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()`, [req.tokenHash]);
  requireRule(req.user, 401, 'Votre session a expiré. Reconnectez-vous.');
  requireRule(!req.user.suspended, 403, 'Ce compte est suspendu.');
  next();
}

export const role = (expected) => (req, _res, next) => {
  requireRule(req.user.role === expected, 403, 'Cet espace est réservé aux comptes autorisés.');
  next();
};

export const companyOnly = role('company');
export const auth = Router();
const loginLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans une minute.' } });

auth.post('/register', loginLimit, async (req, res) => {
  const input = registration.parse(req.body);
  const digest = await hashPassword(input.password);
  const result = await transaction(async (conn) => {
    const { insertId } = await rows(conn, 'INSERT INTO users (name,email,password_hash) VALUES (?,?,?)',
      [input.name, input.email, digest]);
    await rows(conn, 'INSERT INTO companies (id,name,description) VALUES (?,?,?)', [insertId, input.company, '']);
    return session(conn, insertId);
  });
  res.status(201).json(result);
});

auth.post('/login', loginLimit, async (req, res) => {
  const input = credential.extend({ password: z.string().min(1).max(128) }).parse(req.body);
  const user = await one(db, 'SELECT id,password_hash FROM users WHERE email=?', [input.email]);
  requireRule(await verifyPassword(input.password, user?.password_hash), 401, 'Adresse ou mot de passe incorrect.');
  res.json(await transaction(async (conn) => {
    const current = await one(conn, 'SELECT suspended,password_hash FROM users WHERE id=? FOR UPDATE', [user.id]);
    requireRule(current.password_hash === user.password_hash, 401, 'Adresse ou mot de passe incorrect.');
    requireRule(!current.suspended, 403, 'Ce compte est suspendu.');
    return session(conn, user.id);
  }));
});

auth.post('/logout', authenticate, async (req, res) => {
  await rows(db, 'DELETE FROM sessions WHERE token_hash=?', [req.tokenHash]);
  res.sendStatus(204);
});
auth.get('/me', authenticate, async (req, res) => res.json(await privateAccount(db, req.user.id)));

auth.patch('/me', authenticate, async (req, res) => {
  const input = z.object({ name: text(2, 100), email }).parse(req.body);
  await rows(db, 'UPDATE users SET name=?, email=? WHERE id=?', [input.name, input.email, req.user.id]);
  res.json(await privateAccount(db, req.user.id));
});

auth.post('/password', authenticate, loginLimit, async (req, res) => {
  const input = z.object({ current: z.string().min(1).max(128), password }).parse(req.body);
  const user = await one(db, 'SELECT password_hash FROM users WHERE id=?', [req.user.id]);
  requireRule(await verifyPassword(input.current, user.password_hash), 422, 'Le mot de passe actuel est incorrect.');
  const digest = await hashPassword(input.password);
  await transaction(async (conn) => {
    const update = await rows(conn, 'UPDATE users SET password_hash=? WHERE id=? AND password_hash=?', [digest, req.user.id, user.password_hash]);
    requireRule(update.affectedRows, 409, 'Le mot de passe a déjà changé. Reconnectez-vous.');
    await rows(conn, 'DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [req.user.id, req.tokenHash]);
  });
  res.sendStatus(204);
});

auth.put('/company', authenticate, companyOnly, async (req, res) => {
  const input = z.object({ name: text(2, 120), sector: text(0, 100), description: text(0, 3000),
    city: text(0, 100), contact: text(0, 150), logo: photo.nullable() }).parse(req.body);
  await ownedPhotos(db, req.user.id, input.logo ? [input.logo] : []);
  await rows(db, 'UPDATE companies SET name=?,sector=?,description=?,city=?,contact=?,logo=? WHERE id=?',
    [input.name, input.sector, input.description, input.city, input.contact, input.logo, req.user.id]);
  res.json(await privateAccount(db, req.user.id));
});

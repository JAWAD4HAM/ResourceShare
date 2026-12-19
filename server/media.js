import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import sharp from 'sharp';
import { db, one, rows } from './db.js';
import { requireRule } from './domain.js';

export async function ownedPhotos(conn, owner, photos, previous = []) {
  for (const path of photos) {
    if (previous.includes(path)) continue;
    const found = path.startsWith('/media/') && await one(conn, 'SELECT 1 FROM media WHERE id=? AND owner_id=?',
      [path.slice(7, -4), owner]);
    requireRule(found, 422, 'Importez une photo depuis votre appareil.');
  }
}

export const serveMedia = Router();
serveMedia.get('/:file', async (req, res) => {
  requireRule(/^[a-f0-9-]{36}\.jpg$/.test(req.params.file), 404, 'Image introuvable.');
  const record = await one(db, 'SELECT image FROM media WHERE id=?', [req.params.file.slice(0, -4)]);
  requireRule(record, 404, 'Image introuvable.');
  res.set('Cache-Control', 'public, max-age=86400').type('jpeg').send(record.image);
});

export async function normalizeImage(buffer) {
  let image;
  try {
    const source = sharp(buffer, { limitInputPixels: 36_000_000, failOn: 'error' });
    const { format } = await source.metadata();
    requireRule(['jpeg', 'png', 'webp', 'heif'].includes(format), 422, 'Format d’image incompatible.');
    image = await source.rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 83 }).toBuffer();
  } catch {
    requireRule(false, 422, 'Utilisez une photo JPEG, PNG, WebP ou HEIF de taille compatible.');
  }
  return image;
}

export const uploadMedia = Router();
uploadMedia.post('/', rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Limite d’import atteinte. Réessayez dans une minute.' } }),
express.raw({ limit: '10mb', type: 'application/octet-stream', inflate: false }), async (req, res) => {
  requireRule(Buffer.isBuffer(req.body) && req.body.length > 0, 422, 'Sélectionnez une image.');
  const image = await normalizeImage(req.body);
  const mediaId = randomUUID();
  await rows(db, 'INSERT INTO media VALUES (?,?,?)', [mediaId, req.user.id, image]);
  res.status(201).json({ path: '/media/' + mediaId + '.jpg' });
});

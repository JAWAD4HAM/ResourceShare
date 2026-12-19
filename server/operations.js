import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db, one, rows, transaction } from './db.js';
import { condition, id, price, requireRule, text } from './domain.js';
import { normalizeImage } from './media.js';

export const operations = Router();
export const inspectionUploads = Router();
export const maintenance = Router();

async function rental(conn, reservationId, companyId, lock = false) {
  const item = await one(conn, 'SELECT * FROM reservations WHERE id=? AND (owner_id=? OR renter_id=?)' + (lock ? ' FOR UPDATE' : ''),
    [reservationId, companyId, companyId]);
  requireRule(item, 404, 'Réservation introuvable.');
  return item;
}

async function notifyPartner(conn, item, actor, message) {
  const other = actor === item.owner_id ? item.renter_id : item.owner_id;
  await rows(conn, "INSERT INTO notifications (company_id,message,target,target_id) VALUES (?,?,'reservations',?)",
    [other, message + ' · ' + item.resource_title, item.id]);
}

operations.get('/:id/deposit', async (req, res) => {
  const item = await rental(db, id.parse(req.params.id), req.user.id);
  res.json(await one(db, 'SELECT * FROM rental_deposits WHERE reservation_id=?', [item.id]) || null);
});

operations.post('/:id/deposit', async (req, res) => {
  const { action, amount } = z.object({
    action: z.enum(['propose','accept','receive','refund','acknowledge','cancel']), amount: price.optional(),
  }).parse(req.body);
  await transaction(async (conn) => {
    const item = await rental(conn, id.parse(req.params.id), req.user.id, true);
    const owner = req.user.id === item.owner_id;
    const deposit = await one(conn, 'SELECT * FROM rental_deposits WHERE reservation_id=? FOR UPDATE', [item.id]);
    const open = ['pending','confirmed'].includes(item.status);
    if (action === 'propose') {
      requireRule(owner && open && amount && (!deposit || ['proposed','cancelled'].includes(deposit.status)), 409, 'La caution ne peut pas être proposée à cette étape.');
      await rows(conn, "INSERT INTO rental_deposits (reservation_id,amount) VALUES (?,?) ON DUPLICATE KEY UPDATE amount=?,status='proposed'",
        [item.id, amount, amount]);
    } else {
      requireRule(deposit, 409, 'Aucune caution proposée.');
      const transitions = {
        accept: [!owner && open, 'proposed', 'accepted'],
        receive: [owner && ['confirmed','in_progress'].includes(item.status), 'accepted', 'held'],
        refund: [owner && ['returned','completed','cancelled'].includes(item.status), 'held', 'return_pending'],
        acknowledge: [!owner, 'return_pending', 'returned'],
        cancel: [true, ['proposed','accepted'], 'cancelled'],
      };
      const [allowed, from, to] = transitions[action];
      requireRule(allowed && (Array.isArray(from) ? from.includes(deposit.status) : deposit.status === from), 409, 'Cette action est indisponible pour la caution.');
      await rows(conn, 'UPDATE rental_deposits SET status=? WHERE reservation_id=?', [to, item.id]);
    }
    await notifyPartner(conn, item, req.user.id, 'Caution mise à jour');
  });
  res.sendStatus(204);
});

const stage = z.enum(['before','after']);
function checkInspectionStage(item, actor, phase) {
  const owner = actor === item.owner_id;
  requireRule(phase === 'before'
    ? item.status === 'confirmed' && !(owner ? item.owner_collected : item.renter_collected)
    : item.status === 'in_progress' && !(owner ? item.owner_returned : item.renter_returned),
  409, 'L’état des lieux doit être enregistré avant votre confirmation de remise ou de restitution.');
}

inspectionUploads.post('/:id/:stage', rateLimit({ windowMs: 60_000, limit: 12 }), express.raw({ limit: '10mb', type: 'application/octet-stream', inflate: false }),
  async (req, res) => {
    const reservationId = id.parse(req.params.id);
    const phase = stage.parse(req.params.stage);
    requireRule(Buffer.isBuffer(req.body) && req.body.length > 0, 422, 'Sélectionnez une image.');
    const item = await rental(db, reservationId, req.user.id);
    checkInspectionStage(item, req.user.id, phase);
    const image = await normalizeImage(req.body);
    const photoId = randomUUID();
    await transaction(async (conn) => {
      const current = await rental(conn, reservationId, req.user.id, true);
      checkInspectionStage(current, req.user.id, phase);
      requireRule(!await one(conn, 'SELECT 1 FROM rental_inspections WHERE reservation_id=? AND author_id=? AND stage=?', [reservationId, req.user.id, phase]),
        409, 'Cet état des lieux est déjà enregistré.');
      const count = await one(conn, 'SELECT COUNT(*) AS count FROM inspection_photos WHERE reservation_id=? AND author_id=? AND stage=?', [reservationId, req.user.id, phase]);
      requireRule(count.count < 4, 409, 'Quatre photos maximum par état des lieux.');
      await rows(conn, 'INSERT INTO inspection_photos (id,reservation_id,author_id,stage,image) VALUES (?,?,?,?,?)',
        [photoId, reservationId, req.user.id, phase, image]);
    });
    res.status(201).json({ id: photoId });
  });

operations.get('/:id/inspections', async (req, res) => {
  const item = await rental(db, id.parse(req.params.id), req.user.id);
  const reports = await rows(db, 'SELECT i.*,c.name AS author FROM rental_inspections i JOIN companies c ON c.id=i.author_id WHERE reservation_id=? ORDER BY i.id', [item.id]);
  const photos = await rows(db, 'SELECT id,inspection_id,stage,author_id FROM inspection_photos WHERE reservation_id=? AND (inspection_id IS NOT NULL OR author_id=?)', [item.id, req.user.id]);
  res.json({ reports, photos });
});

operations.get('/:id/inspections/photos/:photo', async (req, res) => {
  const item = await rental(db, id.parse(req.params.id), req.user.id);
  const photo = await one(db, 'SELECT image FROM inspection_photos WHERE reservation_id=? AND id=? AND (inspection_id IS NOT NULL OR author_id=?)',
    [item.id, z.uuid().parse(req.params.photo), req.user.id]);
  requireRule(photo, 404, 'Photo introuvable.');
  res.json({ base64: photo.image.toString('base64') });
});

operations.delete('/:id/inspections/photos/:photo', async (req, res) => {
  await transaction(async (conn) => {
    const item = await rental(conn, id.parse(req.params.id), req.user.id, true);
    await rows(conn, 'DELETE FROM inspection_photos WHERE id=? AND reservation_id=? AND author_id=? AND inspection_id IS NULL',
      [z.uuid().parse(req.params.photo), item.id, req.user.id]);
  });
  res.sendStatus(204);
});

operations.post('/:id/inspections', async (req, res) => {
  const input = z.object({ stage, equipment_condition: condition, notes: text(0,2000) }).parse(req.body);
  await transaction(async (conn) => {
    const item = await rental(conn, id.parse(req.params.id), req.user.id, true);
    checkInspectionStage(item, req.user.id, input.stage);
    const photos = await rows(conn, 'SELECT id FROM inspection_photos WHERE reservation_id=? AND author_id=? AND stage=? AND inspection_id IS NULL',
      [item.id, req.user.id, input.stage]);
    requireRule(photos.length > 0, 422, 'Ajoutez au moins une photo.');
    const { insertId } = await rows(conn, 'INSERT INTO rental_inspections (reservation_id,author_id,stage,equipment_condition,notes) VALUES (?,?,?,?,?)',
      [item.id, req.user.id, input.stage, input.equipment_condition, input.notes]);
    await rows(conn, 'UPDATE inspection_photos SET inspection_id=? WHERE reservation_id=? AND author_id=? AND stage=? AND inspection_id IS NULL',
      [insertId, item.id, req.user.id, input.stage]);
    await notifyPartner(conn, item, req.user.id, 'Nouvel état des lieux');
  });
  res.sendStatus(201);
});

operations.get('/:id/incidents', async (req, res) => {
  const item = await rental(db, id.parse(req.params.id), req.user.id);
  res.json(await rows(db, 'SELECT i.*,c.name AS reporter FROM rental_incidents i JOIN companies c ON c.id=i.reporter_id WHERE reservation_id=? ORDER BY i.id DESC', [item.id]));
});

operations.post('/:id/incidents', async (req, res) => {
  const input = z.object({ title: text(3,120), description: text(3,2000) }).parse(req.body);
  const incident = await transaction(async (conn) => {
    const item = await rental(conn, id.parse(req.params.id), req.user.id, true);
    requireRule(['confirmed','in_progress','returned','completed'].includes(item.status), 409, 'Cette location ne permet pas de déclarer un incident.');
    const { insertId } = await rows(conn, 'INSERT INTO rental_incidents (reservation_id,reporter_id,title,description) VALUES (?,?,?,?)', [item.id, req.user.id, input.title, input.description]);
    await notifyPartner(conn, item, req.user.id, 'Incident déclaré');
    return insertId;
  });
  res.status(201).json({ id: incident });
});

operations.patch('/:id/incidents/:incident', async (req, res) => {
  const { resolution } = z.object({ resolution: text(3,2000) }).parse(req.body);
  await transaction(async (conn) => {
    const item = await rental(conn, id.parse(req.params.id), req.user.id, true);
    const incident = await one(conn, 'SELECT * FROM rental_incidents WHERE id=? AND reservation_id=? FOR UPDATE', [id.parse(req.params.incident), item.id]);
    requireRule(incident && incident.reporter_id === req.user.id, 404, 'Incident introuvable.');
    requireRule(incident.status === 'open', 409, 'Cet incident est déjà résolu.');
    await rows(conn, "UPDATE rental_incidents SET status='resolved',resolution=?,resolved_by=?,resolved_at=UTC_TIMESTAMP() WHERE id=?", [resolution, req.user.id, incident.id]);
    await notifyPartner(conn, item, req.user.id, 'Incident résolu');
  });
  res.sendStatus(204);
});

async function ownedResource(conn, resourceId, actor, lock = false) {
  const item = await one(conn, 'SELECT id,title FROM resources WHERE id=? AND owner_id=?' + (lock ? ' FOR UPDATE' : ''), [resourceId, actor]);
  requireRule(item, 404, 'Ressource introuvable.');
  return item;
}

maintenance.get('/:id/maintenance', async (req, res) => {
  const item = await ownedResource(db, id.parse(req.params.id), req.user.id);
  res.json({ resource: item, items: await rows(db, 'SELECT * FROM resource_maintenance WHERE resource_id=? ORDER BY id DESC', [item.id]) });
});

maintenance.post('/:id/maintenance', async (req, res) => {
  const input = z.object({ title: text(3,120), description: text(0,2000), planned_date: z.iso.date().refine((date) => date >= '1000-01-01') }).parse(req.body);
  const item = await ownedResource(db, id.parse(req.params.id), req.user.id);
  const { insertId } = await rows(db, 'INSERT INTO resource_maintenance (resource_id,title,description,planned_date) VALUES (?,?,?,?)',
    [item.id, input.title, input.description, input.planned_date]);
  res.status(201).json({ id: insertId });
});

maintenance.patch('/:id/maintenance/:maintenance', async (req, res) => {
  const input = z.object({ status: z.enum(['in_progress','completed','cancelled']), cost: z.number().int().min(0).max(100000000).optional() }).parse(req.body);
  await transaction(async (conn) => {
    const item = await ownedResource(conn, id.parse(req.params.id), req.user.id, true);
    const entry = await one(conn, 'SELECT * FROM resource_maintenance WHERE id=? AND resource_id=? FOR UPDATE', [id.parse(req.params.maintenance), item.id]);
    requireRule(entry, 404, 'Intervention introuvable.');
    requireRule((entry.status === 'planned' && ['in_progress','cancelled'].includes(input.status)) ||
      (entry.status === 'in_progress' && ['completed','cancelled'].includes(input.status)), 409, 'Transition indisponible.');
    requireRule(input.status !== 'completed' || input.cost !== undefined, 422, 'Indiquez le coût réel, même s’il est nul.');
    await rows(conn, 'UPDATE resource_maintenance SET status=?,cost=?,completed_at=IF(?=\'completed\',UTC_TIMESTAMP(),NULL) WHERE id=?',
      [input.status, input.status === 'completed' ? input.cost : null, input.status, entry.id]);
  });
  res.sendStatus(204);
});

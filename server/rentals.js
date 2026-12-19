import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, transaction } from './db.js';
import { id, period, price, quantity, rentalDays, requireRule, statusLabels, text, today, transition } from './domain.js';
import { issueDocument, renderDocument } from './documents.js';
import { activeCategory, checkResource, lockResource } from './resources.js';

export const rentals = Router();
export const needs = Router();
export const notify = (conn, company, message, target, targetId) => rows(conn,
  'INSERT INTO notifications (company_id,message,target,target_id) VALUES (?,?,?,?)', [company, message, target, targetId]);
const reservationInfo = `SELECT r.*,o.name AS owner,c.name AS renter,
  EXISTS(SELECT 1 FROM reviews rv WHERE rv.reservation_id=r.id AND rv.author_id=?) AS reviewed,
  EXISTS(SELECT 1 FROM rental_documents d WHERE d.reservation_id=r.id AND d.kind='contract') AS has_contract
  FROM reservations r JOIN companies o ON o.id=r.owner_id JOIN companies c ON c.id=r.renter_id`;

async function createReservation(conn, resource, renter, input, offer = null) {
  const days = rentalDays(input.start_date, input.end_date);
  requireRule(resource.owner_id !== renter, 422, 'Vous ne pouvez pas louer votre propre ressource.');
  const account = await one(conn, 'SELECT suspended FROM users WHERE id=? FOR SHARE', [renter]);
  requireRule(!account.suspended, 403, 'Le compte du locataire est suspendu.');
  await checkResource(conn, resource, input.start_date, input.end_date, input.quantity);
  if (!offer) requireRule(input.daily_price === resource.daily_price, 409, 'Le tarif a changé. Actualisez le devis.');
  const { insertId } = await rows(conn, `INSERT INTO reservations
    (resource_id,resource_title,owner_id,renter_id,offer_id,start_date,end_date,quantity,daily_price,total_price)
    VALUES (?,?,?,?,?,?,?,?,?,?)`, [resource.id, resource.title, resource.owner_id, renter, offer?.id ?? null,
    input.start_date, input.end_date, input.quantity, resource.daily_price,
    offer?.total_price ?? resource.daily_price * days * input.quantity]);
  await notify(conn, resource.owner_id, 'Nouvelle demande · ' + resource.title, 'reservations', insertId);
  return insertId;
}

rentals.get('/', async (req, res) => res.json(await rows(db, reservationInfo +
  ' WHERE r.owner_id=? OR r.renter_id=? ORDER BY r.id DESC', [req.user.id, req.user.id, req.user.id])));

rentals.get('/:id', async (req, res) => {
  const current = await one(db, reservationInfo + ' WHERE r.id=? AND (r.owner_id=? OR r.renter_id=?)',
    [req.user.id, id.parse(req.params.id), req.user.id, req.user.id]);
  requireRule(current, 404, 'Réservation introuvable.');
  res.json(current);
});

async function participant(conn, reservationId, companyId) {
  const item = await one(conn, 'SELECT * FROM reservations WHERE id=? AND (owner_id=? OR renter_id=?)',
    [reservationId, companyId, companyId]);
  requireRule(item, 404, 'Réservation introuvable.');
  return item;
}

rentals.get('/:id/messages', async (req, res) => {
  const reservation = await participant(db, id.parse(req.params.id), req.user.id);
  const before = req.query.before === undefined ? null : id.parse(req.query.before);
  const messages = await rows(db, `SELECT m.id,m.sender_id,c.name AS sender,m.body,m.created_at
    FROM reservation_messages m JOIN companies c ON c.id=m.sender_id
    WHERE m.reservation_id=? AND (? IS NULL OR m.id<?) ORDER BY m.id DESC LIMIT 51`,
    [reservation.id, before, before]);
  res.json({ items: messages.slice(0, 50).reverse(), hasMore: messages.length > 50 });
});

rentals.post('/:id/messages', async (req, res) => {
  const { body } = z.object({ body: text(1, 2000) }).parse(req.body);
  const messageId = await transaction(async (conn) => {
    const reservation = await participant(conn, id.parse(req.params.id), req.user.id);
    const other = reservation.owner_id === req.user.id ? reservation.renter_id : reservation.owner_id;
    const { insertId } = await rows(conn, 'INSERT INTO reservation_messages (reservation_id,sender_id,body) VALUES (?,?,?)',
      [reservation.id, req.user.id, body]);
    await notify(conn, other, 'Nouveau message · ' + reservation.resource_title, 'reservations', reservation.id);
    return insertId;
  });
  res.status(201).json({ id: messageId });
});

rentals.get('/:id/documents/:kind', async (req, res) => {
  const kind = z.enum(['contract', 'invoice']).parse(req.params.kind);
  const document = await transaction(async (conn) => {
    const item = await participant(conn, id.parse(req.params.id), req.user.id);
    const existing = await one(conn, 'SELECT * FROM rental_documents WHERE reservation_id=? AND kind=?', [item.id, kind]);
    if (existing) return existing;
    requireRule(kind === 'invoice' ? item.status === 'completed' : ['confirmed','in_progress','returned','completed'].includes(item.status),
      409, 'Ce document sera disponible à l’étape correspondante de la location.');
    // Existing rentals predate document snapshots.
    await issueDocument(conn, item, kind);
    return one(conn, 'SELECT * FROM rental_documents WHERE reservation_id=? AND kind=?', [item.id, kind]);
  });
  const pdf = await renderDocument(document);
  res.json({ filename: (kind === 'contract' ? 'Contrat' : 'Facture') + '-RS-' + document.reservation_id + '.pdf',
    base64: pdf.toString('base64') });
});

rentals.post('/', async (req, res) => {
  const input = period.extend({ quantity, daily_price: price, resource_id: id }).parse(req.body);
  const reservationId = await transaction(async (conn) => createReservation(conn,
    await lockResource(conn, input.resource_id), req.user.id, input));
  res.status(201).json({ id: reservationId });
});

rentals.post('/:id/actions', async (req, res) => {
  const reservationId = id.parse(req.params.id);
  const { action } = z.object({ action: z.enum(['confirm', 'refuse', 'cancel', 'collect', 'return', 'complete']) }).parse(req.body);
  await transaction(async (conn) => {
    const found = await one(conn, 'SELECT resource_id FROM reservations WHERE id=? AND (owner_id=? OR renter_id=?)',
      [reservationId, req.user.id, req.user.id]);
    requireRule(found, 404, 'Réservation introuvable.');
    const resource = await lockResource(conn, found.resource_id);
    const current = await one(conn, 'SELECT * FROM reservations WHERE id=? FOR UPDATE', [reservationId]);
    const changes = transition(current, req.user.id, action);
    if (action === 'collect' || action === 'return') {
      const stage = action === 'collect' ? 'before' : 'after';
      const draft = await one(conn, 'SELECT 1 FROM inspection_photos WHERE reservation_id=? AND author_id=? AND stage=? AND inspection_id IS NULL',
        [reservationId, req.user.id, stage]);
      requireRule(!draft, 409, 'Enregistrez ou supprimez les photos de votre état des lieux avant de confirmer.');
    }
    const other = req.user.id === current.owner_id ? current.renter_id : current.owner_id;
    if (action === 'confirm') {
      rentalDays(current.start_date, current.end_date);
      const renter = await one(conn, 'SELECT suspended FROM users WHERE id=? FOR SHARE', [current.renter_id]);
      requireRule(!renter.suspended, 409, 'Le compte du locataire est suspendu.');
      await checkResource(conn, resource, current.start_date, current.end_date, current.quantity);
    }
    if (Object.entries(changes).every(([key, value]) => value === current[key] || (value === true && current[key] === 1))) return;
    await rows(conn, `UPDATE reservations SET status=?,owner_collected=?,renter_collected=?,owner_returned=?,renter_returned=? WHERE id=?`,
      [changes.status, changes.owner_collected ?? current.owner_collected, changes.renter_collected ?? current.renter_collected,
        changes.owner_returned ?? current.owner_returned, changes.renter_returned ?? current.renter_returned, reservationId]);
    if (action === 'cancel' || action === 'refuse') {
      await rows(conn, "UPDATE rental_deposits SET status='cancelled' WHERE reservation_id=? AND status IN ('proposed','accepted')", [reservationId]);
    }
    if (action === 'confirm') await issueDocument(conn, current, 'contract');
    if (action === 'complete') await issueDocument(conn, current, 'invoice');
    const event = changes.status !== current.status ? statusLabels[changes.status] : action === 'collect' ? 'Remise confirmée par votre partenaire' : 'Retour confirmé par votre partenaire';
    await notify(conn, other, event + ' · ' + current.resource_title, 'reservations', reservationId);
  });
  res.sendStatus(204);
});

rentals.post('/:id/review', async (req, res) => {
  const input = z.object({ rating: z.number().int().min(1).max(5), comment: text(3, 1000) }).parse(req.body);
  const reservation = await one(db, 'SELECT * FROM reservations WHERE id=? AND (owner_id=? OR renter_id=?)',
    [id.parse(req.params.id), req.user.id, req.user.id]);
  requireRule(reservation, 404, 'Réservation introuvable.');
  requireRule(reservation.status === 'completed', 409, 'Évaluez votre partenaire après la clôture de la location.');
  const target = req.user.id === reservation.owner_id ? reservation.renter_id : reservation.owner_id;
  await rows(db, 'INSERT INTO reviews (reservation_id,author_id,company_id,rating,comment) VALUES (?,?,?,?,?)',
    [reservation.id, req.user.id, target, input.rating, input.comment]);
  res.sendStatus(201);
});

const needInput = period.extend({ title: text(3, 120), description: text(3, 3000), category_id: id,
  city: text(2, 100), quantity, max_budget: price });
const needInfo = `SELECT n.*,c.name AS company,cat.name AS category FROM needs n
  JOIN companies c ON c.id=n.company_id JOIN users u ON u.id=c.id JOIN categories cat ON cat.id=n.category_id`;
const offerInfo = `SELECT o.*,r.title AS resource_title,c.name AS company,n.title AS need_title,
  n.company_id AS requester_id,(SELECT AVG(rating) FROM reviews WHERE company_id=o.company_id) AS rating,
  (SELECT id FROM reservations WHERE offer_id=o.id) AS reservation_id
  FROM offers o JOIN resources r ON r.id=o.resource_id JOIN companies c ON c.id=o.company_id JOIN needs n ON n.id=o.need_id`;

async function lockNeed(conn, needId) {
  const need = await one(conn, 'SELECT * FROM needs WHERE id=? FOR UPDATE', [needId]);
  requireRule(need, 404, 'Besoin introuvable.');
  return need;
}

async function refuseOtherOffers(conn, need) {
  const pending = await rows(conn, "SELECT id,company_id FROM offers WHERE need_id=? AND status='pending'", [need.id]);
  await rows(conn, "UPDATE offers SET status='refused' WHERE need_id=? AND status='pending'", [need.id]);
  for (const offer of pending) {
    await notify(conn, offer.company_id, 'Offre refusée · ' + need.title, 'offers', offer.id);
  }
}

needs.get('/', async (req, res) => res.json(await rows(db, needInfo +
  " WHERE n.company_id=? OR (n.status='open' AND n.start_date>=? AND u.suspended=0) ORDER BY n.id DESC", [req.user.id, today()])));

needs.get('/offers', async (req, res) => res.json(await rows(db, offerInfo +
  ' WHERE o.company_id=? OR n.company_id=? ORDER BY o.id DESC', [req.user.id, req.user.id])));

needs.get('/:id', async (req, res) => {
  const need = await one(db, needInfo + " WHERE n.id=? AND (n.company_id=? OR (n.status='open' AND u.suspended=0))",
    [id.parse(req.params.id), req.user.id]);
  requireRule(need, 404, 'Besoin introuvable ou fermé.');
  const offers = await rows(db, offerInfo + ' WHERE o.need_id=? AND (n.company_id=? OR o.company_id=?) ORDER BY o.total_price,o.id',
    [need.id, req.user.id, req.user.id]);
  res.json({ ...need, offers });
});

async function saveNeed(req, res, needId) {
  const input = needInput.parse(req.body);
  rentalDays(input.start_date, input.end_date);
  const values = [input.title, input.description, input.category_id, input.city, input.start_date, input.end_date, input.quantity, input.max_budget];
  const savedId = await transaction(async (conn) => {
    if (needId) {
      const need = await lockNeed(conn, needId);
      requireRule(need.company_id === req.user.id, 404, 'Besoin introuvable.');
      requireRule(need.status === 'open', 409, 'Ce besoin est fermé.');
      if (need.category_id !== input.category_id) await activeCategory(conn, input.category_id);
      if (Object.keys(input).some((key) => need[key] !== input[key])) await refuseOtherOffers(conn, need);
      await rows(conn, 'UPDATE needs SET title=?,description=?,category_id=?,city=?,start_date=?,end_date=?,quantity=?,max_budget=? WHERE id=?',
        [...values, needId]);
      return needId;
    }
    await activeCategory(conn, input.category_id);
    return (await rows(conn, `INSERT INTO needs
      (title,description,category_id,city,start_date,end_date,quantity,max_budget,company_id) VALUES (?,?,?,?,?,?,?,?,?)`,
      [...values, req.user.id])).insertId;
  });
  res.status(needId ? 200 : 201).json({ id: savedId });
}

needs.post('/', (req, res) => saveNeed(req, res));
needs.put('/:id', (req, res) => saveNeed(req, res, id.parse(req.params.id)));

needs.post('/:id/close', async (req, res) => {
  await transaction(async (conn) => {
    const need = await lockNeed(conn, id.parse(req.params.id));
    requireRule(need.company_id === req.user.id, 404, 'Besoin introuvable.');
    requireRule(need.status === 'open', 409, 'Ce besoin est déjà fermé.');
    await rows(conn, "UPDATE needs SET status='closed' WHERE id=?", [need.id]);
    await refuseOtherOffers(conn, need);
  });
  res.sendStatus(204);
});

async function compatible(conn, need, resource, amount) {
  requireRule(resource.category_id === need.category_id &&
    resource.city.localeCompare(need.city, 'fr', { sensitivity: 'base' }) === 0, 422,
  'La catégorie et la ville de la ressource doivent correspondre au besoin.');
  requireRule(amount <= need.max_budget, 422, 'Le montant dépasse le budget du besoin.');
  rentalDays(need.start_date, need.end_date);
  await checkResource(conn, resource, need.start_date, need.end_date, need.quantity);
}

needs.post('/:id/offers', async (req, res) => {
  const input = z.object({ resource_id: id, total_price: price, note: text(0, 1000) }).parse(req.body);
  const offerId = await transaction(async (conn) => {
    const need = await lockNeed(conn, id.parse(req.params.id));
    requireRule(need.company_id !== req.user.id, 422, 'Vous ne pouvez pas proposer une offre à votre propre besoin.');
    const requester = await one(conn, 'SELECT suspended FROM users WHERE id=? FOR SHARE', [need.company_id]);
    requireRule(need.status === 'open' && !requester.suspended, 409, 'Ce besoin est fermé.');
    const resource = await lockResource(conn, input.resource_id);
    requireRule(resource.owner_id === req.user.id, 404, 'Ressource introuvable.');
    await compatible(conn, need, resource, input.total_price);
    requireRule(!await one(conn, "SELECT 1 FROM offers WHERE need_id=? AND resource_id=? AND status='pending'", [need.id, resource.id]),
      409, 'Une offre est déjà en attente pour cette ressource.');
    const { insertId } = await rows(conn, `INSERT INTO offers (need_id,resource_id,company_id,total_price,note)
      VALUES (?,?,?,?,?)`, [need.id, resource.id, req.user.id, input.total_price, input.note]);
    await notify(conn, need.company_id, 'Nouvelle offre · ' + need.title, 'offers', insertId);
    return insertId;
  });
  res.status(201).json({ id: offerId });
});

needs.post('/offers/:id/actions', async (req, res) => {
  const offerId = id.parse(req.params.id);
  const { action } = z.object({ action: z.enum(['accept', 'refuse']) }).parse(req.body);
  const reservationId = await transaction(async (conn) => {
    const found = await one(conn, 'SELECT need_id FROM offers WHERE id=?', [offerId]);
    requireRule(found, 404, 'Offre introuvable.');
    const need = await lockNeed(conn, found.need_id);
    requireRule(need.company_id === req.user.id, 404, 'Offre introuvable.');
    const offer = await one(conn, 'SELECT * FROM offers WHERE id=? FOR UPDATE', [offerId]);
    if (action === 'accept' && offer.status === 'accepted') {
      return (await one(conn, 'SELECT id FROM reservations WHERE offer_id=?', [offerId])).id;
    }
    requireRule(need.status === 'open' && offer.status === 'pending', 409, 'Cette offre a déjà été traitée.');
    if (action === 'refuse') {
      await rows(conn, "UPDATE offers SET status='refused' WHERE id=?", [offerId]);
      await notify(conn, offer.company_id, 'Offre refusée · ' + need.title, 'offers', offerId);
      return null;
    }
    const resource = await lockResource(conn, offer.resource_id);
    requireRule(resource.owner_id === offer.company_id, 409, 'La ressource ne correspond plus à cette offre.');
    await compatible(conn, need, resource, offer.total_price);
    const newId = await createReservation(conn, resource, need.company_id, need, offer);
    await rows(conn, "UPDATE offers SET status='accepted' WHERE id=?", [offerId]);
    await rows(conn, "UPDATE needs SET status='matched' WHERE id=?", [need.id]);
    await refuseOtherOffers(conn, need);
    await notify(conn, offer.company_id, 'Offre acceptée · ' + need.title, 'offers', offerId);
    return newId;
  });
  res.json({ reservation_id: reservationId });
});

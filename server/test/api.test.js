import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { app } from '../app.js';
import { db, dbConfig, rows } from '../db.js';
import { hashPassword, today } from '../domain.js';

assert.match(dbConfig.database, /_test$/, 'Set DB_NAME to a dedicated database ending in _test.');
const suffix = randomUUID().slice(0, 8);
const secret = 'Integration!2026';
const offset = (days) => new Date(Date.parse(today()) + days * 86400000).toISOString().slice(0, 10);
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  server?.close();
  await db.end();
});

async function request(path, { token, method = 'GET', data, image, expected = 200 } = {}) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { ...(token && { Authorization: 'Bearer ' + token }),
      ...(image && { 'Content-Type': 'application/octet-stream' }),
      ...(data && { 'Content-Type': 'application/json' }) },
    body: image || (data && JSON.stringify(data)),
  });
  const body = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
  assert.equal(response.status, expected, method + ' ' + path + ': ' + JSON.stringify(body));
  return body;
}

const email = (company) => company + '-' + suffix + '@integration.example';
const register = (company) => request('/auth/register', { expected: 201, method: 'POST',
  data: { email: email(company), password: secret, name: company + ' Test', company: company + ' ' + suffix } });
const action = (reservation, token, action, expected = 204) => request('/reservations/' + reservation + '/actions',
  { method: 'POST', token, data: { action }, expected });

test('company rental, needs, review and moderation workflows on MySQL', async () => {
  const owner = await register('BuildPro');
  const renter = await register('RenovPlus');
  const second = await register('EventPro');
  const address = email('admin');
  await rows(db, "INSERT INTO users (name,email,password_hash,role) VALUES ('Admin Test',?,?,'admin')",
    [address, await hashPassword(secret)]);
  const admin = await request('/auth/login', { method: 'POST', data: { email: address, password: secret } });
  const { token } = owner;
  const category = (await request('/public/categories')).find((item) => item.name === 'BTP');
  assert.ok(category);
  await request('/admin/overview', { token, expected: 403 });
  await request('/resources/mine', { token: admin.token, expected: 403 });
  await request('/resources/mine', { expected: 401 });
  await request('/auth/login', { method: 'POST', data: { email: email('BuildPro'), password: 'MauvaisMotDePasse' }, expected: 401 });

  const picture = await readFile(new URL('../demo/betonniere.jpg', import.meta.url));
  await request('/uploads', { token, method: 'POST', image: Buffer.from('invalid'), expected: 422 });
  const upload = await request('/uploads', { token, method: 'POST', image: picture, expected: 201 });
  const photoResponse = await fetch(base + upload.path);
  assert.equal(photoResponse.headers.get('content-type'), 'image/jpeg');
  assert.ok((await photoResponse.arrayBuffer()).byteLength > 1000);
  const listing = {
    title: 'Bétonnière ' + suffix, description: 'Bétonnière électrique de test.', category_id: category.id, city: 'Casablanca',
    daily_price: 20000, quantity: 2, equipment_condition: 'excellent', photos: [upload.path],
    available_from: offset(0), available_to: offset(15),
  };
  await request('/resources', { token: second.token, method: 'POST', data: listing, expected: 422 });
  const published = await request('/resources', { token, method: 'POST', data: listing, expected: 201 });
  const resourceId = published.id;
  const listed = '/public/resources/' + resourceId;
  assert.equal((await request(listed)).title, listing.title);
  assert.deepEqual((await request('/public/resources/cache?ids=' + resourceId)).map((item) => item.id), [resourceId]);
  assert.equal((await request('/public/companies/' + owner.user.id)).email, undefined);
  await request('/resources/' + resourceId, { method: 'PUT', token: renter.token, data: listing, expected: 404 });
  await request('/resources/favorites/' + resourceId, { method: 'PUT', token: renter.token, expected: 204 });
  assert.equal((await request('/resources/favorites', { token: renter.token }))[0].id, resourceId);
  await request('/resources/favorites/' + resourceId, { method: 'DELETE', token: renter.token, expected: 204 });

  const booking = { resource_id: resourceId, quantity: 2, daily_price: 20000, start_date: offset(0), end_date: offset(3) };
  await request('/reservations', { method: 'POST', data: booking, token, expected: 422 });
  await request('/reservations', { method: 'POST', data: { ...booking, quantity: 3 }, token: renter.token, expected: 409 });
  await request('/reservations', { method: 'POST', data: { ...booking, end_date: offset(0) }, token: renter.token, expected: 422 });
  const first = await request('/reservations', { method: 'POST', data: booking, token: renter.token, expected: 201 });
  const other = await request('/reservations', { method: 'POST', data: booking, token: second.token, expected: 201 });
  await request('/resources/' + resourceId, { method: 'PUT', data: { ...listing, daily_price: 22000 }, token });
  await request('/reservations', { method: 'POST', data: booking, token: renter.token, expected: 409 });
  const confirm = (id) => fetch(base + '/api/reservations/' + id + '/actions', { method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{"action":"confirm"}' });
  const confirmations = await Promise.all([confirm(first.id), confirm(other.id)]);
  assert.deepEqual(confirmations.map((response) => response.status).sort(), [204, 409]);
  assert.match((await confirmations.find((response) => response.status === 409).json()).error, /quantité/);
  const success = confirmations[0].status === 204 ? first.id : other.id;
  const loser = success === first.id ? other.id : first.id;
  const customer = success === first.id ? renter : second;
  const outsider = success === first.id ? second : renter;
  const details = '/reservations/' + success;
  await request(details, { expected: 404, token: outsider.token });
  await request(details + '/messages', { token: outsider.token, expected: 404 });
  await request(details + '/messages', { token: outsider.token, method: 'POST', data: { body: 'Interdit' }, expected: 404 });
  await request(details + '/messages', { token: customer.token, method: 'POST', data: { body: 'Bonjour, où récupérer le matériel ?' }, expected: 201 });
  await request(details + '/messages', { token, method: 'POST', data: { body: 'À notre dépôt.' }, expected: 201 });
  assert.deepEqual((await request(details + '/messages', { token })).items.map((m) => m.body), ['Bonjour, où récupérer le matériel ?', 'À notre dépôt.']);
  await request(details + '/messages', { token, method: 'POST', data: { body: '  ' }, expected: 422 });
  await request(details + '/documents/contract', { token: outsider.token, expected: 404 });
  const contractPDF = await request(details + '/documents/contract', { token: customer.token });
  assert.match(Buffer.from(contractPDF.base64, 'base64').toString('ascii', 0, 5), /^%PDF-/);
  await request(details + '/documents/invoice', { token: customer.token, expected: 409 });
  const calendar = await request(listed + '/calendar?start_date=' + offset(0) + '&end_date=' + offset(5));
  assert.deepEqual(calendar.map((day) => day.quantity), [0,0,0,2,2]);
  const agreed = await request(details, { token: customer.token });
  assert.equal(agreed.daily_price, 20000);
  assert.equal(agreed.total_price, 120000);
  const seen = await request('/activity/notifications', { token: customer.token });
  const notification = seen.find((notice) => notice.target_id === success);
  assert.ok(notification);
  assert.equal(notification.read_at, null);
  await request('/activity/notifications/' + notification.id, { method: 'PATCH', token: customer.token, expected: 204 });
  assert.ok((await request('/activity/notifications', { token: customer.token })).find((notice) => notice.id === notification.id).read_at);

  const search = '/public/resources?q=' + encodeURIComponent(suffix) + '&city=Casablanca&condition=excellent&category_id=' + category.id +
    '&min=22000&max=22000&quantity=1&sort=price_asc';
  assert.equal((await request(search + '&start_date=' + offset(1) + '&end_date=' + offset(2))).items.length, 0);
  assert.equal((await request(search + '&start_date=' + offset(3) + '&end_date=' + offset(4))).items[0].id, resourceId);
  assert.equal((await request(listed + '/availability?start_date=' + offset(3) + '&end_date=' + offset(4))).quantity, 2);
  await request('/resources/' + resourceId, { method: 'PUT', data: { ...listing, quantity: 1 }, token, expected: 409 });
  await action(loser, token, 'refuse');
  const review = { rating: 5, comment: 'Très bonne expérience.' };
  await request(details + '/review', { method: 'POST', data: review, token: customer.token, expected: 409 });
  // Phase 2: authorization, deposit lifecycle and private inspection photos.
  const deposit = details + '/deposit';
  const depositAction = (actor, action, amount, expected = 204) => request(deposit, {
    token: actor, method: 'POST', data: { action, amount }, expected,
  });
  await request(deposit, { token: outsider.token, expected: 404 });
  await depositAction(customer.token, 'propose', 50000, 409);
  await depositAction(token, 'propose', 50000);
  await depositAction(token, 'receive', undefined, 409);
  await depositAction(customer.token, 'accept');
  await depositAction(token, 'receive');
  assert.equal((await request(deposit, { token: customer.token })).status, 'held');
  assert.equal((await request('/activity/finances', { token })).deposits.received, 50000);
  assert.equal((await request('/activity/finances', { token: customer.token })).deposits.paid, 50000);
  await depositAction(token, 'refund', undefined, 409);
  const inspections = details + '/inspections';
  const uploadPath = '/inspection-uploads/' + success + '/before';
  await request(uploadPath, { token: outsider.token, method: 'POST', image: picture, expected: 404 });
  const privatePhoto = await request(uploadPath, { token: customer.token, method: 'POST', image: picture, expected: 201 });
  await request(inspections + '/photos/' + privatePhoto.id, { token, expected: 404 });
  assert.equal((await fetch(base + '/media/' + privatePhoto.id + '.jpg')).status, 404);
  await action(success, customer.token, 'collect', 409);
  await request(inspections, { token: customer.token, method: 'POST', data: { stage: 'before', equipment_condition: 'good', notes: 'État initial' }, expected: 201 });
  const inspection = await request(inspections, { token });
  assert.equal(inspection.reports.length, 1);
  assert.equal(inspection.photos[0].id, privatePhoto.id);
  assert.ok(Buffer.from((await request(inspections + '/photos/' + privatePhoto.id, { token })).base64, 'base64').length > 100);
  await request(inspections + '/photos/' + privatePhoto.id, { token: outsider.token, expected: 404 });
  await request(inspections, { token: customer.token, method: 'POST', data: { stage: 'before', equipment_condition: 'good', notes: 'Doublon' }, expected: 422 });
  const incident = await request(details + '/incidents', { token: customer.token, method: 'POST', data: { title: 'Panne', description: 'Le moteur ne démarre pas.' }, expected: 201 });
  await request(details + '/incidents', { token: outsider.token, expected: 404 });
  await request(details + '/incidents/' + incident.id, { token, method: 'PATCH', data: { resolution: 'Réparation' }, expected: 404 });
  await request(details + '/incidents/' + incident.id, { token: customer.token, method: 'PATCH', data: { resolution: 'Moteur réparé.' }, expected: 204 });
  assert.equal((await request(details + '/incidents', { token }))[0].status, 'resolved');
  await action(success, customer.token, 'collect');
  assert.equal((await request(details, { token })).status, 'confirmed');
  await action(success, customer.token, 'cancel', 409);
  await action(success, token, 'collect');
  assert.equal((await request(details, { token })).status, 'in_progress');
  const afterPhoto = await request('/inspection-uploads/' + success + '/after', { token, method: 'POST', image: picture, expected: 201 });
  await request(inspections, { token, method: 'POST', data: { stage: 'after', equipment_condition: 'good', notes: 'Retour en bon état' }, expected: 201 });
  assert.ok((await request(inspections, { token: customer.token })).photos.some((photo) => photo.id === afterPhoto.id));
  await action(success, token, 'return');
  await action(success, customer.token, 'return');
  assert.equal((await request(details, { token })).status, 'returned');
  await depositAction(token, 'refund');
  await depositAction(token, 'acknowledge', undefined, 409);
  await depositAction(customer.token, 'acknowledge');
  assert.equal((await request(deposit, { token })).status, 'returned');
  await action(success, token, 'complete');
  const invoicePDF = await request(details + '/documents/invoice', { token: customer.token });
  assert.match(invoicePDF.filename, /^Facture-RS-/);
  assert.match(Buffer.from(invoicePDF.base64, 'base64').toString('ascii', 0, 5), /^%PDF-/);
  await request(details + '/documents/invoice', { token: outsider.token, expected: 404 });
  assert.equal((await request(listed + '/calendar?start_date=' + offset(0) + '&end_date=' + offset(3))).every((d) => d.quantity === 2), true);
  await request(details + '/review', { method: 'POST', data: review, token: customer.token, expected: 201 });
  await request(details + '/review', { method: 'POST', data: review, token: customer.token, expected: 409 });
  assert.equal(Number((await request('/public/companies/' + owner.user.id)).rating), 5);
  assert.equal(Number((await request('/activity/dashboard', { token })).revenue), 120000);
  const maintenancePath = '/resources/' + resourceId + '/maintenance';
  await request(maintenancePath, { token: customer.token, expected: 404 });
  const repair = await request(maintenancePath, { token, method: 'POST', data: { title: 'Révision moteur', description: 'Huile et filtres', planned_date: offset(0) }, expected: 201 });
  await request(maintenancePath + '/' + repair.id, { token, method: 'PATCH', data: { status: 'completed', cost: 10000 }, expected: 409 });
  await request(maintenancePath + '/' + repair.id, { token, method: 'PATCH', data: { status: 'in_progress' }, expected: 204 });
  await request(maintenancePath + '/' + repair.id, { token, method: 'PATCH', data: { status: 'completed' }, expected: 422 });
  await request(maintenancePath + '/' + repair.id, { token, method: 'PATCH', data: { status: 'completed', cost: 10000 }, expected: 204 });
  assert.equal((await request(maintenancePath, { token })).items[0].cost, 10000);
  const finance = await request('/activity/finances', { token });
  assert.equal(finance.months.length, 6);
  assert.equal(finance.months.reduce((sum, m) => sum + m.maintenance_expense, 0), 10000);
  assert.equal(finance.deposits.received, 0);
  const expectedRentalTotal = offset(3).slice(0,7) === offset(0).slice(0,7) ? 120000 : 0;
  assert.equal(finance.months.reduce((sum, m) => sum + m.income, 0), expectedRentalTotal);
  const renterFinance = await request('/activity/finances', { token: customer.token });
  assert.equal(renterFinance.months.reduce((sum, m) => sum + m.rental_expense, 0), expectedRentalTotal);
  assert.equal((await request('/activity/finances', { token: outsider.token })).months.reduce((sum, m) => sum + m.maintenance_expense, 0), 0);


  const need = { title: 'Besoin ' + suffix, description: 'Location pour deux jours.', city: 'Casablanca',
    quantity: 1, category_id: category.id, max_budget: 50000, start_date: offset(8), end_date: offset(10) };
  const posted = await request('/needs', { method: 'POST', data: need, token: renter.token, expected: 201 });
  const offers = '/needs/' + posted.id + '/offers';
  const proposal = { resource_id: resourceId, total_price: 35000, note: 'Tarif pour toute la période.' };
  await request(offers, { method: 'POST', data: proposal, token: renter.token, expected: 422 });
  await request(offers, { method: 'POST', data: { ...proposal, total_price: 51000 }, token, expected: 422 });
  const proposed = await request(offers, { method: 'POST', data: proposal, token, expected: 201 });
  await request(offers, { method: 'POST', data: proposal, token, expected: 409 });
  const acceptance = '/needs/offers/' + proposed.id + '/actions';
  const accepted = await Promise.all(Array.from({ length: 2 }, () => request(acceptance,
    { method: 'POST', data: { action: 'accept' }, token: renter.token })));
  assert.equal(accepted[0].reservation_id, accepted[1].reservation_id);
  const newRentalPath = '/reservations/' + accepted[0].reservation_id;
  const fromOffer = await request(newRentalPath, { token });
  assert.equal(fromOffer.status, 'pending');
  assert.equal(fromOffer.total_price, 35000);
  assert.equal((await request('/needs/' + posted.id, { token: renter.token })).status, 'matched');

  const ticket = await request('/activity/reports', { method: 'POST', data: { resource_id: resourceId,
    reason: 'Le descriptif mérite une vérification.' }, token: renter.token, expected: 201 });
  const reason = 'Vérification documentaire effectuée.';
  await request('/admin/resources/' + resourceId, { token: admin.token, method: 'PATCH', data: { status: 'suspended', reason }, expected: 204 });
  await request(listed, { expected: 404 });
  assert.deepEqual(await request('/public/resources/cache?ids=' + resourceId), []);
  assert.equal((await request(details, { token })).status, 'completed');
  await request('/admin/reports/' + ticket.id, { token: admin.token, method: 'PATCH', data: { reason }, expected: 204 });
  assert.ok((await request('/admin/audit', { token: admin.token })).some((item) => item.target === 'report' && item.target_id === ticket.id && item.reason === reason));
  const newCategory = await request('/admin/categories', { method: 'POST', token: admin.token, expected: 201,
    data: { name: 'Catégorie ' + suffix, active: true, reason } });
  assert.ok((await request('/public/categories')).find((item) => item.id === newCategory.id));
  await request('/admin/categories/' + newCategory.id, { method: 'PUT', token: admin.token,
    data: { name: 'Catégorie ' + suffix, active: false, reason } });
  assert.ok(!(await request('/public/categories')).find((item) => item.id === newCategory.id));
  await request('/admin/resources/' + resourceId, { token: admin.token, method: 'PATCH', data: { status: 'published', reason }, expected: 204 });
  await request('/resources/' + resourceId + '/status', { token, method: 'PATCH', data: { status: 'archived' }, expected: 204 });
  await request(listed, { expected: 404 });
  const account = '/admin/accounts/' + owner.user.id;
  await request(account, { token: admin.token, method: 'PATCH', data: { suspended: true, reason }, expected: 204 });
  await request('/resources/mine', { token, expected: 401 });
  await request('/auth/login', { method: 'POST', data: { email: email('BuildPro'), password: secret }, expected: 403 });
  await request(account, { token: admin.token, method: 'PATCH', data: { suspended: false, reason }, expected: 204 });
  const again = await request('/auth/login', { method: 'POST', data: { email: email('BuildPro'), password: secret } });
  await request('/auth/logout', { method: 'POST', token: again.token, expected: 204 });
  await request('/auth/me', { token: again.token, expected: 401 });
});

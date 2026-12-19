import PDFDocument from 'pdfkit';
import { one, rows } from './db.js';
import { rentalDays } from './domain.js';

export async function issueDocument(conn, item, kind) {
  const owner = await one(conn, 'SELECT name,city,contact FROM companies WHERE id=?', [item.owner_id]);
  const renter = await one(conn, 'SELECT name,city,contact FROM companies WHERE id=?', [item.renter_id]);
  const payload = {
    owner, renter, resource: item.resource_title, start: item.start_date, end: item.end_date,
    quantity: item.quantity, dailyPrice: item.daily_price, total: item.total_price, offer: Boolean(item.offer_id),
  };
  await rows(conn, 'INSERT INTO rental_documents (reservation_id,kind,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE reservation_id=reservation_id',
    [item.id, kind, JSON.stringify(payload)]);
}

const money = (cents) => (Number(cents) / 100).toFixed(2).replace('.', ',') + ' MAD';

export function renderDocument(record) {
  const p = typeof record.payload === 'string' ? JSON.parse(record.payload) : record.payload;
  const contract = record.kind === 'contract';
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: contract ? 'Contrat de location' : 'Facture de location' } });
  const chunks = [];
  return new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(16).fillColor('#087c70').font('Helvetica-Bold').text('RESOURCE SHARE');
    doc.moveDown(0.6).fillColor('#14243a').fontSize(25).text(contract ? 'Contrat de location' : 'Facture de location');
    doc.font('Helvetica').fontSize(11).text((contract ? 'CTR-' : 'FAC-') + record.reservation_id + '  |  Émis le ' + String(record.issued_at).slice(0, 10));
    doc.moveDown();
    for (const [label, company] of [['Propriétaire / fournisseur', p.owner], ['Locataire / client', p.renter]]) {
      doc.font('Helvetica-Bold').fontSize(12).text(label);
      doc.font('Helvetica').fontSize(11).text(company.name);
      if (company.city) doc.text(company.city);
      if (company.contact) doc.text(company.contact);
      doc.moveDown(0.7);
    }
    doc.font('Helvetica-Bold').fontSize(14).text('Détail de la location');
    doc.moveDown(0.5).font('Helvetica').fontSize(11);
    doc.text('Matériel : ' + p.resource);
    doc.text('Période : ' + p.start + ' au ' + p.end + ' (fin exclue)');
    doc.text('Durée : ' + rentalDays(p.start, p.end, false) + ' jour(s)  |  Quantité : ' + p.quantity);
    if (!p.offer) doc.text('Tarif convenu par jour et par unité : ' + money(p.dailyPrice));
    else doc.text('Prix forfaitaire convenu dans une offre.');
    doc.moveDown().font('Helvetica-Bold').fontSize(15).fillColor('#087c70').text('Total convenu : ' + money(p.total));
    doc.moveDown().font('Helvetica').fontSize(10).fillColor('#14243a');
    if (contract) {
      doc.text('Le matériel est mis à disposition pour la période et la quantité convenues. Les parties valident ensemble la remise et la restitution dans ResourceShare.');
      doc.moveDown().text('Signature du propriétaire : ___________________');
      doc.moveDown().text('Signature du locataire : ___________________');
    } else {
      doc.text('Location clôturée dans ResourceShare. Paiement et informations fiscales non enregistrés par la plateforme.');
    }
    doc.moveDown().fontSize(9).fillColor('#475768').text('Document de démonstration généré à partir de la réservation. Les parties doivent compléter les mentions applicables à leur situation.');
    doc.end();
  });
}

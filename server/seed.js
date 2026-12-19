import { db, one, rows, transaction } from './db.js';
import { seedCatalogExpansion } from './demo-catalog.js';
import { seedAdditionalCatalog } from './demo-extra.js';
import { hashPassword, today } from './domain.js';

const demoPassword = 'DemoResource!2026';
const date = (offset) => new Date(Date.parse(today()) + offset * 86400000).toISOString().slice(0, 10);
if (process.env.NODE_ENV === 'production') throw new Error('Les données de démonstration sont réservées au développement.');

try {
  const inserted = await transaction(async (conn) => {
    const adminEmail = 'admin@demo.resourceshare.test';
    if (await one(conn, 'SELECT id FROM users WHERE email=?', [adminEmail])) {
      const expanded = await seedCatalogExpansion(conn, demoPassword);
      const additional = await seedAdditionalCatalog(conn, demoPassword);
      return expanded || additional;
    }
    const hash = await hashPassword(demoPassword);
    await rows(conn, "INSERT INTO users (email,password_hash,name,role) VALUES (?,?,'Administration démo','admin')", [adminEmail, hash]);
    const companies = {};
    for (const [slug, name, person, sector, city, desc] of [
      ['buildpro', 'BuildPro', 'Salma El Amrani', 'Construction et travaux', 'Casablanca', 'Matériel de chantier et outillage pour les professionnels du bâtiment.'],
      ['renovplus', 'RenovPlus', 'Omar Bennani', 'Rénovation', 'Casablanca', 'Rénovation et aménagement de locaux professionnels.'],
      ['eventpro', 'EventPro', 'Nadia Alaoui', 'Événementiel', 'Casablanca', 'Organisation de rencontres professionnelles et de conférences.'],
      ['techpro', 'TechPro', 'Yassine Idrissi', 'Audiovisuel', 'Casablanca', 'Projection, son et accompagnement technique partout au Maroc.'],
      ['atlas', 'Atlas Mobilité', 'Inès Berrada', 'Transport professionnel', 'Rabat', 'Véhicules utilitaires pour les déplacements et les projets d’entreprise.'],
    ]) {
      const email = slug + '@demo.resourceshare.test';
      const company = await rows(conn, 'INSERT INTO users (name,email,password_hash) VALUES (?,?,?)', [person, email, hash]);
      companies[slug] = company.insertId;
      await rows(conn, 'INSERT INTO companies (id,name,sector,description,city,contact) VALUES (?,?,?,?,?,?)',
        [company.insertId, name, sector, desc, city, email]);
    }
    const categories = Object.fromEntries((await rows(conn, 'SELECT id,name FROM categories')).map((c) => [c.name, c.id]));
    const inventory = {};
    for (const [photo, owner, category, title, description, city, price, stock, condition] of [
      ['betonniere', 'buildpro', 'BTP', 'Bétonnière électrique 160 L', 'Bétonnière sur roues adaptée aux chantiers de rénovation. Cuve de 160 litres, alimentation monophasée et entretien régulier.', 'Casablanca', 200, 2, 'excellent'],
      ['projecteur', 'techpro', 'Informatique', 'Vidéoprojecteur Full HD', 'Projecteur lumineux de 4 000 lumens, idéal pour les conférences. Câble HDMI et housse de transport inclus.', 'Casablanca', 140, 8, 'excellent'],
      ['perceuse', 'buildpro', 'Outillage', 'Perceuse-visseuse professionnelle', 'Coffret complet avec deux batteries, un chargeur et des embouts pour chantiers et ateliers.', 'Casablanca', 85, 4, 'good'],
      ['utilitaire', 'atlas', 'Véhicules', 'Fourgon utilitaire 12 m³', 'Fourgon avec portes arrière à large ouverture et points d’arrimage. Idéal pour transporter du matériel professionnel.', 'Rabat', 450, 2, 'good'],
      ['salle', 'eventpro', 'Espaces professionnels', 'Salle de réunion avec vue', 'Espace lumineux pour douze personnes, proche de la corniche. Wi-Fi et écran de présentation inclus.', 'Casablanca', 850, 1, 'excellent'],
      ['excavatrice', 'buildpro', 'BTP', 'Mini-pelle sur chenilles 2,8 t', 'Mini-pelle compacte pour terrassement et aménagement, avec godet de terrassement et godet de curage.', 'Casablanca', 980, 2, 'excellent'],
    ]) {
      const result = await rows(conn, `INSERT INTO resources
        (owner_id,category_id,title,description,photos,city,daily_price,quantity,equipment_condition)
        VALUES (?,?,?,?,?,?,?,?,?)`, [companies[owner], categories[category], title, description, JSON.stringify(['/demo/' + photo + '.jpg']),
        city, price * 100, stock, condition]);
      inventory[photo] = { id: result.insertId, title };
    }
    const need = await rows(conn, `INSERT INTO needs (company_id,category_id,title,description,city,start_date,end_date,quantity,max_budget)
      VALUES (?,?,?,?,?,?,?,?,?)`, [companies.eventpro, categories.Informatique, 'Cinq vidéoprojecteurs pour une conférence',
      'Nous recherchons cinq appareils avec connexion HDMI pour deux journées de présentation.', 'Casablanca', date(8), date(10), 5, 200000]);
    const offer = await rows(conn, 'INSERT INTO offers (need_id,resource_id,company_id,total_price,note) VALUES (?,?,?,?,?)',
      [need.insertId, inventory.projecteur.id, companies.techpro, 150000, 'Câbles HDMI et housses de transport inclus.']);
    const mixer = inventory.betonniere;
    const completed = await rows(conn, `INSERT INTO reservations
      (resource_id,resource_title,owner_id,renter_id,start_date,end_date,quantity,daily_price,total_price,status,
      owner_collected,renter_collected,owner_returned,renter_returned)
      VALUES (?,?,?,?,?,?,1,20000,60000,'completed',1,1,1,1)`,
      [mixer.id, mixer.title, companies.buildpro, companies.renovplus, date(-6), date(-3)]);
    const pending = await rows(conn, `INSERT INTO reservations
      (resource_id,resource_title,owner_id,renter_id,start_date,end_date,quantity,daily_price,total_price)
      VALUES (?,?,?,?,?,?,1,20000,60000)`, [mixer.id, mixer.title, companies.buildpro, companies.renovplus, date(4), date(7)]);
    await rows(conn, 'INSERT INTO reviews (reservation_id,author_id,company_id,rating,comment) VALUES (?,?,?,?,?)',
      [completed.insertId, companies.renovplus, companies.buildpro, 5, 'Matériel bien entretenu et remise à l’heure.']);
    await rows(conn, 'INSERT INTO notifications (company_id,message,target,target_id) VALUES (?,?,?,?), (?,?,?,?)',
      [companies.buildpro, 'Nouvelle demande · ' + mixer.title, 'reservations', pending.insertId,
        companies.eventpro, 'Nouvelle offre · Cinq vidéoprojecteurs pour une conférence', 'offers', offer.insertId]);
    await rows(conn, 'INSERT INTO favorites VALUES (?,?)', [companies.renovplus, mixer.id]);
    await seedCatalogExpansion(conn, demoPassword);
    await seedAdditionalCatalog(conn, demoPassword);
    return true;
  });
  console.log(inserted ? 'Données de démonstration ajoutées.' : 'Les données de démonstration existent déjà.');
} finally {
  await db.end();
}

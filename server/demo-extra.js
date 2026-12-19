import { readFile } from 'node:fs/promises';
import { one, rows } from './db.js';
import { hashPassword } from './domain.js';

const newCompanies = [
  ['sportpro','SportPro','Meryem El Mansouri','Sports et fitness','Marrakech','Matériel d’entraînement et équipements de sport pour les clubs et entreprises.'],
  ['labpro','LabPro','Hassan El Khatib','Laboratoire et contrôle','Fès','Équipements d’observation et de mesure pour établissements, laboratoires et centres de formation.'],
];

const listings = [
  ['scissor-lift','buildpro','Levage et accès en hauteur','Nacelle ciseaux électrique','Plateforme élévatrice compacte pour interventions en hauteur dans des locaux et sur sols adaptés. Utilisation par opérateur formé.',690,2,'excellent'],
  ['mobile-crane','maghreblog','Levage et accès en hauteur','Grue mobile de chantier','Équipement de levage pour opérations professionnelles nécessitant une préparation et un opérateur qualifiés. Conditions de mise en service à convenir.',2800,1,'good'],
  ['theodolite','buildpro','Mesure et topographie','Théodolite optique avec trépied','Instrument de mesure angulaire pour implantation, relevés et travaux de topographie. Vérification de l’étalonnage avant utilisation.',190,3,'excellent'],
  ['laser-level','renovplus','Mesure et topographie','Niveau laser rotatif','Niveau de chantier pour repérage horizontal et vertical, avec support et accessoires de rangement. Adapté aux travaux d’alignement.',110,4,'excellent'],
  ['portable-ac','officepro','Climatisation et ventilation','Climatiseur mobile professionnel','Unité mobile pour le rafraîchissement temporaire de salles, bureaux et espaces de présentation. Évacuation et alimentation à prévoir.',180,5,'excellent'],
  ['lawn-mower','agroatlas','Jardinage et espaces verts','Tondeuse autoportée professionnelle','Tondeuse pour entretien de grands espaces engazonnés et terrains aménagés. Consignes d’utilisation et d’entretien disponibles.',420,2,'good'],
  ['leaf-blower','agroatlas','Jardinage et espaces verts','Souffleur de feuilles thermique','Souffleur portable pour entretien de parcs, allées et espaces extérieurs. Carburant et équipement de protection à prévoir.',95,6,'excellent'],
  ['traffic-cones','atlas','Sécurité et signalisation','Lot de 10 cônes de signalisation','Cônes de balisage destinés à délimiter les zones de travail, d’intervention et de circulation temporaire.',70,20,'good'],
  ['walkie-talkies','eventpro','Télécommunications','Lot de quatre radios portatives','Radios de communication pour coordonner des équipes techniques ou événementielles. Chargeurs et accessoires inclus.',130,8,'excellent'],
  ['trailer','atlas','Remorques et transport spécialisé','Remorque plateau utilitaire','Remorque destinée au transport de petits équipements, matériaux et accessoires. Compatibilité du véhicule tracteur à vérifier.',210,3,'good'],
  ['treadmill','sportpro','Sports et fitness','Tapis de course professionnel','Équipement de cardio pour salles de sport, espaces bien-être et événements. Contrôle de fonctionnement effectué avant location.',290,4,'excellent'],
  ['microscope','labpro','Laboratoire et contrôle','Microscope optique de laboratoire','Instrument d’observation pour travaux pratiques, contrôles visuels et éducation. Conditions de manipulation à respecter.',250,3,'good'],
  ['portable-toilet','cleanpro','Sanitaires et hygiène','Cabine sanitaire mobile','Cabine autonome pour chantiers, manifestations et installations provisoires. Prestations de livraison et d’entretien à convenir.',165,8,'excellent'],
];

export async function seedAdditionalCatalog(conn, password) {
  const version = await rows(conn, "INSERT IGNORE INTO demo_seed_versions (version) VALUES ('catalog-real-photos-v3')");
  if (!version.affectedRows) return false;

  let passwordHash;
  for (const [slug,name,person,sector,city,description] of newCompanies) {
    const email = slug + '@demo.resourceshare.test';
    if (await one(conn, 'SELECT id FROM users WHERE email=?', [email])) continue;
    passwordHash ??= await hashPassword(password);
    const { insertId } = await rows(conn, 'INSERT INTO users (name,email,password_hash) VALUES (?,?,?)',
      [person,email,passwordHash]);
    await rows(conn, 'INSERT INTO companies (id,name,sector,description,city,contact) VALUES (?,?,?,?,?,?)',
      [insertId,name,sector,description,city,email]);
  }
  const categories = Object.fromEntries((await rows(conn, 'SELECT id,name FROM categories')).map((category) => [category.name,category.id]));
  for (const [photo,owner,category,title,description,price,quantity,condition] of listings) {
    const company = await one(conn, 'SELECT c.id,c.city FROM companies c JOIN users u ON u.id=c.id WHERE u.email=?', [owner + '@demo.resourceshare.test']);
    if (!company || await one(conn, 'SELECT id FROM resources WHERE owner_id=? AND title=?', [company.id,title])) continue;
    await rows(conn, `INSERT INTO resources
      (owner_id,category_id,title,description,photos,city,daily_price,quantity,equipment_condition) VALUES (?,?,?,?,?,?,?,?,?)`,
      [company.id,categories[category],title,description,JSON.stringify(['/demo/' + photo + '.jpg']),company.city,price*100,quantity,condition]);
  }

  // Refresh only the three explicitly seeded demonstration inspection images.
  for (const [photo,notes,email,title] of [
    ['compactor','Contrôle visuel effectué, poignée et semelle en bon état.','buildpro','Plaque vibrante 90 kg'],
    ['compactor','Matériel restitué propre, aucun dommage constaté.','renovplus','Plaque vibrante 90 kg'],
    ['scrubber','Réservoirs vides, accessoires présents et essai de fonctionnement réussi.','eventpro','Autolaveuse de sols 50 cm'],
  ]) {
    const image = await readFile(new URL('./demo/' + photo + '.jpg',import.meta.url));
    await rows(conn,`UPDATE inspection_photos p JOIN rental_inspections i ON i.id=p.inspection_id
      JOIN reservations r ON r.id=i.reservation_id JOIN users u ON u.id=i.author_id
      SET p.image=? WHERE i.notes=? AND r.resource_title=? AND u.email=?`,
      [image,notes,title,email + '@demo.resourceshare.test']);
  }
  return true;
}

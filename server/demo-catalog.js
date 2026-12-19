import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { one, rows } from './db.js';
import { hashPassword, today } from './domain.js';
import { issueDocument } from './documents.js';

const date = (offset) => new Date(Date.parse(today()) + offset * 86400000).toISOString().slice(0, 10);

const companyProfiles = [
  ['buildpro','BuildPro','Salma El Amrani','Construction et travaux','Casablanca','Location de matériel de chantier, terrassement et outillage.'],
  ['renovplus','RenovPlus','Omar Bennani','Rénovation','Casablanca','Aménagement, rénovation et entretien de locaux professionnels.'],
  ['eventpro','EventPro','Nadia Alaoui','Événementiel','Casablanca','Espaces, mobilier et solutions techniques pour vos événements professionnels.'],
  ['techpro','TechPro','Yassine Idrissi','Audiovisuel et informatique','Casablanca','Location de solutions informatiques, de projection et de matériel audiovisuel.'],
  ['atlas','Atlas Mobilité','Inès Berrada','Transport professionnel','Rabat','Véhicules utilitaires et solutions de transport pour les entreprises.'],
  ['agroatlas','AgroAtlas','Youssef Farissi','Agriculture','Meknès','Équipements agricoles pour les exploitations, les travaux saisonniers et l’irrigation.'],
  ['maghreblog','Maghreb Logistique','Imane Lahlou','Logistique et manutention','Tanger','Solutions de manutention et équipements d’entrepôt pour les professionnels.'],
  ['atelierpro','AtelierPro','Hicham Chraibi','Industrie et fabrication','Casablanca','Machines et équipements d’atelier pour la fabrication et la maintenance industrielle.'],
  ['cleanpro','CleanPro','Sara El Fassi','Nettoyage professionnel','Marrakech','Matériel d’entretien des sols et de nettoyage des locaux professionnels.'],
  ['gastropro','GastroPro','Amine Tazi','Restauration et traiteur','Rabat','Équipements de cuisine, service et conservation pour la restauration professionnelle.'],
  ['officepro','OfficePro','Lina Bennis','Espaces de travail','Rabat','Salles, bureaux et équipements bureautiques pour équipes et formations.'],
  ['mediequip','MediEquip','Karim Naciri','Équipement professionnel de santé','Fès','Location de mobilier et d’équipements destinés aux professionnels de santé habilités.'],
];

// File, supplier, category, title, description, daily price in MAD, available units, condition.
const listings = [
  ['generator','buildpro','Énergie et air comprimé','Groupe électrogène 5 kVA','Générateur portable avec démarrage électrique et deux prises monophasées. Adapté aux chantiers et opérations temporaires. Carburant à la charge du locataire.',230,3,'excellent'],
  ['compactor','buildpro','BTP','Plaque vibrante 90 kg','Plaque compacte pour la préparation de sols, pavés et allées. Moteur thermique, poignée rabattable et tapis de protection inclus.',180,3,'good'],
  ['scaffold','renovplus','BTP','Échafaudage roulant 6 m','Tour d’accès en aluminium avec plateforme antidérapante, roues à frein et stabilisateurs. Montage par une personne qualifiée requis.',155,4,'excellent'],
  ['compressor','atelierpro','Énergie et air comprimé','Compresseur industriel 100 L','Compresseur d’atelier avec régulateur et manomètre. Convient aux outils pneumatiques et aux travaux de préparation de surface.',120,2,'good'],
  ['laptop','techpro','Informatique','Ordinateur portable professionnel 15 pouces','Poste de travail mobile avec 16 Go de mémoire, SSD 512 Go et chargeur. Pratique pour formations, réunions et missions temporaires.',95,12,'excellent'],
  ['monitor','techpro','Informatique','Écran professionnel 27 pouces','Écran IPS avec connectique HDMI et DisplayPort, pied réglable et câble d’alimentation. Idéal pour équiper des postes de travail.',45,15,'excellent'],
  ['printer','officepro','Bureautique','Imprimante laser multifonction A4','Impression, numérisation et copie en réseau. Compatible recto verso automatique. Consommables inclus pour un usage standard.',125,3,'good'],
  ['camera','techpro','Audiovisuel','Appareil photo hybride professionnel','Boîtier hybride avec objectif polyvalent, deux batteries et carte mémoire. Adapté aux reportages, interviews et présentations.',320,3,'excellent'],
  ['speakers','eventpro','Audiovisuel','Kit sonorisation 2 enceintes actives','Deux enceintes sur pieds avec câbles audio et petite console de mixage. Pour conférences, présentations et événements d’entreprise.',390,3,'excellent'],
  ['lighting','eventpro','Audiovisuel','Kit éclairage de scène LED','Quatre projecteurs LED réglables avec barres de fixation et contrôleur. Adapté aux stands, scènes et présentations.',260,4,'good'],
  ['canopy','eventpro','Événementiel','Tente de réception pliante 3 × 6 m','Structure pliable avec couverture résistante et sacs de lestage. Convient aux stands d’exposition et événements temporaires en extérieur.',280,4,'excellent'],
  ['banquet','eventpro','Événementiel','Lot table et six chaises pliantes','Mobilier pliable pour repas, ateliers et réunions. Facile à transporter et à installer dans un espace intérieur ou sous tente.',110,20,'good'],
  ['tractor','agroatlas','Agriculture','Tracteur agricole 75 ch','Tracteur polyvalent pour travail du sol et traction d’outils agricoles. Attelage trois points, cabine et contrôle technique récent.',950,2,'good'],
  ['pump','agroatlas','Agriculture','Motopompe d’irrigation 3 pouces','Pompe transportable avec tuyaux et crépine, adaptée à l’irrigation et au transfert d’eau sur les exploitations.',125,5,'excellent'],
  ['cultivator','agroatlas','Agriculture','Motoculteur thermique 9 ch','Motoculteur avec fraises pour préparer des parcelles et des potagers professionnels. Guidon réglable et roues de transport.',170,3,'good'],
  ['sprayer','agroatlas','Agriculture','Pulvérisateur agricole motorisé','Équipement de pulvérisation doté d’un réservoir et d’une lance réglable. Usage professionnel selon les consignes du fabricant.',95,6,'excellent'],
  ['forklift','maghreblog','Logistique et manutention','Chariot élévateur électrique 2,5 t','Chariot à mât compact pour déplacer des palettes en entrepôt. Chargeur inclus. Conduite réservée aux opérateurs autorisés.',780,2,'excellent'],
  ['palletjack','maghreblog','Logistique et manutention','Transpalette manuel 2,5 t','Transpalette à fourches standard et roues en polyuréthane. Adapté aux opérations courantes de manutention et stockage.',75,9,'good'],
  ['welder','atelierpro','Machines industrielles','Poste à souder MIG/MAG 250 A','Poste de soudage pour travaux d’atelier sur acier, avec torche, pince de masse et réglage de l’intensité. Équipements de protection requis.',210,3,'excellent'],
  ['bandsaw','atelierpro','Machines industrielles','Scie à ruban pour métal','Machine de découpe pour profilés et tubes, avec étau et vitesse réglable. Installée en atelier pour utilisation professionnelle.',340,2,'good'],
  ['scrubber','cleanpro','Nettoyage professionnel','Autolaveuse de sols 50 cm','Machine autotractée avec réservoir d’eau propre et récupération. Pour commerces, halls et surfaces d’activité.',330,3,'excellent'],
  ['vacuum','cleanpro','Nettoyage professionnel','Aspirateur industriel eau et poussières','Aspirateur robuste avec cuve 60 L, filtre et embouts. Adapté aux ateliers et opérations de nettoyage après travaux.',115,5,'good'],
  ['washer','cleanpro','Nettoyage professionnel','Nettoyeur haute pression 160 bars','Équipement électrique avec flexible, lance et buses pour terrasses, véhicules et surfaces extérieures résistantes.',145,4,'excellent'],
  ['fridge','gastropro','Restauration','Armoire réfrigérée inox 600 L','Réfrigérateur professionnel avec clayettes réglables et thermostat digital. Adapté aux cuisines, traiteurs et événements.',240,2,'excellent'],
  ['catering','gastropro','Restauration','Lot de chauffe-plats buffet','Équipements inox pour maintien au chaud lors de prestations de restauration. Bacs de service et couvercles inclus.',110,8,'good'],
  ['coffee','gastropro','Restauration','Machine à café professionnelle deux groupes','Machine expresso avec deux groupes et buses vapeur pour services temporaires. Installation et consommables à organiser avec le fournisseur.',350,2,'excellent'],
  ['office','officepro','Espaces professionnels','Bureau privatif équipé 4 postes','Espace de travail meublé avec quatre postes, Wi-Fi, tableau blanc et accès aux sanitaires. Adapté aux petites équipes en mission.',520,2,'excellent'],
  ['conference','officepro','Espaces professionnels','Salle de formation 24 places','Salle lumineuse avec tables modulables, chaises, Wi-Fi et écran de projection. Configuration possible en classe ou atelier.',1100,1,'excellent'],
  ['refrigerated-van','atlas','Véhicules','Fourgon frigorifique 8 m³','Véhicule utilitaire avec cellule isotherme pour transport de produits nécessitant un contrôle de température. Conditions de conduite à vérifier auprès du propriétaire.',690,2,'good'],
  ['pickup','atlas','Véhicules','Camionnette plateau utilitaire','Véhicule pour missions terrain et transport d’outils ou de fournitures. Plateau ouvert avec ridelles et cabine.',550,3,'excellent'],
  ['exam-table','mediequip','Santé','Table d’examen réglable','Mobilier professionnel avec dossier inclinable, revêtement nettoyable et support de rouleau. Réservé aux structures de santé.',130,4,'excellent'],
  ['monitor-medical','mediequip','Santé','Moniteur de signes vitaux portable','Moniteur de surveillance destiné aux professionnels de santé habilités, avec accessoires compatibles. Mise en service selon les procédures de l’établissement.',290,2,'good'],
];

export async function seedCatalogExpansion(conn, password) {
  const version = await rows(conn, "INSERT IGNORE INTO demo_seed_versions (version) VALUES ('catalog-v2')");
  if (!version.affectedRows) return false;
  const companies = {};
  let passwordHash;
  for (const [slug,name,person,sector,city,description] of companyProfiles) {
    const email = slug + '@demo.resourceshare.test';
    let account = await one(conn, 'SELECT u.id,c.city FROM users u JOIN companies c ON c.id=u.id WHERE u.email=?', [email]);
    if (!account) {
      passwordHash ??= await hashPassword(password);
      const created = await rows(conn, 'INSERT INTO users (name,email,password_hash) VALUES (?,?,?)', [person,email,passwordHash]);
      await rows(conn, 'INSERT INTO companies (id,name,sector,description,city,contact) VALUES (?,?,?,?,?,?)',
        [created.insertId,name,sector,description,city,email]);
      account = { id: created.insertId, city };
    }
    companies[slug] = account;
  }
  const categories = Object.fromEntries((await rows(conn, 'SELECT id,name FROM categories')).map((category) => [category.name,category.id]));
  const inventory = {};
  for (const [photo,owner,category,title,description,price,quantity,condition] of listings) {
    const company = companies[owner];
    const existing = await one(conn, 'SELECT id FROM resources WHERE owner_id=? AND title=?', [company.id,title]);
    const created = existing || await rows(conn, `INSERT INTO resources
      (owner_id,category_id,title,description,photos,city,daily_price,quantity,equipment_condition) VALUES (?,?,?,?,?,?,?,?,?)`,
      [company.id,categories[category],title,description,JSON.stringify(['/demo/' + photo + '.jpg']),company.city,price*100,quantity,condition]);
    inventory[photo] = { id: existing?.id ?? created.insertId, title, owner: company.id, city: company.city, category: categories[category], price: price*100 };
  }

  const rent = async (photo,customer,start,end,quantity,status) => {
    const item = inventory[photo];
    const renter = companies[customer].id;
    const collected = ['in_progress','returned','completed'].includes(status);
    const returned = ['returned','completed'].includes(status);
    const total = item.price*(end-start)*quantity;
    const result = await rows(conn, `INSERT INTO reservations
      (resource_id,resource_title,owner_id,renter_id,start_date,end_date,quantity,daily_price,total_price,status,
      owner_collected,renter_collected,owner_returned,renter_returned) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [item.id,item.title,item.owner,renter,date(start),date(end),quantity,item.price,total,status,collected,collected,returned,returned]);
    const reservation = await one(conn,'SELECT * FROM reservations WHERE id=?',[result.insertId]);
    if (status !== 'pending') await issueDocument(conn,reservation,'contract');
    if (status === 'completed') await issueDocument(conn,reservation,'invoice');
    return reservation;
  };

  const completed = await rent('compactor','renovplus',-17,-14,1,'completed');
  const active = await rent('scrubber','eventpro',-1,3,1,'in_progress');
  const confirmed = await rent('laptop','eventpro',5,8,3,'confirmed');
  const returned = await rent('conference','gastropro',-4,-1,1,'returned');
  const pending = await rent('forklift','buildpro',9,12,1,'pending');
  await rent('catering','eventpro',-40,-38,2,'completed');
  await rent('compressor','buildpro',-67,-64,1,'completed');
  await rent('scaffold','buildpro',-8,-5,2,'completed');
  await rent('pickup','officepro',-24,-22,1,'completed');
  await rent('pump','buildpro',8,10,1,'confirmed');

  for (const [reservation,amount,status] of [
    [active,50000,'held'],[confirmed,90000,'accepted'],[returned,75000,'return_pending'],[completed,30000,'returned'],
  ]) await rows(conn,'INSERT INTO rental_deposits (reservation_id,amount,status) VALUES (?,?,?)',[reservation.id,amount,status]);

  for (const [reservation,sender,body] of [
    [pending,pending.renter_id,'Bonjour, le chariot sera-t-il livré avec son chargeur ?'],
    [pending,pending.owner_id,'Bonjour, oui, le chargeur est inclus. Nous pouvons convenir du créneau de retrait.'],
    [confirmed,confirmed.owner_id,'Les ordinateurs seront prêts le matin de votre formation.'],
    [active,active.renter_id,'Le matériel a bien été récupéré. Merci pour les explications.'],
  ]) await rows(conn,'INSERT INTO reservation_messages (reservation_id,sender_id,body) VALUES (?,?,?)',[reservation.id,sender,body]);

  for (const [reservation,photo,stage,author,notes] of [
    [completed,'compactor','before',completed.owner_id,'Contrôle visuel effectué, poignée et semelle en bon état.'],
    [completed,'compactor','after',completed.renter_id,'Matériel restitué propre, aucun dommage constaté.'],
    [active,'scrubber','before',active.renter_id,'Réservoirs vides, accessoires présents et essai de fonctionnement réussi.'],
  ]) {
    const inspection = await rows(conn, 'INSERT INTO rental_inspections (reservation_id,author_id,stage,equipment_condition,notes) VALUES (?,?,?,?,?)',
      [reservation.id,author,stage,'good',notes]);
    const image = await readFile(new URL('./demo/' + photo + '.jpg',import.meta.url));
    await rows(conn,'INSERT INTO inspection_photos (id,reservation_id,author_id,stage,inspection_id,image) VALUES (?,?,?,?,?,?)',
      [randomUUID(),reservation.id,author,stage,inspection.insertId,image]);
  }

  await rows(conn,`INSERT INTO rental_incidents (reservation_id,reporter_id,title,description,status,resolution,resolved_by,resolved_at)
    VALUES (?,?,?,?,'resolved',?,?,UTC_TIMESTAMP()),(?,?,?,?,'open',NULL,NULL,NULL)`,
    [completed.id,completed.renter_id,'Accessoire desserré','La poignée a nécessité un resserrage après usage.','Poignée resserrée lors du retour.',completed.renter_id,
      active.id,active.renter_id,'Demande de contrôle des brosses','Les brosses sont plus bruyantes que prévu; le propriétaire a été informé.']);

  for (const [photo,title,description,offset,status,cost] of [
    ['compactor','Révision périodique','Contrôle du moteur et resserrage des fixations.',-12,'completed',8500],
    ['generator','Vidange et contrôle électrique','Remplacement de l’huile et vérification des prises.',-27,'completed',24000],
    ['forklift','Contrôle des batteries','Inspection et test de charge préventif.',6,'planned',null],
    ['scrubber','Contrôle des brosses','Diagnostic et vérification de l’usure.',1,'planned',null],
    ['pickup','Entretien courant','Vérification freins et niveaux.',-8,'completed',42000],
  ]) await rows(conn,`INSERT INTO resource_maintenance (resource_id,title,description,planned_date,status,cost,completed_at)
    VALUES (?,?,?,?,?,?,?)`,[inventory[photo].id,title,description,date(offset),status,cost,status==='completed'?date(offset)+' 10:00:00':null]);

  for (const [photo,customer,title,description,start,end,quantity,budget,price,note] of [
    ['camera','eventpro','Matériel photo pour reportage d’entreprise','Nous recherchons un boîtier et un objectif pour couvrir deux journées de présentation.',12,14,1,100000,64000,'Deux batteries et carte mémoire incluses.'],
    ['compressor','renovplus','Compresseur pour rénovation d’atelier','Besoin d’un compresseur de 100 litres pour trois jours de préparation de surfaces.',15,18,1,60000,36000,'Livraison sur Casablanca à convenir.'],
    ['conference','gastropro','Salle pour formation du personnel','Salle équipée pour une session de formation de 20 participants.',20,21,1,150000,110000,'Écran et Wi-Fi compris.'],
  ]) {
    const item = inventory[photo];
    const need = await rows(conn,`INSERT INTO needs (company_id,category_id,title,description,city,start_date,end_date,quantity,max_budget) VALUES (?,?,?,?,?,?,?,?,?)`,
      [companies[customer].id,item.category,title,description,item.city,date(start),date(end),quantity,budget]);
    await rows(conn,'INSERT INTO offers (need_id,resource_id,company_id,total_price,note) VALUES (?,?,?,?,?)',[need.insertId,item.id,item.owner,price,note]);
  }

  for (const [photo,customer] of [['generator','renovplus'],['laptop','eventpro'],['forklift','buildpro'],['coffee','officepro'],['pump','buildpro']]) {
    await rows(conn,'INSERT IGNORE INTO favorites VALUES (?,?)',[companies[customer].id,inventory[photo].id]);
  }
  for (const [reservation,author,company,rating,comment] of [
    [completed,completed.renter_id,completed.owner_id,5,'Équipement conforme à la description et retrait ponctuel.'],
    [completed,completed.owner_id,completed.renter_id,5,'Très bonne communication et retour soigné.'],
  ]) await rows(conn,'INSERT INTO reviews (reservation_id,author_id,company_id,rating,comment) VALUES (?,?,?,?,?)',[reservation.id,author,company,rating,comment]);

  for (const [reservation,company,message] of [
    [pending,pending.owner_id,'Nouvelle demande · ' + pending.resource_title],
    [confirmed,confirmed.renter_id,'Réservation confirmée · ' + confirmed.resource_title],
    [active,active.owner_id,'Nouveau message · ' + active.resource_title],
    [returned,returned.renter_id,'Restitution déclarée · ' + returned.resource_title],
  ]) await rows(conn,"INSERT INTO notifications (company_id,message,target,target_id) VALUES (?,?,'reservations',?)",[company,message,reservation.id]);
  return true;
}

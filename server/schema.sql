CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role ENUM('company','admin') NOT NULL DEFAULT 'company',
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS companies (
  id INT UNSIGNED PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  sector VARCHAR(100) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT '',
  contact VARCHAR(150) NOT NULL DEFAULT '',
  logo VARCHAR(180) DEFAULT NULL,
  FOREIGN KEY (id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash BINARY(32) PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (user_id, expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS media (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  owner_id INT UNSIGNED NOT NULL,
  image MEDIUMBLOB NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS resources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  photos JSON NOT NULL,
  city VARCHAR(100) NOT NULL,
  daily_price INT UNSIGNED NOT NULL CHECK (daily_price > 0),
  quantity SMALLINT UNSIGNED NOT NULL CHECK (quantity > 0),
  equipment_condition ENUM('new','excellent','good','fair') NOT NULL,
  available_from DATE DEFAULT NULL,
  available_to DATE DEFAULT NULL,
  status ENUM('published','archived','suspended','removed') NOT NULL DEFAULT 'published',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((available_from IS NULL AND available_to IS NULL) OR (available_from IS NOT NULL AND available_to IS NOT NULL AND available_from < available_to)),
  INDEX (status, created_at),
  FOREIGN KEY (owner_id) REFERENCES companies(id),
  FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS needs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL CHECK (quantity > 0),
  max_budget INT UNSIGNED NOT NULL CHECK (max_budget > 0),
  status ENUM('open','closed','matched') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (start_date < end_date),
  FOREIGN KEY (company_id) REFERENCES companies(id),
  FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS offers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  need_id INT UNSIGNED NOT NULL,
  resource_id INT UNSIGNED NOT NULL,
  company_id INT UNSIGNED NOT NULL,
  total_price INT UNSIGNED NOT NULL CHECK (total_price > 0),
  note VARCHAR(1000) NOT NULL,
  status ENUM('pending','accepted','refused') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (need_id, status),
  FOREIGN KEY (need_id) REFERENCES needs(id),
  FOREIGN KEY (resource_id) REFERENCES resources(id),
  FOREIGN KEY (company_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  resource_id INT UNSIGNED NOT NULL,
  resource_title VARCHAR(120) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  renter_id INT UNSIGNED NOT NULL,
  offer_id INT UNSIGNED UNIQUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL CHECK (quantity > 0),
  daily_price INT UNSIGNED NOT NULL CHECK (daily_price > 0),
  total_price BIGINT UNSIGNED NOT NULL CHECK (total_price > 0),
  status ENUM('pending','confirmed','in_progress','returned','completed','refused','cancelled') NOT NULL DEFAULT 'pending',
  owner_collected BOOLEAN NOT NULL DEFAULT FALSE,
  renter_collected BOOLEAN NOT NULL DEFAULT FALSE,
  owner_returned BOOLEAN NOT NULL DEFAULT FALSE,
  renter_returned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (start_date < end_date AND owner_id <> renter_id),
  INDEX (resource_id, status, start_date, end_date),
  INDEX (owner_id, created_at),
  INDEX (renter_id, created_at),
  FOREIGN KEY (resource_id) REFERENCES resources(id),
  FOREIGN KEY (owner_id) REFERENCES companies(id),
  FOREIGN KEY (renter_id) REFERENCES companies(id),
  FOREIGN KEY (offer_id) REFERENCES offers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservation_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT UNSIGNED NOT NULL,
  sender_id INT UNSIGNED NOT NULL,
  body VARCHAR(2000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (reservation_id, id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (sender_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rental_documents (
  reservation_id INT UNSIGNED NOT NULL,
  kind ENUM('contract','invoice') NOT NULL,
  payload JSON NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reservation_id, kind),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rental_deposits (
  reservation_id INT UNSIGNED PRIMARY KEY,
  amount INT UNSIGNED NOT NULL CHECK (amount > 0),
  status ENUM('proposed','accepted','held','return_pending','returned','cancelled') NOT NULL DEFAULT 'proposed',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (reservation_id) REFERENCES reservations(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rental_inspections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  stage ENUM('before','after') NOT NULL,
  equipment_condition ENUM('new','excellent','good','fair') NOT NULL,
  notes VARCHAR(2000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (reservation_id, author_id, stage),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (author_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inspection_photos (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  reservation_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  stage ENUM('before','after') NOT NULL,
  inspection_id INT UNSIGNED DEFAULT NULL,
  image MEDIUMBLOB NOT NULL,
  INDEX (reservation_id, author_id, stage),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (author_id) REFERENCES companies(id),
  FOREIGN KEY (inspection_id) REFERENCES rental_inspections(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rental_incidents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT UNSIGNED NOT NULL,
  reporter_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(2000) NOT NULL,
  status ENUM('open','resolved') NOT NULL DEFAULT 'open',
  resolution VARCHAR(2000) DEFAULT NULL,
  resolved_by INT UNSIGNED DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME DEFAULT NULL,
  INDEX (reservation_id, id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (reporter_id) REFERENCES companies(id),
  FOREIGN KEY (resolved_by) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS resource_maintenance (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  resource_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(2000) NOT NULL,
  planned_date DATE NOT NULL,
  status ENUM('planned','in_progress','completed','cancelled') NOT NULL DEFAULT 'planned',
  cost INT UNSIGNED DEFAULT NULL,
  completed_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (resource_id,id),
  FOREIGN KEY (resource_id) REFERENCES resources(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS favorites (
  company_id INT UNSIGNED NOT NULL,
  resource_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (company_id, resource_id),
  FOREIGN KEY (company_id) REFERENCES companies(id),
  FOREIGN KEY (resource_id) REFERENCES resources(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  message VARCHAR(280) NOT NULL,
  target ENUM('reservations','offers') NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  read_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (company_id, id),
  FOREIGN KEY (company_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reviews (
  reservation_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  company_id INT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reservation_id, author_id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (author_id) REFERENCES companies(id),
  FOREIGN KEY (company_id) REFERENCES companies(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  company_id INT UNSIGNED NOT NULL,
  resource_id INT UNSIGNED NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id),
  FOREIGN KEY (resource_id) REFERENCES resources(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS moderation (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id INT UNSIGNED NOT NULL,
  target ENUM('account','resource','report','category') NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  action VARCHAR(40) NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (admin_id) REFERENCES users(id)
) ENGINE=InnoDB;

INSERT IGNORE INTO categories (id, name) VALUES
 (1, 'Informatique'), (2, 'Outillage'), (3, 'Espaces professionnels'), (4, 'Véhicules'),
 (5, 'BTP'), (6, 'Agriculture'), (7, 'Machines industrielles');


INSERT IGNORE INTO categories (name) VALUES
 ('Énergie et air comprimé'), ('Bureautique'), ('Audiovisuel'), ('Événementiel'),
 ('Logistique et manutention'), ('Nettoyage professionnel'), ('Restauration'), ('Santé');

CREATE TABLE IF NOT EXISTS demo_seed_versions (
  version VARCHAR(60) PRIMARY KEY,
  installed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;


INSERT IGNORE INTO categories (name) VALUES
 ('Levage et accès en hauteur'), ('Mesure et topographie'), ('Climatisation et ventilation'),
 ('Jardinage et espaces verts'), ('Sécurité et signalisation'), ('Télécommunications'),
 ('Remorques et transport spécialisé'), ('Sports et fitness'), ('Laboratoire et contrôle'),
 ('Sanitaires et hygiène');

import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { db, dbConfig, rows } from './db.js';
import { hashPassword, password } from './domain.js';

const conn = await mysql.createConnection({ ...dbConfig, multipleStatements: true });
try {
  await conn.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  if (process.env.ADMIN_EMAIL || process.env.ADMIN_PASSWORD) {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error('ADMIN_EMAIL invalide.');
    }
    const secret = password.parse(process.env.ADMIN_PASSWORD);
    await rows(conn, "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, 'Administration', 'admin') ON DUPLICATE KEY UPDATE id=id",
      [email, await hashPassword(secret)]);
    const [existing] = await rows(conn, 'SELECT role FROM users WHERE email=?', [email]);
    if (existing.role !== 'admin') throw new Error('Cette adresse appartient déjà à une entreprise.');
  }
  console.log('Schéma ResourceShare installé.');
} finally {
  await conn.end();
  await db.end();
}

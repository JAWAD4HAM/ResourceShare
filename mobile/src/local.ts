import { openDatabaseAsync } from 'expo-sqlite';
import { Image } from 'expo-image';
import type { Filters, Resource } from './types';
import { today } from './theme';

let connection: ReturnType<typeof openDatabaseAsync> | undefined;
function database() {
  connection ??= (async () => {
    const conn = await openDatabaseAsync('resourceshare.db');
    await conn.execAsync(`
      CREATE TABLE IF NOT EXISTS local_cache (key TEXT PRIMARY KEY, json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS resources (id INTEGER PRIMARY KEY, json TEXT NOT NULL, seen INTEGER);
      CREATE TABLE IF NOT EXISTS searches (query TEXT PRIMARY KEY, used INTEGER NOT NULL);
    `);
    return conn;
  })().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readCache<T>(key: string) {
  const rows = await (await database()).getFirstAsync<{ json: string }>('SELECT json FROM local_cache WHERE key=?', key);
  return rows ? JSON.parse(rows.json) as T : undefined;
}

export async function writeCache(key: string, data: unknown) {
  await (await database()).runAsync('INSERT INTO local_cache VALUES (?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json',
    key, JSON.stringify(data));
}

export async function cachedResources(items: Resource[], uri: (path: string) => string) {
  const db = await database();
  for (const item of items) {
    await db.runAsync('INSERT INTO resources (id,json) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json',
      item.id, JSON.stringify(item));
  }
  const photos = [...new Set(items.flatMap((item) => item.photos))];
  if (photos.length) void Image.prefetch(photos.map(uri), 'disk').catch(() => {});
}

export async function syncCachedResources(load: (ids: number[]) => Promise<Resource[]>, uri: (path: string) => string) {
  const db = await database();
  const saved = await db.getAllAsync<{ id: number }>('SELECT id FROM resources');
  for (let offset = 0; offset < saved.length; offset += 100) {
    const ids = saved.slice(offset, offset + 100).map(({ id }) => id);
    const fresh = await load(ids);
    const visible = new Set(fresh.map(({ id }) => id));
    await cachedResources(fresh, uri);
    for (const id of ids) if (!visible.has(id)) await removeCachedResource(id);
  }
}

export async function cachedResource(id: number) {
  const row = await (await database()).getFirstAsync<{ json: string }>('SELECT json FROM resources WHERE id=?', id);
  return row ? JSON.parse(row.json) as Resource : undefined;
}

export async function removeCachedResource(id: number) {
  await (await database()).runAsync('DELETE FROM resources WHERE id=?', id);
}

export async function viewed(id: number) {
  await (await database()).runAsync('UPDATE resources SET seen=? WHERE id=?', Date.now(), id);
}

export async function recentResources() {
  const rows = await (await database()).getAllAsync<{ json: string }>('SELECT json FROM resources WHERE seen IS NOT NULL ORDER BY seen DESC LIMIT 30');
  return rows.map((row) => JSON.parse(row.json) as Resource);
}

export async function rememberSearch(query: string) {
  if (query) await (await database()).runAsync('INSERT INTO searches VALUES (?,?) ON CONFLICT(query) DO UPDATE SET used=excluded.used', query, Date.now());
}

export async function recentSearches() {
  const rows = await (await database()).getAllAsync<{ query: string }>('SELECT query FROM searches ORDER BY used DESC LIMIT 8');
  return rows.map((row) => row.query);
}

const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export async function findCached(filters: Filters) {
  const rows = await (await database()).getAllAsync<{ json: string }>('SELECT json FROM resources ORDER BY id DESC');
  const { q, city, category_id, condition, min, max, start_date, end_date, quantity, sort } = filters;
  const results = rows.map((row) => JSON.parse(row.json) as Resource).filter((item) =>
    (!q || normalized([item.title, item.description, item.category].join(' ')).includes(normalized(q))) &&
    (!city || normalized(item.city).includes(normalized(city))) &&
    (!category_id || item.category_id === category_id) && (!condition || item.equipment_condition === condition) &&
    (min === undefined || item.daily_price >= min) && (max === undefined || item.daily_price <= max) &&
    (!quantity || item.quantity >= quantity) &&
    (!item.available_from || ((!start_date || start_date >= item.available_from) && (!end_date || end_date <= item.available_to!))) &&
    (!item.available_to || item.available_to > today()));
  if (sort === 'price_asc') results.sort((a, b) => a.daily_price - b.daily_price);
  if (sort === 'price_desc') results.sort((a, b) => b.daily_price - a.daily_price);
  if (!sort || sort === 'recent') results.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  return results;
}

import mysql from 'mysql2/promise';

export const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  socketPath: process.env.DB_SOCKET || undefined,
  user: process.env.DB_USER || 'resourceshare',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'resourceshare',
  charset: 'utf8mb4',
  dateStrings: true,
  timezone: 'Z',
};
export const db = mysql.createPool({ ...dbConfig, connectionLimit: 10, waitForConnections: true, queueLimit: 80 });

export async function rows(conn, sql, params = []) {
  const [result] = await conn.execute(sql, params);
  return result;
}

export async function one(conn, sql, params = []) {
  return (await rows(conn, sql, params))[0];
}

export async function transaction(work) {
  const conn = await db.getConnection();
  try {
    // Reads after a resource lock must see the last committed booking.
    await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

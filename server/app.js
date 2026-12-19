import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { auth, authenticate, companyOnly, role } from './auth.js';
import { serveMedia, uploadMedia } from './media.js';
import { publicApi, resources } from './resources.js';
import { rentals, needs } from './rentals.js';
import { operations, inspectionUploads, maintenance } from './operations.js';
import { activity } from './activity.js';
import { admin } from './admin.js';

export const app = express();
const webDist = process.env.WEB_DIST;
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginEmbedderPolicy: Boolean(webDist),
  contentSecurityPolicy: webDist ? {
    directives: {
      scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
      workerSrc: ["'self'", "blob:"],
      imgSrc: ["'self'", "data:", "blob:"],
      upgradeInsecureRequests: null,
    },
  } : undefined,
}));
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && origin === process.env.WEB_ORIGIN) {
    res.vary('Origin');
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});
app.use('/demo', express.static(fileURLToPath(new URL('./demo', import.meta.url)), { immutable: true, maxAge: '1d' }));
app.use('/media', serveMedia);
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/uploads', authenticate, companyOnly, uploadMedia);
app.use('/api/inspection-uploads', authenticate, companyOnly, inspectionUploads);
app.use('/api', express.json({ limit: '64kb' }));
app.use('/api/auth', auth);
app.use('/api/public', publicApi);
app.use('/api/resources', authenticate, companyOnly, resources, maintenance);
app.use('/api/reservations', authenticate, companyOnly, rentals, operations);
app.use('/api/needs', authenticate, companyOnly, needs);
app.use('/api/activity', authenticate, companyOnly, activity);
app.use('/api/admin', authenticate, role('admin'), admin);
if (webDist) app.use(express.static(webDist));
app.use((_req, res) => res.status(404).json({ error: 'Page introuvable.' }));
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    const field = error.issues[0]?.path.join('.');
    return res.status(422).json({ error: 'Certains champs sont invalides. Vérifiez les valeurs saisies.', field });
  }
  const errors = {
    ER_DUP_ENTRY: [409, 'Cette information existe déjà.'],
    ER_LOCK_DEADLOCK: [409, 'Une autre opération est en cours. Réessayez.'],
    ER_LOCK_WAIT_TIMEOUT: [409, 'Une autre opération est en cours. Réessayez.'],
  };
  const [status, message] = errors[error.code] || [
    error.status || 500,
    error.status === 413 ? 'Fichier ou données trop volumineux.' :
      error.type === 'entity.parse.failed' ? 'Données invalides.' :
      error.status && error.status < 500 ? error.message : 'Service momentanément indisponible.',
  ];
  if (status >= 500) console.error(error.code || error.name, error.sqlMessage || error.message);
  res.status(status).json({ error: message });
});

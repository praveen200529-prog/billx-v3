import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');

const envPath = path.join(BACKEND_ROOT, '.env');
const templatePath = path.join(BACKEND_ROOT, '.env.local.example');

if (!fs.existsSync(envPath)) {
  const base = fs.readFileSync(templatePath, 'utf8');
  const jwtSecret = crypto.randomBytes(32).toString('hex');
  const refreshSecret = crypto.randomBytes(32).toString('hex');
  const nextEnv = base
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${jwtSecret}`)
    .replace(/^JWT_REFRESH_SECRET=.*$/m, `JWT_REFRESH_SECRET=${refreshSecret}`);
  fs.writeFileSync(envPath, nextEnv, 'utf8');
  console.log('[BillX Setup] Created backend/.env for local embedded PostgreSQL (port 5433).');
} else {
  console.log('[BillX Setup] backend/.env already exists — keeping existing configuration.');
}

fs.mkdirSync(path.join(BACKEND_ROOT, 'uploads'), { recursive: true });
console.log('[BillX Setup] Ensured backend/uploads directory exists.');

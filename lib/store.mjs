/* Booking storage for Clean The World.
 *
 * Local development and self-hosting use data/bookings.json.
 * Vercel deployments use Upstash Redis over its REST API, configured through
 * the Vercel Marketplace integration (KV_REST_API_URL / KV_REST_API_TOKEN) or
 * the equivalent UPSTASH_REDIS_REST_* variables.
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'bookings.json');

const KV_URL = (
  process.env.KV_REST_API_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  ''
).replace(/\/+$/, '');
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const KV_KEY = process.env.BOOKINGS_KV_KEY || 'clean-the-world:bookings';
const KV_LOCK_KEY = `${KV_KEY}:lock`;
const KV_ENABLED = Boolean(KV_URL && KV_TOKEN);
const SERVERLESS =
  Boolean(process.env.VERCEL) ||
  ['production', 'preview'].includes(process.env.VERCEL_ENV || '');

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      'Booking storage is not configured. Add the Upstash Redis integration in Vercel and redeploy.'
    );
    this.name = 'StorageNotConfiguredError';
  }
}

export function storageMode() {
  return KV_ENABLED ? 'redis' : 'file';
}

export function storageConfigured() {
  return KV_ENABLED || !SERVERLESS;
}

function normalizeStore(parsed) {
  if (!parsed || !Array.isArray(parsed.bookings)) return { bookings: [] };
  return parsed;
}

async function kvCommand(command) {
  const response = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });
  if (!response.ok) {
    throw new Error(`Booking storage request failed (${response.status}).`);
  }
  const payload = await response.json();
  if (payload.error) throw new Error(`Booking storage error: ${payload.error}`);
  return payload.result;
}

async function readKvStore() {
  const raw = await kvCommand(['GET', KV_KEY]);
  if (!raw) return { bookings: [] };
  try {
    return normalizeStore(JSON.parse(raw));
  } catch {
    throw new Error('The booking store could not be read.');
  }
}

async function writeKvStore(store) {
  await kvCommand(['SET', KV_KEY, JSON.stringify(store)]);
}

async function withKvLock(mutator) {
  const token = randomUUID();
  let acquired = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const result = await kvCommand(['SET', KV_LOCK_KEY, token, 'NX', 'PX', '10000']);
    if (result === 'OK') {
      acquired = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!acquired) {
    throw new Error('The booking desk is busy. Please try again in a moment.');
  }

  try {
    const store = await readKvStore();
    const result = await mutator(store);
    await writeKvStore(store);
    return result;
  } finally {
    await kvCommand([
      'EVAL',
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
      '1',
      KV_LOCK_KEY,
      token
    ]).catch(() => {});
  }
}

async function ensureFileStore() {
  await mkdir(DATA_DIR, { recursive: true });
  if (!existsSync(DATA_FILE)) {
    await writeFile(DATA_FILE, JSON.stringify({ bookings: [] }, null, 2), 'utf8');
  }
}

async function readFileStore() {
  await ensureFileStore();
  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    return normalizeStore(JSON.parse(raw));
  } catch (error) {
    console.error('[store] Could not read bookings, starting empty:', error.message);
    return { bookings: [] };
  }
}

async function writeFileStore(store) {
  await ensureFileStore();
  const temp = `${DATA_FILE}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(store, null, 2), 'utf8');
  await rename(temp, DATA_FILE);
}

let mutationQueue = Promise.resolve();

export async function readStore() {
  if (KV_ENABLED) return readKvStore();
  if (!storageConfigured()) throw new StorageNotConfiguredError();
  return readFileStore();
}

export function mutateStore(mutator) {
  if (KV_ENABLED) {
    return withKvLock(mutator);
  }
  if (!storageConfigured()) {
    return Promise.reject(new StorageNotConfiguredError());
  }
  const run = mutationQueue.then(async () => {
    const store = await readFileStore();
    const result = await mutator(store);
    await writeFileStore(store);
    return result;
  });
  mutationQueue = run.catch(() => {});
  return run;
}

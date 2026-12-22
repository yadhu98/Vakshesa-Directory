import crypto from 'crypto';

/**
 * Encrypts secrets kept in the database (such as an API key an admin saved in the
 * app) with AES-256-GCM, so a database dump alone does not reveal them.
 *
 * The key comes from SETTINGS_SECRET, or JWT_SECRET when that is not set. Changing
 * the secret makes stored values unreadable: they are then treated as not set.
 */

const PREFIX = 'v1';

let cached: { secret: string; key: Buffer } | null = null;
const keyFor = () => {
  const secret = process.env.SETTINGS_SECRET || process.env.JWT_SECRET || 'secret';
  if (cached?.secret !== secret) cached = { secret, key: crypto.scryptSync(secret, 'vakshesa-settings', 32) };
  return cached.key;
};

export const seal = (plain: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [PREFIX, iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
};

/** null when the value is missing, malformed or was sealed with another secret. */
export const open = (sealed: unknown): string | null => {
  if (typeof sealed !== 'string' || !sealed) return null;
  const [prefix, iv, tag, data] = sealed.split(':');
  if (prefix !== PREFIX || !iv || !tag || !data) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
};

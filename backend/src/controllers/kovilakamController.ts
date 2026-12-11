import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { db } from '../config/storage';

const COLLECTION = 'kovilakams';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;

/** The family's four kovilakams; created once so the landing page always lists them. */
export const DEFAULT_KOVILAKAMS = ['Kadannamanna', 'Mankada', 'Ayiranazhi', 'Aripra'];

export const ensureDefaultKovilakams = async (): Promise<void> => {
  const existing = await db.find(COLLECTION, {});
  if (existing.length) return;
  for (const [order, name] of DEFAULT_KOVILAKAMS.entries()) {
    await db.create(COLLECTION, { name, nameMl: '', description: '', image: null, order, isActive: true });
  }
  console.log(`✅ Default kovilakams ready (${DEFAULT_KOVILAKAMS.length})`);
};

const byOrder = (a: any, b: any) =>
  (Number(a.order) || 0) - (Number(b.order) || 0)
  || new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();

const serialize = (item: any, admin = false) => {
  const version = new Date(item.updatedAt || item.createdAt || Date.now()).getTime();
  return {
    _id: String(item._id),
    name: item.name,
    nameMl: item.nameMl || '',
    description: item.description || '',
    order: Number(item.order) || 0,
    imagePath: item.image?.data ? `/kovilakams/${item._id}/image?v=${version}` : null,
    ...(admin ? { isActive: item.isActive !== false } : {}),
  };
};

const text = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);

const parseInput = (body: any, existing?: any): { fields: Record<string, unknown> } | { error: string } => {
  const fields: Record<string, unknown> = {};
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  if (!existing || has('name')) {
    const name = text(body.name, 80);
    if (!name) return { error: 'Enter the kovilakam name' };
    fields.name = name;
  }
  if (has('nameMl')) fields.nameMl = text(body.nameMl, 120);
  if (has('description')) fields.description = text(body.description, 1000);
  if (has('isActive')) fields.isActive = body.isActive !== false && body.isActive !== 'false';
  if (body.removeImage === true || body.removeImage === 'true') fields.image = null;
  else if (typeof body.image === 'string' && body.image) {
    const match = body.image.match(IMAGE_PATTERN);
    if (!match) return { error: 'The photo must be a JPG, PNG or WEBP image' };
    if (Buffer.byteLength(match[2].replace(/\s/g, ''), 'base64') > MAX_IMAGE_BYTES) return { error: 'The photo must be 4 MB or smaller' };
    fields.image = { mimeType: match[1], data: body.image.replace(/\s/g, '') };
  }
  return { fields };
};

export const listPublic = async (_req: Request, res: Response): Promise<void> => {
  const items = (await db.find(COLLECTION, {})).filter(item => item.isActive !== false).sort(byOrder);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ kovilakams: items.map(item => serialize(item)) });
};

export const getImage = async (req: Request, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  const match = typeof item?.image?.data === 'string' ? item.image.data.match(IMAGE_PATTERN) : null;
  if (!item || !match) { res.status(404).json({ message: 'Image not found' }); return; }
  res.set('Content-Type', match[1]);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(match[2], 'base64'));
};

export const listAll = async (_req: AuthRequest, res: Response): Promise<void> => {
  const items = (await db.find(COLLECTION, {})).sort(byOrder);
  res.json({ kovilakams: items.map(item => serialize(item, true)) });
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = parseInput(req.body || {});
  if ('error' in parsed) { res.status(400).json({ message: parsed.error }); return; }
  const existing = await db.find(COLLECTION, {});
  const order = existing.reduce((max, item) => Math.max(max, Number(item.order) || 0), -1) + 1;
  const record = await db.create(COLLECTION, { nameMl: '', description: '', image: null, isActive: true, order, ...parsed.fields, updatedBy: req.user?.id });
  res.status(201).json({ kovilakam: serialize(record, true) });
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  if (!item) { res.status(404).json({ message: 'Kovilakam not found' }); return; }
  const parsed = parseInput(req.body || {}, item);
  if ('error' in parsed) { res.status(400).json({ message: parsed.error }); return; }
  const record = await db.update(COLLECTION, String(item._id), { ...parsed.fields, updatedBy: req.user?.id });
  res.json({ kovilakam: serialize(record, true) });
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  if (!item) { res.status(404).json({ message: 'Kovilakam not found' }); return; }
  await db.deleteOne(COLLECTION, { _id: String(item._id) });
  res.json({ message: 'Kovilakam removed' });
};

export const reorder = async (req: AuthRequest, res: Response): Promise<void> => {
  const ids: unknown = req.body?.ids;
  const items = await db.find(COLLECTION, {});
  const known = new Set(items.map(item => String(item._id)));
  if (!Array.isArray(ids) || ids.length !== known.size || new Set(ids).size !== ids.length || ids.some(id => !known.has(String(id)))) {
    res.status(400).json({ message: 'The order must list every kovilakam exactly once' });
    return;
  }
  await Promise.all((ids as string[]).map((id, order) => db.update(COLLECTION, String(id), { order, updatedBy: req.user?.id })));
  res.json({ kovilakams: (await db.find(COLLECTION, {})).sort(byOrder).map(item => serialize(item, true)) });
};

import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { db } from '../config/storage';

const COLLECTION = 'sthanis';
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;

const byOrder = (a: any, b: any) =>
  (Number(a.order) || 0) - (Number(b.order) || 0)
  || new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();

/** Public shape: never ships the (large) image payload, only a cacheable URL path. */
const serialize = (item: any, includeAdminFields = false) => {
  const version = new Date(item.updatedAt || item.createdAt || Date.now()).getTime();
  const result: Record<string, unknown> = {
    _id: String(item._id),
    title: item.title,
    titleMl: item.titleMl || '',
    name: item.name,
    house: item.house || '',
    since: item.since ?? null,
    description: item.description || '',
    order: Number(item.order) || 0,
    imagePath: item.image?.data ? `/sthanis/${item._id}/image?v=${version}` : null,
  };
  if (includeAdminFields) result.isActive = item.isActive !== false;
  return result;
};

const text = (value: unknown, max: number): string => String(value ?? '').trim().slice(0, max);

type ParsedInput = { fields: Record<string, unknown> } | { error: string };

const parseInput = (body: any, existing?: any): ParsedInput => {
  const fields: Record<string, unknown> = {};
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);

  if (!existing || has('title')) {
    const title = text(body.title, 120);
    if (!title) return { error: 'Enter the title of the position' };
    fields.title = title;
  }
  if (!existing || has('name')) {
    const name = text(body.name, 160);
    if (!name) return { error: 'Enter the name of the position holder' };
    fields.name = name;
  }
  if (has('titleMl')) fields.titleMl = text(body.titleMl, 120);
  if (has('house')) fields.house = text(body.house, 80);
  if (has('description')) fields.description = text(body.description, 2000);
  if (has('since')) {
    const raw = String(body.since ?? '').trim();
    if (!raw) fields.since = null;
    else {
      const year = Number(raw);
      if (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear() + 1) return { error: 'Enter a valid year' };
      fields.since = year;
    }
  }
  if (has('isActive')) fields.isActive = body.isActive !== false && body.isActive !== 'false';
  if (has('order')) {
    const order = Number(body.order);
    if (!Number.isFinite(order)) return { error: 'Order must be a number' };
    fields.order = order;
  }

  if (body.removeImage === true || body.removeImage === 'true') {
    fields.image = null;
  } else if (typeof body.image === 'string' && body.image) {
    const match = body.image.match(IMAGE_PATTERN);
    if (!match) return { error: 'The portrait must be a JPG, PNG or WEBP image' };
    const bytes = Buffer.byteLength(match[2].replace(/\s/g, ''), 'base64');
    if (bytes > MAX_IMAGE_BYTES) return { error: 'The portrait must be 3 MB or smaller' };
    fields.image = { mimeType: match[1], data: body.image.replace(/\s/g, '') };
  }
  return { fields };
};

/** GET /api/sthanis — public list shown on the landing page. */
export const listPublic = async (_req: Request, res: Response): Promise<void> => {
  const items = (await db.find(COLLECTION, {})).filter(item => item.isActive !== false).sort(byOrder);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ sthanis: items.map(item => serialize(item)) });
};

/** GET /api/sthanis/:id/image — the portrait bytes, cached by the versioned URL. */
export const getImage = async (req: Request, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  const match = typeof item?.image?.data === 'string' ? item.image.data.match(IMAGE_PATTERN) : null;
  if (!item || !match) { res.status(404).json({ message: 'Image not found' }); return; }
  res.set('Content-Type', match[1]);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(match[2], 'base64'));
};

/** GET /api/sthanis/admin — every entry, hidden ones included. */
export const listAll = async (_req: AuthRequest, res: Response): Promise<void> => {
  const items = (await db.find(COLLECTION, {})).sort(byOrder);
  res.json({ sthanis: items.map(item => serialize(item, true)) });
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = parseInput(req.body || {});
  if ('error' in parsed) { res.status(400).json({ message: parsed.error }); return; }
  const existing = await db.find(COLLECTION, {});
  const nextOrder = existing.reduce((max, item) => Math.max(max, Number(item.order) || 0), -1) + 1;
  const record = await db.create(COLLECTION, {
    titleMl: '', house: '', description: '', since: null, image: null, isActive: true,
    order: nextOrder,
    ...parsed.fields,
    createdBy: req.user?.id,
    updatedBy: req.user?.id,
  });
  res.status(201).json({ sthani: serialize(record, true) });
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  if (!item) { res.status(404).json({ message: 'Sthani not found' }); return; }
  const parsed = parseInput(req.body || {}, item);
  if ('error' in parsed) { res.status(400).json({ message: parsed.error }); return; }
  const record = await db.update(COLLECTION, String(item._id), { ...parsed.fields, updatedBy: req.user?.id });
  res.json({ sthani: serialize(record, true) });
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  const item = await db.findById(COLLECTION, String(req.params.id));
  if (!item) { res.status(404).json({ message: 'Sthani not found' }); return; }
  await db.deleteOne(COLLECTION, { _id: String(item._id) });
  res.json({ message: 'Sthani removed' });
};

/** PATCH /api/sthanis/reorder — body: { ids: string[] } in the new display order. */
export const reorder = async (req: AuthRequest, res: Response): Promise<void> => {
  const ids: unknown = req.body?.ids;
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) {
    res.status(400).json({ message: 'ids must be an array of sthani ids' });
    return;
  }
  const items = await db.find(COLLECTION, {});
  const known = new Set(items.map(item => String(item._id)));
  if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some(id => !known.has(id))) {
    res.status(400).json({ message: 'The order must list every sthani exactly once' });
    return;
  }
  await Promise.all((ids as string[]).map((id, index) => db.update(COLLECTION, id, { order: index, updatedBy: req.user?.id })));
  const updated = (await db.find(COLLECTION, {})).sort(byOrder);
  res.json({ sthanis: updated.map(item => serialize(item, true)) });
};

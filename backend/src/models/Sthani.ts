import { Schema, model } from 'mongoose';

/**
 * A Sthani is a position holder of the royal family (e.g. the senior-most
 * member holding a traditional title). They are shown publicly on the
 * landing page, ordered by `order` (ascending).
 */
export interface ISthani {
  title: string;          // English title of the position
  titleMl?: string;       // Malayalam title of the position
  name: string;           // Current holder's name
  house?: string;         // Kovilakam / house the holder belongs to
  since?: number;         // Year the holder assumed the position
  description?: string;   // Short biography / notes
  image?: { mimeType: string; data: string } | null; // data URL
  order: number;
  isActive: boolean;      // Hidden from the landing page when false
  createdBy?: string;
  updatedBy?: string;
}

const sthaniSchema = new Schema<ISthani>({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  titleMl: { type: String, trim: true, maxlength: 120 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  house: { type: String, trim: true, maxlength: 80 },
  since: { type: Number, min: 1000, max: 3000 },
  description: { type: String, trim: true, maxlength: 2000 },
  image: {
    type: new Schema({ mimeType: String, data: String }, { _id: false }),
    default: null,
  },
  order: { type: Number, default: 0, index: true },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: String },
  updatedBy: { type: String },
}, { timestamps: true });

export const Sthani = model<ISthani>('Sthani', sthaniSchema);

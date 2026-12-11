import { Schema, model } from 'mongoose';

/** An ancestral house (kovilakam) shown on the landing page, with an optional photo. */
export interface IKovilakam {
  name: string;
  nameMl?: string;
  description?: string;
  image?: { mimeType: string; data: string } | null;
  order: number;
  isActive: boolean;
  updatedBy?: string;
}

const kovilakamSchema = new Schema<IKovilakam>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  nameMl: { type: String, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000 },
  image: { type: new Schema({ mimeType: String, data: String }, { _id: false }), default: null },
  order: { type: Number, default: 0, index: true },
  isActive: { type: Boolean, default: true },
  updatedBy: { type: String },
}, { timestamps: true });

export const Kovilakam = model<IKovilakam>('Kovilakam', kovilakamSchema);

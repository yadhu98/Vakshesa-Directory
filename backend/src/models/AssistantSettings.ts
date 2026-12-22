import { Schema, model } from 'mongoose';

/** One document (key "global") holding the AI assistant's switches and prices. */
export interface IAssistantSettings {
  key: string;
  enabled: boolean;
  freeForAll: boolean;
  trialPerWeek: number;
  priceMonthly: number;
  priceYearly: number;
  /** Gemini API key saved by an admin, encrypted (see utils/secretBox). Never sent to the app. */
  geminiKey?: string | null;
  geminiKeyUpdatedBy?: string | null;
  geminiKeyUpdatedAt?: Date | null;
  updatedBy?: string;
}

const assistantSettingsSchema = new Schema<IAssistantSettings>({
  key: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: true },
  freeForAll: { type: Boolean, default: false },
  trialPerWeek: { type: Number, default: 2, min: 0, max: 50 },
  priceMonthly: { type: Number, default: 50, min: 0 },
  priceYearly: { type: Number, default: 500, min: 0 },
  geminiKey: { type: String, default: null },
  geminiKeyUpdatedBy: { type: String, default: null },
  geminiKeyUpdatedAt: { type: Date, default: null },
  updatedBy: { type: String },
}, { timestamps: true });

export const AssistantSettings = model<IAssistantSettings>('AssistantSettings', assistantSettingsSchema);

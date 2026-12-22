import { Schema, model } from 'mongoose';

/** One document (key "global") holding the AI assistant's switches and prices. */
export interface IAssistantSettings {
  key: string;
  enabled: boolean;
  freeForAll: boolean;
  trialPerWeek: number;
  priceMonthly: number;
  priceYearly: number;
  updatedBy?: string;
}

const assistantSettingsSchema = new Schema<IAssistantSettings>({
  key: { type: String, required: true, unique: true },
  enabled: { type: Boolean, default: true },
  freeForAll: { type: Boolean, default: false },
  trialPerWeek: { type: Number, default: 2, min: 0, max: 50 },
  priceMonthly: { type: Number, default: 50, min: 0 },
  priceYearly: { type: Number, default: 500, min: 0 },
  updatedBy: { type: String },
}, { timestamps: true });

export const AssistantSettings = model<IAssistantSettings>('AssistantSettings', assistantSettingsSchema);

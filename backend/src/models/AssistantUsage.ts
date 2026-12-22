import { Schema, model } from 'mongoose';

/** One record per assistant session; trial sessions count against the weekly allowance. */
export interface IAssistantUsage {
  userId: string;
  sessionId: string;
  kind: 'trial' | 'plan' | 'free' | 'admin';
  startedAt: Date;
  messages: number;
}

const assistantUsageSchema = new Schema<IAssistantUsage>({
  userId: { type: String, required: true, index: true },
  sessionId: { type: String, required: true },
  kind: { type: String, enum: ['trial', 'plan', 'free', 'admin'], required: true },
  startedAt: { type: Date, required: true },
  messages: { type: Number, default: 0 },
}, { timestamps: true });

export const AssistantUsage = model<IAssistantUsage>('AssistantUsage', assistantUsageSchema);

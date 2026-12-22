import { Schema, model } from 'mongoose';

/**
 * A feed post. Media is a list so a post can mix photos and videos.
 *
 * Moderation is built in for a later phase: admins' posts are published
 * immediately, while member posts (when FEED_MEMBER_POSTS=true) start as
 * 'pending' and appear in the feed only after an admin approves them.
 */
export type PostStatus = 'pending' | 'published' | 'rejected';

export type PostMedia =
  | { kind: 'image'; mimeType: string; data: string; width?: number; height?: number }
  | { kind: 'youtube'; videoId: string };

export interface IPost {
  familyId: string;
  authorId: string;
  authorName: string;
  text: string;
  media: PostMedia[];
  status: PostStatus;
  likedBy: string[];
  publishedAt?: Date | null;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
}

const mediaSchema = new Schema({
  kind: { type: String, enum: ['image', 'youtube'], required: true },
  mimeType: String,
  data: String,
  width: Number,
  height: Number,
  videoId: String,
}, { _id: false });

const postSchema = new Schema<IPost>({
  familyId: { type: String, required: true, index: true },
  authorId: { type: String, required: true, index: true },
  authorName: { type: String, required: true },
  text: { type: String, trim: true, maxlength: 5000, default: '' },
  media: { type: [mediaSchema], default: [] },
  status: { type: String, enum: ['pending', 'published', 'rejected'], default: 'published', index: true },
  likedBy: { type: [String], default: [] },
  publishedAt: { type: Date, default: null, index: true },
  reviewedBy: { type: String, default: null },
  reviewedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: null },
}, { timestamps: true });

postSchema.index({ familyId: 1, status: 1, publishedAt: -1 });

export const Post = model<IPost>('Post', postSchema);

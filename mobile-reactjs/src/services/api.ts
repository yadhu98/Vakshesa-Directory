
import axios from 'axios';

// API Base URL Configuration - supports both local and production
// On this computer (localhost) or another device on the same Wi-Fi (http://192.168.x.x:3000),
// use the backend running on this computer; anywhere else, the online backend.
const host = window.location.hostname;
const isLocalHost = host === 'localhost' || host === '127.0.0.1';
const isLocalNetwork = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith('.local');
export const API_BASE_URL = isLocalHost || isLocalNetwork
  ? `http://${isLocalHost ? 'localhost' : host}:5001/api`
  : process.env.REACT_APP_API_BASE_URL || 'https://vakshesa-directory.onrender.com/api';

console.log('API Base URL:', API_BASE_URL); // Debug log

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach auth token to every request if available
axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A 401 on an authenticated request means the saved session no longer
// matches an account (expired token, or the server's data was reset):
// clear it and send the person to sign in again.
axiosInstance.interceptors.response.use(undefined, (error) => {
  const status = error?.response?.status;
  const url = String(error?.config?.url || '');
  if (status === 401 && localStorage.getItem('authToken') && !url.includes('/auth/login')) {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userData');
    if (!['/login', '/', '/register'].includes(window.location.pathname)) {
      window.location.assign('/login?expired=1');
    }
  }
  return Promise.reject(error);
});

// Helper to normalize user data (id/_id)
const normalizeUser = (user: any) => ({
  ...user,
  _id: user._id || user.id,
});

export const authService = {
  login: async (email: string, password: string) => {
    const response = await axiosInstance.post('/auth/login', { email, password });
    localStorage.setItem('authToken', response.data.token);
    const userData = normalizeUser(response.data.user);
    localStorage.setItem('userData', JSON.stringify(userData));
    return response.data;
  },
  register: async (userData: any) => {
    const response = await axiosInstance.post('/auth/register', userData);
    if (response.data.token) localStorage.setItem('authToken', response.data.token);
    if (response.data.user) {
      const normalizedUser = normalizeUser(response.data.user);
      localStorage.setItem('userData', JSON.stringify(normalizedUser));
    }
    return response.data;
  },
  logout: async () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userData');
  },
  getProfile: () => axiosInstance.get('/auth/profile'),
  updatePrivacySettings: (privacySettings: Record<string, 'family' | 'private'>) =>
    axiosInstance.put('/auth/privacy', { privacySettings }),
  changePassword: async (currentPassword: string, newPassword: string) => {
    return axiosInstance.put('/auth/change-password', { currentPassword, newPassword });
  },
};

// Current logged-in user helpers
export const getCurrentUser = (): any => {
  try {
    const raw = localStorage.getItem('userData');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const isAdminUser = (user: any = getCurrentUser()): boolean =>
  !!user && (user.role === 'admin' || user.isSuperUser === true);

export const inviteService = {
  createInvite: (payload?: { email?: string; relationshipNote?: string }) =>
    axiosInstance.post('/invites/create', payload || {}),
  validateInvite: (token: string) =>
    axiosInstance.get(`/invites/validate/${token}`),
  getMyInvites: () => axiosInstance.get('/invites/my-invites'),
};

export const adminService = {
  getRegistrationRequests: (status: 'all' | 'Pending' | 'Approved' | 'Rejected' = 'Pending') =>
    axiosInstance.get('/admin/registration-requests', { params: { status } }),
  reviewRegistrationRequest: (requestId: string, action: 'approve' | 'reject', reason?: string) =>
    axiosInstance.patch(`/admin/registration-requests/${requestId}/${action}`, { reason }),
  setMemberRole: (userId: string, role: 'admin' | 'user') =>
    axiosInstance.patch(`/admin/family-admins/${userId}`, { role }),
  resetMemberPassword: (userId: string) =>
    axiosInstance.patch(`/admin/family-members/${userId}/reset-password`),
};

export const userService = {
  getUserProfile: (userId: string) =>
    axiosInstance.get(`/users/${userId}`),
  getFamilyTree: (familyId: string) =>
    axiosInstance.get(`/users/family/${familyId}/tree`),
  searchUsers: (query: string, limit: number = 1000) =>
    axiosInstance.get('/users/search', { params: { q: query, limit } }),
  updateUserProfile: (userId: string, data: any) =>
    axiosInstance.put(`/users/${userId}/profile`, data),
};

export const pointsService = {
  getUserPoints: (userId: string) =>
    axiosInstance.get(`/points/user/${userId}`),
  addPoints: (userId: string, stallId: string, points: number) =>
    axiosInstance.post('/points/add', { userId, stallId, points }),
};

export const leaderboardService = {
  getLeaderboard: (limit: number = 100) =>
    axiosInstance.get('/users/leaderboard', { params: { limit } }),
};

export const relationshipService = {
  getProfileRelationships: (userId: string) => axiosInstance.get(`/relationships/profile/${userId}`),
  getFamilyTree: () => axiosInstance.get('/relationships/tree'),
  add: (targetUserId: string, type: string, sourceUserId?: string) =>
    axiosInstance.post('/relationships', { targetUserId, type, ...(sourceUserId ? { sourceUserId } : {}) }),
  remove: (relationshipId: string) => axiosInstance.delete(`/relationships/${encodeURIComponent(relationshipId)}`),
  howRelated: (targetUserId: string, sourceUserId?: string) =>
    axiosInstance.get('/relationships/how-related', { params: { targetUserId, ...(sourceUserId ? { sourceUserId } : {}) } }),
  getHistory: () => axiosInstance.get('/relationships/admin/history'),
};

export const announcementService = {
  list: () => axiosInstance.get('/announcements'),
  save: (data: FormData, id?: string) => axiosInstance.request({
    method: id ? 'put' : 'post', url: id ? `/announcements/${id}` : '/announcements', data,
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  remove: (id: string) => axiosInstance.delete(`/announcements/${id}`),
};

export interface Sthani {
  _id: string;
  title: string;
  titleMl: string;
  name: string;
  house: string;
  since: number | null;
  description: string;
  order: number;
  imagePath: string | null;
  isActive?: boolean;
}

export interface SthaniInput {
  title?: string;
  titleMl?: string;
  name?: string;
  house?: string;
  since?: string | number | null;
  description?: string;
  isActive?: boolean;
  /** A data URL (image/jpeg|png|webp) to set a new portrait. */
  image?: string;
  removeImage?: boolean;
}

/** Absolute URL for a sthani portrait, or null when none is set. */
export const sthaniImageUrl = (sthani: Pick<Sthani, 'imagePath'>): string | null =>
  sthani.imagePath ? `${API_BASE_URL}${sthani.imagePath}` : null;

export const sthaniService = {
  /** Public list (no sign-in needed) used by the landing page. */
  list: () => axiosInstance.get<{ sthanis: Sthani[] }>('/sthanis'),
  /** Every entry, hidden ones included (admin only). */
  listAll: () => axiosInstance.get<{ sthanis: Sthani[] }>('/sthanis/admin'),
  create: (data: SthaniInput) => axiosInstance.post<{ sthani: Sthani }>('/sthanis', data),
  update: (id: string, data: SthaniInput) => axiosInstance.put<{ sthani: Sthani }>(`/sthanis/${id}`, data),
  remove: (id: string) => axiosInstance.delete(`/sthanis/${id}`),
  reorder: (ids: string[]) => axiosInstance.patch<{ sthanis: Sthani[] }>('/sthanis/reorder', { ids }),
};

export interface Kovilakam {
  _id: string;
  name: string;
  nameMl: string;
  description: string;
  order: number;
  imagePath: string | null;
  isActive?: boolean;
}

export interface KovilakamInput {
  name?: string;
  nameMl?: string;
  description?: string;
  isActive?: boolean;
  image?: string;
  removeImage?: boolean;
}

export const kovilakamImageUrl = (item: Pick<Kovilakam, 'imagePath'>): string | null =>
  item.imagePath ? `${API_BASE_URL}${item.imagePath}` : null;

export const kovilakamService = {
  list: () => axiosInstance.get<{ kovilakams: Kovilakam[] }>('/kovilakams'),
  listAll: () => axiosInstance.get<{ kovilakams: Kovilakam[] }>('/kovilakams/admin'),
  create: (data: KovilakamInput) => axiosInstance.post<{ kovilakam: Kovilakam }>('/kovilakams', data),
  update: (id: string, data: KovilakamInput) => axiosInstance.put<{ kovilakam: Kovilakam }>(`/kovilakams/${id}`, data),
  remove: (id: string) => axiosInstance.delete(`/kovilakams/${id}`),
  reorder: (ids: string[]) => axiosInstance.patch<{ kovilakams: Kovilakam[] }>('/kovilakams/reorder', { ids }),
};

export type FeedMedia =
  | { kind: 'image'; src: string; width: number | null; height: number | null }
  | { kind: 'youtube'; videoId: string };

export interface FeedEvent {
  id: string;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  startTime: string | null;
  endTime: string | null;
  url: string | null;
  image: string | null;
}

export interface FeedPost {
  _id: string;
  /** 'event' items are calendar events shown in the feed; they cannot be liked or deleted here. */
  type?: 'post' | 'event';
  event?: FeedEvent;
  text: string;
  media: FeedMedia[];
  status: 'pending' | 'published' | 'rejected';
  author: { _id: string; name: string; profilePicture: string | null; house: string | null; isAdmin: boolean };
  likeCount: number;
  likedByMe: boolean;
  publishedAt: string | null;
  createdAt: string;
}

export interface FeedPage {
  posts: FeedPost[];
  nextCursor: string | null;
  canPost: boolean;
  postsNeedApproval: boolean;
}

export interface NewPost {
  text: string;
  images: { data: string; width: number; height: number }[];
  youtube?: string;
}

export type NotificationKind = 'post' | 'event' | 'reminder' | 'announcement' | 'request';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: string;
  link: string;
  unread: boolean;
}

export const notificationService = {
  list: () => axiosInstance.get<{ items: AppNotification[]; unread: number; seenAt: string }>('/notifications'),
  markSeen: () => axiosInstance.post<{ seenAt: string }>('/notifications/seen'),
};

export const feedService = {
  list: (before?: string | null) => axiosInstance.get<FeedPage>('/feed', { params: before ? { before } : {} }),
  create: (post: NewPost) => axiosInstance.post<{ post: FeedPost }>('/feed', post),
  remove: (id: string) => axiosInstance.delete(`/feed/${id}`),
  toggleLike: (id: string) => axiosInstance.post<{ liked: boolean; likeCount: number }>(`/feed/${id}/like`),
  // Admin review queue for member posts (later phase).
  pending: () => axiosInstance.get<{ posts: FeedPost[] }>('/feed/pending'),
  review: (id: string, action: 'approve' | 'reject', reason?: string) =>
    axiosInstance.patch<{ post: FeedPost }>(`/feed/${id}/review`, { action, reason }),
};

export const api = axiosInstance;

export default axiosInstance;

/* ---------------- AI assistant (Sahayi) ---------------- */

export type AssistantPlan = 'none' | 'monthly' | 'yearly' | 'free';
export type AssistantAccessReason = 'admin' | 'free_for_all' | 'complimentary' | 'subscribed' | 'trial' | 'trial_used_up' | 'disabled';

export interface AssistantStatus {
  allowed: boolean;
  canUse: boolean;
  reason: AssistantAccessReason;
  plan: AssistantPlan;
  planExpiresAt: string | null;
  planExpired: boolean;
  trial: { limit: number; used: number; remaining: number; resetsAt: string };
  prices: { monthly: number; yearly: number };
  enabled: boolean;
  session: { id: string; expiresAt: string } | null;
  ai: { available: boolean; provider: string; model: string | null };
  isAdmin: boolean;
}

/** What admins see about the AI: where the key comes from and its last 4 characters. */
export interface AssistantAdminAi {
  available: boolean;
  provider: string;
  model: string | null;
  /** app: saved by an admin in the app; env: GEMINI_API_KEY on the server; none: not set. */
  keySource: 'app' | 'env' | 'none';
  keyHint: string | null;
}

export interface AssistantToolCall { id: string; name: string; args: Record<string, any> }

export interface AssistantSettings {
  enabled: boolean;
  freeForAll: boolean;
  trialPerWeek: number;
  priceMonthly: number;
  priceYearly: number;
}

export interface AssistantMember {
  _id: string;
  name: string;
  house: string | null;
  phone: string | null;
  isAdmin: boolean;
  plan: AssistantPlan;
  storedPlan: AssistantPlan;
  expiresAt: string | null;
  expired: boolean;
  trialUsed: number;
}

export const assistantService = {
  status: () => axiosInstance.get<AssistantStatus>('/assistant/status'),
  startSession: () => axiosInstance.post<{ sessionId: string; expiresAt: string; status: AssistantStatus }>('/assistant/session'),
  endSession: (sessionId: string) => axiosInstance.post('/assistant/session/end', { sessionId }),
  clearConversation: (sessionId: string) => axiosInstance.post('/assistant/session/clear', { sessionId }),
  chat: (body: {
    sessionId: string;
    message?: string;
    toolResults?: Array<{ id: string; name: string; result: unknown }>;
    tools: Array<{ name: string; description: string; parameters?: unknown }>;
    context: Record<string, unknown>;
  }) => axiosInstance.post<{ reply: string; toolCalls: AssistantToolCall[]; expiresAt: string }>('/assistant/chat', body, { timeout: 60000 }),
  /** names: family members' names, so they are spelled right in the transcript. */
  transcribe: (sessionId: string, audio: string, mimeType: string, names: string[] = []) =>
    axiosInstance.post<{ text: string; language: 'en' | 'ml' }>('/assistant/transcribe', { sessionId, audio, mimeType, names }, { timeout: 60000 }),
  tts: (sessionId: string, text: string) => axiosInstance.post<Blob>('/assistant/tts', { sessionId, text }, { responseType: 'blob', timeout: 60000 }),
  adminOverview: () => axiosInstance.get<{ settings: AssistantSettings; ai: AssistantAdminAi; members: AssistantMember[] }>('/assistant/admin'),
  /** Google is asked to check the key first, which can take a few seconds. */
  saveGeminiKey: (key: string) => axiosInstance.put<{ ai: AssistantAdminAi }>('/assistant/admin/gemini-key', { key }, { timeout: 30000 }),
  removeGeminiKey: () => axiosInstance.delete<{ ai: AssistantAdminAi }>('/assistant/admin/gemini-key'),
  saveSettings: (settings: Partial<AssistantSettings>) => axiosInstance.put<{ settings: AssistantSettings }>('/assistant/admin/settings', settings),
  setPlan: (memberId: string, plan: AssistantPlan) =>
    axiosInstance.put<{ member: { _id: string; plan: AssistantPlan; expiresAt: string | null } }>(`/assistant/admin/members/${encodeURIComponent(memberId)}`, { plan }),
};

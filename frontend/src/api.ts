import { Platform } from "react-native";
import { storage } from "@/src/utils/storage";
const DEFAULT_BACKEND_URL = "https://kaamwala.biharigram.in";
const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || DEFAULT_BACKEND_URL).replace(/\/$/, "");
export const API = `${BASE}/api`;
let sessionToken: string | null = null;
let sessionUserId: string | null = null;
export function setSessionToken(token: string | null, userId: string | null = null) {
  sessionToken = token;
  sessionUserId = token ? userId : null;
  if (token && userId) void syncOfflineQueue();
}
export function authHeaders(): Record<string, string> { return sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}; }
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

const REQUEST_TIMEOUT_MS = 12_000;
const UPLOAD_TIMEOUT_MS = 45_000;
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const RETRYABLE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const OFFLINE_QUEUE_KEY = "kaamwala.offlineQueue.v1";
const API_CACHE_PREFIX = "kaamwala.apiCache.v1:";
const API_CACHE_INDEX_KEY = "kaamwala.apiCacheIndex.v1";
const MAX_API_CACHE_ENTRIES = 50;

type QueuedRequest = { id: string; path: string; method: string; body: string; createdAt: number };
export type OfflineStatus = { online: boolean | null; pending: number; syncing: boolean };
let offlineStatus: OfflineStatus = { online: null, pending: 0, syncing: false };
const offlineListeners = new Set<(status: OfflineStatus) => void>();
let syncPromise: Promise<void> | null = null;

function publishOfflineStatus(next: Partial<OfflineStatus>) {
  offlineStatus = { ...offlineStatus, ...next };
  offlineListeners.forEach((listener) => listener(offlineStatus));
}

export function getOfflineStatus() { return offlineStatus; }
export function subscribeOfflineStatus(listener: (status: OfflineStatus) => void) {
  offlineListeners.add(listener);
  return () => offlineListeners.delete(listener);
}

function makeId() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function tokenScope() {
  if (!sessionToken) return "public";
  let hash = 2166136261;
  for (let i = 0; i < sessionToken.length; i += 1) hash = Math.imul(hash ^ sessionToken.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

const cacheKey = (path: string) => `${API_CACHE_PREFIX}${tokenScope()}:${path}`;

/** Remove locally retained user data after the server confirms account deletion. */
export async function clearDeletedAccountData(userId: string) {
  const queueKey = `${OFFLINE_QUEUE_KEY}:${userId}`;
  const prefix = `${API_CACHE_PREFIX}${tokenScope()}:`;
  const raw = await storage.getItem(API_CACHE_INDEX_KEY, "[]");
  let index: string[] = [];
  try {
    const parsed = JSON.parse(typeof raw === "string" ? raw : "[]");
    if (Array.isArray(parsed)) index = parsed.filter((item) => typeof item === "string");
  } catch {}
  await Promise.all([queueKey, ...index.filter((key) => key.startsWith(prefix))].map((key) => storage.removeItem(key)));
  await storage.setItem(API_CACHE_INDEX_KEY, JSON.stringify(index.filter((key) => !key.startsWith(prefix))));
  if (sessionUserId === userId) publishOfflineStatus({ pending: 0 });
}

async function cacheResponse(path: string, result: unknown) {
  const key = cacheKey(path);
  await storage.setItem(key, JSON.stringify(result));
  const raw = await storage.getItem(API_CACHE_INDEX_KEY, "[]");
  let index: string[] = [];
  try {
    const parsed = JSON.parse(typeof raw === "string" ? raw : "[]");
    if (Array.isArray(parsed)) index = parsed.filter((item) => typeof item === "string");
  } catch {}
  const next = [...index.filter((item) => item !== key), key];
  const expired = next.slice(0, Math.max(0, next.length - MAX_API_CACHE_ENTRIES));
  await Promise.all(expired.map((item) => storage.removeItem(item)));
  await storage.setItem(API_CACHE_INDEX_KEY, JSON.stringify(next.slice(-MAX_API_CACHE_ENTRIES)));
}

async function readQueue(): Promise<QueuedRequest[]> {
  const raw = await storage.getItem(`${OFFLINE_QUEUE_KEY}:${sessionUserId || "signed-out"}`, "[]");
  try {
    const parsed = JSON.parse(typeof raw === "string" ? raw : "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === "string" && typeof item.path === "string" && typeof item.body === "string") : [];
  } catch { return []; }
}

async function writeQueue(queue: QueuedRequest[]) {
  publishOfflineStatus({ pending: queue.length });
  return storage.setItem(`${OFFLINE_QUEUE_KEY}:${sessionUserId || "signed-out"}`, JSON.stringify(queue));
}

function queueable(method: string, path: string, body: string) {
  if (!sessionToken) return false;
  const safeCreate = ["/posts", "/bids", "/messages", "/services"].includes(path) && method === "POST";
  const safeProfileEdit = /^\/users\/[^/]+$/.test(path) && method === "PATCH";
  if (!safeCreate && !safeProfileEdit) return false;
  try {
    const payload = JSON.parse(body || "{}");
    // Images must be uploaded while online; never queue a request with an
    // unuploaded local URI or a dependency on a separate upload operation.
    if ((path === "/posts" || path === "/services") && payload.photos?.length) return false;
    if (path === "/messages" && payload.image_url) return false;
    return true;
  } catch { return false; }
}

async function enqueue(path: string, method: string, body: string) {
  const queue = await readQueue();
  const id = makeId();
  queue.push({ id, path, method, body, createdAt: Date.now() });
  if (!await writeQueue(queue)) throw new ApiError("Offline save nahi ho paya. Storage space check karke dobara try karein.", 507);
  return { offline_queued: true, queue_id: id };
}

async function mergePendingWrites(path: string, result: any) {
  const queue = await readQueue();
  if (!queue.length) return result;
  const pending = queue.map((item) => ({ ...item, payload: JSON.parse(item.body || "{}") }));
  const userPath = path.match(/^\/users\/([^/?]+)$/);
  if (userPath && result && typeof result === "object") {
    return pending.filter((item) => item.method === "PATCH" && item.path === path)
      .reduce((user, item) => ({ ...user, ...item.payload }), result);
  }
  const listMatch = path.match(/^\/users\/([^/?]+)\/(posts|bids)$/);
  if (listMatch && Array.isArray(result)) {
    const [, userId, kind] = listMatch;
    const endpoint = kind === "posts" ? "/posts" : "/bids";
    const field = kind === "posts" ? "user_id" : "worker_id";
    const additions = pending.filter((item) => item.method === "POST" && item.path === endpoint && item.payload[field] === userId)
      .map((item) => ({ ...item.payload, id: item.payload.id || item.id, status: "pending_sync", created_at: new Date(item.createdAt).toISOString(), ...(kind === "posts" ? { user_name: "You", category_name: item.payload.category_id, bids_count: 0 } : { worker_name: "You" }) }));
    return [...additions, ...result.filter((row: any) => !additions.some((item) => item.id === row.id))];
  }
  if (path.startsWith("/posts") && Array.isArray(result)) {
    const additions = pending.filter((item) => item.method === "POST" && item.path === "/posts")
      .map((item) => ({ ...item.payload, id: item.payload.id || item.id, user_name: "You", category_name: item.payload.category_id, bids_count: 0, status: "pending_sync", created_at: new Date(item.createdAt).toISOString() }));
    return [...additions, ...result.filter((row: any) => !additions.some((item) => item.id === row.id))];
  }
  if (path.startsWith("/messages?") && Array.isArray(result)) {
    const query = new URLSearchParams(path.slice(path.indexOf("?") + 1));
    const postId = query.get("post_id");
    const fromId = query.get("user_a");
    const toId = query.get("user_b");
    const additions = pending.filter((item) => item.method === "POST" && item.path === "/messages" && item.payload.post_id === postId && item.payload.from_user_id === fromId && item.payload.to_user_id === toId)
      .map((item) => ({ ...item.payload, id: item.payload.id || item.id, from_name: "You", created_at: new Date(item.createdAt).toISOString(), pending_sync: true }));
    return [...result, ...additions.filter((item) => !result.some((row: any) => row.id === item.id))];
  }
  if (path.startsWith("/services") && Array.isArray(result)) {
    const mine = new URLSearchParams(path.split("?")[1] || "").get("mine") === "true";
    const additions = pending.filter((item) => item.method === "POST" && item.path === "/services" && mine)
      .map((item) => ({ ...item.payload, id: item.payload.id || item.id, user_name: "You", category_name: item.payload.category_id, pending_sync: true }));
    return [...additions, ...result.filter((row: any) => !additions.some((item) => item.id === row.id))];
  }
  return result;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function networkMessage(error: unknown) {
  if (error instanceof ApiError) return error.message;
  const message = error instanceof Error ? error.message : "";
  if (/network request failed|failed to fetch|load failed|internet/i.test(message)) {
    return "Internet ya server connection nahi mil raha. Network check karke dobara try karein.";
  }
  return message || "KaamWala server se connect nahi ho paya. Dobara try karein.";
}

async function fetchWithTimeout(url: string, opts: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") {
      throw new ApiError("Network slow hai. Dobara try karein.", 408);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function isRetryableRequest(opts: RequestInit) {
  const method = (opts.method || "GET").toUpperCase();
  return RETRYABLE_METHODS.has(method);
}

function requireBackend() {
  if (!BASE) {
    throw new Error("App backend is not configured. Set EXPO_PUBLIC_BACKEND_URL.");
  }
}

async function req(path: string, opts: RequestInit = {}, internal: { allowQueue?: boolean; bypassCache?: boolean } = {}) {
  requireBackend();
  const method = (opts.method || "GET").toUpperCase();
  const isRead = RETRYABLE_METHODS.has(method);
  const requestOpts = {
    ...opts,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(opts.headers || {}) },
  };
  if (offlineStatus.online === false) {
    if (isRead) {
      const cached = await storage.getItem(cacheKey(path), "");
      if (typeof cached === "string" && cached) {
        try { return mergePendingWrites(path, JSON.parse(cached)); } catch {}
      }
      const localOnly = await mergePendingWrites(path, []);
      if (Array.isArray(localOnly) && localOnly.length > 0) return localOnly;
    }
    if (internal.allowQueue !== false && queueable(method, path, String(opts.body || ""))) {
      return enqueue(path, method, String(opts.body || ""));
    }
  }
  let res: Response | null = null;
  let lastError: unknown = null;
  const attempts = isRetryableRequest(requestOpts) ? 2 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      res = await fetchWithTimeout(`${API}${path}`, requestOpts);
      if (!RETRYABLE_STATUS.has(res.status) || attempt === attempts - 1) break;
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) {
        const failure = new ApiError(networkMessage(error), error instanceof ApiError ? error.status : 0);
        if (failure.status === 0 || failure.status === 408) publishOfflineStatus({ online: false });
        if (isRead && (failure.status === 0 || failure.status === 408)) {
          const cached = await storage.getItem(cacheKey(path), "");
          if (typeof cached === "string" && cached) {
            try { return mergePendingWrites(path, JSON.parse(cached)); } catch {}
          }
          const localOnly = await mergePendingWrites(path, []);
          if (Array.isArray(localOnly) && localOnly.length > 0) return localOnly;
        }
        if (internal.allowQueue !== false && queueable(method, path, String(opts.body || ""))) {
          return enqueue(path, method, String(opts.body || ""));
        }
        throw failure;
      }
    }
    await sleep(450 * (attempt + 1));
  }
  if (!res) throw new ApiError(networkMessage(lastError), 0);
  if (!res.ok) {
    const txt = await res.text();
    if ([408, 502, 503, 504].includes(res.status)) {
      publishOfflineStatus({ online: false });
      if (isRead) {
        const cached = await storage.getItem(cacheKey(path), "");
        if (typeof cached === "string" && cached) {
          try { return mergePendingWrites(path, JSON.parse(cached)); } catch {}
        }
        const localOnly = await mergePendingWrites(path, []);
        if (Array.isArray(localOnly) && localOnly.length > 0) return localOnly;
      }
      if (internal.allowQueue !== false && queueable(method, path, String(opts.body || ""))) {
        return enqueue(path, method, String(opts.body || ""));
      }
    }
    let message = txt || `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(txt);
      if (typeof parsed.detail === "string") message = parsed.detail;
      else if (Array.isArray(parsed.detail)) {
        message = parsed.detail.map((item: { msg?: string }) => item.msg).filter(Boolean).join(". ") || message;
      }
    } catch {}
    if (res.status >= 500) message = "Server abhi response nahi de raha. Thodi der baad dobara try karein.";
    throw new ApiError(message, res.status);
  }
  const t = await res.text();
  const result = t ? JSON.parse(t) : null;
  publishOfflineStatus({ online: true });
  if (isRead && !internal.bypassCache) {
    await cacheResponse(path, result);
  }
  return isRead ? mergePendingWrites(path, result) : result;
}

export async function refreshOfflineQueueCount() {
  const queue = await readQueue();
  publishOfflineStatus({ pending: queue.length });
}

export function syncOfflineQueue() {
  if (syncPromise) return syncPromise;
  syncPromise = (async () => {
    try {
      const response = await fetchWithTimeout(`${API}/categories`, { headers: authHeaders() }, 5_000);
      if (!response.ok) { publishOfflineStatus({ online: false }); return; }
      publishOfflineStatus({ online: true });
      const queue = await readQueue();
      publishOfflineStatus({ pending: queue.length });
      if (!queue.length || !sessionToken) return;
      publishOfflineStatus({ syncing: true });
      const remaining = [...queue];
      while (remaining.length) {
        const item = remaining[0];
        await req(item.path, { method: item.method, body: item.body }, { allowQueue: false, bypassCache: true });
        remaining.shift();
        await writeQueue(remaining);
      }
    } catch (error) {
      const requestFailed = error instanceof ApiError && (error.status === 0 || error.status === 408);
      publishOfflineStatus({ online: requestFailed ? false : offlineStatus.online });
    } finally {
      publishOfflineStatus({ syncing: false });
      syncPromise = null;
    }
  })();
  return syncPromise;
}

export function createClientId() { return makeId(); }

export const api = {
  listConversations: () => req("/conversations"),
  listServices: (mine = false) => req(`/services?mine=${mine}`),
  createService: (data: any) => req("/services", {method: "POST", body: JSON.stringify({ ...data, id: data.id || makeId() })}),
  deleteService: (id: string) => req(`/services/${id}`, {method: "DELETE"}),
  login: (name: string, phone: string, role: "customer" | "worker", password: string, register = false) =>
    req(register ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify({ name, phone, role, password }) }),
  logout: () => req("/auth/logout", { method: "POST" }),
  recover: (phone: string, recovery_code: string, new_password: string) => req("/auth/recover", { method: "POST", body: JSON.stringify({ phone, recovery_code, new_password }) }),
  deleteAccount: async (id: string, password: string) => {
    const result = await req(`/users/${id}`, { method: "DELETE", body: JSON.stringify({ password }) });
    await clearDeletedAccountData(id);
    return result;
  },
  getUser: (id: string) => req(`/users/${id}`),
  updateUser: (id: string, data: any) =>
    req(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  getCategories: () => req("/categories"),
  listPosts: (city?: string, category_id?: string) => {
    const q = new URLSearchParams();
    if (city) q.append("city", city);
    if (category_id) q.append("category_id", category_id);
    const s = q.toString();
    return req(`/posts${s ? `?${s}` : ""}`);
  },
  getPost: (id: string) => req(`/posts/${id}`),
  createPost: (data: any) =>
    req("/posts", { method: "POST", body: JSON.stringify({ ...data, id: data.id || makeId() }) }),
  userPosts: (id: string) => req(`/users/${id}/posts`),
  userBids: (id: string) => req(`/users/${id}/bids`),
  postBids: (id: string) => req(`/posts/${id}/bids`),
  createBid: (data: any) =>
    req("/bids", { method: "POST", body: JSON.stringify({ ...data, id: data.id || makeId() }) }),
  acceptBid: (id: string, customerId: string) =>
    req(`/bids/${id}/accept?customer_id=${customerId}`, { method: "POST" }),
  completePost: (id: string, customerId: string) =>
    req(`/posts/${id}/complete?customer_id=${encodeURIComponent(customerId)}`, { method: "POST" }),
  updateJobStatus: (id: string, actor_id: string, status: string, reason?: string) =>
    req(`/posts/${id}/status`, { method: "POST", body: JSON.stringify({ actor_id, status, reason }) }),
  sendMessage: (data: any) =>
    req("/messages", { method: "POST", body: JSON.stringify({ ...data, id: data.id || makeId() }) }),
  listMessages: (post_id: string, user_a: string, user_b: string) =>
    req(`/messages?post_id=${post_id}&user_a=${user_a}&user_b=${user_b}`),
  seed: () => req("/seed", { method: "POST" }),

  // Reviews
  createReview: (data: any) =>
    req("/reviews", { method: "POST", body: JSON.stringify(data) }),
  userReviews: (id: string) => req(`/users/${id}/reviews`),

  // Portfolio
  addPortfolio: (userId: string, url: string) =>
    req(`/users/${userId}/portfolio`, { method: "POST", body: JSON.stringify({ url }) }),
  removePortfolio: (userId: string, url: string) =>
    req(`/users/${userId}/portfolio?url=${encodeURIComponent(url)}`, { method: "DELETE" }),

  // Premium
  upgradePremium: (userId: string, months: number) =>
    req(`/users/${userId}/premium`, { method: "POST", body: JSON.stringify({ months }) }),
  cancelPremium: (userId: string) =>
    req(`/users/${userId}/premium`, { method: "DELETE" }),

  // Verification
  submitVerification: (userId: string, doc_url: string) =>
    req(`/users/${userId}/verify`, { method: "POST", body: JSON.stringify({ doc_url }) }),
  approveVerification: (userId: string, adminId?: string) =>
    req(`/users/${userId}/verify/approve${adminId ? `?admin_id=${adminId}` : ""}`, { method: "POST" }),
  rejectVerification: (userId: string, adminId: string) =>
    req(`/users/${userId}/verify/reject?admin_id=${adminId}`, { method: "POST" }),
  listPendingVerifications: (adminId: string) =>
    req(`/admin/verifications?admin_id=${adminId}&status=pending`),
  addFavorite: (userId: string, worker_id: string) =>
    req(`/users/${userId}/favorites`, { method: "POST", body: JSON.stringify({ worker_id }) }),
  removeFavorite: (userId: string, workerId: string) =>
    req(`/users/${userId}/favorites/${workerId}`, { method: "DELETE" }),
  reportUser: (data: any) =>
    req("/reports", { method: "POST", body: JSON.stringify(data) }),
  listBlocks: (id: string) => req(`/users/${id}/blocks`),
  blockUser: (id: string, peer: string) => req(`/users/${id}/blocks/${peer}`, {method: "PUT"}),
  unblockUser: (id: string, peer: string) => req(`/users/${id}/blocks/${peer}`, {method: "DELETE"}),
  listReports: (id: string) => req(`/admin/reports?admin_id=${id}`),
  reviewReport: (id: string, report: string, action: string, note: string) => req(`/admin/reports/${report}/decision?admin_id=${id}`, {method: "POST", body: JSON.stringify({action, note})}),
};

export function fileUrl(path: string) {
  // returned url from server is /api/files/<path>
  if (!path) return "";
  if (path.startsWith("http")) return path;
  if (path.startsWith("/api/")) return `${BASE}${path}`;
  return `${API}/files/${path}`;
}

export async function uploadImage(userId: string, uri: string) {
  requireBackend();
  const form = new FormData();
  const name = uri.split("/").pop() || `img_${Date.now()}.jpg`;
  const ext = name.split(".").pop()?.toLowerCase() || "jpg";
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  // native shape
  if (Platform.OS === "web") {
    const image = await fetch(uri);
    form.append("file", await image.blob(), name);
  } else {
    form.append("file", { uri, name, type } as any);
  }
  const res = await fetchWithTimeout(`${API}/upload?user_id=${userId}`, {
    method: "POST",
    body: form,
    headers: authHeaders(),
    // Do NOT set Content-Type — the runtime sets multipart boundary
  }, UPLOAD_TIMEOUT_MS);
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ path: string; url: string }>;
}

import { Platform } from "react-native";
const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "");
export const API = `${BASE}/api`;
let sessionToken: string | null = null;
export function setSessionToken(token: string | null) { sessionToken = token; }
export function authHeaders(): Record<string, string> { return sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}; }
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function requireBackend() {
  if (!BASE) {
    throw new Error("App backend is not configured. Set EXPO_PUBLIC_BACKEND_URL.");
  }
}

async function req(path: string, opts: RequestInit = {}) {
  requireBackend();
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const txt = await res.text();
    let message = txt || `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(txt);
      if (typeof parsed.detail === "string") message = parsed.detail;
      else if (Array.isArray(parsed.detail)) {
        message = parsed.detail.map((item: { msg?: string }) => item.msg).filter(Boolean).join(". ") || message;
      }
    } catch {}
    throw new ApiError(message, res.status);
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}

export const api = {
  listConversations: () => req("/conversations"),
  listServices: (mine = false) => req(`/services?mine=${mine}`),
  createService: (data: any) => req("/services", {method: "POST", body: JSON.stringify(data)}),
  deleteService: (id: string) => req(`/services/${id}`, {method: "DELETE"}),
  login: (name: string, phone: string, role: "customer" | "worker", password: string, register = false) =>
    req(register ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify({ name, phone, role, password }) }),
  logout: () => req("/auth/logout", { method: "POST" }),
  recover: (phone: string, recovery_code: string, new_password: string) => req("/auth/recover", { method: "POST", body: JSON.stringify({ phone, recovery_code, new_password }) }),
  deleteAccount: (id: string, password: string) => req(`/users/${id}`, { method: "DELETE", body: JSON.stringify({ password }) }),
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
    req("/posts", { method: "POST", body: JSON.stringify(data) }),
  userPosts: (id: string) => req(`/users/${id}/posts`),
  userBids: (id: string) => req(`/users/${id}/bids`),
  postBids: (id: string) => req(`/posts/${id}/bids`),
  createBid: (data: any) =>
    req("/bids", { method: "POST", body: JSON.stringify(data) }),
  acceptBid: (id: string, customerId: string) =>
    req(`/bids/${id}/accept?customer_id=${customerId}`, { method: "POST" }),
  completePost: (id: string, customerId: string) =>
    req(`/posts/${id}/complete?customer_id=${encodeURIComponent(customerId)}`, { method: "POST" }),
  updateJobStatus: (id: string, actor_id: string, status: string, reason?: string) =>
    req(`/posts/${id}/status`, { method: "POST", body: JSON.stringify({ actor_id, status, reason }) }),
  sendMessage: (data: any) =>
    req("/messages", { method: "POST", body: JSON.stringify(data) }),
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
  const res = await fetch(`${API}/upload?user_id=${userId}`, {
    method: "POST",
    body: form,
    headers: authHeaders(),
    // Do NOT set Content-Type — the runtime sets multipart boundary
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<{ path: string; url: string }>;
}

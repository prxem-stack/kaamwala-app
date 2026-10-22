import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, ApiError, setSessionToken } from "./api";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export type User = {
  id: string;
  name: string;
  phone: string;
  role: "customer" | "worker";
  city?: string;
  services?: string[];
  experience_years?: number;
  bio?: string;
  avatar_url?: string;
  portfolio?: string[];
  is_premium?: boolean;
  premium_until?: string;
  verification_status?: "none" | "pending" | "verified" | "rejected";
  verification_docs?: string[];
  is_admin?: boolean;
  rating?: number;
  reviews_count?: number;
  is_available?: boolean;
  work_radius_km?: number;
  daily_rate?: number;
  available_days?: string[];
  work_start_time?: string;
  work_end_time?: string;
  saved_addresses?: any[];
  favorite_workers?: string[];
  lead_credits?: number;
  total_earnings?: number;
  jobs_completed?: number;
};

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (name: string, phone: string, role: "customer" | "worker", password: string, register?: boolean) => Promise<string | undefined>;
  recover: (phone: string, code: string, password: string) => Promise<string | undefined>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateLocalUser: (updates: Partial<User>) => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

const STORAGE_KEY = "kaamwala_user";
const TOKEN_KEY = "kaamwala_session_v1";
const tokenStorage = {
  get: () => Platform.OS === "web" ? AsyncStorage.getItem(TOKEN_KEY) : SecureStore.getItemAsync(TOKEN_KEY),
  set: (token: string) => Platform.OS === "web" ? AsyncStorage.setItem(TOKEN_KEY, token) : SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => Platform.OS === "web" ? AsyncStorage.removeItem(TOKEN_KEY) : SecureStore.deleteItemAsync(TOKEN_KEY),
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        // SecureStore can occasionally stall on a device after restore/OS
        // migration. Bound startup reads so the router never sits on a
        // permanent splash spinner; retain the cached profile if available.
        const withTimeout = <T,>(promise: Promise<T>, fallback: T, ms = 5_000) =>
          Promise.race<T>([
            promise,
            new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
          ]);
        const raw = await withTimeout(AsyncStorage.getItem(STORAGE_KEY), null);
        const token = await withTimeout(tokenStorage.get(), null);
        if (raw && token) {
          const saved = JSON.parse(raw);
          setSessionToken(token, saved.id);
          try { setUser(await api.getUser(saved.id)); } catch (error) {
            if (error instanceof ApiError && [401, 404].includes(error.status)) {
              await tokenStorage.clear();
              await AsyncStorage.removeItem(STORAGE_KEY);
              setSessionToken(null);
            } else {
              // Network outages should not block opening the app. Keep the
              // user's last cached profile and allow screens to retry APIs.
              setUser(saved);
            }
          }
        } else if (raw) {
          // A timed-out/unavailable secure token read should not erase user
          // data. The user can still enter the app and sign in again if needed.
          const saved = JSON.parse(raw);
          setUser(saved);
        }
      } catch (error) {
        console.warn("[KaamWalaAuth] Session restore skipped", error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const acceptSession = async (result: { user: User; access_token: string; recovery_code?: string }) => {
    await tokenStorage.set(result.access_token);
    setSessionToken(result.access_token, result.user.id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(result.user));
    setUser(result.user);
    return result.recovery_code;
  };

  const login = async (name: string, phone: string, role: "customer" | "worker", password: string, register = false) =>
    acceptSession(await api.login(name, phone, role, password, register));

  const recover = async (phone: string, code: string, password: string) =>
    acceptSession(await api.recover(phone, code, password));

  const logout = async () => {
    try { await api.logout(); } catch {} finally {
      await tokenStorage.clear();
      await AsyncStorage.removeItem(STORAGE_KEY);
      setSessionToken(null);
      setUser(null);
    }
  };

  const refresh = async () => {
    if (!user?.id) return;
    const u = await api.getUser(user.id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(u));
    setUser(u);
  };

  const updateLocalUser = async (updates: Partial<User>) => {
    if (!user) return;
    const next = { ...user, ...updates };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setUser(next);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, recover, logout, refresh, updateLocalUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

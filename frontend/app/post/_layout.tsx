import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/src/auth";

export default function PostLayout() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Redirect href="/onboarding" />;
  if (user.role === "worker") return <Redirect href="/(tabs)" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}

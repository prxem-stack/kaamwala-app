import { GlassBackdrop } from "@/src/components/Glass";
import { useState } from "react";
import { Text, TextInput, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors, radius, spacing } from "@/src/theme";

export default function DeleteAccount() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!user) return <Redirect href="/onboarding" />;
  const remove = async () => {
    if (confirmation !== "DELETE" || !password) return;
    setBusy(true); setError("");
    try { await api.deleteAccount(user.id, password); setPassword(""); await logout(); router.replace("/onboarding"); }
    catch (e: any) { setError(e.message || "Deletion failed. Try again."); }
    finally { setBusy(false); }
  };
  const input = {color: colors.onSurface, backgroundColor: colors.surfaceSecondary, padding: 16, borderRadius: radius.md, marginVertical: 12};
  return <SafeAreaView style={{flex: 1, backgroundColor: colors.surface}}><GlassBackdrop /><ScrollView contentContainerStyle={{padding: spacing.xl, gap: 14}} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.back()} disabled={busy}><Text style={{color: colors.brand}}>‹ Back</Text></Pressable>
    <Text style={{color: colors.onSurface, fontSize: 28, fontWeight: "800"}}>Delete account</Text>
    <Text style={{color: colors.onSurfaceMuted, lineHeight: 24}}>Yeh permanent hai. Aapki profile, photos, jobs, bids, messages aur reviews delete honge. Ongoing job assignment cancel ho sakta hai. Account wapas nahi milega.</Text>
    <Text style={{color: colors.onSurface}}>Apna password daalein</Text>
    <TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" maxLength={128} style={input} editable={!busy} testID="delete-password" />
    <Text style={{color: colors.onSurface}}>Confirm karne ke liye DELETE likhein</Text>
    <TextInput value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" style={input} editable={!busy} testID="delete-confirmation" />
    {!!error && <Text style={{color: colors.error}}>{error}</Text>}
    <Pressable onPress={remove} disabled={busy || confirmation !== "DELETE" || !password} style={{padding: 18, borderRadius: radius.md, backgroundColor: colors.error, opacity: confirmation === "DELETE" && password ? 1 : .45}} testID="delete-submit">
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={{color: "#fff", textAlign: "center", fontWeight: "700"}}>Permanently delete my account</Text>}
    </Pressable>
  </ScrollView></SafeAreaView>;
}

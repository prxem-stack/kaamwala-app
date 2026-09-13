import { GlassBackdrop } from "@/src/components/Glass";
import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";
import { colors, spacing, radius, shadow } from "@/src/theme";

export default function Onboarding() {
  const router = useRouter();
  const { login, recover } = useAuth();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"register" | "login" | "recover">("register");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [recoveryCode, setRecoveryCode] = useState<string | undefined>();
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"customer" | "worker" | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const onLogin = async () => {
    setErr("");
    if (mode === "register" && !role) return setErr("Please choose Customer or Worker profile");
    if (mode === "register" && !name.trim()) return setErr("Please enter your name");
    if (!/^\d{10}$/.test(phone)) return setErr("Enter valid 10-digit phone");
    if (password.length < (mode === "login" ? 1 : 12)) return setErr("Password must have at least 12 characters");
    setLoading(true);
    try {
      const code = mode === "recover" ? await recover(phone, recoveryInput.trim(), password) : await login(name.trim(), phone, role || "customer", password, mode === "register");
      setPassword("");
      setRecoveryInput("");
      if (code) setRecoveryCode(code);
      else router.replace("/(tabs)");
    } catch (e: any) {
      setErr(e?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  if (recoveryCode) return <SafeAreaView style={{ flex: 1, backgroundColor: "transparent", padding: spacing.xl }}><GlassBackdrop /><Text style={styles.appName}>Recovery code save karein</Text><Text style={[styles.tagline, { marginVertical: 24 }]}>Password bhoolne par yeh code se account wapas milega. Isse safe jagah likh lein aur kisi ko share na karein. Yeh code dobara nahi dikhega.</Text><Text selectable style={[styles.input, { color: colors.brand }]} testID="recovery-code">{recoveryCode}</Text><Pressable style={[styles.cta, { marginTop: 24 }]} onPress={() => { setRecoveryCode(undefined); router.replace("/(tabs)"); }}><Text style={styles.ctaText}>Code save kar liya · Continue</Text></Pressable></SafeAreaView>;

  return (
    <LinearGradient colors={[colors.surfaceSecondary, colors.surface]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}><GlassBackdrop />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.logoWrap}>
              <View style={styles.logoCircle} testID="app-logo">
                <Ionicons name="hammer" size={40} color={colors.onBrand} />
              </View>
              <Text style={styles.appName}>KaamWala</Text>
              <Text style={styles.tagline}>Har kaam ka, bharosemand saathi.</Text>
            </View>

            <View style={styles.form}>
              <View style={{ flexDirection: "row", gap: 16, marginBottom: 24 }}>{(["register", "login"] as const).map(value => <Pressable key={value} onPress={() => { setMode(value); setErr(""); }}><Text style={{ color: mode === value ? colors.brand : colors.onSurfaceMuted }}>{value === "register" ? "Naya account" : "Login"}</Text></Pressable>)}</View>
              {mode === "register" && <>
              <Text style={styles.roleTitle}>Choose your profile</Text>
              <Text style={styles.roleHint}>Aap KaamWala ko kaise use karna chahte hain?</Text>
              <View style={styles.roleRow}>
                <Pressable testID="role-customer" onPress={() => setRole("customer")} style={[styles.roleCard, role === "customer" && styles.roleCardActive]}>
                  <View style={[styles.roleIcon, role === "customer" && styles.roleIconActive]}>
                    <Ionicons name="person" size={23} color={role === "customer" ? colors.onBrand : colors.brand} />
                  </View>
                  <Text style={[styles.roleName, role === "customer" && styles.roleNameActive]}>Customer</Text>
                  <Text style={styles.roleDesc}>Mujhe kaam karwana hai</Text>
                  {role === "customer" && <Ionicons name="checkmark-circle" size={20} color={colors.brand} style={styles.roleCheck} />}
                </Pressable>
                <Pressable testID="role-worker" onPress={() => setRole("worker")} style={[styles.roleCard, role === "worker" && styles.roleCardActive]}>
                  <View style={[styles.roleIcon, role === "worker" && styles.roleIconActive]}>
                    <Ionicons name="hammer" size={23} color={role === "worker" ? colors.onBrand : colors.brand} />
                  </View>
                  <Text style={[styles.roleName, role === "worker" && styles.roleNameActive]}>Worker</Text>
                  <Text style={styles.roleDesc}>Mujhe kaam karna hai</Text>
                  {role === "worker" && <Ionicons name="checkmark-circle" size={20} color={colors.brand} style={styles.roleCheck} />}
                </Pressable>
              </View>

              <Text style={styles.label}>Your Name</Text>
              <TextInput
                testID="input-name"
                value={name}
                onChangeText={setName}
                placeholder="e.g. Rohit Sharma"
                placeholderTextColor={colors.onSurfaceMuted}
                style={styles.input}
                autoCapitalize="words"
              />

              </>}
              <Text style={[styles.label, { marginTop: spacing.lg }]}>Phone Number</Text>
              <View style={styles.phoneRow}>
                <Text style={styles.phonePrefix}>+91</Text>
                <TextInput
                  testID="input-phone"
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/\D/g, "").slice(0, 10))}
                  placeholder="9123456789"
                  placeholderTextColor={colors.onSurfaceMuted}
                  style={[styles.input, { flex: 1, marginLeft: spacing.sm }]}
                  keyboardType="number-pad"
                />
              </View>

              {mode === "recover" && <><Text style={[styles.label, { marginTop: 20 }]}>Recovery code</Text><TextInput value={recoveryInput} onChangeText={setRecoveryInput} autoCapitalize="none" style={styles.input} /></>}
              <Text style={[styles.label, { marginTop: 20 }]}>{mode === "recover" ? "Naya password" : "Password"}</Text>
              <TextInput testID="input-password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={128} placeholder="12 ya zyada characters" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
              {mode === "login" && <Pressable onPress={() => setMode("recover")}><Text style={{ color: colors.brand, marginTop: 16 }}>Password bhool gaye?</Text></Pressable>}
              {err ? <Text style={styles.err} testID="login-error">{err}</Text> : null}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              testID="btn-login"
              onPress={onLogin}
              disabled={loading}
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
            >
              {loading ? (
                <ActivityIndicator color={colors.onBrand} />
              ) : (
                <Text style={styles.ctaText}>{mode === "register" ? "Account banayein" : mode === "recover" ? "Password reset karein" : "Login"}</Text>
              )}
            </Pressable>
            <Text style={styles.foot}>By continuing you agree to our <Text onPress={() => router.push("/legal?type=terms")} style={{color: colors.brand}}>Terms</Text> & <Text onPress={() => router.push("/legal?type=privacy")} style={{color: colors.brand}}>Privacy Policy</Text></Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: spacing.xl, paddingTop: spacing.xxxl },
  logoWrap: { alignItems: "center", marginBottom: spacing.xxl },
  logoCircle: {
    width: 84,
    height: 84,
    borderRadius: 20,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.fab,
  },
  appName: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.brand,
    marginTop: spacing.lg,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    color: colors.onSurfaceMuted,
    marginTop: spacing.xs,
  },
  form: {
    ...shadow.card,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.xl,
    borderRadius: radius.lg,
  },
  roleTitle: { fontSize: 17, fontWeight: "800", color: colors.onSurface },
  roleHint: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: 3, marginBottom: spacing.md },
  roleRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.xl },
  roleCard: { flex: 1, minHeight: 138, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: "transparent", position: "relative" },
  roleCardActive: { borderColor: colors.brand, backgroundColor: colors.brandTertiary },
  roleIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary, marginBottom: spacing.sm },
  roleIconActive: { backgroundColor: colors.brand },
  roleName: { fontSize: 13, fontWeight: "700", color: colors.onSurface, paddingRight: 10 },
  roleNameActive: { color: colors.brand },
  roleDesc: { fontSize: 11, color: colors.onSurfaceMuted, marginTop: 4, lineHeight: 15 },
  roleCheck: { position: "absolute", right: 8, top: 8 },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.onSurface,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: "transparent",
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  phoneRow: { flexDirection: "row", alignItems: "center" },
  phonePrefix: {
    backgroundColor: "transparent",
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: "600",
    color: colors.onSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  err: { color: colors.error, marginTop: spacing.md, fontSize: 13 },
  footer: { padding: spacing.xl },
  cta: {
    backgroundColor: colors.brand,
    paddingVertical: 16,
    borderRadius: radius.md,
    alignItems: "center",
    ...shadow.fab,
  },
  ctaText: { color: colors.onBrand, fontSize: 16, fontWeight: "700" },
  foot: {
    textAlign: "center",
    fontSize: 11,
    color: colors.onSurfaceMuted,
    marginTop: spacing.md,
  },
});

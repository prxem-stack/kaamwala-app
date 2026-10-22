import { AdsPrivacy } from "@/src/components/AdsPrivacy";
import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { PrivateImage } from "@/src/components/PrivateImage";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Dimensions,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { api, uploadImage } from "@/src/api";
import { VerifiedTick } from "@/src/components/Badges";
import { colors, radius, shadow, spacing } from "@/src/theme";

const { width } = Dimensions.get("window");
const PHOTO_W = (width - spacing.xl * 2 - spacing.md * 2) / 3;

const SERVICE_OPTIONS = [
  "plumber", "electrician", "carpenter", "painter",
  "labour", "mechanic", "technician", "sign_board", "others",
];

export default function Profile() {
  const { user, logout, refresh } = useAuth();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [experience, setExperience] = useState(user?.experience_years?.toString() || "");
  const [services, setServices] = useState<string[]>(user?.services || []);
  const [available, setAvailable] = useState(user?.is_available ?? true);
  const [radiusKm, setRadiusKm] = useState(String(user?.work_radius_km || 10));
  const [dailyRate, setDailyRate] = useState(user?.daily_rate?.toString() || "");
  const [workStart, setWorkStart] = useState(user?.work_start_time || "09:00");
  const [workEnd, setWorkEnd] = useState(user?.work_end_time || "18:00");

  useEffect(() => {
    refresh().catch(() => {});
    if (user) api.userReviews(user.id).then(setReviews).catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setCity(user.city || "");
      setBio(user.bio || "");
      setExperience(user.experience_years?.toString() || "");
      setServices(user.services || []);
      setAvailable(user.is_available ?? true);
      setRadiusKm(String(user.work_radius_km || 10));
      setDailyRate(user.daily_rate?.toString() || "");
      setWorkStart(user.work_start_time || "09:00");
      setWorkEnd(user.work_end_time || "18:00");
      api.userReviews(user.id).then(setReviews).catch(() => {});
    }
  }, [user?.id]);

  const toggleService = (s: string) => {
    setServices((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const save = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await api.updateUser(user.id, {
        name, city, bio,
        experience_years: experience ? parseInt(experience, 10) : null,
        services,
        is_available: available,
        work_radius_km: Number(radiusKm) || 10,
        daily_rate: dailyRate ? Number(dailyRate) : null,
        work_start_time: workStart,
        work_end_time: workEnd,
      });
      await refresh();
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const pickAndUpload = async () => {
    if (!user) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Please allow photo access to upload portfolio.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      quality: 0.7,
      allowsEditing: false,
    });
    if (res.canceled || !res.assets?.[0]) return;
    setUploading(true);
    try {
      const up = await uploadImage(user.id, res.assets[0].uri);
      await api.addPortfolio(user.id, up.url);
      await refresh();
    } catch (e: any) {
      Alert.alert("Upload failed", e?.message || "Try again");
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async (url: string) => {
    if (!user) return;
    Alert.alert("Remove photo?", "This will delete from your portfolio.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove", style: "destructive",
        onPress: async () => {
          try { await api.removePortfolio(user.id, url); await refresh(); } catch {}
        },
      },
    ]);
  };

  const [verifying, setVerifying] = useState(false);

  const submitVerify = async () => {
    if (!user) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Please allow photo access to upload document.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      quality: 0.6,
      allowsEditing: false,
    });
    if (res.canceled || !res.assets?.[0]) return;
    setVerifying(true);
    try {
      const up = await uploadImage(user.id, res.assets[0].uri);
      await api.submitVerification(user.id, up.url);
      await refresh();
      Alert.alert(
        "Document submitted ✅",
        "Your document is now with our verification team. You'll get a blue tick once it's approved."
      );
    } catch (e: any) {
      Alert.alert("Upload failed", e?.message || "Try again");
    } finally {
      setVerifying(false);
    }
  };

  const onLogout = async () => {
    await logout();
    router.replace("/onboarding");
  };

  if (!user) return null;

  const isPremium = user.is_premium && user.premium_until && new Date(user.premium_until) > new Date();
  const isWorker = user.role === "worker";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top"]}><GlassBackdrop />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >
          <LinearGradient colors={[colors.brand, colors.brandSecondary]} style={styles.cover}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{user.name[0]?.toUpperCase()}</Text>
              </View>
              {isPremium && (
                <View style={styles.premBadge} testID="premium-badge">
                  <Ionicons name="star" size={12} color="#fff" />
                  <Text style={styles.premBadgeText}>PRO</Text>
                </View>
              )}
            </View>
          </LinearGradient>

          <View style={styles.headerInfo}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={styles.name} testID="profile-name">{user.name}</Text>
              {user.verification_status === "verified" && <VerifiedTick size={14} />}
            </View>
            <View style={[styles.roleBadge, isWorker ? styles.workerBadge : styles.customerBadge]} testID="profile-role">
              <Ionicons name={isWorker ? "hammer" : "person"} size={12} color={isWorker ? "#92400E" : colors.brand} />
              <Text style={[styles.roleBadgeText, isWorker ? { color: "#92400E" } : { color: colors.brand }]}>
                {isWorker ? "WORKER PROFILE" : "CUSTOMER PROFILE"}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="call-outline" size={13} color={colors.onSurfaceMuted} />
              <Text style={styles.meta}>+91 {user.phone}</Text>
            </View>
            {user.city ? (
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={13} color={colors.onSurfaceMuted} />
                <Text style={styles.meta}>{user.city}</Text>
              </View>
            ) : null}
            {isWorker && <View style={styles.metaRow}>
              <Ionicons name="star" size={13} color={colors.warning} />
              <Text style={styles.meta}>{user.rating?.toFixed(1) || "0.0"} ({user.reviews_count || 0} reviews)</Text>
            </View>}
          </View>

          {isWorker && <Pressable testID="membership-options" onPress={() => router.push('/premium')} style={[styles.verifyCard, {borderColor: colors.brand}]}><GlassSurface />
            <Text style={styles.verifyTitle}>Membership plans</Text>
            <Text style={styles.verifySub}>₹99 monthly · ₹599 yearly</Text>
            <Text style={{color: colors.brand, marginTop: 10}}>View options · Coming soon →</Text>
          </Pressable>}

          {/* Verification card */}
          {isWorker && <View style={styles.verifyCard}><GlassSurface />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: spacing.md }}>
              <View style={styles.verifyIcon}>
                <Ionicons
                  name={user.verification_status === "verified" ? "shield-checkmark" : "shield-outline"}
                  size={20}
                  color="#1D9BF0"
                />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.verifyTitle}>Verification</Text>
                  {user.verification_status === "verified" && <VerifiedTick size={12} />}
                </View>
                <Text style={styles.verifySub}>
                  {user.verification_status === "verified"
                    ? "You're verified. Blue tick shows on your bids."
                    : user.verification_status === "pending"
                    ? "Under review. This is quick in the demo."
                    : "Upload a skill certificate for review. Do not upload Aadhaar or other government IDs."}
                </Text>
              </View>
            </View>
            {user.verification_status !== "verified" && (
              <Pressable
                testID="btn-verify"
                onPress={submitVerify}
                disabled={verifying || user.verification_status === "pending"}
                style={[styles.verifyBtn, (verifying || user.verification_status === "pending") && { opacity: 0.7 }]}
              >
                {verifying ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : user.verification_status === "pending" ? (
                  <>
                    <ActivityIndicator size="small" color="#fff" />
                    <Text style={styles.verifyBtnText}>Under review...</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
                    <Text style={styles.verifyBtnText}>Upload Document</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>}

          {/* Portfolio */}
          {isWorker && <View style={styles.section}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.sectionTitle}>Work Availability</Text>
                <Text style={styles.hint}>{available ? "Customers can find you" : "You are hidden from new work"}</Text>
              </View>
              <Switch testID="toggle-worker-available" value={available} onValueChange={setAvailable} trackColor={{ true: colors.success }} />
            </View>
            <View style={styles.statsRow}>
              <View style={styles.statBox}><Text style={styles.statValue}>₹{user.total_earnings || 0}</Text><Text style={styles.statLabel}>Earnings</Text></View>
              <View style={styles.statBox}><Text style={styles.statValue}>{user.jobs_completed || 0}</Text><Text style={styles.statLabel}>Jobs Done</Text></View>
              <View style={styles.statBox}><Text style={styles.statValue}>{user.work_radius_km ?? 10} km</Text><Text style={styles.statLabel}>Work Radius</Text></View>
            </View>
            <Text style={styles.label}>Daily Rate (₹)</Text>
            <TextInput testID="input-daily-rate" value={dailyRate} onChangeText={(t) => setDailyRate(t.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="e.g. 700" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
            <Text style={styles.label}>Work Radius (km)</Text>
            <TextInput testID="input-work-radius" value={radiusKm} onChangeText={(t) => setRadiusKm(t.replace(/\D/g, ""))} keyboardType="number-pad" style={styles.input} />
            <Text style={styles.label}>Working Hours</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TextInput testID="input-work-start" value={workStart} onChangeText={setWorkStart} placeholder="09:00" style={[styles.input, { flex: 1 }]} />
              <TextInput testID="input-work-end" value={workEnd} onChangeText={setWorkEnd} placeholder="18:00" style={[styles.input, { flex: 1 }]} />
            </View>
            <Pressable testID="btn-save-availability" onPress={save} disabled={saving} style={styles.availabilitySave}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.verifyBtnText}>Save Availability</Text>}
            </Pressable>
          </View>}

          {isWorker && <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>My Portfolio</Text>
              <Pressable testID="btn-add-photo" onPress={pickAndUpload} disabled={uploading} style={styles.editBtn}>
                {uploading ? (
                  <ActivityIndicator size="small" color={colors.brand} />
                ) : (
                  <>
                    <Ionicons name="add" size={14} color={colors.brand} />
                    <Text style={styles.editText}>Add Photo</Text>
                  </>
                )}
              </Pressable>
            </View>
            {user.portfolio && user.portfolio.length > 0 ? (
              <View style={styles.photoGrid}>
                {user.portfolio.map((p, i) => (
                  <Pressable
                    key={p + i}
                    testID={`portfolio-photo-${i}`}
                    onLongPress={() => removePhoto(p)}
                    style={styles.photoTile}
                  >
                    <PrivateImage uri={p} style={styles.photo} contentFit="cover" />
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons name="images-outline" size={32} color={colors.onSurfaceMuted} />
                <Text style={styles.emptyText}>No photos yet. Add your best work!</Text>
              </View>
            )}
            <Text style={styles.hint}>Tip: long-press a photo to remove</Text>
          </View>}

          {/* Worker Profile */}
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{isWorker ? "Worker Details" : "Customer Details"}</Text>
              <Pressable
                testID="btn-edit-profile"
                onPress={() => (editing ? save() : setEditing(true))}
                style={styles.editBtn}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.brand} />
                ) : (
                  <Text style={styles.editText}>{editing ? "Save" : "Edit"}</Text>
                )}
              </Pressable>
            </View>

            <Text style={styles.label}>Name</Text>
            <TextInput testID="input-profile-name" value={name} editable={editing} onChangeText={setName} style={[styles.input, !editing && styles.disabled]} />
            <Text style={styles.label}>City</Text>
            <TextInput testID="input-city" value={city} editable={editing} onChangeText={setCity} placeholder="e.g. Rohtak" placeholderTextColor={colors.onSurfaceMuted} style={[styles.input, !editing && styles.disabled]} />
            {isWorker && <>
              <Text style={styles.label}>Experience (Years)</Text>
              <TextInput testID="input-experience" value={experience} editable={editing} onChangeText={setExperience} keyboardType="number-pad" placeholder="e.g. 5" placeholderTextColor={colors.onSurfaceMuted} style={[styles.input, !editing && styles.disabled]} />
            </>}
            <Text style={styles.label}>About</Text>
            <TextInput testID="input-bio" value={bio} editable={editing} onChangeText={setBio} multiline placeholder={isWorker ? "Tell customers about your work" : "Tell workers about yourself"} placeholderTextColor={colors.onSurfaceMuted} style={[styles.input, styles.textArea, !editing && styles.disabled]} />
            {isWorker && <>
              <Text style={styles.label}>Services I Offer</Text>
              <View style={styles.chipsWrap}>
              {SERVICE_OPTIONS.map((s) => {
                const active = services.includes(s);
                return (
                  <Pressable
                    key={s}
                    testID={`svc-${s}`}
                    disabled={!editing}
                    onPress={() => toggleService(s)}
                    style={[styles.chip, active && styles.chipActive, !editing && { opacity: active ? 1 : 0.6 }]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.replace("_", " ")}</Text>
                  </Pressable>
                );
              })}
              </View>
            </>}
          </View>

          {/* Reviews */}
          {isWorker && <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reviews ({reviews.length})</Text>
            {reviews.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="chatbubble-ellipses-outline" size={30} color={colors.onSurfaceMuted} />
                <Text style={styles.emptyText}>No reviews yet</Text>
              </View>
            ) : (
              reviews.slice(0, 5).map((r) => (
                <View key={r.id} style={styles.reviewCard} testID={`review-${r.id}`}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.reviewName}>{r.from_name}</Text>
                    <View style={{ flexDirection: "row", gap: 2 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons key={n} name={n <= r.rating ? "star" : "star-outline"} size={12} color={colors.warning} />
                      ))}
                    </View>
                  </View>
                  {r.comment ? <Text style={styles.reviewComment}>{r.comment}</Text> : null}
                </View>
              ))
            )}
          </View>}

          <AdsPrivacy />
          <Pressable onPress={() => router.push("/legal?type=privacy")} style={styles.logoutBtn}><Text style={{color: colors.brand}}>Privacy Policy</Text></Pressable>
          <Pressable onPress={() => router.push("/safety")} style={styles.logoutBtn}><Text style={{color: colors.brand}}>Safety & blocked accounts</Text></Pressable>
          <Pressable onPress={() => router.push("/legal?type=terms")} style={styles.logoutBtn}><Text style={{color: colors.brand}}>Terms & Support</Text></Pressable>
          <Pressable onPress={() => router.push("/delete-account")} style={styles.logoutBtn}><Text style={{color: colors.error}}>Delete account</Text></Pressable>
          <Pressable testID="btn-logout" onPress={onLogout} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={18} color={colors.error} />
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>


        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cover: { height: 140, alignItems: "center", justifyContent: "flex-end" },
  avatarWrap: { position: "absolute", bottom: -40, alignItems: "center" },
  avatar: {
    ...shadow.card,
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center", justifyContent: "center",
    borderWidth: 4, borderColor: colors.surfaceSecondary,
  },
  avatarText: { fontSize: 34, fontWeight: "800", color: colors.brand },
  premBadge: {
    position: "absolute", bottom: -6, right: -6,
    backgroundColor: colors.warning, borderRadius: 12,
    paddingHorizontal: 8, paddingVertical: 3,
    flexDirection: "row", alignItems: "center", gap: 3,
    borderWidth: 2, borderColor: colors.surfaceSecondary,
  },
  premBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },

  headerInfo: { alignItems: "center", marginTop: 50, gap: 4, paddingHorizontal: spacing.xl },
  name: { fontSize: 22, fontWeight: "800", color: colors.onSurface },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  meta: { fontSize: 13, color: colors.onSurfaceMuted },
  roleBadge: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  workerBadge: { backgroundColor: "#FEF3C7" },
  customerBadge: { backgroundColor: colors.brandTertiary },
  roleBadgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  statsRow: { flexDirection: "row", gap: 8, marginTop: spacing.lg },
  statBox: { flex: 1, backgroundColor: "transparent", borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  statValue: { fontSize: 16, fontWeight: "800", color: colors.brand },
  statLabel: { fontSize: 10, color: colors.onSurfaceMuted, marginTop: 2 },
  availabilitySave: { backgroundColor: colors.brand, borderRadius: radius.md, paddingVertical: 12, alignItems: "center", marginTop: spacing.lg },

  premCard: { marginHorizontal: spacing.xl, marginTop: spacing.xl, borderRadius: radius.lg, overflow: "hidden", ...shadow.card },
  premCardBg: { padding: spacing.lg, flexDirection: "row", alignItems: "center", gap: 10 },
  premCardTitle: { color: colors.onBrand, fontSize: 15, fontWeight: "800" },
  premCardSub: { color: colors.onBrand, fontSize: 12, marginTop: 2 },

  verifyCard: {
    ...shadow.card,
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  verifyIcon: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center", justifyContent: "center",
  },
  verifyTitle: { fontSize: 15, fontWeight: "800", color: colors.onSurface },
  verifySub: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: 2 },
  verifyBtn: {
    backgroundColor: "#1D9BF0",
    paddingVertical: 12,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  verifyBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },

  section: {
    ...shadow.card,
    margin: spacing.xl,
    marginTop: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  editBtn: {
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary,
    flexDirection: "row", alignItems: "center", gap: 4,
  },
  editText: { fontSize: 12, color: colors.brand, fontWeight: "700" },

  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.sm },
  photoTile: { width: PHOTO_W, height: PHOTO_W, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.divider },
  photo: { width: "100%", height: "100%" },
  emptyBox: { alignItems: "center", padding: spacing.lg, gap: spacing.sm },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 13, textAlign: "center" },
  hint: { fontSize: 10, color: colors.onSurfaceMuted, marginTop: spacing.sm, textAlign: "center" },

  label: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: spacing.md, marginBottom: spacing.xs, fontWeight: "600" },
  input: {
    backgroundColor: "transparent", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 14, color: colors.onSurface,
  },
  textArea: { minHeight: 70, textAlignVertical: "top" },
  disabled: { backgroundColor: colors.divider, color: colors.onSurface },

  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: "transparent",
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontSize: 12, color: colors.onSurface, textTransform: "capitalize", fontWeight: "600" },
  chipTextActive: { color: colors.onBrand },

  reviewCard: {
    backgroundColor: "transparent", borderRadius: radius.md,
    padding: spacing.md, marginTop: spacing.sm,
    borderWidth: 1, borderColor: colors.divider,
  },
  reviewName: { fontSize: 13, fontWeight: "700", color: colors.onSurface },
  reviewComment: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: 4 },

  logoutBtn: {
    marginHorizontal: spacing.xl, padding: spacing.lg,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
  },
  logoutText: { color: colors.error, fontWeight: "700", fontSize: 14 },
  adminBtn: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md,
  },
  adminText: { flex: 1, color: colors.brand, fontWeight: "700", fontSize: 14 },
});

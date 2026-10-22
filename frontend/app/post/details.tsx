import { GlassBackdrop } from "@/src/components/Glass";
import { PrivateImage } from "@/src/components/PrivateImage";
import { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { colors, radius, shadow, spacing } from "@/src/theme";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "@/src/auth";
import { uploadImage } from "@/src/api";

export default function DetailsStep() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ category_id: string; category_name: string }>();
  const categoryId = Array.isArray(params.category_id) ? params.category_id[0] : params.category_id;
  const categoryName = Array.isArray(params.category_name) ? params.category_name[0] : params.category_name;
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [negotiable, setNegotiable] = useState(true);
  const [err, setErr] = useState("");
  const [urgency, setUrgency] = useState<"normal" | "urgent">("normal");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [supplies, setSupplies] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const addPhoto = async () => {
    if (!user || photos.length >= 3) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Please allow photo access.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] as any, quality: 0.7 });
    if (res.canceled || !res.assets?.[0]) return;
    setUploading(true);
    try {
      const up = await uploadImage(user.id, res.assets[0].uri);
      setPhotos((p) => [...p, up.url]);
    } catch (e: any) { Alert.alert("Upload failed", e?.message || "Try again"); }
    finally { setUploading(false); }
  };

  const onNext = () => {
    setErr("");
    if (!desc.trim()) {
      const message = "Please describe the work";
      setErr(message);
      Alert.alert("Work details required", message);
      return;
    }
    const p = parseInt(price, 10);
    if (!p || p <= 0) {
      const message = "Enter a valid price";
      setErr(message);
      Alert.alert("Work details required", message);
      return;
    }
    if (!categoryId) {
      const message = "Please select a category again";
      setErr(message);
      Alert.alert("Work details required", message);
      return;
    }
    router.push({
      pathname: "/post/contact",
      params: {
        category_id: categoryId,
        category_name: categoryName || "",
        description: desc.trim(),
        price: String(p),
        negotiable: String(negotiable),
        urgency,
        scheduled_date: scheduledDate.trim(),
        scheduled_time: scheduledTime.trim(),
        supplies_info: supplies.trim(),
        photos: JSON.stringify(photos),
      },
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}><GlassBackdrop />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable testID="btn-back" onPress={() => router.back()} style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
          </Pressable>
          <View style={{ alignItems: "center" }}>
            <Text style={styles.title}>Work Post</Text>
            <Text style={styles.subtitle}>work details</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <View style={styles.stepBar}>
          <View style={[styles.stepDot, styles.stepActive]} />
          <View style={styles.stepLine} />
          <View style={[styles.stepDot, styles.stepActive]} />
          <View style={styles.stepLine} />
          <View style={styles.stepDot} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >
          {err ? <Text accessibilityRole="alert" style={styles.errBanner}>{err}</Text> : null}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{categoryName}</Text>
          </View>

          <Text style={styles.label}>Describe the work</Text>
          <TextInput
            testID="input-description"
            value={desc}
            onChangeText={setDesc}
            multiline
            placeholder="e.g. Fix wc & shower, install taps..."
            placeholderTextColor={colors.onSurfaceMuted}
            style={[styles.input, { minHeight: 120, textAlignVertical: "top" }]}
          />

          <Text style={styles.label}>Price per Day (₹)</Text>
          <TextInput
            testID="input-price"
            value={price}
            onChangeText={(t) => setPrice(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            placeholder="500"
            placeholderTextColor={colors.onSurfaceMuted}
            style={styles.input}
          />

          <Pressable
            testID="toggle-negotiable"
            onPress={() => setNegotiable(!negotiable)}
            style={styles.checkRow}
          >
            <View style={[styles.check, negotiable && styles.checkOn]}>
              {negotiable && <Ionicons name="checkmark" size={14} color={colors.onBrand} />}
            </View>
            <Text style={styles.checkText}>Price is negotiable</Text>
          </Pressable>

          <Text style={styles.label}>Booking Type</Text>
          <View style={styles.choiceRow}>
            {(["normal", "urgent"] as const).map((item) => (
              <Pressable key={item} testID={`urgency-${item}`} onPress={() => setUrgency(item)} style={[styles.choice, urgency === item && styles.choiceActive]}>
                <Ionicons name={item === "urgent" ? "flash" : "calendar-outline"} size={17} color={urgency === item ? colors.onBrand : colors.brand} />
                <Text style={[styles.choiceText, urgency === item && { color: colors.onBrand }]}>{item === "urgent" ? "Urgent" : "Scheduled"}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.choiceRow}>
            <TextInput testID="input-schedule-date" value={scheduledDate} onChangeText={setScheduledDate} placeholder="Date: DD/MM/YYYY" placeholderTextColor={colors.onSurfaceMuted} style={[styles.input, { flex: 1 }]} />
            <TextInput testID="input-schedule-time" value={scheduledTime} onChangeText={setScheduledTime} placeholder="Time: 10:00 AM" placeholderTextColor={colors.onSurfaceMuted} style={[styles.input, { flex: 1 }]} />
          </View>
          <Text style={styles.label}>Supplies / Parking Information</Text>
          <TextInput testID="input-supplies" value={supplies} onChangeText={setSupplies} placeholder="Tools/material needed, parking, access instructions..." placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />

          <View style={styles.photoHeader}>
            <Text style={styles.label}>Work Photos ({photos.length}/3)</Text>
            <Pressable testID="btn-add-work-photo" onPress={addPhoto} disabled={uploading || photos.length >= 3} style={styles.addPhoto}>
              {uploading ? <ActivityIndicator size="small" color={colors.brand} /> : <><Ionicons name="camera" size={15} color={colors.brand} /><Text style={styles.addPhotoText}>Add</Text></>}
            </Pressable>
          </View>
          <View style={styles.photoRow}>{photos.map((p) => <PrivateImage key={p} uri={p} style={styles.photo} contentFit="cover" />)}</View>

        </ScrollView>

        <View style={styles.footer}>
          <Pressable testID="btn-continue" onPress={onNext} style={styles.cta}>
            <Text style={styles.ctaText}>Continue</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  back: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  subtitle: { fontSize: 12, color: colors.onSurfaceMuted },
  stepBar: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
  stepActive: { backgroundColor: colors.brand },
  stepLine: { width: 40, height: 2, backgroundColor: colors.border, marginHorizontal: 4 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    marginBottom: spacing.md,
  },
  badgeText: { color: colors.brand, fontWeight: "700", fontSize: 12 },
  label: { fontSize: 13, fontWeight: "600", color: colors.onSurface, marginTop: spacing.lg, marginBottom: spacing.sm },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.onSurface,
  },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.md },
  check: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  checkText: { fontSize: 14, color: colors.onSurface },
  choiceRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  choice: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.surfaceSecondary },
  choiceActive: { backgroundColor: colors.brand },
  choiceText: { color: colors.brand, fontWeight: "700" },
  photoHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  addPhoto: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: spacing.md, padding: 8 },
  addPhotoText: { color: colors.brand, fontWeight: "700", fontSize: 12 },
  photoRow: { flexDirection: "row", gap: spacing.sm },
  photo: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: colors.border },
  errBanner: {
    color: colors.error,
    backgroundColor: "rgba(255, 80, 80, 0.12)",
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    fontSize: 13,
    fontWeight: "600",
  },
  footer: {
    padding: spacing.xl,
    backgroundColor: "transparent",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cta: { backgroundColor: colors.brand, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", ...shadow.fab },
  ctaText: { color: colors.onBrand, fontWeight: "700", fontSize: 16 },
});

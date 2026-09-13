import { GlassBackdrop } from "@/src/components/Glass";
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
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { requestAndGetLocation } from "@/src/location";
import { colors, radius, shadow, spacing } from "@/src/theme";

export default function ContactStep() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    category_id: string;
    description: string;
    price: string;
    negotiable: string;
    urgency: string;
    scheduled_date: string;
    scheduled_time: string;
    supplies_info: string;
    photos: string;
  }>();
  const value = (item: string | string[] | undefined) => Array.isArray(item) ? item[0] : item;
  const categoryId = value(params.category_id);
  const description = value(params.description);
  const price = Number(value(params.price));
  const negotiable = value(params.negotiable) !== "false";
  const urgency = value(params.urgency) || "normal";
  const scheduledDate = value(params.scheduled_date) || undefined;
  const scheduledTime = value(params.scheduled_time) || undefined;
  const suppliesInfo = value(params.supplies_info) || undefined;
  let photos: string[] = [];
  try { photos = JSON.parse(value(params.photos) || "[]"); } catch {}

  const [pref, setPref] = useState<"call" | "bid">("bid");
  const [pincode, setPincode] = useState("");
  const [house, setHouse] = useState("");
  const [area, setArea] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [lat, setLat] = useState<number | undefined>();
  const [lng, setLng] = useState<number | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);

  const useLocation = async () => {
    setLocating(true);
    try {
      const loc = await requestAndGetLocation();
      if (loc) {
        if (loc.city) setCity(loc.city);
        if (loc.state) setState(loc.state);
        if (loc.pincode) setPincode(loc.pincode);
        setLat(loc.coords.latitude);
        setLng(loc.coords.longitude);
      }
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    setErr("");
    if (!city.trim()) return setErr("City is required");
    if (!user) return setErr("Please login first");
    if (!categoryId || !description || !price) return setErr("Work details are incomplete. Please start again.");
    setSubmitting(true);
    try {
      await api.createPost({
        user_id: user.id,
        category_id: categoryId,
        description,
        price,
        negotiable,
        contact_pref: pref,
        phone: user.phone,
        address: {
          pincode, house_no: house, area, landmark, city, state,
        },
        lat,
        lng,
        urgency,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        supplies_info: suppliesInfo,
        photos,
      });
      if (saveAddress) {
        const nextAddress = { pincode, house_no: house, area, landmark, city, state };
        await api.updateUser(user.id, { saved_addresses: [...(user.saved_addresses || []), nextAddress] });
      }
      router.replace("/(tabs)/my-work");
      Alert.alert("Success", "Work posted successfully!");
    } catch (e: any) {
      setErr(e?.message || "Failed to post");
    } finally {
      setSubmitting(false);
    }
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
            <Text style={styles.subtitle}>contact details</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <View style={styles.stepBar}>
          <View style={[styles.stepDot, styles.stepActive]} />
          <View style={styles.stepLine} />
          <View style={[styles.stepDot, styles.stepActive]} />
          <View style={styles.stepLine} />
          <View style={[styles.stepDot, styles.stepActive]} />
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}>
          <Text style={styles.qLabel}>How can experts contact you?</Text>
          <View style={{ gap: 10 }}>
            <Pressable testID="opt-by-call" onPress={() => setPref("call")} style={[styles.optRow, pref === "call" && styles.optRowActive]}>
              <View style={[styles.check, pref === "call" && styles.checkOn]}>
                {pref === "call" && <Ionicons name="checkmark" size={14} color={colors.onBrand} />}
              </View>
              <Text style={styles.optText}>By Call</Text>
            </Pressable>
            <Pressable testID="opt-by-bid" onPress={() => setPref("bid")} style={[styles.optRow, pref === "bid" && styles.optRowActive]}>
              <View style={[styles.check, pref === "bid" && styles.checkOn]}>
                {pref === "bid" && <Ionicons name="checkmark" size={14} color={colors.onBrand} />}
              </View>
              <Text style={styles.optText}>By Bid</Text>
            </Pressable>
          </View>

          <View style={styles.phoneBox}>
            <Ionicons name="call-outline" size={16} color={colors.onSurfaceMuted} />
            <Text style={styles.phoneText}>+91 {user?.phone}</Text>
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.qLabel}>Add Location</Text>
            <Pressable testID="btn-use-location" onPress={useLocation} disabled={locating} style={styles.locBtn}>
              {locating ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <>
                  <Ionicons name="location" size={14} color={colors.brand} />
                  <Text style={styles.locText}>Use Location</Text>
                </>
              )}
            </Pressable>
          </View>

          <TextInput testID="input-pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" placeholder="Pincode" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
          <TextInput testID="input-house" value={house} onChangeText={setHouse} placeholder="House no., floor, building" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
          <TextInput testID="input-area" value={area} onChangeText={setArea} placeholder="Area, street, locality" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
          <TextInput testID="input-landmark" value={landmark} onChangeText={setLandmark} placeholder="Landmark" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
          <TextInput testID="input-city2" value={city} onChangeText={setCity} placeholder="City / Town *" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />
          <TextInput testID="input-state" value={state} onChangeText={setState} placeholder="State / Region" placeholderTextColor={colors.onSurfaceMuted} style={styles.input} />

          <Pressable testID="toggle-save-address" onPress={() => setSaveAddress(!saveAddress)} style={styles.saveRow}>
            <View style={[styles.check, saveAddress && styles.checkOn]}>{saveAddress && <Ionicons name="checkmark" size={14} color={colors.onBrand} />}</View>
            <Text style={styles.optText}>Save this address for next booking</Text>
          </Pressable>

          {err ? <Text style={styles.err} testID="submit-error">{err}</Text> : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable testID="btn-submit" onPress={submit} disabled={submitting} style={[styles.cta, submitting && { opacity: 0.8 }]}>
            {submitting ? <ActivityIndicator color={colors.onBrand} /> : <Text style={styles.ctaText}>Submit</Text>}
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

  qLabel: { fontSize: 14, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.md, marginTop: spacing.md },
  optRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  optRowActive: { borderColor: colors.brand, backgroundColor: colors.surfaceTertiary },
  optText: { fontSize: 14, color: colors.onSurface, fontWeight: "600" },
  check: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  saveRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.lg },

  phoneBox: {
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row", alignItems: "center", gap: 8,
  },
  phoneText: { fontSize: 14, color: colors.onSurface, fontWeight: "600" },

  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  locBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    borderWidth: 1, borderColor: colors.brand,
    paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary,
  },
  locText: { color: colors.brand, fontSize: 12, fontWeight: "700" },

  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.onSurface,
    marginTop: spacing.md,
  },
  err: { color: colors.error, marginTop: spacing.md, fontSize: 13 },
  footer: {
    padding: spacing.xl,
    backgroundColor: "transparent",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cta: { backgroundColor: colors.brand, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", ...shadow.fab },
  ctaText: { color: colors.onBrand, fontWeight: "700", fontSize: 16 },
});

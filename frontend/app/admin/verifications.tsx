import { PrivateImage } from "@/src/components/PrivateImage";
import { useCallback, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors, radius, shadow, spacing } from "@/src/theme";

export default function AdminVerifications() {
  const router = useRouter();
  const { user } = useAuth();
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.is_admin) return;
    try {
      const list = await api.listPendingVerifications(user.id);
      setPending(list);
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.is_admin]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const approve = async (id: string) => {
    if (!user) return;
    setBusyId(id);
    try {
      await api.approveVerification(id, user.id);
      setPending((prev) => prev.filter((u) => u.id !== id));
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (id: string) => {
    if (!user) return;
    Alert.alert("Reject verification?", "The user's status will change to rejected.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject", style: "destructive",
        onPress: async () => {
          setBusyId(id);
          try {
            await api.rejectVerification(id, user.id);
            setPending((prev) => prev.filter((u) => u.id !== id));
          } catch (e: any) {
            Alert.alert("Error", e?.message || "Failed");
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  if (!user?.is_admin) {
    return (
      <SafeAreaView style={styles.center} testID="not-admin">
        <Ionicons name="lock-closed" size={44} color={colors.onSurfaceMuted} />
        <Text style={styles.blockedText}>Admin access required</Text>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable testID="btn-back" onPress={() => router.back()} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ alignItems: "center" }}>
          <Text style={styles.title}>Verification Review</Text>
          <Text style={styles.subtitle}>{pending.length} pending</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.brand} />
      ) : pending.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="checkmark-done-circle-outline" size={54} color={colors.success} />
          <Text style={styles.emptyText}>All clear! No pending verifications.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.brand} />}
        >
          {pending.map((u) => (
            <View key={u.id} style={styles.card} testID={`pending-${u.id}`}>
              <View style={styles.rowTop}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{u.name?.[0]?.toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{u.name}</Text>
                  <Text style={styles.phone}>+91 {u.phone}</Text>
                  {u.city ? <Text style={styles.phone}>📍 {u.city}</Text> : null}
                  {u.services && u.services.length > 0 && (
                    <Text style={styles.services}>Services: {u.services.join(", ").replace(/_/g, " ")}</Text>
                  )}
                </View>
              </View>

              <Text style={styles.docLabel}>Uploaded documents ({(u.verification_docs || []).length})</Text>
              {(u.verification_docs || []).length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.sm }}>
                  <View style={{ flexDirection: "row", gap: spacing.md }}>
                    {u.verification_docs.map((d: string, i: number) => (
                      <PrivateImage key={i} uri={d} style={styles.doc} contentFit="cover" />
                    ))}
                  </View>
                </ScrollView>
              ) : (
                <Text style={styles.noDoc}>No documents uploaded</Text>
              )}

              <View style={styles.actions}>
                <Pressable
                  testID={`btn-reject-${u.id}`}
                  onPress={() => reject(u.id)}
                  disabled={busyId === u.id}
                  style={[styles.rejectBtn, busyId === u.id && { opacity: 0.5 }]}
                >
                  <Ionicons name="close" size={16} color={colors.error} />
                  <Text style={styles.rejectText}>Reject</Text>
                </Pressable>
                <Pressable
                  testID={`btn-approve-${u.id}`}
                  onPress={() => approve(u.id)}
                  disabled={busyId === u.id}
                  style={[styles.approveBtn, busyId === u.id && { opacity: 0.5 }]}
                >
                  {busyId === u.id ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={16} color="#fff" />
                      <Text style={styles.approveText}>Approve & Grant Blue Tick</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: spacing.md },
  blockedText: { color: colors.onSurfaceMuted, fontSize: 15 },
  backBtn: { backgroundColor: colors.brand, paddingHorizontal: spacing.xl, paddingVertical: 10, borderRadius: radius.md },
  backBtnText: { color: "#fff", fontWeight: "700" },

  header: {
    paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  back: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "800", color: colors.onSurface },
  subtitle: { fontSize: 11, color: colors.onSurfaceMuted },

  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 14 },

  card: {
    ...shadow.card,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg,
    padding: spacing.lg, marginBottom: spacing.md,
  },
  rowTop: { flexDirection: "row", gap: spacing.md },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.brand, fontWeight: "800", fontSize: 18 },
  name: { fontSize: 15, fontWeight: "700", color: colors.onSurface },
  phone: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: 2 },
  services: { fontSize: 12, color: colors.brand, marginTop: 4, textTransform: "capitalize", fontWeight: "600" },

  docLabel: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: spacing.md, fontWeight: "600" },
  doc: { width: 120, height: 120, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  noDoc: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: spacing.sm, fontStyle: "italic" },

  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  rejectBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 12, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.error, backgroundColor: "#FEF2F2",
  },
  rejectText: { color: colors.error, fontWeight: "700", fontSize: 13 },
  approveBtn: {
    flex: 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 12, borderRadius: radius.md,
    backgroundColor: "#1D9BF0",
  },
  approveText: { color: "#fff", fontWeight: "700", fontSize: 13 },
});

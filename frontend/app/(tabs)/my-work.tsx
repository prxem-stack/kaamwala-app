import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radius, shadow, spacing } from "@/src/theme";
import { useAuth } from "@/src/auth";
import dayjs from "dayjs";

export default function MyWork() {
  const { user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"posts" | "bids">(user?.role === "worker" ? "bids" : "posts");
  const [posts, setPosts] = useState<any[]>([]);
  const [bids, setBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const isWorker = user?.role === "worker";

  useEffect(() => {
    if (user) setTab(user.role === "worker" ? "bids" : "posts");
  }, [user?.id, user?.role]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoadError("");
    try {
      const [p, b] = await Promise.all([api.userPosts(user.id), api.userBids(user.id)]);
      setPosts(p);
      setBids(b);
    } catch (e: any) {
      setLoadError(e?.message || "Could not load your work. Pull down to retry.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top"]}><GlassBackdrop />
      <View style={styles.header}>
        <Text style={styles.title}>{isWorker ? "My Bids & Jobs" : "My Work Requests"}</Text>
        <Text style={styles.headerSub}>{isWorker ? "Track bids and accepted work" : "Manage jobs you have posted"}</Text>
      </View>

      <View style={styles.tabs}>
        {!isWorker && <Pressable testID="tab-my-posts" onPress={() => setTab("posts")} style={[styles.tab, tab === "posts" && styles.tabActive]}><GlassSurface />
          <Text style={[styles.tabText, tab === "posts" && styles.tabTextActive]}>My Work Posts</Text>
        </Pressable>}
        {isWorker && <Pressable testID="tab-my-bids" onPress={() => setTab("bids")} style={[styles.tab, tab === "bids" && styles.tabActive]}><GlassSurface />
          <Text style={[styles.tabText, tab === "bids" && styles.tabTextActive]}>My Bids</Text>
        </Pressable>}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {loadError ? <Text style={{ color: colors.error, marginBottom: spacing.lg }}>{loadError}</Text> : null}
        {loading ? (
          <ActivityIndicator color={colors.brand} />
        ) : tab === "posts" ? (
          posts.length === 0 ? (
            <EmptyState label="You haven't posted any work yet." />
          ) : (
            posts.map((p) => (
              <Pressable
                key={p.id}
                testID={`my-post-${p.id}`}
                onPress={() => router.push(`/work/${p.id}`)}
                style={styles.card}
              ><GlassSurface />
                <View style={styles.rowBetween}>
                  <Text style={styles.postCat}>{p.category_name}</Text>
                  <Text style={styles.time}>{dayjs(p.created_at).fromNow()}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="cash-outline" size={13} color={colors.onSurfaceMuted} />
                  <Text style={styles.meta}>₹{p.price}/Day{p.negotiable ? " (Negotiable)" : ""}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={13} color={colors.onSurfaceMuted} />
                  <Text style={styles.meta}>{p.address?.city || "—"}</Text>
                </View>
                <Text style={styles.desc}>{p.description}</Text>
                <View style={styles.rowBetween}>
                  <View style={[styles.statusPill, p.status === "active" ? styles.statusActive : styles.statusDone]}>
                    <Text style={p.status === "active" ? styles.statusActiveText : styles.statusDoneText}>
                      {p.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.bidsText}>{p.bids_count} Bids</Text>
                </View>
              </Pressable>
            ))
          )
        ) : bids.length === 0 ? (
          <EmptyState label="You haven't placed any bids yet." />
        ) : (
          bids.map((b) => (
            <Pressable
              key={b.id}
              testID={`my-bid-${b.id}`}
              onPress={() => router.push(`/work/${b.post_id}`)}
              style={styles.card}
            ><GlassSurface />
              <View style={styles.rowBetween}>
                <Text style={styles.postCat}>Bid ₹{b.amount}</Text>
                <Text style={styles.time}>{dayjs(b.created_at).fromNow()}</Text>
              </View>
              {b.message ? <Text style={styles.desc}>{b.message}</Text> : null}
              <View style={[styles.statusPill, b.status === "accepted" ? styles.statusActive : b.status === "rejected" ? styles.statusReject : styles.statusPending]}>
                <Text style={b.status === "accepted" ? styles.statusActiveText : b.status === "rejected" ? styles.statusRejectText : styles.statusPendingText}>
                  {b.status.toUpperCase()}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      {!isWorker && <View style={styles.fabRow}>
        <Pressable
          testID="btn-post-work"
          onPress={() => router.push("/post/category")}
          style={styles.postBtn}
        >
          <Ionicons name="add" size={20} color={colors.onBrand} />
          <Text style={styles.postBtnText}>Post Work</Text>
        </Pressable>
      </View>}
    </SafeAreaView>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <View style={styles.empty} testID="empty-state">
      <Ionicons name="document-text-outline" size={44} color={colors.onSurfaceMuted} />
      <Text style={styles.emptyText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { fontSize: 22, fontWeight: "800", color: colors.onSurface },
  headerSub: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: 2 },
  tabs: {
    flexDirection: "row",
    marginHorizontal: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: { flex: 1, paddingVertical: spacing.md, alignItems: "center" },
  tabActive: { borderBottomWidth: 3, borderBottomColor: colors.brand },
  tabText: { fontSize: 14, fontWeight: "600", color: colors.onSurfaceMuted },
  tabTextActive: { color: colors.brand },
  card: {
    ...shadow.card,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  postCat: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  time: { fontSize: 11, color: colors.onSurfaceMuted },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  meta: { fontSize: 12, color: colors.onSurfaceMuted },
  desc: { marginTop: spacing.sm, fontSize: 13, color: colors.onSurface },
  statusPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginTop: 8,
  },
  statusActive: { backgroundColor: "#DCFCE7" },
  statusActiveText: { color: "#065F46", fontSize: 10, fontWeight: "700" },
  statusDone: { backgroundColor: colors.surfaceTertiary },
  statusDoneText: { color: colors.brand, fontSize: 10, fontWeight: "700" },
  statusPending: { backgroundColor: "#FEF3C7" },
  statusPendingText: { color: "#92400E", fontSize: 10, fontWeight: "700" },
  statusReject: { backgroundColor: "#FEE2E2" },
  statusRejectText: { color: "#991B1B", fontSize: 10, fontWeight: "700" },
  bidsText: { fontSize: 12, color: colors.brand, fontWeight: "700" },
  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 14, textAlign: "center" },

  fabRow: {
    position: "absolute",
    left: spacing.xl,
    right: spacing.xl,
    bottom: 100,
    alignItems: "center",
  },
  postBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.xl,
    paddingVertical: 14,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    ...shadow.fab,
  },
  postBtnText: { color: colors.onBrand, fontSize: 14, fontWeight: "700" },
});

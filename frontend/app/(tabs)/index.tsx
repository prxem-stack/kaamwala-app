import { AdBanner } from "@/src/components/AdBanner";
import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { colors, radius, shadow, spacing } from "@/src/theme";
import { useAuth } from "@/src/auth";
import { requestAndGetLocation } from "@/src/location";
import AsyncStorage from "@react-native-async-storage/async-storage";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
dayjs.extend(relativeTime);



// Category icon mapping (Ionicons)
const CAT_ICONS: Record<string, string> = {
  plumber: "water",
  electrician: "flash",
  carpenter: "hammer",
  painter: "brush",
  labour: "construct",
  mechanic: "car-sport",
  technician: "settings",
  sign_board: "easel",
  others: "ellipsis-horizontal",
};

type Post = {
  id: string;
  user_id: string;
  user_name: string;
  category_id: string;
  category_name: string;
  description: string;
  price: number;
  bids_count: number;
  address: { city?: string };
  created_at: string;
  expires_at: string;
  lat?: number;
  lng?: number;
  _distance?: number;
};

type Cat = { id: string; name: string; image: string };

const POPULAR_CITIES = ["All India", "Patna", "Gaya", "Muzaffarpur", "Bhagalpur", "Rohtak", "Delhi", "Mumbai", "Bangalore", "Chennai", "Kolkata", "Pune", "Hyderabad", "Jaipur", "Ahmedabad"];
const CITY_STORAGE_KEY = "kaamwala_city";

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const isWorker = user?.role === "worker";
  const [posts, setPosts] = useState<Post[]>([]);
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Cat[]>([]);
  const [selCat, setSelCat] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [city, setCity] = useState<string>("All India");
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(CITY_STORAGE_KEY).then((v) => {
      if (v) setCity(v);
    });
    AsyncStorage.getItem("kaamwala_coords").then((v) => {
      if (v) try { setUserCoords(JSON.parse(v)); } catch {}
    });
  }, []);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const cityFilter = city && city !== "All India" ? city : undefined;
      const [p, c] = await Promise.all([
        api.listPosts(cityFilter),
        categories.length ? Promise.resolve(categories) : api.getCategories(),
      ]);
      setAllPosts(p);
      setCategories(c);
    } catch (e: any) { setLoadError(e?.message || "Kaam load nahi hua. Dobara try karein."); }
    finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    const rolePosts = isWorker ? allPosts : allPosts.filter((p) => p.user_id === user?.id);
    let filtered = selCat === "all" ? rolePosts : rolePosts.filter((p) => p.category_id === selCat);
    if (userCoords) {
      filtered = filtered
        .map((p) => ({
          ...p,
          _distance:
            p.lat != null && p.lng != null
              ? haversineKm(userCoords, { lat: p.lat, lng: p.lng })
              : undefined,
        }))
        .sort((a, b) => {
          if (a._distance == null && b._distance == null) return 0;
          if (a._distance == null) return 1;
          if (b._distance == null) return -1;
          return a._distance - b._distance;
        });
      if (isWorker && user?.work_radius_km) filtered = filtered.filter((p) => p._distance == null || p._distance <= user.work_radius_km!);
    }
    setPosts(filtered);
  }, [selCat, allPosts, userCoords, isWorker, user?.id, user?.work_radius_km]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Count posts per category
  const counts = useMemo(() => {
    const rolePosts = isWorker ? allPosts : allPosts.filter((p) => p.user_id === user?.id);
    const m: Record<string, number> = { all: rolePosts.length };
    for (const p of rolePosts) m[p.category_id] = (m[p.category_id] || 0) + 1;
    return m;
  }, [allPosts, isWorker, user?.id]);

  const tabItems = useMemo(
    () => [{ id: "all", name: "All" } as Cat, ...categories],
    [categories]
  );


  const renderTab = ({ item }: { item: Cat }) => {
    const active = selCat === item.id;
    const count = counts[item.id] || 0;
    const iconName = item.id === "all" ? "apps" : CAT_ICONS[item.id] || "ellipse";
    return (
      <Pressable
        testID={`tab-cat-${item.id}`}
        onPress={() => isWorker || item.id === "all" ? setSelCat(item.id) : router.push({ pathname: "/post/details", params: { category_id: item.id, category_name: item.name } })}
        style={[styles.catTab, active && styles.catTabActive]}
      >
        <View style={[styles.catIcon, active && styles.catIconActive]}>
          <Ionicons name={iconName as any} size={18} color={active ? colors.onBrand : colors.brand} />
        </View>
        <Text style={[styles.catName, active && styles.catNameActive]} numberOfLines={1}>{item.name}</Text>
        {isWorker && <Text style={[styles.catCount, active && styles.catCountActive]}>{count} kaam</Text>}
      </Pressable>
    );
  };

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const loc = await requestAndGetLocation();
      if (loc?.city) {
        setCity(loc.city);
        await AsyncStorage.setItem(CITY_STORAGE_KEY, loc.city);
      }
      if (loc?.coords) {
        setUserCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        await AsyncStorage.setItem("kaamwala_coords", JSON.stringify({ lat: loc.coords.latitude, lng: loc.coords.longitude }));
      }
      setCityModalOpen(false);
    } finally {
      setLocating(false);
    }
  };

  const pickCity = async (c: string) => {
    setUserCoords(null);
    await AsyncStorage.removeItem("kaamwala_coords");
    setCity(c);
    await AsyncStorage.setItem(CITY_STORAGE_KEY, c);
    setCityModalOpen(false);
    setCityQuery("");
  };

  const filteredCities = cityQuery
    ? [cityQuery, ...POPULAR_CITIES.filter((c) => c.toLowerCase().includes(cityQuery.toLowerCase()))]
    : POPULAR_CITIES;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top"]}><GlassBackdrop />
      <View style={styles.topBar}>
        <View>
          <Text style={styles.hi}>Namaste 👋</Text>
          <Text style={styles.uname} testID="home-username">{user?.name || "Guest"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable testID="btn-city-select" onPress={() => setCityModalOpen(true)} style={styles.cityChip}>
            <Ionicons name="location" size={13} color={colors.brand} />
            <Text style={styles.cityText} numberOfLines={1}>{city}</Text>
            <Ionicons name="chevron-down" size={12} color={colors.brand} />
          </Pressable>
          {!isWorker && (
            <Pressable testID="btn-header-post" onPress={() => router.push("/post/category")} style={styles.iconBtn}>
              <Ionicons name="add-circle-outline" size={26} color={colors.brand} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        <View style={[styles.roleSummary, isWorker ? styles.workerSummary : styles.customerSummary]} testID="role-dashboard-summary"><GlassSurface />
          <View style={styles.summaryIcon}><Ionicons name={isWorker ? "notifications" : "briefcase"} size={20} color={colors.brand} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>{isWorker ? `${posts.length} work opportunities` : `${posts.length} active requests`}</Text>
            <Text style={styles.summarySub}>{isWorker ? `${user?.is_available === false ? "Currently unavailable" : "Available for work"}` : "Track bids and hire trusted workers"}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.brand} />
        </View>
        <Pressable onPress={() => router.push('/services')} style={{margin:20, padding:18, borderRadius:16, backgroundColor:colors.brand}}>
          <Text style={{color:colors.onBrand,fontWeight:'800',fontSize:17}}>{isWorker ? '＋ Apni service post karein' : 'Worker services dekhein →'}</Text>
        </Pressable>
        <View style={styles.heroWrap}><GlassSurface />
          <LinearGradient colors={[colors.surfaceTertiary, colors.surfaceSecondary]} style={StyleSheet.absoluteFillObject} />
          <View style={styles.heroContent}>
            <Text style={styles.heroTitle}>{isWorker ? "Apne paas ka kaam,\nseedha aapke haath." : "Kya kaam\nkarwana hai?"}</Text>
            <Text style={styles.heroSub}>{isWorker ? `₹${user?.total_earnings ?? 0} kamaai · ${user?.jobs_completed ?? 0} kaam poore` : "Kaam batayein. Offers dekhein. Kaarigar chunein."}</Text>
            {!isWorker && <Pressable testID="btn-explore" onPress={() => router.push("/post/category")} style={styles.exploreBtn}>
              <Ionicons name="add" size={18} color={colors.onBrand} /><Text style={styles.exploreText}>Kaam post karein</Text>
            </Pressable>}
          </View>
        </View>
        <View style={styles.catStrip}>
          <Text style={styles.stripTitle}>{isWorker ? "Apni skill ka kaam chunein" : "Kis service ki zaroorat hai?"}</Text>
          <View style={styles.categoryGrid}>{(isWorker ? tabItems : categories).map(item => <View key={item.id} style={styles.categoryCell}>{renderTab({ item })}</View>)}</View>
        </View>
        {!loading && !loadError && categories.length > 0 && <View style={{marginHorizontal:20}}><AdBanner /></View>}
        {loadError ? <View style={styles.empty} testID="home-load-error"><Text style={styles.emptyText}>{loadError}</Text><Pressable onPress={load}><Text style={{ color: colors.brand }}>Dobara try karein</Text></Pressable></View> : null}

        <Text style={styles.sectionTitle}>
          {!isWorker ? "Your Recent Work Requests" : userCoords
            ? (selCat === "all" ? "Nearby Work Posts" : `Nearby ${tabItems.find((t) => t.id === selCat)?.name} Posts`)
            : (selCat === "all" ? "Recent Work Posts" : `${tabItems.find((t) => t.id === selCat)?.name} Posts`)}
        </Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.brand} />
        ) : posts.length === 0 ? (
          <View style={styles.empty} testID="empty-posts">
            <Ionicons name="briefcase-outline" size={44} color={colors.onSurfaceMuted} />
            <Text style={styles.emptyText}>
              {!isWorker ? "You haven't posted any work yet. Tap Kaam post karein to begin." : selCat === "all" ? "No work available right now. Pull down to refresh." : "No work in this category yet."}
            </Text>
          </View>
        ) : (
          posts.map((p) => (
            <Fragment key={p.id}>
            <Pressable
              key={p.id}
              testID={`post-card-${p.id}`}
              onPress={() => router.push(`/work/${p.id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
            ><GlassSurface />
              <View style={{ flex: 1 }}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{p.user_name[0]}</Text>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    <Text style={{ fontWeight: "700" }}>{p.user_name}</Text> wants {p.category_name}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={13} color={colors.onSurfaceMuted} />
                  <Text style={styles.metaText}>
                    {p.address?.city || "—"}
                    {p._distance != null ? ` · ${p._distance < 1 ? Math.round(p._distance * 1000) + " m" : p._distance.toFixed(1) + " km"} away` : ""}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="pricetag-outline" size={13} color={colors.onSurfaceMuted} />
                  <Text style={styles.metaText}>Budget ₹{p.price}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="people-outline" size={13} color={colors.onSurfaceMuted} />
                  <Text style={styles.metaText}>{p.bids_count} Bids · {dayjs(p.created_at).fromNow()}</Text>
                </View>
                <View style={styles.knowMoreWrap}>
                  <View style={styles.knowMore}>
                    <Text style={styles.knowMoreText}>Kaam dekhein</Text>
                    <Ionicons name="chevron-forward" size={12} color={colors.brand} />
                  </View>
                </View>
              </View>
              <Image
                source={{ uri: categories.find((c) => c.id === p.category_id)?.image }}
                style={styles.cardImg}
                contentFit="cover"
              />
            </Pressable>
            </Fragment>
          ))
        )}
      </ScrollView>

      {/* City selector modal */}
      <Modal visible={cityModalOpen} transparent animationType="slide" onRequestClose={() => setCityModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setCityModalOpen(false)}>
          <Pressable style={styles.citySheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandle} />
            <Text style={styles.citySheetTitle}>Choose your city</Text>

            <View style={styles.searchRow}>
              <Ionicons name="search" size={16} color={colors.onSurfaceMuted} />
              <TextInput
                testID="input-city-search"
                value={cityQuery}
                onChangeText={setCityQuery}
                placeholder="Search city..."
                placeholderTextColor={colors.onSurfaceMuted}
                style={styles.searchInput}
              />
            </View>

            <Pressable testID="btn-use-gps" onPress={useMyLocation} disabled={locating} style={styles.gpsBtn}>
              {locating ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <>
                  <Ionicons name="navigate" size={16} color={colors.brand} />
                  <Text style={styles.gpsText}>Use my current location</Text>
                </>
              )}
            </Pressable>

            <Text style={styles.popularLabel}>{cityQuery ? "Results" : "Popular Cities"}</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {filteredCities.map((c) => (
                <Pressable
                  key={c}
                  testID={`city-${c}`}
                  onPress={() => pickCity(c)}
                  style={[styles.cityRow, city === c && styles.cityRowActive]}
                >
                  <Ionicons name={c === "All India" ? "globe-outline" : "location-outline"} size={16} color={city === c ? colors.brand : colors.onSurfaceMuted} />
                  <Text style={[styles.cityRowText, city === c && styles.cityRowTextActive]}>{c}</Text>
                  {city === c && <Ionicons name="checkmark" size={16} color={colors.brand} />}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  hi: { fontSize: 12, color: colors.onSurfaceMuted },
  uname: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  iconBtn: { padding: spacing.sm },
  cityChip: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.pill,
    maxWidth: 140,
  },
  cityText: { color: colors.brand, fontSize: 12, fontWeight: "700" },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  citySheet: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: "80%",
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.md },
  citySheetTitle: { fontSize: 18, fontWeight: "800", color: colors.onSurface, marginBottom: spacing.md },
  searchRow: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "transparent",
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: 4,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: colors.onSurface },
  gpsBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.md, paddingVertical: 12, marginTop: spacing.md,
  },
  gpsText: { color: colors.brand, fontWeight: "700", fontSize: 13 },
  popularLabel: { fontSize: 11, color: colors.onSurfaceMuted, fontWeight: "700", marginTop: spacing.lg, marginBottom: spacing.sm },
  cityRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingVertical: 12, paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  cityRowActive: { backgroundColor: colors.surfaceTertiary },
  cityRowText: { flex: 1, fontSize: 14, color: colors.onSurface },
  cityRowTextActive: { color: colors.brand, fontWeight: "700" },

  heroWrap: {
    ...shadow.card,
    marginHorizontal: spacing.xl,
    height: 208,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  roleSummary: { marginHorizontal: spacing.xl, marginTop: spacing.md, marginBottom: spacing.md, borderRadius: radius.lg, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1 },
  workerSummary: { backgroundColor: colors.surfaceSecondary, borderColor: colors.border },
  customerSummary: { backgroundColor: colors.surfaceSecondary, borderColor: colors.border },
  summaryIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center" },
  summaryTitle: { fontSize: 14, fontWeight: "800", color: colors.onSurface },
  summarySub: { fontSize: 11, color: colors.onSurfaceMuted, marginTop: 2 },
  hero: { width: "100%", height: "100%" },
  heroContent: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg },
  heroTitle: { color: colors.brand, fontSize: 27, fontWeight: "800", lineHeight: 34, letterSpacing: -0.5 },
  heroSub: { color: colors.onSurfaceMuted, fontSize: 13, marginTop: spacing.xs, opacity: 0.9 },
  exploreBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
  },
  exploreText: { color: colors.onBrand, fontSize: 12, fontWeight: "700" },

  catStrip: { marginTop: spacing.lg },
  stripTitle: { fontSize: 14, fontWeight: "700", color: colors.onSurface, marginHorizontal: spacing.xl, marginBottom: spacing.md },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: spacing.xl - 5 },
  categoryCell: { width: "33.333%", padding: 5 },
  catTab: {
    ...shadow.card,
    width: "100%",
    padding: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "transparent",
    flexShrink: 0,
  },
  catTabActive: { borderColor: colors.brand, backgroundColor: colors.surfaceTertiary },
  catIcon: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: colors.brandTertiary,
    alignItems: "center", justifyContent: "center",
    marginBottom: 6,
  },
  catIconActive: { backgroundColor: colors.brand },
  catName: { fontSize: 11, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  catNameActive: { color: colors.brand },
  catCount: { fontSize: 10, color: colors.onSurfaceMuted, marginTop: 2 },
  catCountActive: { color: colors.brand, fontWeight: "700" },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onSurface,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
    marginHorizontal: spacing.xl,
  },

  card: {
    ...shadow.card,
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: "row",
    gap: spacing.md,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.brand, fontSize: 12, fontWeight: "700" },
  cardTitle: { fontSize: 14, color: colors.onSurface, flex: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  metaText: { fontSize: 12, color: colors.onSurfaceMuted },
  knowMoreWrap: { marginTop: spacing.sm },
  knowMore: {
    borderWidth: 1,
    borderColor: colors.brand,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
  },
  knowMoreText: { color: colors.brand, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  cardImg: {
    width: 90,
    height: 90,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTertiary,
  },

  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 14, textAlign: "center" },
});

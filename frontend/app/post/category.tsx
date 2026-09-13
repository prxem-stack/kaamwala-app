import { GlassBackdrop } from "@/src/components/Glass";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/src/api";
import { colors, radius, shadow, spacing } from "@/src/theme";

const { width } = Dimensions.get("window");
const TILE_W = (width - spacing.xl * 2 - spacing.md) / 2;

type Cat = { id: string; name: string; image: string };

export default function CategoryStep() {
  const router = useRouter();
  const [cats, setCats] = useState<Cat[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getCategories().then((c) => {
      setCats(c);
    }).catch((e) => setError(e?.message || "Could not load categories. Please go back and retry.")).finally(() => setLoading(false));
  }, []);

  const onContinue = () => {
    const cat = cats.find((c) => c.id === sel);
    if (!cat) return;
    router.push({
      pathname: "/post/details",
      params: { category_id: cat.id, category_name: cat.name },
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}><GlassBackdrop />
      <View style={styles.header}>
        <Pressable testID="btn-back" onPress={() => router.back()} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <View style={{ alignItems: "center" }}>
          <Text style={styles.title}>Work Post</Text>
          <Text style={styles.subtitle}>categories</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.stepBar}>
        <View style={[styles.stepDot, styles.stepActive]} />
        <View style={styles.stepLine} />
        <View style={styles.stepDot} />
        <View style={styles.stepLine} />
        <View style={styles.stepDot} />
      </View>

      {error ? <Text style={{ color: colors.error, padding: spacing.xl }}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.brand} />
      ) : (
        <FlatList
          data={cats}
          keyExtractor={(i) => i.id}
          numColumns={2}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={{ gap: spacing.md }}
          renderItem={({ item }) => {
            const active = sel === item.id;
            return (
              <Pressable
                testID={`cat-${item.id}`}
                onPress={() => setSel(item.id)}
                style={[styles.tile, active && styles.tileActive, { width: TILE_W }]}
              >
                <Image source={{ uri: item.image }} style={styles.tileImg} contentFit="cover" />
                <Text style={[styles.tileText, active && { color: colors.brand, fontWeight: "800" }]}>
                  {item.name}
                </Text>
              </Pressable>
            );
          }}
        />
      )}

      <View style={styles.footer}>
        <Pressable
          testID="btn-continue"
          disabled={!sel}
          onPress={onContinue}
          style={[styles.cta, !sel && { opacity: 0.4 }]}
        >
          <Text style={styles.ctaText}>Continue</Text>
        </Pressable>
      </View>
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
  grid: { padding: spacing.xl, gap: spacing.md, paddingBottom: 120 },
  tile: {
    ...shadow.card,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.sm,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  tileActive: { backgroundColor: colors.surfaceTertiary, borderColor: colors.brand },
  tileImg: { width: "100%", aspectRatio: 1, borderRadius: radius.md, backgroundColor: "transparent" },
  tileText: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    fontSize: 14,
    fontWeight: "600",
    color: colors.onSurface,
  },
  footer: {
    position: "absolute",
    left: 0, right: 0, bottom: 0,
    padding: spacing.xl,
    backgroundColor: "transparent",
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cta: { backgroundColor: colors.brand, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", ...shadow.fab },
  ctaText: { color: colors.onBrand, fontWeight: "700", fontSize: 16 },
});

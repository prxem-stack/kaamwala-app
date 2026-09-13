import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { radius, spacing } from "@/src/theme";

export function HouseAd() {
  const router = useRouter();
  return (
    <Pressable
      testID="house-ad"
      accessibilityRole="button"
      accessibilityLabel="Sponsored KaamWala Pro promotion"
      onPress={() => router.push("/premium")}
      style={styles.wrap}
    >
      <LinearGradient
        colors={["#F59E0B", "#F97316"]}
        style={styles.grad}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.left}>
          <Text style={styles.kicker}>SPONSORED</Text>
          <Text style={styles.title}>Become KaamWala Pro</Text>
          <Text style={styles.body}>3x more leads, PRO badge, priority listing</Text>
        </View>
        <View style={styles.right}>
          <View style={styles.iconCircle}>
            <Ionicons name="star" size={22} color="#fff" />
          </View>
          <View style={styles.cta}>
            <Text style={styles.ctaText}>UPGRADE</Text>
          </View>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
    shadowColor: "#F97316",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  grad: { flexDirection: "row", padding: spacing.md, alignItems: "center", gap: spacing.md },
  left: { flex: 1 },
  right: { alignItems: "center", gap: 6 },
  iconCircle: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignItems: "center", justifyContent: "center",
  },
  kicker: { fontSize: 9, fontWeight: "800", color: "rgba(255,255,255,0.85)", letterSpacing: 1 },
  title: { color: "#fff", fontSize: 15, fontWeight: "800", marginTop: 2 },
  body: { color: "rgba(255,255,255,0.9)", fontSize: 11, marginTop: 2 },
  cta: {
    backgroundColor: "#fff",
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4,
  },
  ctaText: { color: "#F97316", fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
});

import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/src/theme";

export function VerifiedTick({ size = 12 }: { size?: number }) {
  return (
    <View style={[styles.tick, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 }]} testID="verified-tick">
      <Ionicons name="checkmark" size={size - 2} color="#fff" />
    </View>
  );
}

export function ProPill() {
  return (
    <View style={styles.pro} testID="pro-pill">
      <Ionicons name="star" size={9} color="#fff" />
      <Text style={styles.proText}>PRO</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: {
    backgroundColor: "#1D9BF0",
    alignItems: "center",
    justifyContent: "center",
  },
  pro: {
    backgroundColor: colors.warning,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  proText: { color: "#fff", fontSize: 9, fontWeight: "800" },
});

import { GlassBackdrop } from "@/src/components/Glass";
import { ScrollView, Text, Pressable, Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { privacy, terms, SUPPORT_EMAIL } from "@/src/legal";
import { colors, spacing } from "@/src/theme";

export default function Legal() {
  const { type } = useLocalSearchParams();
  const router = useRouter();
  return <SafeAreaView style={{flex: 1, backgroundColor: colors.surface}}><GlassBackdrop />
    <Pressable onPress={() => router.back()} style={{padding: spacing.xl}}><Text style={{color: colors.brand}}>‹ Back</Text></Pressable>
    <ScrollView contentContainerStyle={{padding: spacing.xl, paddingBottom: 50}}>
      <Text selectable style={{color: colors.onSurface, fontSize: 16, lineHeight: 26}}>{type === "privacy" ? privacy : terms}</Text>
      <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} style={{paddingVertical: 24}}><Text style={{color: colors.brand}}>{SUPPORT_EMAIL}</Text></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

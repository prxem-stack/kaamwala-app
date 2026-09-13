import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { colors, radius, shadow } from '@/src/theme';

const plans = [
  { id: 'monthly', name: 'Monthly', price: '₹99', period: '/ month', detail: '1 month membership' },
  { id: 'yearly', name: 'Yearly', price: '₹599', period: '/ year', detail: '12 months membership · Save ₹589 compared with 12 monthly plans' },
];
export default function Premium() {
  const router = useRouter();
  const [selected, setSelected] = useState('yearly');
  return <SafeAreaView style={styles.screen}><GlassBackdrop />
    <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>KAAMWALA MEMBERSHIP</Text>
      <Text style={styles.title}>Choose your plan</Text>
      <Text style={styles.description}>Worker membership plans. Coming soon.</Text>
      {plans.map(plan => <Pressable key={plan.id} accessibilityRole="radio" accessibilityState={{checked: selected === plan.id}} accessibilityLabel={`${plan.name}, ${plan.price} ${plan.period}`} onPress={() => setSelected(plan.id)} style={[styles.card, selected === plan.id && styles.selected]}><GlassSurface />
        <View style={styles.row}><Text style={styles.name}>{plan.name}</Text><Text style={styles.check}>{selected === plan.id ? '●' : '○'}</Text></View>
        <Text style={styles.price}>{plan.price}<Text style={styles.period}> {plan.period}</Text></Text>
        <Text style={styles.description}>{plan.detail}</Text>
      </Pressable>)}
      <View style={styles.notice}><Text style={styles.name}>Coming soon</Text><Text style={styles.description}>Plans are shown for preview. Payments and membership activation are not available yet. Selecting a plan does not charge you.</Text></View>
    </ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.surface},
  back: {color: colors.brand, fontSize: 17, padding: 20},
  content: {padding: 20, paddingBottom: 40, gap: 18},
  eyebrow: {color: colors.brand, fontWeight: '800', letterSpacing: 2, fontSize: 12},
  title: {color: colors.onSurface, fontSize: 30, fontWeight: '800'},
  description: {color: colors.onSurfaceMuted, fontSize: 15, lineHeight: 23},
  card: {padding: 22, gap: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, ...shadow.card},
  selected: {borderColor: colors.brand, borderTopColor: colors.brand},
  row: {flexDirection: 'row', justifyContent: 'space-between'},
  name: {color: colors.onSurface, fontWeight: '700', fontSize: 19},
  check: {color: colors.brand, fontSize: 23},
  price: {color: colors.onSurface, fontSize: 36, fontWeight: '800'},
  period: {color: colors.onSurfaceMuted, fontSize: 16, fontWeight: '400'},
  notice: {padding: 18, gap: 10, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary},
});

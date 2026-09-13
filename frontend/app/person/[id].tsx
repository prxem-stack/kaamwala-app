import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';
import { colors, radius, shadow } from '@/src/theme';

export default function PersonProfile() {
  const { id, postId } = useLocalSearchParams<{id: string; postId?: string}>();
  const router = useRouter();
  const { user } = useAuth();
  const [person, setPerson] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true); setPerson(null); setError('');
    Promise.all([api.getUser(id), api.userReviews(id)]).then(([profile, ratings]) => {
      if (active) { setPerson(profile); setReviews(ratings); }
    }).catch(e => { if (active) setError(e.message || 'Profile could not load'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  return <SafeAreaView style={s.screen}><GlassBackdrop />
    <Pressable onPress={() => router.back()} accessibilityRole="button"><Text style={s.link}>‹ Back</Text></Pressable>
    {loading ? <ActivityIndicator color={colors.brand}/> : error ? <Text style={s.text}>{error}</Text> : person && <ScrollView contentContainerStyle={{gap: 18, paddingBottom: 30}}>
      <View style={s.card}><GlassSurface />
        <Text style={s.title}>{person.name}</Text>
        <Text style={s.muted}>{person.role === 'worker' ? 'Worker' : 'Customer'}{person.city ? ` · ${person.city}` : ''}</Text>
        <Text style={s.rating}>{person.reviews_count ? `★ ${Number(person.rating).toFixed(1)} · ${person.reviews_count} reviews` : 'No ratings yet'}</Text>
        {!!person.bio && <Text style={s.text}>{person.bio}</Text>}
        {person.role === 'worker' && <Text style={s.muted}>{person.jobs_completed || 0} jobs completed</Text>}
        {!!postId && user?.id !== id && <Pressable style={s.button} onPress={() => router.push(`/chat/${encodeURIComponent(postId)}/${encodeURIComponent(id)}`)}><Text style={s.buttonText}>Message {person.name}</Text></Pressable>}
        {user?.id !== id && <Pressable onPress={() => router.push(`/safety?peerId=${encodeURIComponent(id)}${postId ? `&postId=${encodeURIComponent(postId)}` : ''}`)}><Text style={s.link}>Report / block account</Text></Pressable>}
      </View>
      <Text style={s.title}>Ratings & reviews</Text>
      {!reviews.length && <Text style={s.muted}>Reviews appear after completed work.</Text>}
      {reviews.map(review => <View key={review.id} style={s.card}><GlassSurface />
        <Text style={s.rating}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</Text>
        <Text style={s.text}>{review.from_name}</Text>
        {!!review.comment && <Text style={s.text}>{review.comment}</Text>}
        <Text style={s.muted}>Completed job · {new Date(review.created_at).toLocaleDateString()}</Text>
      </View>)}
    </ScrollView>}
  </SafeAreaView>;
}
const s = StyleSheet.create({
  screen: {flex: 1, backgroundColor: "transparent", padding: 20, gap: 16},
  card: {backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: 20, gap: 12, ...shadow.card},
  title: {fontSize: 23, fontWeight: '800', color: colors.onSurface},
  text: {fontSize: 16, color: colors.onSurface, lineHeight: 24},
  muted: {fontSize: 14, color: colors.onSurfaceMuted},
  rating: {fontSize: 18, fontWeight: '700', color: colors.warning},
  link: {color: colors.brand, fontSize: 16, paddingVertical: 10},
  button: {backgroundColor: colors.brand, padding: 16, borderRadius: radius.md},
  buttonText: {color: colors.onBrand, fontWeight: '800', textAlign: 'center'},
});

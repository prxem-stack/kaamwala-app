import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { useCallback, useState } from 'react';
import { View, Text, FlatList, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/api';
import { colors, radius, shadow } from '@/src/theme';
export default function Chats() {
 const router=useRouter(); const [rows,setRows]=useState<any[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const load=useCallback(async()=>{setLoading(true);try{setRows(await api.listConversations());setError('');}catch(e:any){setError(e.message);setRows([]);}finally{setLoading(false);}},[]);
 useFocusEffect(useCallback(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]));
 return <SafeAreaView style={s.screen} edges={['top']}><GlassBackdrop /><View style={s.header}><Text style={s.title}>Chat</Text><Text style={s.muted}>Aapki saari baatein, ek jagah.</Text></View>
 {error?<Pressable onPress={load} style={s.card}><GlassSurface /><Text style={s.text}>{error}</Text><Text style={s.accent}>Tap to retry</Text></Pressable>:null}
 {loading&&!rows.length?<ActivityIndicator color={colors.brand}/>:<FlatList data={rows} refreshing={loading} onRefresh={load} contentContainerStyle={{padding:20,paddingBottom:120,gap:14,flexGrow:1}} keyExtractor={r=>`${r.post_id}:${r.peer_id}`} ListEmptyComponent={!error?<View style={s.empty}><Ionicons name="chatbubbles-outline" size={48} color={colors.brand}/><Text style={s.text}>Abhi koi chat nahi hai</Text><Text style={s.muted}>Kisi work request par Message karein. Aapki conversation yahan aa jayegi.</Text><Pressable onPress={()=>router.push('/(tabs)')}><Text style={s.accent}>Work requests dekhein →</Text></Pressable></View>:null} renderItem={({item})=><Pressable style={s.card} accessibilityRole="button" onPress={()=>router.push(`/chat/${item.post_id}/${item.peer_id}`)}><GlassSurface /><View style={s.row}><View style={s.avatar}><Text style={s.initial}>{item.peer_name.charAt(0).toUpperCase()}</Text></View><View style={{flex:1,gap:5}}><Text style={s.text}>{item.peer_name}</Text><Text style={s.muted}>{item.category_name}</Text><Text numberOfLines={1} style={s.muted}>{item.last_message}</Text></View><Ionicons name="chevron-forward" color={colors.brand} size={18}/></View></Pressable>}/>}</SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:"transparent"},header:{padding:24,gap:8},title:{fontSize:30,color:colors.onSurface,fontWeight:'800'},text:{fontSize:17,color:colors.onSurface,fontWeight:'700'},muted:{fontSize:14,color:colors.onSurfaceMuted,lineHeight:22},accent:{color:colors.brand,paddingVertical:12,fontWeight:'700'},card:{padding:18,borderRadius:radius.lg,backgroundColor:colors.surfaceSecondary,...shadow.card},row:{flexDirection:'row',alignItems:'center',gap:14},avatar:{width:48,height:48,borderRadius:18,backgroundColor:colors.brandTertiary,alignItems:'center',justifyContent:'center'},initial:{fontSize:22,color:colors.onSurface,fontWeight:'800'},empty:{flex:1,alignItems:'center',justifyContent:'center',gap:15,padding:25}});

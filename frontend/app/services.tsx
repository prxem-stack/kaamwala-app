import { AdBanner } from "@/src/components/AdBanner";
import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { Fragment, useCallback, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api, uploadImage } from '@/src/api';
import { useAuth } from '@/src/auth';
import { PrivateImage } from '@/src/components/PrivateImage';
import { colors, radius, shadow } from '@/src/theme';
export default function Services() {
 const {user}=useAuth(); const router=useRouter(); const worker=user?.role==='worker';
 const [rows,setRows]=useState<any[]>([]),[cats,setCats]=useState<any[]>([]),[form,setForm]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [category,setCategory]=useState(''),[description,setDescription]=useState(''),[rate,setRate]=useState(''),[city,setCity]=useState(user?.city||''),[area,setArea]=useState(''),[photos,setPhotos]=useState<string[]>([]);
 const load=useCallback(async()=>{setLoading(true);setError('');try{const [a,b]=await Promise.all([api.listServices(worker),api.getCategories()]);setRows(a);setCats(b);}catch(e:any){setError(e.message);}finally{setLoading(false);}},[worker]);
 useFocusEffect(useCallback(()=>{if(user)load();},[load,user?.id]));
 const photo=async()=>{if(!user||photos.length>=3)return; const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!permission.granted)return Alert.alert('Photo permission','Please allow photo access.');const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.7});if(r.canceled)return;setBusy(true);try{const p=await uploadImage(user.id,r.assets[0].uri);setPhotos(v=>[...v,p.url]);}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const publish=async()=>{setError('');if(!category||description.trim().length<10||!/^\d+$/.test(rate)||Number(rate)<1||city.trim().length<2||area.trim().length<2){setError('Choose a category, describe your service (10+ characters), and enter a valid rate, city and area.');return;}setBusy(true);try{await api.createService({category_id:category,description,rate:Number(rate),city,area,photos});setForm(false);setDescription('');setRate('');setPhotos([]);await load();}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const remove=async(id:string)=>{setBusy(true);try{await api.deleteService(id);await load();}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 if(!user)return <SafeAreaView style={s.screen}><GlassBackdrop /><Pressable onPress={()=>router.replace('/onboarding')}><Text style={s.link}>Sign in to view services</Text></Pressable></SafeAreaView>;
 return <SafeAreaView style={s.screen}><GlassBackdrop /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
 <Pressable onPress={()=>form?setForm(false):router.back()}><Text style={s.link}>‹ Back</Text></Pressable>
 <Text style={s.title}>{form?'Apni service post karein':worker?'My service posts':'Worker services'}</Text>
 {!!error&&<Text accessibilityRole="alert" style={{color:colors.error}}>{error}</Text>}
 {worker&&!form&&<Pressable style={s.button} onPress={()=>{setError('');setForm(true);}}><Text style={s.buttonText}>＋ Apni service post karein</Text></Pressable>}
 {form?<View style={{gap:14}}>
 <Text style={s.text}>Service category</Text><View style={s.wrap}>{cats.map(c=><Pressable key={c.id} onPress={()=>setCategory(c.id)} style={[s.chip,category===c.id&&{borderColor:colors.brand}]}><Text style={s.text}>{c.name}{category===c.id?' ✓':''}</Text></Pressable>)}</View>
 <Text style={s.text}>About your service</Text><TextInput accessibilityLabel="Service description" style={[s.input,{minHeight:110}]} multiline maxLength={2000} placeholder="What work do you offer?" placeholderTextColor={colors.onSurfaceMuted} value={description} onChangeText={setDescription}/>
 <Text style={s.text}>Starting price (₹ per service)</Text><TextInput accessibilityLabel="Starting price" style={s.input} keyboardType="number-pad" value={rate} onChangeText={setRate}/>
 <Text style={s.text}>City</Text><TextInput accessibilityLabel="City" style={s.input} maxLength={80} value={city} onChangeText={setCity}/>
 <Text style={s.text}>Service area (no house address)</Text><TextInput accessibilityLabel="Service area" style={s.input} maxLength={100} value={area} onChangeText={setArea}/>
 <View style={s.wrap}>{photos.map(p=><Pressable key={p} onPress={()=>setPhotos(v=>v.filter(x=>x!==p))}><PrivateImage uri={p} style={{width:90,height:90,borderRadius:12}}/><Text style={s.link}>Remove photo</Text></Pressable>)}</View>
 <Pressable disabled={busy||photos.length>=3} onPress={photo}><Text style={s.link}>Add work photo ({photos.length}/3)</Text></Pressable>
 <Text style={s.muted}>Your service details and photos will be visible to signed-in customers.</Text>
 <Pressable disabled={busy} style={s.button} onPress={publish}><Text style={s.buttonText}>{busy?'Please wait…':'Publish service'}</Text></Pressable>
 </View>:<>{loading?<ActivityIndicator color={colors.brand}/>:!rows.length?<Text style={s.muted}>{worker?'Post your first service so customers can find your work.':'No services posted yet.'}</Text>:rows.map((p,index)=><Fragment key={p.id}><View style={s.card}><GlassSurface />
 <Text style={s.title}>{p.category_name}</Text><Text style={s.text}>{p.user_name} · {p.reviews_count?`★ ${p.rating}`:'No ratings yet'}</Text><Text style={s.text}>{p.description}</Text><Text style={s.link}>From ₹{p.rate} / service</Text><Text style={s.muted}>{p.area}, {p.city}</Text>
 <ScrollView horizontal>{p.photos.map((url:string)=><PrivateImage key={url} uri={url} style={{width:160,height:120,marginRight:10,borderRadius:12}}/>)}</ScrollView>
 <Pressable onPress={()=>router.push(`/person/${p.user_id}`)}><Text style={s.link}>View profile & reviews →</Text></Pressable>
 {worker?<Pressable disabled={busy} onPress={()=>remove(p.id)}><Text style={{color:colors.error}}>Remove service post</Text></Pressable>:<Pressable onPress={()=>router.push(`/safety?peerId=${p.user_id}`)}><Text style={s.muted}>Report / block worker</Text></Pressable>}
 </View>{!worker && index===Math.min(4,rows.length-1) && <AdBanner />}</Fragment>)}</>}
 </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:"transparent"},content:{padding:20,paddingBottom:50,gap:18},title:{fontSize:24,fontWeight:'800',color:colors.onSurface},text:{fontSize:16,color:colors.onSurface,lineHeight:24},muted:{fontSize:14,color:colors.onSurfaceMuted,lineHeight:22},link:{color:colors.brand,fontSize:16,paddingVertical:7},button:{padding:17,borderRadius:radius.md,backgroundColor:colors.brand},buttonText:{color:colors.onBrand,fontWeight:'800',textAlign:'center'},card:{padding:20,gap:12,borderRadius:radius.lg,backgroundColor:colors.surfaceSecondary,...shadow.card},input:{padding:14,color:colors.onSurface,backgroundColor:colors.surfaceSecondary,borderColor:colors.border,borderWidth:1,borderRadius:radius.md},wrap:{flexDirection:'row',flexWrap:'wrap',gap:10},chip:{padding:12,borderWidth:1,borderColor:colors.border,borderRadius:radius.md}});

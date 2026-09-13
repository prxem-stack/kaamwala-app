import { useCallback, useState } from "react";
import { Text, View, ScrollView, Pressable, TextInput, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors } from "@/src/theme";
import { PrivateImage } from "@/src/components/PrivateImage";

export default function Reports() {
  const { user } = useAuth(); const router = useRouter();
  const [rows, setRows] = useState<any[]>([]); const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!user?.is_admin) return;
    setBusy(true); setError("");
    try { setRows(await api.listReports(user.id)); } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }, [user?.id, user?.is_admin]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const review = (row: any, action: string) => {
    if (!user || busy) return;
    const note = (notes[row.id] || "").trim();
    if (note.length < 5) return setError("Write a review note explaining your decision.");
    Alert.alert("Confirm review", action === "suspend" ? "Restrict this account and sign it out?" : action === "remove_post" ? "Hide this job and cancel its listing?" : "Close this report with no account action?", [
      {text: "Cancel", style: "cancel"}, {text: "Confirm", onPress: async () => {
        setBusy(true); setError("");
        try { await api.reviewReport(user.id, row.id, action, note); await load(); }
        catch (e: any) { setError(e.message); } finally { setBusy(false); }
      }}]);
  };
  const textStyle = {color: colors.onSurface};
  return <SafeAreaView style={{flex: 1, backgroundColor: colors.surface}}><ScrollView contentContainerStyle={{padding: 24, gap: 16}}>
    <Pressable onPress={() => router.back()}><Text style={{color: colors.brand}}>‹ Back</Text></Pressable>
    <Text style={{...textStyle, fontSize: 26, fontWeight: "800"}}>Review reports</Text>
    {!user?.is_admin ? <Text style={textStyle}>Admin access required</Text> : <>
      <Pressable onPress={load} disabled={busy}><Text style={{color: colors.brand}}>Refresh queue</Text></Pressable>
      {busy && <ActivityIndicator color={colors.brand} />}
      {!!error && <Text style={{color: colors.error}}>{error}</Text>}
      {!busy && !error && !rows.length && <Text style={textStyle}>No open reports.</Text>}
      {rows.map(row => <View key={row.id} style={{padding: 18, borderWidth: 1, borderColor: colors.brand, borderRadius: 18, gap: 12}}>
        <Text style={{...textStyle, fontSize: 20}}>{row.account?.name || "Deleted account"}</Text>
        <Text selectable style={textStyle}>Report: {row.reason}</Text>
        {!!row.post && <Text selectable style={textStyle}>Job: {row.post.description}</Text>}
        {[...(row.post?.photos || []), ...(row.account?.portfolio || [])].map((uri: string, i: number) => <PrivateImage key={uri + i} uri={uri} style={{width: 240, height: 180}} contentFit="contain" />)}
        <Text style={{color: colors.onSurfaceMuted}}>Recent conversation (up to 20 messages, newest first)</Text>
        {row.messages.map((m: any) => <View key={m.id}><Text selectable style={textStyle}>{m.from_user_id === row.reported_user_id ? "Reported account" : "Reporter"}: {m.text}</Text>{m.image_url && <PrivateImage uri={m.image_url} style={{width: 240, height: 180}} contentFit="contain" />}</View>)}
        <TextInput accessibilityLabel="Review note" value={notes[row.id] || ""} onChangeText={v => setNotes({...notes, [row.id]: v})} multiline maxLength={1000} placeholder="Evidence and reason for decision" placeholderTextColor={colors.onSurfaceMuted} style={{...textStyle, borderColor: colors.brand, borderWidth: 1, borderRadius: 10, padding: 12}} />
        {[["dismiss", "Close without action"], ["suspend", "Restrict account"], ["remove_post", "Remove reported job"]].map(([action, label]) => <Pressable key={action} disabled={busy} onPress={() => review(row, action)} style={{paddingVertical: 10}}><Text style={{color: action === "dismiss" ? colors.brand : colors.error}}>{label}</Text></Pressable>)}
      </View>)}
    </>}
  </ScrollView></SafeAreaView>;
}

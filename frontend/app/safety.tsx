import { GlassBackdrop } from "@/src/components/Glass";
import { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors } from "@/src/theme";

export default function Safety() {
  const { peerId, postId } = useLocalSearchParams<{peerId?: string; postId?: string}>();
  const { user } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<any[]>([]);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    try { setRows(await api.listBlocks(user.id)); }
    catch (e: any) { setNotice(e.message); }
  }, [user?.id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const action = async (kind: "report" | "block" | "unblock", peer = peerId) => {
    if (!user || !peer || busy) return;
    setBusy(true); setNotice("");
    try {
      if (kind === "report") {
        if (reason.trim().length < 5) { setNotice("Describe what happened (at least 5 characters)."); return; }
        await api.reportUser({reporter_id: user.id, reported_user_id: peer, post_id: postId, reason: reason.trim()});
        setReason(""); setNotice("Report received. Support will review it.");
      } else {
        if (kind === "block") await api.blockUser(user.id, peer);
        else await api.unblockUser(user.id, peer);
        await load(); setNotice(kind === "block" ? "Account blocked. Chats and new bids between you are blocked." : "Account unblocked.");
      }
    } catch (e: any) { setNotice(e.message || "Please try again."); }
    finally { setBusy(false); }
  };
  const button = {padding: 16, borderWidth: 1, borderColor: colors.brand, borderRadius: 16, marginVertical: 8} as const;
  return <SafeAreaView style={{flex: 1, backgroundColor: colors.surface}}><GlassBackdrop />
    <ScrollView contentContainerStyle={{padding: 24, gap: 12}}>
      <Pressable onPress={() => router.back()}><Text style={{color: colors.brand}}>‹ Back</Text></Pressable>
      <Text style={{color: colors.onSurface, fontSize: 26, fontWeight: "800"}}>Safety & blocked accounts</Text>
      {peerId ? <View>
        <Text style={{color: colors.onSurface}}>Report harassment, misleading work details or inappropriate messages/photos. Include details so support can review the issue.</Text>
        <TextInput accessibilityLabel="Report reason" value={reason} onChangeText={setReason} multiline maxLength={1000} placeholder="What happened?" placeholderTextColor={colors.onSurfaceMuted} style={{...button, color: colors.onSurface, minHeight: 110}} />
        <Pressable disabled={busy} onPress={() => action("report")} style={button}><Text style={{color: colors.brand}}>Send report</Text></Pressable>
        {!rows.some(r => r.blocked_id === peerId) && <Pressable disabled={busy} onPress={() => action("block")} style={button}><Text style={{color: colors.error}}>Block this account</Text></Pressable>}
        <Text style={{color: colors.onSurfaceMuted}}>Blocking hides this person's profile, jobs and chat from you and stops new messages/bids between you. It does not settle or cancel an existing work agreement. Contact support for ongoing work issues.</Text>
      </View> : null}
      {busy && <ActivityIndicator color={colors.brand} />}
      {!!notice && <Text accessibilityRole="alert" style={{color: colors.brand}}>{notice}</Text>}
      <Text style={{color: colors.onSurface, fontSize: 20}}>Blocked accounts</Text>
      {!rows.length && <Text style={{color: colors.onSurfaceMuted}}>You haven't blocked anyone.</Text>}
      {rows.map(row => <View key={row.blocked_id} style={button}><Text style={{color: colors.onSurface}}>{row.name}</Text><Pressable disabled={busy} onPress={() => action("unblock", row.blocked_id)}><Text style={{color: colors.brand, paddingTop: 12}}>Unblock</Text></Pressable></View>)}
      <Text selectable style={{color: colors.onSurfaceMuted}}>Support: kaamwala.online@gmail.com</Text>
    </ScrollView>
  </SafeAreaView>;
}

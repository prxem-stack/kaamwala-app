import { GlassBackdrop } from "@/src/components/Glass";
import { PrivateImage } from "@/src/components/PrivateImage";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, shadow, spacing } from "@/src/theme";
import dayjs from "dayjs";
import * as ImagePicker from "expo-image-picker";
import { uploadImage } from "@/src/api";

export default function Chat() {
  const { postId, peerId } = useLocalSearchParams<{ postId: string; peerId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [peerName, setPeerName] = useState<string>("");
  const listRef = useRef<FlatList<any>>(null);

  const load = useCallback(async () => {
    if (!user || !postId || !peerId) return;
    try {
      const [msgs, peer] = await Promise.all([
        api.listMessages(postId as string, user.id, peerId as string),
        api.getUser(peerId as string).catch(() => null),
      ]);
      setError("");
      setMessages(msgs);
      if (peer) setPeerName(peer.name);
    } catch (e: any) {
      if (e?.status === 403 || e?.status === 404) setMessages([]);
      setError(e?.message || "Messages could not load. Retrying…");
    } finally {
      setLoading(false);
    }
  }, [user, postId, peerId]);

  useEffect(() => {
    load();
    const iv = setInterval(load, 3000);
    return () => clearInterval(iv);
  }, [load]);

  const send = async () => {
    if (!text.trim() || !user) return;
    setSending(true);
    try {
      await api.sendMessage({
        post_id: postId,
        from_user_id: user.id,
        to_user_id: peerId,
        text: text.trim(),
      });
      setText("");
      await load();
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      setError(e?.message || "Message not sent. Please retry.");
    } finally {
      setSending(false);
    }
  };

  const sendPhoto = async () => {
    if (!user) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Please allow photo access.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] as any, quality: 0.7 });
    if (res.canceled || !res.assets?.[0]) return;
    setSending(true);
    try {
      const up = await uploadImage(user.id, res.assets[0].uri);
      await api.sendMessage({ post_id: postId, from_user_id: user.id, to_user_id: peerId, image_url: up.url, text: "" });
      await load();
    } catch (e: any) { Alert.alert("Photo failed", e?.message || "Try again"); }
    finally { setSending(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}><GlassBackdrop />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable testID="btn-back" onPress={() => router.back()} style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{peerName?.[0] || "?"}</Text></View>
            <Text style={styles.name} testID="chat-peer-name">{peerName || "User"}</Text>
          </View>
          <Pressable accessibilityLabel="Report or block account" onPress={() => router.push(`/safety?peerId=${peerId}&postId=${postId}`)}><Ionicons name="shield-outline" color={colors.brand} size={24} /></Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: spacing.lg, gap: 8 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={() => (
              <View style={styles.empty}>
                <Ionicons name="chatbox-ellipses-outline" size={40} color={colors.onSurfaceMuted} />
                <Text style={styles.emptyText}>Start a conversation — say hi!</Text>
              </View>
            )}
            renderItem={({ item }) => {
              const mine = item.from_user_id === user?.id;
              return (
                <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                  {item.image_url ? <PrivateImage uri={item.image_url} style={styles.chatPhoto} contentFit="cover" /> : null}
                  {item.text ? <Text style={[styles.msgText, mine && { color: colors.onBrand }]}>{item.text}</Text> : null}
                  <Text style={[styles.msgTime, mine && { color: colors.onBrand }]}>
                    {dayjs(item.created_at).format("HH:mm")}
                  </Text>
                </View>
              );
            }}
          />
        )}

        {error ? <Text style={{ color: colors.error, padding: spacing.md }}>{error}</Text> : null}
        <View style={styles.inputRow}>
          <Pressable testID="btn-chat-photo" onPress={sendPhoto} disabled={sending} style={styles.photoBtn}>
            <Ionicons name="image-outline" size={21} color={colors.brand} />
          </Pressable>
          <TextInput
            testID="input-chat"
            value={text}
            onChangeText={setText}
            placeholder="Type a message..."
            placeholderTextColor={colors.onSurfaceMuted}
            style={styles.chatInput}
            multiline
          />
          <Pressable testID="btn-send" onPress={send} disabled={sending || !text.trim()} style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}>
            <Ionicons name="send" size={18} color={colors.onBrand} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    flexDirection: "row", alignItems: "center",
    borderBottomWidth: 1, borderBottomColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  back: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.brand, fontWeight: "800" },
  name: { fontSize: 16, fontWeight: "700", color: colors.onSurface },

  empty: { alignItems: "center", padding: spacing.xxl, gap: spacing.md, marginTop: 40 },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 13 },

  bubble: { maxWidth: "78%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  mine: { backgroundColor: colors.brand, alignSelf: "flex-end", borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.surfaceSecondary, alignSelf: "flex-start", borderBottomLeftRadius: 4, ...shadow.card },
  msgText: { color: colors.onSurface, fontSize: 14 },
  msgTime: { fontSize: 10, color: colors.onSurfaceMuted, marginTop: 2, alignSelf: "flex-end" },

  inputRow: {
    flexDirection: "row", alignItems: "flex-end", padding: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surfaceSecondary, gap: 8,
  },
  chatInput: {
    flex: 1, minHeight: 42, maxHeight: 120,
    backgroundColor: "transparent", borderRadius: radius.pill,
    paddingHorizontal: spacing.lg, paddingVertical: 10, fontSize: 14, color: colors.onSurface,
    borderWidth: 1, borderColor: colors.border,
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", ...shadow.fab },
  photoBtn: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" },
  chatPhoto: { width: 210, height: 160, borderRadius: 12, marginBottom: 4 },
});

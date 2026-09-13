import { GlassSurface, GlassBackdrop } from "@/src/components/Glass";
import { PrivateImage } from "@/src/components/PrivateImage";
import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radius, shadow, spacing } from "@/src/theme";
import dayjs from "dayjs";

export default function WorkDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [post, setPost] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [bidAmt, setBidAmt] = useState("");
  const [bidMsg, setBidMsg] = useState("");
  const [placing, setPlacing] = useState(false);

  // Review modal
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoadError("");
    try {
      const [p, b] = await Promise.all([api.getPost(id as string), api.postBids(id as string)]);
      setPost(p);
      setBids(b);
    } catch (e: any) {
      setLoadError(e?.message || "Could not load this job");
    } finally { setLoading(false); }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loadError) return <SafeAreaView style={{ flex: 1, backgroundColor: "transparent", padding: spacing.xl }}><GlassBackdrop /><Text style={{ color: colors.error }}>{loadError}</Text><Pressable onPress={load}><Text style={{ color: colors.brand, paddingVertical: 20 }}>Retry</Text></Pressable><Pressable onPress={() => router.back()}><Text style={{ color: colors.onSurface }}>Go back</Text></Pressable></SafeAreaView>;

  const isOwner = post && user && post.user_id === user.id;
  const alreadyBid = bids.some((b) => b.worker_id === user?.id);
  const acceptedWorkerId = post?.accepted_worker_id;
  const isWorker = user?.role === "worker";
  const visibleBids = isOwner ? bids : bids.filter((b) => b.worker_id === user?.id);

  const placeBid = async () => {
    const amt = parseInt(bidAmt, 10);
    if (!amt || amt <= 0) return Alert.alert("Invalid", "Enter a valid bid amount");
    if (!user) return;
    setPlacing(true);
    try {
      await api.createBid({
        post_id: post.id,
        worker_id: user.id,
        amount: amt,
        message: bidMsg.trim() || null,
      });
      await refresh();
      setModalOpen(false);
      setBidAmt(""); setBidMsg("");
      await load();
      Alert.alert("Success", "Your bid has been placed!");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed to place bid");
    } finally {
      setPlacing(false);
    }
  };

  const acceptBid = async (bidId: string) => {
    try {
      if (!user) return;
      await api.acceptBid(bidId, user.id);
      await load();
      Alert.alert("Accepted", "Bid accepted. You can now chat with the worker.");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed");
    }
  };

  const startWork = async () => {
    if (!user) return;
    try { await api.updateJobStatus(post.id, user.id, "work_started"); await load(); Alert.alert("Work started", "Customer can now track the job status."); }
    catch (e: any) { Alert.alert("Error", e?.message || "Could not start work"); }
  };

  const cancelJob = () => {
    if (!user) return;
    Alert.alert("Cancel this work?", "Workers will no longer be able to bid on it.", [
      { text: "Keep Work", style: "cancel" },
      { text: "Cancel Work", style: "destructive", onPress: async () => {
        try { await api.updateJobStatus(post.id, user.id, "cancelled", "Cancelled by customer"); await load(); }
        catch (e: any) { Alert.alert("Error", e?.message || "Could not cancel"); }
      } },
    ]);
  };

  const toggleFavorite = async (workerId: string) => {
    if (!user) return;
    const saved = user.favorite_workers?.includes(workerId);
    try {
      if (saved) await api.removeFavorite(user.id, workerId); else await api.addFavorite(user.id, workerId);
      await refresh();
    } catch (e: any) { Alert.alert("Error", e?.message || "Could not update favourite"); }
  };

  const reportPeer = (reportedId: string) => {
    if (!user) return;
    router.push(`/safety?peerId=${reportedId}&postId=${post.id}`);
  };

  const markComplete = () => {
    setReviewOpen(true);
  };

  const submitReview = async () => {
    if (!user || !acceptedWorkerId) return;
    setSubmittingReview(true);
    try {
      await api.updateJobStatus(post.id, user.id, "completed");
      await api.createReview({
        post_id: post.id,
        to_user_id: acceptedWorkerId,
        from_user_id: user.id,
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      });
      setReviewOpen(false);
      setReviewComment("");
      setReviewRating(5);
      await load();
      Alert.alert("Thank you! 🙏", "Your review has been submitted.");
    } catch (e: any) {
      Alert.alert("Error", e?.message || "Failed");
    } finally {
      setSubmittingReview(false);
    }
  };

  const call = () => {
    if (post?.phone) Linking.openURL(`tel:+91${post.phone}`);
  };

  const openChat = (peerId: string) => {
    router.push(`/chat/${post.id}/${peerId}`);
  };

  if (loading || !post) {
    return (
      <SafeAreaView style={styles.center}><GlassBackdrop />
        <ActivityIndicator color={colors.brand} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}><GlassBackdrop />
      <View style={styles.header}>
        <Pressable testID="btn-back" onPress={() => router.back()} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Work Details</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 120 }}>
        <View style={styles.card}><GlassSurface />
          <View style={styles.rowBetween}>
            <View style={styles.chip}><Text style={styles.chipText}>{post.category_name}</Text></View>
            <Text style={styles.time}>{dayjs(post.created_at).format("DD MMM, HH:mm")}</Text>
          </View>
          <Text style={styles.who} testID="post-who">{post.user_name} needs help</Text>
          <Pressable onPress={() => router.push(`/person/${post.user_id}?postId=${post.id}`)}><Text style={{color: colors.brand, paddingVertical: 10}}>View customer profile & ratings</Text></Pressable>
          {user && user.id !== post.user_id && <Pressable onPress={() => router.push(`/safety?peerId=${post.user_id}&postId=${post.id}`)}><Text style={{color: colors.brand, paddingVertical: 10}}>Report / block account</Text></Pressable>}
          <Text style={styles.desc}>{post.description}</Text>

          <View style={styles.divider} />
          <Row icon="cash-outline" text={`₹${post.price}/Day${post.negotiable ? " (Negotiable)" : ""}`} />
          <Row icon="location-outline" text={`${post.address?.area || ""}${post.address?.area ? ", " : ""}${post.address?.city || ""}`} />
          <Row icon="people-outline" text={`${post.bids_count} Bids received`} />
          {post.urgency === "urgent" && <Row icon="flash" text="Urgent booking" />}
          {post.scheduled_date && <Row icon="calendar-outline" text={`${post.scheduled_date}${post.scheduled_time ? ` at ${post.scheduled_time}` : ""}`} />}
          {post.supplies_info && <Row icon="information-circle-outline" text={post.supplies_info} />}
          <Row icon="hourglass-outline" text={`Expires ${dayjs(post.expires_at).fromNow()}`} />
          {post.status !== "active" && (
            <View style={[styles.chip, { backgroundColor: colors.success, marginTop: spacing.md }]}>
              <Text style={[styles.chipText, { color: "#fff" }]}>{post.status.toUpperCase()}</Text>
            </View>
          )}
        </View>

        {post.photos?.length > 0 && <>
          <Text style={styles.sectionTitle}>Work Photos</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {post.photos.map((p: string) => <PrivateImage key={p} uri={p} style={styles.workPhoto} contentFit="cover" />)}
          </ScrollView>
        </>}

        <Text style={styles.sectionTitle}>{isOwner ? `Received Bids (${visibleBids.length})` : "Your Bid"}</Text>
        {visibleBids.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="chatbox-outline" size={30} color={colors.onSurfaceMuted} />
            <Text style={styles.emptyText}>{isOwner ? "No worker bids yet." : "You have not bid on this work yet."}</Text>
          </View>
        ) : (
          visibleBids.map((b) => (
            <View key={b.id} style={styles.bidCard} testID={`bid-${b.id}`}><GlassSurface />
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={styles.avatarSm}><Text style={styles.avatarText}>{b.worker_name[0]}</Text></View>
                  <View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={styles.bidName}>{b.worker_name}</Text>
                      {b.worker_verified && (
                        <View style={styles.tick} testID={`bid-verified-${b.id}`}>
                          <Ionicons name="checkmark" size={9} color="#fff" />
                        </View>
                      )}
                      {b.worker_is_premium && (
                        <View style={styles.proBadge} testID={`bid-pro-${b.id}`}>
                          <Ionicons name="star" size={9} color="#fff" />
                          <Text style={styles.proBadgeText}>PRO</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.bidStar}>★ {b.worker_rating?.toFixed(1) || "0.0"}</Text>
                  </View>
                </View>
                <Text style={styles.bidAmt}>₹{b.amount}</Text>
              </View>
              {b.message ? <Text style={styles.bidMsg}>{b.message}</Text> : null}

              {isOwner && b.status === "pending" && post.status === "active" && (
                <View style={styles.bidActions}>
                  <Pressable testID={`btn-accept-${b.id}`} onPress={() => acceptBid(b.id)} style={styles.acceptBtn}>
                    <Text style={styles.acceptText}>Accept</Text>
                  </Pressable>
                  <Pressable testID={`btn-chat-${b.id}`} onPress={() => openChat(b.worker_id)} style={styles.chatBtn}>
                    <Ionicons name="chatbubble-outline" size={14} color={colors.brand} />
                    <Text style={styles.chatText}>Chat</Text>
                  </Pressable>
                </View>
              )}
              {isOwner && (
                <View style={styles.bidActions}>
                  <Pressable testID={`btn-favorite-${b.id}`} onPress={() => toggleFavorite(b.worker_id)} style={styles.chatBtn}>
                    <Ionicons name={user?.favorite_workers?.includes(b.worker_id) ? "heart" : "heart-outline"} size={14} color={colors.brand} />
                    <Text style={styles.chatText}>{user?.favorite_workers?.includes(b.worker_id) ? "Saved" : "Favourite"}</Text>
                  </Pressable>
                  <Pressable testID={`btn-report-${b.id}`} onPress={() => reportPeer(b.worker_id)} style={styles.reportBtn}>
                    <Ionicons name="flag-outline" size={14} color={colors.error} /><Text style={styles.reportText}>Report</Text>
                  </Pressable>
                </View>
              )}
              {isOwner && b.status === "accepted" && post.status === "in_progress" && (
                <View style={styles.bidActions}>
                  <Pressable testID={`btn-chat-accepted-${b.id}`} onPress={() => openChat(b.worker_id)} style={styles.chatBtn}>
                    <Ionicons name="chatbubble-outline" size={14} color={colors.brand} />
                    <Text style={styles.chatText}>Chat</Text>
                  </Pressable>
                </View>
              )}
              {b.status !== "pending" && (
                <View style={[styles.statusPill, b.status === "accepted" ? styles.accepted : styles.rejected]}>
                  <Text style={styles.statusPillText}>{b.status.toUpperCase()}</Text>
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>

      {/* Bottom sticky actions */}
      <View style={styles.footer}>
        {isOwner && ["in_progress", "work_started"].includes(post.status) && acceptedWorkerId && !post.reviewed ? (
          <Pressable testID="btn-mark-complete" onPress={markComplete} style={[styles.cta, { backgroundColor: colors.success }]}>
            <Ionicons name="checkmark-done" size={18} color="#fff" />
            <Text style={styles.ctaText}>Mark as Complete & Review</Text>
          </Pressable>
        ) : isOwner && post.status === "active" ? (
          <Pressable testID="btn-cancel-work" onPress={cancelJob} style={[styles.cta, { backgroundColor: colors.error }]}> 
            <Ionicons name="close-circle" size={18} color={colors.onBrand} />
            <Text style={styles.ctaText}>Cancel Work Request</Text>
          </Pressable>
        ) : isOwner ? (
          <View style={[styles.cta, { backgroundColor: colors.divider }]}><Text style={[styles.ctaText, { color: colors.onSurfaceMuted }]}>Request {post.status}</Text></View>
        ) : !isWorker ? (
          <View style={[styles.cta, { backgroundColor: colors.divider }]}>
            <Text style={[styles.ctaText, { color: colors.onSurfaceMuted }]}>Customer Account</Text>
          </View>
        ) : post.status === "completed" ? (
          <View style={[styles.cta, { backgroundColor: colors.divider }]}>
            <Text style={[styles.ctaText, { color: colors.onSurfaceMuted }]}>Post Closed</Text>
          </View>
        ) : post.status === "in_progress" && post.accepted_worker_id === user?.id ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable testID="btn-chat-customer" onPress={() => openChat(post.user_id)} style={[styles.cta, { flex: 1, backgroundColor: colors.brandSecondary }]}>
              <Ionicons name="chatbubble" size={16} color={colors.onBrand} /><Text style={styles.ctaText}>Chat</Text>
            </Pressable>
            <Pressable testID="btn-start-work" onPress={startWork} style={[styles.cta, { flex: 1, backgroundColor: colors.success }]}>
              <Ionicons name="play" size={16} color={colors.onBrand} /><Text style={styles.ctaText}>Start Work</Text>
            </Pressable>
          </View>
        ) : post.status === "work_started" ? (
          <View style={[styles.cta, { backgroundColor: colors.divider }]}> 
            <Text style={[styles.ctaText, { color: colors.onSurfaceMuted }]}>Work Started · Awaiting Customer Completion</Text>
          </View>
        ) : post.contact_pref === "call" ? (
          <Pressable testID="btn-call" onPress={call} style={styles.cta}>
            <Ionicons name="call" size={18} color={colors.onBrand} />
            <Text style={styles.ctaText}>Call {post.user_name}</Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable testID="btn-chat-owner" onPress={() => openChat(post.user_id)} style={[styles.cta, { flex: 1, backgroundColor: colors.brandSecondary }]}>
              <Ionicons name="chatbubble" size={16} color={colors.onBrand} />
              <Text style={styles.ctaText}>Chat</Text>
            </Pressable>
            <Pressable
              testID="btn-place-bid"
              disabled={alreadyBid}
              onPress={() => setModalOpen(true)}
              style={[styles.cta, { flex: 1 }, alreadyBid && { opacity: 0.5 }]}
            >
              <Text style={styles.ctaText}>{alreadyBid ? "Bid Placed" : "Place Bid"}</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Bid modal */}
      <Modal visible={isWorker && modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Place your Bid</Text>
              <Text style={styles.label}>Your Price (₹/Day)</Text>
              <TextInput
                testID="input-bid-amount"
                value={bidAmt}
                onChangeText={(t) => setBidAmt(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
                placeholder={`e.g. ${post.price}`}
                placeholderTextColor={colors.onSurfaceMuted}
                style={styles.input}
              />
              <Text style={styles.label}>Message (optional)</Text>
              <TextInput
                testID="input-bid-msg"
                value={bidMsg}
                onChangeText={setBidMsg}
                multiline
                placeholder="Introduce yourself briefly..."
                placeholderTextColor={colors.onSurfaceMuted}
                style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.lg }}>
                <Pressable onPress={() => setModalOpen(false)} style={[styles.cta, { flex: 1, backgroundColor: colors.divider }]}>
                  <Text style={[styles.ctaText, { color: colors.onSurface }]}>Cancel</Text>
                </Pressable>
                <Pressable testID="btn-submit-bid" onPress={placeBid} disabled={placing} style={[styles.cta, { flex: 1 }]}>
                  {placing ? <ActivityIndicator color={colors.onBrand} /> : <Text style={styles.ctaText}>Submit Bid</Text>}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Review modal */}
      <Modal visible={reviewOpen} transparent animationType="slide" onRequestClose={() => setReviewOpen(false)}>
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>Rate the worker</Text>
              <Text style={{ fontSize: 12, color: colors.onSurfaceMuted, marginBottom: spacing.md }}>
                How was the experience? Your review helps others.
              </Text>
              <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginVertical: spacing.md }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} testID={`star-${n}`} onPress={() => setReviewRating(n)}>
                    <Ionicons
                      name={n <= reviewRating ? "star" : "star-outline"}
                      size={38}
                      color={colors.warning}
                    />
                  </Pressable>
                ))}
              </View>
              <TextInput
                testID="input-review"
                value={reviewComment}
                onChangeText={setReviewComment}
                placeholder="Share your feedback (optional)"
                placeholderTextColor={colors.onSurfaceMuted}
                multiline
                style={[styles.input, { minHeight: 80, textAlignVertical: "top" }]}
              />
              <View style={{ flexDirection: "row", gap: 10, marginTop: spacing.lg }}>
                <Pressable onPress={() => setReviewOpen(false)} style={[styles.cta, { flex: 1, backgroundColor: colors.divider }]}>
                  <Text style={[styles.ctaText, { color: colors.onSurface }]}>Cancel</Text>
                </Pressable>
                <Pressable testID="btn-submit-review" onPress={submitReview} disabled={submittingReview} style={[styles.cta, { flex: 1, backgroundColor: colors.success }]}>
                  {submittingReview ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaText}>Submit Review</Text>}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Row({ icon, text }: { icon: any; text: string }) {
  return (
    <View style={styles.iRow}>
      <Ionicons name={icon} size={15} color={colors.brand} />
      <Text style={styles.iText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" },
  header: {
    paddingHorizontal: spacing.xl, paddingVertical: spacing.md,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  back: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "700", color: colors.onSurface },
  card: {
    ...shadow.card,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  chip: { backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  chipText: { color: colors.brand, fontSize: 11, fontWeight: "800" },
  time: { fontSize: 11, color: colors.onSurfaceMuted },
  who: { fontSize: 18, fontWeight: "800", color: colors.onSurface, marginTop: spacing.md },
  desc: { fontSize: 14, color: colors.onSurface, marginTop: spacing.sm, lineHeight: 20 },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.md },
  iRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.sm },
  iText: { color: colors.onSurface, fontSize: 13 },

  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md, fontSize: 16, fontWeight: "700", color: colors.onSurface },
  empty: { alignItems: "center", padding: spacing.xl, gap: spacing.sm },
  emptyText: { color: colors.onSurfaceMuted, fontSize: 13 },

  bidCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm, ...shadow.card },
  avatarSm: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.brand, fontWeight: "800", fontSize: 14 },
  bidName: { fontSize: 14, fontWeight: "700", color: colors.onSurface },
  bidStar: { fontSize: 11, color: colors.warning, marginTop: 2 },
  proBadge: {
    backgroundColor: colors.warning,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
    flexDirection: "row", alignItems: "center", gap: 3,
  },
  proBadgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  tick: {
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: "#1D9BF0",
    alignItems: "center", justifyContent: "center",
  },
  bidAmt: { fontSize: 18, fontWeight: "800", color: colors.brand },
  bidMsg: { fontSize: 12, color: colors.onSurfaceMuted, marginTop: spacing.sm },
  bidActions: { flexDirection: "row", gap: 8, marginTop: spacing.md },
  reportBtn: { flex: 1, borderWidth: 1, borderColor: colors.error, paddingVertical: 10, borderRadius: radius.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 4 },
  reportText: { color: colors.error, fontWeight: "700", fontSize: 13 },
  acceptBtn: { flex: 1, backgroundColor: colors.success, paddingVertical: 10, borderRadius: radius.md, alignItems: "center" },
  acceptText: { color: colors.onBrand, fontWeight: "700", fontSize: 13 },
  chatBtn: { flex: 1, borderWidth: 1, borderColor: colors.brand, paddingVertical: 10, borderRadius: radius.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 4 },
  chatText: { color: colors.brand, fontWeight: "700", fontSize: 13 },
  statusPill: { marginTop: spacing.sm, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  accepted: { backgroundColor: "#DCFCE7" },
  rejected: { backgroundColor: "#FEE2E2" },
  statusPillText: { fontSize: 10, fontWeight: "800", color: colors.onSurface },

  footer: {
    padding: spacing.xl,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  cta: { backgroundColor: colors.brand, paddingVertical: 14, borderRadius: radius.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 6, ...shadow.fab },
  ctaText: { color: colors.onBrand, fontWeight: "700", fontSize: 15 },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: colors.surfaceSecondary, padding: spacing.xl, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.md },
  modalTitle: { fontSize: 18, fontWeight: "800", color: colors.onSurface, marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.onSurface, marginTop: spacing.md, marginBottom: spacing.xs },
  input: { backgroundColor: "transparent", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 12, fontSize: 14, color: colors.onSurface },
  workPhoto: { width: 180, height: 130, borderRadius: radius.md, backgroundColor: colors.border },
});

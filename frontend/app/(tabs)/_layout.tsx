import { GlassSurface } from "@/src/components/Glass";
import { Redirect, Tabs } from "expo-router";
import { View, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, shadow } from "@/src/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/auth";

export default function TabsLayout() {
  const { user, loading } = useAuth();
  const insets = useSafeAreaInsets();
  if (loading) return null;
  if (!user) return <Redirect href="/onboarding" />;
  const isWorker = user?.role === "worker";
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: {backgroundColor: colors.surface},
          tabBarBackground: () => <GlassSurface />,
          tabBarActiveTintColor: colors.brand,
          tabBarInactiveTintColor: colors.onSurfaceMuted,
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarStyle: {
    ...shadow.card,
            backgroundColor: "rgba(25,45,60,0.65)",
            position: "absolute",
            left: 14, right: 14, bottom: Platform.OS === "android" ? insets.bottom + 10 : 14,
            borderRadius: 28,
            overflow: "hidden",
            borderTopWidth: 1,
            height: Platform.OS === "ios" ? 76 : 66,
            paddingTop: 6,
            paddingBottom: Platform.OS === "ios" ? 16 : 10,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: isWorker ? "Find Work" : "Home",
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? "home" : "home-outline"} color={color} size={22} />
            ),
          }}
        />
        <Tabs.Screen
          name="my-work"
          options={{
            title: isWorker ? "My Bids" : "My Requests",
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? "briefcase" : "briefcase-outline"} color={color} size={22} />
            ),
          }}
        />
        <Tabs.Screen name="chats" options={{ title: "Chat", tabBarIcon: ({color, focused}) => <Ionicons name={focused ? "chatbubbles" : "chatbubbles-outline"} color={color} size={22}/> }}/>
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? "person" : "person-outline"} color={color} size={22} />
            ),
          }}
        />
      </Tabs>
      {Platform.OS === "android" && <View pointerEvents="none" style={{position: "absolute", left: 0, right: 0, bottom: 0, height: insets.bottom + 10, backgroundColor: colors.surface}} />}



    </View>
  );
}


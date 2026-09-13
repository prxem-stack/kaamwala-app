import * as Location from "expo-location";
import { Alert, Linking, Platform } from "react-native";

export type Coords = { latitude: number; longitude: number };
export type ResolvedLocation = {
  coords: Coords;
  city?: string;
  state?: string;
  pincode?: string;
};

export async function requestAndGetLocation(): Promise<ResolvedLocation | null> {
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      const req = await Location.requestForegroundPermissionsAsync();
      perm = req;
    }
    if (perm.status !== "granted") {
      if (!perm.canAskAgain) {
        Alert.alert(
          "Location permission needed",
          "Enable location access in Settings to auto-fill your address.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ]
        );
      } else {
        Alert.alert("Permission denied", "We couldn't access your location.");
      }
      return null;
    }
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Platform.OS === "ios" ? Location.Accuracy.Balanced : Location.Accuracy.Low,
    });
    const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    // Reverse geocode
    let city, state, pincode;
    try {
      const rev = await Location.reverseGeocodeAsync(coords);
      if (rev && rev[0]) {
        city = rev[0].city || rev[0].subregion || rev[0].district || undefined;
        state = rev[0].region || undefined;
        pincode = rev[0].postalCode || undefined;
      }
    } catch {}
    return { coords, city, state, pincode };
  } catch (e: any) {
    Alert.alert("Location error", e?.message || "Could not get location");
    return null;
  }
}

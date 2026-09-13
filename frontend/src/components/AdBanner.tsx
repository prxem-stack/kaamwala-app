import { HouseAd } from "./HouseAd";

// TypeScript and unsupported platforms resolve this fallback. Metro selects
// AdBanner.native.tsx or AdBanner.web.tsx for the actual target platform.
export function AdBanner() {
  return <HouseAd />;
}

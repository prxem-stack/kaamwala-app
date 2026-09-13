import mobileAds, { AdsConsent, MaxAdContentRating } from 'react-native-google-mobile-ads';

let ready: Promise<boolean> | undefined;
// UMP must permit requests before SDK initialization. Fail closed on consent errors.
export function prepareAds(): Promise<boolean> {
  if (__DEV__) return Promise.resolve(false);
  if (!ready) ready = (async () => {
    try {
      const consent = await AdsConsent.gatherConsent();
      if (!consent.canRequestAds) return false;
      await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
      await mobileAds().initialize();
      return true;
    } catch { return false; }
  })();
  return ready;
}
export function resetAdConsentSession() { ready = undefined; }

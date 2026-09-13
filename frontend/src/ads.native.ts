import mobileAds, { AdsConsent, MaxAdContentRating } from 'react-native-google-mobile-ads';

let ready: Promise<boolean> | undefined;
export function logAdStatus(stage: string, error?: unknown) {
  const code = (error as {code?: unknown})?.code;
  console.info('[KaamWalaAds]', stage, typeof code === 'string' ? code : '');
}
// UMP must permit requests before SDK initialization. Fail closed on consent errors.
export function prepareAds(): Promise<boolean> {
  if (__DEV__) return Promise.resolve(false);
  if (!ready) ready = (async () => {
    try {
      const consent = await AdsConsent.gatherConsent();
      if (!consent.canRequestAds) { logAdStatus('consent-not-ready'); return false; }
      await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
      await mobileAds().initialize();
      logAdStatus("sdk-ready");
      return true;
    } catch (error) { logAdStatus("consent-or-init-error", error); return false; }
  })();
  const attempt = ready;
  return attempt.then(ok => { if (!ok && ready === attempt) ready = undefined; return ok; });
}
export function resetAdConsentSession() { ready = undefined; }

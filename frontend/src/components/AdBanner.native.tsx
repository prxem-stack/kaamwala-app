import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { NativeAd, NativeAdView, NativeAsset, NativeAssetType, NativeMediaView, NativeMediaAspectRatio } from 'react-native-google-mobile-ads';
import { prepareAds, logAdStatus } from '../ads.native';
import { colors } from '../theme';

// KaamWala-owned production units. No test-unit fallback in shipped builds.
const UNIT = Platform.OS === 'ios' ? 'ca-app-pub-7658767097946231/4337840376' : 'ca-app-pub-7658767097946231/8152340180';
export function AdBanner() {
  const focused = useIsFocused();
  const [ad, setAd] = useState<NativeAd | null>(null);
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    let loaded: NativeAd | undefined;
    void (async () => {
      if (!await prepareAds() || cancelled) return;
      try {
        logAdStatus("requesting-native");
        loaded = await NativeAd.createForAdRequest(UNIT, {
          requestNonPersonalizedAdsOnly: true,
          aspectRatio: NativeMediaAspectRatio.LANDSCAPE,
          startVideoMuted: true,
        });
        if (cancelled) loaded.destroy(); else { logAdStatus("native-loaded"); setAd(loaded); }
      } catch (error) { logAdStatus("native-load-error", error); }
    })();
    return () => { cancelled = true; loaded?.destroy(); setAd(null); };
  }, [focused]);
  if (!ad || !focused) return null;
  return <NativeAdView nativeAd={ad} style={s.card}>
    <Text style={s.label}>Ad · Sponsored</Text>
    <View style={s.header}>
      {ad.icon && <NativeAsset assetType={NativeAssetType.ICON}><Image source={{uri: ad.icon.url}} style={s.icon}/></NativeAsset>}
      <View style={{flex:1}}>
        <NativeAsset assetType={NativeAssetType.HEADLINE}><Text style={s.title}>{ad.headline}</Text></NativeAsset>
        {!!ad.advertiser && <NativeAsset assetType={NativeAssetType.ADVERTISER}><Text style={s.body}>{ad.advertiser}</Text></NativeAsset>}
      </View>
    </View>
    <NativeMediaView resizeMode="contain" style={{width:'100%',height:180}}/>
    {!!ad.body && <NativeAsset assetType={NativeAssetType.BODY}><Text style={s.body}>{ad.body}</Text></NativeAsset>}
    {!!ad.callToAction && <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}><Text style={s.cta}>{ad.callToAction}</Text></NativeAsset>}
  </NativeAdView>;
}
const s=StyleSheet.create({
  card:{marginVertical:24,padding:16,gap:12,borderWidth:1,borderColor:colors.border,borderRadius:18,backgroundColor:colors.surface},
  label:{fontSize:12,color:colors.onSurfaceMuted,paddingRight:40,minHeight:22},
  header:{flexDirection:'row',alignItems:'center',gap:12},icon:{width:48,height:48,borderRadius:8},
  title:{fontSize:17,fontWeight:'700',color:colors.onSurface},body:{fontSize:14,lineHeight:21,color:colors.onSurfaceMuted},
  cta:{padding:14,textAlign:'center',fontWeight:'700',color:colors.onBrand,backgroundColor:colors.brand,borderRadius:10},
});

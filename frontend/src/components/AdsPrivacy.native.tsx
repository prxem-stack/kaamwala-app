import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } from 'react-native-google-mobile-ads';
import { resetAdConsentSession } from '../ads.native';
import { colors } from '../theme';
export function AdsPrivacy() {
 const [busy,setBusy]=useState(false);
 const open=async()=>{setBusy(true);try{
   const info=await AdsConsent.requestInfoUpdate();
   if(info.privacyOptionsRequirementStatus===AdsConsentPrivacyOptionsRequirementStatus.REQUIRED) await AdsConsent.showPrivacyOptionsForm();
   else Alert.alert('Ad privacy','Ads are requested without personalization. Google does not currently require an additional privacy choices form for this device. See Privacy Policy for details.');
   resetAdConsentSession();
 }catch{Alert.alert('Ad privacy','Privacy choices could not load. Please try again when connected.');}finally{setBusy(false);}};
 return <Pressable disabled={busy} onPress={open} style={{padding:18}}><Text style={{color:colors.brand,textAlign:'center'}}>{busy?'Loading…':'Ad privacy choices'}</Text></Pressable>;
}

import { StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

/** Decorative only: never intercept taps or enter the accessibility tree. */
export function GlassSurface() {
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.surface}>
    <BlurView tint="dark" intensity={24} style={StyleSheet.absoluteFillObject}/>
    <LinearGradient colors={['rgba(158,218,245,0.16)','rgba(38,65,82,0.08)','rgba(12,24,34,0.16)']} style={StyleSheet.absoluteFillObject}/>
  </View>;
}
export function GlassBackdrop() {
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFillObject,{backgroundColor:'#0C1017',overflow:'hidden'}]}>
   <View style={[styles.orb,{backgroundColor:'#43EAFF',top:'8%',left:'-25%'}]}/>
   <View style={[styles.orb,{backgroundColor:'#B6FF3B',top:'42%',right:'-35%',opacity:0.1}]}/>
   <View style={[styles.orb,{backgroundColor:'#43EAFF',bottom:'-15%',left:'8%',opacity:0.08}]}/>
   <BlurView tint="dark" intensity={90} style={StyleSheet.absoluteFillObject}/>
   <LinearGradient colors={['rgba(12,16,23,0.18)','rgba(12,16,23,0.48)']} style={StyleSheet.absoluteFillObject}/>
 </View>;
}
const styles=StyleSheet.create({surface:{...StyleSheet.absoluteFillObject,borderRadius:24,overflow:'hidden'},orb:{position:'absolute',width:400,height:400,borderRadius:200,opacity:0.13}});

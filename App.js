import React, { useEffect, useRef, useState } from 'react';
import {
  SafeAreaView, View, Text, TextInput, ScrollView, Pressable,
  StyleSheet, StatusBar, KeyboardAvoidingView, Platform, Animated,
  Alert, ActivityIndicator
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

const API_URL = (process.env.EXPO_PUBLIC_MAYA_API_URL || 'https://mayaai10.vercel.app').replace(/\/$/, '');
const STORAGE_KEY = '@biswas_maya_chat_v1';
const C = { bg:'#080B13', surface:'#111722', surface2:'#182230', line:'#273342', text:'#F5F7FA', muted:'#94A2B4', mint:'#A6F0D5', mintDark:'#193D36', lilac:'#C7B8FF', coral:'#F2B6A0', green:'#73D6A7' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert:true, shouldPlaySound:true, shouldSetBadge:false,
    shouldShowBanner:true, shouldShowList:true
  })
});

function MayaOrb({ size=116 }) {
  const pulse=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(pulse,{toValue:1,duration:2200,useNativeDriver:true}),
      Animated.timing(pulse,{toValue:0,duration:2200,useNativeDriver:true})
    ]));
    loop.start(); return ()=>loop.stop();
  },[pulse]);
  const scale=pulse.interpolate({inputRange:[0,1],outputRange:[1,1.055]});
  const opacity=pulse.interpolate({inputRange:[0,1],outputRange:[0.22,0.55]});
  return <View style={{width:size+34,height:size+34,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={{position:'absolute',width:size+28,height:size+28,borderRadius:(size+28)/2,backgroundColor:C.mint,opacity,transform:[{scale}]}}/>
    <Animated.View style={{width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',backgroundColor:'#244B48',borderWidth:1,borderColor:'#B8F5E0',transform:[{scale}],shadowColor:C.mint,shadowOpacity:0.35,shadowRadius:25,elevation:12}}>
      <View style={{width:size*.72,height:size*.72,borderRadius:size,backgroundColor:'#122A2B',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#77CBB2'}}>
        <Text style={{fontSize:size*.34,color:'#D9FFF1',fontWeight:'300'}}>✳</Text>
      </View>
    </Animated.View>
  </View>;
}
function PrimaryButton({title,onPress,secondary=false,disabled=false,small=false}) {
  return <Pressable onPress={onPress} disabled={disabled} style={[s.button,secondary&&s.buttonSecondary,small&&s.buttonSmall,disabled&&{opacity:.45}]}>
    <Text style={[s.buttonText,secondary&&{color:C.text},small&&{fontSize:12}]}>{title}</Text>
  </Pressable>;
}
function Tab({icon,label,active,onPress}) {
  return <Pressable onPress={onPress} style={s.tab}>
    <Text style={[s.tabIcon,{color:active?C.mint:C.muted}]}>{icon}</Text>
    <Text style={[s.tabLabel,{color:active?C.mint:C.muted,fontWeight:active?'800':'600'}]}>{label}</Text>
    {active?<View style={s.tabDot}/>:null}
  </Pressable>;
}
function Header({title,sub,onBack}) {
  return <View style={s.header}>
    {onBack?<Pressable onPress={onBack} style={s.backButton}><Text style={s.backText}>‹</Text></Pressable>:null}
    <View style={{flex:1}}><Text style={s.headerTitle}>{title}</Text>{sub?<Text style={s.headerSub}>{sub}</Text>:null}</View>
    <View style={s.headerMark}><Text style={{color:C.mint,fontSize:17}}>✳</Text></View>
  </View>;
}

export default function App() {
  const [screen,setScreen]=useState('intro');
  const [message,setMessage]=useState('');
  const [messages,setMessages]=useState([{from:'maya',text:'হ্যালো! আমি Maya। তোমার কথা শুনতে আর পাশে থাকতে এসেছি। আজ কেমন আছো?'}]);
  const [busy,setBusy]=useState(false);
  const [listening,setListening]=useState(false);
  const [notificationOn,setNotificationOn]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [lastError,setLastError]=useState('');

  useEffect(()=>{const t=setTimeout(()=>setScreen('home'),2300);return()=>clearTimeout(t);},[]);
  useEffect(()=>{
    let alive=true;
    (async()=>{
      try{
        const raw=await AsyncStorage.getItem(STORAGE_KEY);
        if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed)&&parsed.length&&alive)setMessages(parsed.slice(-100));}
        const scheduled=await AsyncStorage.getItem('@maya_daily_notification');
        if(alive)setNotificationOn(scheduled==='yes');
      }catch(e){}
      if(alive)setLoaded(true);
    })();
    return()=>{alive=false;};
  },[]);
  useEffect(()=>{if(loaded)AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(messages.slice(-100))).catch(()=>{});},[messages,loaded]);

  useSpeechRecognitionEvent('start',()=>{setListening(true);setLastError('');});
  useSpeechRecognitionEvent('end',()=>setListening(false));
  useSpeechRecognitionEvent('error',e=>{setListening(false);setLastError(String(e?.message||e?.error||'মাইক্রোফোন চালু করা যায়নি।'));});
  useSpeechRecognitionEvent('result',e=>{const r=e?.results?.[e.resultIndex??0];const t=r?.[0]?.transcript;if(t)setMessage(String(t));});

  const speak=(text)=>{Speech.stop();Speech.speak(text,{language:'bn-BD',rate:.94,pitch:1.02});};
  const send=async(overrideText)=>{
    const clean=String(overrideText??message).trim();if(!clean||busy)return;
    const next=[...messages,{from:'you',text:clean}].slice(-30);
    setMessages(next);setMessage('');setBusy(true);setLastError('');
    try{
      const history=next.slice(-20).map(m=>({role:m.from==='maya'?'model':'user',text:m.text}));
      const response=await fetch(API_URL+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'সার্ভারে সমস্যা হয়েছে');
      const reply=data.reply||'একটু পরে আবার বলো।';
      setMessages(old=>[...old,{from:'maya',text:reply}].slice(-100));
      if(screen==='voice')speak(reply);
    }catch(e){
      setMessages(old=>[...old,{from:'maya',text:'এই মুহূর্তে সংযোগ হচ্ছে না। একটু পরে আবার চেষ্টা করি?'}].slice(-100));
      setLastError(e?.message||'সংযোগে সমস্যা হয়েছে');
    }finally{setBusy(false);}
  };
  const startListening=async()=>{
    try{
      const p=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if(!p.granted){Alert.alert('মাইক্রোফোন অনুমতি','Maya-র সঙ্গে কথা বলতে মাইক্রোফোন ব্যবহারের অনুমতি দিন।');return;}
      if(!ExpoSpeechRecognitionModule.isRecognitionAvailable()){Alert.alert('Voice service পাওয়া যায়নি','ফোনে Google Speech Recognition চালু বা ইনস্টল করুন।');return;}
      Speech.stop();ExpoSpeechRecognitionModule.start({lang:'bn-BD',interimResults:true,continuous:false,maxAlternatives:1});
    }catch(e){setLastError(e?.message||'Voice চালু করা যায়নি');}
  };
  const stopListening=()=>{try{ExpoSpeechRecognitionModule.stop();}catch(e){setListening(false);}};
  const enableReminder=async()=>{
    try{
      let status=(await Notifications.getPermissionsAsync()).status;
      if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
      if(status!=='granted'){Alert.alert('অনুমতি প্রয়োজন','ফোনের Settings থেকে notification অনুমতি চালু করুন।');return;}
      await Notifications.setNotificationChannelAsync('maya-reminders',{name:'Maya reminders',importance:Notifications.AndroidImportance.DEFAULT,vibrationPattern:[0,250,250,250],lightColor:'#A6F0D5'});
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.scheduleNotificationAsync({content:{title:'Maya তোমাকে মনে করছে 💚',body:'সময় পেলে এসো, দুজনে গল্প করি।',sound:true},trigger:{hour:9,minute:0,repeats:true,channelId:'maya-reminders'}});
      await AsyncStorage.setItem('@maya_daily_notification','yes');setNotificationOn(true);Alert.alert('চালু হয়েছে','প্রতিদিন সকাল ৯টায় reminder আসবে।');
    }catch(e){Alert.alert('সমস্যা হয়েছে',e?.message||'Reminder সেট করা যায়নি।');}
  };
  const disableReminder=async()=>{await Notifications.cancelAllScheduledNotificationsAsync();await AsyncStorage.setItem('@maya_daily_notification','no');setNotificationOn(false);Alert.alert('বন্ধ হয়েছে','দৈনিক reminder বন্ধ করা হয়েছে।');};
  const clearMemory=()=>Alert.alert('স্মৃতি মুছবে?','এই ফোনে সংরক্ষিত কথোপকথন মুছে যাবে।',[
    {text:'না',style:'cancel'},
    {text:'মুছে ফেলো',style:'destructive',onPress:async()=>{const starter=[{from:'maya',text:'আমাদের নতুন গল্প শুরু হোক। আজ কেমন আছো?'}];setMessages(starter);await AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(starter));}}
  ]);

  if(screen==='intro')return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.intro}>
      <View style={s.brandPill}><View style={s.onlineDot}/><Text style={s.eyebrow}>YOUR PERSONAL AI COMPANION</Text></View>
      <MayaOrb size={156}/>
      <Text style={s.logo}>MAYA</Text>
      <Text style={s.introBangla}>তোমার নিজের AI সঙ্গী</Text>
      <Text style={s.introSub}>কথা • যত্ন • প্রতিদিনের মুহূর্ত</Text>
      <View style={s.loader}><View style={s.loaderFill}/></View>
    </View>
  </SafeAreaView>;

  const home=<ScrollView contentContainerStyle={s.homeContent} showsVerticalScrollIndicator={false}>
    <View style={s.homeTop}>
      <View><Text style={s.eyebrow}>SUNDAY, YOUR SPACE</Text><Text style={s.greeting}>হ্যালো, বন্ধু <Text style={{color:C.mint}}>✳</Text></Text></View>
      <Pressable onPress={()=>setScreen('settings')} style={s.avatar}><Text style={s.avatarText}>ত</Text></Pressable>
    </View>
    <View style={s.heroCard}>
      <View style={s.heroGlow}/>
      <View style={s.heroTopline}><View style={s.onlinePill}><View style={s.onlineDot}/><Text style={s.onlineText}>MAYA IS HERE</Text></View><Text style={s.heroTiny}>✦  YOUR COMPANION</Text></View>
      <MayaOrb size={138}/>
      <Text style={s.heroTitle}>আমি Maya</Text>
      <Text style={s.heroCopy}>তোমার মনের কথা বলো।{'\n'}আমি মন দিয়ে শুনছি।</Text>
      <PrimaryButton title="চলো কথা বলি   ↗" onPress={()=>setScreen('chat')}/>
    </View>
    <View style={s.sectionRow}><Text style={s.sectionTitle}>তোমার জন্য</Text><Text style={s.sectionHint}>EXPLORE</Text></View>
    <View style={s.featureGrid}>
      <Pressable onPress={()=>setScreen('chat')} style={[s.featureCard,{backgroundColor:'#182B2A'}]}><View style={[s.featureIcon,{backgroundColor:'#254B43'}]}><Text style={{color:C.mint,fontSize:21}}>✧</Text></View><Text style={s.featureTitle}>কথা বলি</Text><Text style={s.featureSub}>AI-এর সঙ্গে আড্ডা</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('voice')} style={[s.featureCard,{backgroundColor:'#28243A'}]}><View style={[s.featureIcon,{backgroundColor:'#40375A'}]}><Text style={{color:C.lilac,fontSize:21}}>◉</Text></View><Text style={s.featureTitle}>ভয়েস</Text><Text style={s.featureSub}>কথা বলো, শুনে নাও</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('memory')} style={[s.featureCard,{backgroundColor:'#342923'}]}><View style={[s.featureIcon,{backgroundColor:'#594033'}]}><Text style={{color:C.coral,fontSize:21}}>♡</Text></View><Text style={s.featureTitle}>আমাদের স্মৃতি</Text><Text style={s.featureSub}>তোমার কথার সংগ্রহ</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('settings')} style={[s.featureCard,{backgroundColor:'#202D3B'}]}><View style={[s.featureIcon,{backgroundColor:'#34485A'}]}><Text style={{color:'#A8D6F2',fontSize:21}}>⚙</Text></View><Text style={s.featureTitle}>সেটিংস</Text><Text style={s.featureSub}>নিজের মতো সাজাও</Text><Text style={s.featureArrow}>↗</Text></Pressable>
    </View>
    <View style={s.quoteCard}><Text style={s.quoteMark}>“</Text><Text style={s.quoteText}>কখনো কখনো শুধু একজন মন দিয়ে শুনলেই দিনটা সুন্দর হয়ে যায়।</Text><Text style={s.quoteBy}>— MAYA</Text></View>
  </ScrollView>;

  const chat=<KeyboardAvoidingView style={s.chatRoot} behavior={Platform.OS==='ios'?'padding':'height'}>
    <Header title="Maya-র সঙ্গে কথা" sub="তোমার কথা মন দিয়ে শুনছি" onBack={()=>setScreen('home')}/>
    <ScrollView style={s.chatScroll} contentContainerStyle={s.chatList} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={s.chatWelcome}><MayaOrb size={48}/><Text style={s.chatWelcomeTitle}>হাই, আমি Maya 💚</Text><Text style={s.chatWelcomeSub}>যা ইচ্ছে বলতে পারো।</Text></View>
      {messages.map((m,i)=><View key={i} style={[s.bubble,m.from==='you'?s.mine:s.theirs]}><Text style={[s.bubbleText,m.from==='you'&&{color:'#10221E'}]}>{m.text}</Text>{m.from==='maya'?<Pressable onPress={()=>speak(m.text)} style={s.listenLink}><Text style={s.listenText}>▶  শুনে নাও</Text></Pressable>:null}</View>)}
      {busy?<View style={s.typingRow}><ActivityIndicator color={C.mint}/><Text style={s.typing}>Maya ভাবছে...</Text></View>:null}
      {lastError?<Text style={s.errorText}>{lastError}</Text>:null}
    </ScrollView>
    <View style={s.composer}><TextInput value={message} onChangeText={setMessage} placeholder="Maya-কে কিছু বলো..." placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={()=>send()} disabled={busy||!message.trim()} style={[s.send,(busy||!message.trim())&&{opacity:.4}]}><Text style={s.sendText}>↑</Text></Pressable></View>
  </KeyboardAvoidingView>;

  const voice=<View style={s.voiceScreen}>
    <Header title="Maya Voice" sub="বাংলায় কথা বলো" onBack={()=>{stopListening();Speech.stop();setScreen('home');}}/>
    <View style={s.voiceCenter}>
      <View style={s.voiceOrbWrap}><MayaOrb size={174}/></View>
      <View style={s.onlinePill}><View style={s.onlineDot}/><Text style={s.onlineText}>{listening?'LISTENING TO YOU':'VOICE COMPANION'}</Text></View>
      <Text style={s.voiceTitle}>{listening?'আমি শুনছি…':'চলো কথা বলি'}</Text>
      <Text style={s.voiceCopy}>মাইক্রোফোনে কথা বলো। তোমার কথা লিখে নিলে পাঠিয়ে দাও, Maya উত্তর শোনাবে।</Text>
      <View style={s.voiceButtons}><PrimaryButton title={listening?'শোনা বন্ধ করো':'🎙  কথা বলো'} onPress={listening?stopListening:startListening}/><PrimaryButton title="উত্তর পাঠাও  ↑" onPress={()=>send()} secondary disabled={!message.trim()||busy}/></View>
      {busy?<ActivityIndicator color={C.mint} style={{marginTop:18}}/>:null}
      {lastError?<Text style={s.errorText}>{lastError}</Text>:null}
    </View>
    <View style={s.composer}><TextInput value={message} onChangeText={setMessage} placeholder="শোনা কথা এখানে দেখা যাবে…" placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={()=>send()} style={s.send}><Text style={s.sendText}>↑</Text></Pressable></View>
  </View>;

  const memory=<ScrollView contentContainerStyle={s.pageContent}>
    <Header title="আমাদের স্মৃতি" sub="তোমার কথাগুলো এখানে থাকে" onBack={()=>setScreen('home')}/>
    <View style={s.memoryHero}><View style={s.memoryIcon}><Text style={{fontSize:28,color:C.coral}}>♡</Text></View><Text style={s.memoryCount}>{messages.length}</Text><Text style={s.memoryLabel}>সংরক্ষিত কথোপকথন</Text><Text style={s.memoryInfo}>এই মুহূর্তে কথোপকথন তোমার ফোনেই রাখা হচ্ছে। Cloud sync এখনো চালু হয়নি।</Text></View>
    <Text style={s.sectionTitle}>তোমার নিয়ন্ত্রণ</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>স্মৃতি মুছে ফেলো</Text><Text style={s.settingSub}>এই ফোনে সংরক্ষিত সব চ্যাট মুছে যাবে।</Text><PrimaryButton title="সব স্মৃতি মুছে ফেলো" secondary onPress={clearMemory}/></View>
    <PrimaryButton title="কথোপকথন দেখো  ↗" onPress={()=>setScreen('chat')}/>
  </ScrollView>;

  const settings=<ScrollView contentContainerStyle={s.pageContent}>
    <Header title="সেটিংস" sub="Maya-কে নিজের মতো রাখো" onBack={()=>setScreen('home')}/>
    <View style={s.profileCard}><View style={s.profileAvatar}><Text style={{color:C.bg,fontWeight:'900',fontSize:24}}>ত</Text></View><View style={{flex:1}}><Text style={s.profileName}>তোমার MAYA</Text><Text style={s.profileSub}>Personal AI Companion</Text></View><Text style={{color:C.mint}}>✳</Text></View>
    <Text style={s.sectionTitle}>পছন্দ ও নোটিফিকেশন</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>দৈনিক reminder</Text><Text style={s.settingSub}>প্রতিদিন সকাল ৯টায় Maya-র স্থানীয় notification।</Text><PrimaryButton title={notificationOn?'Reminder বন্ধ করো':'Reminder চালু করো'} onPress={notificationOn?disableReminder:enableReminder} secondary/></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>কথোপকথনের ভাষা</Text><Text style={s.settingSub}>বাংলা ও ইংরেজিতে কথা বলতে পারো। Voice input বাংলা (বাংলাদেশ) ব্যবহার করে।</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>অ্যাপের তথ্য</Text><Text style={s.settingSub}>MAYA AI • Android companion • Gemini chat service</Text></View>
  </ScrollView>;

  const active=['chat','voice'].includes(screen)?'chat':screen;
  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.appBody}>{screen==='chat'?chat:screen==='voice'?voice:screen==='memory'?memory:screen==='settings'?settings:home}</View>
    {screen!=='chat'&&screen!=='voice'?<View style={s.tabBar}>
      <Tab icon="⌂" label="হোম" active={screen==='home'} onPress={()=>setScreen('home')}/>
      <Tab icon="✧" label="চ্যাট" active={screen==='chat'} onPress={()=>setScreen('chat')}/>
      <Tab icon="◉" label="ভয়েস" active={screen==='voice'} onPress={()=>setScreen('voice')}/>
      <Tab icon="♡" label="স্মৃতি" active={screen==='memory'} onPress={()=>setScreen('memory')}/>
      <Tab icon="⚙" label="সেটিংস" active={screen==='settings'} onPress={()=>setScreen('settings')}/>
    </View>:null}
  </SafeAreaView>;
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:C.bg},appBody:{flex:1},
  intro:{flex:1,alignItems:'center',justifyContent:'center',padding:24,backgroundColor:C.bg},
  brandPill:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:30,paddingHorizontal:14,paddingVertical:9,marginBottom:38},
  eyebrow:{color:C.muted,fontSize:9,fontWeight:'900',letterSpacing:2.2},
  onlineDot:{width:6,height:6,borderRadius:3,backgroundColor:C.mint},
  logo:{fontSize:42,fontWeight:'900',letterSpacing:12,color:C.text,marginTop:8,marginLeft:12},
  introBangla:{fontSize:16,fontWeight:'800',color:C.mint,marginTop:10},
  introSub:{fontSize:11,color:C.muted,marginTop:12,letterSpacing:1},
  loader:{width:112,height:3,backgroundColor:C.line,borderRadius:9,marginTop:34,overflow:'hidden'},
  loaderFill:{width:'78%',height:3,backgroundColor:C.mint,borderRadius:9},
  homeContent:{padding:20,paddingBottom:30},
  homeTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:10,marginBottom:22},
  greeting:{fontSize:27,fontWeight:'900',color:C.text,marginTop:8},
  avatar:{width:43,height:43,borderRadius:16,backgroundColor:'#D4F3E7',alignItems:'center',justifyContent:'center'},
  avatarText:{color:'#17372F',fontSize:18,fontWeight:'900'},
  heroCard:{backgroundColor:'#172923',borderRadius:30,borderWidth:1,borderColor:'#315348',padding:20,alignItems:'center',overflow:'hidden'},
  heroGlow:{position:'absolute',width:260,height:260,borderRadius:150,backgroundColor:'#4A9C7D',opacity:.09,top:40},
  heroTopline:{width:'100%',flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},
  onlinePill:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'#24483D',paddingHorizontal:11,paddingVertical:7,borderRadius:30},
  onlineText:{fontSize:9,color:C.mint,fontWeight:'900',letterSpacing:1.1},
  heroTiny:{fontSize:8,color:'#8BA99D',letterSpacing:1,fontWeight:'800'},
  heroTitle:{fontSize:25,color:C.text,fontWeight:'900',marginTop:2},
  heroCopy:{fontSize:13,color:'#B8C9C1',lineHeight:22,textAlign:'center',marginTop:8,marginBottom:18},
  button:{backgroundColor:C.mint,borderRadius:16,minHeight:48,paddingHorizontal:23,alignItems:'center',justifyContent:'center',alignSelf:'stretch'},
  buttonSecondary:{backgroundColor:C.surface2,borderWidth:1,borderColor:C.line},
  buttonSmall:{minHeight:38,paddingHorizontal:14},
  buttonText:{color:'#10251E',fontSize:14,fontWeight:'900'},
  sectionRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:27,marginBottom:13},
  sectionTitle:{color:C.text,fontSize:17,fontWeight:'900',marginBottom:13},
  sectionHint:{color:C.muted,fontSize:9,fontWeight:'900',letterSpacing:2},
  featureGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:11},
  featureCard:{width:'48.4%',minHeight:142,borderRadius:22,padding:14,borderWidth:1,borderColor:'#ffffff10'},
  featureIcon:{width:40,height:40,borderRadius:14,alignItems:'center',justifyContent:'center',marginBottom:12},
  featureTitle:{color:C.text,fontSize:14,fontWeight:'900'},
  featureSub:{color:'#A5B0BC',fontSize:10,marginTop:5},
  featureArrow:{position:'absolute',right:14,top:17,color:'#D0DED7',fontSize:15},
  quoteCard:{marginTop:17,padding:17,borderRadius:20,backgroundColor:C.surface,borderWidth:1,borderColor:C.line},
  quoteMark:{fontSize:30,color:C.mint,height:25,fontWeight:'900'},
  quoteText:{fontSize:13,color:'#D7E0E7',lineHeight:22},
  quoteBy:{fontSize:9,color:C.mint,letterSpacing:2,fontWeight:'900',marginTop:10},
  tabBar:{height:68,backgroundColor:'#0E141E',borderTopWidth:1,borderTopColor:C.line,flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:5,paddingBottom:Platform.OS==='android'?3:0},
  tab:{flex:1,alignItems:'center',justifyContent:'center',height:60,gap:3},
  tabIcon:{fontSize:20,height:24},
  tabLabel:{fontSize:9},
  tabDot:{width:4,height:4,borderRadius:2,backgroundColor:C.mint,marginTop:1},
  header:{height:72,flexDirection:'row',alignItems:'center',paddingHorizontal:18,gap:10,borderBottomWidth:1,borderBottomColor:C.line},
  backButton:{width:32,height:42,justifyContent:'center'},
  backText:{fontSize:34,color:C.mint},
  headerTitle:{fontSize:17,fontWeight:'900',color:C.text},
  headerSub:{fontSize:10,color:C.muted,marginTop:3},
  headerMark:{width:36,height:36,borderRadius:13,backgroundColor:'#1B342F',alignItems:'center',justifyContent:'center'},
  chatRoot:{flex:1},
  chatScroll:{flex:1},
  chatList:{padding:16,paddingBottom:24,flexGrow:1},
  chatWelcome:{alignItems:'center',paddingVertical:18,marginBottom:8},
  chatWelcomeTitle:{color:C.text,fontSize:16,fontWeight:'900',marginTop:2},
  chatWelcomeSub:{color:C.muted,fontSize:11,marginTop:4},
  bubble:{maxWidth:'88%',padding:14,borderRadius:19,marginBottom:11},
  mine:{alignSelf:'flex-end',backgroundColor:C.mint,borderBottomRightRadius:5},
  theirs:{alignSelf:'flex-start',backgroundColor:C.surface,borderWidth:1,borderColor:C.line,borderBottomLeftRadius:5},
  bubbleText:{color:C.text,fontSize:14,lineHeight:22},
  listenLink:{marginTop:8,alignSelf:'flex-start'},
  listenText:{fontSize:10,color:C.mint,fontWeight:'800'},
  typingRow:{flexDirection:'row',alignItems:'center',gap:8,margin:8},
  typing:{color:C.muted,fontSize:11},
  composer:{flexDirection:'row',alignItems:'flex-end',gap:9,paddingHorizontal:12,paddingTop:10,paddingBottom:Platform.OS==='android'?10:12,borderTopWidth:1,borderColor:C.line,backgroundColor:C.surface},
  input:{flex:1,minHeight:46,maxHeight:104,borderRadius:16,backgroundColor:C.surface2,color:C.text,paddingHorizontal:14,paddingVertical:11,fontSize:14},
  send:{width:46,height:46,borderRadius:16,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'},
  sendText:{fontSize:24,fontWeight:'900',color:'#10251E'},
  voiceScreen:{flex:1},
  voiceCenter:{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:25},
  voiceOrbWrap:{marginBottom:10},
  voiceTitle:{fontSize:26,color:C.text,fontWeight:'900',marginTop:20},
  voiceCopy:{fontSize:12,color:C.muted,textAlign:'center',lineHeight:21,marginTop:10,maxWidth:300},
  voiceButtons:{width:'100%',gap:10,marginTop:27},
  errorText:{color:'#F2A59B',fontSize:11,marginTop:14,textAlign:'center'},
  pageContent:{paddingBottom:28},
  memoryHero:{alignItems:'center',margin:18,padding:24,backgroundColor:'#302720',borderWidth:1,borderColor:'#5A4337',borderRadius:25},
  memoryIcon:{width:62,height:62,borderRadius:22,backgroundColor:'#594033',alignItems:'center',justifyContent:'center',marginBottom:13},
  memoryCount:{fontSize:40,color:C.text,fontWeight:'900'},
  memoryLabel:{fontSize:12,color:C.coral,fontWeight:'800',marginTop:2},
  memoryInfo:{fontSize:11,color:'#C6B5A8',textAlign:'center',lineHeight:20,marginTop:13},
  settingCard:{marginHorizontal:18,marginBottom:12,padding:17,borderRadius:20,backgroundColor:C.surface,borderWidth:1,borderColor:C.line,gap:9},
  settingTitle:{fontSize:14,color:C.text,fontWeight:'900'},
  settingSub:{fontSize:11,color:C.muted,lineHeight:19},
  profileCard:{margin:18,padding:17,borderRadius:21,backgroundColor:'#172923',borderWidth:1,borderColor:'#315348',flexDirection:'row',alignItems:'center',gap:13},
  profileAvatar:{width:48,height:48,borderRadius:17,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'},
  profileName:{fontSize:15,color:C.text,fontWeight:'900'},
  profileSub:{fontSize:10,color:C.muted,marginTop:4}
});

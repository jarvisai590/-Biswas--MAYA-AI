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
const C = { bg:'#050914', panel:'#0b1426', panel2:'#101e35', blue:'#39a8ff', cyan:'#8de4ff', white:'#f4f8ff', muted:'#8fa4c2', line:'#1b2d49', green:'#48e6b0' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false,
    shouldShowBanner: true, shouldShowList: true
  })
});

function Orb({ large = false }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue:1, duration:1800, useNativeDriver:true }),
      Animated.timing(pulse, { toValue:0, duration:1800, useNativeDriver:true })
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange:[0,1], outputRange:[1,1.08] });
  const glow = pulse.interpolate({ inputRange:[0,1], outputRange:[0.3,0.85] });
  const size = large ? 166 : 88;
  return <View style={[s.orbStage, { width:size+38, height:size+38 }]}>
    <Animated.View style={[s.orbGlow, { width:size+30, height:size+30, borderRadius:(size+30)/2, opacity:glow, transform:[{scale}] }]} />
    <Animated.View style={[s.orb, { width:size, height:size, borderRadius:size/2, transform:[{scale}] }]}>
      <View style={s.orbCore}><Text style={[s.orbMark,{fontSize:large?54:34}]}>✦</Text></View>
    </Animated.View>
  </View>;
}
function Action({ icon, title, sub, onPress }) {
  return <Pressable onPress={onPress} style={s.action}>
    <Text style={s.actionIcon}>{icon}</Text><Text style={s.actionTitle}>{title}</Text><Text style={s.actionSub}>{sub}</Text>
  </Pressable>;
}
function Btn({ title, onPress, secondary=false, disabled=false }) {
  return <Pressable disabled={disabled} onPress={onPress} style={[s.talkBtn,secondary&&s.secondaryBtn,disabled&&{opacity:0.5}]}>
    <Text style={[s.talkText,secondary&&{color:C.cyan}]}>{title}</Text>
  </Pressable>;
}

export default function App() {
  const [screen,setScreen] = useState('intro');
  const [message,setMessage] = useState('');
  const [messages,setMessages] = useState([{from:'maya',text:'আমি Maya। তোমার কথা শুনতে, গল্প করতে আর তোমার পাশে থাকতে এখানে আছি। আজ কেমন আছো?'}]);
  const [busy,setBusy] = useState(false);
  const [listening,setListening] = useState(false);
  const [notificationOn,setNotificationOn] = useState(false);
  const [loaded,setLoaded] = useState(false);
  const [lastError,setLastError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setScreen('home'), 2600);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            if (alive) setMessages(parsed.slice(-100));
          }
        }
        const scheduled = await AsyncStorage.getItem('@maya_daily_notification');
        if (alive) setNotificationOn(scheduled === 'yes');
      } catch (e) { }
      if (alive) { setLoaded(true); }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-100))).catch(() => {});
  }, [messages, loaded]);

  useSpeechRecognitionEvent('start', () => { setListening(true); setLastError(''); });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    const msg = event?.message || event?.error || 'মাইক্রোফোন চালু করা যায়নি।';
    setLastError(String(msg));
  });
  useSpeechRecognitionEvent('result', (event) => {
    const result = event?.results?.[event.resultIndex ?? 0];
    const transcript = result?.[0]?.transcript;
    if (transcript) setMessage(String(transcript));
  });

  const speak = (text) => {
    Speech.stop();
    Speech.speak(text, { language:'bn-BD', rate:0.94, pitch:1.02 });
  };

  const send = async (overrideText) => {
    const clean = String(overrideText ?? message).trim();
    if (!clean || busy) return;
    const prior = messages;
    const next = [...prior,{from:'you',text:clean}].slice(-30);
    setMessages(next);
    setMessage('');
    setBusy(true);
    setLastError('');
    try {
      const history = next.slice(-20).map(m => ({ role:m.from==='maya'?'model':'user', text:m.text }));
      const response = await fetch(API_URL + '/api/chat', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({messages:history})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'সার্ভারে সমস্যা হয়েছে');
      const reply = data.reply || 'একটু পরে আবার বলো।';
      setMessages(old => [...old,{from:'maya',text:reply}].slice(-100));
      if (screen === 'voice') speak(reply);
    } catch (e) {
      setMessages(old => [...old,{from:'maya',text:'এই মুহূর্তে সংযোগ হচ্ছে না। একটু পরে আবার চেষ্টা করি?'}].slice(-100));
      setLastError(e?.message || 'সংযোগে সমস্যা হয়েছে');
    } finally { setBusy(false); }
  };

  const startListening = async () => {
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('মাইক্রোফোন অনুমতি', 'Maya-র সঙ্গে কথা বলতে মাইক্রোফোন ব্যবহারের অনুমতি দিন।');
        return;
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        Alert.alert('Voice service পাওয়া যায়নি', 'ফোনে Google Speech Recognition / Speech Services by Google চালু বা ইনস্টল করুন।');
        return;
      }
      Speech.stop();
      ExpoSpeechRecognitionModule.start({ lang:'bn-BD', interimResults:true, continuous:false, maxAlternatives:1 });
    } catch (e) {
      setLastError(e?.message || 'Voice চালু করা যায়নি');
    }
  };
  const stopListening = () => {
    try { ExpoSpeechRecognitionModule.stop(); } catch (e) { setListening(false); }
  };

  const enableDailyReminder = async () => {
    try {
      const existing = await Notifications.getPermissionsAsync();
      let status = existing.status;
      if (status !== 'granted') {
        const asked = await Notifications.requestPermissionsAsync();
        status = asked.status;
      }
      if (status !== 'granted') {
        Alert.alert('অনুমতি প্রয়োজন', 'ফোনের Settings থেকে Maya-র notification অনুমতি চালু করুন।');
        return;
      }
      await Notifications.setNotificationChannelAsync('maya-reminders', {
        name:'Maya reminders', importance:Notifications.AndroidImportance.DEFAULT,
        vibrationPattern:[0,250,250,250], lightColor:'#39A8FF'
      });
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.scheduleNotificationAsync({
        content:{ title:'Maya তোমাকে মনে করছে 💙', body:'একটু সময় পেলে এসো, দুজনে গল্প করি।', sound:true },
        trigger:{ hour:9, minute:0, repeats:true, channelId:'maya-reminders' }
      });
      await AsyncStorage.setItem('@maya_daily_notification','yes');
      setNotificationOn(true);
      Alert.alert('চালু হয়েছে', 'প্রতিদিন সকাল ৯টায় Maya-র একটি স্থানীয় reminder আসবে।');
    } catch (e) {
      Alert.alert('সমস্যা হয়েছে', e?.message || 'Reminder সেট করা যায়নি।');
    }
  };
  const disableDailyReminder = async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await AsyncStorage.setItem('@maya_daily_notification','no');
    setNotificationOn(false);
    Alert.alert('বন্ধ হয়েছে', 'Maya-র দৈনিক reminder বন্ধ করা হয়েছে।');
  };
  const clearMemory = () => Alert.alert('স্মৃতি মুছবে?', 'সংরক্ষিত কথোপকথন এই ফোন থেকে মুছে যাবে।', [
    {text:'না',style:'cancel'},
    {text:'মুছে ফেলো',style:'destructive',onPress:async()=>{
      const starter=[{from:'maya',text:'আমাদের নতুন গল্প শুরু হোক। আজ কেমন আছো?'}];
      setMessages(starter); await AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(starter));
    }}
  ]);

  if (screen === 'intro') return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.intro}>
      <View style={s.introPill}><View style={s.dot}/><Text style={s.pillText}>PERSONAL AI COMPANION</Text></View>
      <Orb large/>
      <Text style={s.introTitle}>MAYA</Text>
      <Text style={s.introSub}>তোমার নিজের AI সঙ্গী</Text>
      <Text style={s.introFoot}>কথা, যত্ন আর প্রতিদিনের ছোট ছোট মুহূর্ত</Text>
      <View style={s.loadingTrack}><View style={s.loadingFill}/></View>
    </View>
  </SafeAreaView>;

  const home = <ScrollView contentContainerStyle={s.homeContent}>
    <View style={s.topRow}><View><Text style={s.kicker}>WELCOME BACK</Text><Text style={s.heading}>হ্যালো, <Text style={{color:C.cyan}}>বন্ধু</Text></Text></View><View style={s.status}><View style={s.dot}/><Text style={s.statusText}>MAYA ONLINE</Text></View></View>
    <View style={s.hero}><Orb/><Text style={s.heroTitle}>আমি Maya</Text><Text style={s.heroSub}>আজ কী নিয়ে গল্প করতে চাও?</Text><Btn title="আমার সঙ্গে কথা বলো  ›" onPress={()=>setScreen('chat')}/></View>
    <Text style={s.section}>তোমার জন্য</Text>
    <View style={s.grid}>
      <Action icon="✧" title="কথা বলি" sub="Gemini AI Chat" onPress={()=>setScreen('chat')}/>
      <Action icon="◉" title="ভয়েস" sub="কথা বলো, উত্তর শোনো" onPress={()=>setScreen('voice')}/>
      <Action icon="♡" title="আমাদের স্মৃতি" sub="এই ফোনে সংরক্ষিত" onPress={()=>setScreen('memory')}/>
      <Action icon="◷" title="নোটিফিকেশন" sub={notificationOn?'প্রতিদিন সকাল ৯টা':'দৈনিক reminder'} onPress={()=>setScreen('settings')}/>
    </View>
    <View style={s.note}><Text style={s.noteTitle}>Maya-র কথা</Text><Text style={s.noteText}>তোমার কথোপকথন এই ফোনে সংরক্ষিত থাকবে। তুমি চাইলে যেকোনো সময় স্মৃতি মুছতে পারবে।</Text></View>
  </ScrollView>;

  const chat = <KeyboardAvoidingView style={s.chatRoot} behavior={Platform.OS==='ios'?'padding':'height'}>
    <View style={s.screenHead}><Pressable onPress={()=>setScreen('home')}><Text style={s.back}>‹</Text></Pressable><View style={{flex:1}}><Text style={s.screenTitle}>Maya-র সঙ্গে কথা</Text><Text style={s.screenSub}>তোমার কথা মন দিয়ে শুনছি</Text></View><Orb/></View>
    <ScrollView style={s.chatScroll} contentContainerStyle={s.chatList} keyboardShouldPersistTaps="handled">
      {messages.map((m,i)=><View key={i} style={[s.bubble,m.from==='you'?s.mine:s.theirs]}><Text style={[s.bubbleText,m.from==='you'&&{color:'#03101f'}]}>{m.text}</Text>{m.from==='maya'&&<Pressable onPress={()=>speak(m.text)}><Text style={s.speakLink}>▶ শুনে নাও</Text></Pressable>}</View>)}
      {busy?<View style={s.typingRow}><ActivityIndicator color={C.cyan}/><Text style={s.typing}>Maya ভাবছে...</Text></View>:null}
    </ScrollView>
    <View style={s.composer}><TextInput value={message} onChangeText={setMessage} placeholder="Maya-কে কিছু বলো..." placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={()=>send()} disabled={busy} style={s.send}><Text style={s.sendText}>↑</Text></Pressable></View>
  </KeyboardAvoidingView>;

  let body = home;
  if (screen==='chat') body=chat;
  if (screen==='voice') body=<View style={s.voiceScreen}>
    <Pressable style={s.voiceBack} onPress={()=>{stopListening();Speech.stop();setScreen('home');}}><Text style={s.back}>‹</Text><Text style={s.screenTitle}>Maya Voice</Text></Pressable>
    <View style={s.voiceCenter}><Orb large/><Text style={s.heroTitle}>{listening?'আমি শুনছি…':'চলো কথা বলি'}</Text><Text style={s.heroSub}>বাংলায় কথা বলো। তোমার কথা লিখে নিলে পাঠিয়ে দাও, Maya উত্তর শোনাবে।</Text>
    <View style={s.voiceActions}><Btn title={listening?'শোনা বন্ধ করো':'🎙 কথা বলো'} onPress={listening?stopListening:startListening}/><Btn title="উত্তর পাঠাও" onPress={()=>send()} secondary disabled={!message.trim()||busy}/></View>
    {busy?<ActivityIndicator color={C.cyan} style={{marginTop:18}}/>:null}
    {lastError?<Text style={s.errorText}>{lastError}</Text>:null}
    </View>
    <View style={s.voiceInput}><TextInput value={message} onChangeText={setMessage} placeholder="শোনা কথা এখানে দেখা যাবে…" placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={()=>send()} style={s.send}><Text style={s.sendText}>↑</Text></Pressable></View>
  </View>;
  if (screen==='memory') body=<View style={s.simple}><Pressable onPress={()=>setScreen('home')}><Text style={s.back}>‹</Text></Pressable><Text style={s.section}>আমাদের স্মৃতি</Text><Text style={s.noteText}>সর্বশেষ {messages.length}টি কথোপকথন এই ফোনে সংরক্ষিত আছে। অ্যাপ বন্ধ করলেও এগুলো থাকবে। এটি ফোনের স্থানীয় স্মৃতি—অন্য ফোনে নিজে থেকে sync হবে না।</Text><View style={{marginTop:20}}><Btn title="চ্যাট খুলে দেখো" onPress={()=>setScreen('chat')}/></View><View style={{marginTop:12}}><Btn title="সব স্মৃতি মুছে ফেলো" secondary onPress={clearMemory}/></View></View>;
  if (screen==='settings') body=<View style={s.simple}><Pressable onPress={()=>setScreen('home')}><Text style={s.back}>‹</Text></Pressable><Text style={s.section}>Maya সেটিংস</Text><Text style={s.noteText}>প্রতিদিন সকাল ৯টায় একটি reminder পাওয়ার ব্যবস্থা। এটি ফোনের স্থানীয় notification; Maya নিজে থেকে ব্যাকগ্রাউন্ডে AI বার্তা পাঠায় না।</Text><View style={{marginTop:20}}><Btn title={notificationOn?'Reminder বন্ধ করো':'প্রতিদিন সকাল ৯টার reminder চালু করো'} onPress={notificationOn?disableDailyReminder:enableDailyReminder}/></View><View style={{marginTop:12}}><Btn title="চ্যাটে ফিরে যাও" secondary onPress={()=>setScreen('chat')}/></View></View>;

  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/>{body}</SafeAreaView>;
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:C.bg}, intro:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
  introPill:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:30,paddingHorizontal:14,paddingVertical:8,marginBottom:34},
  pillText:{color:C.muted,fontSize:9,fontWeight:'900',letterSpacing:2},
  kicker:{color:C.blue,fontSize:10,fontWeight:'900',letterSpacing:3},
  orbStage:{alignItems:'center',justifyContent:'center',alignSelf:'center'},
  orbGlow:{position:'absolute',backgroundColor:'#087dff',shadowColor:C.blue,shadowOpacity:1,shadowRadius:34,elevation:20},
  orb:{alignItems:'center',justifyContent:'center',backgroundColor:'#102b50',borderWidth:2,borderColor:'#67d9ff',shadowColor:C.blue,shadowOpacity:0.9,shadowRadius:25,elevation:18},
  orbCore:{width:'72%',height:'72%',borderRadius:999,alignItems:'center',justifyContent:'center',backgroundColor:'#0a1930',borderWidth:1,borderColor:'#9aeaff'},
  orbMark:{color:'#c7f4ff',textShadowColor:C.blue,textShadowRadius:18},
  introTitle:{fontSize:42,fontWeight:'900',letterSpacing:10,color:C.white,marginTop:8},
  introSub:{fontSize:15,fontWeight:'800',color:C.cyan,marginTop:7},
  introFoot:{color:C.muted,fontSize:11,marginTop:24,textAlign:'center'},
  loadingTrack:{width:116,height:3,backgroundColor:C.line,borderRadius:9,marginTop:30,overflow:'hidden'},
  loadingFill:{width:'78%',height:3,backgroundColor:C.cyan,borderRadius:9},
  homeContent:{padding:19,paddingBottom:34},topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8,marginBottom:18},
  heading:{fontSize:27,fontWeight:'900',color:C.white,marginTop:8},status:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderColor:C.line,borderRadius:20,paddingHorizontal:10,paddingVertical:7},
  dot:{width:6,height:6,borderRadius:3,backgroundColor:C.green},statusText:{fontSize:9,color:C.muted,fontWeight:'800',letterSpacing:1},
  hero:{backgroundColor:C.panel,borderRadius:28,borderWidth:1,borderColor:C.line,alignItems:'center',padding:18,paddingTop:8},
  heroTitle:{color:C.white,fontSize:24,fontWeight:'900',marginTop:4},heroSub:{color:C.muted,fontSize:12,textAlign:'center',marginTop:7,marginBottom:18},
  talkBtn:{backgroundColor:C.blue,borderRadius:15,paddingVertical:13,paddingHorizontal:22,alignItems:'center',justifyContent:'center',minHeight:46},
  secondaryBtn:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},talkText:{color:'#03101f',fontWeight:'900',fontSize:13},
  section:{color:C.white,fontSize:17,fontWeight:'900',marginTop:24,marginBottom:12},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:10},action:{width:'48%',minHeight:112,backgroundColor:C.panel,borderRadius:18,borderWidth:1,borderColor:C.line,padding:14},
  actionIcon:{color:C.cyan,fontSize:22,marginBottom:9},actionTitle:{color:C.white,fontSize:14,fontWeight:'800'},actionSub:{color:C.muted,fontSize:10,marginTop:5},
  note:{marginTop:18,padding:16,borderRadius:18,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},noteTitle:{color:C.cyan,fontWeight:'800',marginBottom:6},noteText:{color:C.muted,fontSize:12,lineHeight:20},
  screenHead:{height:76,flexDirection:'row',alignItems:'center',paddingHorizontal:16,gap:12,borderBottomWidth:1,borderColor:C.line},
  back:{color:C.cyan,fontSize:34,width:30},screenTitle:{color:C.white,fontWeight:'900',fontSize:16},screenSub:{color:C.muted,fontSize:10,marginTop:3},
  chatRoot:{flex:1},chatScroll:{flex:1},chatList:{padding:16,paddingBottom:24,flexGrow:1},bubble:{maxWidth:'88%',padding:13,borderRadius:18,marginBottom:10},mine:{alignSelf:'flex-end',backgroundColor:C.cyan},theirs:{alignSelf:'flex-start',backgroundColor:C.panel,borderWidth:1,borderColor:C.line},
  bubbleText:{color:C.white,fontSize:14,lineHeight:21},speakLink:{color:C.cyan,fontSize:11,fontWeight:'800',marginTop:9},typingRow:{flexDirection:'row',alignItems:'center',gap:8,margin:8},typing:{color:C.muted,fontSize:11},
  composer:{flexDirection:'row',alignItems:'flex-end',gap:8,paddingHorizontal:10,paddingTop:10,paddingBottom:Platform.OS==='android'?10:12,borderTopWidth:1,borderColor:C.line,backgroundColor:C.panel,flexShrink:0},
  input:{flex:1,minHeight:44,maxHeight:100,borderRadius:15,backgroundColor:C.panel2,color:C.white,paddingHorizontal:14,paddingVertical:10},
  send:{width:44,height:44,borderRadius:15,backgroundColor:C.blue,alignItems:'center',justifyContent:'center'},sendText:{fontSize:24,fontWeight:'900',color:'#03101f'},
  voiceScreen:{flex:1},voiceBack:{height:58,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:16},voiceCenter:{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:24},voiceActions:{width:'100%',gap:10},voiceInput:{flexDirection:'row',gap:8,padding:10,borderTopWidth:1,borderColor:C.line,backgroundColor:C.panel},errorText:{color:'#ff9c9c',fontSize:11,marginTop:14,textAlign:'center'},
  simple:{flex:1,padding:22,justifyContent:'center'}
});

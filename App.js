import React, { useEffect, useRef, useState } from 'react';
import {
  SafeAreaView, View, Text, TextInput, ScrollView, Pressable,
  StyleSheet, StatusBar, KeyboardAvoidingView, Platform, Animated
} from 'react-native';

const C = { bg:'#050914', panel:'#0b1426', panel2:'#101e35', blue:'#39a8ff', cyan:'#8de4ff', white:'#f4f8ff', muted:'#8fa4c2', line:'#1b2d49' };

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
  const scale = pulse.interpolate({ inputRange:[0,1], outputRange:[1,1.09] });
  const glow = pulse.interpolate({ inputRange:[0,1], outputRange:[0.35,0.9] });
  const size = large ? 176 : 104;
  return <View style={[s.orbStage, { width:size+42, height:size+42 }]}>
    <Animated.View style={[s.orbGlow, { width:size+34, height:size+34, borderRadius:(size+34)/2, opacity:glow, transform:[{scale}] }]} />
    <Animated.View style={[s.orb, { width:size, height:size, borderRadius:size/2, transform:[{scale}] }]}>
      <View style={s.orbCore}><Text style={[s.orbMark,{fontSize:large?56:38}]}>✦</Text></View>
    </Animated.View>
  </View>;
}

function Action({ icon, title, sub, onPress }) {
  return <Pressable onPress={onPress} style={s.action}>
    <Text style={s.actionIcon}>{icon}</Text><Text style={s.actionTitle}>{title}</Text><Text style={s.actionSub}>{sub}</Text>
  </Pressable>;
}

export default function App() {
  const [screen,setScreen] = useState('intro');
  const [message,setMessage] = useState('');
  const [messages,setMessages] = useState([{from:'maya',text:'আমি Maya। তোমার কথা শুনতে, গল্প করতে আর তোমার পাশে থাকতে এখানে আছি। আজ কেমন আছো?'}]);
  const [busy,setBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setScreen('home'), 3000);
    return () => clearTimeout(timer);
  }, []);

  const send = async () => {
    const clean = message.trim();
    if (!clean || busy) return;
    const prior = messages;
    setMessages(old => [...old,{from:'you',text:clean}]);
    setMessage('');
    const base = process.env.EXPO_PUBLIC_MAYA_API_URL;
    if (!base) {
      setMessages(old => [...old,{from:'maya',text:'Maya-র সার্ভার ঠিকানা এখনো অ্যাপে সেট করা হয়নি।'}]);
      return;
    }
    setBusy(true);
    try {
      const history = [...prior,{from:'you',text:clean}].slice(-20).map(m => ({role:m.from==='maya'?'model':'user',text:m.text}));
      const response = await fetch(base.replace(/\/$/,'')+'/api/chat',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:history})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'সংযোগে সমস্যা হয়েছে');
      setMessages(old => [...old,{from:'maya',text:data.reply || 'একটু পরে আবার বলো।'}]);
    } catch (e) {
      setMessages(old => [...old,{from:'maya',text:'এই মুহূর্তে সংযোগ হচ্ছে না। একটু পরে আবার চেষ্টা করি?'}]);
    } finally { setBusy(false); }
  };

  if (screen === 'intro') return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.intro}>
      <Text style={s.kicker}>A NEW KIND OF COMPANION</Text>
      <Orb large/>
      <Text style={s.introTitle}>MAYA</Text>
      <Text style={s.introSub}>NEW UPDATE</Text>
      <Text style={s.introFoot}>তোমার কথা শুনতে, তোমার সঙ্গে থাকতে</Text>
      <View style={s.loadingTrack}><View style={s.loadingFill}/></View>
    </View>
  </SafeAreaView>;

  const home = <ScrollView contentContainerStyle={s.homeContent}>
    <View style={s.topRow}><View><Text style={s.kicker}>YOUR AI COMPANION</Text><Text style={s.heading}>হ্যালো, <Text style={{color:C.cyan}}>বন্ধু</Text></Text></View><View style={s.status}><View style={s.dot}/><Text style={s.statusText}>MAYA ONLINE</Text></View></View>
    <View style={s.hero}>
      <Orb/>
      <Text style={s.heroTitle}>আমি Maya</Text>
      <Text style={s.heroSub}>শুধু কমান্ড নয়—চলো, একটু গল্প করি।</Text>
      <Pressable style={s.talkBtn} onPress={()=>setScreen('chat')}><Text style={s.talkText}>আমার সঙ্গে কথা বলো  ›</Text></Pressable>
    </View>
    <Text style={s.section}>তোমার জন্য</Text>
    <View style={s.grid}>
      <Action icon="✧" title="কথা বলি" sub="Gemini AI Chat" onPress={()=>setScreen('chat')}/>
      <Action icon="◉" title="ভয়েস" sub="Voice mode প্রস্তুত হচ্ছে" onPress={()=>setScreen('voice')}/>
      <Action icon="♡" title="আমাদের স্মৃতি" sub="ব্যক্তিগত কথোপকথন" onPress={()=>setScreen('memory')}/>
      <Action icon="⚙" title="সেটিংস" sub="Maya-কে নিজের মতো সাজাও" onPress={()=>setScreen('settings')}/>
    </View>
    <View style={s.note}><Text style={s.noteTitle}>একটা কথা</Text><Text style={s.noteText}>তুমি চাইলে Maya নিজে থেকেও তোমাকে নোটিফিকেশনে ডাকতে পারবে। এই সুবিধার অনুমতি ও সময় পরে সেটিংসে ঠিক করা যাবে।</Text></View>
  </ScrollView>;

  const chat = <KeyboardAvoidingView style={s.chatRoot} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={0}>
    <View style={s.screenHead}><Pressable onPress={()=>setScreen('home')}><Text style={s.back}>‹</Text></Pressable><View style={{flex:1}}><Text style={s.screenTitle}>Maya-র সঙ্গে কথা</Text><Text style={s.screenSub}>তোমার কথা মন দিয়ে শুনছি</Text></View><Orb/></View>
    <ScrollView style={s.chatScroll} contentContainerStyle={s.chatList} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={Platform.OS==='ios'}>
      {messages.map((m,i)=><View key={i} style={[s.bubble,m.from==='you'?s.mine:s.theirs]}><Text style={[s.bubbleText,m.from==='you'&&{color:'#03101f'}]}>{m.text}</Text></View>)}
      {busy?<Text style={s.typing}>Maya ভাবছে...</Text>:null}
    </ScrollView>
    <View style={s.composer}><TextInput value={message} onChangeText={setMessage} placeholder="Maya-কে কিছু বলো..." placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={send} style={s.send}><Text style={s.sendText}>↑</Text></Pressable></View>
  </KeyboardAvoidingView>;

  let body = home;
  if (screen==='chat') body=chat;
  if (screen==='voice') body=<View style={s.center}><Orb large/><Text style={s.heroTitle}>Maya Voice</Text><Text style={s.heroSub}>লাইভ ভয়েসের জন্য মাইক্রোফোন ও স্পিচ মডিউল যুক্ত করতে হবে।</Text><Pressable style={s.talkBtn} onPress={()=>setScreen('home')}><Text style={s.talkText}>ফিরে যাও</Text></Pressable></View>;
  if (screen==='memory') body=<View style={s.simple}><Text style={s.section}>আমাদের স্মৃতি</Text><Text style={s.noteText}>এখন কথোপকথনের সাম্প্রতিক অংশ চ্যাটে রাখা হচ্ছে। দীর্ঘমেয়াদি স্মৃতি ও ব্যক্তিগত পছন্দ সংরক্ষণের ব্যবস্থা পরের ধাপে যুক্ত হবে।</Text><Pressable style={s.talkBtn} onPress={()=>setScreen('chat')}><Text style={s.talkText}>কথা শুরু করি</Text></Pressable></View>;
  if (screen==='settings') body=<View style={s.simple}><Text style={s.section}>Maya সেটিংস</Text><Text style={s.noteText}>নোটিফিকেশন, যোগাযোগের সময়, ভয়েস এবং স্মৃতির অনুমতি এখানে যোগ করা হবে। Android-এর অনুমতি ছাড়া Maya ব্যাকগ্রাউন্ডে মাইক্রোফোন চালু রাখবে না।</Text><Pressable style={s.talkBtn} onPress={()=>setScreen('home')}><Text style={s.talkText}>ফিরে যাও</Text></Pressable></View>;

  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/>{body}</SafeAreaView>;
}

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:C.bg}, intro:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
  kicker:{color:C.blue,fontSize:10,fontWeight:'900',letterSpacing:3,textAlign:'center'},
  orbStage:{alignItems:'center',justifyContent:'center',alignSelf:'center'},
  orbGlow:{position:'absolute',backgroundColor:'#087dff',shadowColor:C.blue,shadowOpacity:1,shadowRadius:34,elevation:20},
  orb:{alignItems:'center',justifyContent:'center',backgroundColor:'#102b50',borderWidth:2,borderColor:'#67d9ff',shadowColor:C.blue,shadowOpacity:0.9,shadowRadius:25,elevation:18},
  orbCore:{width:'72%',height:'72%',borderRadius:999,alignItems:'center',justifyContent:'center',backgroundColor:'#0a1930',borderWidth:1,borderColor:'#9aeaff'},
  orbMark:{color:'#c7f4ff',textShadowColor:C.blue,textShadowRadius:18},
  introTitle:{fontSize:42,fontWeight:'900',letterSpacing:9,color:C.white,marginTop:12},
  introSub:{fontSize:12,fontWeight:'800',letterSpacing:5,color:C.cyan,marginTop:4},
  introFoot:{color:C.muted,fontSize:12,marginTop:28},
  loadingTrack:{width:116,height:3,backgroundColor:C.line,borderRadius:9,marginTop:28,overflow:'hidden'},
  loadingFill:{width:'72%',height:3,backgroundColor:C.cyan,borderRadius:9},
  homeContent:{padding:20,paddingBottom:32},topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8,marginBottom:18},
  heading:{fontSize:27,fontWeight:'900',color:C.white,marginTop:8},status:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderColor:C.line,borderRadius:20,paddingHorizontal:10,paddingVertical:7},
  dot:{width:6,height:6,borderRadius:3,backgroundColor:'#48e6b0'},statusText:{fontSize:9,color:C.muted,fontWeight:'800',letterSpacing:1},
  hero:{backgroundColor:C.panel,borderRadius:28,borderWidth:1,borderColor:C.line,alignItems:'center',padding:20,paddingTop:10},
  heroTitle:{color:C.white,fontSize:24,fontWeight:'900',marginTop:4},heroSub:{color:C.muted,fontSize:12,textAlign:'center',marginTop:7,marginBottom:18},
  talkBtn:{backgroundColor:C.blue,borderRadius:15,paddingVertical:13,paddingHorizontal:22,alignItems:'center'},talkText:{color:'#03101f',fontWeight:'900',fontSize:13},
  section:{color:C.white,fontSize:17,fontWeight:'900',marginTop:24,marginBottom:12},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:10},action:{width:'48%',minHeight:112,backgroundColor:C.panel,borderRadius:18,borderWidth:1,borderColor:C.line,padding:14},
  actionIcon:{color:C.cyan,fontSize:22,marginBottom:9},actionTitle:{color:C.white,fontSize:14,fontWeight:'800'},actionSub:{color:C.muted,fontSize:10,marginTop:5},
  note:{marginTop:18,padding:16,borderRadius:18,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},noteTitle:{color:C.cyan,fontWeight:'800',marginBottom:6},noteText:{color:C.muted,fontSize:12,lineHeight:19},
  screenHead:{height:76,flexDirection:'row',alignItems:'center',paddingHorizontal:16,gap:12,borderBottomWidth:1,borderColor:C.line},
  back:{color:C.cyan,fontSize:34,width:30},screenTitle:{color:C.white,fontWeight:'900',fontSize:16},screenSub:{color:C.muted,fontSize:10,marginTop:3},
  chatRoot:{flex:1},chatScroll:{flex:1},chatList:{padding:16,paddingBottom:24,flexGrow:1},bubble:{maxWidth:'88%',padding:13,borderRadius:18,marginBottom:10},mine:{alignSelf:'flex-end',backgroundColor:C.cyan},theirs:{alignSelf:'flex-start',backgroundColor:C.panel,borderWidth:1,borderColor:C.line},
  bubbleText:{color:C.white,fontSize:14,lineHeight:21},typing:{color:C.muted,fontSize:11,margin:8},
  composer:{flexDirection:'row',alignItems:'flex-end',gap:8,paddingHorizontal:10,paddingTop:10,paddingBottom:Platform.OS==='android'?10:12,borderTopWidth:1,borderColor:C.line,backgroundColor:C.panel,flexShrink:0},
  input:{flex:1,minHeight:44,maxHeight:100,borderRadius:15,backgroundColor:C.panel2,color:C.white,paddingHorizontal:14,paddingVertical:10},
  send:{width:44,height:44,borderRadius:15,backgroundColor:C.blue,alignItems:'center',justifyContent:'center'},sendText:{fontSize:24,fontWeight:'900',color:'#03101f'},
  center:{flex:1,alignItems:'center',justifyContent:'center',padding:24},simple:{flex:1,padding:22,justifyContent:'center'}
});

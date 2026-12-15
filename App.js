import React, { useEffect, useRef, useState } from 'react';
import {
  SafeAreaView, View, Text, TextInput, ScrollView, Pressable, Image, Linking, Share, AppState, NativeModules, NativeEventEmitter,
  StyleSheet, StatusBar, KeyboardAvoidingView, Platform, Animated,
  Alert, ActivityIndicator
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { cloudReady, supabase, signIn, signUp, signOut, syncChat, loadCloudChat, loadCloudNotes, createCloudNote, deleteCloudNote, loadCloudMemories, createCloudMemory, deleteCloudMemory, loadCompanionSettings, saveCompanionSettings, clearCloudChat } from './src/cloud';
import { planTask, runSubAgents as runSubAgentAnalysis } from './src/agent';
import { DEFAULT_CHARACTER, DEFAULT_SKILLS, buildCompanionContext } from './src/companion';
import { executeDeviceAction, describeDeviceAction } from './src/deviceActions';
import { parseVoiceDeviceCommand, extractWakePhraseCommand } from './src/voiceCommands';
import { createEchoGuard } from './src/voiceGuardian';
import { createMayaBackup, parseMayaBackup } from './src/backup';

const API_URL = (process.env.EXPO_PUBLIC_MAYA_API_URL || 'https://mayaai10.vercel.app').replace(/\/$/, '');
const STORAGE_KEY = '@biswas_maya_chat_v1';
const AGENT_RUN_KEY = '@biswas_maya_agent_run_v1';
const NOTES_KEY = '@biswas_maya_notes_v1';
const C = { bg:'#F3F6FC', surface:'#FFFFFF', surface2:'#EAF0FA', line:'#DCE5F2', text:'#202B43', muted:'#78859B', mint:'#7188F8', mintDark:'#E8ECFF', lilac:'#9B8AF5', coral:'#E99B83', green:'#56B995' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert:true, shouldPlaySound:true, shouldSetBadge:false,
    shouldShowBanner:true, shouldShowList:true
  })
});

function MayaOrb({ size=116, speaking=false, listening=false, thinking=false }) {
  const pulse=useRef(new Animated.Value(0)).current;
  const mouth=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    const duration=speaking?360:listening?900:thinking?700:2200;
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(pulse,{toValue:1,duration,useNativeDriver:true}),
      Animated.timing(pulse,{toValue:0,duration,useNativeDriver:true})
    ]));
    loop.start();
    return ()=>loop.stop();
  },[pulse,speaking,listening,thinking]);
  useEffect(()=>{
    if(!speaking){mouth.stopAnimation();mouth.setValue(0);return;}
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(mouth,{toValue:1,duration:115,useNativeDriver:true}),
      Animated.timing(mouth,{toValue:0,duration:145,useNativeDriver:true})
    ]));
    loop.start();return ()=>loop.stop();
  },[mouth,speaking]);
  const scale=pulse.interpolate({inputRange:[0,1],outputRange:[1,speaking?1.11:listening?1.075:1.055]});
  const opacity=pulse.interpolate({inputRange:[0,1],outputRange:[speaking?0.32:0.22,speaking?0.78:0.55]});
  const mouthHeight=mouth.interpolate({inputRange:[0,1],outputRange:[2,Math.max(5,size*.075)]});
  const stateLabel=speaking?'MAYA SPEAKING':listening?'LISTENING':thinking?'THINKING':'READY';
  return <View accessible accessibilityLabel={stateLabel} style={{width:size+34,height:size+34,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={{position:'absolute',width:size+28,height:size+28,borderRadius:(size+28)/2,backgroundColor:speaking?C.lilac:C.mint,opacity,transform:[{scale}]}}/>
    <Animated.View style={{width:size,height:size,borderRadius:size/2,alignItems:'center',justifyContent:'center',backgroundColor:speaking?'#302A50':'#244B48',borderWidth:1,borderColor:speaking?'#C9BCFF':'#B8F5E0',transform:[{scale}],shadowColor:speaking?C.lilac:C.mint,shadowOpacity:0.42,shadowRadius:speaking?32:25,elevation:12}}>
      <View style={{width:size*.72,height:size*.72,borderRadius:size,backgroundColor:'#122A2B',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:speaking?'#A99BFF':'#77CBB2'}}>
        <Text style={{fontSize:size*.34,color:'#D9FFF1',fontWeight:'300'}}>✳</Text>
        <Animated.View style={{width:Math.max(9,size*.13),height:mouthHeight,borderRadius:8,backgroundColor:speaking?'#D9CFFF':'#77CBB2',marginTop:Math.max(2,size*.035),opacity:speaking?1:0.65}}/>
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
  const [introStep,setIntroStep]=useState(0);
  const [introSound,setIntroSound]=useState(true);
  const [introPermissions,setIntroPermissions]=useState({microphone:'unknown',camera:'unknown',photos:'unknown',notifications:'unknown'});
  const [introPermissionBusy,setIntroPermissionBusy]=useState('');
  const [introAccessibilityEnabled,setIntroAccessibilityEnabled]=useState(false);
  const [message,setMessage]=useState('');
  const [messages,setMessages]=useState([{from:'maya',text:'Hello! আমি মায়া. I’m here to listen, help you think, and make everyday tasks easier. What would you like to do today?'}]);
  const [busy,setBusy]=useState(false);
  const [notificationOn,setNotificationOn]=useState(false);
  const [proactiveEnabled,setProactiveEnabled]=useState(false);
  const voiceTranscriptRef=useRef('');
  const echoGuardRef=useRef(createEchoGuard({windowMs:2200}));
  const voiceAutoSubmitRef=useRef(false);
  const voiceCommandHandlerRef=useRef(null);
  const wakeWordModeRef=useRef(false);
  const wakeWordDetectedRef=useRef(false);
  const wakeWordPendingCommandRef=useRef('');
  const startVoiceCaptureRef=useRef(null);
  const [loaded,setLoaded]=useState(false);
  const [notesLoaded,setNotesLoaded]=useState(false);
  const [lastError,setLastError]=useState('');
  const [notes,setNotes]=useState([]);
  const [noteTitle,setNoteTitle]=useState('');
  const [noteBody,setNoteBody]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [geminiKey,setGeminiKey]=useState('');
  const [geminiKeyInput,setGeminiKeyInput]=useState('');
  const [geminiKeySaved,setGeminiKeySaved]=useState(false);
  const [geminiKeyBusy,setGeminiKeyBusy]=useState(false);
  const [displayName,setDisplayName]=useState('');
  const [account,setAccount]=useState(null);
  const [authBusy,setAuthBusy]=useState(false);
  const [agentTask,setAgentTask]=useState('');
  const [agentPlan,setAgentPlan]=useState(null);
  const [agentBusy,setAgentBusy]=useState(false);
  const [agentCompletedSteps,setAgentCompletedSteps]=useState([]);
  const [agentRunRestored,setAgentRunRestored]=useState(false);
  const [subAgentBusy,setSubAgentBusy]=useState(false);
  const [subAgentResults,setSubAgentResults]=useState([]);
  const [visionBusy,setVisionBusy]=useState(false);
  const [screenCaptureOn,setScreenCaptureOn]=useState(false);
  const [screenCapturePending,setScreenCapturePending]=useState(false);
  const [screenFrame,setScreenFrame]=useState('');
  const [visionImage,setVisionImage]=useState(null);
  const [visionResult,setVisionResult]=useState('');
  const [visionQuestion,setVisionQuestion]=useState('');
  const [phoneNumber,setPhoneNumber]=useState('');
  const [alarmTime,setAlarmTime]=useState('07:00');
  const [timerMinutes,setTimerMinutes]=useState('10');
  const [smsMessage,setSmsMessage]=useState('');
  const [listening,setListening]=useState(false);
  const [wakeWordOn,setWakeWordOn]=useState(false);
  const [character,setCharacter]=useState(DEFAULT_CHARACTER);
  const [skills,setSkills]=useState(DEFAULT_SKILLS);  const [savedMemories,setSavedMemories]=useState([]);
  const [memoryDraft,setMemoryDraft]=useState('');
  const [customSkillName,setCustomSkillName]=useState('');
  const [customSkillDescription,setCustomSkillDescription]=useState('');
  const [customSkillMarkdown,setCustomSkillMarkdown]=useState('');
  const [macros,setMacros]=useState([]);
  const [macroName,setMacroName]=useState('');
  const [macroTask,setMacroTask]=useState('');
  const [backupImportText,setBackupImportText]=useState('');
  const [backupBusy,setBackupBusy]=useState(false);
  const [companionLoaded,setCompanionLoaded]=useState(false);
  const [cloudProfileLoadedFor,setCloudProfileLoadedFor]=useState(null);
  const [voiceEnabled,setVoiceEnabled]=useState(true);
  const [voicePlaying,setVoicePlaying]=useState(false);
  const [voiceLanguage,setVoiceLanguage]=useState('bn-BD');
  const [voiceLoaded,setVoiceLoaded]=useState(false);
  const voiceSoundRef=useRef(null);
  useEffect(()=>{ SecureStore.getItemAsync('maya_gemini_api_key').then(key=>{if(key){setGeminiKey(key);setGeminiKeySaved(true);}}).catch(()=>setLastError('API Key secure storage পড়া যায়নি।')); },[]);
  const saveGeminiKey=async()=>{const key=geminiKeyInput.trim();if(key.length<20||key.length>256){Alert.alert('API Key সঠিক নয়','Google AI Studio থেকে পাওয়া সম্পূর্ণ Gemini API Key দাও।');return;}setGeminiKeyBusy(true);try{await SecureStore.setItemAsync('maya_gemini_api_key',key);setGeminiKey(key);setGeminiKeyInput('');setGeminiKeySaved(true);Alert.alert('সেভ হয়েছে','Gemini API Key এই ফোনে নিরাপদভাবে সংরক্ষণ করা হয়েছে।');}catch(e){Alert.alert('সেভ হয়নি',e.message||'Secure storage unavailable');}finally{setGeminiKeyBusy(false);}};
  const removeGeminiKey=async()=>{try{await SecureStore.deleteItemAsync('maya_gemini_api_key');setGeminiKey('');setGeminiKeyInput('');setGeminiKeySaved(false);Alert.alert('মুছে ফেলা হয়েছে','এই ফোন থেকে Gemini API Key সরানো হয়েছে।');}catch(e){Alert.alert('মুছতে সমস্যা',e.message||'আবার চেষ্টা করো।');}};
  useEffect(()=>{
    let active=true;
    AsyncStorage.getItem(AGENT_RUN_KEY).then(raw=>{
      if(!active||!raw)return;
      try{
        const saved=JSON.parse(raw);
        if(saved?.version===1&&saved.plan&&Array.isArray(saved.plan.steps)){
          setAgentTask(typeof saved.task==='string'?saved.task:'');
          setAgentPlan(saved.plan);
          setAgentCompletedSteps(Array.isArray(saved.completedSteps)?saved.completedSteps.filter(id=>saved.plan.steps.some(step=>step.id===id)):[]);
        }
      }catch{}
    }).catch(()=>{}).finally(()=>{if(active)setAgentRunRestored(true);});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!agentRunRestored)return;
    if(!agentPlan){AsyncStorage.removeItem(AGENT_RUN_KEY).catch(()=>{});return;}
    const payload={version:1,task:agentTask,plan:agentPlan,completedSteps:agentCompletedSteps,updatedAt:new Date().toISOString()};
    AsyncStorage.setItem(AGENT_RUN_KEY,JSON.stringify(payload)).catch(()=>{});
  },[agentRunRestored,agentTask,agentPlan,agentCompletedSteps]);
  useEffect(()=>{
    const nativeModule=NativeModules.MayaScreenCapture;
    if(Platform.OS==='web'||!nativeModule)return;
    const emitter=new NativeEventEmitter(nativeModule);
    const frameSub=emitter.addListener('onScreenCaptureFrame',event=>{if(typeof event?.base64==='string'&&event.base64)setScreenFrame(event.base64);});
    const startedSub=emitter.addListener('onScreenCaptureStarted',()=>{setScreenCaptureOn(true);setScreenCapturePending(false);setLastError('');});
    const stoppedSub=emitter.addListener('onScreenCaptureStopped',()=>{setScreenCaptureOn(false);setScreenCapturePending(false);setScreenFrame('');});
    const deniedSub=emitter.addListener('onScreenCaptureDenied',()=>{setScreenCaptureOn(false);setScreenCapturePending(false);Alert.alert('Screen sharing cancelled','তুমি Android-এর screen capture permission দাওনি।');});
    return()=>{frameSub.remove();startedSub.remove();stoppedSub.remove();deniedSub.remove();};
  },[]);
  useEffect(()=>()=>{
    const sound=voiceSoundRef.current;
    voiceSoundRef.current=null;
    if(sound)sound.unloadAsync().catch(()=>{});
  },[]);

  useEffect(()=>{
    const startSub=ExpoSpeechRecognitionModule.addListener('start',()=>setListening(true));
    const endSub=ExpoSpeechRecognitionModule.addListener('end',()=>{
      setListening(false);
      if(wakeWordDetectedRef.current){
        wakeWordDetectedRef.current=false;
        wakeWordModeRef.current=false;
        setWakeWordOn(false);
        const pending=wakeWordPendingCommandRef.current.trim();
        wakeWordPendingCommandRef.current='';
        if(pending)voiceCommandHandlerRef.current?.(pending);
        else startVoiceCaptureRef.current?.();
        return;
      }
      if(wakeWordModeRef.current){
        wakeWordModeRef.current=false;
        setWakeWordOn(false);
        setLastError('Wake Phrase listening ended. Tap to enable it again.');
      }
      if(voiceAutoSubmitRef.current){
        voiceAutoSubmitRef.current=false;
        const spoken=voiceTranscriptRef.current.trim();
        voiceTranscriptRef.current='';
        if(spoken)voiceCommandHandlerRef.current?.(spoken);
      }
    });
    const resultSub=ExpoSpeechRecognitionModule.addListener('result',(event)=>{
      const transcript=event.results?.[0]?.transcript;
      if(!transcript)return;
      setMessage(transcript);
      if(wakeWordModeRef.current){
        const wake=extractWakePhraseCommand(transcript);
        if(wake){
          wakeWordPendingCommandRef.current=wake.command;
          setMessage('');
          wakeWordDetectedRef.current=true;
          voiceTranscriptRef.current='';
          try{ExpoSpeechRecognitionModule.stop();}catch(e){}
          return;
        }
      }
      if(event.isFinal){
        if(voiceAutoSubmitRef.current&&!echoGuardRef.current.accept(transcript)){
          voiceTranscriptRef.current='';
          setMessage('');
          setLastError('Echo Guard: একই voice command আবার ধরা পড়েছে, তাই পুনরায় চালানো হয়নি।');
          return;
        }
        voiceTranscriptRef.current=transcript;
      }
    });
    const errorSub=ExpoSpeechRecognitionModule.addListener('error',(event)=>{
      setListening(false);
      if(wakeWordModeRef.current){wakeWordModeRef.current=false;wakeWordDetectedRef.current=false;setWakeWordOn(false);}
      if(event.error!=='aborted')setLastError('ভয়েস ইনপুট: '+(event.message||event.error||'সমস্যা হয়েছে'));
    });
    return()=>{startSub.remove();endSub.remove();resultSub.remove();errorSub.remove();};
  },[]);
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',nextState=>{
      if(nextState!=='active'&&wakeWordModeRef.current){
        wakeWordModeRef.current=false;
        wakeWordDetectedRef.current=false;
        wakeWordPendingCommandRef.current='';
        setWakeWordOn(false);
        try{ExpoSpeechRecognitionModule.stop();}catch(e){}
      }
    });
    return()=>subscription.remove();
  },[]);
  // Request microphone and notification permissions only when the user starts the related feature.
  // Keep the welcome screen visible until the user chooses login or guest mode.
  useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setAccount(data.session?.user||null));const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setAccount(session?.user||null));return()=>subscription.unsubscribe();},[]);
  useEffect(()=>{if(!account||!supabase||!loaded||!notesLoaded||!companionLoaded){setCloudProfileLoadedFor(null);return;}let alive=true;setCloudProfileLoadedFor(null);(async()=>{try{const [chatRows,noteRows,memoryRows,profile,localNotesRaw,localMemoriesRaw]=await Promise.all([loadCloudChat(),loadCloudNotes(),loadCloudMemories(),loadCompanionSettings(),AsyncStorage.getItem(NOTES_KEY),AsyncStorage.getItem('@maya_memories_v1')]);if(!alive)return;const localNotes=JSON.parse(localNotesRaw||'[]').filter(item=>!isCloudRecordId(item.id));const localMemories=JSON.parse(localMemoriesRaw||'[]').filter(item=>!isCloudRecordId(item.id));const mergedNotes=[...noteRows];for(const item of localNotes){try{const saved=await createCloudNote(item);mergedNotes.unshift(saved);}catch(e){mergedNotes.push(item);}}const mergedMemories=[...memoryRows];for(const item of localMemories){try{const saved=await createCloudMemory(item.text);mergedMemories.unshift(saved);}catch(e){mergedMemories.push(item);}}if(chatRows.length)setMessages(chatRows);setNotes(mergedNotes);setSavedMemories(mergedMemories);if(profile?.character)setCharacter({...DEFAULT_CHARACTER,...profile.character});if(Array.isArray(profile?.skills)&&profile.skills.length)setSkills(profile.skills.map(item=>typeof item==='string'?{...(DEFAULT_SKILLS.find(skill=>skill.name===item)||{}),id:DEFAULT_SKILLS.find(skill=>skill.name===item)?.id||item,name:item,enabled:true}:item));setCloudProfileLoadedFor(account.id);}catch(e){if(alive)setLastError('Cloud data লোড হয়নি: '+(e.message||''));}})();return()=>{alive=false;};},[account?.id,loaded,notesLoaded,companionLoaded]);
  useEffect(()=>{if(account?.id&&cloudProfileLoadedFor===account.id&&companionLoaded)saveCompanionSettings(character,skills).catch(e=>setLastError('Character/Skills sync হয়নি: '+(e.message||'')));},[character,skills,account?.id,cloudProfileLoadedFor,companionLoaded]);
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
  useEffect(()=>{AsyncStorage.getItem('@maya_macros_v1').then(raw=>{const parsed=JSON.parse(raw||'[]');if(Array.isArray(parsed))setMacros(parsed.slice(0,50));}).catch(()=>{});},[]);
  useEffect(()=>{AsyncStorage.setItem('@maya_macros_v1',JSON.stringify(macros.slice(0,50))).catch(()=>{});},[macros]);
  useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem(NOTES_KEY);if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))setNotes(parsed);}}catch(e){}finally{setNotesLoaded(true);}})();},[]);
  useEffect(()=>{if(notesLoaded)AsyncStorage.setItem(NOTES_KEY,JSON.stringify(notes)).catch(()=>{});},[notes,notesLoaded]);
  useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem('@maya_character_v1');if(raw)setCharacter({...DEFAULT_CHARACTER,...JSON.parse(raw)});const sr=await AsyncStorage.getItem('@maya_skills_v1');if(sr)setSkills(JSON.parse(sr));const mr=await AsyncStorage.getItem('@maya_memories_v1');if(mr)setSavedMemories(JSON.parse(mr));}catch(e){setLastError('MAYA profile load হয়নি: '+(e.message||''));}finally{setCompanionLoaded(true);}})();},[]);
  useEffect(()=>{if(companionLoaded)AsyncStorage.setItem('@maya_character_v1',JSON.stringify(character)).catch(()=>{});},[character,companionLoaded]);
  useEffect(()=>{if(companionLoaded)AsyncStorage.setItem('@maya_skills_v1',JSON.stringify(skills)).catch(()=>{});},[skills,companionLoaded]);
  useEffect(()=>{if(companionLoaded)AsyncStorage.setItem('@maya_memories_v1',JSON.stringify(savedMemories.slice(0,100))).catch(()=>{});},[savedMemories,companionLoaded]);
  useEffect(()=>{AsyncStorage.getItem('@maya_voice_enabled').then(value=>{if(value!==null)setVoiceEnabled(value==='yes');}).catch(()=>{}).finally(()=>setVoiceLoaded(true));},[]);
  useEffect(()=>{AsyncStorage.getItem('@maya_voice_language').then(value=>{if(value==='bn-BD'||value==='en-US')setVoiceLanguage(value);}).catch(()=>{});},[]);
  useEffect(()=>{AsyncStorage.setItem('@maya_voice_language',voiceLanguage).catch(()=>{});},[voiceLanguage]);
  useEffect(()=>{if(voiceLoaded)AsyncStorage.setItem('@maya_voice_enabled',voiceEnabled?'yes':'no').catch(()=>{});},[voiceEnabled,voiceLoaded]);

  const skillEnabled=(id)=>skills.some(item=>item.id===id&&item.enabled);
  const addCustomSkill=()=>{
    const name=customSkillName.trim();
    const instructions=customSkillMarkdown.trim();
    if(!name||!instructions){Alert.alert('Skill details needed','Skill-এর নাম এবং Markdown instructions দুটোই দাও।');return;}
    if(name.length>60||instructions.length>1200){Alert.alert('Skill too long','নাম সর্বোচ্চ ৬০ এবং Markdown instructions সর্বোচ্চ ১২০০ অক্ষর হতে পারবে।');return;}
    const id='custom-'+Date.now();
    setSkills(old=>[...old,{id,name,description:customSkillDescription.trim().slice(0,200)||'User-created Markdown skill',instructions,enabled:true,custom:true}]);
    setCustomSkillName('');setCustomSkillDescription('');setCustomSkillMarkdown('');
    Alert.alert('Custom Skill added','Skillটি চালু হয়েছে। পরবর্তী chat-এ MAYA এটি নির্দেশনা হিসেবে ব্যবহার করবে।');
  };
  const addMacro=()=>{
    const name=macroName.trim();
    const task=macroTask.trim();
    if(!name||!task){Alert.alert('Macro details needed','Macro-এর নাম ও কাজের নির্দেশনা দুটোই লিখো।');return;}
    if(name.length>60||task.length>1000){Alert.alert('Macro too long','নাম সর্বোচ্চ ৬০ এবং নির্দেশনা সর্বোচ্চ ১০০০ অক্ষর হতে পারবে।');return;}
    setMacros(old=>[{id:'macro-'+Date.now(),name,task,createdAt:new Date().toISOString()},...old].slice(0,50));
    setMacroName('');setMacroTask('');
    Alert.alert('Macro saved','Macroটি সংরক্ষিত হয়েছে। Run করলে MAYA Agent একটি পরিকল্পনা তৈরি করবে; প্রতিটি Phone Action-এর আগে আলাদা অনুমতি লাগবে।');
  };
  const deleteMacro=(id)=>Alert.alert('Delete Macro?','এই Macro মুছে যাবে।',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>setMacros(old=>old.filter(item=>item.id!==id))}]);
  const runMacro=async(macro)=>{
    if(!skillEnabled('agent')){Alert.alert('Agent skill বন্ধ','Skills থেকে Agent চালু করো।');return;}
    if(agentBusy)return;
    setAgentTask(macro.task);setAgentPlan(null);setAgentCompletedSteps([]);setScreen('agent');setAgentBusy(true);
    try{const result=await planTask(macro.task);setAgentPlan({...result.plan,execution:result.execution});}
    catch(e){Alert.alert('Macro চালানো যায়নি',e.message||'আবার চেষ্টা করো।');}
    finally{setAgentBusy(false);}
  };
  const deleteCustomSkill=(id)=>{
    Alert.alert('Delete this Skill?','এই custom skill এবং এর instructions মুছে যাবে।',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>setSkills(old=>old.filter(item=>item.id!==id))}]);
  };
  const readIntroPermissions=async()=>{
    try{
      const [mic,camera,photos,notifications]=await Promise.all([
        ExpoSpeechRecognitionModule.getPermissionsAsync().catch(()=>({granted:false,status:'undetermined'})),
        ImagePicker.getCameraPermissionsAsync().catch(()=>({granted:false,status:'undetermined'})),
        ImagePicker.getMediaLibraryPermissionsAsync().catch(()=>({granted:false,status:'undetermined'})),
        Notifications.getPermissionsAsync().catch(()=>({granted:false,status:'undetermined'}))
      ]);
      const status=value=>value?.granted||value?.status==='granted'?'granted':value?.status==='denied'?'denied':'unknown';
      setIntroPermissions({microphone:status(mic),camera:status(camera),photos:status(photos),notifications:status(notifications)});
    }catch(e){setLastError('Permission status পড়া যায়নি: '+(e.message||''));}
  };
  useEffect(()=>{if(introStep===2)readIntroPermissions();},[introStep]);
  useEffect(()=>{
    if(introStep!==2&&introStep!==3)return;
    const sub=AppState.addEventListener('change',state=>{
      if(state==='active'){
        if(introStep===2)readIntroPermissions();
        if(introStep===3)NativeModules.MayaScreenCapture?.isAccessibilityServiceEnabled?.().then(setIntroAccessibilityEnabled).catch(()=>{});
      }
    });
    return()=>sub.remove();
  },[introStep]);
  useEffect(()=>{
    if(introStep===3)NativeModules.MayaScreenCapture?.isAccessibilityServiceEnabled?.().then(setIntroAccessibilityEnabled).catch(()=>setIntroAccessibilityEnabled(false));
  },[introStep]);
  const openIntroSystemSetting=async(setting)=>{
    try{
      const module=NativeModules.MayaScreenCapture;
      if(module?.openSystemSetting)await module.openSystemSetting(setting);
      else await Linking.openSettings();
    }catch(e){Alert.alert('Settings খোলা যায়নি',e?.message||'Android Settings থেকে নিজে খুলে নাও।');}
  };
  const openIntroAccessibility=async()=>{
    try{const module=NativeModules.MayaScreenCapture;if(!module?.openAccessibilitySettings)throw new Error('নতুন Android build প্রয়োজন।');await module.openAccessibilitySettings();}
    catch(e){Alert.alert('Accessibility Settings',e?.message||'Android Settings থেকে MAYA-কে চালু করো।');}
  };
  const requestIntroPermission=async(kind)=>{
    if(introPermissionBusy)return;
    setIntroPermissionBusy(kind);
    try{
      if(introPermissions[kind]==='denied'){
        await Linking.openSettings();
        return;
      }
      let result;
      if(kind==='microphone')result=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      else if(kind==='camera')result=await ImagePicker.requestCameraPermissionsAsync();
      else if(kind==='photos')result=await ImagePicker.requestMediaLibraryPermissionsAsync();
      else if(kind==='notifications'){
        const current=await Notifications.getPermissionsAsync();
        result=current.granted?current:await Notifications.requestPermissionsAsync();
      }
      const granted=Boolean(result?.granted||result?.status==='granted');
      setIntroPermissions(old=>({...old,[kind]:granted?'granted':result?.status==='denied'?'denied':'unknown'}));
      if(!granted)Alert.alert('অনুমতি দেওয়া হয়নি','Android Settings থেকে MAYA-র '+({microphone:'Microphone',camera:'Camera',photos:'Photos',notifications:'Notifications'}[kind])+' permission চালু করতে পারো।');
    }catch(e){Alert.alert('Permission error',e?.message||'অনুমতি যাচাই করা যায়নি।');}
    finally{setIntroPermissionBusy('');}
  };

  const isCloudRecordId=(id)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id||''));
  const startVoiceInput=async()=>{
    if(wakeWordModeRef.current){wakeWordModeRef.current=false;setWakeWordOn(false);}
    if(!skillEnabled('voice')){Alert.alert('Voice skill বন্ধ','Skills থেকে Voice চালু করো।');return;}
    try{
      const permission=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if(!permission.granted){Alert.alert('মাইক্রোফোন অনুমতি প্রয়োজন','MAYA-কে ভয়েস কমান্ড দিতে Android-এর microphone permission চালু করো।');return;}
      setLastError('');
      voiceTranscriptRef.current='';voiceAutoSubmitRef.current=true;
      ExpoSpeechRecognitionModule.start({lang:voiceLanguage,interimResults:true,continuous:false,maxAlternatives:1});
    }catch(e){voiceAutoSubmitRef.current=false;setListening(false);Alert.alert('ভয়েস চালু হয়নি',e.message||'তোমার ফোনের speech recognition service পরীক্ষা করো।');}
  };
  const startWakeWordMode=async()=>{
    if(!skillEnabled('voice')){Alert.alert('Voice skill বন্ধ','Skills থেকে Voice চালু করো।');return;}
    if(listening){Alert.alert('Voice already active','আগের voice session বন্ধ করে আবার চেষ্টা করো।');return;}
    try{
      const permission=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if(!permission.granted){Alert.alert('মাইক্রোফোন অনুমতি প্রয়োজন','Wake Phrase ব্যবহার করতে microphone permission দাও।');return;}
      voiceAutoSubmitRef.current=false;voiceTranscriptRef.current='';wakeWordPendingCommandRef.current='';wakeWordDetectedRef.current=false;
      wakeWordModeRef.current=true;setWakeWordOn(true);setLastError('');
      ExpoSpeechRecognitionModule.start({lang:voiceLanguage,interimResults:true,continuous:true,maxAlternatives:1});
    }catch(e){
      wakeWordModeRef.current=false;setWakeWordOn(false);
      Alert.alert('Wake Phrase চালু হয়নি',e.message||'তোমার ফোনের speech recognition service পরীক্ষা করো।');
    }
  };
  const stopWakeWordMode=()=>{
    wakeWordModeRef.current=false;wakeWordDetectedRef.current=false;wakeWordPendingCommandRef.current='';setWakeWordOn(false);
    try{ExpoSpeechRecognitionModule.stop();}catch(e){setListening(false);}
  };
  const stopVoiceInput=()=>{try{ExpoSpeechRecognitionModule.stop();}catch(e){setListening(false);}};
  useEffect(()=>{startVoiceCaptureRef.current=startVoiceInput;});
  // Android VoiceInteractionSession opens MAYA with this explicit URI.
  // Route into chat and begin a user-visible, permission-gated push-to-talk session.
  useEffect(()=>{
    let active=true;
    const handleAssistantUrl=(url)=>{
      if(!active||typeof url!=='string'||!url.startsWith('maya://assistant'))return;
      setScreen('chat');
      setLastError('');
      // Let the app route settle before requesting microphone permission / starting recognition.
      requestAnimationFrame(()=>{if(active)startVoiceCaptureRef.current?.();});
    };
    Linking.getInitialURL().then(handleAssistantUrl).catch(()=>{});
    const subscription=Linking.addEventListener('url',({url})=>handleAssistantUrl(url));
    return()=>{active=false;subscription.remove();};
  },[]);
  const speakMayaReply=async(text,force=false)=>{
    if((!voiceEnabled&&!force)||!skillEnabled('voice')||Platform.OS==='web'||!text)return;
    try{
      if(voiceSoundRef.current){await voiceSoundRef.current.unloadAsync().catch(()=>{});voiceSoundRef.current=null;}
      setVoicePlaying(false);
      const response=await fetch(API_URL+'/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'ElevenLabs voice পাওয়া যায়নি');
      const {sound}=await Audio.Sound.createAsync({uri:'data:audio/mpeg;base64,'+data.audio},{shouldPlay:true});
      voiceSoundRef.current=sound;
      setVoicePlaying(true);
      sound.setOnPlaybackStatusUpdate(status=>{
        if(typeof status.isPlaying==='boolean')setVoicePlaying(status.isPlaying);
        if(status.didJustFinish){setVoicePlaying(false);sound.unloadAsync().catch(()=>{});if(voiceSoundRef.current===sound)voiceSoundRef.current=null;}
      });
    }catch(e){setVoicePlaying(false);setLastError('MAYA ভয়েস: '+(e.message||'ভয়েস চালু হয়নি')+'। Vercel-এ ELEVENLABS_API_KEY যোগ করা আছে কি না দেখো।');}
  };
  const send=async(overrideText)=>{
    const clean=String(overrideText??message).trim();if(!clean||busy)return;
    const next=[...messages,{from:'you',text:clean}].slice(-30);
    setMessages(next);setMessage('');setBusy(true);setLastError('');
    try{
      const history=next.slice(-20).map(m=>({role:m.from==='maya'?'model':'user',text:m.text}));
      const response=await fetch(API_URL+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',...(geminiKey?{'x-maya-gemini-key':geminiKey}:{})},body:JSON.stringify({messages:history,companion:buildCompanionContext(character,skills,savedMemories)})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'সার্ভারে সমস্যা হয়েছে');
      const reply=data.reply||'একটু পরে আবার বলো।';
      setMessages(old=>[...old,{from:'maya',text:reply}].slice(-100));
      speakMayaReply(reply);
      if(account){try{await syncChat([{from:'you',text:clean},{from:'maya',text:reply}]);}catch(syncError){setLastError('Cloud sync হয়নি: '+(syncError.message||'আবার চেষ্টা করো'));}}
    }catch(e){
      setMessages(old=>[...old,{from:'maya',text:'এই মুহূর্তে সংযোগ হচ্ছে না। একটু পরে আবার চেষ্টা করি?'}].slice(-100));      setLastError(e?.message||'সংযোগে সমস্যা হয়েছে');
    }finally{setBusy(false);}
  };
  const handleVoiceCommand=async(spoken)=>{
    const command=String(spoken||'').trim().toLowerCase();
    const routes=[
      {keys:['open notes','show notes','নোট খোলো','নোট দেখাও'],screen:'notes'},
      {keys:['open memory','show memory','মেমোরি খোলো','স্মৃতি দেখাও'],screen:'memory'},
      {keys:['open settings','show settings','সেটিংস খোলো'],screen:'settings'},
      {keys:['open visual hub','open camera','ভিজ্যুয়াল হাব খোলো','ক্যামেরা খোলো'],screen:'vision'},
      {keys:['open agent','start agent','এজেন্ট খোলো'],screen:'agent'},
      {keys:['open maya home','maya home'],screen:'home'},
      {keys:['open chat','talk to maya','চ্যাট খোলো'],screen:'chat'}
    ];
    const route=routes.find(item=>item.keys.some(key=>command===key||command.includes(key)));
    if(route){setScreen(route.screen);setMessage('');return;}
    if(['enable daily check-ins','turn on check-ins','maya check on me','দৈনিক খোঁজ নেওয়া চালু করো'].includes(command)){await enableProactiveCompanion();return;}
    if(['disable daily check-ins','turn off check-ins','stop check-ins','দৈনিক খোঁজ নেওয়া বন্ধ করো'].includes(command)){await disableProactiveCompanion();return;}
    if(command==='stop'||command==='stop listening'||command==='বন্ধ করো'||command==='থামো'){stopVoiceInput();return;}
    const deviceAction=parseVoiceDeviceCommand(spoken);
    if(deviceAction){
      const title=deviceAction.type==='open_app'?deviceAction.value+' খুলবে?':deviceAction.type==='dial'?'এই নম্বরে কল করার জন্য Dialer খুলবে?':deviceAction.type==='sms'?'এই SMS বার্তাটি Messages অ্যাপে খুলবে?':deviceAction.type==='set_alarm'?'Clock-এ Alarm review করবে?':deviceAction.type==='set_timer'?'Clock-এ Timer review করবে?':deviceAction.type==='accessibility_global_action'?'Android navigation action চালাবে?':'Android Settings খুলবে?';
      confirmDeviceAction(deviceAction,title);
      return;
    }
    await send(spoken);
  };
  useEffect(()=>{voiceCommandHandlerRef.current=handleVoiceCommand;});
  useEffect(()=>{AsyncStorage.getItem('@maya_proactive_checkins').then(value=>setProactiveEnabled(value==='yes')).catch(()=>{});},[]);
  const enableProactiveCompanion=async()=>{
    if(!skillEnabled('reminders')){Alert.alert('Reminders skill is off','Enable Reminders in Skills first.');return;}
    try{
      let status=(await Notifications.getPermissionsAsync()).status;
      if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
      if(status!=='granted'){Alert.alert('Permission needed','Allow notifications in Android settings to receive Maya check-ins.');return;}
      await Notifications.setNotificationChannelAsync('maya-companion',{name:'Maya check-ins',importance:Notifications.AndroidImportance.DEFAULT,vibrationPattern:[0,180,100,180],lightColor:'#55C8FF'});
      await Promise.all([9,13,21].map(hour=>Notifications.cancelScheduledNotificationAsync('maya-checkin-'+hour).catch(()=>{})));
      const moments=[
        {hour:9,minute:0,title:'Good morning 💙',body:'Good morning. How did you sleep? I hope today treats you kindly.'},
        {hour:13,minute:0,title:'Maya is checking in',body:'Have you had lunch and taken a little break? How are you feeling?'},
        {hour:21,minute:0,title:'A little check-in from Maya',body:'How was your day? If something is on your mind, I’m here to listen.'}
      ];
      for(const item of moments)await Notifications.scheduleNotificationAsync({identifier:'maya-checkin-'+item.hour,content:{title:item.title,body:item.body,sound:true,data:{kind:'maya-checkin'}},trigger:{hour:item.hour,minute:item.minute,repeats:true,channelId:'maya-companion'}});
      await AsyncStorage.setItem('@maya_proactive_checkins','yes');setProactiveEnabled(true);
      Alert.alert('Maya check-ins enabled','Maya will send up to three gentle daily check-ins. You can turn them off any time.');
    }catch(e){Alert.alert('Could not enable check-ins',e?.message||'Please try again.');}
  };
  const disableProactiveCompanion=async()=>{await Promise.all([9,13,21].map(hour=>Notifications.cancelScheduledNotificationAsync('maya-checkin-'+hour).catch(()=>{})));await AsyncStorage.setItem('@maya_proactive_checkins','no');setProactiveEnabled(false);};
  const enableReminder=async()=>{
    if(!skillEnabled('reminders')){Alert.alert('Reminder skill বন্ধ','Skills থেকে Reminder চালু করো।');return;}
    try{
      let status=(await Notifications.getPermissionsAsync()).status;
      if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
      if(status!=='granted'){Alert.alert('অনুমতি প্রয়োজন','ফোনের Settings থেকে notification অনুমতি চালু করুন।');return;}
      await Notifications.setNotificationChannelAsync('maya-reminders',{name:'Maya reminders',importance:Notifications.AndroidImportance.DEFAULT,vibrationPattern:[0,250,250,250],lightColor:'#A6F0D5'});
      const previousId=await AsyncStorage.getItem('@maya_daily_notification_id');
      if(previousId)await Notifications.cancelScheduledNotificationAsync(previousId).catch(()=>{});
      const reminderId=await Notifications.scheduleNotificationAsync({identifier:'maya-daily-reminder',content:{title:'Maya তোমাকে মনে করছে 💚',body:'সময় পেলে এসো, দুজনে গল্প করি।',sound:true,data:{kind:'maya-daily-reminder'}},trigger:{hour:9,minute:0,repeats:true,channelId:'maya-reminders'}});
      await AsyncStorage.setItem('@maya_daily_notification_id',reminderId);
      await AsyncStorage.setItem('@maya_daily_notification','yes');setNotificationOn(true);Alert.alert('চালু হয়েছে','প্রতিদিন সকাল ৯টায় reminder আসবে।');
    }catch(e){Alert.alert('সমস্যা হয়েছে',e?.message||'Reminder সেট করা যায়নি।');}
  };
  const disableReminder=async()=>{const reminderId=await AsyncStorage.getItem('@maya_daily_notification_id');if(reminderId)await Notifications.cancelScheduledNotificationAsync(reminderId).catch(()=>{});await AsyncStorage.removeItem('@maya_daily_notification_id');await AsyncStorage.setItem('@maya_daily_notification','no');setNotificationOn(false);Alert.alert('বন্ধ হয়েছে','দৈনিক reminder বন্ধ করা হয়েছে।');};
  const submitAuth=async(create)=>{if(authBusy)return;setAuthBusy(true);try{const result=create?await signUp(email.trim(),password,displayName.trim()):await signIn(email.trim(),password);if(result.error)throw result.error;if(create&&!result.data.session)Alert.alert('Email যাচাই','তোমার Emailে verification link পাঠানো হয়েছে।');else{setAccount(result.data.user);setScreen('home');Alert.alert('সফল','MAYA account-এ Sign In হয়েছে।');}}catch(e){Alert.alert('Sign In হয়নি',e.message||'আবার চেষ্টা করো।');}finally{setAuthBusy(false);}};
  const clearAgentRun=()=>{setAgentPlan(null);setAgentCompletedSteps([]);AsyncStorage.removeItem(AGENT_RUN_KEY).catch(()=>{});};
  const runAgent=async()=>{if(!skillEnabled('agent')){Alert.alert('Agent skill বন্ধ','Skills থেকে Agent চালু করো।');return;}if(!agentTask.trim()||agentBusy)return;setAgentBusy(true);setAgentPlan(null);setAgentCompletedSteps([]);try{const result=await planTask(agentTask.trim());setAgentPlan({...result.plan,execution:result.execution});}catch(e){Alert.alert('Agent সমস্যা',e.message||'আবার চেষ্টা করো।');}finally{setAgentBusy(false);}};
  const runSubAgentReview=async()=>{if(!skillEnabled('subagents')){Alert.alert('Sub-agents বন্ধ','Skills থেকে Sub-agents চালু করো।');return;}if(!agentTask.trim()||subAgentBusy)return;setSubAgentBusy(true);setSubAgentResults([]);try{const result=await runSubAgentAnalysis(agentTask.trim());setSubAgentResults(result.results||[]);}catch(e){Alert.alert('Sub-agent সমস্যা',e.message||'আবার চেষ্টা করো।');}finally{setSubAgentBusy(false);}};
  const startScreenSharing=async()=>{
    if(!skillEnabled('vision')){Alert.alert('Visual Hub skill বন্ধ','Skills থেকে Visual Hub চালু করো।');return;}
    const nativeModule=NativeModules.MayaScreenCapture;
    if(!nativeModule){Alert.alert('নতুন Android build প্রয়োজন','এই native screen capture module ব্যবহার করতে নতুন APK build করতে হবে।');return;}
    if(screenCaptureOn||screenCapturePending)return;
    setScreenCapturePending(true);
    try{await nativeModule.start();}
    catch(e){setScreenCapturePending(false);Alert.alert('Screen sharing চালু হয়নি',e?.message||'Android permission flow শুরু করা যায়নি।');}
  };
  const stopScreenSharing=async()=>{
    const nativeModule=NativeModules.MayaScreenCapture;
    if(!nativeModule){setScreenCaptureOn(false);setScreenFrame('');return;}
    try{await nativeModule.stop();}
    catch(e){Alert.alert('Screen sharing বন্ধ হয়নি',e?.message||'আবার চেষ্টা করো।');}
  };
  const analyzeCurrentScreen=async()=>{
    if(!screenFrame){Alert.alert('Screen frame পাওয়া যায়নি','Screen sharing চালু করে কয়েক সেকেন্ড অপেক্ষা করো।');return;}
    if(visionBusy)return;
    setVisionBusy(true);setVisionResult('');
    try{
      const response=await fetch(API_URL+'/api/vision',{method:'POST',headers:{'Content-Type':'application/json',...(geminiKey?{'x-maya-gemini-key':geminiKey}:{})},body:JSON.stringify({image:screenFrame,mimeType:'image/jpeg',prompt:visionQuestion.trim()||'এই Android screen-টি বাংলায় বিশ্লেষণ করো। দৃশ্যমান লেখা, app state, button ও ব্যবহারকারীর পরবর্তী নিরাপদ পদক্ষেপ বলো। শুধু দৃশ্যমান তথ্যের ভিত্তিতে উত্তর দাও।'})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Screen analysis failed');
      setVisionResult(data.answer||'কোনো বিশ্লেষণ পাওয়া যায়নি।');
    }catch(e){Alert.alert('Screen analysis failed',e?.message||'আবার চেষ্টা করো।');}
    finally{setVisionBusy(false);}
  };
  const chooseVisionImage=async(source)=>{
    if(!skillEnabled('vision')){Alert.alert('Visual Hub skill বন্ধ','Skills থেকে Visual Hub চালু করো।');return;}
    try{
      const usesCamera=source==='camera'||source==='mood';
      if(usesCamera){
        const permission=await ImagePicker.requestCameraPermissionsAsync();
        if(!permission.granted){Alert.alert('ক্যামেরা অনুমতি প্রয়োজন','Android Settings থেকে MAYA-কে ক্যামেরা অনুমতি দাও।');return;}
      }else{
        const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
        if(!permission.granted){Alert.alert('ছবির অনুমতি প্রয়োজন','স্ক্রিনশট বাছাই করতে photo permission দাও।');return;}
      }
      const result=usesCamera
        ?await ImagePicker.launchCameraAsync({mediaTypes:['images'],base64:true,quality:0.65})
        :await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],base64:true,quality:0.65});
      if(result.canceled||!result.assets?.[0])return;
      const asset=result.assets[0];
      if(!asset.base64){Alert.alert('ছবি পড়া যায়নি','আবার ছবি বেছে নাও।');return;}
      setVisionImage(asset.uri);setVisionResult('');setVisionBusy(true);
      const moodPrompt='The user explicitly requested a one-time, consented mood check from this photo. Reply in Bengali. If a face is clearly visible, describe only observable facial expression cues such as smiling, frowning, or neutral, and state that this is uncertain and cannot reveal the person’s true inner feelings. Do not infer identity, personality, mental health, diagnosis, or sensitive traits. If no clear face is visible, say you cannot assess expression. Be gentle and ask the user how they actually feel. Additional user context: '+(visionQuestion.trim()||'None provided.');
      const prompt=source==='mood'?moodPrompt:(visionQuestion.trim()||(source==='camera'?'এই ছবিটি বাংলায় বিস্তারিত বর্ণনা করো। গুরুত্বপূর্ণ বস্তু, লেখা এবং দৃশ্যমান তথ্য বলো।':'এই স্ক্রিনশট/ছবিটি বাংলায় বিশ্লেষণ করো। দৃশ্যমান লেখা, অ্যাপের অবস্থা ও ব্যবহারকারীর পরবর্তী নিরাপদ পদক্ষেপ ব্যাখ্যা করো।'));
      const response=await fetch(API_URL+'/api/vision',{method:'POST',headers:{'Content-Type':'application/json',...(geminiKey?{'x-maya-gemini-key':geminiKey}:{})},body:JSON.stringify({image:asset.base64,mimeType:asset.mimeType||'image/jpeg',prompt})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'ছবি বিশ্লেষণ করা যায়নি');
      setVisionResult(data.answer||'কোনো বিশ্লেষণ পাওয়া যায়নি।');
    }catch(e){Alert.alert('বিশ্লেষণ ব্যর্থ',e.message||'আবার চেষ্টা করো।');}
    finally{setVisionBusy(false);}
  };
  const confirmDeviceAction=(action,title='ফোনে কাজ চালাবে?',onSuccess)=>{
    const browserAction=action?.type==='open_url'||action?.type==='search_web';
    if(!skillEnabled(browserAction?'agent':'device')){Alert.alert(browserAction?'Agent skill বন্ধ':'Phone actions skill বন্ধ',browserAction?'Skills থেকে Agent চালু করো।':'Skills থেকে Phone Actions চালু করো।');return;}
    const description=describeDeviceAction(action);
    Alert.alert(title,description,[{text:'এখন নয়',style:'cancel'},{text:'চালিয়ে যাও',onPress:async()=>{try{await executeDeviceAction(action);if(onSuccess)onSuccess();}catch(e){Alert.alert('কাজটি করা যায়নি',e.message||'ফোনে এই কাজটি সমর্থিত নয়।');}}}]);
  };
  const openAppShortcut=(name)=>confirmDeviceAction({type:'open_app',value:name},name+' খুলবে?');
  const addNote=async()=>{if(!skillEnabled('notes')){Alert.alert('Notes skill বন্ধ','Skills থেকে Notes চালু করো।');return;}const title=noteTitle.trim();const content=noteBody.trim();if(!title&&!content)return;const local={id:'local-'+Date.now(),title:title||'নতুন Notes',content,createdAt:new Date().toISOString()};setNotes(old=>[local,...old]);setNoteTitle('');setNoteBody('');if(account){try{const saved=await createCloudNote(local);setNotes(old=>old.map(item=>item.id===local.id?saved:item));}catch(e){setLastError('Notes Cloud-এ সংরক্ষণ হয়নি: '+(e.message||''));}}};
  const deleteNote=(id)=>Alert.alert('Notes মুছবে?','এই Notesটি মুছে যাবে।',[{text:'না',style:'cancel'},{text:'মুছে ফেলো',style:'destructive',onPress:async()=>{setNotes(old=>old.filter(n=>n.id!==id));if(account&&isCloudRecordId(id))try{await deleteCloudNote(id);}catch(e){setLastError('Cloud Notes মুছতে সমস্যা: '+(e.message||''));}}}]);
  const saveMemory=async()=>{if(!skillEnabled('memory')){Alert.alert('Memory skill বন্ধ','Skills থেকে Memory চালু করো।');return;}const value=memoryDraft.trim();if(!value)return;const local={id:'local-'+Date.now(),text:value,createdAt:new Date().toISOString()};setSavedMemories(old=>[local,...old].slice(0,100));setMemoryDraft('');if(account){try{const saved=await createCloudMemory(value);setSavedMemories(old=>old.map(item=>item.id===local.id?saved:item));}catch(e){setLastError('Memory Cloud-এ সংরক্ষণ হয়নি: '+(e.message||''));}}};
  const deleteSavedMemory=async(id)=>{setSavedMemories(old=>old.filter(item=>item.id!==id));if(account&&!String(id).startsWith('local-'))try{await deleteCloudMemory(id);}catch(e){setLastError('Cloud Memory মুছতে সমস্যা: '+(e.message||''));}};
  const clearMemory=()=>Alert.alert('Memory মুছবে?','এই ফোনে Saved Conversations মুছে যাবে।',[
    {text:'না',style:'cancel'},
    {text:'মুছে ফেলো',style:'destructive',onPress:async()=>{const starter=[{from:'maya',text:'আমাদের নতুন গল্প শুরু হোক। আজ কেমন আছো?'}];setMessages(starter);setSavedMemories([]);await AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(starter));if(account){try{const ids=savedMemories.filter(item=>isCloudRecordId(item.id)).map(item=>item.id);await Promise.all(ids.map(deleteCloudMemory));await clearCloudChat();}catch(e){setLastError('কিছু Cloud Memory বা chat মুছতে সমস্যা হয়েছে।');}}}}
  ]);

  const exportBackup=async()=>{
    if(backupBusy)return;
    setBackupBusy(true);
    try{
      const backup=createMayaBackup({messages,notes,memories:savedMemories,character,skills,macros,voiceEnabled,voiceLanguage});
      const result=await Share.share({title:'MAYA AI Backup',message:backup});
      if(result.action===Share.sharedAction)Alert.alert('Backup ready','MAYA-র ব্যাকআপ শেয়ার করার জন্য প্রস্তুত। Share sheet থেকে Drive, Files বা নিজের পছন্দের জায়গা বেছে নাও।');
    }catch(e){Alert.alert('Backup failed',e?.message||'ব্যাকআপ তৈরি করা যায়নি।');}
    finally{setBackupBusy(false);}
  };
  const importBackup=()=>{
    if(!backupImportText.trim())return;
    try{
      const data=parseMayaBackup(backupImportText);
      Alert.alert('Restore this backup?','বর্তমান ফোনের Chat, Notes, Memories, Character ও Skills ব্যাকআপের তথ্য দিয়ে প্রতিস্থাপিত হবে। Chat, Notes ও Memories Cloud-এ লেখা হবে না; Sign In থাকলে Character ও Skills আগের নিয়মে sync হতে পারে।',[{text:'Cancel',style:'cancel'},{text:'Restore',onPress:()=>{
        setMessages(data.messages);
        setNotes(data.notes);
        setSavedMemories(data.memories);
        setCharacter({...DEFAULT_CHARACTER,...data.character});
        setSkills(data.skills.length?data.skills:DEFAULT_SKILLS);
        setMacros(Array.isArray(data.macros)?data.macros:[]);
        if(typeof data.preferences.voiceEnabled==='boolean')setVoiceEnabled(data.preferences.voiceEnabled);
        if(data.preferences.voiceLanguage==='bn-BD'||data.preferences.voiceLanguage==='en-US')setVoiceLanguage(data.preferences.voiceLanguage);
        setBackupImportText('');
        Alert.alert('Restore complete','ব্যাকআপের তথ্য এই ফোনে ফিরিয়ে আনা হয়েছে। Chat, Notes ও Memories Cloud-এ লেখা হয়নি; Character ও Skills-এর cloud sync আগের নিয়মেই চলবে।');
      }}]);
    }catch(e){Alert.alert('Invalid backup',e?.message||'এই JSON ফাইলটি MAYA backup নয় বা ক্ষতিগ্রস্ত।');}
  };

  if(screen==='intro')return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={[s.intro,{backgroundColor:'#050A18'}]}>
      <View style={{position:'absolute',top:22,left:22,right:22,flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
        <Pressable onPress={()=>setIntroStep(3)}><Text style={{color:C.muted,fontSize:14}}>Skip</Text></Pressable>
        <Pressable onPress={()=>setIntroSound(v=>!v)}><Text style={{color:C.mint,fontSize:20}}>{introSound?'◖))':'◖×'}</Text></Pressable>
      </View>
      <MayaOrb size={introStep===0?190:150}/>
      {introStep===0?<><Text style={[s.logo,{color:'#EAF6FF',letterSpacing:10}]}>MAYA</Text><Text style={s.introSub}>Tumhari AI. Tumhari awaaz.</Text><Text style={[s.introSub,{marginTop:22,textAlign:'center'}]}>তোমার প্রতিদিনের কাজের স্মার্ট সঙ্গী।</Text></>:null}
      {introStep===1?<><Text style={[s.logo,{color:'#EAF6FF',letterSpacing:8}]}>MAYA</Text><Text style={[s.introBangla,{color:'#8DDCFF'}]}>Tumhari AI. Tumhari awaaz.</Text><Text style={[s.introSub,{textAlign:'center',lineHeight:22}]}>Talk, create, explore, and get things done with your personal AI companion.</Text></>:null}
      {introStep===2?<><Text style={[s.heroTitle,{fontSize:25,textAlign:'center'}]}>অনুমতি সেটআপ</Text><Text style={[s.introSub,{textAlign:'center',lineHeight:21,marginTop:10}]}>প্রতিটি অনুমতি এখানে পরীক্ষা বা চালু করতে পারো। এখনই সব অনুমতি দেওয়া বাধ্যতামূলক নয়।</Text><View style={{width:'100%',maxWidth:340,gap:9,marginTop:18}}>{[{id:'microphone',name:'Microphone',desc:'বাংলা Voice Input ও Wake Phrase',status:introPermissions.microphone,action:()=>requestIntroPermission('microphone')},{id:'camera',name:'Camera',desc:'Visual Hub-এ ছবি তোলা',status:introPermissions.camera,action:()=>requestIntroPermission('camera')},{id:'photos',name:'Photos & Files',desc:'Gallery থেকে ছবি বাছাই',status:introPermissions.photos,action:()=>requestIntroPermission('photos')},{id:'notifications',name:'Notifications',desc:'Reminder ও Maya check-in',status:introPermissions.notifications,action:()=>requestIntroPermission('notifications')}].map(item=><Pressable key={item.id} onPress={item.action} disabled={introPermissionBusy===item.id} style={{padding:11,borderRadius:13,backgroundColor:'#10213D',borderWidth:1,borderColor:item.status==='granted'?'#56B995':'#284A78'}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:'#F4F8FF',fontWeight:'800'}}>{item.name}</Text><Text style={{color:item.status==='granted'?'#56B995':'#8DDCFF',fontSize:11,fontWeight:'800'}}>{introPermissionBusy===item.id?'Checking…':item.status==='granted'?'✓ Allowed':item.status==='denied'?'Denied · Tap to retry':'Tap to allow'}</Text></View><Text style={{color:C.muted,fontSize:11,marginTop:3}}>{item.desc}</Text></Pressable>)}</View><Text style={[s.introSub,{fontSize:11,textAlign:'center',marginTop:9}]}>Contacts, SMS ও Location-এর অনুমতি এখন চাওয়া হচ্ছে না—বর্তমান অ্যাপে এগুলোর জন্য প্রয়োজনীয় পূর্ণ ফিচার চালু নেই।</Text></>:null}
      {introStep===3?<><Text style={[s.heroTitle,{fontSize:25,textAlign:'center'}]}>অতিরিক্ত সেটআপ</Text><Text style={[s.introSub,{textAlign:'center',lineHeight:21,marginTop:10}]}>শুধু প্রয়োজন হলে Android-এর নির্দিষ্ট সেটিংস খুলবে। এগুলো ঐচ্ছিক।</Text><View style={{width:'100%',maxWidth:340,gap:10,marginTop:18}}><Pressable onPress={openIntroAccessibility} style={{padding:12,borderRadius:13,backgroundColor:'#10213D',borderWidth:1,borderColor:introAccessibilityEnabled?'#56B995':'#284A78'}}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={{color:'#F4F8FF',fontWeight:'800'}}>Accessibility Service</Text><Text style={{color:introAccessibilityEnabled?'#56B995':'#8DDCFF',fontSize:11,fontWeight:'800'}}>{introAccessibilityEnabled?'✓ Enabled':'Open Settings'}</Text></View><Text style={{color:C.muted,fontSize:11,marginTop:3}}>শুধু Android-এর অনুমোদিত Back, Home ও navigation action-এর জন্য। Screen content পড়া হয় না।</Text></Pressable><Pressable onPress={()=>openIntroSystemSetting('default_apps')} style={{padding:12,borderRadius:13,backgroundColor:'#10213D',borderWidth:1,borderColor:'#284A78'}}><Text style={{color:'#F4F8FF',fontWeight:'800'}}>Default Assistant</Text><Text style={{color:C.muted,fontSize:11,marginTop:3}}>Android-এর Default apps settings খুলবে। ফোন সমর্থন করলে MAYA নির্বাচন করতে পারো।</Text></Pressable><Pressable onPress={()=>openIntroSystemSetting('app')} style={{padding:12,borderRadius:13,backgroundColor:'#10213D',borderWidth:1,borderColor:'#284A78'}}><Text style={{color:'#F4F8FF',fontWeight:'800'}}>MAYA App Settings</Text><Text style={{color:C.muted,fontSize:11,marginTop:3}}>Permission, battery ও notification সেটিংস নিজে পর্যালোচনা করো।</Text></Pressable></View><Text style={[s.introSub,{textAlign:'center',marginTop:12}]}>কোনো Accessibility বা Assistant setting তোমার অনুমতি ছাড়া চালু হবে না।</Text></>:null}
      <View style={{width:'100%',maxWidth:340,gap:10,marginTop:24}}>{introStep<3?<PrimaryButton title={introStep===0?'শুরু করি':'Continue'} onPress={()=>setIntroStep(v=>Math.min(3,v+1))}/>:<><PrimaryButton title="সাইন ইন / অ্যাকাউন্ট তৈরি" onPress={()=>setScreen('settings')}/><PrimaryButton title="অতিথি হিসেবে চালিয়ে যাও" secondary onPress={()=>setScreen('home')}/></>}</View>
      <View style={{flexDirection:'row',gap:9,marginTop:20}}>{[0,1,2,3].map(i=><View key={i} style={{width:i===introStep?22:7,height:7,borderRadius:5,backgroundColor:i===introStep?'#55C8FF':'#314363'}}/>)}</View>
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
      <MayaOrb size={138} speaking={voicePlaying} listening={listening} thinking={busy}/>
      <Text style={s.heroTitle}>আমি মায়া</Text>
      <Text style={s.heroCopy}>তোমার কথা বলো।{'\n'}আমি শুনছি।</Text>
      <PrimaryButton title="কথা শুরু করো   ↗" onPress={()=>setScreen('chat')}/>
    </View>
    <View style={s.sectionRow}><Text style={s.sectionTitle}>Made for You</Text><Text style={s.sectionHint}>EXPLORE</Text></View>
    <View style={s.featureGrid}>
      <Pressable onPress={()=>setScreen('chat')} style={[s.featureCard,{backgroundColor:'#F0F3FF'}]}><View style={[s.featureIcon,{backgroundColor:'#E1E8FF'}]}><Text style={{color:C.mint,fontSize:21}}>✧</Text></View><Text style={s.featureTitle}>AI Chat</Text><Text style={s.featureSub}>Chat with Maya</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('notes')} style={[s.featureCard,{backgroundColor:'#F2EEFF'}]}><View style={[s.featureIcon,{backgroundColor:'#E8E0FF'}]}><Text style={{color:C.lilac,fontSize:21}}>▤</Text></View><Text style={s.featureTitle}>My Notes</Text><Text style={s.featureSub}>Ideas and plans</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('memory')} style={[s.featureCard,{backgroundColor:'#FFF2EC'}]}><View style={[s.featureIcon,{backgroundColor:'#FFE6D9'}]}><Text style={{color:C.coral,fontSize:21}}>♡</Text></View><Text style={s.featureTitle}>Memory</Text><Text style={s.featureSub}>Things worth remembering</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('agent')} style={[s.featureCard,{backgroundColor:'#EAF4FF'}]}><View style={[s.featureIcon,{backgroundColor:'#DCEEFF'}]}><Text style={{color:'#A8D6F2',fontSize:21}}>⚙</Text></View><Text style={s.featureTitle}>Agent Mode</Text><Text style={s.featureSub}>কাজের পরিকল্পনা করো</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('vision')} style={[s.featureCard,{backgroundColor:'#EAF5F7'}]}><View style={[s.featureIcon,{backgroundColor:'#DDF0F3'}]}><Text style={{color:'#A8D6F2',fontSize:21}}>▧</Text></View><Text style={s.featureTitle}>Visual Hub</Text><Text style={s.featureSub}>Analyse photos and screenshots</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('tools')} style={[s.featureCard,{backgroundColor:'#FFF4E8'}]}><View style={[s.featureIcon,{backgroundColor:'#FFE8D1'}]}><Text style={{color:C.coral,fontSize:21}}>⌁</Text></View><Text style={s.featureTitle}>Phone Actions</Text><Text style={s.featureSub}>Calls, messages and app shortcuts</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('character')} style={[s.featureCard,{backgroundColor:'#F1EDFF'}]}><View style={[s.featureIcon,{backgroundColor:'#E5DEFF'}]}><Text style={{color:C.lilac,fontSize:21}}>✦</Text></View><Text style={s.featureTitle}>Character</Text><Text style={s.featureSub}>MAYA-র ব্যক্তিত্ব সাজাও</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('skills')} style={[s.featureCard,{backgroundColor:'#E8F6F1'}]}><View style={[s.featureIcon,{backgroundColor:'#D9F0E8'}]}><Text style={{color:C.mint,fontSize:21}}>⌘</Text></View><Text style={s.featureTitle}>Skills</Text><Text style={s.featureSub}>কাজের ক্ষমতা চালু/বন্ধ</Text><Text style={s.featureArrow}>↗</Text></Pressable>
      <Pressable onPress={()=>setScreen('world')} style={[s.featureCard,{backgroundColor:'#FFF5E7'}]}><View style={[s.featureIcon,{backgroundColor:'#F8E8C9'}]}><Text style={{color:C.coral,fontSize:21}}>☼</Text></View><Text style={s.featureTitle}>Your World</Text><Text style={s.featureSub}>আজকের Notes ও রিমাইন্ডার</Text><Text style={s.featureArrow}>↗</Text></Pressable>
    </View>
    <View style={s.quoteCard}><Text style={s.quoteMark}>“</Text><Text style={s.quoteText}>কখনো কখনো শুধু একজন মন দিয়ে শুনলেই দিনটা সুন্দর হয়ে যায়।</Text><Text style={s.quoteBy}>— MAYA</Text></View>
  </ScrollView>;
  const chat=<KeyboardAvoidingView style={s.chatRoot} behavior={Platform.OS==='ios'?'padding':'height'}>
    <Header title="Chat with Maya" sub="I’m here to listen" onBack={()=>setScreen('home')}/>
    <ScrollView style={s.chatScroll} contentContainerStyle={s.chatList} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={s.chatWelcome}><MayaOrb size={48} speaking={voicePlaying} listening={listening} thinking={busy}/><Text style={s.chatWelcomeTitle}>হাই, আমি মায়া 💚</Text><Text style={s.chatWelcomeSub}>যা ইচ্ছে বলতে পারো।</Text></View>
      {messages.map((m,i)=><View key={i} style={[s.bubble,m.from==='you'?s.mine:s.theirs]}><Text style={[s.bubbleText,m.from==='you'&&{color:'#10221E'}]}>{m.text}</Text></View>)}
      {busy?<View style={s.typingRow}><ActivityIndicator color={C.mint}/><Text style={s.typing}>Maya is thinking...</Text></View>:null}
      {lastError?<Text style={s.errorText}>{lastError}</Text>:null}
    </ScrollView>
    <View style={s.composer}><TextInput value={message} onChangeText={setMessage} placeholder={listening?'MAYA is listening...':'Message Maya...'} placeholderTextColor={C.muted} style={s.input} multiline/><Pressable onPress={()=>setVoiceEnabled(v=>!v)} style={{width:38,height:46,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:17,color:voiceEnabled?C.mint:C.muted}}>{voiceEnabled?'🔊':'🔇'}</Text></Pressable><Pressable onPress={listening?stopVoiceInput:startVoiceInput} disabled={busy} style={{width:46,height:46,borderRadius:16,backgroundColor:listening?'#7A3E42':C.surface2,borderWidth:1,borderColor:listening?'#D67C82':C.line,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:19,color:listening?'#FFFFFF':C.mint}}>{listening?'■':'🎙'}</Text></Pressable><Pressable onPress={()=>send()} disabled={busy||!message.trim()} style={[s.send,(busy||!message.trim())&&{opacity:.4}]}><Text style={s.sendText}>↑</Text></Pressable></View>
  </KeyboardAvoidingView>;

  const notesScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="My Notes" sub="গুরুত্বপূর্ণ Ideas and plans" onBack={()=>setScreen('home')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Create a New Note</Text>
      <TextInput value={noteTitle} onChangeText={setNoteTitle} placeholder="Note title" placeholderTextColor={C.muted} style={s.noteInput}/>
      <TextInput value={noteBody} onChangeText={setNoteBody} placeholder="Write here..." placeholderTextColor={C.muted} multiline style={[s.noteInput,{minHeight:100,textAlignVertical:'top'}]}/>
      <PrimaryButton title="Save Note  +" onPress={addNote}/>
    </View>
    <Text style={[s.sectionTitle,{marginHorizontal:18,marginTop:8}]}>Saved Notes ({notes.length})</Text>
    {notes.length===0?<View style={s.settingCard}><Text style={s.settingSub}>এখনো কোনো Notes নেই। তোমার ভাবনা বা পরিকল্পনা এখানে লিখে রাখো।</Text></View>:notes.map(n=><View key={n.id} style={s.noteCard}><View style={{flex:1}}><Text style={s.settingTitle}>{n.title}</Text><Text style={s.settingSub}>{n.content}</Text><Text style={s.noteDate}>{new Date(n.createdAt).toLocaleDateString()}</Text></View><Pressable onPress={()=>deleteNote(n.id)}><Text style={{color:'#F2A59B',fontSize:12,fontWeight:'800'}}>Delete</Text></Pressable></View>)}
  </ScrollView>;

  const agent=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled"><Header title="MAYA Agent" sub="Plan tasks step by step" onBack={()=>setScreen('home')}/><View style={s.settingCard}><Text style={s.settingTitle}>What needs to be done?</Text><TextInput value={agentTask} onChangeText={setAgentTask} multiline placeholder="যেমন: আগামীকালের কাজের তালিকা তৈরি করো" placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:100,textAlignVertical:'top'}]}/><PrimaryButton title={agentBusy?'Planning...':'Create Plan'} onPress={runAgent} disabled={agentBusy||!agentTask.trim()}/><Text style={s.settingSub}>Agent পরিকল্পনা তৈরি করে। Phone Actions, Browser Search এবং HTTPS page প্রতিটি ধাপে তোমার আলাদা অনুমতি নিয়ে চালায়। Form পূরণ, login, click, submit, purchase বা upload তুমি নিজে করবে; MAYA নির্দেশনা দেবে, নিজে submit করবে না।</Text></View><View style={s.settingCard}><Text style={s.settingTitle}>Sub-agents দিয়ে আলাদা বিশ্লেষণ</Text><Text style={s.settingSub}>Three AI perspectives review the task: planning, analysis, and safety.</Text><PrimaryButton title={subAgentBusy?'Agents are reviewing...':'Run 3 Sub-agents'} secondary onPress={runSubAgentReview} disabled={subAgentBusy||!agentTask.trim()}/>{subAgentResults.map(item=><View key={item.id} style={{paddingVertical:10,borderTopWidth:1,borderTopColor:C.line}}><Text style={s.settingTitle}>{item.name}</Text><Text style={s.settingSub}>{item.result}</Text></View>)}<Text style={s.settingSub}>এটি সমান্তরাল AI বিশ্লেষণ; ওয়েব ব্রাউজিং বা ফোনে কাজ সম্পাদন করে না।</Text></View>{agentPlan?<View style={s.settingCard}><Text style={s.settingTitle}>{agentPlan.summary||'কাজের পরিকল্পনা'}</Text><Text style={s.settingSub}>{agentRunRestored?'এই পরিকল্পনা ও সম্পন্ন ধাপ ফোনে সংরক্ষিত থাকে; অ্যাপ বন্ধ করে ফিরলেও চালিয়ে যেতে পারবে।':'পরিকল্পনা সংরক্ষণ হচ্ছে…'}</Text>{(agentPlan.steps||[]).map((step,i)=><View key={String(i)} style={{paddingVertical:10,borderBottomWidth:1,borderBottomColor:C.line}}><Text style={s.settingTitle}>{i+1}. {step.title||step.action||step.description}</Text><Text style={{fontSize:11,color:agentCompletedSteps.includes(step.id)?C.green:C.muted,marginTop:3}}>{agentCompletedSteps.includes(step.id)?'✓ সম্পন্ন':'অপেক্ষমাণ / পরিকল্পিত'}</Text><Text style={s.settingSub}>{step.description||step.detail||''}</Text>{step.requires_confirmation?<Text style={{color:C.coral,fontSize:11,marginTop:4}}>Your approval is required</Text>:null}{(step.kind==='device_action'||step.kind==='web_action')&&step.action&&step.action.type!=='none'?<><Text style={s.settingSub}>{describeDeviceAction(step.action)}</Text><PrimaryButton small title="Review & Run" onPress={()=>confirmDeviceAction(step.action,'MAYA Agent-এর অনুমতি',()=>setAgentCompletedSteps(old=>old.includes(step.id)?old:[...old,step.id]))}/></>:null}</View>)}<Text style={s.settingSub}>সম্পন্ন: {agentCompletedSteps.length}/{(agentPlan.steps||[]).length} ধাপ। প্রতিটি কাজের আগে আলাদা অনুমতি লাগে; অন্য ধাপগুলো পরিকল্পনা হিসেবেই থাকবে।</Text><PrimaryButton title="Clear Saved Plan" secondary onPress={clearAgentRun}/></View>:null}</ScrollView>;

  const vision=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="Visual Hub" sub="Camera, screenshots and consent-based screen sharing" onBack={()=>setScreen('home')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Capture or Choose an Image</Text>
      <Text style={s.settingSub}>ক্যামেরা দিয়ে নতুন ছবি তুলতে পারো, অথবা Gallery থেকে আগে নেওয়া স্ক্রিনশট বেছে নিতে পারো। বিশ্লেষণের আগে ছবিটি Gemini সার্ভারে পাঠানো হবে।</Text>
      <TextInput value={visionQuestion} onChangeText={setVisionQuestion} placeholder="ছবিটি সম্পর্কে কী জানতে চাও? (ঐচ্ছিক)" placeholderTextColor={C.muted} style={s.noteInput}/>
      <PrimaryButton title="Take a Photo" onPress={()=>chooseVisionImage('camera')}/>
      <PrimaryButton title="Maya Mood Check — One Photo" secondary onPress={()=>chooseVisionImage('mood')}/>
      <Text style={s.settingSub}>একটি সম্মতিপ্রাপ্ত ছবি থেকে শুধু দৃশ্যমান মুখের অভিব্যক্তি সম্পর্কে আনুমানিক ধারণা দেওয়া হবে। এটি প্রকৃত অনুভূতি বা মানসিক অবস্থা নির্ভুলভাবে জানে না; ছবি Gemini-তে পাঠানো হবে।</Text>
      <PrimaryButton title="Choose from Gallery" secondary onPress={()=>chooseVisionImage('gallery')}/>
      {visionBusy?<View style={{padding:16,alignItems:'center'}}><ActivityIndicator color={C.mint}/><Text style={s.settingSub}>MAYA is analysing the image...</Text></View>:null}
      {visionImage?<Image source={{uri:visionImage}} style={{width:'100%',height:210,borderRadius:14,resizeMode:'contain',backgroundColor:C.bg}}/>:null}
      {visionResult?<View style={{padding:14,backgroundColor:C.surface2,borderRadius:14}}><Text style={s.settingTitle}>MAYA-র বিশ্লেষণ</Text><Text style={s.bubbleText}>{visionResult}</Text></View>:null}
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Live Screen Awareness</Text>
      <Text style={s.settingSub}>শুরু করলে Android একটি system consent prompt দেখাবে। অনুমতি দিলে MAYA foreground notification-সহ তোমার screen-এর low-resolution frame এই ফোনে capture করবে। Gemini-তে পাঠানো হবে কেবল তুমি “Analyze Current Screen” চাপলে।</Text>
      <PrimaryButton title={screenCapturePending?'Waiting for Android permission...':screenCaptureOn?'Screen sharing is active':'Start Screen Sharing'} onPress={startScreenSharing} disabled={screenCapturePending||screenCaptureOn}/>
      <PrimaryButton title="Stop Screen Sharing" secondary onPress={stopScreenSharing} disabled={!screenCaptureOn&&!screenCapturePending}/>
      {screenCaptureOn?<Text style={{color:C.green,fontSize:11,fontWeight:'800'}}>● SCREEN SHARING ACTIVE — stop button বা Android notification দিয়ে MAYA-তে ফিরে আসো।</Text>:null}
      {screenFrame?<Image source={{uri:'data:image/jpeg;base64,'+screenFrame}} style={{width:'100%',height:220,borderRadius:14,resizeMode:'contain',backgroundColor:C.bg}}/>:null}
      <PrimaryButton title={visionBusy?'Analysing...':'Analyze Current Screen'} secondary onPress={analyzeCurrentScreen} disabled={!screenCaptureOn||!screenFrame||visionBusy}/>
      <Text style={s.settingSub}>Screen sharing বন্ধ করলে frame capture বন্ধ হবে। কোনো গোপন capture নেই; Android-এর অনুমতি ও চলমান notification প্রয়োজন।</Text>
    </View>
  </ScrollView>;

  const toolsScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="Phone Actions" sub="Your approval is required before every action" onBack={()=>setScreen('home')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Phone Number</Text>
      <TextInput value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" placeholder="+8801XXXXXXXXX" placeholderTextColor={C.muted} style={s.noteInput}/>
      <PrimaryButton title="Open Number in Dialer" onPress={()=>confirmDeviceAction({type:'dial',value:phoneNumber},'ডায়ালার খুলবে?')}/>
      <Text style={s.settingSub}>এটি শুধু Android dialer খুলবে। কল করতে হলে dialer-এ নিজে Call চাপবে।</Text>
      <Text style={s.settingTitle}>SMS Message</Text>
      <TextInput value={smsMessage} onChangeText={setSmsMessage} multiline placeholder="যে বার্তা পাঠাতে চাও..." placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:76,textAlignVertical:'top'}]}/>
      <PrimaryButton title="Open SMS Composer" secondary onPress={()=>confirmDeviceAction({type:'sms',value:phoneNumber,message:smsMessage},'SMS তৈরি করবে?')}/>
      <Text style={s.settingSub}>SMS অ্যাপে বার্তা বসবে; পাঠানোর আগে নিজে দেখে Send চাপবে।</Text>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Alarm & Timer</Text>
      <Text style={s.settingSub}>Android Clock app-এ review screen খুলবে। MAYA নিজে Alarm Save বা Timer Start করবে না।</Text>
      <TextInput value={alarmTime} onChangeText={setAlarmTime} placeholder="HH:MM (24-hour)" placeholderTextColor={C.muted} style={s.noteInput}/>
      <PrimaryButton title="Set Alarm in Clock" onPress={()=>confirmDeviceAction({type:'set_alarm',value:alarmTime,message:'MAYA alarm'},'Clock-এ Alarm review করবে?')}/>
      <TextInput value={timerMinutes} onChangeText={setTimerMinutes} keyboardType="number-pad" placeholder="Timer minutes" placeholderTextColor={C.muted} style={s.noteInput}/>
      <PrimaryButton title="Set Timer in Clock" secondary onPress={()=>confirmDeviceAction({type:'set_timer',value:String(Number(timerMinutes)*60),message:'MAYA timer'},'Clock-এ Timer review করবে?')}/>
      <Text style={s.settingSub}>Voice examples: “Set alarm for 7:30 PM”, “সকাল ৭টায় অ্যালার্ম দাও”, “Set timer for 10 minutes”.</Text>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Accessibility Navigation (Optional)</Text>
      <Text style={s.settingSub}>MAYA can perform only five Android system actions: Back, Home, Recent Apps, Notifications and Quick Settings. Enable MAYA manually in Android Accessibility settings. This service does not read screen text, inspect other apps, tap arbitrary controls or send messages.</Text>
      <PrimaryButton title="Open Accessibility Permission Settings" onPress={async()=>{try{const nativeModule=NativeModules.MayaScreenCapture;if(!nativeModule?.openAccessibilitySettings)throw new Error('নতুন APK build প্রয়োজন।');await nativeModule.openAccessibilitySettings();}catch(e){Alert.alert('Settings খোলা যায়নি',e.message||'আবার চেষ্টা করো।');}}}/>
      <PrimaryButton title="Back" secondary onPress={()=>confirmDeviceAction({type:'accessibility_global_action',value:'back'},'ফোনে Back action চালাবে?')}/>
      <PrimaryButton title="Home" secondary onPress={()=>confirmDeviceAction({type:'accessibility_global_action',value:'home'},'ফোনে Home action চালাবে?')}/>
      <PrimaryButton title="Recent Apps" secondary onPress={()=>confirmDeviceAction({type:'accessibility_global_action',value:'recents'},'Recent Apps খুলবে?')}/>
      <PrimaryButton title="Notifications" secondary onPress={()=>confirmDeviceAction({type:'accessibility_global_action',value:'notifications'},'Notification panel খুলবে?')}/>
      <PrimaryButton title="Quick Settings" secondary onPress={()=>confirmDeviceAction({type:'accessibility_global_action',value:'quick_settings'},'Quick Settings খুলবে?')}/>
      <Text style={s.settingSub}>Voice commands: “go back”, “go home”, “show notifications”, “open quick settings”, “show recent apps”. প্রতিটি action-এর আগে confirmation দেখাবে।</Text>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Android Settings</Text>
      <Text style={s.settingSub}>এই shortcuts শুধু Android Settings পেজ খুলবে। কোনো permission নিজে থেকে চালু করবে না।</Text>
      <PrimaryButton title="General Settings" secondary onPress={()=>confirmDeviceAction({type:'open_settings',value:'general'},'Android Settings খুলবে?')}/>
      <PrimaryButton title="Accessibility Settings" secondary onPress={()=>confirmDeviceAction({type:'open_settings',value:'accessibility'},'Accessibility Settings খুলবে?')}/>
      <PrimaryButton title="Notification Settings" secondary onPress={()=>confirmDeviceAction({type:'open_settings',value:'notifications'},'Notification Settings খুলবে?')}/>
      <PrimaryButton title="Default Apps Settings" secondary onPress={()=>confirmDeviceAction({type:'open_settings',value:'default_apps'},'Default Apps Settings খুলবে?')}/>
      <PrimaryButton title="MAYA App Settings" secondary onPress={()=>confirmDeviceAction({type:'open_settings',value:'app'},'MAYA App Settings খুলবে?')}/>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Open Apps & Services</Text>
      <Text style={s.settingSub}>ইনস্টল করা থাকলে সংশ্লিষ্ট অ্যাপ খুলতে পারে, নইলে ওয়েবসাইট খুলবে।</Text>
      <View style={{gap:8}}>{['youtube','whatsapp','instagram','telegram','maps','chrome','facebook','gmail'].map(name=><PrimaryButton key={name} small secondary title={name[0].toUpperCase()+name.slice(1)} onPress={()=>openAppShortcut(name)}/>)}</View>
    </View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Safety</Text><Text style={s.settingSub}>MAYA নীরবে কল করে না, SMS পাঠায় না, Alarm Save বা Timer Start করে না। সব কাজের আগে confirmation দেখায়; Clock ও Settings-এর কাজ Android নিজে পরিচালনা করে।</Text></View>
  </ScrollView>;

  const memory=<ScrollView contentContainerStyle={s.pageContent}>
    <Header title="Memory" sub="Things you choose to remember" onBack={()=>setScreen('home')}/>
    <View style={s.memoryHero}><View style={s.memoryIcon}><Text style={{fontSize:28,color:C.coral}}>♡</Text></View><Text style={s.memoryCount}>{messages.length}</Text><Text style={s.memoryLabel}>Saved Conversations</Text><Text style={s.memoryInfo}>Sign In ও Supabase সেটআপ থাকলে কথোপকথন Cloud-এ সংরক্ষিত ও পুনরায় লোড হয়।</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Tell Maya to Remember</Text><TextInput value={memoryDraft} onChangeText={setMemoryDraft} placeholder="যেমন: আমার পছন্দের ভাষা বাংলা" placeholderTextColor={C.muted} style={s.noteInput}/><PrimaryButton title="Save to Memory" onPress={saveMemory} disabled={!memoryDraft.trim()}/><Text style={s.settingSub}>এগুলো তোমার দেওয়া তথ্য। যেকোনো সময় আলাদা করে মুছতে পারবে।</Text></View>
    <Text style={s.sectionTitle}>Long-term Memories ({savedMemories.length})</Text>
    {savedMemories.length===0?<View style={s.settingCard}><Text style={s.settingSub}>এখনো আলাদা কোনো Memory যোগ করা হয়নি।</Text></View>:savedMemories.map(item=><View key={item.id} style={s.noteCard}><View style={{flex:1}}><Text style={s.settingSub}>{item.text}</Text><Text style={s.noteDate}>{new Date(item.createdAt).toLocaleDateString()}</Text></View><Pressable onPress={()=>deleteSavedMemory(item.id)}><Text style={{color:'#F2A59B',fontSize:12,fontWeight:'800'}}>Delete</Text></Pressable></View>)}
    <Text style={s.sectionTitle}>Backup & Restore</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>Protect your MAYA data</Text><Text style={s.settingSub}>Chat history, Notes, Memories, Character, Skills and voice preferences can be exported as a versioned JSON backup.</Text><PrimaryButton title="Open Backup & Restore" secondary onPress={()=>setScreen('backup')}/></View>
    <Text style={s.sectionTitle}>Your Controls</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>Memory মুছে ফেলো</Text><Text style={s.settingSub}>এই ফোনে সংরক্ষিত সব Chat মুছে যাবে।</Text><PrimaryButton title="Clear All Memory" secondary onPress={clearMemory}/></View>
    <PrimaryButton title="কথোপকথন দেখো  ↗" onPress={()=>setScreen('chat')}/>
  </ScrollView>;

  const backupScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="Backup & Restore" sub="Export or restore your MAYA data" onBack={()=>setScreen('memory')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Create a Backup</Text>
      <Text style={s.settingSub}>Exports up to 100 recent chat messages, 200 Notes, 100 Memories, Character settings, Skills and voice preferences. Android share sheet lets you choose where to keep the JSON text.</Text>
      <PrimaryButton title={backupBusy?'Preparing backup...':'Export MAYA Backup'} onPress={exportBackup} disabled={backupBusy}/>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Restore from JSON</Text>
      <Text style={s.settingSub}>Paste the complete JSON backup text below. Restore replaces local phone data after your confirmation. Chat, Notes and Memories are not written to Cloud; Character and Skills may sync through your existing account settings.</Text>
      <TextInput value={backupImportText} onChangeText={setBackupImportText} multiline autoCapitalize="none" placeholder="Paste MAYA backup JSON here..." placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:150,textAlignVertical:'top'}]}/>
      <PrimaryButton title="Validate & Restore Backup" secondary onPress={importBackup} disabled={!backupImportText.trim()}/>
    </View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Important</Text><Text style={s.settingSub}>Keep your backup somewhere private. It may contain personal conversations and notes. This restores local Chat, Notes and Memories only. Character and Skills may sync through existing account settings; Supabase Chat, Notes and Memories are not overwritten or merged.</Text></View>
  </ScrollView>;

  const characterScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="MAYA Character" sub="Choose a personality and customize it" onBack={()=>setScreen('home')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Live Avatar Preview</Text>
      <View style={{alignItems:'center',paddingVertical:10}}>
        <MayaOrb size={112} speaking={voicePlaying} listening={listening} thinking={busy}/>
        <Text style={{color:C.mint,fontSize:10,fontWeight:'900',letterSpacing:1.5,marginTop:8}}>{voicePlaying?'MAYA IS SPEAKING':listening?'LISTENING TO YOU':busy?'THINKING':'READY TO TALK'}</Text>
      </View>
      <Text style={s.settingSub}>MAYA-র ভয়েস চললে orb-এর আলো, pulse ও mouth indicator অ্যানিমেট হয়। এটি audio playback-এর সঙ্গে sync করা 2D visualizer—এখনো 3D face/model বা phoneme-accurate lip-sync নয়।</Text>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Personality Presets</Text>
      <Text style={s.settingSub}>প্রতিটি preset MAYA-র কথার ধরন বদলায়। এটি একটি AI persona—বাস্তব মানুষের অনুভূতির দাবি নয়।</Text>
      <PrimaryButton title="Companion — Warm & Affectionate" onPress={()=>setCharacter({name:'MAYA',tone:'Warm, affectionate, playful, gentle and emotionally attentive; speak naturally in Bengali.',instructions:'Be caring and affectionate in a respectful girlfriend-style companion voice. Notice emotional cues but do not assume. Ask how the user feels when uncertain. Never claim to be human or to literally feel love.'})}/>
      <PrimaryButton title="Professional — Focused & Clear" secondary onPress={()=>setCharacter({name:'MAYA Pro',tone:'Professional, concise, organized, calm and precise.',instructions:'Prioritize accuracy, clear structure, practical next steps and respectful communication. Avoid unnecessary flirting or overly casual language.'})}/>
      <PrimaryButton title="Venom — Bold & Witty" secondary onPress={()=>setCharacter({name:'MAYA Venom',tone:'Bold, witty, sharp, confident and playful.',instructions:'Use clever humor and direct language. Be confident without being cruel, threatening, humiliating or abusive. Keep advice accurate and safe.'})}/>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Character Name</Text><TextInput value={character.name} onChangeText={name=>setCharacter(old=>({...old,name}))} placeholder="MAYA" placeholderTextColor={C.muted} style={s.noteInput}/><Text style={s.settingTitle}>Conversation Style</Text><TextInput value={character.tone} onChangeText={tone=>setCharacter(old=>({...old,tone}))} placeholder="স্নেহশীল, স্বাভাবিক, বন্ধুত্বপূর্ণ" placeholderTextColor={C.muted} style={s.noteInput}/><Text style={s.settingTitle}>Custom Instructions</Text><TextInput value={character.instructions} onChangeText={instructions=>setCharacter(old=>({...old,instructions}))} multiline placeholder="MAYA কীভাবে কথা বলবে?" placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:90,textAlignVertical:'top'}]}/><Text style={s.settingSub}>পরিবর্তনগুলো ফোনে সংরক্ষিত হবে এবং পরের Chat-এ ব্যবহার হবে। 3D character model, facial expressions, phoneme-accurate lip-sync এবং আলাদা persona voice এখনো বাকি।</Text></View></ScrollView>;

  const skillsScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="MAYA Skills" sub="Built-in and custom capabilities" onBack={()=>setScreen('home')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Create a Custom Markdown Skill</Text>
      <Text style={s.settingSub}>নিজের কাজের নিয়ম বা পছন্দ Markdown আকারে লিখে Skill তৈরি করো। চালু থাকলে MAYA chat-এ এটি user-level guidance হিসেবে পাবে; এটি নিরাপত্তা নিয়ম বা ফোনের confirmation bypass করতে পারবে না।</Text>
      <TextInput value={customSkillName} onChangeText={setCustomSkillName} placeholder="Skill name" placeholderTextColor={C.muted} style={s.noteInput} maxLength={60}/>
      <TextInput value={customSkillDescription} onChangeText={setCustomSkillDescription} placeholder="Short description (optional)" placeholderTextColor={C.muted} style={s.noteInput} maxLength={200}/>
      <TextInput value={customSkillMarkdown} onChangeText={setCustomSkillMarkdown} multiline placeholder={"# Instructions\n- What should MAYA do?\n- What should it avoid?"} placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:130,textAlignVertical:'top'}]} maxLength={1200}/>
      <PrimaryButton title="Create Custom Skill +" onPress={addCustomSkill} disabled={!customSkillName.trim()||!customSkillMarkdown.trim()}/>
    </View>
    <View style={s.settingCard}>
      <PrimaryButton title="Open My Macros" secondary onPress={()=>setScreen('macros')}/>
      <Text style={s.settingTitle}>Manage Skills</Text>
      {skills.map(skill=><View key={skill.id} style={{paddingVertical:13,borderBottomWidth:1,borderBottomColor:C.line,flexDirection:'row',alignItems:'center',gap:12}}>
        <Pressable onPress={()=>setSkills(old=>old.map(item=>item.id===skill.id?{...item,enabled:!item.enabled}:item))} style={{flex:1,flexDirection:'row',alignItems:'center',gap:12}}>
          <View style={{flex:1}}><Text style={s.settingTitle}>{skill.name}</Text><Text style={s.settingSub}>{skill.description}</Text>{skill.custom?<Text style={{fontSize:9,color:C.lilac,marginTop:4}}>CUSTOM MARKDOWN SKILL</Text>:null}</View>
          <View style={{width:44,height:25,borderRadius:14,backgroundColor:skill.enabled?C.mint:C.surface2,justifyContent:'center',padding:3,alignItems:skill.enabled?'flex-end':'flex-start'}}><View style={{width:19,height:19,borderRadius:10,backgroundColor:skill.enabled?'#17372F':C.muted}}/></View>
        </Pressable>
        {skill.custom?<Pressable onPress={()=>deleteCustomSkill(skill.id)} style={{padding:8}}><Text style={{color:'#F2A59B',fontSize:11,fontWeight:'800'}}>Delete</Text></Pressable>:null}
      </View>)}
      <Text style={s.settingSub}>এখানে বন্ধ করা দক্ষতা chat context-এ পাঠানো হবে না। Phone Actions, calls ও SMS-এর আগে আলাদা অনুমতি প্রয়োজন থাকবে।</Text>
    </View>
  </ScrollView>;

  const macrosScreen=<ScrollView contentContainerStyle={s.pageContent} keyboardShouldPersistTaps="handled">
    <Header title="My Macros" sub="Save and replay multi-step task requests" onBack={()=>setScreen('skills')}/>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Create a Macro</Text>
      <Text style={s.settingSub}>একটি নাম ও কাজের নির্দেশনা সংরক্ষণ করো। Run চাপলে MAYA Agent নতুন পরিকল্পনা তৈরি করবে; কোনো ফোন বা ওয়েব action নিজে থেকে চালাবে না।</Text>
      <TextInput value={macroName} onChangeText={setMacroName} placeholder="Macro name" placeholderTextColor={C.muted} style={s.noteInput} maxLength={60}/>
      <TextInput value={macroTask} onChangeText={setMacroTask} multiline placeholder="যেমন: WhatsApp খোলার পরিকল্পনা করো এবং আমার দেওয়া নির্দেশনা অনুযায়ী কাজ সাজাও" placeholderTextColor={C.muted} style={[s.noteInput,{minHeight:100,textAlignVertical:'top'}]} maxLength={1000}/>
      <PrimaryButton title="Save Macro +" onPress={addMacro} disabled={!macroName.trim()||!macroTask.trim()}/>
    </View>
    <View style={s.settingCard}>
      <Text style={s.settingTitle}>Saved Macros ({macros.length}/50)</Text>
      {macros.length===0?<Text style={s.settingSub}>এখনো কোনো Macro তৈরি করা হয়নি।</Text>:macros.map(item=><View key={item.id} style={{paddingVertical:13,borderBottomWidth:1,borderBottomColor:C.line,gap:8}}>
        <Text style={s.settingTitle}>{item.name}</Text>
        <Text style={s.settingSub}>{item.task}</Text>
        <View style={{flexDirection:'row',gap:8}}>
          <View style={{flex:1}}><PrimaryButton title="Run with Agent" small onPress={()=>runMacro(item)}/></View>
          <PrimaryButton title="Delete" small secondary onPress={()=>deleteMacro(item.id)}/>
        </View>
      </View>)}
    </View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Safety</Text><Text style={s.settingSub}>Macro শুধু Agent plan তৈরি করে। Dialer, SMS composer, app launch বা HTTPS navigation-এর আগে MAYA আলাদা confirmation দেখাবে। অজানা কাজ পরিকল্পনা হিসেবেই থাকবে।</Text></View>
  </ScrollView>;

  const worldScreen=<ScrollView contentContainerStyle={s.pageContent}><Header title="Your World" sub="Your daily dashboard" onBack={()=>setScreen('home')}/><View style={s.heroCard}><Text style={s.heroTiny}>TODAY IN YOUR WORLD</Text><Text style={s.heroTitle}>{new Date().toLocaleDateString('bn-BD',{weekday:'long'})}</Text><Text style={s.heroCopy}>{new Date().toLocaleDateString('bn-BD',{day:'numeric',month:'long',year:'numeric'})}</Text><Text style={s.settingSub}>তোমার Notes: {notes.length}টি · সংরক্ষিত Memory: {savedMemories.length}টি</Text></View><View style={s.settingCard}><Text style={s.settingTitle}>Daily Reminder</Text><Text style={s.settingSub}>সকাল ৯টার স্থানীয় notification</Text><PrimaryButton title={notificationOn?'Reminder বন্ধ করো':'Reminder চালু করো'} secondary onPress={notificationOn?disableReminder:enableReminder}/></View><View style={s.settingCard}><Text style={s.settingTitle}>Quick Access</Text><PrimaryButton title="My Notes দেখো" onPress={()=>setScreen('notes')}/><PrimaryButton title="Memory দেখো" secondary onPress={()=>setScreen('memory')}/><PrimaryButton title="MAYA-র সঙ্গে কথা বলো" secondary onPress={()=>setScreen('chat')}/></View></ScrollView>;

  const settings=<ScrollView contentContainerStyle={s.pageContent}>
    <Header title="Settings" sub="Make Maya yours" onBack={()=>setScreen('home')}/>
    <View style={s.profileCard}><View style={s.profileAvatar}><Text style={{color:C.bg,fontWeight:'900',fontSize:24}}>ত</Text></View><View style={{flex:1}}><Text style={s.profileName}>তোমার MAYA</Text><Text style={s.profileSub}>Personal AI Companion</Text></View><Text style={{color:C.mint}}>✳</Text></View>
    <Text style={s.sectionTitle}>Gemini API Key</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>{geminiKeySaved?'API Key সংরক্ষিত':'নিজের Gemini API Key যোগ করো'}</Text><Text style={s.settingSub}>Google AI Studio থেকে API Key তৈরি করে এখানে দাও। Key এই ফোনের Android secure storage-এ থাকবে; GitHub-এ আপলোড হবে না। Chat ও Visual Hub এই Key ব্যবহার করবে।</Text><TextInput value={geminiKeyInput} onChangeText={setGeminiKeyInput} placeholder={geminiKeySaved?'নতুন Key দিলে পুরোনোটি বদলাবে':'Gemini API Key'} placeholderTextColor={C.muted} secureTextEntry autoCapitalize="none" autoCorrect={false} style={s.noteInput}/><PrimaryButton title={geminiKeyBusy?'সেভ হচ্ছে...':'API Key সেভ করো'} onPress={saveGeminiKey} disabled={geminiKeyBusy||!geminiKeyInput.trim()}/>{geminiKeySaved?<PrimaryButton title="API Key মুছে ফেলো" secondary onPress={removeGeminiKey}/>:null}<Text style={s.settingSub}>Key না দিলে সার্ভারের configured Gemini Key ব্যবহার হবে। Key হারালে Google AI Studio থেকে নতুন Key তৈরি করো।</Text></View>
    <Text style={s.sectionTitle}>Account</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>{account?account.email:'MAYA Cloud Account'}</Text><Text style={s.settingSub}>{cloudReady?'Cloud login configured':'Supabase URL ও anon key সেট করতে হবে'}</Text>{account?<PrimaryButton title="Sign Out" secondary onPress={async()=>{await signOut();setAccount(null);}}/>:<><TextInput value={displayName} onChangeText={setDisplayName} placeholder="তোমার নাম (Sign up-এর জন্য)" placeholderTextColor={C.muted} style={s.noteInput}/><TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email" placeholderTextColor={C.muted} style={s.noteInput}/><TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (কমপক্ষে ৬ অক্ষর)" placeholderTextColor={C.muted} style={s.noteInput}/><PrimaryButton title={authBusy?'অপেক্ষা করো...':'Sign In'} onPress={()=>submitAuth(false)} disabled={!cloudReady||authBusy||!email||!password}/><PrimaryButton title="নতুন Account তৈরি" secondary onPress={()=>submitAuth(true)} disabled={!cloudReady||authBusy||!email||password.length<6}/></>}</View>
    <Text style={s.sectionTitle}>Preferences & Notifications</Text>
    <View style={s.settingCard}><Text style={s.settingTitle}>MAYA Voice</Text><Text style={s.settingSub}>ElevenLabs-এর নির্বাচিত কণ্ঠে MAYA-র উত্তর শোনো।</Text><PrimaryButton title={voiceEnabled?'ভয়েস চালু আছে — বন্ধ করো':'ভয়েস বন্ধ — চালু করো'} onPress={()=>setVoiceEnabled(value=>!value)} secondary/><PrimaryButton title="Test MAYA Voice" onPress={()=>{setVoiceEnabled(true);speakMayaReply('হ্যালো, আমি মায়া। তোমার সঙ্গে বাংলায় কথা বলতে পেরে ভালো লাগছে।',true);}} secondary/></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Voice Guardian & Echo Guard</Text><Text style={s.settingSub}>Echo Guard একই voice transcript অল্প সময়ের মধ্যে বারবার এলে দ্বিতীয়বার process হতে দেয় না। Dial, SMS, Alarm, Timer, Settings ও app actions-এর আগে MAYA দৃশ্যমান confirmation চায়। এটি biometric speaker recognition নয়—শুধু transcript দিয়ে কে কথা বলছে তা নির্ভরযোগ্যভাবে শনাক্ত করা যায় না।</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Wake Phrase — Hey Maya</Text><Text style={s.settingSub}>While MAYA stays open in the foreground, you can arm a short wake-phrase listener. Say “Hey Maya” or “Hello Maya”; MAYA then listens for one command and turns wake listening off. This is not an always-on system hotword and will stop when the app goes to the background or the phone locks.</Text><PrimaryButton title={wakeWordOn?'Stop Wake Phrase':'Enable Wake Phrase (App Open)'} secondary onPress={wakeWordOn?stopWakeWordMode:startWakeWordMode}/><Text style={s.settingSub}>Android 10 / TECNO device limitations mean this mode cannot promise wake while locked, after reboot, or while MAYA is in the background.</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Proactive Maya Check-ins</Text><Text style={s.settingSub}>With your permission, Maya can send gentle morning, afternoon and evening check-ins. Notifications are scheduled locally on this phone.</Text><PrimaryButton title={proactiveEnabled?'Turn Check-ins Off':'Enable Daily Check-ins'} onPress={proactiveEnabled?disableProactiveCompanion:enableProactiveCompanion} secondary/><Text style={s.settingSub}>Voice commands: “Open Notes”, “Open Memory”, “Open Settings”, “Open Visual Hub”, or simply tell Maya how you feel.</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>Voice Recognition Language</Text><Text style={s.settingSub}>Choose the language Maya listens for when you tap the microphone.</Text><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><PrimaryButton title={voiceLanguage==='bn-BD'?'✓ বাংলা':'বাংলা'} secondary={voiceLanguage!=='bn-BD'} onPress={()=>setVoiceLanguage('bn-BD')}/></View><View style={{flex:1}}><PrimaryButton title={voiceLanguage==='en-US'?'✓ English':'English'} secondary={voiceLanguage!=='en-US'} onPress={()=>setVoiceLanguage('en-US')}/></View></View><Text style={s.settingSub}>This changes speech recognition language only. Your typed chat can still use Bengali or English.</Text></View>
    <View style={s.settingCard}><Text style={s.settingTitle}>অ্যাপের তথ্য</Text><Text style={s.settingSub}>MAYA AI • Android companion • Gemini chat service</Text></View>
  </ScrollView>;

  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.appBody}>{screen==='chat'?chat:screen==='notes'?notesScreen:screen==='memory'?memory:screen==='backup'?backupScreen:screen==='macros'?macrosScreen:screen==='settings'?settings:screen==='agent'?agent:screen==='vision'?vision:screen==='tools'?toolsScreen:screen==='character'?characterScreen:screen==='skills'?skillsScreen:screen==='world'?worldScreen:home}</View>
    {screen!=='chat'?<View style={s.tabBar}>
      <Tab icon="⌂" label="Home" active={screen==='home'} onPress={()=>setScreen('home')}/>
      <Tab icon="✧" label="Chat" active={screen==='chat'} onPress={()=>setScreen('chat')}/>
      <Tab icon="▤" label="Notes" active={screen==='notes'} onPress={()=>setScreen('notes')}/>
      <Tab icon="♡" label="Memory" active={screen==='memory'} onPress={()=>setScreen('memory')}/>
      <Tab icon="⚙" label="Settings" active={screen==='settings'} onPress={()=>setScreen('settings')}/>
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
  greeting:{fontSize:27,fontWeight:'900',color:'#202B43',marginTop:8},
  avatar:{width:43,height:43,borderRadius:16,backgroundColor:'#E6EAFE',alignItems:'center',justifyContent:'center'},
  avatarText:{color:'#586FD7',fontSize:18,fontWeight:'900'},
  heroCard:{backgroundColor:'#FFFFFF',borderRadius:30,borderWidth:1,borderColor:'#E2E8F4',padding:20,alignItems:'center',overflow:'hidden',shadowColor:'#7486B8',shadowOpacity:.10,shadowRadius:18,elevation:4},
  heroGlow:{position:'absolute',width:260,height:260,borderRadius:150,backgroundColor:'#AAB8FF',opacity:.16,top:40},
  heroTopline:{width:'100%',flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},
  onlinePill:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:'#EEF1FF',paddingHorizontal:11,paddingVertical:7,borderRadius:30},
  onlineText:{fontSize:9,color:C.mint,fontWeight:'900',letterSpacing:1.1},
  heroTiny:{fontSize:8,color:'#8994AB',letterSpacing:1,fontWeight:'800'},
  heroTitle:{fontSize:25,color:C.text,fontWeight:'900',marginTop:2},
  heroCopy:{fontSize:13,color:'#77849B',lineHeight:22,textAlign:'center',marginTop:8,marginBottom:18},
  button:{backgroundColor:C.mint,borderRadius:16,minHeight:48,paddingHorizontal:23,alignItems:'center',justifyContent:'center',alignSelf:'stretch'},
  buttonSecondary:{backgroundColor:C.surface2,borderWidth:1,borderColor:C.line},
  buttonSmall:{minHeight:38,paddingHorizontal:14},
  buttonText:{color:'#10251E',fontSize:14,fontWeight:'900'},  sectionRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:27,marginBottom:13},
  sectionTitle:{color:'#202B43',fontSize:17,fontWeight:'900',marginBottom:13},
  sectionHint:{color:C.muted,fontSize:9,fontWeight:'900',letterSpacing:2},
  featureGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:11},
  featureCard:{width:'48.4%',minHeight:142,borderRadius:22,padding:14,borderWidth:1,borderColor:'#ffffff10'},
  featureIcon:{width:40,height:40,borderRadius:14,alignItems:'center',justifyContent:'center',marginBottom:12},
  featureTitle:{color:'#25314A',fontSize:14,fontWeight:'900'},
  featureSub:{color:'#78859B',fontSize:10,marginTop:5},
  featureArrow:{position:'absolute',right:14,top:17,color:'#D0DED7',fontSize:15},
  quoteCard:{marginTop:17,padding:17,borderRadius:20,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E1E7F2'},
  quoteMark:{fontSize:30,color:C.mint,height:25,fontWeight:'900'},
  quoteText:{fontSize:13,color:'#56627A',lineHeight:22},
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
  typingRow:{flexDirection:'row',alignItems:'center',gap:8,margin:8},
  typing:{color:C.muted,fontSize:11},
  composer:{flexDirection:'row',alignItems:'flex-end',gap:9,paddingHorizontal:12,paddingTop:10,paddingBottom:Platform.OS==='android'?10:12,borderTopWidth:1,borderColor:C.line,backgroundColor:C.surface},
  input:{flex:1,minHeight:46,maxHeight:104,borderRadius:16,backgroundColor:C.surface2,color:C.text,paddingHorizontal:14,paddingVertical:11,fontSize:14},
  send:{width:46,height:46,borderRadius:16,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'},
  sendText:{fontSize:24,fontWeight:'900',color:'#10251E'},
  noteInput:{backgroundColor:C.surface2,borderWidth:1,borderColor:C.line,borderRadius:13,padding:13,color:C.text,fontSize:13},
  noteCard:{marginHorizontal:18,marginBottom:10,padding:16,borderRadius:18,backgroundColor:C.surface,borderWidth:1,borderColor:C.line,flexDirection:'row',gap:12,alignItems:'flex-start'},
  noteDate:{fontSize:9,color:C.mint,marginTop:8},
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
import React, { useMemo, useState } from 'react';
import {
  SafeAreaView, View, Text, TextInput, ScrollView, Pressable,
  Switch, StyleSheet, StatusBar, KeyboardAvoidingView, Platform
} from 'react-native';

const BLUE = '#2788f5';
const NAVY = '#08172f';
const INK = '#17243a';
const MUTED = '#718096';
const PALE = '#edf5ff';

const settingsGroups = [
  { title: 'PERSONALIZE', items: [
    ['Theme', 'Choose colors and chat appearance', '◐'],
    ['Appearance', 'Avatars, live wallpaper and 3D Maya', '✦'],
    ['Behaviour', 'Voice, audio, privacy and responses', '⚙'],
    ['Typing', 'Keyboard and message preferences', '⌨'],
    ['Voice Guardian', 'Voice safety and wake preferences', '◉'],
  ]},
  { title: 'SECURITY & PRIVACY', items: [
    ['Face Lock and App Lock', 'Protect Maya and private content', '▣'],
    ['Emergency SOS', 'Emergency contact and alert settings', '✚'],
    ['Permissions', 'Camera, microphone, location and files', '✓'],
  ]},
  { title: 'AUTOMATION', items: [
    ['Event triggers', 'Battery, network and device events', '⚡'],
    ['Optional actions', 'Choose actions Maya can automate', '⌁'],
    ['Battery saver', 'Reduce background activity', '▤'],
  ]},
  { title: 'CONNECTED APPS', items: [
    ['Connectors', 'Google Drive, GitHub, Telegram and more', '⛓'],
  ]},
];

const detailCopy = {
  'Theme': ['Chat theme', 'Light mode', 'Dark mode', 'System default', 'Accent color', 'Blue', 'Violet', 'Ocean'],
  'Appearance': ['Maya avatar', 'Choose an assistant character', '3D character', 'Live wallpaper', 'Home screen greeting'],
  'Behaviour': ['Voice replies', 'Allow spoken responses', 'Audio feedback', 'Read responses aloud', 'Personalized responses', 'Remember preferences'],
  'Typing': ['Typing sounds', 'Show typing suggestions', 'Enter key sends message', 'Spell check'],
  'Voice Guardian': ['Voice Guardian', 'Wake word', 'Voice match', 'Microphone safety indicator'],
  'Face Lock and App Lock': ['App lock', 'Require device authentication', 'Face unlock', 'Lock private chats', 'Auto-lock timeout'],
  'Emergency SOS': ['Emergency SOS', 'Enable emergency shortcut', 'Emergency contact', 'Share location when triggered'],
  'Permissions': ['Camera access', 'Microphone access', 'Location access', 'Photos and files'],
  'Event triggers': ['Automatic mode', 'Battery below 20%', 'Battery charging', 'Wi-Fi connected', 'Bluetooth connected', 'Headphones connected'],
  'Optional actions': ['Airplane mode change', 'Open selected app', 'Start voice mode', 'Run a saved routine'],
  'Battery saver': ['Battery saver', 'Reduce animations', 'Pause background refresh', 'Lower voice activity'],
  'Connectors': ['Google Drive', 'GitHub', 'Notion', 'Telegram', 'Todoist', 'Linear', 'GitLab']
};

function Pill({ children, active, onPress }) {
  return <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive]}><Text style={[styles.pillText, active && styles.pillTextActive]}>{children}</Text></Pressable>;
}

function Header({ title, onBack, right }) {
  return <View style={styles.header}>
    <Pressable onPress={onBack} style={styles.back}><Text style={styles.backText}>‹</Text></Pressable>
    <Text style={styles.headerTitle}>{title}</Text>
    {right || <View style={{ width: 38 }} />}
  </View>;
}

function SettingCard({ icon, title, subtitle, onPress }) {
  return <Pressable onPress={onPress} style={styles.settingCard}>
    <View style={styles.settingIcon}><Text style={styles.settingIconText}>{icon}</Text></View>
    <View style={{ flex: 1 }}><Text style={styles.settingTitle}>{title}</Text><Text style={styles.settingSub}>{subtitle}</Text></View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

function ToggleRow({ label, description, initial = false }) {
  const [enabled, setEnabled] = useState(initial);
  return <View style={styles.toggleRow}>
    <View style={{ flex: 1, paddingRight: 12 }}>
      <Text style={styles.toggleTitle}>{label}</Text>
      {description ? <Text style={styles.settingSub}>{description}</Text> : null}
    </View>
    <Switch value={enabled} onValueChange={setEnabled} trackColor={{ false: '#cbd5e1', true: '#9bc9ff' }} thumbColor={enabled ? BLUE : '#f8fafc'} />
  </View>;
}

export default function App() {
  const [tab, setTab] = useState('Home');
  const [screen, setScreen] = useState('Home');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([{ from: 'maya', text: 'Good day! I am Maya. How can I help you today?' }]);
  const [scanMode, setScanMode] = useState('Document');
  const [voiceOn, setVoiceOn] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const selectedSettings = useMemo(() => detailCopy[screen] || [], [screen]);

  const go = (name) => { setScreen(name); setTab(name === 'Scanner' ? 'Scan' : name === 'Voice' ? 'Voice' : name === 'Settings' || detailCopy[name] ? 'Settings' : 'Home'); };
  const sendMessage = async () => {
    const clean = message.trim();
    if (!clean || isSending) return;
    const previous = messages;
    setMessages(old => [...old, { from: 'you', text: clean }]);
    setMessage('');
    const endpoint = process.env.EXPO_PUBLIC_MAYA_API_URL;
    if (!endpoint) {
      setMessages(old => [...old, { from: 'maya', text: 'Maya AI backend is not configured yet. Deploy the /api/chat.js endpoint and set EXPO_PUBLIC_MAYA_API_URL, then rebuild the app.' }]);
      return;
    }
    setIsSending(true);
    try {
      const history = [...previous, { from: 'you', text: clean }].slice(-20).map(m => ({
        role: m.from === 'maya' ? 'model' : 'user',
        text: m.text
      }));
      const response = await fetch(endpoint.replace(/\\/$/, '') + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'AI request failed');
      setMessages(old => [...old, { from: 'maya', text: data.reply || 'I could not create a response.' }]);
    } catch (error) {
      setMessages(old => [...old, { from: 'maya', text: 'Maya could not connect: ' + (error.message || 'Please try again.') }]);
    } finally {
      setIsSending(false);
    }
  };

  const renderHome = () => <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.greetingRow}>
      <View><Text style={styles.eyebrow}>YOUR PERSONAL AI</Text><Text style={styles.greeting}>Good day,</Text><Text style={styles.brand}>Maya <Text style={styles.brandDot}>✦</Text></Text></View>
      <View style={styles.avatar}><Text style={styles.avatarText}>M</Text></View>
    </View>
    <View style={styles.orbCard}>
      <View style={styles.orb}><Text style={styles.orbGlyph}>✦</Text></View>
      <Text style={styles.orbTitle}>How can I help you?</Text>
      <Text style={styles.orbSub}>Ask anything, explore an idea or get something done.</Text>
      <Pressable style={styles.primaryButton} onPress={() => go('Chat')}><Text style={styles.primaryButtonText}>Start a conversation  ›</Text></Pressable>
    </View>
    <Text style={styles.sectionTitle}>Quick actions</Text>
    <View style={styles.quickGrid}>
      {[['▤','Scanner','Scan documents'],['◉','Voice','Talk to Maya'],['✧','Create','Generate ideas'],['⌕','Explore','Discover tools']].map(([icon,name,sub]) =>
        <Pressable key={name} style={styles.quickCard} onPress={() => go(name === 'Scanner' ? 'Scanner' : name === 'Voice' ? 'Voice' : 'Chat')}>
          <Text style={styles.quickIcon}>{icon}</Text><Text style={styles.quickTitle}>{name}</Text><Text style={styles.quickSub}>{sub}</Text>
        </Pressable>)}
    </View>
    <Text style={styles.sectionTitle}>Your workspace</Text>
    <SettingCard icon="⛓" title="Connectors" subtitle="Connect the apps you use" onPress={() => go('Connectors')} />
    <SettingCard icon="⚙" title="Settings" subtitle="Personalize your Maya experience" onPress={() => go('Settings')} />
  </ScrollView>;

  const renderChat = () => <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.chatIntro}><View style={styles.smallOrb}><Text style={styles.orbGlyph}>✦</Text></View><Text style={styles.chatHeading}>Chat with Maya</Text><Text style={styles.settingSub}>Your ideas have a place to grow.</Text></View>
      {messages.map((m, i) => <View key={i} style={[styles.messageBubble, m.from === 'you' ? styles.userBubble : styles.mayaBubble]}><Text style={[styles.messageText, m.from === 'you' && { color: 'white' }]}>{m.text}</Text></View>)}
    </ScrollView>
    <View style={styles.composer}><TextInput value={message} onChangeText={setMessage} placeholder={isSending ? "Maya is thinking..." : "Message Maya..."} editable={!isSending} placeholderTextColor="#94a3b8" style={styles.composerInput} multiline /><Pressable onPress={sendMessage} style={styles.sendButton}><Text style={styles.sendText}>↑</Text></Pressable></View>
  </KeyboardAvoidingView>;

  const renderScanner = () => <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.scanPreview}><Text style={styles.scanIcon}>▣</Text><Text style={styles.scanTitle}>Maya Scanner</Text><Text style={styles.scanSub}>Capture a document or choose an image to get started.</Text><Pressable style={styles.captureButton} onPress={() => setScanMode('Camera permission required')}><Text style={styles.captureText}>Open camera</Text></Pressable></View>
    <Text style={styles.sectionTitle}>Scan mode</Text><View style={styles.pills}><Pill active={scanMode === 'Document'} onPress={() => setScanMode('Document')}>Document</Pill><Pill active={scanMode === 'Text'} onPress={() => setScanMode('Text')}>Text</Pill><Pill active={scanMode === 'QR code'} onPress={() => setScanMode('QR code')}>QR code</Pill></View>
    <Text style={styles.settingSub}>Selected: {scanMode}. Camera capture will be enabled after adding the native camera module and permissions.</Text>
  </ScrollView>;

  const renderVoice = () => <View style={[styles.content, { flex: 1, alignItems: 'center', justifyContent: 'center' }]}>
    <View style={styles.voiceOrb}><Text style={styles.orbGlyph}>✦</Text></View><Text style={styles.chatHeading}>Maya Voice</Text><Text style={[styles.settingSub, { textAlign: 'center', marginTop: 8 }]}>Speak naturally with your assistant.</Text>
    <Pressable onPress={() => setVoiceOn(!voiceOn)} style={[styles.primaryButton, { marginTop: 28, minWidth: 190 }]}><Text style={styles.primaryButtonText}>{voiceOn ? 'End voice session' : 'Start voice session'}</Text></Pressable>
    <Text style={styles.settingSub}>{voiceOn ? 'Demo voice session active — connect speech services for live audio.' : 'Voice service is not connected yet.'}</Text>
  </View>;

  const renderSettings = () => <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.pageLead}>Make Maya feel like yours.</Text>
    {settingsGroups.map(group => <View key={group.title} style={styles.group}><Text style={styles.groupTitle}>{group.title}</Text>{group.items.map(([title,sub,icon]) => <SettingCard key={title} icon={icon} title={title} subtitle={sub} onPress={() => go(title)} />)}</View>)}
  </ScrollView>;

  const renderDetail = () => <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.detailIntro}><Text style={styles.detailIcon}>✦</Text><Text style={styles.pageLead}>{screen}</Text><Text style={styles.settingSub}>Manage your {screen.toLowerCase()} preferences.</Text></View>
    {selectedSettings.map((label, i) => i === 0 ? <View key={label} style={styles.infoCard}><Text style={styles.infoTitle}>{label}</Text><Text style={styles.settingSub}>These controls are local demo preferences in this starter. Device-level access and secure storage will be wired in during implementation.</Text></View> : <ToggleRow key={label} label={label} description={i === 1 ? 'Customize this option for your device.' : ''} initial={i === 1} />)}
    {screen === 'Connectors' ? <Text style={styles.notice}>Connector sign-in and permissions are not connected yet. Each provider needs its own secure OAuth setup.</Text> : null}
  </ScrollView>;

  const renderScreen = () => {
    if (screen === 'Home') return renderHome();
    if (screen === 'Chat') return renderChat();
    if (screen === 'Scanner') return renderScanner();
    if (screen === 'Voice') return renderVoice();
    if (screen === 'Settings') return renderSettings();
    if (detailCopy[screen]) return renderDetail();
    return renderHome();
  };

  const title = screen === 'Home' ? 'Maya' : screen === 'Chat' ? 'Conversation' : screen === 'Scanner' ? 'Scanner' : screen === 'Voice' ? 'Voice Assistant' : screen;
  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="dark-content" backgroundColor="#f7faff" />
    {screen !== 'Home' && <Header title={title} onBack={() => go(screen === 'Chat' || screen === 'Scanner' || screen === 'Voice' ? 'Home' : 'Settings')} />}
    {renderScreen()}
    <View style={styles.bottomNav}>
      {[['Home','⌂'],['Scan','▣'],['Voice','◉'],['Settings','⚙']].map(([name,icon]) =>
        <Pressable key={name} onPress={() => go(name === 'Scan' ? 'Scanner' : name)} style={styles.navItem}>
          <Text style={[styles.navIcon, tab === name && styles.navActive]}>{icon}</Text><Text style={[styles.navLabel, tab === name && styles.navActive]}>{name}</Text>
        </Pressable>)}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f7faff' },
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#e8eef7' },
  back: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#edf4ff', alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 30, color: BLUE, lineHeight: 34 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: INK },
  content: { padding: 18, paddingBottom: 28 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 22 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2, color: BLUE },
  greeting: { fontSize: 20, color: INK, marginTop: 8 },
  brand: { fontSize: 34, fontWeight: '900', color: NAVY, letterSpacing: -1 },
  brandDot: { color: BLUE },
  avatar: { width: 48, height: 48, borderRadius: 18, backgroundColor: '#dcecff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: BLUE, fontSize: 22, fontWeight: '900' },
  orbCard: { backgroundColor: NAVY, borderRadius: 26, padding: 22, alignItems: 'center', overflow: 'hidden' },
  orb: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#123c70', borderWidth: 1, borderColor: '#3d9cff', alignItems: 'center', justifyContent: 'center', shadowColor: BLUE, shadowOpacity: 0.8, shadowRadius: 24, elevation: 12 },
  orbGlyph: { color: '#9bd4ff', fontSize: 40 },
  orbTitle: { color: 'white', fontSize: 21, fontWeight: '800', marginTop: 18 },
  orbSub: { color: '#b8cde6', textAlign: 'center', fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 18 },
  primaryButton: { backgroundColor: BLUE, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center' },
  primaryButtonText: { color: 'white', fontWeight: '800', fontSize: 14 },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: INK, marginTop: 24, marginBottom: 12 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: { width: '48%', minHeight: 112, backgroundColor: 'white', borderRadius: 19, padding: 14, borderWidth: 1, borderColor: '#e8eef7' },
  quickIcon: { color: BLUE, fontSize: 23, marginBottom: 9 },
  quickTitle: { color: INK, fontWeight: '800', fontSize: 14 },
  quickSub: { color: MUTED, fontSize: 11, marginTop: 4 },
  settingCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', padding: 14, borderRadius: 17, borderWidth: 1, borderColor: '#e7eef8', marginBottom: 9, minHeight: 68 },
  settingIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: PALE, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  settingIconText: { color: BLUE, fontSize: 18, fontWeight: '800' },
  settingTitle: { color: INK, fontSize: 14, fontWeight: '800' },
  settingSub: { color: MUTED, fontSize: 11, lineHeight: 16, marginTop: 3 },
  chevron: { fontSize: 25, color: '#a3b4c9', marginLeft: 8 },
  bottomNav: { height: 66, backgroundColor: 'white', borderTopWidth: 1, borderTopColor: '#e8eef7', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  navItem: { alignItems: 'center', justifyContent: 'center', minWidth: 58, minHeight: 48 },
  navIcon: { fontSize: 20, color: '#9aa9bc' },
  navLabel: { fontSize: 10, color: '#9aa9bc', marginTop: 3, fontWeight: '600' },
  navActive: { color: BLUE, fontWeight: '900' },
  chatIntro: { alignItems: 'center', marginVertical: 16 },
  smallOrb: { width: 56, height: 56, borderRadius: 28, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  chatHeading: { color: INK, fontSize: 22, fontWeight: '900', marginTop: 12 },
  messageBubble: { maxWidth: '88%', borderRadius: 18, padding: 13, marginBottom: 10 },
  mayaBubble: { alignSelf: 'flex-start', backgroundColor: 'white', borderWidth: 1, borderColor: '#e7eef8' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: BLUE },
  messageText: { color: INK, fontSize: 14, lineHeight: 20 },
  composer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', borderTopWidth: 1, borderColor: '#e7eef8', padding: 10, gap: 8 },
  composerInput: { flex: 1, maxHeight: 100, backgroundColor: '#f2f6fc', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, color: INK },
  sendButton: { width: 44, height: 44, borderRadius: 15, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: 'white', fontSize: 24, fontWeight: '800' },
  scanPreview: { minHeight: 300, borderRadius: 24, backgroundColor: '#dcecff', alignItems: 'center', justifyContent: 'center', padding: 24, borderWidth: 1, borderColor: '#c7e0ff' },
  scanIcon: { fontSize: 56, color: BLUE },
  scanTitle: { fontSize: 22, fontWeight: '900', color: INK, marginTop: 12 },
  scanSub: { color: MUTED, fontSize: 13, textAlign: 'center', lineHeight: 20, marginTop: 8 },
  captureButton: { marginTop: 20, backgroundColor: BLUE, paddingHorizontal: 26, paddingVertical: 13, borderRadius: 15 },
  captureText: { color: 'white', fontWeight: '800' },
  pills: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  pill: { borderRadius: 20, paddingHorizontal: 15, paddingVertical: 9, backgroundColor: '#eaf1fa' },
  pillActive: { backgroundColor: BLUE },
  pillText: { color: MUTED, fontWeight: '700', fontSize: 12 },
  pillTextActive: { color: 'white' },
  voiceOrb: { width: 150, height: 150, borderRadius: 75, backgroundColor: NAVY, borderWidth: 2, borderColor: '#4ba8ff', alignItems: 'center', justifyContent: 'center', shadowColor: BLUE, shadowOpacity: 0.7, shadowRadius: 28, elevation: 14 },
  pageLead: { fontSize: 22, fontWeight: '900', color: INK, marginBottom: 16 },
  group: { marginBottom: 20 },
  groupTitle: { color: BLUE, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10, marginLeft: 3 },
  detailIntro: { alignItems: 'center', paddingVertical: 12 },
  detailIcon: { color: BLUE, fontSize: 28, marginBottom: 8 },
  infoCard: { backgroundColor: 'white', borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e7eef8' },
  infoTitle: { fontSize: 16, color: INK, fontWeight: '900', marginBottom: 6 },
  toggleRow: { backgroundColor: 'white', borderRadius: 16, borderWidth: 1, borderColor: '#e7eef8', paddingHorizontal: 15, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', marginBottom: 9, minHeight: 62 },
  toggleTitle: { color: INK, fontWeight: '800', fontSize: 13 },
  notice: { backgroundColor: '#fff7e6', color: '#805b16', padding: 14, borderRadius: 14, fontSize: 12, lineHeight: 18, marginTop: 10 },
});

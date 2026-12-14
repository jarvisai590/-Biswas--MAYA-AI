export const DEFAULT_CHARACTER = { name: 'MAYA', tone: 'স্নেহশীল, স্বাভাবিক ও বন্ধুত্বপূর্ণ', instructions: '' };
export const DEFAULT_SKILLS = [
 { id:'conversation',name:'বাংলা কথোপকথন',description:'Gemini chat ও স্বাভাবিক বাংলা উত্তর',enabled:true },
 { id:'voice',name:'ভয়েস',description:'ElevenLabs voice output ও speech input',enabled:true },
 { id:'memory',name:'দীর্ঘমেয়াদি স্মৃতি',description:'তোমার হাতে যোগ করা তথ্য chat-এ ব্যবহার',enabled:true },
 { id:'notes',name:'নোট',description:'স্থানীয় নোট তৈরি ও সংরক্ষণ',enabled:true },
 { id:'vision',name:'Visual Hub',description:'ক্যামেরা ও নির্বাচিত স্ক্রিনশট বিশ্লেষণ',enabled:true },
 { id:'device',name:'ফোনের কাজ',description:'অনুমতি নিয়ে dialer, SMS composer, social app links ও HTTPS browser links খোলা',enabled:true },
 { id:'agent',name:'Agent planning',description:'কাজকে ধাপে ভাগ করে অনুমোদিত phone ও browser action প্রস্তাব',enabled:true },
 { id:'subagents',name:'Sub-agents',description:'পরিকল্পনা, বিশ্লেষণ ও নিরাপত্তা—তিনটি সমান্তরাল সহকারী',enabled:true },
 { id:'reminders',name:'রিমাইন্ডার',description:'স্থানীয় notification reminder',enabled:true }
];
export function buildCompanionContext(character,skills,memories){
 const enabled = (Array.isArray(skills)?skills:[]).filter(item=>item?.enabled).slice(0,20);
 return {
  name:String(character?.name||'MAYA').slice(0,40),
  tone:String(character?.tone||'').slice(0,160),
  instructions:String(character?.instructions||'').slice(0,500),
  skills:enabled.map(item=>({id:String(item.id||'').slice(0,60),name:String(item.name||'').slice(0,80),enabled:true})),
  skillInstructions:enabled.filter(item=>item.custom===true&&typeof item.instructions==='string').slice(0,5).map(item=>({
   name:String(item.name||'Custom Skill').slice(0,60),
   instructions:item.instructions.slice(0,1200)
  })),
  memories:(Array.isArray(skills)&&skills.some(item=>item?.id==='memory'&&item.enabled)?(Array.isArray(memories)?memories:[]):[]).map(item=>item?.text).filter(Boolean).slice(0,12)
 };
}

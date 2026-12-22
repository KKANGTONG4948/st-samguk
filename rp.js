import {readName} from './hanja.js';
import {clean} from './ledger.js';
import {sheetsFrom,rosterFrom} from './people.js';
// Common to all narrative generation. The preset and character example dialogue stay out.

const text=v=>String(v??'').trim();
const unique=list=>{
    const out=[];
    for(const value of list.map(text).filter(Boolean)){
        if(out.some(old=>old.includes(value)))continue;
        for(let i=out.length-1;i>=0;i--)if(value.includes(out[i]))out.splice(i,1);
        out.push(value);
    }
    return out;
};
// What the main model is shown itself: no hidden message, no note of the app, no opening card.
const spoken=m=>m&&!m.is_system&&m.mes&&!String(m.mes).includes('<samguk_opening>');
// Every open message before `end`, the player's and the main RP's alike. Nothing is cut to fit.
export const visible=(chat,end=chat.length)=>chat.slice(0,end).flatMap((m,i)=>{
    const body=spoken(m)&&clean(m.mes);
    return body?[{번호:i,화자:m.is_user?'사용자 입력':'본 RP',본문:body}]:[];
});
// The finished text of the two summary extensions read here, unless switched off. Both empty their
// slots when the chat changes. Their settings, the chat and what is hidden are left alone.
function summaries(c){
    const slot=id=>text(c.extensionPrompts?.[id]?.value),out=[];
    if(c.extensionSettings?.long_memory?.enabled!==false){
        // The read API also answers when the text goes in through a macro instead of a slot. It has
        // no memory to show for a chat it never worked on.
        const api=globalThis.Elephant,told=api?.getPromptText&&(!api.getMemory||api.getMemory())?api.getPromptText():null;
        for(const part of ['main','anchor','recall'])if(!api||told)out.push(text(told?.[part])||slot('long_memory_'+part));
    }
    if(c.extensionSettings?.memoria?.enabled!==false)out.push(slot('memoria_archive'),slot('memoria_ledger'));
    return unique(out);
}
// A summary describes the chat as it is now. A letter that arrived earlier must not learn from it
// what came later, so it gets none of the two above. The built-in summary of SillyTavern stays
// with the message it was made on, so an old letter reads the one that stood at its own time.
// Whatever really exists goes in, and the same text only once.
function past(c,end){
    const later=end<c.chat.length;
    const own=(!later&&text(c.extensionPrompts?.['1_memory']?.value))||
        c.chat.slice(0,end).findLast(m=>m.extra?.memory)?.extra.memory;
    return unique([...(later?[]:summaries(c)),own]).join('\n\n');
}
// A dry run, so the sticky and cooldown counters of the main RP are left alone. The large
// context keeps entries from being dropped because the budget is a share of it. The same run
// tells which character sheets and which council roster are active.
async function lore(c,end,topic,fields){
    if(!c.getWorldInfoPrompt)return {text:'',sheets:[],roster:[]};
    const scan=c.chat.slice(0,end).filter(m=>!m.is_system).map(m=>(m.name?m.name+': ':'')+clean(m.mes)).reverse();
    scan[0]=[clean(topic),scan[0]].filter(Boolean).join('\n');
    const active=new Map(),done=c.eventTypes?.WORLDINFO_SCAN_DONE;
    const note=data=>{for(const e of data?.activated?.entries?.values?.()||[])active.set(e.world+'.'+e.uid,e)};
    if(done)c.eventSource.on(done,note);
    let found;
    try{
        const run=()=>c.getWorldInfoPrompt(scan,10_000_000,true,{
            personaDescription:fields.persona||'',characterDescription:fields.description||'',characterPersonality:fields.personality||'',
            characterDepthPrompt:fields.charDepthPrompt||'',scenario:fields.scenario||'',creatorNotes:fields.creatorNotes||'',trigger:'normal'});
        // Some ST versions try to read an absent author's note during a dry scan.
        // Only retry that failure. Never replace an existing or newly written note.
        const chat=c.getCurrentChatId?.(),prompts=c.extensionPrompts,slot='2_floating_prompt';
        async function scanOnce(){
            const missing=prompts&&!(slot in prompts);
            try{return await run()}
            catch(error){
                if(!missing||error?.name!=='TypeError'||!/\bvalue\b/i.test(error.message)
                    ||c.getCurrentChatId?.()!==chat||c.extensionPrompts!==prompts||slot in prompts||!Object.isExtensible(prompts))throw error;
                const initial={position:-1,depth:0,scan:false,role:0,value:''};
                const stub={...initial};
                prompts[slot]=stub;
                active.clear();
                try{return await run()}
                finally{
                    if(prompts[slot]===stub&&Object.keys(stub).length===Object.keys(initial).length
                        &&Object.keys(initial).every(k=>stub[k]===initial[k]))delete prompts[slot];
                }
            }
        }
        found=await scanOnce();
        // Keyword sheets for the active national roster must take part in the same dry scan.
        const names=rosterFrom(active.values()).filter(p=>topic.includes(p.country)).flatMap(p=>p.names);
        if(names.length){
            scan[0]+='\n'+names.flatMap(n=>[n,readName(n)]).join(' ');
            active.clear();found=await scanOnce();
        }
    }
    finally{
        if(done)c.eventSource.removeListener(done,note);
    }
    return {sheets:sheetsFrom(active.values()),roster:rosterFrom(active.values()),text:unique([found.worldInfoBefore,found.worldInfoAfter,...(found.worldInfoExamples||[]).map(e=>e.content),
        ...(found.worldInfoDepth||[]).flatMap(d=>d.entries),...(found.anBefore||[]),...(found.anAfter||[]),
        ...Object.values(found.outletEntries||{}).flat()]).join('\n\n')};
}
// Everything about the main RP up to message `end`.
export async function gather(c,{end=c.chat.length,topic=''}={}){
    const fields={...c.getCharacterCardFields?.()};
    fields.persona ||= c.powerUserSettings?.persona_description||'';
    const card=unique([fields.description||c.characters?.[c.characterId]?.data?.description||c.characters?.[c.characterId]?.description,fields.personality,fields.scenario]).join('\n\n');
    const world=await lore(c,end,topic,fields);
    const parts=[['봇카드',card],['페르소나',text(fields.persona)],['월드인포',world.text.replace(/\{\{img_inprompt\}\}/gi,'').trim()],['이전 줄거리 요약',past(c,end)],
        ['본 RP 채팅',visible(c.chat,end).map(r=>'#'+r.번호+' '+r.화자+'\n'+r.본문).join('\n\n')]].filter(([,v])=>v);
    return {sheets:world.sheets,roster:world.roster,text:parts.length?[
        ...parts.map(([name,v])=>'<'+name+'>\n'+v+'\n</'+name+'>')].join('\n\n'):''};
}

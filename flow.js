// Decisions here use recorded ids, protocol fields and sequence numbers only.
import {ruler,correspondents} from './people.js';
import {countries} from './affairs.js';
export const routes={domestic:'내정',war:'전쟁',diplomacy:'외교'};
export const reportNames={domestic:'내정 보고',war:'전황 보고',diplomacy:'외교 보고'};
export const meetingTask=t=>['open','debate','speak'].includes(t);
// A secret letter is the king's alone. No council, no draft for the court, no review.
export const closedDoor=m=>m.kind==='밀서';
// How a council opens when the king has not spoken yet. See `openings` in recipes.js.
export const entryOf=m=>m.royal?'motion':m.kind==='제안'||m.reopened?'plain':'letter';
// Up to 0.6.1 a council began with this fixed sentence. It only names old records now.
export const summons='이 안건을 논의해 보시오.';
export const eventRoute=event=>({WAR:'war',DIPLOMACY:'diplomacy',DOMESTIC:'domestic'}[event]);
// The king's documents and the seal each one carries.
export const forms={밀서:'密書',교지:'教旨',공표문:'榜',국서:'國書'};
const seals={상소:'上疏',국서:'國書',밀서:'密書',보고문:'奏狀'};
export function category(m){
    const type=eventRoute(m.event)||m.type||m.domain;
    // A state letter comes from abroad. It is diplomacy unless it is war.
    if(m.kind==='국서')return type==='war'?'war':'diplomacy';
    return type||'domestic';
}
export function mailTitle(m){
    if(m.royal)return m.order?.form||'왕명';
    return m.kind==='보고문'?reportNames[category(m)]:m.kind;
}
export const mailSeal=m=>m.royal?forms[m.order?.form]||'王命':seals[m.kind]||'議';
export const formsFor=type=>type==='domestic'?['밀서','교지','공표문']:['국서','밀서','교지','공표문'];
// Everyone a document can be addressed to. `to` is written down, `label` is shown.
export function recipients(form,country,sheets=[]){
    if(form==='국서')return countries.filter(n=>n!==country).map(n=>({to:ruler(n),toCountry:n,label:n}));
    return form==='밀서'?correspondents(sheets,country):[];
}
// What the decision screen starts with. An answer goes back to whoever wrote.
export function firstDecision(m,item,country,sheets){
    const type=category(m),base={form:'교지',to:'',toCountry:'',type,foe:m.foe||item.foe||(type==='war'&&m.fromCountry!==country&&m.fromCountry)||''};
    const aim=(form,to,toCountry)=>{
        const hit=recipients(form,country,sheets).find(r=>form==='국서'?r.toCountry===toCountry:r.to===to);
        return {...base,form,to:hit?.to||'',toCountry:hit?.toCountry||''};
    };
    if(m.kind==='국서'||m.kind==='밀서')return aim(m.kind,m.from,m.fromCountry);
    if(m.kind==='보고문'&&formsFor(type).includes(m.prior?.form))return aim(m.prior.form,m.prior.to,m.prior.toCountry);
    return base;
}
// Who the simulation is played against. Only two kinds of document start one.
export const simKind=o=>o?.form==='국서'&&o.type==='diplomacy'?'parley':o?.form==='교지'&&o.type==='war'&&o.foe?'battle':'';
const way=(from,to)=>(from||to?' · ':'')+[from||'보낸 이 미상',to].filter(Boolean).join(' → ');
// Names of the records. They always say whether a paper came in or went out.
export const orderName=(o,country)=>'발신 '+(o.form==='밀서'?'밀서·비공개':o.form)+way(ruler(country),o.to);
export function mailName(m,country){
    if(m.royal)return '왕의 발의';
    if(m.kind==='보고문')return '수신 보고문 · '+reportNames[category(m)];
    return '수신 '+(m.kind==='밀서'?'밀서·비공개'+way(m.from,ruler(country)):m.kind==='국서'?'국서'+way(m.from,ruler(country)):m.kind);
}
// One line for the list of open matters. A document that went in is written, not yet sent,
// and what the king decided stays in the record of the decision.
export const ordered=o=>({교지:'왕이 교지를 작성했다.',공표문:'왕이 공표문을 작성했다.',국서:'왕이 '+o.toCountry+'에 보낼 국서를 작성했다.'}[o.form]||'');
export function thread(a,m){
    const next=a.mail[a.mail.indexOf(m)+1];
    return a.stages.filter(h=>h.mailUid?h.mailUid===m.uid:
        h.uid>Math.abs(m.uid)&&(!next||h.uid<Math.abs(next.uid)));
}
export function describe(a,m){
    const records=thread(a,m),tail=records.at(-1);
    const newest=a.mail.at(-1)?.uid===m.uid;
    const order=tail?.order?tail:null,sent=!!order&&order.end<=a.through,awaiting=!!order&&!sent;
    const locked=!newest||sent||a.world?.phase==='종결'||a.phase==='종결';
    // Only the latest letter follows the live case. Earlier letters keep their original date.
    const due=newest?a.due:m.due;
    return {records,tail,newest,awaiting,sent,locked,due};
}
export function suggestion(current,prior,draft){
    const base=prior?.value===current?prior.base:current;
    return {base,value:base.trim()?base+'\n'+draft:draft};
}
export function linesOf(h){
    if(!h.speakers)return [];
    return h.speakers.map((speaker,i)=>{
        const body=h.beats[i];
        if(i===0&&h.royalLine)return {speaker,text:h.royalLine,king:true};
        return {speaker,text:body.slice(speaker.length+1)};
    });
}
// The king's opening has a name of its own, so the numbers belong to the ministers alone.
export const messageFields=(lines,royalLine='')=>({...(royalLine?{royal:royalLine}:{}),...Object.fromEntries(lines.map((m,i)=>['line'+i,m.text]))});

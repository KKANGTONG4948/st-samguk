// Decisions here use recorded ids, protocol fields and sequence numbers only.
import {ruler} from './people.js';
export const routes={domestic:'내정',war:'전쟁',diplomacy:'외교'};
export const reportNames={domestic:'내정 보고',war:'전황 보고',diplomacy:'외교 보고'};
export const meetingTask=t=>['open','debate','speak'].includes(t);
// How a council opens when the king has not spoken yet. See `openings` in recipes.js.
export const entryOf=m=>m.royal?'motion':'letter';
export const eventRoute=event=>({WAR:'war',DIPLOMACY:'diplomacy',DOMESTIC:'domestic'}[event]);
export const forms={교지:'教旨',공표문:'榜'};
const seals={상소:'上疏',보고문:'奏狀'};
export const category=m=>eventRoute(m.event)||m.type||m.domain||'domestic';
export function mailTitle(m){
    if(m.royal)return m.order?.form||'왕명';
    return m.kind==='보고문'?reportNames[category(m)]:m.kind;
}
export const mailSeal=m=>m.royal?forms[m.order?.form]||'王命':seals[m.kind]||'議';
export const formsFor=()=>['교지','공표문'];
export function firstDecision(m){
    const prior=m.kind==='보고문'&&m.prior?.form;
    return {form:formsFor().includes(prior)?prior:'교지',type:category(m)};
}
const way=(from,to)=>(from||to?' · ':'')+[from||'보낸 이 미상',to].filter(Boolean).join(' → ');
// Names of the records. They always say whether a paper came in or went out.
export const orderName=(o,country)=>'발신 '+(o.form)+way(o.signer||ruler(country),o.to||o.recipient)+(o.issuer?' · 발행 주체 '+o.issuer:'');
export function mailName(m,country){
    if(m.royal)return '왕의 발의';
    if(m.kind==='보고문')return '수신 보고문 · '+reportNames[category(m)];
    return '수신 '+m.kind;
}
// One line for the list of open matters. A document that went in is written, not yet sent,
// and what the king decided stays in the record of the decision.
export const ordered=o=>({교지:'왕이 결정하고 교지를 작성했다.',공표문:'왕이 결정하고 공표문을 작성했다.'}[o.form]||'');
export function thread(a,m){
    return a.stages.filter(h=>h.mailUid===m.uid);
}
export function describe(a,m){
    const records=thread(a,m),tail=records.at(-1);
    const newest=a.mail.at(-1)?.uid===m.uid;
    const order=tail?.order?tail:null,sent=!!order&&order.end<=a.through,awaiting=!!order&&!sent;
    const locked=!!a.rpStarted||!newest||sent||a.world?.phase==='종결'||a.phase==='종결';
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
        return {...h.identities?.[i],speaker,text:body.slice(speaker.length+1)};
    });
}
// The king's opening has a name of its own, so the numbers belong to the ministers alone.
export const messageFields=(lines,royalLine='')=>({...(royalLine?{royal:royalLine}:{}),...Object.fromEntries(lines.map((m,i)=>['line'+i,m.text]))});

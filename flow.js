// Decisions here use recorded ids, protocol fields and sequence numbers only.
export const routes={domestic:'내정',war:'전쟁',diplomacy:'외교'};
export const reportNames={domestic:'내정 보고',war:'전황 보고',diplomacy:'외교 보고'};
export const meetingTask=t=>['open','debate','speak'].includes(t);
export const summons='이 안건을 논의해 보시오.';
export const invitation='난 이렇게 생각하는데 경들은 어떻소?';
export const openingLine=m=>m.royal?m.body.trim():summons;
export function invitationText(text,lang){
    const raw=text.trim();
    if(!raw||!['Korean','한국어','ko','ko-KR'].includes(lang))return raw;
    let policy=raw;
    while(policy.endsWith(invitation))policy=policy.slice(0,-invitation.length).trim();
    return policy?policy+'\n'+invitation:'';
}
export const eventRoute=event=>({WAR:'war',DIPLOMACY:'diplomacy',DOMESTIC:'domestic'}[event]);
export function category(m){
    return eventRoute(m.event)||m.type||m.domain||(m.kind==='국서'?'diplomacy':'domestic');
}
export function mailTitle(m){
    return m.royal?'왕명':m.followType?reportNames[m.followType]:m.kind;
}
export function thread(a,m){
    const next=a.mail[a.mail.indexOf(m)+1];
    return a.stages.filter(h=>h.mailUid?h.mailUid===m.uid:
        h.uid>Math.abs(m.uid)&&(!next||h.uid<Math.abs(next.uid)));
}
export function describe(a,m){
    const records=thread(a,m),tail=records.at(-1);
    const newest=a.mail.at(-1)?.uid===m.uid;
    const awaiting=!!tail?.report&&tail.end>a.through;
    const locked=!newest||!!tail?.report||a.world?.phase==='종결'||a.phase==='종결';
    // Only the latest letter follows the live case. Earlier letters keep their original date.
    const due=newest?a.due:m.due;
    return {records,tail,newest,awaiting,locked,due,solo:!!m.royal||m.followType==='domestic'};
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
export const messageFields=lines=>Object.fromEntries(lines.map((m,i)=>['line'+i,m.text]));

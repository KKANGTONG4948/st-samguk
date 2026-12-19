import {thread,meetingTask,mailName,orderName} from './flow.js';
import {oldPrivate} from './ledger.js';
import {recordText} from './power.js';
// All narrative tasks use the same chronology. Drafts and predicted reactions are not events.
export function recordOf(item,until,{writing=false,skip=0,opening=false}={}){
    if(!item?.mail)return '';
    const out=[],last=item.mail.indexOf(until),home=item.country;
    const put=(n,name,body)=>{if(body?.trim())out.push('['+(n+1)+'차 · '+name+']\n'+body.trim())};
    item.mail.slice(0,last+1).forEach((m,n)=>{
        if(oldPrivate(m.kind))return;
        const now=m===until;
        if(m.prior&&!now&&!oldPrivate(m.prior.form))put(n-1,'왕명 뒤 본 RP에서 확정된 경과',m.progress||m.context?.summary);
        if(now&&writing)return;
        const records=thread(item,m),talks=records.filter(h=>!h.order);
        if(!(m.royal&&now)){
            const head=[now?'이번 서신':'',mailName(m,home),m.author&&'발신 '+m.author,m.title&&'제목 '+m.title,m.due&&'기한 '+m.due].filter(Boolean).join(' · ');
            put(n,m.reopened?'다시 열린 현안':head,m.body||(m.royal||m.kind==='제안'?m.title:'(원문 없음)'));
        }
        const words=talks.map(h=>h.beats.join('\n')).join('\n');
        put(n,(now?'이번 ':'')+(talks.some(h=>meetingTask(h.task))||!talks.length?'군의':talks[0].name),words||(now?'아직 나온 말이 없다.':''));
        for(const h of records){
            const o=h.order;
            if(!o||h.end>item.through||oldPrivate(o.form))continue;
            if(h.uid!==skip&&o.decision?.trim()!==h.body?.trim())put(n,'왕의 결정 · 확정',o.decision);
            if(h.uid!==skip)put(n,orderName(o,h.country),h.body);
            if(h.power?.changes)put(n,'집행 확정 · 국력 반영',(h.power.title?'책략 「'+h.power.title+'」 · ':'')+recordText(h.power));
            if(h.sim){
                put(n,h.sim.name.replace('결착','기록'),h.sim.beats[0]);put(n,h.sim.name,h.sim.beats[1]);
            }
        }
    });
    return out.join('\n\n');
}
// Every minister who has spoken about this matter, whichever letter it was about.
export const speakersOf=item=>[...new Set((item.stages||[]).filter(h=>meetingTask(h.task)).flatMap(h=>(h.speakers||[]).filter((_,i)=>i||!h.royalLine)))];

import {thread,meetingTask,mailName,orderName} from './flow.js';
import {ruler} from './people.js';
// The whole record of one matter in the order it happened: letters, talks, decisions,
// documents, played debates, and what the main RP made of them. Every request that needs the
// past of a matter reads it from here, so none of them can differ.

const same=(party,from,country)=>!!party&&(party===from||!!country&&party===ruler(country));
const hiddenOrder=m=>m.prior?.form==='밀서'||m.kind==='밀서';
// `until` is the letter of this round. `writing` is on while that letter itself is being
// written: then it and everything after it are left out.
// `confidants` are the people whose secret letters this request may see. `foreign` is the
// country of an outside writer, who knows only what passed between the two courts.
// `skip` is a document that is handed over separately. `opening` is on while the council is about
// to open: a motion of the king is handed over separately then, too. `inner` is off for readers
// who are to judge by the documents alone and must not see what the king kept to himself.
export function recordOf(item,until,{writing=false,confidants=[],foreign='',skip=0,opening=false,inner=true}={}){
    const out=[],last=item.mail.indexOf(until),home=item.country,trusted=(name,country)=>confidants.some(p=>same(p,name,country));
    const put=(n,name,body)=>{if(body?.trim())out.push('['+(n+1)+'차 · '+name+']\n'+body.trim())};
    item.mail.slice(0,last+1).forEach((m,n)=>{
        const now=m===until,secret=m.kind==='밀서';
        // What the main RP had settled when this later letter came. Up to 0.6.1 a summary of it was
        // written along with the letter, and is still read. For the newest letter see `settled`.
        if(m.prior&&!now&&!foreign){
            const closed=hiddenOrder(m)&&!confidants.length;
            put(n-1,'왕명 뒤 본 RP에서 확정된 경과',!closed&&m.progress||(m.context?.private&&!confidants.length?'':m.context?.summary));
        }
        if(now&&writing)return;
        const records=thread(item,m),talks=records.filter(h=>!h.order),sent=records.filter(h=>h.order&&h.end<=item.through&&h.uid!==skip);
        // Once the king has put his motion into words, only those words count.
        const said=m.royal&&(now&&opening||talks[0]?.task==='open');
        const open=foreign?['국서','밀서'].includes(m.kind)&&m.fromCountry===foreign:!said;
        if(open&&(!secret||trusted(m.from,m.fromCountry))){
            const head=[now?'이번 서신':'',mailName(m,home),m.title&&'제목 '+m.title,m.due&&'기한 '+m.due].filter(Boolean).join(' · ');
            put(n,m.reopened?'다시 열린 현안':head,m.body||(m.royal||m.kind==='제안'?m.title:'(원문 없음)'));
        }
        if(!foreign&&(!secret||trusted(m.from,m.fromCountry))){
            const words=talks.map(h=>h.beats.join('\n')).join('\n');
            put(n,(now?'이번 ':'')+(talks.some(h=>meetingTask(h.task))||!talks.length?'군의':talks[0].name),words||(now&&!secret?'아직 나온 말이 없다.':''));
        }
        for(const h of sent){
            const o=h.order,closed=o.form==='밀서';
            if(inner&&!foreign&&!(closed||secret)||!foreign&&trusted(closed?o.to:m.from,closed?o.toCountry:m.fromCountry))
                put(n,'왕의 결정 · 왕만 아는 뜻이 섞여 있을 수 있음',o.decision);
            if(closed?trusted(o.to,o.toCountry):!foreign||o.form==='국서'&&o.toCountry===foreign)put(n,orderName(o,h.country),h.body);
            if(h.sim&&(!foreign||h.sim.foe===foreign)){
                put(n,h.sim.name.replace('결착','기록'),h.sim.beats[0]);put(n,h.sim.name,h.sim.beats[1]);
            }
        }
    });
    return out.join('\n\n');
}
// Every minister who has spoken about this matter, whichever letter it was about.
export const speakersOf=item=>[...new Set(item.stages.filter(h=>meetingTask(h.task)).flatMap(h=>(h.speakers||[]).filter((_,i)=>i||!h.royalLine)))];

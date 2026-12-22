// Unsubmitted UI only. Never put these fields in a journal operation, a prompt or chat text.
import {chain,getStore} from './ledger.js';
const fields=['plans','plansTr','review','reviewTr','trayOpen','chosen','trayTop','reviewTop',
    'unsent','opinion','decision','scroll','page'];
const revision=item=>item.stages.at(-1)?.uid??item.mail[0]?.source??item.id;

// Prefix marks permit later RP turns but isolate other swipes and branches.
// Reject a stale draft if new dialogue or a document has already been recorded.
export function lastDraft(c,item,path=chain(c.chat)){
    if(!item||item.closed)return;
    let found;
    for(const d of Object.values(getStore(c).drafts||{})){
        if(d?.id!==item.id||d.rev!==revision(item)||!d.mark||path[d.at]!==d.mark)continue;
        if(!found||d.at>found.at)found=d;
    }
    return found;
}
export function restoreDraft(s,draft){
    const data=draft?.data;
    if(!data||typeof data!=='object')return false;
    const copy=JSON.parse(JSON.stringify(data));
    if(copy.plans&&(!Array.isArray(copy.plans)||!copy.plans.every(p=>p?.id&&p.action&&p.title&&Array.isArray(p.stats))))return false;
    if(typeof copy.unsent!=='string'||(copy.decision&&typeof copy.decision.text!=='string'))return false;
    for(const field of fields)if(Object.hasOwn(copy,field))s[field]=copy[field];
    return true;
}
export function writeDraft(c,s){
    const db=getStore(c);
    if(!s||s.item.closed||!db.journal.length||db!==s.owner)return;
    const at=c.chat.length,mark=chain(c.chat)[at],id=s.item.id;
    const key=id+'@'+at+'@'+mark,rev=revision(s.item);
    const data=Object.fromEntries(fields.filter(f=>s[f]!==undefined).map(f=>[f,s[f]]));
    const json=JSON.stringify({id,rev,at,mark,data});
    db.drafts??={};
    if(JSON.stringify(db.drafts[key])===json)return;
    // A detached snapshot keeps later input out of a save already under way.
    db.drafts[key]=JSON.parse(json);
    return {key,json};
}
export function resumeLabel(item,mail,draft){
    if(draft?.data?.page==='decision'&&draft.data.decision)return '결정 이어가기';
    if(item.stages.at(-1)?.order)return '집행 이어가기';
    if(item.stages.length||draft?.data?.opinion)return '군의 이어가기';
    if(draft?.data?.plans?.length)return '책략 이어가기';
    return mail.body?mail.kind+' 다시 보기':'펼쳐보기';
}

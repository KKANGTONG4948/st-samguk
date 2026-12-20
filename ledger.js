// The journal is saved with this chat. Each change belongs to the selected message prefix.
// Replaying the visible prefix also restores the proper progress after a swipe or branch.
import {eventRoute,ordered,meetingTask,mailName,describe} from './flow.js';
import {countries,validState,controlZone,safeField,readState} from './affairs.js';
import {MEASURES,marked,recordText,storyText} from './power.js';
export const META = 'samguk_royal_1';
// Only accepted protocol values may start a new letter.
export const NOTICE = {상소:'상소가 올라왔습니다.', 보고문:'보고문이 올라왔습니다.'};
export const settingsKey='samgukRoyalSettings';
// Only a new matter is drawn. A report answers an order, so it always arrives.
export function mailRates(input){
    return Object.fromEntries(['상소'].map(kind=>{
        const n=input?.[kind];
        return [kind,Number.isInteger(n)&&n>=0&&n<=100?n:100];
    }));
}
export const STAGES = ['결정 대기','진행 중','결과 대기','종결'];
// Normalize protocol punctuation only. Preserve casing, spacing and punctuation of RP prose.
export const control = /^[ \t]*[\[［][ \t]*(?:EVENT[ \t]*[:：][ \t]*(?:WAR|DIPLOMACY|DOMESTIC|STRATEGY)|SGK[ \t]*[:：][ \t]*(?:MAIL|BRIEF|CASE|SEEN|RP|READ)[ \t]*[|｜][^\]］\r\n]+)[ \t]*[\]］][ \t]*$/i;
export const block=/<state\s*>\s*◆era:[\s\S]*?<\/state\s*>/gi;
// The four offered actions are the player's menu, not something that happened.
export const choices=/<choices\s*>[\s\S]*?(?:<\/choices\s*>|$)/gi;
// The status window of one message: exactly one block, and a valid one. Otherwise nothing.
export function stateIn(m){
    const found=String(m?.mes||'').match(block)||[];
    return found.length===1&&String(m.mes).trimStart().startsWith(found[0])&&String(m.mes).split(/<\/?state\b/i).length===3&&validState(found[0])?found[0]:'';
}
export const clean=s=>String(s??'').replace(block,'').replace(/<sgview\s*>[\s\S]*?<\/sgview\s*>/gi,'').replace(choices,'').split(/\r?\n/).filter(l=>!control.test(l)).join('\n').trim();
export const activeFlags=c=>['samguk_event_contract','samguk_state_contract'].map(id=>String(c.chatMetadata?.script_injects?.[id]?.value||'').trim());
export const scope=c=>JSON.stringify([c.characterId,c.characters?.[c.characterId]?.avatar,c.groupId,c.getCurrentChatId(),c.name1,c.powerUserSettings?.persona_description,c.mainApi,...activeFlags(c)]);
// Each entry names everything up to one message. A swipe, an edit or a branch changes it.
// Hiding a message does not: a summary extension hides old ones, and the records must stay.
const START=[2166136261,32452843],STEP=[16777619,65599];
const named=([a,b])=>(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
const keyOf=m=>JSON.stringify([m.send_date,!!m.is_user,m.swipe_id??0,m.mes]);
function walk(chat,key){
    const out=[START];
    let [a,b]=START;
    for(const [at,m] of chat.entries()){
        const text=key(m,at);
        for(let i=0;i<text.length;i++){
            const n=text.charCodeAt(i);
            a=Math.imul(a^n,STEP[0]);b=Math.imul(b^n,STEP[1]);
        }
        out.push([a,b]);
    }
    return out;
}
export const chain=chat=>['0',...walk(chat,keyOf).slice(1).map(named)];
function matcher(chat,path=chain(chat)){
    return op=>!!op.mark&&path[op.at]===op.mark;
}
export const signature=c=>scope(c)+':'+c.chat.length+':'+chain(c.chat).at(-1);
export const getStore=c=>c.chatMetadata?.[META]??{journal:[]};
// Keep unverified edits out of RP prompt construction and inbox rendering.
const committing=new WeakMap();
export function append(c,op,at=c.chat.length){
    const db=c.chatMetadata[META]??={journal:[]};
    const n=(db.journal.at(-1)?.n||0)+1;
    const event={...op,n,at,mark:chain(c.chat)[at]};
    db.journal.push(event);
    return event;
}
// Each batch of imagined talk owns its translation, so line numbers never collide.
export const forecastUid=op=>(op.who||'people')+'-'+op.uid+(op.more?'-'+op.n:'');
// A dash is a "keep" marker, never a replacement deadline. Also normalize saved journals.
function deadline(...values){
    return values.find(v=>typeof v==='string'&&v.trim()&&v.trim()!=='-')?.trim()||'';
}
function issue(id,title,due,event){
    return {id,title,due,event,phase:'결정 대기',summary:'',country:'',mail:[],steps:[],stages:[],order:null,translations:new Map(),revision:0,through:0,world:null};
}
// The inbox can be ahead of RP time. Never use an unacknowledged report as current facts.
function advance(item,patch,order){
    if(!item)return;
    const old=item.world,summary=patch.summary??old?.summary??'';
    item.world={title:old?.title||patch.title,phase:patch.phase,due:deadline(patch.due,old?.due),
        summary,country:patch.country||old?.country||item.country,order};
}
// Resolve one RP turn once, independently of tag order. A newer RP deadline
// must survive a delayed receipt for an older report.
function applyTurn(item,patch,op){
    const due=deadline(patch.due,op.letter?.id===item.id?op.letter.due:'');
    if(due)item.due=due;
    advance(item,{...patch,due},op.n);
}
// A superseding letter, independent RP deliberation or closure ends the local draft.
// Only trim this replay. A swipe back to the earlier branch still recovers its drafts.
function discardDraft(item){
    if(item.steps.length<=item.through)return;
    for(const stage of item.stages){
        if(stage.end<=item.through)continue;
        if(stage.filedMail)stage.filedMail.filed=false;
        const mail=item.mail.find(m=>m.uid===stage.mailUid);
        if(stage.order&&mail?.royal)delete mail.order;
    }
    item.steps.length=item.through;
    item.stages=item.stages.filter(stage=>stage.end<=item.through);
}
function fileMail(item,m){
    if(!m.body||m.filed)return;
    item.steps.push({id:'m'+m.uid,seq:item.steps.length+1,kind:'mail',
        name:[mailName(m),m.author,m.due].filter(Boolean).join(' · '),body:m.body,order:m.uid});
    m.filed=true;
}
function markRead(item,m){
    m.inserted=true;m.deferred=false;
    if(!item.world)advance(item,{title:item.title,phase:'진행 중',due:item.due},m.uid);
}
function fillDetails(item,due,order){
    const firstDue=!item.due&&deadline(due);
    if(firstDue)item.due=firstDue;
    if(!item.world)return;
    if(item.country&&!item.world.country){item.world.country=item.country;item.world.order=order}
    if(!item.world.due&&firstDue){item.world.due=firstDue;item.world.order=order}
}
// Historical requests stop at both the message boundary and the saved operation.
// Several actions can share a chat message, including an execution after a draft.
export function replay(c,limit=c.chat.length,throughOp=Infinity){
    const chat=c.chat.slice(0,limit),path=chain(chat),fits=matcher(chat,path), cases=new Map(),letters=[],trash=new Map(),seen=new Set(),executions=[];
    const db=getStore(c),entries=committing.get(db)||db.journal,journal=throughOp===Infinity?entries:entries.filter(e=>e.n<=throughOp);
    let version=0;
    const skipped=new Set();let missed=null;
    for(const op of journal){
        if(op.kind==='defer'&&fits(op))for(const n of op.orders)skipped.add(n);
    }
    for(const op of journal){
        if(skipped.has(op.n)||!fits(op))continue;
        // A translation changes nothing that a running request relies on.
        if(op.kind!=='translation')version=op.n;
        if(op.kind==='response'){
            seen.add(op.at+'@'+path[op.at]);
            if(op.missed&&op.at===chat.findLastIndex(m=>!m.is_user&&!m.is_system)+1)missed=op.missed;
            for(const ack of op.acks){
                const item=cases.get(ack.id);
                if(item)for(const step of item.steps)if(ack.ids.includes(step.id)&&!step.hide)step.done=true;
            }
            for(const action of op.readings){
                const item=cases.get(action.id),m=item?.mail.at(-1);
                if(!m||m.uid!==action.uid||m.royal)continue;
                if(!m.body&&action.body){
                    m.body=action.body;m.author=m.brief.author==='-'?'':m.brief.author;m.source=op.n;
                }
                m.readInRP=true;m.deferred=false;
                if(m.body)m.filed=true;
            }
            for(const id of op.started){
                const item=cases.get(id);
                if(item){discardDraft(item);item.rpStarted=true;item.revision=op.n}
            }
            for(const update of op.updates){
                const item=cases.get(update.id);
                if(item&&(item.world||item.through)){
                    if(update.phase==='종결')discardDraft(item);
                    applyTurn(item,{...update,title:item.publicTitle},op);
                    item.phase=update.phase;item.summary=update.summary;
                    item.revision=op.n;
                }
            }
        }
        if(op.letter){
            const m={...op.letter,uid:op.n,at:op.at,id:op.letter.id||op.n};
            m.due=deadline(m.due);
            if(!op.letter.id)cases.set(m.id,issue(m.id,m.title,m.due,m.event));
            const item=cases.get(m.id);if(!item)continue;
            item.country ||= m.country||op.country||'';
            // Keep the mail's contemporaneous CASE, even if later turns change the situation.
            if(op.letter.id){
                discardDraft(item);
                const prior=item.order;
                if(prior){
                    m.type=eventRoute(m.event)||prior.type||eventRoute(item.event)||'domestic';
                    m.prior=prior;m.previous=prior.body;
                }
                const update=op.updates.find(p=>p.id===m.id);
                m.due=deadline(update?.due,m.due,item.world?.due);
                m.context={title:m.title,phase:update?.phase||'결정 대기',
                    summary:update?.summary||item.world?.summary||m.title,due:m.due};
            }
            item.event=m.event;
            item.mail.push(m);letters.push(m);item.revision=op.n;
            item.publicTitle=m.title;
            if(!m.royal){
                // A matching CASE has already applied this letter's deadline.
                if(!op.updates?.some(p=>p.id===m.id)){
                    applyTurn(item,{title:item.publicTitle,phase:'결정 대기',due:m.due,summary:m.title},op);
                }
                if(op.letter.id&&item.world){
                    // A new decision and a receipt of older passages are independent.
                    // Keep the pending paragraphs until SEEN, even after a closed order.
                    item.world.title=item.publicTitle=item.title=m.title;
                    item.phase=item.world.phase;
                    item.summary=item.world.summary;
                }
            }
        }
        const item=cases.get(op.id);
        if(item&&op.language&&!item.language)item.language=op.language;
        if(item&&op.kind==='translation')item.translations.set(op.uid,{target:op.target,values:op.values});
        if(op.kind==='defer'&&item){
            const m=item.mail.find(x=>x.uid===op.uid);
            if(m){m.deferred=true;item.revision=op.n}
        }
        if(op.kind==='read'&&item){
            const mail=item.mail.find(x=>x.uid===op.uid);
            if(!mail||mail.body)continue;
            const original=mail.context?.title||mail.title;
            Object.assign(mail,op.data,{source:op.n,country:mail.country||item.country||op.data.country,due:mail.due||op.data.due,title:original||op.data.title});
            if(mail.context)mail.title=original;
            if(!item.country)item.country=mail.country;
            if(mail===item.mail.at(-1)){
                fillDetails(item,mail.due,op.n);
            }
            item.revision=op.n;
        }
        if(op.kind==='insertRead'&&item){
            const m=item.mail.at(-1);
            if(m.uid!==op.uid||!m.body||m.readInRP||m.inserted||m.filed)continue;
            fileMail(item,m);markRead(item,m);item.through=item.steps.length;
            item.revision=op.n;
        }
        if(op.kind==='forecast'&&item){
            const h=item.stages.find(x=>x.uid===op.uid&&x.order),who=op.who||'people';
            if(h)h.talk[who]=[...(op.more&&h.talk[who]||[]),{uid:forecastUid(op),messages:op.messages,named:op.named}];
        }
        if(op.kind==='scene'&&item){
            if(op.country)item.country||=op.country;
            if(!item.due)item.due=deadline(op.due);
            // A document that has not gone out stays last. Later talk goes before it,
            // and a new decision takes its place. None of its steps was ever shown.
            const tail=item.stages.at(-1),waiting=tail?.order&&tail.end>item.through?tail:null;
            if(waiting){
                item.stages.pop();item.steps.length=waiting.start;
                if(waiting.filedMail)waiting.filedMail.filed=false;
            }
            const file=stage=>{
                // Preserve historical sequence numbers for receipts, never re-inject archived material.
                const current=item.mail.find(x=>x.uid===stage.mailUid),o=stage.order;
                const add=(id,kind,name,body)=>item.steps.push({id,seq:item.steps.length+1,kind,name,body,order:stage.uid});
                stage.start=item.steps.length;
                item.stages.push(stage);
                if(current?.body&&!current.filed){
                    if(!current.royal){fileMail(item,current);stage.filedMail=current}
                    else if(o&&!item.stages.some(h=>h.mailUid===current.uid&&!h.order)){
                        fileMail(item,current);stage.filedMail=current;
                    }
                }
                if(o&&!o.noDocument)add(stage.uid+'-d','decision','왕의 결정',o.decision);
                stage.beats.forEach((body,i)=>add(stage.uid+'-'+i,o?(o.noDocument?'decision':'order'):'talk',meetingTask(stage.task)?'군의':stage.name,body));
                stage.end=item.steps.length;
            };
            const stage={uid:op.n,name:op.name,body:op.beats.join('\n\n'),at:op.at,task:op.task,due:item.due,phase:item.phase,country:item.country,
                mailUid:op.mailUid,beats:op.beats,speakers:op.speakers,identities:op.identities,named:op.named,royalLine:op.royalLine,order:op.order,talk:{}};
            file(stage);
            if(op.order){
                const mail=item.mail.find(x=>x.uid===op.mailUid);
                if(mail?.royal)mail.order=op.order;
            }else if(waiting)file(waiting);
            item.revision=op.n;
        }
        if(op.kind==='insert'&&item){
            const stage=item.stages.find(h=>h.uid===op.until);
            if(!stage||stage.end<=item.through)continue;
            const {order}=stage;
            const source=item.mail.find(m=>m.uid===stage.mailUid);
            if(source)markRead(item,source);
            if(order){
                if(op.power){
                    stage.power=op.power;
                    executions.push({n:op.n,at:op.at,id:item.id,uid:stage.uid,form:order.form,power:op.power});
                    const line=storyText(op.power);
                    if(line){
                        item.steps.push({id:op.n+'-p',seq:item.steps.length+1,kind:'power',name:'집행 확정 · 국력 반영',body:line,order:op.n});
                        stage.end=item.steps.length;
                    }
                }
                const summary=order.noDocument?'응수타진 · '+order.general+' (새 명령 없음)':ordered(order);
                advance(item,{title:item.publicTitle||item.title,phase:'진행 중',due:item.due,summary},op.n);
                if(!order.noDocument)item.order={...order,body:stage.body,uid:stage.uid,at:op.at};
                item.phase='진행 중';item.summary=summary;
            }
            item.through=stage.end;
            if(item.world&&!item.world.due)item.world.due=stage.due;
            item.revision=op.n;
        }
        if(op.kind==='hideMatter'&&item?.world&&!item.mute){
            item.mute=op.n;
            trash.set(op.n,{uid:op.n,id:item.id,title:item.world.title,matter:op.text});
        }
        if(op.kind==='hide'&&item){
            const steps=item.steps.filter(s=>op.ids.includes(s.id)&&!s.done&&!s.hide);
            if(!steps.length)continue;
            steps.forEach(s=>s.hide=op.n);
            trash.set(op.n,{uid:op.n,id:item.id,title:item.title,steps});
        }
        if(op.kind==='restore'||op.kind==='purge'){
            const removed=trash.get(op.uid);if(!removed)continue;
            if(removed.matter){
                const target=cases.get(removed.id);
                if(target?.mute===op.uid)target.mute=op.kind==='restore'?0:-1;
            }else for(const s of removed.steps){if(op.kind==='restore')delete s.hide;else s.hide=-1}
            trash.delete(op.uid);
        }
    }
    const pending=[];
    for(const item of cases.values()){
        const steps=item.steps.filter(s=>s.seq<=item.through&&!s.done&&!s.hide);
        if(steps.length)pending.push({id:item.id,title:item.publicTitle||item.title,country:item.country,steps});
    }
    // An execution is taken in once a status window of the new scale stands after it.
    const taken=new Map(),window=at=>{
        if(!taken.has(at))taken.set(at,chat.slice(at).some(m=>!m.is_user&&marked(stateIn(m))));
        return taken.get(at);
    };
    for(const x of executions)x.reflected=window(x.at);
    return {cases,letters,pending,trash,seen,version,executions,missed};
}
export function stageInjection(c,kind,ref){
    const view=replay(c);
    if(kind==='hideMatter'){
        const live=unresolved(view).find(t=>t.id===ref.id);
        if(!live||live.order!==ref.order)return false;
        append(c,{kind,id:ref.id,text:matter(live)});
    }else if(kind==='hide'){
        const group=view.pending.find(g=>g.id===ref.id);
        if(!group||group.steps.map(s=>s.id).join()!==ref.steps.map(s=>s.id).join())return false;
        append(c,{kind,id:group.id,ids:group.steps.map(s=>s.id)});
    }else{
        if(!['restore','purge'].includes(kind)||!view.trash.has(ref.uid))return false;
        const op=append(c,{kind,uid:ref.uid});
        if(kind==='purge'){
            // Only the copy made for the bin goes. The letters and talks of the matter are the
            // originals that later rounds read.
            const db=getStore(c);
            db.journal=db.journal.map(e=>e.at===op.at&&e.mark===op.mark&&e.n===ref.uid&&e.kind==='hideMatter'?{...e,text:'삭제됨'}:e);
        }
    }
    return true;
}
export const natural=s=>safeField(s);
export const validPatch=x=>x&&Number.isSafeInteger(x.id)&&STAGES.includes(x.phase)&&natural(x.summary)&&(!x.due||natural(x.due));
// Only extract an exact, unambiguous quotation from the current narrative.
function quote(body,start,stop){
    if(!natural(start)||!natural(stop))return '';
    const text=clean(body),i=text.indexOf(start),j=text.indexOf(stop,i+start.length);
    if(i<0||j<0||i!==text.lastIndexOf(start)||j!==text.lastIndexOf(stop))return '';
    const result=text.slice(i,j+stop.length);
    return result.length<=12000&&!/[<>{}]/.test(result)?result:'';
}
export function parseSignals(text,view,submitted=view){
    const zone=controlZone(text);
    const tags=zone.tail.filter(t=>t.startsWith('[SGK:')).map(l=>l.slice(5,-1).split('|').map(v=>v.trim()));
    const updates=[],acks=[],started=[],readings=[];
    const offeredIds=v=>new Set([...unresolved(v).map(x=>x.id),...v.pending.map(g=>g.id)]);
    const given=offeredIds(submitted),live=offeredIds(view);
    const offered=id=>given.has(id)&&live.has(id)&&view.cases.get(id)?.mail.at(-1)?.uid===submitted.cases.get(id)?.mail.at(-1)?.uid;
    let letter;
    if(zone.pair){
        const {id:ref,kind,country,...rest}=zone.pair,id=ref==='NEW'?0:Number(ref),item=view.cases.get(id);
        if(!id||(offered(id)&&item.world?.phase!=='종결'&&item.country===country&&
            (kind==='상소'||submitted.cases.get(id).order)))letter={...rest,kind,country,id};
    }
    const keys=new Set();
    for(const [k,ref,x,y,z,...rest] of tags){
        const id=Number(ref),uniq=k+':'+ref;
        if(!/^[1-9]\d*$/.test(ref)||keys.has(uniq)||!offered(id))continue;
        const a=view.cases.get(id),m=a.mail.at(-1);
        if(k==='RP'&&x===undefined&&!a.rpStarted){started.push(id);keys.add(uniq)}
        if(k==='READ'&&!m.royal&&!m.readInRP&&z===undefined){
            const body=m.body?'':quote(zone.body,x,y);
            if(m.body||body){readings.push({id,uid:m.uid,body});keys.add(uniq)}
        }
        if(k==='CASE'&&!rest.length&&z!==undefined){
            const update={id,phase:x,due:y==='-'?'':y,summary:z};
            if(validPatch(update)){updates.push(update);keys.add(uniq)}
        }
        if(k==='SEEN'&&y===undefined&&/^[1-9]\d*$/.test(x)){
            const sent=submitted.pending.find(g=>g.id===id)?.steps||[];
            const current=view.pending.find(g=>g.id===id)?.steps||[];
            // An acknowledgement must point to a step actually sent on this branch.
            if(!sent.some(s=>s.seq===Number(x)))continue;
            const ids=sent.filter(s=>s.seq<=Number(x)&&current.some(n=>n.id===s.id)).map(s=>s.id);
            if(ids.length){acks.push({id,ids});keys.add(uniq)}
        }
    }
    return {letter,updates,acks,started,readings};
}
// Explicit repair of a missed follow-up on the last turn only. Never scan
// old messages or import an unrelated new incident when opening a chat.
export function missedFollowup(c,view=replay(c)){
    const m=c.chat.at(-1);
    if(!activeFlags(c).every(Boolean)||!stateIn(m)||!m?.mes||m.is_user||m.is_system||c.groupId)return null;
    const path=chain(c.chat),fits=matcher(c.chat,path);
    if(view.seen.has(c.chat.length+'@'+path.at(-1)))return null;
    const markedTurn=m.extra?.samgukEligible;
    if(markedTurn&&markedTurn!==path.at(-1))return null;
    const parsed=parseSignals(m.mes,view);
    if(parsed.letter&&!parsed.letter.id&&!m.extra?.samgukEligible)return null;
    if(!parsed.letter&&!parsed.updates.length&&!parsed.acks.length&&!parsed.started.length&&!parsed.readings.length){
        if(!markedTurn)return null;
        const probe=fork(c);
        probe.chat=[...c.chat.slice(0,-1),structuredClone(m)];
        probe.chatMetadata[META].journal=structuredClone(getStore(c).journal);
        return reconcile(probe).length?'국력 반영 확인':null;
    }
    if(getStore(c).journal.some(op=>op.at===c.chat.length&&fits(op)))return null;
    return parsed.letter?.title||parsed.updates[0]?.summary||'경과 반영 확인';
}
export function receive(c,index,submitted,{random=Math.random}={}){
    const m=c.chat[index];
    if(c.extensionSettings?.[settingsKey]?.enabled===false||!activeFlags(c).every(Boolean)||!stateIn(m)||!m||m.is_user||m.is_system||!m.mes||index!==c.chat.length-1)return;
    const view=replay(c);
    if(view.seen.has((index+1)+'@'+chain(c.chat).at(-1)))return;
    const op=parseSignals(m.mes,view,submitted);
    if(!op.letter&&!op.updates.length&&!op.acks.length&&!op.started.length&&!op.readings.length)return;
    if(op.letter?.id===0){
        const rate=mailRates(c.extensionSettings?.[settingsKey]?.mailRates)[op.letter.kind];
        if(rate===0||(rate<100&&random()>=rate/100)){
            op.missed={country:op.letter.country,title:op.letter.title};
            delete op.letter;
        }
    }
    return append(c,{kind:'response',...op});
}
// The first status window after an execution has to start from the settled figures. Where it
// still shows a figure as it stood before, that one number is set to the settled one. Any other
// value is the main RP's own judgement and stays. Returns what was set right.
export function reconcile(c,index=c.chat.findLastIndex(m=>!m.is_user&&!m.is_system)){
    const m=c.chat[index],found=m&&!m.is_user&&!m.is_system&&activeFlags(c).every(Boolean)?stateIn(m):'';
    if(!found||!marked(found))return [];
    // Several executions may have moved the same figure. Any value on the way there is stale.
    const want=new Map();
    for(const x of replay(c,index).executions)if(!x.reflected&&x.power.changes)for(const change of x.power.changes){
        const key=x.power.nation+'|'+change.stat,first=want.get(key);
        want.set(key,{nation:x.power.nation,stat:change.stat,stale:[...(first?.stale||[]),change.before],after:change.after});
    }
    const {rawKeys}=readState(found);
    const progress=controlZone(m.mes).tail.filter(t=>t.startsWith('[SGK:CASE|'));
    let next=found;
    const fixed=[];
    for(const w of want.values()){
        const row=new RegExp('^([ \\t]*◆'+rawKeys[w.nation]+':)([^\\r\\n]*)$','m'),line=next.match(row),at=MEASURES.indexOf(w.stat);
        const cells=line?.[2].split('|').map(part=>part.split(','))||[],cell=cells[Math.floor(at/3)],written=Number(cell?.[at%3]?.trim()||NaN);
        if(written===w.after||!w.stale.includes(written))continue;
        // A simultaneous independent change can legitimately return to a pre-order number.
        const basis='Δ'+rawKeys[w.nation]+'.'+w.stat+'='+written;
        if(progress.some(t=>t.split(basis).slice(1).some(rest=>!/^\d/.test(rest))))continue;
        cell[at%3]=cell[at%3].replace(String(written),String(w.after));
        w.before=written;
        next=next.replace(row,()=>line[1]+cells.map(part=>part.join(',')).join('|'));
        fixed.push(w);
    }
    if(!fixed.length)return fixed;
    // The names of later records cover this message. They move along with its text.
    const db=getStore(c),fits=matcher(c.chat),later=db.journal.filter(op=>op.at>index&&fits(op));
    m.mes=m.mes.replace(found,()=>next);
    if(Array.isArray(m.swipes)&&typeof m.swipes[m.swipe_id??0]==='string')m.swipes[m.swipe_id??0]=m.mes;
    const path=chain(c.chat);
    for(const op of later)op.mark=path[op.at];
    return fixed;
}
export function unresolved(view){
    return [...view.cases.values()].filter(t=>t.world&&!t.mute&&t.world.phase!=='종결')
        .map(t=>({id:t.id,...t.world}));
}
const inline=t=>String(t||'').replace(/\s+/g,' ').replaceAll('<','＜').replaceAll('>','＞').trim();
export const matter=t=>['현안 '+t.id+' · '+inline(t.title),t.country, t.phase,'기한 '+(inline(t.due)||'미정'),
    t.summary!==t.title?inline(t.summary):''].filter(Boolean).join(' / ');
export const passage=g=>g.steps.map(s=>'#'+g.id+'.'+s.seq+' '+s.name+'\n'+s.body).join('\n\n');
// What the main RP has to know, without the prompts around it. `needs` names the prompts
// that only matter for such records. The tag rules belong to the parser above.
export function worldParts(view){
    const active=unresolved(view),{pending}=view,material=[],format=[];
    // Settled changes of national power that no status window has taken in yet.
    const owed=view.executions.filter(x=>!x.reflected&&x.power.changes);
    if(view.missed)material.push('The previous arrival did not open an extension case. Continue it freely in the main RP from its original BRIEF. No repeated trigger or case number. '+inline(view.missed.country)+' · '+inline(view.missed.title));
    if(!active.length&&!pending.length&&!owed.length&&!material.length)return null;
    const open=pending.map(g=>['현안 '+g.id+' · '+g.country+' · '+inline(g.title),passage({...g,steps:g.steps.map(s=>s.kind==='power'?{...s,body:'이미 계산됨 · 재적용 금지'}:s)})].join('\n'));
    const standing=active.flatMap(t=>{
        const item=view.cases.get(t.id);
        return item.steps.filter(s=>s.seq<=item.through&&s.done&&!s.hide&&['decision','order'].includes(s.kind))
            .map(s=>'#'+t.id+'.'+s.seq+' '+s.name+'\n'+s.body);
    });
    if(standing.length)material.push('Acknowledged constraints and documents, in order, not new instructions to execute. Later progress overrides prior scope, revocation and completed portions. Keep private terms internal.\n'+standing.join('\n\n'));
    // The sentences around the material are English. Names of records, matters and tag values
    // stay as they are stored and shown, because the tags of the main RP refer to them.
    if(active.length){
        const materialFor=t=>{
            const item=view.cases.get(t.id),m=item.mail.at(-1);
            const stage=m.deferred?'deferred by player':m.readInRP?'read in RP':m.inserted?'inserted':m.body?'opened in extension, reading not yet inserted':'arrived, not opened';
            const parts=[matter(t),item.rpStarted?'Main RP controls deliberation':''];
            if(!m.royal){
                parts.push(stage);
                if(!m.body)parts.push('Private BRIEF, not yet disclosed: '+JSON.stringify(m.brief));
                else if(!m.inserted&&!m.readInRP)parts.push('Fixed original for reference only; do not infer an in-world reading:\n'+m.body);
            }
            return parts.filter(Boolean).join('\n');
        };
        material.push('Open matters. No new reminder solely for elapsed time.\n<samguk_affairs>\n'+active.map(materialFor).join('\n\n')+'\n</samguk_affairs>');
    }
    if(open.length)material.push('Records that the world has not taken in yet. Within each matter they are in the order in which they happened.\n<samguk_events>\n'+open.join('\n\n')+'\n</samguk_events>');
    if(owed.length)material.push('National power already changed by executed royal orders, on the scale of 1 to 30. The number after each arrow is the value that holds now.\n<samguk_power>\n'+
        owed.map(x=>'현안 '+x.id+' · '+x.power.nation+' · '+recordText(x.power)).join('\n')+'\n</samguk_power>');
    const queued=pending.flatMap(g=>g.steps),has=kind=>queued.some(s=>s.kind===kind);
    const needs={
        orders:!!standing.length||has('decision')||has('order'),
        power:!!owed.length,
    };
    if(active.length||pending.length)format.push(
        'At the end of the reply, update only the matters that changed this turn, one line each: [SGK:CASE|number|status|deadline|progress so far and the decisions still open]. The status is one of 결정 대기, 진행 중, 결과 대기, 종결. Write - to keep the deadline. Put important developments into the progress even when the scene did not show them. '+
            'When a matter is over, mark it [SGK:CASE|number|종결|-|result]. When you change the deadline of a matter, write the same deadline in CASE and in MAIL. Do not use square brackets or vertical bars inside a tag value.',
        'Keep the same number and receiving state for a genuine follow-up. A report requires an existing royal command. Never repeat an old notice.',
        'When independent substantive deliberation or a decision begins in the main RP, append [SGK:RP|number] once. Reading alone or narrating extension records does not qualify. Never mark a new case without an assigned number.',
        'When the main RP itself first reads an incoming document, use the fixed original if supplied and append [SGK:READ|number]. If only BRIEF exists, write the document in the narrative and append [SGK:READ|number|first exact words|last exact words]. Copy unique, separate, verbatim opening and closing fragments from that document so the original can be preserved.');
    if(owed.length)format.push('Only if a NEW independent change this turn returns a modified score to an earlier value, append Δcountry.stat=value inside the relevant CASE progress field, with the exact state key and Korean stat name, e.g. Δ百濟.병참력=20. Otherwise copy the settled value.');
    if(pending.length)format.push('For each affected case append [SGK:SEEN|number|last consecutive step number] only through the last supplied record incorporated. For direct participation, count only scenes actually narrated, never infer earlier deliberations from a later outcome. Off-camera events can count when established. If a changed premise makes a step obsolete, retire it without forcing it. Do not acknowledge unplayed steps just because CASE closed. Omit SEEN if none qualify.');
    const join=list=>list.join('\n\n').replaceAll('{{','{\u200b{');
    return {material:join(material),needs,format:join(format)};
}

// Simulate the transaction against the exact visible branch before changing metadata.
function fork(c){
    const journal=getStore(c).journal.slice();
    return {chat:c.chat,extensionSettings:c.extensionSettings,chatMetadata:{...c.chatMetadata,[META]:{journal}}};
}
// All insertion paths stage a single reversible change before saving.
export function prepareInsert(c,id,until,version,power){
    const view=replay(c),item=view.cases.get(id),mail=item?.mail.at(-1);
    const state=stateIn(c.chat.findLast(m=>!m.is_user&&!m.is_system));
    if(view.version!==version||!activeFlags(c).every(Boolean)||!state||!countries.includes(item?.country)||
        !mail||describe(item,mail).locked||c.extensionSettings?.[settingsKey]?.enabled===false)return null;
    const temp=fork(c);
    if(until===null){
        if(mail.royal||!mail.body||mail.inserted||mail.filed||mail.readInRP)return null;
        append(temp,{kind:'insertRead',id,uid:mail.uid});
    }else{
        const stage=item.stages.find(h=>h.uid===until&&h.mailUid===mail.uid);
        if(!stage||stage.end<=item.through||power&&power.nation!==item.country)return null;
        append(temp,{kind:'insert',id,until,...(power&&stage.order?{power}:{})});
    }
    return {temp,view:replay(temp)};
}
export function prepareDefer(c,id,uid,version){
    const view=replay(c),item=view.cases.get(id),mail=item?.mail.at(-1);
    if(view.version!==version||mail?.uid!==uid||!mail||describe(item,mail).locked)return;
    const orders=item.stages.filter(h=>h.mailUid===uid&&h.end>item.through).map(h=>h.uid);
    if(!orders.length&&mail.deferred)return;
    const temp=fork(c);
    append(temp,{kind:'defer',id,uid,orders});
    return temp;
}
// The first element returned by /api/chats/get is the chat header. Stop reading
// as soon as its JSON object is complete, especially on long mobile chats.
async function storedHeader(response){
    if(!response.body?.getReader)return (await response.json())?.[0];
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let header='',depth=0,quoted=false,escaped=false;
    try{
        while(true){
            const {value,done}=await reader.read();
            if(done)throw Error('저장한 채팅 정보를 찾지 못했습니다.');
            const chunk=decoder.decode(value,{stream:true});
            let start=depth?0:-1;
            for(let i=0;i<chunk.length;i++){
                const ch=chunk[i];
                if(quoted){
                    if(escaped)escaped=false;
                    else if(ch==='\\')escaped=true;
                    else if(ch==='"')quoted=false;
                }else if(ch==='"')quoted=true;
                else if(ch==='{'){if(depth++===0)start=i}
                else if(ch==='}'&&--depth===0)return JSON.parse(header+chunk.slice(start,i+1));
            }
            if(start>=0)header+=chunk.slice(start);
        }
    }finally{reader.cancel().catch(()=>{})}
}
// SillyTavern 1.19.1 may resolve saveMetadata() with undefined even on HTTP
// failure. Verify the exact operation in the original chat, never the active tab
// after an await. Read only from the existing, same-origin SillyTavern server.
export async function persist(c){
    const db=getStore(c),index=db.journal.length-1;
    const target=JSON.stringify(db.journal[index]);
    const avatar_url=c.characters?.[c.characterId]?.avatar,file_name=c.getCurrentChatId?.();
    const saved=await c.saveMetadata();
    if(saved===true)return;
    if(saved===false||!avatar_url||!file_name||!target||!c.getRequestHeaders||c.groupId)
        throw Error('저장 결과를 확인할 수 없습니다.');
    const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),15000);
    try{
        const res=await fetch('/api/chats/get',{method:'POST',headers:c.getRequestHeaders(),
            cache:'no-store',signal:abort.signal,body:JSON.stringify({avatar_url,file_name})});
        if(!res.ok)throw Error('저장된 채팅을 읽을 수 없습니다.');
        const kept=(await storedHeader(res))?.chat_metadata?.[META],recorded=kept?.journal?.[index];
        if(!recorded||JSON.stringify(recorded)!==target)throw Error('저장 결과가 일치하지 않습니다.');
    }finally{clearTimeout(timeout)}
}
export async function changeInjection(c,edit){
    const temp=fork(c);
    if(!edit(temp))return false;
    await commit(c,temp);
    return true;
}
export async function commit(c,temp){
    const db=getStore(c),before=db.journal;
    if(committing.has(db)||temp.chat!==c.chat||getStore(temp).journal.at(-1)?.n!==(before.at(-1)?.n||0)+1)
        throw Error('기록이 바뀌었습니다. 현안을 다시 열어 주세요.');
    const next=getStore(temp).journal;
    c.chatMetadata[META]=db;
    committing.set(db,before);
    db.journal=next;
    const size=next.length;
    try{await persist(c)}
    catch{
        if(db.journal===next)db.journal=before.concat(next.slice(size));
        throw Error('서버 저장을 확인하지 못했습니다. 변경 전 기록을 유지했어요. 다시 시도해 주세요.');
    }finally{committing.delete(db)}
}

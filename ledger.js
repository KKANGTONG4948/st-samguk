// The journal is saved with this chat. Each change belongs to the selected message prefix.
// Replaying the visible prefix also restores the proper progress after a swipe or branch.
import {eventRoute,ordered,meetingTask,mailName,retiredKind,describe} from './flow.js';
import {markOf} from './people.js';
import {validState,controlZone,readState} from './affairs.js';
import {MEASURES,marked,recordText,storyText} from './power.js';
export const META = 'samguk_royal_030';
export const EVENTS = { WAR:'전쟁', DIPLOMACY:'외교', DOMESTIC:'내정', DEBATE:'설전', DUEL:'일기토', LETTER:'서신', COUNCIL:'군의', STRATEGY:'책략' };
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
export const control = /^[ \t]*[\[［][ \t]*(?:EVENT[ \t]*[:：][ \t]*(?:WAR|DIPLOMACY|DOMESTIC|DEBATE|DUEL|LETTER|COUNCIL|STRATEGY)|SGK[ \t]*[:：][ \t]*(?:MAIL|CASE|SEEN)[ \t]*[|｜][^\]］\r\n]{1,550})[ \t]*[\]］][ \t]*$/i;
function signal(line){
    if(!control.test(line))return '';
    const [kind,...parts]=line.slice(1,-1).split(/[|｜]/).map(v=>v.trim());
    const name=kind.replace(/[ \t]*[:：][ \t]*/,':').toUpperCase();
    if(name==='SGK:MAIL'&&/^new$/i.test(parts[0]))parts[0]='NEW';
    return '['+[name,...parts].join('|')+']';
}
export const block=/<state\s*>\s*◆era:[\s\S]*?<\/state\s*>/gi;
// The four offered actions are the player's menu, not something that happened.
export const choices=/<choices\s*>[\s\S]*?(?:<\/choices\s*>|$)/gi;
// The status window of one message: exactly one block, and a valid one. Otherwise nothing.
export function stateIn(m){
    const found=String(m?.mes||'').match(block)||[];
    return found.length===1&&String(m.mes).trimStart().startsWith(found[0])&&String(m.mes).split(/<\/?state\b/i).length===3&&validState(found[0])?found[0]:'';
}
export const clean=s=>String(s??'').replace(block,'').replace(choices,'').split(/\r?\n/).filter(l=>!control.test(l)).join('\n').trim();
export const activeFlags=c=>['samguk_event_contract','samguk_state_contract'].map(id=>String(c.chatMetadata?.script_injects?.[id]?.value||'').trim());
export const scope=c=>JSON.stringify([c.characterId,c.characters?.[c.characterId]?.avatar,c.groupId,c.getCurrentChatId(),c.name1,c.powerUserSettings?.persona_description,c.mainApi,...activeFlags(c)]);
// Each entry names everything up to one message. A swipe, an edit or a branch changes it.
// Hiding a message does not: a summary extension hides old ones, and the records must stay.
const START=[2166136261,32452843],STEP=[16777619,65599],BACK=[899433627,2390421439];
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
// Up to 0.6.1 the hidden flag was part of the name. A record of that time is found again when
// its name fits the same messages with some of them hidden or shown in another way: an older
// part as it was hidden then, and the rest as it was before.
const oldKey=hidden=>(m,at)=>JSON.stringify([m.send_date,!!m.is_user,!!hidden(m,at),m.swipe_id??0,m.mes]);
const now=m=>m.is_system,none=()=>false,all=()=>true;
const own=m=>m.is_system&&!m.extra?.lm_hidden&&!m.extra?.memoria_hidden;
const oldChain=chat=>['0',...walk(chat,oldKey(now)).slice(1).map(named)];
const solved=new Map();
// Every step of the name can be undone, so the rest is walked back once from the old name and
// compared with each older part on the way.
function shown(chat,op){
    if(op.at===0)return op.anchor==='0';
    const older=[now,all,none,(m,at)=>at>0].map(hidden=>walk(chat,oldKey(hidden)).map(named));
    const end=String(op.anchor).split('-').map(s=>parseInt(s,36)|0);
    if(end.length!==2)return false;
    return [now,own,none].some(hidden=>{
        const key=oldKey(hidden);
        let [a,b]=end;
        for(let at=chat.length;;at--){
            const name=at?named([a,b]):'';
            if(at?older.some(path=>path[at]===name):a===(START[0]|0)&&b===START[1])return true;
            if(!at)return false;
            const text=key(chat[at-1],at-1);
            for(let i=text.length-1;i>=0;i--){
                const n=text.charCodeAt(i);
                a=Math.imul(a,BACK[0])^n;b=Math.imul(b,BACK[1])^n;
            }
        }
    });
}
// Tells whether a record belongs to the messages on screen.
function matcher(chat,path=chain(chat)){
    let old;
    return op=>{
        if(op.mark)return path[op.at]===op.mark;
        if(!(op.at<=chat.length))return false;
        old??=oldChain(chat);
        if(old[op.at]===op.anchor)return true;
        const id=[op.at,op.anchor,path[op.at],old[op.at]].join();
        if(!solved.has(id))solved.set(id,shown(chat.slice(0,op.at),op));
        return solved.get(id);
    };
}
export const signature=c=>scope(c)+':'+c.chat.length+':'+chain(c.chat).at(-1);
export const getStore=c=>c.chatMetadata?.[META]??{journal:[]};
// Keep unverified edits out of RP prompt construction and inbox rendering.
const committing=new WeakMap();
export function append(c,op,at=c.chat.length){
    const db=c.chatMetadata[META]??={journal:[]};
    const n=(db.journal.at(-1)?.n||0)+1;
    const path=chain(c.chat),fits=matcher(c.chat,path);
    // Records of older versions get the steady name as well, while it is clear where they belong.
    if(db.journal.some(e=>!e.mark&&fits(e)))db.journal=db.journal.map(e=>!e.mark&&fits(e)?{...e,mark:path[e.at]}:e);
    // `anchor` is what 0.6.1 and earlier look for.
    const event={...op,n,at,anchor:oldChain(c.chat.slice(0,at)).at(-1),mark:path[at]};
    // Private notes created before 0.3.3 stay private unless the user registers them.
    if(op.kind==='proposal')event.registered=!op.letter.royal;
    if(op.kind==='scene'){
        // A scene has one canonical copy. Paragraph numbers are for RP receipts only.
        delete event.body;
    }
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
    return {id,title,due,event,phase:'결정 대기',summary:'',country:'',mail:[],steps:[],stages:[],order:null,foe:'',translations:new Map(),revision:0,through:0,world:null};
}
// The inbox can be ahead of RP time. Never use an unacknowledged report as current facts.
function advance(item,patch,order){
    if(!item)return;
    const old=item.world,summary=patch.summary??old?.summary??'';
    item.world={title:old?.title||patch.title,proposal:old?.proposal??false,phase:patch.phase,due:deadline(patch.due,old?.due),
        summary,country:patch.country||old?.country||item.country,order};
}
function registerProposal(item,order){
    if(item.world||item.through||item.mail[0]?.kind!=='제안')return;
    item.publicTitle='제안 · '+item.title;
    advance(item,{title:item.publicTitle,phase:item.phase,due:item.due,summary:item.summary},order);
    item.world.proposal=true;
    item.revision=order;
}
// Resolve one RP turn once, independently of tag order. A newer RP deadline
// must survive a delayed receipt for an older report.
function applyTurn(item,patch,op){
    const due=deadline(patch.due,op.letter?.id===item.id?op.letter.due:'');
    if(due){item.due=due;item.rpDueOrder=op.n}
    item.rpOrder=op.n;
    advance(item,{...patch,due},op.n);
}
// A settled matter leaves the letter box. Its records stay, for the day it is taken up again.
function retire(item){
    item.transferred=true;item.offset=item.through;
    // Resolution stops injection, not access to the final report.
}
// Stages written since the matter was last settled.
export const freshStages=item=>item.stages.filter(h=>h.start>=(item.offset||0));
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
    const skipped=new Set();
    for(const op of journal){
        if(op.kind==='discard'&&fits(op))for(const n of op.orders)skipped.add(n);
    }
    for(const op of journal){
        if(skipped.has(op.n)||!fits(op))continue;
        // A translation changes nothing that a running request relies on.
        if(op.kind!=='translation')version=op.n;
        if(op.kind==='response'){
            seen.add(op.at+'@'+path[op.at]);
            for(const ack of op.acks){
                const item=cases.get(ack.id);
                if(!item)continue;
                for(const step of item.steps){
                    if(!ack.ids.includes(step.id)||step.hide||step.done)continue;
                    step.done=true;
                    if(!item.world&&item.publicTitle)advance(item,{title:item.publicTitle,phase:'진행 중'},op.n);
                    if(step.result&&step.order>(item.closedThrough||0)&&(!item.lastReport||item.lastReport<step.order)){
                        item.lastReport=step.order;
                        const result=step.order<item.rpDueOrder?{...step.result,due:''}:step.result;
                        // A receipt advances the cursor. It cannot replace later RP facts,
                        // even when the original report had ended the matter.
                        if(!(item.rpOrder>step.order)){
                            advance(item,result,op.n);
                            if(item.world.proposal){item.world.title=result.title;item.world.proposal=false}
                        }
                    }
                }
            }
            for(const update of op.updates){
                const item=cases.get(update.id);
                if(item&&(item.world||item.through)){
                    applyTurn(item,{...update,title:item.publicTitle},op);
                    // A delayed receipt for old material cannot reopen an explicitly settled issue.
                    if(update.phase==='종결')item.closedThrough=op.n;
                    // Reopen under the original id. A negative uid cannot collide with real mail.
                    if((item.transferred||update.phase==='결정 대기'&&item.order&&item.mail.at(-1)?.uid===item.stages.find(h=>h.uid===item.order.uid)?.mailUid)&&update.phase!=='종결'){
                        item.transferred=false;
                        if(op.letter?.id!==item.id){
                            const link={uid:-op.n,id:item.id,at:op.at,kind:'현안',reopened:true,after:item.order,
                                title:item.world.title,event:item.event,due:item.due,body:update.summary};
                            item.mail.push(link);letters.push(link);
                        }
                    }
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
                // Only an actual later letter can unlock a fresh decision after an order went out.
                const prior=item.order;
                if(prior){
                    // An explicit new field wins. Generic events such as LETTER inherit the order.
                    m.type=eventRoute(m.event)||prior.type||eventRoute(item.event)||'domestic';
                    if(m.kind==='보고문')m.followType=m.type;
                    m.prior=prior;if(!oldPrivate(prior.form))m.previous=prior.body;
                }
                const update=op.updates?.find(p=>p.id===m.id),known=archivedMatter(item)?'':item.world?.summary;
                m.due=deadline(update?.due,m.due,item.world?.due);
                m.context={title:m.title,phase:update?.phase||'결정 대기',
                    summary:update?.summary||known||m.title,due:m.due};
            }
            if(m.event)item.event=m.event;
            if(op.letter.id&&item.transferred){item.transferred=false;item.offset=item.steps.length}
            // A reopened matter nobody spoke about gives way to the real letter.
            item.mail=item.mail.filter(entry=>!entry.reopened||item.stages.some(h=>h.mailUid===entry.uid));
            item.mail.push(m);letters.push(m);item.revision=op.n;
            if(m.kind==='제안'){
                if(op.country)item.country||=op.country;
                if(m.foe)item.foe=m.foe;
                if(m.royal)item.publicTitle=m.title;
                else if(op.registered)registerProposal(item,op.n);
            }else{
                item.publicTitle ||= m.title;
                // A matching CASE has already applied this letter's deadline.
                if(!op.updates?.some(p=>p.id===m.id)){
                    applyTurn(item,{title:item.publicTitle,phase:'결정 대기',due:m.due,summary:m.title},op);
                }
                if(op.letter.id&&item.world){
                    // A new decision and a receipt of older passages are independent.
                    // Keep the pending paragraphs until SEEN, even after a closed order.
                    item.world.title=item.publicTitle=item.title=m.title;
                    item.world.proposal=false;
                    item.phase=item.world.phase;
                    item.summary=item.world.summary;
                }
            }
        }
        const item=cases.get(op.id);
        if(item&&op.language&&!item.language)item.language=op.language;
        if(item&&op.kind==='translation')item.translations.set(op.uid,{target:op.target,values:op.values});
        if(op.kind==='registerProposal'&&item)registerProposal(item,op.n);
        if(op.kind==='read'&&item){
            const mail=item.mail.find(x=>x.uid===op.uid);
            if(!mail)continue;
            const original=mail.context?.title||mail.title;
            Object.assign(mail,op.data,{source:op.n,country:mail.country||item.country||op.data.country,due:mail.due||op.data.due,title:original||op.data.title});
            if(mail.context)mail.title=original;
            if(!item.country)item.country=mail.country;
            if(mail===item.mail.at(-1)){
                fillDetails(item,mail.due,op.n);
                if(!item.title||item.title===EVENTS[item.event])item.title=mail.title;
                if(item.world&&mail.legacy)item.world.title=item.title;
            }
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
                for(const m of waiting.letters)m.filed=false;
            }
            const file=stage=>{
                // Preserve historical sequence numbers for receipts, never re-inject archived material.
                const current=item.mail.find(x=>x.uid===stage.mailUid),o=stage.order;
                const archived=oldPrivate(current?.kind)||oldPrivate(o?.form);
                const add=(id,kind,name,body,inactive=archived)=>item.steps.push({id,seq:item.steps.length+1,kind,name,body,order:stage.uid,...(inactive?{inactive:true}:{})});
                const spoken=item.stages.some(h=>h.mailUid===stage.mailUid&&!h.order);
                stage.start=item.steps.length;stage.letters=[];
                item.stages.push(stage);
                // `full` is 1 from 0.6.0 and 2 from 0.7.0 on, where the king's opening is written for him.
                // Records written by 0.6.0 carry the letters and the decision as well. Older ones
                // were delivered without them, and their numbering must not move.
                if(stage.full)for(const m of item.mail){
                    if(m.body&&!m.filed&&!m.reopened&&(m.kind!=='제안'||m.royal&&o&&!spoken)){
                        add('m'+m.uid,'mail',[mailName(m,stage.country),m.author,m.due].filter(Boolean).join(' · '),m.body,oldPrivate(m.kind));
                        m.filed=true;stage.letters.push(m);
                    }
                    if(m===current)break;
                }
                // What the king decided may say more than the document lets its reader know.
                if(stage.full&&o&&!o.noDocument)add(stage.uid+'-d','decision','왕의 결정',o.decision);
                stage.beats.forEach((body,i)=>add(stage.uid+'-'+i,o?(o.noDocument?'decision':'order'):'talk',stage.full&&meetingTask(stage.task)?'군의':stage.name,body));
                stage.end=item.steps.length;
            };
            const stage={uid:op.n,name:op.name,body:op.beats.join('\n\n'),at:op.at,task:op.task,due:item.due,phase:item.phase,country:item.country,
                mailUid:op.mailUid??item.mail.at(-1)?.uid,beats:op.beats,speakers:op.speakers,identities:op.identities,named:op.named,royalLine:op.royalLine,order:op.order,full:op.full,talk:{}};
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
            if(order){
                const archived=oldPrivate(order.form)||oldPrivate(item.mail.find(m=>m.uid===stage.mailUid)?.kind);
                // The played-out debate or battle follows its document in the same queue.
                if(op.sim){
                    op.sim.beats.forEach((body,i)=>item.steps.push({id:op.n+'-'+i,seq:item.steps.length+1,body,order:op.n,
                        kind:i?'result':'sim',name:i?op.sim.name:op.sim.name.replace('결착','기록')}));
                    stage.end=item.steps.length;stage.sim=op.sim;
                }
                // The effect of a plan was settled together with this insertion, once. It follows its
                // document in the queue, and the main RP confirms it like any other record.
                if(op.power){
                    stage.power=op.power;
                    executions.push({n:op.n,at:op.at,id:item.id,uid:stage.uid,form:order.form,power:op.power,...(archived?{inactive:true}:{})});
                    const line=storyText(op.power);
                    if(line){
                        item.steps.push({id:op.n+'-p',seq:item.steps.length+1,kind:'power',name:'집행 확정 · 국력 반영',body:line,order:op.n,...(archived?{inactive:true}:{})});
                        stage.end=item.steps.length;
                    }
                }
                const summary=order.noDocument?(order.form==='응수타진'?'응수타진 · ':'일반 결정 · ')+order.general+' (새 명령 없음)':op.sim?.summary||ordered(order);
                advance(item,{title:item.publicTitle||item.title,phase:'진행 중',due:item.due,summary},op.n);
                if(item.world)item.world.proposal=false;
                if(!order.noDocument)item.order={...order,body:stage.body,uid:stage.uid,at:op.at,...(op.sim?{outcome:op.sim.summary}:{})};
                if(order.foe)item.foe=order.foe;
                Object.assign(item.steps.at(-1),{result:{title:item.publicTitle||item.title,country:item.country,phase:'진행 중',due:item.due,
                    ...(summary?{summary}:{})},type:order.type});
                item.phase='진행 중';item.summary=summary||item.summary;
            }else if(['domestic','diplomacy','war'].includes(stage.task)){
                // Before 0.6.0 an order was carried out on the spot and had no document of its own.
                item.order={form:'왕명',type:stage.task,to:'',toCountry:'',foe:'',decision:stage.royalLine||'',body:stage.body,uid:stage.uid,at:op.at};
            }
            item.through=stage.end;
            if(!item.publicTitle)item.publicTitle=item.title;
            if(!item.world&&item.mail[0]?.kind==='제안')advance(item,{title:item.publicTitle,phase:'진행 중'},op.n);
            if(item.world&&!item.world.country)item.world.country=stage.country;
            if(item.world&&!item.world.due)item.world.due=stage.due;
            item.revision=op.n;
            if(op.finish&&stage===item.stages.at(-1)){
                // The injection queue keeps only the RP passages and receipt ids.
                retire(item);
            }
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
        // Derive cleanup from this branch only. Never discard an unsent local stage.
        if(!item.transferred&&item.world?.phase==='종결'&&item.through>0&&
            item.through===item.steps.length&&item.steps.every(s=>s.done||s.hide===-1||s.inactive))retire(item);
        const steps=item.steps.filter(s=>s.seq<=item.through&&!s.done&&!s.hide&&!s.inactive);
        if(steps.length){
            // An old private follow-up must never rename a pending public record.
            const title=archivedMatter(item)?item.mail.findLast(m=>!oldPrivate(m.kind)&&!m.reopened)?.title:item.publicTitle||item.title;
            pending.push({id:item.id,title:title||'이전 현안',country:item.country,steps});
        }
    }
    // An execution is taken in once a status window of the new scale stands after it.
    const taken=new Map(),window=at=>{
        if(!taken.has(at))taken.set(at,chat.slice(at).some(m=>!m.is_user&&marked(stateIn(m))));
        return taken.get(at);
    };
    for(const x of executions)x.reflected=window(x.at);
    return {cases,letters:letters.filter(m=>!m.archived&&cases.get(m.id)?.mail.includes(m)),pending,trash,seen,version,executions};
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
export const natural=s=>typeof s==='string'&&s.trim().length>0&&s.length<=180&&!/[<>{}\[\]|\n\r]/.test(s);
export const validPatch=x=>x&&Number.isSafeInteger(x.id)&&STAGES.includes(x.phase)&&natural(x.summary)&&(!x.due||natural(x.due));
export function parseSignals(text,view,submitted=view){
    const zone=controlZone(text);
    const tags=zone.tail.filter(t=>t.startsWith('[SGK:')).map(l=>l.slice(5,-1).split('|').map(v=>v.trim()));
    const updates=[],acks=[];
    const offeredIds=v=>new Set([...unresolved(v).map(x=>x.id),...v.pending.map(g=>g.id)]);
    const given=offeredIds(submitted),live=offeredIds(view);
    const offered=id=>given.has(id)&&live.has(id)&&!archivedMatter(view.cases.get(id));
    let letter;
    if(zone.pair){
        const {event,id:ref,kind,title,due}=zone.pair,id=ref==='NEW'?0:Number(ref);
        if((!id||offered(id))&&(kind==='상소'||view.cases.get(id)?.order)&&natural(title)&&natural(due))letter={event,kind,title,due,id};
    }
    const keys=new Set();
    for(const [k,ref,x,y,z,...rest] of tags){
        const id=Number(ref),uniq=k+':'+ref;
        if(!/^[1-9]\d*$/.test(ref)||keys.has(uniq)||!offered(id))continue;
        if(k==='CASE'&&!rest.length&&z!==undefined){
            const update={id,phase:x,due:y==='-'?'':y,summary:z};
            if(validPatch(update)){updates.push(update);keys.add(uniq)}
        }
        if(k==='SEEN'&&y===undefined&&/^[1-9]\d*$/.test(x)){
            const sent=submitted.pending.find(g=>g.id===id)?.steps||[];
            const current=view.pending.find(g=>g.id===id)?.steps||[];
            // A number past the last passage means all of them. Ignoring it would send a settled matter again.
            if(!sent.some(s=>s.seq===Number(x)))continue;
            const ids=sent.filter(s=>s.seq<=Number(x)&&current.some(n=>n.id===s.id)).map(s=>s.id);
            if(ids.length){acks.push({id,ids});keys.add(uniq)}
        }
    }
    return {letter,updates,acks};
}
// Explicit repair of a missed follow-up on the last turn only. Never scan
// old messages or import an unrelated new incident when opening a chat.
export function missedFollowup(c,view=replay(c)){
    const m=c.chat.at(-1);
    if(!activeFlags(c).every(Boolean)||!stateIn(m)||!m?.mes||m.is_user||m.is_system||m.extra?.samgukCouncil||c.groupId)return null;
    const path=chain(c.chat),fits=matcher(c.chat,path);
    if(view.seen.has(c.chat.length+'@'+path.at(-1)))return null;
    const markedTurn=m.extra?.samgukEligible;
    if(markedTurn&&markedTurn!==path.at(-1))return null;
    const parsed=parseSignals(m.mes,view);
    if(parsed.letter&&!parsed.letter.id&&!m.extra?.samgukEligible)return null;
    if(!parsed.letter&&!parsed.updates.length&&!parsed.acks.length){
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
    if(!activeFlags(c).every(Boolean)||!stateIn(m)||!m||m.is_user||m.is_system||!m.mes||index!==c.chat.length-1)return;
    const view=replay(c);
    if(view.seen.has((index+1)+'@'+chain(c.chat).at(-1)))return;
    const op=parseSignals(m.mes,view,submitted);
    if(!op.letter&&!op.updates.length&&!op.acks.length)return;
    if(op.letter)op.letter.country=view.cases.get(op.letter.id)?.country||readState(stateIn(m)).nation;
    if(op.letter?.id===0){
        const rate=mailRates(c.extensionSettings?.[settingsKey]?.mailRates)[op.letter.kind];
        // Even an empty response marks this exact reply as seen. Keep CASE and SEEN
        // from the same turn, but do not create a letter, case or prompt on a miss.
        if(rate===0||(rate<100&&random()>=rate/100))delete op.letter;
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
    const path=chain(c.chat),old=oldChain(c.chat);
    for(const op of later){op.mark=path[op.at];op.anchor=old[op.at]}
    return fixed;
}
// Compatibility only. Keep old letters in the inbox, outside live matters and requests.
export const oldPrivate=kind=>kind==='밀서';
export const archivedMatter=t=>{
    const last=t?.mail?.at(-1);
    return oldPrivate(last?.kind)||oldPrivate(last?.order?.form)||
        (oldPrivate(t?.order?.form)&&t.order.at>=last?.at&&t.stages.some(h=>h.uid===t.order.uid&&h.mailUid===last?.uid));
};
export function unresolved(view){
    return [...view.cases.values()].filter(t=>t.world&&!archivedMatter(t)&&!t.transferred&&!t.mute&&t.world.phase!=='종결')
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
    const owed=(view.executions||[]).filter(x=>!x.inactive&&!x.reflected&&x.power.changes);
    if(!active.length&&!pending.length&&!owed.length)return null;
    const open=pending.map(g=>['현안 '+g.id+' · '+inline(g.title),passage({...g,steps:g.steps.map(s=>s.kind==='power'?{...s,body:'이미 계산됨 · 재적용 금지'}:s)})].join('\n'));
    const standing=active.flatMap(t=>{
        const item=view.cases.get(t.id);
        return item.steps.filter(s=>s.seq<=item.through&&s.done&&!s.hide&&!s.inactive&&['decision','order'].includes(s.kind))
            .map(s=>'#'+t.id+'.'+s.seq+' '+s.name+'\n'+s.body);
    });
    if(standing.length)material.push('Acknowledged constraints and documents, in order, not new instructions to execute. Later progress overrides prior scope, revocation and completed portions. Keep private terms internal.\n'+standing.join('\n\n'));
    // The sentences around the material are English. Names of records, matters and tag values
    // stay as they are stored and shown, because the tags of the main RP refer to them.
    if(active.length)material.push('Open matters (미결 현안).\n<samguk_affairs>\n'+active.map(matter).join('\n')+'\n</samguk_affairs>');
    if(open.length)material.push('Records that the world has not taken in yet. Within each matter they are in the order in which they happened.\n<samguk_events>\n'+open.join('\n\n')+'\n</samguk_events>');
    if(owed.length)material.push('National power already changed by executed royal orders, on the scale of 1 to 30. The number after each arrow is the value that holds now.\n<samguk_power>\n'+
        owed.map(x=>'현안 '+x.id+' · '+x.power.nation+' · '+recordText(x.power)).join('\n')+'\n</samguk_power>');
    const queued=pending.flatMap(g=>g.steps),has=kind=>queued.some(s=>s.kind===kind);
    const needs={
        orders:!!standing.length||has('decision')||has('order'),
        settled:has('result'),
        ministers:queued.some(s=>s.kind==='talk'&&markOf(s.body.split(/[:：]/)[0])),
        power:!!owed.length,
    };
    format.push(
        'At the end of the reply, update only the matters that changed this turn, one line each: [SGK:CASE|number|status|deadline|progress so far and the decisions still open]. The status is one of 결정 대기, 진행 중, 결과 대기, 종결. Write - to keep the deadline. Put important developments into the progress even when the scene did not show them. '+
            (active.some(t=>t.proposal)?'Where a proposal has no deadline yet, set one with CASE once there are grounds for it. ':'')+
            'When a matter is over, mark it [SGK:CASE|number|종결|-|result]. When you change the deadline of a matter, write the same deadline in CASE and in MAIL. Do not use square brackets or vertical bars inside a tag value.',
        'A follow-up letter carries the number of its matter in MAIL instead of NEW. Use only 상소 for memorials and 보고문 for reports on prior orders. 교지 and 공표문 are issued by the king and never received as MAIL.');
    if(owed.length)format.push('Only if a NEW independent change this turn returns a modified score to an earlier value, append Δcountry.stat=value inside the relevant CASE progress field, with the exact state key and Korean stat name, e.g. Δ百濟.병참력=20. Otherwise copy the settled value.');
    if(pending.length)format.push('For each matter, tell the last number among the provided records that the world has taken in so far, in one line: [SGK:SEEN|matter number|number]. Count records that were taken into the world without being shown in the scene as well. When everything up to #12.3 is taken in, write [SGK:SEEN|12|3]. Write it on a line of its own, apart from CASE, also when the matter is closed. Leave it out while no record has been taken in yet.');
    const join=list=>list.join('\n\n').replaceAll('{{','{\u200b{');
    return {material:join(material),needs,format:join(format)};
}

// Simulate the transaction against the exact visible branch before changing metadata.
function fork(c){
    const journal=getStore(c).journal.slice();
    return {chat:c.chat,extensionSettings:c.extensionSettings,chatMetadata:{...c.chatMetadata,[META]:{journal}}};
}
// `power` is the settled effect of the plan this document carries out. It is written into the
// same record as the insertion, so the two can never be saved apart or twice.
export function prepareInsert(c,id,until,version,sim,power){
    const temp=fork(c),view=replay(c),item=view.cases.get(id);
    const stage=item?.stages.find(h=>h.uid===until);
    const mail=item?.mail.find(m=>m.uid===stage?.mailUid);
    const current=stateIn(c.chat.findLast(m=>!m.is_user&&!m.is_system));
    if(!activeFlags(c).every(Boolean)||!current||readState(current).nation!==item?.country||item.world?.phase==='종결')return null;
    if(view.version!==version||!stage||item.transferred||stage.end<=item.through||
        retiredKind(stage.order?.form)||(mail&&describe(item,mail).archived))return null;
    const finish=stage===item.stages.at(-1)&&item.world?.phase==='종결';
    append(temp,{kind:'insert',id,until,finish,...(sim?{sim}:{}),...(power&&stage.order?{power}:{})});
    return {temp,view:replay(temp),finish};
}
export function prepareDiscard(c,id,version){
    const temp=fork(c),view=replay(c),item=view.cases.get(id);
    if(view.version!==version||!item||item.through>(item.offset||0)||!freshStages(item).length)return;
    const orders=freshStages(item).filter(s=>{
        const m=item.mail.find(m=>m.uid===s.mailUid);
        return !retiredKind(s.order?.form)&&!(m&&describe(item,m).archived);
    }).map(s=>s.uid);
    if(!orders.length)return;
    const op=append(temp,{kind:'discard',id,orders});
    const db=getStore(temp),owner=uid=>parseInt(String(uid).replace(/^\D+/,''),10);
    db.journal=db.journal.filter(e=>e.at!==op.at||e.mark!==op.mark||
        !(orders.includes(e.n)||(['translation','forecast'].includes(e.kind)&&e.id===id&&orders.includes(owner(e.uid)))));
    return temp;
}
// One debate or battle can be under way in a chat. Every round overwrites the same slot,
// so the journal never carries the rounds that were played.
export const getSim=c=>getStore(c).sim||null;
export function setSim(c,sim){
    const db=getStore(c);
    if(sim)db.sim=sim;else delete db.sim;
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
    const target=JSON.stringify(db.journal[index]),sim=JSON.stringify(db.sim);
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
        if(!recorded||JSON.stringify(recorded)!==target||JSON.stringify(kept.sim)!==sim)throw Error('저장 결과가 일치하지 않습니다.');
    }finally{clearTimeout(timeout)}
}
export async function changeInjection(c,edit){
    const temp=fork(c);
    if(!edit(temp))return false;
    await commit(c,temp);
    return true;
}
export async function commit(c,temp){
    const db=getStore(c),before=db.journal,playing=getSim(c);
    if(committing.has(db)||temp.chat!==c.chat||getStore(temp).journal.at(-1)?.n!==(before.at(-1)?.n||0)+1)
        throw Error('기록이 바뀌었습니다. 현안을 다시 열어 주세요.');
    const next=getStore(temp).journal;
    c.chatMetadata[META]=db;
    committing.set(db,before);
    db.journal=next;setSim(c,getSim(temp));
    const size=next.length;
    try{await persist(c)}
    catch{
        if(db.journal===next)db.journal=before.concat(next.slice(size));
        setSim(c,playing);
        throw Error('서버 저장을 확인하지 못했습니다. 변경 전 기록을 유지했어요. 다시 시도해 주세요.');
    }finally{committing.delete(db)}
}


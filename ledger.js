// The journal is saved with this chat. Each change belongs to the selected message prefix.
// Replaying the visible prefix also restores the proper progress after a swipe or branch.
import {meetingTask,mailName,describe} from './flow.js';
import {countries,validState,controlZone,protocolText} from './affairs.js';
import {storyText} from './power.js';
export const META = 'samguk_royal_1';
// Only accepted protocol values may start a new letter.
export const NOTICE = {상소:'상소가 도착하였습니다.', 보고문:'보고문이 올라왔습니다.'};
export const settingsKey='samgukRoyalSettings';
// Only a new matter is drawn. A report answers an order, so it always arrives.
export function mailRates(input){
    return Object.fromEntries(['상소'].map(kind=>{
        const n=input?.[kind];
        return [kind,Number.isInteger(n)&&n>=0&&n<=100?n:100];
    }));
}
// Normalize protocol punctuation only. Preserve casing, spacing and punctuation of RP prose.
export const control = /^[ \t]*[\[［][ \t]*(?:EVENT[ \t]*[:：][ \t]*(?:WAR|DIPLOMACY|DOMESTIC|STRATEGY)|SGK[ \t]*[:：][ \t]*(?:MAIL|BRIEF|CASE|SEEN|RP|READ)[ \t]*[|｜][^\]］\r\n]+)[ \t]*[\]］][ \t]*$/i;
export const block=/<state\s*>\s*◆era:[\s\S]*?<\/state\s*>/gi;
// The four offered actions are the player's menu, not something that happened.
export const choices=/<choices\s*>[\s\S]*?(?:<\/choices\s*>|$)/gi;
// The status window of one message: exactly one block, and a valid one. Otherwise nothing.
export function stateIn(m){
    const source=protocolText(m?.mes),found=source.match(block)||[];
    if(found.length!==1||String(m.mes).split(/<\/?state\b/i).length!==3||!validState(found[0]))return '';
    const lead=source.slice(0,source.indexOf(found[0])).trim();
    return !lead||/^[^<>\r\n]{1,140}$/.test(lead)?found[0]:'';
}
export const clean=s=>protocolText(s).replace(block,'').replace(/<sgview\s*>[\s\S]*?<\/sgview\s*>/gi,'').replace(choices,'').split(/\r?\n/).filter(l=>!control.test(l)).join('\n').trim();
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
    return {id,title,due,event,country:'',mail:[],steps:[],stages:[],translations:new Map(),through:0,closed:false};
}
// The last successful insertion is immutable. Only the remaining draft can be abandoned.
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
    item.steps.push({id:'m'+m.uid,seq:item.steps.length+1,kind:'mail',beat:'mail-'+m.uid,
        name:[mailName(m),m.author,m.due].filter(Boolean).join(' · '),body:m.body,order:m.uid});
    m.filed=true;
}
function sealInsertion(item,through,packet){
    for(let i=item.through;i<through;i++)item.steps[i].packet=packet;
    item.through=through;
}
function markRead(m){
    m.inserted=true;m.deferred=false;
}
// Use only the header before the current branch cutoff. This is an output
// template for the model. It is never written to a chat or used as current power.
function statusForm(chat){
    for(let i=chat.length-1;i>=0;i--){
        const m=chat[i];
        if(m.is_user||m.is_system)continue;
        const state=stateIn(m);
        if(!state)continue;
        const source=protocolText(m.mes);
        const display=source.slice(source.indexOf(state)+state.length).trimStart()
            .match(/^<sgview>\s*((?:◇[^<>{}\r\n]{1,160}\r?\n){7})\s*<\/sgview>/)?.[0];
        return display?state+'\n'+display:state;
    }
    return '';
}
// Historical requests stop at both the message boundary and the saved operation.
// Several actions can share a chat message, including an execution after a draft.
export function replay(c,limit=c.chat.length,throughOp=Infinity){
    const chat=c.chat.slice(0,limit),path=chain(chat),fits=matcher(chat,path), cases=new Map(),letters=[],trash=new Map(),seen=new Set(),executions=[];
    const db=getStore(c),entries=committing.get(db)||db.journal,journal=throughOp===Infinity?entries:entries.filter(e=>e.n<=throughOp);
    let version=0;
    for(const op of journal){
        if(!fits(op))continue;
        // A translation changes nothing that a running request relies on.
        if(op.kind!=='translation')version=op.n;
        if(op.kind==='response'){
            seen.add(op.at+'@'+path[op.at]);
            for(const ack of op.acks||[]){
                const item=cases.get(ack.id);
                if(item)for(const step of item.steps)if(ack.ids.includes(step.id)&&!step.hide)step.done=true;
            }
        }
        if(op.letter){
            // Each delivery starts an independent draft. Keep the operation number
            // solely for local identity, branch isolation and SEEN receipts.
            const m={...op.letter,uid:op.n,at:op.at,id:op.n};
            m.due=deadline(m.due);
            const item=issue(m.id,m.title,m.due,m.event);
            item.country=m.country||op.country||'';
            item.mail.push(m);letters.push(m);cases.set(m.id,item);
        }
        const item=cases.get(op.id);
        if(item&&op.language&&!item.language)item.language=op.language;
        if(item&&op.kind==='translation')item.translations.set(op.uid,{target:op.target,values:op.values,...(op.dueSource?{dueSource:op.dueSource}:{})});
        if(op.kind==='defer'&&item){
            const m=item.mail.find(x=>x.uid===op.uid);
            if(m)m.deferred=true;
        }
        if(op.kind==='read'&&item){
            const mail=item.mail.find(x=>x.uid===op.uid);
            if(!mail||mail.body)continue;
            Object.assign(mail,op.data,{source:op.n,country:mail.country||item.country||op.data.country,due:mail.due||op.data.due,title:mail.title||op.data.title});
            item.country ||= mail.country;
            item.due ||= deadline(mail.due);
            mail.deferred=false;
        }
        if(op.kind==='insertRead'&&item){
            const m=item.mail.at(-1);
            if(m.uid!==op.uid||!m.body||m.inserted||m.filed)continue;
            fileMail(item,m);markRead(m);sealInsertion(item,item.steps.length,op.n);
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
                const add=(id,kind,name,body,beat=stage.uid)=>item.steps.push({id,seq:item.steps.length+1,kind,name,body,order:stage.uid,beat});
                stage.start=item.steps.length;
                item.stages.push(stage);
                if(current?.body&&!current.filed){
                    if(!current.royal){fileMail(item,current);stage.filedMail=current}
                    else if(o&&!item.stages.some(h=>h.mailUid===current.uid&&!h.order)){
                        fileMail(item,current);stage.filedMail=current;
                    }
                }
                if(o&&!o.noDocument)add(stage.uid+'-d','decision','왕의 결정',o.decision);
                // A memorial and its opening question belong together. Later words of the
                // sovereign, including direct proposals, precede the ministers' next exchange.
                stage.beats.forEach((body,i)=>{
                    const royal=i===0 && stage.royalLine && !o;
                    const beat=royal ? (stage.task==='open'&&!current?.royal?'mail-'+stage.mailUid:'voice-'+stage.uid) : stage.uid;
                    add(stage.uid+'-'+i,o?(o.noDocument?'decision':'order'):'talk',
                        royal?'왕의 발언':meetingTask(stage.task)?'군의':stage.name,body,beat);
                });
                stage.end=item.steps.length;
            };
            const stage={uid:op.n,name:op.name,body:op.beats.join('\n\n'),at:op.at,task:op.task,due:item.due,country:item.country,
                mailUid:op.mailUid,beats:op.beats,speakers:op.speakers,identities:op.identities,named:op.named,royalLine:op.royalLine,fromDraft:op.fromDraft,order:op.order,talk:{}};
            file(stage);
            if(op.order){
                const mail=item.mail.find(x=>x.uid===op.mailUid);
                if(mail?.royal)mail.order=op.order;
            }else if(waiting)file(waiting);
        }
        if(op.kind==='insert'&&item){
            const stage=item.stages.find(h=>h.uid===op.until);
            if(!stage||stage.end<=item.through)continue;
            const {order}=stage;
            const source=item.mail.find(m=>m.uid===stage.mailUid);
            if(source)markRead(source);
            if(order){
                if(op.power){
                    stage.power=op.power;
                    const line=storyText(op.power);
                    if(line){
                        item.steps.push({id:op.n+'-p',seq:item.steps.length+1,kind:'power',name:'왕명 선포 또는 시행 시 국력 증감',body:line,order:op.n,beat:stage.uid});
                        stage.end=item.steps.length;
                        executions.push({n:op.n,at:op.at,id:item.id,uid:stage.uid,form:order.form,power:op.power,step:item.steps.at(-1)});
                    }
                }
            }
            sealInsertion(item,stage.end,op.n);
        }
        if(item&&(op.kind==='dismiss'||op.finish||op.kind==='insert'&&item.stages.some(h=>h.uid===op.until&&h.order))){
            discardDraft(item);
            item.closed=true;
        }
        if(op.kind==='hide'&&item){
            const steps=item.steps.filter(s=>op.ids.includes(s.id)&&!s.done&&!s.hide);
            if(!steps.length)continue;
            steps.forEach(s=>s.hide=op.n);
            trash.set(op.n,{uid:op.n,id:item.id,title:item.title,steps});
        }
        if(op.kind==='restore'||op.kind==='purge'){
            const removed=trash.get(op.uid);if(!removed)continue;
                for(const s of removed.steps){if(op.kind==='restore')delete s.hide;else s.hide=-1}
            trash.delete(op.uid);
        }
    }
    const pending=[];
    for(const item of cases.values()){
        const steps=item.steps.filter(s=>s.seq<=item.through&&!s.done&&!s.hide);
        if(steps.length)pending.push({id:item.id,title:item.title,country:item.country,steps});
    }
    // A missing header cannot update the journal. A later valid reply may
    // explicitly reconfirm a contiguous run of receipts on this chat branch.
    if(pending.length&&activeFlags(c).every(Boolean)){
        for(const g of pending){
            const packet=g.steps[0].packet;
            const insertion=journal.find(e=>e.n===packet);
            if(!insertion||!fits(insertion))continue;
            let start=chat.length;
            while(start>insertion.at){
                const m=chat[start-1];
                if(m.is_user||m.is_system||!m.mes||stateIn(m))break;
                start--;
            }
            let n=0;
            for(const m of chat.slice(start)){
                const marks=controlZone(m.mes).tail.filter(t=>t.startsWith('[SGK:SEEN|'));
                if(marks.length!==1)break;
                const mark=marks[0].match(/^\[SGK:SEEN\|([1-9]\d*)\|([1-9]\d*)\]$/);
                if(!mark||Number(mark[1])!==g.id)break;
                const part=receiptSpan(g,n),last=part.find(t=>t.seq===Number(mark[2]));
                const next=last?.packet===packet?part.indexOf(last)+1:0;
                if(next<=n)break;
                n=next;
            }
            if(n)g.recheck=n;
        }
    }
    // A new status window alone says nothing about whether a decree was proclaimed.
    for(const x of executions)x.reflected=!!x.step.done;
    const header=pending.length&&activeFlags(c).every(Boolean)?statusForm(chat):'';
    return {cases,letters:letters.filter(m=>!cases.get(m.id).closed),pending,trash,seen,version,executions,header};
}
export function stageInjection(c,kind,ref){
    const view=replay(c);
    if(kind==='hide'){
        const group=view.pending.find(g=>g.id===ref.id);
        if(!group||group.steps.map(s=>s.id).join()!==ref.steps.map(s=>s.id).join())return false;
        append(c,{kind,id:group.id,ids:group.steps.map(s=>s.id)});
    }else{
        if(!['restore','purge'].includes(kind)||!view.trash.has(ref.uid))return false;
        append(c,{kind,uid:ref.uid});
    }
    return true;
}
// Validate progress receipts after a reply only. Never use receipts to select a stage
// for the model or to rewrite the RP text.
function receiptSpan(group,n=0){
    const steps=group?.steps||[];
    let end=n;
    while(end<steps.length&&steps[end].beat===steps[n].beat&&(!n||steps[end].packet===steps[0].packet))end++;
    return steps.slice(0,end);
}
export function parseSignals(text,view,submitted=view){
    const zone=controlZone(text),acks=[];
    const receipt=zone.tail.filter(t=>t.startsWith('[SGK:SEEN|'));
    const m=receipt.length===1&&receipt[0].match(/^\[SGK:SEEN\|([1-9]\d*)\|([1-9]\d*)\]$/);
    if(m){
        const id=Number(m[1]),group=submitted.pending.find(g=>g.id===id);
        const sent=receiptSpan(group,group?.recheck);
        const current=view.pending.find(g=>g.id===id)?.steps||[];
        const last=sent.findIndex(s=>s.seq===Number(m[2]));
        const span=sent.slice(0,last+1);
        if(span.length&&span.length>=(group?.recheck||0)&&
            span.every((s,i)=>s.id===current[i]?.id&&s.packet===current[i]?.packet))
            acks.push({id,ids:span.map(s=>s.id)});
    }
    return {letter:zone.pair?{...zone.pair,id:0}:undefined,acks};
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
    if(parsed.letter&&!m.extra?.samgukEligible)return null;
    if(!parsed.letter&&!parsed.acks.length)return null;
    if(getStore(c).journal.some(op=>op.at===c.chat.length&&fits(op)))return null;
    return parsed.letter?.title||'경과 반영 확인';
}
export function receive(c,index,submitted,{random=Math.random}={}){
    const m=c.chat[index];
    if(c.extensionSettings?.[settingsKey]?.enabled===false||!activeFlags(c).every(Boolean)||!stateIn(m)||!m||m.is_user||m.is_system||!m.mes||index!==c.chat.length-1)return;
    const view=replay(c);
    if(view.seen.has((index+1)+'@'+chain(c.chat).at(-1)))return;
    const op=parseSignals(m.mes,view,submitted);
    if(!op.letter&&!op.acks.length)return;
    if(op.letter?.kind==='상소'){
        const rate=mailRates(c.extensionSettings?.[settingsKey]?.mailRates)[op.letter.kind];
        if(rate===0||(rate<100&&random()>=rate/100)){
            // Keep the response marker. Never reroll an arrival on a redraw.
            delete op.letter;
        }
    }
    return append(c,{kind:'response',...op});
}
export const passage=g=>g.steps.map(s=>'#'+g.id+'.'+s.seq+' '+s.name+'\n'+s.body).join('\n\n');
// What the main RP has to know, without the prompts around it. `needs` names the prompts
// that only matter for such records. The tag rules belong to the parser above.
// Only the prompt copy is escaped. A quotation cannot end its own stage.
const asRecord=s=>String(s??'').replaceAll('<','＜').replaceAll('>','＞');
function stageBlocks(group,item){
    const activePackets=new Set(group.steps.map(s=>s.packet));
    const blocks=[];
    for(const s of item.steps){
        if(s.seq>item.through||s.hide||!activePackets.has(s.packet))continue;
        if(!blocks.length||blocks.at(-1).beat!==s.beat){
            blocks.push({beat:s.beat,seq:s.seq,lines:[]});
        }
        blocks.at(-1).lines.push('#'+group.id+'.'+s.seq+' '+asRecord(s.name)+'\n'+asRecord(s.body));
    }
    return blocks.map(b=>'<stage id="'+group.id+'.'+b.seq+'">\n'+b.lines.join('\n\n')+'\n</stage>').join('\n\n');
}
const inline=t=>String(t||'').replace(/\s+/g,' ').replaceAll('<','＜').replaceAll('>','＞').trim();
export function worldParts(view){
    const {pending}=view,material=[],format=[];
    if(!pending.length)return null;
    // All stage boundaries are present together. The model finds the first unfinished
    // scene from the chat history. No per-turn range, role switch or extra generation.
    const open=pending.map(g=>'현안 '+g.id+' · '+g.country+' · '+asRecord(inline(g.title))+'\n'+stageBlocks(g,view.cases.get(g.id)));
    material.push('<samguk_events>\n'+open.join('\n\n')+'\n</samguk_events>');
    const queued=pending.flatMap(g=>g.steps),has=kind=>queued.some(s=>s.kind===kind);
    const needs={orders:has('decision')||has('order')||has('power'),power:has('power')};
    format.push(
        'Enclose all control lines together in one HTML comment after the narrative, before choices. Keep each on its own line.',
        'Each #record.step belongs to an inserted passage. After narrating a stage, append [SGK:SEEN|record|last consecutive step number] once. Use the last line actually covered, not the stage ID. An outline is not prior narration. Omit SEEN while paused. Never put a record number in MAIL.');
        for(const g of pending)if(g.recheck){
        format.push('For record '+g.id+', verify the previous replies through #'+g.id+'.'+g.steps[g.recheck-1].seq+' against actual narration. If confirmed, repeat [SGK:SEEN|'+g.id+'|'+g.steps[g.recheck-1].seq+'] or use the higher step if advancing this turn. Do not replay them. If a command was already proclaimed after the last valid status, include its missing delta once in the restored status. Never repeat a delta already reflected.');
    }
    format.push('OUTPUT ORDER for every new RP message, including an empty player turn within the same scene: comment-wrapped <state>, visible <sgview>, narrative, one separate comment with all controls if present, then any required choices. Never start directly with prose.');
    if(view.header)format.push('Begin your reply with the following mandatory header. This is the last valid baseline. Reproduce every line, updating the date, time, place, role and scores as required now. Score order: 정치적 결속,행정력,학술력 | 생산력,민생,재정력 | 전력,병참력,지휘력 | 신뢰도,외교망,교섭력. Include a localized <sgview> immediately after the state comment closes.\n\n'+view.header.replace(/^<state>[\s\S]*?<\/state>/,state=>'<!--\n'+state+'\n-->'));
    const join=list=>list.join('\n\n').replaceAll('{{','{\u200b{');
    return {material:join(material),needs,format:join(format)};
}

// Simulate the transaction against the exact visible branch before changing metadata.
function fork(c){
    const journal=getStore(c).journal.slice();
    return {chat:c.chat,extensionSettings:c.extensionSettings,chatMetadata:{...c.chatMetadata,[META]:{journal}}};
}
// All insertion paths stage a single reversible change before saving.
export function prepareInsert(c,id,until,version,power,finish=false){
    const view=replay(c),item=view.cases.get(id),mail=item?.mail.at(-1);
    const state=stateIn(c.chat.findLast(m=>!m.is_user&&!m.is_system));
    if(view.version!==version||!activeFlags(c).every(Boolean)||!state||!countries.includes(item?.country)||
        !mail||describe(item,mail).locked||c.extensionSettings?.[settingsKey]?.enabled===false)return null;
    const temp=fork(c);
    if(until===null){
        if(!mail.body||mail.inserted||mail.filed)return null;
        append(temp,{kind:'insertRead',id,uid:mail.uid,finish});
    }else{
        const stage=item.stages.find(h=>h.uid===until&&h.mailUid===mail.uid);
        if(!stage||stage.end<=item.through||power&&power.nation!==item.country)return null;
        if(finish&&stage!==item.stages.at(-1))return null;
        append(temp,{kind:'insert',id,until,finish:finish||!!stage.order,...(power&&stage.order?{power}:{})});
    }
    return {temp,view:replay(temp)};
}
export function prepareDefer(c,id,uid,version){
    const view=replay(c),item=view.cases.get(id),mail=item?.mail.at(-1);
    if(view.version!==version||!mail||mail.uid!==uid||mail.body||mail.deferred||mail.inserted||item.closed||item.stages.length)return;
    const temp=fork(c);
    append(temp,{kind:'defer',id,uid});
    return temp;
}
// Explicitly ending a session never means "defer". Teardown on an interrupted
// session does not call this path. Only compact drafts local to this branch.
export function prepareDismiss(c,id,uid,version){
    const view=replay(c),item=view.cases.get(id);
    if(view.version!==version||!item||item.closed||item.mail[0]?.uid!==uid)return;
    const temp=fork(c),end=append(temp,{kind:'dismiss',id,uid});
    const keep=new Set(item.stages.filter(h=>h.end<=item.through).map(h=>h.uid));
    const journal=getStore(temp).journal;
    if(item.through)keep.add(item.mail[0].source);
    getStore(temp).journal=journal.flatMap(op=>{
        if(op===end||op.at!==end.at||op.mark!==end.mark)return [op];
        if(!item.through&&op.n===uid){
            // A consumed response still suppresses duplicate notices and may
            // acknowledge a different insertion in this very message.
            if(op.kind==='response'){
                const {letter,...receipt}=op;
                return [receipt];
            }
            return [];
        }
        if(op.id!==id)return [op];
        if(op.kind==='translation'&&!keep.has(op.uid))return [];
        if(op.kind==='read'&&!item.through||op.kind==='scene'&&!keep.has(op.n)||op.kind==='forecast'||op.kind==='defer')return [];
        return [op];
    });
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
export async function persist(c,draft){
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
        if(draft&&JSON.stringify(kept?.drafts?.[draft.key])!==draft.json)throw Error('초안 저장을 확인하지 못했습니다.');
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
    const size=next.length,last=next.at(-1),previous=db.drafts;
    if(previous&&(last.kind==='dismiss'||last.finish)){
        const path=chain(c.chat);
        // Clean up only this branch's closed case. Never clear a sibling swipe.
        db.drafts=Object.fromEntries(Object.entries(previous).filter(([,d])=>d.id!==last.id||path[d.at]!==d.mark));
    }
    try{await persist(c)}
    catch{
        if(previous)db.drafts=previous;
        if(db.journal===next)db.journal=before.concat(next.slice(size));
        throw Error('서버 저장을 확인하지 못했습니다. 변경 전 기록을 유지했어요. 다시 시도해 주세요.');
    }finally{committing.delete(db)}
}

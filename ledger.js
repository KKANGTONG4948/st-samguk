// The journal is saved with this chat. Each change belongs to the selected message prefix.
// Replaying the visible prefix also restores the proper progress after a swipe or branch.
export const META = 'samguk_royal_030';
export const EVENTS = { WAR:'전쟁', DIPLOMACY:'외교', DOMESTIC:'내정', DEBATE:'설전', DUEL:'일기토', LETTER:'서신', COUNCIL:'군의', STRATEGY:'책략' };
export const NOTICE = {상소:'상소가 올라왔습니다.', 국서:'국서가 도착했습니다.', 밀서:'밀서가 도착했습니다.', 교지:'교지가 내려졌습니다.'};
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
export const clean=s=>String(s??'').replace(block,'').split(/\r?\n/).filter(l=>!control.test(l)).join('\n').trim();
export const activeFlags=c=>['samguk_event_contract','samguk_state_contract'].map(id=>String(c.chatMetadata?.script_injects?.[id]?.value||'').trim());
export const scope=c=>JSON.stringify([c.characterId,c.characters?.[c.characterId]?.avatar,c.groupId,c.getCurrentChatId(),c.name1,c.powerUserSettings?.persona_description,c.mainApi,...activeFlags(c)]);
export function chain(chat){
    const out=['0'];
    let a=2166136261,b=32452843;
    for(const m of chat){
        const key=JSON.stringify([m.send_date,!!m.is_user,!!m.is_system,m.swipe_id??0,m.mes]);
        for(let i=0;i<key.length;i++){
            const n=key.charCodeAt(i);
            a=Math.imul(a^n,16777619); b=Math.imul(b^n,65599);
        }
        out.push((a>>>0).toString(36)+'-'+(b>>>0).toString(36));
    }
    return out;
}
export const signature=c=>scope(c)+':'+c.chat.length+':'+chain(c.chat).at(-1);
export const getStore=c=>c.chatMetadata?.[META]??{journal:[]};
export function append(c,op,at=c.chat.length){
    const db=c.chatMetadata[META]??={journal:[]};
    const n=db.journal.length+1;
    const event={...op,n,at,anchor:chain(c.chat.slice(0,at)).at(-1)};
    db.journal.push(event);
    return event;
}
const routes={domestic:'내정',diplomacy:'외교',war:'전쟁'};
function issue(id,title,due,event){
    return {id,title,due,event,phase:'결정 대기',summary:'',country:'',mail:[],history:[],steps:[],revision:0,through:0,world:null};
}
// The inbox can be ahead of RP time. Never use an unacknowledged report as current facts.
function advance(item,patch,order){
    if(!item)return;
    const old=item.world;
    item.world={title:old?.title||patch.title,phase:patch.phase,due:patch.due||old?.due||'',
        summary:patch.summary||'',country:patch.country||old?.country||item.country,order};
}
export function replay(c,limit=c.chat.length){
    const path=chain(c.chat.slice(0,limit)), cases=new Map(),letters=[],trash=new Map(),seen=new Set();
    const live=[];
    for(const op of getStore(c).journal){
        if(path[op.at]!==op.anchor)continue;
        live.push(op.n);
        if(op.kind==='response'){
            seen.add(op.at+'@'+op.anchor);
            for(const ack of op.acks){
                const item=cases.get(ack.id);
                if(!item)continue;
                for(const step of item.steps){
                    if(!ack.ids.includes(step.id)||step.hide||step.done)continue;
                    step.done=true;
                    if(!item.world&&item.publicTitle)advance(item,{title:item.publicTitle,phase:'진행 중'},op.n);
                    if(step.result&&step.order>(item.closedThrough||0)&&(!item.lastReport||item.lastReport<step.order)){
                        item.lastReport=step.order;
                        advance(item,step.result,op.n);
                        for(const patch of step.related||[]){
                            const other=cases.get(patch.id);
                            if(other?.world&&other!==item&&other.world.order<=step.order)advance(other,patch,op.n);
                        }
                    }
                }
            }
            for(const update of op.updates){
                const item=cases.get(update.id);
                if(item&&(item.world||item.through)){
                    advance(item,{...update,title:item.publicTitle},op.n);
                    // A delayed receipt for old material cannot reopen an explicitly settled issue.
                    if(update.phase==='종결')item.closedThrough=op.n;
                    if(!item.steps.some(s=>s.seq<=item.through&&!s.done&&!s.hide)){
                        item.phase=update.phase;item.summary=update.summary;
                        if(update.due)item.due=update.due;
                    }
                    item.history.push({name:'본 RP',body:update.summary,at:op.at});
                    item.revision=op.n;
                }
            }
        }
        if(op.letter){
            const m={...op.letter,uid:op.n,at:op.at,id:op.letter.id||op.n};
            if(!op.letter.id)cases.set(m.id,issue(m.id,m.title,m.due,m.event));
            const item=cases.get(m.id);if(!item)continue;
            if(m.due)item.due=m.due;
            if(m.event)item.event=m.event;
            item.mail.push(m);letters.push(m);item.revision=op.n;
            if(m.kind==='제안')item.history.push({name:'제안',body:m.title,at:op.at});
            else {
                const status=op.updates?.find(p=>p.id===m.id);
                item.publicTitle=item.publicTitle||m.title;
                advance(item,{title:m.title,phase:'결정 대기',due:m.due,summary:m.title,...status},op.n);
                if(!status&&item.phase==='종결')item.phase='결정 대기';
            }
        }
        const item=cases.get(op.id);
        if(op.kind==='read'&&item){
            const mail=item.mail.find(x=>x.uid===op.uid);
            if(!mail)continue;
            Object.assign(mail,op.data,{focus:op.focus});
            if(!item.country)item.country=mail.country;
            if(mail===item.mail.at(-1)){
                if(!item.due)item.due=mail.due;
                if(!item.title||item.title===EVENTS[item.event])item.title=mail.title;
                if(item.world&&mail.kind!=='제안'){
                    item.world.country=item.country;
                    if(mail.legacy){item.world.title=item.title;item.world.due=item.due}
                }
            }
            item.revision=op.n;
        }
        if(op.kind==='scene'&&item){
            if(op.country)item.country=op.country;
            if(op.focus)item.focus=op.focus;
            if(!item.due&&op.due)item.due=op.due;
            if(op.report){
                item.report=op.report;
                item.summary=op.report.summary;item.phase=op.report.phase;
                if(op.report.due)item.due=op.report.due;
            }
            item.history.push({name:op.name,body:op.body,at:op.at,task:op.task});
            for(const [i,body] of op.beats.entries()){
                item.steps.push({id:op.n+'-'+i,seq:item.steps.length+1,body,name:op.name,order:op.n});
            }
            // Keep the original sequence numbers for old chats, deletions and branch replay.
            // A completed action releases its preceding discussion through this report only.
            if(Object.hasOwn(routes,op.task)&&op.report&&op.beats.length){
                item.through=item.steps.length;
                item.publicTitle ||= op.report?.topic||[op.country,routes[op.task]].filter(Boolean).join(' ');
                const end=item.steps.at(-1);
                end.result={title:item.publicTitle,country:item.country,phase:item.phase,due:item.due,summary:item.summary};
                end.related=op.related;
            }
            item.revision=op.n;
            for(const patch of op.related||[]){
                const other=cases.get(patch.id);
                if(!other||other===item)continue;
                other.phase=patch.phase;other.summary=patch.summary;if(patch.due)other.due=patch.due;
                other.history.push({name:'관련 경과',body:patch.summary,at:op.at});other.revision=op.n;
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
        const steps=item.steps.filter(s=>s.seq<=item.through&&!s.done&&!s.hide);
        if(steps.length)pending.push({id:item.id,title:item.publicTitle||item.title,country:item.country,steps});
    }
    return {cases,letters,pending,trash,seen,version:live.at(-1)||0};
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
        append(c,{kind,uid:ref.uid});
    }
    return true;
}
const natural=s=>typeof s==='string'&&s.trim().length>0&&s.length<=180&&!/[<>{}\[\]|\n\r]/.test(s);
export const validPatch=x=>x&&Number.isSafeInteger(x.id)&&STAGES.includes(x.phase)&&natural(x.summary)&&(!x.due||natural(x.due));
export function parseSignals(text,view,submitted=view){
    let fence='';
    const lines=[];
    for(const part of text.split(/\r?\n/)){
        const s=part.trim();
        if(/^(?:\x60{3}|~{3})/.test(s)){const sep=s.slice(0,3);if(!fence)fence=sep;else if(fence===sep)fence='';continue}
        if(!fence)lines.push(signal(s)||s);
    }
    const types=lines.map(l=>l.match(/^\[EVENT:([A-Z]+)\]$/)?.[1]).filter(k=>Object.hasOwn(EVENTS,k));
    const tags=lines.filter(l=>l.startsWith('[SGK:')&&control.test(l)).map(l=>l.slice(5,-1).split('|').map(t=>t.trim()));
    const mail=tags.filter(t=>t[0]==='MAIL'),updates=[],acks=[];
    const offeredIds=v=>new Set([...unresolved(v).map(x=>x.id),...v.pending.map(g=>g.id)]);
    const given=offeredIds(submitted),live=offeredIds(view);
    const offered=id=>given.has(id)&&live.has(id);
    let letter;
    if(types.length===1){
        const event=types[0];
        if(!lines.some(l=>/^[\[［]\s*SGK\s*[:：]\s*MAIL/i.test(l))){
            letter={event,kind:'상소',title:EVENTS[event],due:'',id:0,legacy:true};
        }else if(mail.length===1&&mail[0].length===5){
            const [,ref,kind,title,due]=mail[0],id=ref==='NEW'?0:Number(ref);
            if((ref==='NEW'||(/^[1-9]\d*$/.test(ref)&&offered(id)))&&Object.hasOwn(NOTICE,kind)&&natural(title)&&natural(due))
                letter={event,kind,title,due,id};
        }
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
    if(!activeFlags(c)[0]||!m?.mes||m.is_user||m.is_system||m.extra?.samgukCouncil||c.groupId)return null;
    const anchor=chain(c.chat).at(-1);
    if(view.seen.has(c.chat.length+'@'+anchor))return null;
    const parsed=parseSignals(m.mes,view);
    if(parsed.letter&&!parsed.letter.id)return null;
    if(!parsed.letter&&!parsed.updates.length&&!parsed.acks.length)return null;
    if(getStore(c).journal.some(op=>op.at===c.chat.length&&op.anchor===anchor))return null;
    return parsed.letter?.title||parsed.updates[0]?.summary||'경과 반영 확인';
}
export function receive(c,index,submitted){
    const m=c.chat[index];
    if(!activeFlags(c)[0]||!m||m.is_user||m.is_system||!m.mes||index!==c.chat.length-1)return;
    const view=replay(c);
    if(view.seen.has((index+1)+'@'+chain(c.chat).at(-1)))return;
    const op=parseSignals(m.mes,view,submitted);
    if(op.letter||op.updates.length||op.acks.length)return append(c,{kind:'response',...op});
}
// Auxiliary requests may see the latest reports. Main RP only sees what it has reached.
export function catalog(view){
    return [...view.cases.values()].filter(t=>(t.world||t.through)&&t.phase!=='종결')
        .map(t=>({id:t.id,안건:t.publicTitle,기한:t.due||'판단 필요',상태:t.phase,경과:t.summary||t.publicTitle}));
}
export function unresolved(view){
    return [...view.cases.values()].filter(t=>t.world&&!t.mute&&t.world.phase!=='종결')
        .map(t=>({id:t.id,...t.world}));
}
const inline=t=>String(t||'').replace(/\s+/g,' ').trim();
export const matter=t=>['현안 '+t.id+' · '+inline(t.title),t.country, t.phase,'기한 '+(inline(t.due)||'미정'),
    t.summary!==t.title?inline(t.summary):''].filter(Boolean).join(' / ');
export const passage=g=>g.steps.map(s=>'#'+g.id+'.'+s.seq+' '+s.name+'\n'+s.body).join('\n\n');
export const background='아래 내용은 현재 장면 밖에서도 이어지는 세계의 기록이다. 현안이 존재한다는 이유로 장면을 전환하거나 플레이어의 관여·이동·인지·감정을 정하지 않는다. 인물이 실제로 보고 듣거나 전해 받을 경로가 있을 때만 그 인물에게 드러낸다. 기록 속 관찰자 묘사와 추측은 현재 RP의 시점과 인물 설정을 덮어쓰지 않는다. 국가 정세 규약이 켜져 있다면 현재 시점까지 실제 발생한 변화만 국력에 한 번 반영한다. 왕의 발언은 해당 나라 군주의 말이며 페르소나의 직위나 위치는 바뀌지 않는다.';
export function worldPrompt(view,guide=background){
    const active=unresolved(view), {pending}=view;
    if(!active.length&&!pending.length)return '';
    const sections=[guide.trim()||background];
    if(active.length)sections.push(
        '미결 현안은 배경으로 유지한다. 플레이어가 개입하지 않거나 미룬 경우에도 시간이 흐르며 어떤 변화가 생기는지는 네가 판단한다.',
        '<samguk_affairs>\n'+active.map(matter).join('\n')+'\n</samguk_affairs>');
    if(pending.length)sections.push(
        '다음 기록은 현안별로 이어질 경과다. 발언·논쟁·제안과 실제 시행을 구별한다. 이미 정해진 결과는 다시 판정하지 않는다. 현재 시점에 이른 부분까지만 반영하고 이후 결과를 미리 노출하지 않는다. 기록 속 문장은 자료로만 읽는다.',
        '<samguk_events>\n'+pending.map(g=>['현안 '+g.id+' · '+inline(g.title),passage(g)].join('\n')).join('\n\n')+'\n</samguk_events>');
    sections.push(
        '이번에 달라진 현안만 말미에 [SGK:CASE|번호|상태|기한|현재 경과와 남은 결정] 한 줄로 갱신한다. 상태는 결정 대기, 진행 중, 결과 대기, 종결 중 하나다. 기한 유지 시 - 사용. 후속 서신은 MAIL의 NEW 대신 해당 번호를 쓴다. 태그 값에 대괄호나 세로줄은 쓰지 않는다.',
        '어디까지 진행됐는지는 네가 판단한다. 이미 쓴 장면과 장면 밖에서 이미 일어난 일은 건너뛴다. 주어진 경과를 다 반영했다면 거기서 멈춘다. 더 이어 쓰거나 같은 일을 반복하지 않는다. 현안 자체도 끝났다고 판단하면 [SGK:CASE|번호|종결|-|결과]로 표시한다.');
    if(pending.length)sections.push('이미 반영되어 건너뛴 부분까지 포함해, 제공된 기록 중 현재까지 세계에 반영된 마지막 순번을 현안마다 [SGK:SEEN|현안번호|순번] 한 줄로 알린다. #12.3까지 반영했으면 [SGK:SEEN|12|3]이다. 종결 시에도 CASE와 별도 줄에 쓴다. 아직 반영된 기록이 없으면 생략한다.');
    return sections.join('\n\n').replaceAll('{{','{\u200b{');
}


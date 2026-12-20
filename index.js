import {routes,category,mailTitle,mailSeal,forms,formsFor,firstDecision,simKind,retiredKind,orderName,meetingTask,thread,describe,suggestion,linesOf,messageFields,summons} from './flow.js';
import * as host from '../../../../script.js';
import {sourceFields,renderText,inlineMode,displayMailTitle} from './language.js';
import {prepareInsert,prepareDiscard,commit,persist,changeInjection,getSim,setSim,reconcile} from './ledger.js';
import {prefs,isEnabled,ask,latest,standing,hasNumbers,crown,speech,checkSpace,translate,checkProfile,taskNames} from './council.js';
import {HANJA,MEASURES,linkOf,flaw,preview,settle,changeText,changeParts,effectText,recordText} from './power.js';
import {rpPrompt} from './prompts.js';
import {activeFlags as flags,scope,signature,chain,stateIn,append,replay,receive,freshStages,forecastUid,NOTICE,EVENTS} from './ledger.js';
import {mountSettings} from './settings.js';
import {countries} from './affairs.js';
import {ruler,minister} from './people.js';
import {sims,branch,score,boardOf,roundFields,finished,play,LAST,FULL} from './sim.js';
import {labelKo,familyMark,factionColor,reviewBlocks,storageKey,restore,remember,forget,clearStrategyCache} from './court-ui.js';
const context=()=>SillyTavern.getContext();
const {eventSource:bus,eventTypes:ev}=context();
const dialog=document.createElement('dialog');
dialog.className='sgc-paper';
document.body.append(dialog);
let saving=false,active=null,lastNotice='',notice=null,settings,generation,waitingReply,currentView,session,panelId,cacheVersion=0;
const canOpen=(c=context())=>isEnabled(c)&&(flags(c).every(Boolean)||!!c.chatMetadata?.samguk_royal_030?.journal?.length)&&!c.groupId&&!!c.getCurrentChatId()&&c.characterId!=null;
const ready=(country='')=>{
    const c=context(),current=latest(c);
    return flags(c).every(Boolean)&&!!current&&(!country||country===current.nation);
};
const blocked='국가·책략 규약과 최신 5국 상태창이 필요합니다. 이전 국적의 현안은 열람만 가능합니다.';
const busy=()=>!!(host.isGenerating?.()||host.is_send_press||generation);
const usable=()=>canOpen()&&panelId===signature(context());
function node(tag,cls,text) {
    const n=document.createElement(tag);
    if(cls) n.className=cls;
    if(text!=null)n.textContent=text;
    return n;
}
function btn(label,fn,cls='') {
    const b=node('button',cls,label);
    b.type='button';
    b.addEventListener('click',()=>{if(!b.disabled&&!saving)fn();});
    return b;
}
function input(label,val,rows=3){
    const x=node('textarea');x.rows=rows;x.value=val;x.setAttribute('aria-label',label);
    x.placeholder=label;return x;
}
function row(...parts){const r=node('div','sgc-row');r.append(...parts);return r;}
let dialogBack;
// Set while a debate or battle is under way. Every way out asks it first.
let guard=null;
function close(){
    guard=null;
    if(popup.open)popup.close();
    document.querySelector('dialog.sgc-confirm')?.close();
    active?.abort();
    active=null;
    dialog.close();
    dialog.replaceChildren();
    session=null;
}
function dismiss(){notice?.remove();notice=null;}
const front=()=>popup.open?popup:dialog;
function tell(message){
    const msg=front().querySelector('.sgc-status');
    if(msg && dialog.open)msg.textContent=message;
    else window.toastr?.warning(message);
}
function sheet(title,sub='삼국시대',stamp='王命'){
    dialog.classList.remove('sgc-meeting','sgc-sim');guard=null;dialogBack=()=>leave(close);
    currentView=node('div','sgc-body');
    const h=node('header');
    const x=btn('×',()=>leave(close),'sgc-x');x.setAttribute('aria-label','닫기');
    const t=node('h2','',title);t.append(node('span','sgc-seal',stamp));
    h.append(node('span','sgc-knot'),node('small','',sub||'삼국시대'),t,x);
    const status=node('div','sgc-status');
    status.setAttribute('role','status');
    dialog.replaceChildren(h,currentView,status,node('div','sgc-ridge'));
    dialog.setAttribute('aria-label',title);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    return currentView;
}
function footer(...buttons){
    const f=node('footer');f.append(row(...buttons));front().append(f);return f;
}
function label(caption,control){
    const el=node('label','sgc-line');el.append(node('span','',caption),control);return el;
}
// A small window over the screen. Without `yes` it only tells something.
function question(message,yes){
    const box=node('dialog','sgc-confirm');
    box.append(node('p','',message));
    const no=btn(yes?'아니오':'확인',()=>box.close());
    const run=yes&&btn('네',()=>{box.close();yes()});
    box.append(row(...[run,no].filter(Boolean)));document.body.append(box);
    box.onclose=()=>box.remove();box.showModal();no.focus();
}
function disclosure(text,content){
    const d=node('details'); d.append(node('summary','',text),content);return d;
}


dialog.addEventListener('cancel',e=>{e.preventDefault();if(active)leave(close);else if(!saving)dialogBack()});
function route(title,sub,fn){
    const b=btn('',fn,'sgc-route');
    b.append(node('span','',title),node('small','',sub));return b;
}
// Resolves to true once the server has the record. Every save writes all of it, so only
// the newest one reports a failure.
let saves=0;
function save(){
    settings?.refresh();
    const c=context(),stamp=scope(c),turn=++saves;
    return persist(c).then(()=>true,()=>{
        if(turn!==saves||stamp!==scope(context()))return;
        const message='서버 저장 미확인 · 연결을 확인하고 다시 저장해 주세요.';
        tell(message);
        const status=front().querySelector('.sgc-status');
        if(!dialog.open||!status)return;
        const retry=btn('다시 저장',async()=>{
            if(stamp!==scope(context())||saving||busy())return;
            retry.disabled=true;
            try{await persist(context());if(retry.isConnected){status.firstChild.textContent='저장됨';retry.remove()}}
            catch{retry.disabled=false}
        },'sgc-link');
        status.append(retry);
    });
}
async function transact(c,edit){
    if(!isEnabled(c)||saving||busy()||active)return false;
    const stamp=scope(c);
    saving=true;settings?.refresh();
    try{return await changeInjection(c,edit)}
    catch(e){
        if(stamp===scope(context()))window.toastr?.error(e.message);
        return false;
    }finally{saving=false;settings?.refresh()}
}
function home(){
    if(active||!canOpen())return;
    panelId=signature(context());dismiss();session=null;
    const nation=latest(context())?.nation;
    const body=sheet(countries.includes(nation)?nation+' 조정':'조정','삼국시대','朝廷');
    body.append(route('서신함','書函',()=>openBox()),route('내정','內政',()=>propose(true)));
    dialogBack=close;
}
function openBox(uid){
    if(active||!canOpen())return;
    dismiss();panelId=signature(context());session=null;
    const view=replay(context());
    if(uid&&view.letters.some(m=>m.uid===uid))return selectMail(uid,close);
    const body=sheet('서신함','삼국시대','書');
    const inbox=view.letters.filter(m=>!m.royal&&m.kind!=='제안');
    if(!inbox.length)body.append(node('p','sgc-hint','아직 도착한 서신이 없습니다.'));
    for(const m of [...inbox].reverse()){
        const a=view.cases.get(m.id),{awaiting,newest,due}=describe(a,m);
        const phase=awaiting?'삽입 대기':!newest?'이전 서신':a.phase;
        const link=route('',[m.royal?routes[category(m)]:from(m),phase,due].filter(Boolean).join(' · '),()=>selectMail(m.uid,openBox));
        mailHeading(link.firstChild,m,a,mailTitle(m)+'　');
        if(!awaiting&&(!newest||a.phase==='종결'))link.classList.add('sgc-past');
        body.append(link);
    }
    footer(btn('돌아가기',home,'sgc-light'));
    dialogBack=home;
}
// 고구려에서, 연개소문에게서
const from=m=>m.from?m.from===ruler(m.fromCountry)?m.fromCountry+'에서':m.from+'에게서':['국서','밀서'].includes(m.kind)?'보낸 이 미상':'';
function propose(focusInput=false){
    const back=home,royal=true;
    const body=sheet('내정','조정','內政');
    const field=input('조정에 올릴 안건','',5);
    field.maxLength=12000;
    field.inputMode='text';
    body.append(field);
    field.placeholder='내정·전쟁·외교 등 논의할 안건을 적어 주세요.';
    if(!ready())body.append(node('p','sgc-hint','지금은 초안만 작성할 수 있습니다. 명령 하달에는 국가·책략 규약과 최신 5국 상태창이 필요합니다. 창을 닫으면 초안은 사라집니다.'));
    // Focus during the original tap, before rebuilding history. Returning from
    // an existing motion should leave the keyboard closed.
    if(focusInput===true)field.focus();
    const view=replay(context());
    const motions=view.letters.filter(m=>m.royal||m.kind==='제안').reverse();
    if(motions.length){
        const list=node('div');
        for(const m of motions){
            const a=view.cases.get(m.id);
            list.append(route(m.title,a.phase||'왕명',()=>selectMail(m.uid,propose)));
        }
        body.append(disclosure('기존 안건',list));
    }
    dialogBack=back;
    footer(btn('돌아가기',back,'sgc-light'),btn('명령 하달',()=>{
        if(!usable())return close();
        if(!ready())return tell(blocked);
        const value=field.value.trim(),c=context(),nation=latest(c)?.nation;
        if(!value||unsafe(value))return tell('일반 문장으로 적어 주세요.');
        // A direct motion is open-ended. A later report supplies its own event domain.
        const letter={id:0,kind:'제안',title:value.length>32?value.slice(0,31)+'…':value,event:'STRATEGY',due:'',royal,body:value};
        const submit=country=>{
            const op=append(c,{kind:'proposal',country,letter});
            save();selectMail(op.n,back);
        };
        if(countries.includes(nation))return submit(nation);

        // Resolve nationality before creating a private royal motion, with no state prompt required.
        session={item:{id:0,title:letter.title,mail:[letter],stages:[],steps:[],through:0},mail:letter,topic:letter.title,country:'',version:replay(c).version};
        run('country','',data=>submit(data.country));
    },'sgc-dark'));
}
function cacheAddress(s){
    return storageKey(signature(context()),s);
}
function clearCards(s){
    for(const uid of ['plans','review']){
        jobs.get(uid)?.ac.abort();jobs.delete(uid);partial.delete(uid);troubles.delete(uid);
    }
    forget(s);s.cache=cacheVersion;
}
function selectMail(uid,back){
    if(!usable())return close();
    const view=replay(context()),mail=view.letters.find(x=>x.uid===uid);
    if(!mail)return openBox();
    const item=view.cases.get(mail.id),country=item.country||mail.country||'';
    session={item,mail,country,topic:mail.title,cache:cacheVersion,plans:null,review:'',version:view.version,back,unsent:''};
    const {awaiting,tail,locked}=describe(item,mail);
    session.storage=cacheAddress(session);
    if(!locked)restore(session);
    if(awaiting&&ready(country)&&!retiredKind(mail.kind)&&!retiredKind(tail.order.form))return edictView(tail.uid);
    detail();
    if(ready()&&mail.kind!=='제안'&&!mail.body&&!mail.reopened&&!retiredKind(mail.kind))run('petition');
}
function reloadSession(invalidate=true){
    const view=replay(context()),s=session;
    s.mail=view.letters.find(m=>m.uid===s.mail.uid);s.item=view.cases.get(s.mail.id);s.topic=s.mail.title;
    s.version=view.version;
    if(invalidate)clearCards(s);
    s.storage=cacheAddress(s);
}
function headerTool(label,fn){
    const h=dialog.querySelector('header');
    h.classList.add('sgc-with-review');h.append(btn(label,fn,'sgc-link sgc-review'));
}
// Small line under the title: 백제 · 전쟁 · 연개소문에게
const towards=o=>o?.to?(o.form==='국서'?o.toCountry+'에':o.to+'에게'):'';
const lastTalk=()=>describe(session.item,session.mail).records.findLast(h=>meetingTask(h.task));
function detail(){
    const s=session,a=s.item,m=s.mail,letter=m.kind!=='제안'&&!m.reopened;
    const {newest,locked,tail,due,awaiting,sent}=describe(a,m);
    const retired=retiredKind(m.kind)||retiredKind(tail?.order?.form)||!ready(s.country);
    const body=sheet(mailTitle(m),m.royal?[s.country,routes[category(m)],towards(m.order)].filter(Boolean).join(' · '):
        [from(m)||s.country,'서신함'].filter(Boolean).join(' · '),mailSeal(m));
    const src=letter&&m.body?sourceFields('petition',m):{title:m.title};
    const back=()=>leave(s.back);
    dialogBack=back;
    headerTool('서신함',()=>leave(openBox));
    if(m.royal){
        // Nothing has been said or decided yet. In council the king puts this into words.
        body.append(node('p','sgc-sender','왕이 올리는 안건'),node('div','sgc-text sgc-edict',m.body));
    }else body.append(mailHeading(node('h3','sgc-issue'),m,a));
    if(!retired&&!m.royal&&m.kind==='제안'&&!a.world&&!a.through){
        body.append(node('p','sgc-hint','구버전 제안 · 현재 본 RP에 전달되지 않습니다.'),btn('미결 현안으로 등록',()=>{
            if(!usable()||busy()||active||replay(context()).version!==s.version)return tell('응답이 끝난 뒤 서신함에서 다시 열어 주세요.');
            append(context(),{kind:'registerProposal',id:a.id});save();reloadSession();detail();
        },'sgc-link'));
    }
    if(letter||m.reopened){
        if(m.body)body.append(live(node('div','sgc-text'),m.source,m.reopened?m:src,'body'));
        else if(retired)body.append(node('p','sgc-hint','작성되지 않은 이전 서신입니다.'));
        else body.append(btn('서신 펼치기',()=>run('petition'),'sgc-mid'));
        if(m.author)body.append(live(node('p','sgc-sender'),m.source,src,'author'));
        if(m.body&&letter&&!retired)translationTools(body,src,m.source,detail);
        const prior=m.previous?disclosure('앞서 내린 '+(m.prior?.form||'왕명'),node('div','sgc-text',m.previous)):null;
        if(prior)body.append(prior);
        if(m.body&&m.context&&newest&&!tail&&!retired)(prior||body).append(btn('후속 서신 다시 작성',()=>run('petition'),'sgc-link'));
    }
    if(!newest){
        const latestMail=a.mail.at(-1);
        const link=route('',mailTitle(latestMail),()=>selectMail(latestMail.uid,openBox));
        mailHeading(link.firstChild,latestMail,a,'최근 서신 · ');
        body.append(link);
    }
    if(!m.royal||tail)body.append(node('p','sgc-hint',[awaiting?'삽입 대기':newest?a.phase:'이전 서신',due].filter(Boolean).join(' · ')));
    const talk=lastTalk();
    if(tail?.order)body.append(btn('내린 문서  〉',()=>edictView(tail.uid),'sgc-link'));
    if(retired)body.append(node('p','sgc-hint','이전 기록으로 열람만 할 수 있습니다.'));
    if(talk&&locked)body.append(btn('군의 기록  〉',()=>talkView(talk.uid),'sgc-link'));
    if(retired||locked||letter&&!m.body){bottom(footer(),'돌아가기',back,sent||retired?null:talk);return}
    const f=footer(btn('군의',callCouncil,'sgc-mid'));
    if(!m.royal)strategyToggle(f,false);

    bottom(f,'돌아가기',back,talk);
}
function callCouncil(){
    const s=session,talk=lastTalk();
    if(describe(s.item,s.mail).locked)return;
    if(talk)return talkView(talk.uid);
    // A first opinion is an editable draft. Only sending it may start the exchange.
    if(s.opinion&&s.unsent.trim())return meeting();
    run('open');
}
function leave(next){
    const a=session?.item;
    if(saving)return;
    if(guard&&usable())return guard(next);
    if(!usable()||!a||describe(a,session.mail).archived||!freshStages(a).length||a.through>(a.offset||0)||a.stages.at(-1).order||session.mail.uid!==a.mail.at(-1)?.uid)return next();
    // A late completion must not add a new stage under the discard confirmation.
    if(active){active.abort();active=null;detail()}
    question('삽입하지 않은 기록이 있습니다. 저장되지 않고 종료됩니다. 종료하시겠습니까?',async()=>{
        const s=session;
        if(saving||!usable()||s?.item!==a)return;
        const c=context(),temp=prepareDiscard(c,a.id,s.version);
        if(!temp)return tell('기록이 변경됐어요. 현안을 다시 확인해 주세요.');
        active?.abort();active=null;
        saving=true;
        try{await commit(c,temp);if(usable()&&session===s){settings?.refresh();next()}}
        catch(e){tell(e.message)}
        finally{saving=false}
    });
}
function bottom(f,caption,back,stage){
    const links=node('div','sgc-links');
    links.append(btn(caption,back,'sgc-link'));
    if(stage){
        const done=stage.end<=session.item.through;
        const insert=btn(done?'삽입됨':'삽입',()=>insertStage(stage),'sgc-link sgc-insert');
        insert.disabled=done;links.append(insert);
    }
    f.append(links);
}
// Inserting the final document is the one act that fixes an execution. The effect of its plan
// is worked out here from the figures and the setting of this very moment, a gamble is drawn
// here once, and all of it is saved in the same record as the insertion. Nothing before this
// (writing, reading, reviewing, asking again, cancelling) changes a figure or draws anything.
async function insertStage(stage,sim){
    if(!ready(stage.country))return tell(blocked);
    if(!usable()||!session||active||saving||busy()||settings?.busy())return;
    const s=session,c=context(),stamp=JSON.stringify(prefs(c)),ac=active=new AbortController();
    const live=replay(c),now=live.cases.get(s.item.id)?.stages.find(h=>h.uid===stage.uid);
    if(live.version!==s.version||!now||now.end<=live.cases.get(s.item.id).through){active=null;return tell('이미 삽입했거나 변경된 기록입니다.')}
    const link=stage.order?.plan;
    let power=null,drawn='';
    if(link){
        if(!link.card||!link.kind){active=null;return tell('책략 정보를 확인해 주세요.')}
        const nation=stage.country||s.country,{row}=figures(nation),gamble=link.kind==='승부수'&&!flaw(link)&&!!row;
        drawn=gamble?rollKey(c,s.item.id,stage):'';
        power=settle(link,nation,row,gamble?drawFor(drawn,prefs(c).failRate):{});
    }
    if(power?.void){active=null;return tell(power.void)}
    const candidate=prepareInsert(c,s.item.id,stage.uid,s.version,sim,power);
    if(!candidate){active=null;return tell('이미 삽입했거나 변경된 기록입니다.')}
    // The played rounds go in as one record, so their slot is free again.
    if(stage.order&&getSim(c)?.uid===stage.uid)setSim(candidate.temp,null);
    const check=()=>{
        if(!usable()||ac.signal.aborted||ac!==active||s!==session||busy()||
           replay(c).version!==s.version||stamp!==JSON.stringify(prefs(context())))throw Error('기록 또는 설정이 바뀌었습니다.');
    };
    const controls=[...dialog.querySelectorAll('button:not(:disabled)')];
    controls.forEach(b=>b.disabled=true);
    try{
        tell('컨텍스트 확인 중…');
        await checkSpace(c,rpPrompt(candidate.view,prefs(c).pieces),check);
        check();saving=true;
        await commit(c,candidate.temp);
        // Saved. The draw has done its work and is not kept any longer.
        forgetRoll(drawn);
        const fixed=!power?'':power.void?' 국력 효과 없음 · '+power.void:' 집행 확정 · '+recordText(power);
        if(!usable()||session!==s)return;
        active=null;settings?.refresh();
        if(candidate.finish||stage.order&&stage.uid===s.item.stages.at(-1)?.uid){
            clearCards(s);
            close();window.toastr?.success('주입 관리에 반영했습니다.'+fixed);return;
        }
        reloadSession(false);
        if(stage.order){s.sim=null;s.decision=null;edictView(stage.uid)}
        else if(stage.mailUid&&stage.mailUid!==session.mail.uid)detail();
        else talkView(stage.uid);
        tell('주입 관리에 반영했습니다.'+fixed);
    }catch(e){if(active===ac)tell(e.message)}
    finally{saving=false;if(active===ac)active=null;controls.forEach(b=>b.disabled=false)}
}
// Returns the element that holds the words.
function bubble(list,who,value,kind='',note='',mark='',id={}){
    const line=node('div','sgc-bubble '+kind),text=node('div'),tag=node('b','',who),said=node('div','sgc-said',value);
    if(!kind){
        const house=labelKo(id.house),party=labelKo(id.faction);
        line.style.color=factionColor(id.country||session?.country,party,who);
        line.classList.add('sgc-seat');
        mark=familyMark(id.house,id.hanja,who)||mark;
        if(house)tag.append(node('small','sgc-house',house));
        if(party)tag.append(node('span','sgc-faction',party));
    }
    if(note)tag.append(node('small','',note));
    const badge=node('span','sgc-badge',mark||(kind==='sgc-king'?'王':kind==='sgc-brief'?'報':Array.from(who)[0]));
    if(badge.textContent.length>1)badge.classList.add('sgc-compound');
    badge.setAttribute('aria-hidden','true');
    text.append(tag,said);line.append(badge,text);list.append(line);
    return said;
}
function threadHeading(body,at){
    const c=context(),state=latest(at==null?c:{...c,chat:c.chat.slice(0,at)});
    const date=[labelKo(state?.date?.replace(/年/g,'년').replace(/月/g,'월').replace(/日/g,'일')),session.country].filter(Boolean).join(' · ');
    body.append(node('div','sgc-ink',date));
}
function showSource(list,m){
    // The original document is context, never a minister's turn or an RP step.
    if(m.royal)return;
    const src=m.body?sourceFields('petition',m):{body:m.title};
    if(src.body)live(bubble(list,mailTitle(m),'','sgc-brief',m.author?shown(src,trOf(m.source),'author'):''),m.source,src,'body');
}
// The screen while the first answer is on its way. The king's opening comes with that answer.
function beginCouncil(s){
    const body=sheet('군의',s.country,'群議');
    dialog.classList.add('sgc-meeting');
    dialog.querySelector('header').classList.add('sgc-with-review');
    threadHeading(body);
    const list=node('div','sgc-thread sgc-pending');
    body.append(list);
    showSource(list,s.mail);
    dialogBack=detail;
    footer(btn('현안으로',detail,'sgc-link'));
}
// One sign for going on, in council and in the imagined talk alike.
function onward(name,fn){
    const b=btn('>',fn,'sgc-link sgc-onward');
    b.title=name;b.setAttribute('aria-label',name);return b;
}
function addExchange(parent,h,back){
    // Only an opening the model wrote has a translation. What the player typed is shown as typed.
    const lines=linesOf(h),opened=h.task==='open'&&h.full===2,source=messageFields(lines.filter(m=>!m.king),opened?h.royalLine:'');
    let i=0;
    for(const line of lines){
        if(line.king){
            if(opened)live(bubble(parent,line.speaker,'','sgc-king'),h.uid,source,'royal');
            else bubble(parent,line.speaker,line.text,'sgc-king');
            continue;
        }
        const who=minister(line.speaker,h.named);
        live(bubble(parent,who.name,'','','',who.badge,line),h.uid,source,'line'+i++);
    }
    if(describe(session.item,session.mail).archived)return;
    translationTools(parent,source,h.uid,back);
    // Previously approved cumulative insertion still works at any earlier stopping point.
    const mark=node('div','sgc-break');
    if(h.end>session.item.through)mark.append(btn('여기까지 삽입',()=>insertStage(h),'sgc-link'));
    parent.append(mark);
}
function meeting(h,appendOnly=false){
    const s=session,a=s.item,m=s.mail;
    const {records,tail,locked}=describe(a,m);
    const firstDraft=!h&&!!s.opinion&&!locked;
    const last=firstDraft||h===lastTalk();
    const old=appendOnly&&dialog.querySelector('.sgc-thread:not(.sgc-awaiting):not(.sgc-pending)');
    let body,list,offset,preview;
    if(old){
        body=currentView;list=old;offset=list.children.length;
        dialog.querySelector('footer')?.remove();tell('');
    }else{
        body=sheet('군의',s.country,'群議');
        dialog.classList.add('sgc-meeting');
        dialog.querySelector('header').classList.add('sgc-with-review');
        dialogBack=detail;
        const arrow=btn('〈',detail,'sgc-link sgc-back');arrow.setAttribute('aria-label','현안으로 돌아가기');
        dialog.querySelector('header').prepend(arrow);
        if(!firstDraft&&last&&!locked)headerTool('ⓘ 책략 검토',review);
        threadHeading(body);
        list=node('div','sgc-thread');list.setAttribute('role','log');list.setAttribute('aria-label','군의 발언');
        body.append(list);
        showSource(list,m);
        // Older saved meetings have no opening line. Mark the UI cue separately.
        if(!firstDraft&&!records[0]?.royalLine&&(m.royal||records[0]?.task==='open'))
            bubble(list,ruler(s.country),m.royal?m.body:summons,'sgc-king',m.royal?'':'소집 문구');
    }
    if(firstDraft){
        list.classList.add('sgc-awaiting');
        bubble(list,ruler(s.country),s.unsent,'sgc-king','전송 전 초안');
        preview=list.querySelector('.sgc-king .sgc-said');
    }
    const visible=firstDraft?[]:old?[h]:records.slice(0,records.indexOf(h)+1);
    for(const part of visible){
        if(meetingTask(part.task))addExchange(list,part,()=>talkView(h.uid));
    }
    if(locked||!last||!ready(s.country)){
        const f=footer();
        if(tail?.order)f.firstChild.append(btn('내린 문서 〉',()=>edictView(tail.uid),'sgc-link'));
        bottom(f,'현안으로',detail,retiredKind(m.kind)||retiredKind(tail?.order?.form)?null:h);
    }else{
        const f=footer(),bar=f.firstChild;
        if(!firstDraft){
            const tools=node('div','sgc-meeting-tools');
            // What is typed below stays where it is. This never sends it.
            tools.append(onward('회의 지속',()=>run('debate')));
            f.prepend(tools);
        }
        const speech=node('div','sgc-speech'),field=input('왕의 발언 입력',s.unsent,2);
        field.maxLength=2000;
        const send=btn('전송',()=>{
            if(field.value.trim())run('speak',field.value.trim());
        },'sgc-light');
        field.oninput=()=>{
            s.unsent=field.value;
            if(preview){
                preview.textContent=s.unsent;
                preview.closest('.sgc-king').hidden=!s.unsent.trim();
            }
            send.disabled=!field.value.trim();
            field.style.height='auto';field.style.height=Math.max(64,field.scrollHeight+2)+'px';
        };
        field.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send.click()}};
        speech.append(field);f.insertBefore(speech,bar);bar.classList.add('sgc-three');bar.append(send);
        strategyToggle(f,true);

        bar.append(btn('집행',()=>{
            if(!field.value.trim())return question('결정할 내용을 입력하세요.');
            decide(field.value.trim());
        },'sgc-dark'));
        field.oninput();
        bottom(f,'현안으로',detail,retiredKind(m.kind)||retiredKind(tail?.order?.form)?null:h);
    }
    if(old&&list.children[offset])raise(body,list.children[offset],24);
    else if(s.scroll&&last)body.scrollTop=s.scroll;
    body.onscroll=()=>{if(body.isConnected)s.scroll=body.scrollTop};
}
// Brings a new line to the top of the view. A short batch gets empty room below it, so that
// it rises just as far as a long one.
let raised=null;
function raise(body,first,gap){
    const room=body.querySelector(':scope>.sgc-room')||node('div','sgc-room');
    body.append(room);
    const place=()=>{
        room.style.height='0px';
        const to=body.scrollTop+first.getBoundingClientRect().top-body.getBoundingClientRect().top-gap;
        const short=to-(body.scrollHeight-body.clientHeight);
        if(short>0)room.style.height=Math.ceil(short)+'px';
        body.scrollTop=to;
    };
    place();
    // The status line under the body comes and goes, and the body grows and shrinks with it. The
    // line stays where it was put through that, until the reader moves the view.
    raised?.();
    const watch=new ResizeObserver(()=>{if(first.isConnected&&body.isConnected)place();else stop()}),moves=['wheel','touchstart','pointerdown','keydown'];
    const stop=()=>{watch.disconnect();for(const name of moves)body.removeEventListener(name,stop);if(raised===stop)raised=null};
    for(const name of moves)body.addEventListener(name,stop,{passive:true});
    watch.observe(body);raised=stop;
}
const stageAt=uid=>session.item.stages.find(h=>h.uid===uid);
function talkView(uid,appendOnly=false){
    const h=stageAt(uid);
    if(h)meeting(h,appendOnly);else detail();
}
// Where the document, its addressee and the decision are settled. No minister is asked.
// `link` tells where the words came from: a card that is carried out ({card,kind,…}) or one of
// the king's plain decisions ({general}). Words the king typed himself come without one, and
// then nothing of any card goes along.
async function decide(text,link){
    const s=session,a=s.item,m=s.mail,{tail,awaiting,locked}=describe(a,m);
    if(active||locked)return;
    if(retiredKind(m.kind))return detail();
    if(busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    const d=s.decision??=awaiting?{...tail.order,text:tail.order.decision}:{...firstDecision(m),text:''};
    if(text!=null){
        d.text=text;d.plan=link?.kind&&link.kind!=='응수타진'?link:undefined;
        d.general=link?.kind==='응수타진'?link.title:undefined;
        if(!formsFor(d.type).includes(d.form))d.form=firstDecision(m).form;
    }
    const body=sheet('결정',[s.country,routes[d.type],towards(d)].filter(Boolean).join(' · '),'決'),choices=node('div');
    const back=()=>{
        const talk=lastTalk();
        if(talk)talkView(talk.uid);else if(s.opinion)meeting();else detail();
    };
    dialogBack=back;
    function draw(){
        const kinds=row(...formsFor(d.type).map(form=>{
            const b=btn(form,()=>{if(d.form!==form){d.form=form;draw()}},form===d.form?'sgc-selected':'');
            b.setAttribute('aria-pressed',form===d.form);return b;
        }));
        choices.replaceChildren(node('h4','','문서 종류'),kinds);
    }
    if(!d.general){draw();body.append(choices)}
    const field=input('결정 내용',d.text,5);field.maxLength=2000;field.oninput=()=>{d.text=field.value};
    body.append(node('h4','','결정 내용'),field);
    footer(btn('돌아가기',back,'sgc-light'),btn('결정',()=>{
        const value=d.text.trim();
        if(!value)return question('결정할 내용을 입력하세요.');
        if(d.general){
            if(!usable()||busy()||active||saving||!ready(s.country)||replay(context()).version!==s.version)return tell('현안 상태를 확인하세요.');
            const order={form:'응수타진',general:d.general,decision:value,type:d.type,noDocument:true};
            record('edict',{body:value,country:s.country},'',order);save();return;
        }
        if(!formsFor(d.type).includes(d.form))return question('문서 종류를 고르세요.');
        const go=()=>run('edict',value,null,{order:{form:d.form,type:d.type,decision:value,
            ...(d.plan?{plan:{...d.plan}}:{})}});
        const old=getSim(context());
        if(awaiting&&old?.uid===tail.uid)return question('이 문서로 진행한 '+sims[old.kind].name+' 기록이 지워집니다. 다시 결정하시겠습니까?',go);
        go();
    },'sgc-dark'));
}
// The document itself. It counts only once it is inserted.
function edictView(uid){
    const s=session,h=stageAt(uid);
    if(!h)return detail();
    const {order:o}=h,done=h.end<=s.item.through,{locked}=describe(s.item,s.mail),saved=getSim(context()),mine=!done&&saved?.uid===uid?saved:null;
    const body=sheet(o.form,[h.country,routes[o.type],towards(o)].filter(Boolean).join(' · '),forms[o.form]),src={body:h.body};
    const home=()=>done||locked?detail():decide();
    dialogBack=home;
    if(!o.noDocument)body.append(node('p','sgc-hint',orderName(o,h.country)));
    body.append(live(node('div','sgc-text'),uid,src,'body'));
    if(!retiredKind(o.form)&&!retiredKind(s.mail.kind))translationTools(body,src,uid,()=>edictView(uid));

    if(o.plan){
        const box=node('div','sgc-plan-note'),p=h.power;
        const head=node('div','sgc-plan-head','책략');
        head.append(kindMark(o.plan.kind));
        box.append(head,node('h4','',o.plan.title));
        // Before the insertion this is a preview. After it, the record that was saved once.
        if(!done)box.append(effectBox(o.plan,h.country||s.country,true).box);
        else if(!p)box.append(node('p','sgc-hint','국력 효과 기록이 없습니다.'));
        else if(p.void)box.append(node('p','sgc-warn','국력 효과 없음 · '+p.void));
        else{
            box.append(changeRows(p.kind==='승부수'?(p.failed?'승부수 실패':'승부수 성공'):'집행 확정',p.changes));
            if(p.kind==='승부수')box.append(node('p','sgc-hint','실패 확률 '+p.failRate+'%'));
        }
        body.append(box);
    }
    if(o.noDocument){
        footer(btn('돌아가기',done?detail:()=>decide(),'sgc-link'),btn(done?'삽입됨':'삽입',()=>!done&&insertStage(h),'sgc-dark')).querySelector('.sgc-dark').disabled=done;
        return;
    }
    body.append(disclosure('왕이 정한 내용',node('div','sgc-text',o.decision)));
    if(h.sim)showOutcome(body,h.sim,h.sim.beats[0]);
    const talk=lastTalk();
    if(talk)body.append(btn('군의 기록 〉',()=>talkView(talk.uid),'sgc-link'));
    if(!ready(s.country)||retiredKind(o.form)||retiredKind(s.mail.kind)){
        const f=footer(btn('돌아가기',detail,'sgc-link'));
        if(done){
            const status=btn('삽입됨',()=>{},'sgc-light');status.disabled=true;f.append(status);
        }
        return;
    }
    const bar=[],asks=['교지','공표문'].includes(o.form);
    if(asks||h.talk.ministers)bar.push(btn('지배층의 예상 반응',()=>asks?react(uid,'ministers'):reactionSheet(uid,'ministers'),'sgc-mid'));
    if(o.form==='공표문')bar.push(btn('백성들의 예상 반응',()=>react(uid,'people'),'sgc-mid'));
    // No debate or battle starts any more. One that was already under way can still be finished.
    const kind=simKind(o)||mine?.kind||'';
    if(!done&&kind)bar.push(btn(mine?.result?sims[kind].name+' 결착 보기':mine?sims[kind].name+' 이어 하기':'시뮬레이션 시작',()=>startSim(uid),'sgc-mid'));
    const insert=btn(done?'삽입됨':'삽입',()=>{
        if(!mine)return insertStage(h);
        question('진행한 '+sims[mine.kind].name+' 기록은 지워지고 문서만 들어갑니다. 삽입하시겠습니까?',()=>insertStage(h));
    },'sgc-dark');
    insert.disabled=done;
    const f=footer(...bar,insert),links=node('div','sgc-links');
    f.firstChild.classList.add('sgc-three');
    links.append(btn('돌아가기',home,'sgc-link'));f.append(links);
}
// The document stays underneath, untouched. Saved talk opens without a request;
// only the first visit and > ask the model.
const crowd={people:['백성들의 예상 반응','民聲','forecast','백성들의 발언'],ministers:['지배층의 예상 반응','朝議','ministers','지배층의 발언']};
function react(uid,who){
    if(stageAt(uid).talk[who])reactionSheet(uid,who);
    else askReaction(uid,who);
}
function askReaction(uid,who,add){
    const h=stageAt(uid),talk=(h.talk[who]||[]).flatMap(part=>part.messages);
    run(crowd[who][2],h.body,null,{talk,order:h.order,uid,begin:()=>{add??=reactionSheet(uid,who)},store:data=>{
        const op=append(context(),{kind:'forecast',id:session.item.id,uid,who,messages:data.messages,...(data.named?.length?{named:data.named}:{}),...(talk.length?{more:true}:{})}),key=forecastUid(op);
        if(data.translation)attach(key,data.translation);
        reloadSession(false);
        return {uid:key,source:messageFields(data.messages),next:add(stageAt(uid).talk[who].at(-1))};
    }});
}
// Returns the function that puts one more batch below the lines already on screen.
function reactionSheet(uid,who,place=0){
    const h=stageAt(uid),[title,seal,,caption]=crowd[who],body=popupSheet(title,seal,'sgc-public');
    body.append(disclosure(h.order.form+' 보기',live(node('div','sgc-text'),uid,{body:h.body},'body')));
    threadHeading(body,h.at);
    const list=node('div','sgc-thread');
    list.setAttribute('role','log');list.setAttribute('aria-label',caption);
    body.append(list);
    const draw=part=>{
        const from=list.children.length,source=messageFields(part.messages);
        part.messages.forEach((m,i)=>{
            const {name,badge}=who==='people'?{name:m.speaker}:minister(m.speaker,part.named);
            live(bubble(list,name,'','','',badge),part.uid,source,'line'+i);
        });
        translationTools(list,source,part.uid,()=>reactionSheet(uid,who,place));
        return list.children[from];
    };
    let held=false;
    const add=part=>{
        const opening=!list.children.length,first=draw(part);
        more.hidden=false;
        // A new batch is read from its first line, however short it is. Only the very first one
        // stays put while there is room for all of it under the document.
        const view=body.getBoundingClientRect(),{top}=first.getBoundingClientRect(),{bottom}=list.lastElementChild.getBoundingClientRect();
        if(!opening||top<view.top||bottom>view.bottom)raise(body,first,14);
        return ()=>{if(held)more.focus({preventScroll:true})};
    };
    const more=onward('더보기',()=>{held=document.activeElement===more;askReaction(uid,who,add)});
    more.classList.add('sgc-more');
    more.hidden=!h.talk[who]||retiredKind(h.order.form);
    for(const part of h.talk[who]||[])draw(part);
    const f=node('footer');f.append(more);popup.append(f);
    if(!popup.open)popup.showModal();
    body.scrollTop=place;
    body.onscroll=()=>{if(body.isConnected)place=body.scrollTop};
    return add;
}

// ---- Debate and battle -------------------------------------------------------
// The slot in the chat file always holds the last finished round, so a closed tab
// loses nothing but the answer it was waiting for.
function startSim(uid){
    const s=session,c=context(),h=stageAt(uid),kind=simKind(h.order),old=getSim(c);
    if(old?.uid===uid){
        s.sim=structuredClone(old);
        return s.sim.result?simResult():simView();
    }
    if(!kind)return;
    const begin=()=>{
        s.sim={uid,id:s.item.id,kind,home:h.country,foe:kind==='parley'?h.order.toCountry:h.order.foe,rounds:[]};
        simView();askRound('');
    };
    // One at a time. A slot whose document is gone can simply be used again.
    const other=old&&replay(c).cases.get(old.id)?.stages.find(x=>x.uid===old.uid&&x.order);
    if(other&&!other.sim)question('다른 현안에서 진행하던 '+sims[old.kind].name+' 기록이 지워집니다. 새로 시작하시겠습니까?',begin);
    else begin();
}
const keepSim=()=>{const {rp,...kept}=session.sim;setSim(context(),structuredClone(kept))};
function simRequest(task,input,store,picked){
    const sim=session.sim,h=stageAt(sim.uid);
    run(task,input,null,{ask:o=>play({...o,task,sim,input,picked,order:h.order,body:h.body}),store});
}
function askRound(value,picked){
    const sim=session.sim;
    simRequest(sim.kind,value,data=>{
        const {translation,translationFailed,result,...round}=data;
        if(translation)round.tr=translation;
        sim.rounds.push(round);sim.typed=sim.picked='';
        if(result)sim.result=result;
        keepSim();
        const over=score(sim).outcome;
        if(sim.result)simResult();else simView(true);
        return {uid:'sim-'+(sim.rounds.length-1),source:roundFields({...round,result}),next:over&&!sim.result?settleSim:null};
    },picked);
}
// The last round came without a result that fits the bars. Ask for the result alone.
function settleSim(){
    const sim=session.sim;
    simRequest('settle','',data=>{
        sim.result=data.result;
        const round=sim.rounds.at(-1),tr=data.translation;
        if(tr)round.tr={target:tr.target,values:{...(round.tr?.target===tr.target?round.tr.values:{}),...tr.values}};
        keepSim();simResult();
        return {uid:'sim-'+(sim.rounds.length-1),source:roundFields({...round,result:sim.result})};
    });
}
function dropSim(next){
    active?.abort();active=null;
    setSim(context(),null);session.sim=null;guard=null;
    save();next();
}
function simBars(sim){
    const now=score(sim),box=node('div','sgc-bars');
    for(const [side,name] of [['ours',sim.home],['theirs',sim.foe]]){
        const track=node('div','sgc-track'),n=now[side],fresh=now.fresh===side?1:0,full=node('i'),add=node('i','sgc-fresh');
        track.setAttribute('role','img');track.setAttribute('aria-label',name+' '+FULL+'칸 중 '+n+'칸');
        full.style.width=(n-fresh)/FULL*100+'%';add.style.width=fresh/FULL*100+'%';
        track.append(full,add);
        const line=node('div','sgc-bar sgc-'+side);line.append(node('b','',name),track);box.append(line);
    }
    return box;
}
function simBoard(sim){
    const kit=sims[sim.kind],box=node('div');
    const line=(title,...parts)=>{const r=node('div','sgc-fact'),v=node('div');v.append(...parts);r.append(node('span','',title),v);box.append(r)};
    const cell=(i,key)=>live(node('div'),'sim-'+i,roundFields(sim.rounds[i]),'board.'+key);
    for(const key of ['ours','theirs']){
        const i=sim.rounds.findLastIndex(r=>r.board[key]);
        if(i>=0)line(kit[key],cell(i,key));
    }
    const found=sim.rounds.flatMap((r,i)=>r.board.found?[cell(i,'found')]:[]);
    line(kit.found,...(found.length?found:[node('div','sgc-none','아직 없음')]));
    const d=disclosure(kit.board,box);d.className='sgc-board';d.open=session.boardOpen!==false;
    d.ontoggle=()=>session.boardOpen=d.open;
    return d;
}
function simTalk(list,sim){
    const [us,them]=sims[sim.kind].voices(sim);
    sim.rounds.forEach((r,i)=>{
        const uid='sim-'+i,source=roundFields(r);
        if(i)live(bubble(list,us,'','sgc-king sgc-us',branch(sim.kind,r.move),Array.from(us)[0]),uid,source,'ours');
        live(bubble(list,them,'','sgc-them'),uid,source,'theirs');
    });
}
function simView(scroll){
    const s=session,sim=s.sim,kit=sims[sim.kind],now=score(sim),last=sim.rounds.at(-1),opened=sim.rounds.length>0;
    const body=sheet(kit.name,s.country,kit.seal);
    dialog.classList.add('sgc-meeting','sgc-sim');
    const head=dialog.querySelector('header');
    head.insertBefore(node('span','sgc-round','판 '+now.round+' / '+LAST),head.querySelector('.sgc-x'));
    const home=()=>edictView(sim.uid);
    dialogBack=()=>leave(home);
    guard=next=>{
        if(!opened)return dropSim(next);
        question('지금까지의 '+kit.name+' 기록이 지워집니다. 종료하시겠습니까?',()=>{if(usable()&&session===s)dropSim(next)});
    };
    dialog.insertBefore(simBars(sim),body);
    const list=node('div','sgc-thread');list.setAttribute('role','log');list.setAttribute('aria-label',kit.name+' 발언');
    if(opened)body.append(simBoard(sim));
    body.append(list);simTalk(list,sim);
    if(opened)translationTools(list,roundFields(last),'sim-'+(sim.rounds.length-1),()=>simView(),{edit:false});
    const f=node('footer'),links=node('div','sgc-links');
    links.append(btn('돌아가기',()=>leave(home),'sgc-link sgc-out'));
    if(opened&&now.outcome)f.append(row(btn('결과 정리',settleSim,'sgc-dark')));
    else if(opened){
        const line=node('div','sgc-speech sgc-move'),field=input(kit.hint,sim.typed||'',2),cards=node('div','sgc-cards');
        const uid='sim-'+(sim.rounds.length-1),source=roundFields(last);
        // A pressed card keeps its branch until its words are changed.
        const mark=()=>{for(const card of cards.children)card.classList.toggle('sgc-selected',card.dataset.move===sim.picked)};
        field.maxLength=1000;field.oninput=()=>{
            sim.typed=field.value;sim.picked=[...cards.children].find(card=>field.value&&card.lastChild.textContent===field.value)?.dataset.move||'';mark();
        };
        cards.hidden=!s.cards;cards.setAttribute('aria-label',kit.show);
        const toggle=btn('',()=>{s.cards=cards.hidden;cards.hidden=!s.cards;name()},'sgc-mid');
        const name=()=>{toggle.textContent=cards.hidden?'수 보기':'수 접기';toggle.setAttribute('aria-expanded',!cards.hidden)};
        for(const [move,gist] of Object.entries(last.moves))if(gist){
            const words=live(node('span'),uid,source,'move.'+move);
            const card=btn('',()=>{field.value=sim.typed=words.textContent;sim.picked=move;mark();field.focus({preventScroll:true})},'sgc-card');
            card.dataset.move=move;
            card.append(node('b','',branch(sim.kind,move)),words);cards.append(card);
        }
        const answer=btn('응수',()=>{
            const value=field.value.trim();
            if(!value)return question((sim.kind==='parley'?'사신이 할 말을':'이번 판의 수를')+' 입력하세요.');
            askRound(value,sim.picked);
        },'sgc-dark');
        field.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();answer.click()}};
        line.append(field,toggle,answer);f.append(line,cards);name();mark();
    }
    f.append(links);dialog.append(f);
    const first=scroll&&[...list.querySelectorAll('.sgc-bubble')].at(sim.rounds.length>1?-2:-1);
    if(first)body.scrollTop+=first.getBoundingClientRect().top-body.getBoundingClientRect().top-14;
    else body.scrollTop=body.scrollHeight;
}
function showOutcome(body,sim,record,cell=k=>node('div','',sim.result[k])){
    const kit=sims[sim.kind],text=typeof record==='string';
    if(text)body.append(node('h4','',kit.name+' 결착'));
    body.append(node('div','sgc-outcome',sim.result.outcome));
    for(const [k,name] of Object.entries(kit.fields))if(sim.result[k]){
        const r=node('div','sgc-fact');r.append(node('span','',name),cell(k));body.append(r);
    }
    const rounds=text?record.match(/(\d+)판/)?.[1]:sim.rounds.length-1;
    if(rounds)body.append(disclosure('대화 기록 · '+rounds+'판',text?node('div','sgc-text',record.split('\n').slice(1).join('\n')):record));
}
function simResult(){
    const s=session,sim=s.sim,kit=sims[sim.kind],i=sim.rounds.length-1,uid='sim-'+i,source=roundFields({...sim.rounds[i],result:sim.result});
    const body=sheet(kit.name+' 결착',s.country+' · '+sim.foe,kit.seal),home=()=>edictView(sim.uid);
    dialogBack=home;
    body.append(simBars(sim));
    const list=node('div','sgc-thread');simTalk(list,sim);
    showOutcome(body,sim,list,k=>live(node('div'),uid,source,'result.'+k));
    translationTools(body,source,uid,simResult,{edit:false});
    const f=footer(btn('초기화',()=>question('결과를 버리시겠습니까?',()=>{if(usable()&&session===s)dropSim(home)}),'sgc-light'),
        btn('삽입',()=>insertStage(stageAt(sim.uid),finished(sim)),'sgc-dark')),links=node('div','sgc-links');
    links.append(btn('돌아가기',home,'sgc-link'));f.append(links);
}

function shown(source,tr,key){
    const p=prefs(context());
    return renderText(source[key],p.translateTo&&tr?.target===p.translateTo?tr.values[key]:null,p.trDisplay);
}
const attach=(uid,translation)=>append(context(),{kind:'translation',id:session.item.id,uid,...translation});
// ---- Translation -------------------------------------------------------------
// Everything on screen that has a translation registers here. When one arrives, only that
// text changes: what is being typed, opened or asked for meanwhile is left alone.
let watched=[];
const partial=new Map(),jobs=new Map(),troubles=new Map();
// An inbox has no active session. Keep the translation associated with each
// letter's own read operation, including jobs completed after leaving detail.
const headings=new Map();
let headingTimer;
function paintHeading(el,row,c,p){
    const msg=c.chat[row.mail.at-1],display=msg?.extra?.display_text;
    const tr=partial.get(row.mail.source)||row.saved;
    if(row.painted&&row.display===display&&row.tr===tr&&row.mode===p.trDisplay&&
        row.target===p.translateTo&&row.lang===p.language)return;
    Object.assign(row,{painted:true,display,tr,mode:p.trDisplay,target:p.translateTo,lang:p.language});
    const text=row.prefix+displayMailTitle(row.mail,msg,tr,p);
    if(el.textContent!==text)el.textContent=text;
}
function refreshHeadings(){
    const c=context(),p=prefs(c);
    for(const [el,row] of headings){
        if(!el.isConnected)headings.delete(el);
        else paintHeading(el,row,c,p);
    }
    if(!headings.size){clearInterval(headingTimer);headingTimer=null}
}
function mailHeading(el,mail,item,prefix=''){
    const row={mail,prefix,saved:item?.translations.get(mail.source)};
    const c=context();
    paintHeading(el,row,c,prefs(c));
    if(['상소','보고문'].includes(mail.kind)){
        headings.set(el,row);
        // display_text may change without a SillyTavern event. Observe only
        // mounted titles and stop once the last one disappears.
        headingTimer??=setInterval(refreshHeadings,500);
    }
    return el;
}
function watch(el,uid,draw){
    const entry={el,uid,draw,fresh:true};
    // A new element is not on the page yet. Give it a moment before it counts as gone.
    setTimeout(()=>entry.fresh=false);
    watched=watched.filter(w=>w.fresh||w.el.isConnected);watched.push(entry);
    draw();return el;
}
const live=(el,uid,source,key)=>watch(el,uid,()=>{el.textContent=shown(source,trOf(uid),key)});
const simRound=(sim,uid)=>sim?.rounds[String(uid).slice(4)];
const isSim=uid=>String(uid).startsWith('sim-');
function trOf(uid){
    const s=session;
    if(!s||uid==null)return;
    return partial.get(uid)||(uid==='plans'?s.plansTr:uid==='review'?s.reviewTr:
        isSim(uid)?simRound(s.sim,uid)?.tr:s.item.translations.get(uid));
}
// Redraw what is on screen. The line being read stays in place, however long the new text is.
function steady(draw){
    const places=[dialog,popup].filter(d=>d.open).map(d=>d.querySelector('.sgc-body')).filter(Boolean).map(body=>{
        const top=el=>el.getBoundingClientRect().top-body.getBoundingClientRect().top;
        const el=[...body.querySelectorAll('.sgc-bubble')].findLast(b=>top(b)<30);
        return {body,el,top,was:el?top(el):0};
    });
    draw();
    for(const {body,el,top,was} of places)if(el?.isConnected)body.scrollTop+=top(el)-was;
}
const refresh=uid=>steady(()=>{for(const w of [...watched])if(w.uid===uid&&w.el.isConnected)w.draw()});
// If the translation connection itself is the reason, name it.
function translationTrouble(){
    const c=context(),id=prefs(c).translateConn;
    if(!id)return '';
    try{checkProfile(c,id);return ''}
    catch(e){return '번역 연결 프로필 확인 · '+e.message+' '}
}
function keepTranslation({uid,id,owner,target,round},values){
    const tr={target,values};
    if(uid==='plans'||uid==='review'){if(owner===session){owner[uid+'Tr']=tr;remember(owner)}return}
    if(isSim(uid)){
        if(!round||simRound(owner.sim,uid)!==round)return;
        round.tr=tr;
        const slot=getSim(context()),kept=slot?.uid===owner.sim.uid&&simRound(slot,uid);
        if(kept)kept.tr=structuredClone(tr);
    }else{
        append(context(),{kind:'translation',id,uid,...tr});
        for(const row of headings.values())if(row.mail.id===id&&row.mail.source===uid)row.saved=tr;
        refreshHeadings();
    }
    save();
    if(session?.item.id===id)reloadSession(false);
}
// One after another, behind whatever the user does next.
let line=Promise.resolve();
function queueTranslation(uid,source){
    const p=prefs(context());
    if(!p.translateTo||jobs.has(uid)||!Object.keys(source).length)return;
    const job={uid,source,id:session.item.id,owner:session,round:isSim(uid)?simRound(session.sim,uid):null,
        scope:scope(context()),target:p.translateTo,ac:new AbortController()};
    jobs.set(uid,job);troubles.delete(uid);refresh(uid);
    line=line.then(()=>work(job));
}
async function work(job){
    const {uid,ac}=job,p=prefs(context());
    const alive=()=>!ac.signal.aborted&&jobs.get(uid)===job&&job.scope===scope(context());
    if(!alive())return;
    const old=session===job.owner?trOf(uid):null,values={...(old?.target===job.target?old.values:{})};
    const cut=new AbortController();
    ac.signal.addEventListener('abort',()=>cut.abort());
    let got=false,timer;
    const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>cut.abort(),p.waitSeconds*1000)};
    wait();
    try{
        await translate(context(),p,job.source,cut.signal,part=>{
            if(!alive())return;
            Object.assign(values,part);got=true;wait();
            if(session===job.owner){partial.set(uid,{target:job.target,values:{...values}});refresh(uid)}
        });
    }catch{
        if(alive())troubles.set(uid,(cut.signal.aborted?`번역 대기 시간 ${p.waitSeconds}초를 넘겼습니다. `:'번역에 실패했습니다. ')+
            translationTrouble()+(got?'받은 곳까지만 표시합니다.':'원문을 유지합니다.'));
    }finally{clearTimeout(timer)}
    // Two writes at once would race. Let an insertion finish first.
    while(saving)await new Promise(done=>setTimeout(done,60));
    const ok=alive();
    if(jobs.get(uid)===job){jobs.delete(uid);partial.delete(uid)}
    if(!ok)return;
    if(got)keepTranslation(job,values);
    refresh(uid);
}
function stopTranslations(){
    for(const job of jobs.values())job.ac.abort();
    jobs.clear();partial.clear();troubles.clear();
}
// `back` redraws the screen the bar is on. `edit` is off where a correction has no place.
function translationTools(parent,source,uid,back,{edit=true}={}){
    const p=prefs(context());
    if(!p.translateTo)return;
    const bar=node('div','sgc-translate');
    watch(bar,uid,()=>{
        if(jobs.has(uid))return bar.replaceChildren(node('span','sgc-hint','번역 중…'));
        const valid=trOf(uid)?.target===p.translateTo;
        const again=btn(valid?'재번역':'번역',()=>{if(usable()&&!busy())queueTranslation(uid,source)},'sgc-link');
        const fix=valid&&edit&&btn('번역 수정',()=>{
            if(active)tell('먼저 진행 중인 요청을 마쳐 주세요.');else editTranslation(parent,source,uid,back);
        },'sgc-link');
        bar.replaceChildren(...[troubles.has(uid)&&node('span','sgc-hint',troubles.get(uid)),again,fix].filter(Boolean));
    });
    parent.append(bar);
}
function editTranslation(parent,source,uid,back){
    const target=prefs(context()).translateTo,tr=trOf(uid),inPopup=parent.closest('dialog')===popup,boxes={},owner=session;
    const body=inPopup?popupSheet('번역 수정','譯',popup.classList.contains('sgc-public')?'sgc-public':''):sheet('번역 수정',target,'譯');
    if(!inPopup)dialogBack=back;
    for(const [key,value] of Object.entries(source)){
        const box=boxes[key]=input('번역문',tr.values[key]||'',value.length>90?5:2);
        body.append(node('p','sgc-hint',value),box);
    }
    footer(btn('취소',back,'sgc-light'),btn('저장',()=>{
        if(!usable()||replay(context()).version!==session.version)return tell('기록이 변경되었습니다.');
        const values=Object.fromEntries(Object.entries(boxes).map(([k,b])=>[k,b.value.trim()]));
        if(Object.values(values).some(x=>!x))return tell('빈 번역문이 있습니다.');
        keepTranslation({uid,id:session.item.id,owner,target},values);back();
    },'sgc-dark'));
}
// ---- Plans and national power --------------------------------------------------
// 정수 正手. Only the hanja of a gamble is red.
function kindMark(kind){
    if(kind==='응수타진')return node('span','sgc-kind',kind);
    const el=node('span','sgc-kind',kind+'(');
    el.append(node('span',kind==='승부수'?'sgc-hanja sgc-gamble':'sgc-hanja',(HANJA[kind]||'')+')'));
    return el;
}
function changeRows(label,changes){
    const row=node('div','sgc-change-row'),values=node('div');
    for(const change of changes){
        const [value,detail]=changeParts(change),line=node('div','',value);
        if(detail)line.append(node('span','',detail));
        values.append(line);
    }
    row.append(node('span','',label),values);
    return row;
}
// The figures of one country as they hold now: the last status window with every execution
// that it has not taken in yet.
function figures(country){
    const state=standing(context()),row=state?.scores?.[country];
    return {state,row:row?.some(Number.isInteger)?row:null};
}
// What carrying out a card would do, as lines for the screen. Nothing here is fixed, drawn or
// saved. `blocked` tells that the card cannot be carried out as it stands.
function effectBox(link,country,inDocument=false){
    const box=node('div','sgc-effect'),{state,row}=figures(country),bad=flaw(link);
    if(bad){box.append(node('p','sgc-warn',bad));return {box,blocked:true}}
    if(!row){
        box.append(node('p','sgc-warn','국력 수치를 확인할 수 없습니다.'));
        return {box};
    }
    const seen=preview(link,row),gamble=link.kind==='승부수';
    if(seen.reason){
        box.append(node('p','',effectText(link)),node('p','sgc-warn',seen.reason+' 본 RP의 상태창에 그 지표가 적힌 뒤에 집행할 수 있습니다.'));
        return {box,blocked:true};
    }
    box.append(inDocument?changeRows('예상 국력 변화',seen.changes):
        node('p','sgc-expected','예상 국력 변화　'+seen.changes.map(changeText).join(' · ')));
    if(gamble)box.append(node('p','sgc-hint','실패 확률 '+prefs(context()).failRate+'%'));
    if(state.legacy)box.append(node('p','sgc-hint','기존 10점 기준 환산'));
    return {box};
}
// One draw for one execution. It is made when the document is inserted and kept until that
// insertion is saved, so that a save that failed and is tried again cannot draw anew.
const rolls=new Map();
function rollKey(c,id,stage){
    let n=0;for(const ch of JSON.stringify([c.characters[c.characterId]?.avatar,stage.order?.plan?.card,stage.body]))n=Math.imul(n,31)+ch.codePointAt(0)|0;
    return 'samguk-roll:'+c.getCurrentChatId()+':'+id+':'+stage.uid+':'+(n>>>0).toString(36);
}
function drawFor(key,rate){
    let saved=rolls.get(key);
    try{saved??=JSON.parse(localStorage.getItem(key)||'null')}catch{}
    const roll=typeof saved?.roll==='number'&&saved.roll>=0&&saved.roll<1?saved.roll:Math.random();
    const fixed={roll,rate:Number.isInteger(saved?.rate)?saved.rate:rate};
    rolls.set(key,fixed);
    try{localStorage.setItem(key,JSON.stringify(fixed))}catch{}
    return fixed;
}
function forgetRoll(key){
    if(!key)return;
    rolls.delete(key);
    try{localStorage.removeItem(key)}catch{}
}
function indicators(plan,country){
    const box=node('div','sgc-bars'),scores=figures(country).row;
    for(const name of plan.stats){
        const n=scores?.[MEASURES.indexOf(name)];
        if(!Number.isInteger(n))continue;
        const line=node('div','sgc-measure'),track=node('i'),fill=node('b');
        fill.style.width=n/30*100+'%';track.append(fill);
        line.append(node('span','',name),track,node('span','',n+' / 30'));box.append(line);
    }
    return box;
}
function withPlans(done){
    if(!session.plans||session.cache!==cacheVersion)return run('plans','',done);
    done();
}
function strategyToggle(f,meetingMode){
    const s=session;
    function savePosition(){
        if(!panel.hidden&&panel.isConnected){
            s.trayTop=panel.scrollTop;s.footerTop=f.scrollTop;remember(s);
        }
    }
    const toggle=btn('책략',()=>{
        if(!panel.hidden){hide();return}
        withPlans(draw);
    },'sgc-mid');
    toggle.setAttribute('aria-expanded','false');
    f.querySelector('.sgc-row').append(toggle);
    const panel=node('div','sgc-strategies');panel.hidden=true;f.append(panel);
    function hide(){
        savePosition();s.trayOpen=false;remember(s);
        panel.hidden=true;toggle.setAttribute('aria-expanded','false');panel.replaceChildren();
    }
    function reposition(){
        if(!panel.isConnected||panel.hidden)return;
        const pick=panel.querySelector('[aria-expanded=true]');
        if(s.trayTop!=null)panel.scrollTop=s.trayTop;
        else if(pick)panel.scrollTop+=pick.getBoundingClientRect().top-panel.getBoundingClientRect().top-1;
        f.scrollTop=s.footerTop||0;
    }
    panel.addEventListener('scroll',()=>{if(!panel.hidden&&panel.isConnected)s.trayTop=panel.scrollTop});
    if(s.trayOpen&&s.plans&&s.cache===cacheVersion)draw();
    function draw(){
        if(!panel.isConnected||s!==session||!s.plans)return;
        s.trayOpen=true;toggle.setAttribute('aria-expanded','true');
        panel.hidden=false;panel.replaceChildren();
        const src=sourceFields('plans',s);
        // A card is told apart by its own name, never by its place, its kind or its figure.
        for(const p of s.plans){
            const link=linkOf(p),pick=btn('',()=>{
                const opening=choices.hidden;
                for(const other of panel.querySelectorAll('.sgc-pick')){
                    other.setAttribute('aria-expanded','false');other.nextElementSibling.hidden=true;
                }
                s.chosen=opening?p.id:null;
                if(opening){choices.hidden=false;pick.setAttribute('aria-expanded','true')}
                s.trayTop=null;reposition();savePosition();
            },'sgc-pick');
            pick.append(kindMark(p.kind),live(node('span'),'plans',src,p.id+'.title'));
            pick.setAttribute('aria-expanded',String(p.id===s.chosen));pick.dataset.card=p.id;
            const opinion=[btn('의견 제시',()=>run('draft',p.action,data=>{
                // How the question ends is up to the prompt. Nothing is added to it here.
                const tr=data.translation,translated=tr?.values?.text?{...tr,values:{text:speech(s.country,tr.values.text)}}:null;
                const text=speech(s.country,data.text);
                if(!text)return tell('책략 내용이 빠졌습니다. 의견 제시를 다시 눌러 주세요.');
                const next=suggestion(s.unsent,s.opinion,text);
                if(!text||next.value.length>2000)return tell('발언을 넣을 자리가 부족합니다. 입력한 내용을 줄여 주세요.');
                s.unsent=next.value;s.opinion=next;hide();
                const fill=()=>{
                    const field=dialog.querySelector('.sgc-speech textarea');
                    if(field){field.value=s.unsent;field.oninput();field.focus();field.scrollTop=field.scrollHeight}
                };
                if(!meetingMode)callCouncil();
                fill();
            }),'sgc-mid')];
            const passive=p.kind==='응수타진';
            const effect=passive?{box:node('div','sgc-effect','예상 국력 변화　없음')}:effectBox(link,s.country);
            const carry=btn('집행',()=>{savePosition();decide(p.action,link)},'sgc-dark');
            carry.disabled=!!effect.blocked;
            const choices=node('div','sgc-card-body'),main=node('div','sgc-analysis');
            main.append(live(node('div'),'plans',src,p.id+'.deal'),indicators(p,s.country));
            if(p.fit)main.append(live(node('div'),'plans',src,p.id+'.fit'));
            choices.append(main,effect.box,row(...opinion,carry));
            choices.hidden=p.id!==s.chosen;panel.append(pick,choices);
        }
        translationTools(panel,src,'plans',()=>{if(panel.isConnected)draw();else returnToPlans()});
        remember(s);requestAnimationFrame(reposition);
    }
    function returnToPlans(){
        if(!meetingMode)detail();
        else if(dialog.querySelector('.sgc-awaiting'))meeting();
        else talkView(lastTalk()?.uid);
        dialog.querySelector('footer .sgc-row .sgc-mid[aria-expanded="false"]')?.click();
    }
}
const popup=node('dialog','sgc-paper sgc-popup');
document.body.append(popup);
popup.addEventListener('click',e=>{
    // A stray tap outside must not throw away an answer that is on its way.
    if(e.target!==popup||active?.panel===popup)return;
    const box=popup.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)popup.close();
});
popup.onclose=()=>{
    if(popup.open)return;
    // A request started here ends here. Its late answer must not reach another screen.
    if(active?.panel===popup){active.abort();active=null}
    popup.replaceChildren();
};
function popupSheet(title,stamp,kind=''){
    const header=node('header'),heading=node('h2','',title),body=node('div','sgc-body'),status=node('div','sgc-status');
    const x=btn('×',()=>popup.close(),'sgc-x');x.setAttribute('aria-label',title+' 닫기');
    heading.append(node('span','sgc-seal',stamp));header.append(heading,x);
    status.setAttribute('role','status');
    popup.className='sgc-paper sgc-popup '+kind;popup.setAttribute('aria-label',title);
    popup.replaceChildren(header,body,status);
    return body;
}
function review(){
    if(!thread(session.item,session.mail).some(h=>meetingTask(h.task)))return;
    if(!session.review||!session.plans||session.cache!==cacheVersion)return run('review','',reviewSheet);
    reviewSheet();
}
function personReview(src,key){
    const body=node('div','sgc-commentary');
    return watch(body,'review',()=>{
        const original=src[key],text=shown(src,trOf('review'),key);
        // Parse original and translation separately when both are visible.
        const versions=text.startsWith(original+'\n\n')?[original,text.slice(original.length+2)]:[text];
        body.replaceChildren();
        for(const version of versions){
            const copy=node('div');
            for(const {heading,text,items} of reviewBlocks(version)){
                if(heading)copy.append(node('h4','',heading));
                if(text)copy.append(node('div','',text));
                if(items.length){
                    const list=node('ol');
                    items.forEach((item,i)=>{
                        const li=node('li','',item);
                        li.dataset.number='一二三四五六七八九十'[i]||String(i+1);
                        list.append(li);
                    });
                    copy.append(list);
                }
            }
            body.append(copy);
        }
    });
}
function reviewSheet(){
    const s=session,r=s.review;
    if(!r||!s.plans)return;
    const body=popupSheet('책략 검토','檢討','sgc-review-all'),src=sourceFields('review',{review:r}),titles=sourceFields('plans',s);
    const line=(parent,key)=>parent.append(live(node('div'),'review',src,key));
    const people=thread(s.item,s.mail).flatMap(h=>(h.speakers||[]).map((name,i)=>({name,...h.identities?.[i]})));
    if(r.people.length)body.append(node('h3','','등장인물의 생각과 말'));
    r.people.forEach(({name},i)=>{
        const p=people.findLast(x=>x.name===name||x.hanja===name||labelKo(x.name)===labelKo(name));
        const el=node('div','sgc-person'),identity=node('div','sgc-identity'),title=node('b','',p?.name||name);
        title.style.color=factionColor(s.country,p?.faction,p?.name||name);
        identity.append(title,node('span','',[labelKo(p?.house),labelKo(p?.faction)].filter(Boolean).join(' · ')));
        el.append(identity,personReview(src,'person'+i));body.append(el);
    });
    body.append(node('h3','','질문과 답'));
    r.qa.forEach((_,i)=>{
        const el=node('div','sgc-qa');
        el.append(live(node('strong'),'review',src,'q'+i));line(el,'a'+i);body.append(el);
    });
    s.plans.forEach((p,i)=>{
        const el=node('section','sgc-unit'),head=node('h3'),part=node('div','sgc-analysis');
        head.append(kindMark(p.kind),live(node('span'),'plans',titles,p.id+'.title'));
        for(const [k,label] of [['how','내용과 작동 방식'],['interests','목표와 이해관계'],['cost','실행 조건과 대가'],['failure','실패 조건']]){
            part.append(node('h4','',label));line(part,'analysis'+i+'.'+k);
        }
        el.append(head,part);body.append(el);
    });
    translationTools(body,src,'review',reviewSheet);
    if(!popup.open)popup.showModal();
    body.scrollTop=s.reviewTop||0;
    body.onscroll=()=>{if(body.isConnected&&popup.open)s.reviewTop=body.scrollTop};
}
const unsafe=s=>/\{\{|<\/?(?:script|state)\b|\[(?:SGK|EVENT):|^\s*\//im.test(s);
// Puts an answer on record and on screen. Returns what there is to translate.
function record(task,data,value,order){
    const s=session,a=s.item,c=context(),language=a.language||prefs(c).language;
    let ref,fields=data;
    if(task==='petition'){
        const {translation,translationFailed,...letter}=data;
        // Preserve the localized rendering independently of the canonical RP subject.
        letter.displayTitle=letter.title!==s.mail.title?{language,text:letter.title}:null;
        if(s.mail.context){
            letter.title=s.mail.context.title;
            letter.due=s.mail.context.due||s.mail.due;
        }
        letter.title=s.mail.title||letter.title;
        letter.due=s.mail.context?.due||s.mail.due||'';
        fields=letter;
        ref=append(c,{kind:'read',id:a.id,uid:s.mail.uid,data:letter,language});
    }else if(task==='edict'){
        order={...order,signer:data.signer||'',issuer:data.issuer||'',recipient:data.recipient||''};
        ref=append(c,{kind:'scene',id:a.id,mailUid:s.mail.uid,name:orderName(order,data.country),country:data.country,task,language,beats:[data.body],order,full:1});
        // The rounds played with the replaced document are void.
        if(getSim(c)?.id===a.id)setSim(c,null);
    }else{
        const beats=[...data.beats],speakers=data.messages.map(m=>m.speaker);
        const royalLine=task==='open'?data.royalLine:task==='speak'?value:'';
        if(royalLine){beats.unshift(crown(data.country,royalLine));speakers.unshift(ruler(data.country))}
        if(task==='speak'){s.unsent='';s.opinion=null}
        ref=append(c,{kind:'scene',id:a.id,mailUid:s.mail.uid,name:taskNames[task],country:data.country,task,language,
            beats,speakers,identities:[...(royalLine?[{}]:[]),...data.messages.map(({country,house,faction,hanja})=>({country,house,faction,hanja}))],royalLine,due:data.due,full:2,...(data.named.length?{named:data.named}:{})});
    }
    const uid=ref.n;
    if(data.translation)attach(uid,data.translation);
    reloadSession(task!=='edict');
    if(meetingTask(task))s.decision=null;
    if(task==='petition')detail();
    else if(task==='edict')edictView(uid);
    else talkView(uid,task==='speak'||task==='debate');
    return {uid,source:sourceFields(task,fields)};
}
async function run(task,value='',after,options={}){
    if(active||settings?.busy())return tell('먼저 진행 중인 요청을 마쳐 주세요.');
    if(!usable()||!session)return close();
    if(busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    if(!ready(task==='petition'?'':session.country))return tell(blocked);
    if(unsafe(value))return tell('명령어나 태그 없이 일반 문장으로 적어 주세요.');
    const view=replay(context());
    if(view.version!==session.version)return tell('현안이 변경됐어요. 서신함에서 다시 열어 주세요.');
    if(retiredKind(session.mail.kind)||retiredKind(options.order?.form))return detail();
    // The mood, the customs and the roster all hang on the country, so it has to be known first.
    if(!session.country&&(meetingTask(task)||task==='draft'))return run('country','',()=>run(task,value,after,options));
    if(meetingTask(task)){
        const started=thread(session.item,session.mail).some(h=>meetingTask(h.task));
        if(task==='open'&&started)return detail();
        if(task==='debate'&&!started)return;
        if(task==='open')beginCouncil(session);
    }
    options.begin?.();
    const s=session,panel=front(),p=prefs(context()),ac=active=Object.assign(new AbortController(),{panel});
    // The way out of a debate stays open. It asks before anything is lost.
    const controls=[...panel.querySelectorAll('button:not(.sgc-x,.sgc-out),textarea,select,input')].filter(b=>!b.disabled);
    controls.forEach(b=>b.disabled=true);
    const apart=p.translateTo&&p.translateWhen==='auto'&&!inlineMode(p);
    let expired=false,version=view.version,continuation,note='';
    const timer=setTimeout(()=>{expired=true;ac.abort()},p.waitSeconds*1000);
    tell(taskNames[task]+' 진행 중…');
    function ensure(){
        if(!usable()||active!==ac||session!==s||!panel.open||ac.signal.aborted||busy()||replay(context()).version!==version)
            throw Error('대화나 기록이 바뀌어 중단했어요.');
    }
    try{
        const data=await (options.ask||ask)({context,session:s,task,input:value,view,ensure,signal:ac.signal,talk:options.talk,order:options.order,uid:options.uid});
        ensure();
        // These words go into the input field, so they have to be in their final language.
        if(task==='draft'&&apart){
            tell('번역 중…');
            try{data.translation={target:p.translateTo,values:await translate(context(),p,{text:data.text},ac.signal)}}
            catch{
                if(!expired)ensure();
                data.translationFailed=true;
            }
        }
        // The model decides how many lines it writes. Say so instead of asking again.
        const wanted=data.messages&&p.lineCounts[task];
        if(data.messages?.length<wanted)note=`발언 ${wanted}개를 요청해 ${data.messages.length}개를 받았습니다. `;
        if(data.dropped)note+=`군의 인물 명단이나 캐릭터 시트로 확인되지 않아 나올 수 없는 화자의 발언 ${data.dropped}개는 뺐습니다. `;
        if(data.translationFailed)note+=task==='draft'?'번역을 받지 못해 원문을 넣었습니다. '+translationTrouble():
            '번역을 받지 못해 원문을 표시합니다. 번역 버튼으로 다시 시도하세요.';
        let kept;
        if(data.country)s.country=data.country;
        s.cache=cacheVersion;
        // These are tab-local drafts, never world records.
        if(task==='plans'||task==='review'){
            if(data.plans){
                s.plans=data.plans;s.plansTr=data.translation;s.chosen=null;s.trayTop=0;
                s.review=null;s.reviewTop=0;s.reviewTr=null;
                if(task==='review'&&apart&&!data.translation)queueTranslation('plans',sourceFields('plans',s));
            }
            if(task==='review'){s.review=data.review;s.reviewTr=data.translation}
            remember(s);
            kept={uid:task,source:sourceFields(task,task==='review'?{review:s.review}:data)};
        }else if(options.store||!['country','draft'].includes(task)){
            kept=options.store?options.store(data):record(task,data,value,options.order);
            save();
        }
        continuation=()=>{
            tell('');
            if(apart&&kept&&!data.translation)queueTranslation(kept.uid,kept.source);
            if(kept?.next)kept.next();else after?.(data);
            if(note&&!active)tell(note);
        };
    }catch(e){
        if(ac===active&&panel.open){
            tell(expired?`요청 대기 시간 ${p.waitSeconds}초를 넘겼습니다. 고급에서 대기 시간을 늘리거나 다시 요청하세요.`:
                ac.signal.aborted?'요청이 중단됐어요. 다시 요청해 주세요.':e.message);
            const parent=panel.querySelector('.sgc-status');
            if(parent){
                parent.append(btn('다시 요청',()=>run(task,value,after,options),'sgc-link'));
                if(e.rejectedText&&!ac.signal.aborted)parent.append(disclosure('기록되지 않은 응답',node('div','sgc-text',e.rejectedText)));
                parent.scrollIntoView?.({block:'nearest'});
            }
        }
    }finally{
        clearTimeout(timer);
        if(active===ac){
            active=null;controls.forEach(b=>b.disabled=false);
            if(s===session&&usable())continuation?.();
        }
    }
}
function notify(op){
    if(!op?.letter||!Object.hasOwn(NOTICE,op.letter.kind))return;
    const id=signature(context());
    if(lastNotice===id)return;
    lastNotice=id;dismiss();
    const m=replay(context()).letters.find(x=>x.uid===op.n);
    if(!m)return;
    notice=node('div','sgc-note');notice.setAttribute('role','status');
    const panel=node('div','sgc-notice-text');
    const show=btn('펼쳐보기 〉',()=>{if(id===signature(context()))openBox(op.n);else dismiss()});
    panel.append(node('span','',m.kind==='보고문'?mailTitle(m)+'가 올라왔습니다.':NOTICE[m.kind]),mailHeading(node('small'),m),row(show,btn('미루기',dismiss)));
    notice.append(node('span','sgc-knot'),panel);document.body.append(notice);
}
const insertion='samguk_royal_progress';
function inject(text=''){
    const c=context();
    if(text||c.extensionPrompts?.[insertion]?.value)c.setExtensionPrompt(insertion,text,1,prefs(c).depth,false,0);
}
function reset(){
    stopTranslations();
    if(dialog.open)close();
    dismiss();
}
function sync(){
    const c=context(),existing=document.querySelector('#chat .sgc-order');
    listen(isEnabled(c));
    if(!listening){
        generation=waitingReply=null;
        settings?.abort();reset();inject();
        clearInterval(headingTimer);headingTimer=null;headings.clear();watched=[];
        existing?.remove();settings?.refresh();return;
    }
    const on=canOpen(c);
    if(notice&&(!on||lastNotice!==signature(c)))dismiss();
    if(dialog.open&&!usable())close();
    if(!on){existing?.remove();inject();settings?.refresh();return}
    const i=c.chat.findLastIndex(m=>!m.is_user&&!m.is_system);
    const edit=i<0?null:document.querySelector('#chat .mes[mesid="'+i+'"] .mes_buttons .mes_edit');
    // The atlas keeps 圖 immediately before the pencil. Leave its slot intact.
    const anchor=edit?.previousElementSibling?.classList.contains('tm-mes-btn')?edit.previousElementSibling:edit;
    if(!anchor)existing?.remove();
    else if(!existing||existing.nextElementSibling!==anchor){
        const seal=existing||btn('命',home,'mes_button sgc-order interactable');
        seal.title='왕명 · 서신함';seal.setAttribute('aria-label',seal.title);anchor.before(seal);
    }
    settings?.refresh();
}
const listeners=[];
function track(name,fn){if(ev[name])listeners.push([ev[name],fn])}
function markEligible(c,m){
    if(m&&m===c.chat.at(-1)&&!m.is_user&&!m.is_system&&flags(c).every(Boolean)&&stateIn(m))
        (m.extra??={}).samgukEligible=chain(c.chat).at(-1);
}
function accept(i,submitted){
    const c=context();
    if(!isEnabled(c)||!flags(c).every(Boolean)||i!==c.chat.length-1)return;
    mend(i);
    markEligible(c,c.chat[i]);
    const op=receive(context(),i,submitted);
    if(op){save();notify(op);sync()}
}
// The first status window after an execution has to start from the settled figures. Where the
// reply still shows one as it stood before, that number is set right in the message itself.
function mend(i){
    const c=context(),fixed=reconcile(c,i);
    if(!fixed.length)return false;
    markEligible(c,c.chat[i]);
    c.updateMessageBlock?.(i,c.chat[i]);
    c.saveChat?.();
    window.toastr?.info('상태창을 집행 확정 수치로 바로잡았습니다 · '+fixed.map(w=>w.nation+' '+w.stat+' '+w.before+'→'+w.after).join(', '));
    return true;
}
// Slash commands such as /inject can end before a generation actually starts.
track('GENERATION_STARTED',(type,options,dry)=>{
    if(dry||type==='quiet'||type==='impersonate')return;
    generation=waitingReply=null;reset();settings?.abort();inject();
});
track('GENERATION_AFTER_COMMANDS',(type,options,dry)=>{
    if(dry||type==='quiet'||type==='impersonate')return;
    const c=context();
    if(!canOpen(c)||!flags(c).every(Boolean))return;
    const skip=['swipe','regenerate','continue'].includes(type)&&!c.chat.at(-1)?.is_user?1:0;
    const submitted=replay(c,Math.max(0,c.chat.length-skip));
    waitingReply=null;
    generation={scope:scope(c),submitted,before:signature(c)};
    if(latest({...c,chat:c.chat.slice(0,c.chat.length-skip)}))inject(rpPrompt(submitted,prefs(c).pieces));
});
// MESSAGE_RECEIVED can be deferred by other async listeners even after the UI
// unlocks. Pair both signals with this exact reply, never with the next one.
function finishReply(g,m){
    const c=context();
    if(g.scope!==scope(c)||!canOpen(c)||!flags(c).every(Boolean)||!m||m!==c.chat.at(-1)||m.is_user||m.is_system)return;
    accept(c.chat.length-1,g.submitted);
}
track('GENERATION_STOPPED',()=>{generation=waitingReply=null;inject();sync()});
track('MESSAGE_RECEIVED',(i,type)=>{
    const c=context(),m=c.chat[i];
    if(!m||m.is_user||m.is_system||m.extra?.samgukCouncil)return;
    if(m.extra?.samguk_opening){accept(i);return}
    if(['quiet','command','first_message','extension','impersonate'].includes(type))return;
    if(generation){generation.message=m;return}
    const g=waitingReply;
    if(g&&m===g.target&&g.signature===signature(c)){
        waitingReply=null;
        finishReply(g,m);sync();
    }
});
track('GENERATION_ENDED',()=>{
    const g=generation;
    inject();
    if(!g)return;
    const c=context(),last=c.chat.at(-1);
    const aborted=host.streamingProcessor?.abortController?.signal?.aborted;
    const endStamp=signature(c);
    setTimeout(()=>{
        if(generation!==g)return;
        generation=null;
        if(!aborted&&g.scope===scope(context())&&context().chat.at(-1)===last){
            if(g.message)finishReply(g,g.message);
            else if(last&&!last.is_user&&!last.is_system&&endStamp!==g.before){
                markEligible(context(),last);waitingReply={...g,target:last,signature:endStamp};
            }
        }
        sync();
    },0);
});
track('CHAT_CHANGED',()=>{generation=waitingReply=null;inject();settings?.abort();reset();sync()});
for(const name of ['MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_UPDATED']){
    track(name,()=>{
        // A display-only translation update must not dismiss a notice or erase a draft.
        if(name==='MESSAGE_UPDATED'&&(notice||dialog.open)&&
            signature(context())===(dialog.open?panelId:lastNotice)){
            refreshHeadings();sync();return;
        }
        waitingReply=null;reset();sync();
    });
}
// Closing the tab in the middle of a debate loses the round being asked for.
function beforeUnload(e){if(guard&&active)e.preventDefault()}
let timer,lateTimer,listening=false;
function schedule(){clearTimeout(timer);timer=setTimeout(sync,80)}
for(const name of ['CHAT_LOADED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MORE_MESSAGES_LOADED','APP_READY'])track(name,schedule);
function checkClick(e){
    if(e.target.closest?.('#qr--bar,.qr--button,.qr--buttons,#send_but,#options,[data-qr--key],.qr--buttons-container')){
        schedule();clearTimeout(lateTimer);lateTimer=setTimeout(sync,650);
    }
}
const formObserver=new MutationObserver(([change])=>{if(change.target.classList.contains('script_success'))schedule()});
const toastObserver=new MutationObserver(list=>{
    if(list.some(change=>[...change.addedNodes].some(n=>n.id==='toast-container'||n.classList?.contains('toast'))))schedule();
});
// While paused, only settings remain live. Repeated toggles never duplicate subscriptions.
function listen(on){
    if(listening===on)return;
    listening=on;
    for(const [name,fn] of listeners){
        if(on)bus.on(name,fn);
        else bus.removeListener(name,fn);
    }
    if(on){
        window.addEventListener('beforeunload',beforeUnload);
        document.addEventListener('click',checkClick,true);
        const form=document.getElementById('form_sheld');
        if(form)formObserver.observe(form,{attributes:true,attributeFilter:['class']});
        toastObserver.observe(document.body,{childList:true});
    }else{
        window.removeEventListener('beforeunload',beforeUnload);
        document.removeEventListener('click',checkClick,true);
        formObserver.disconnect();toastObserver.disconnect();
        clearTimeout(timer);clearTimeout(lateTimer);
    }
}
if(ev.SETTINGS_UPDATED)bus.on(ev.SETTINGS_UPDATED,schedule);
mountSettings({blocked:()=>active||saving||busy(),transact,mend,saveHook:toggleOnly=>{
    if(!toggleOnly){cacheVersion++;clearStrategyCache();if(session)clearCards(session)}
    sync();
}})
    .then(obj=>{settings=obj;sync()}).catch(e=>tell(e.message));
sync();


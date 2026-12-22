import {lastDraft,restoreDraft,writeDraft,resumeLabel} from './drafts.js';
import {archiveEntries,archiveLabel,openArchive} from './archive.js';
import {inlineMail} from './mail-view.js';
import {routes,category,mailTitle,mailSeal,forms,formsFor,firstDecision,orderName,meetingTask,thread,describe,suggestion,linesOf,messageFields} from './flow.js';
import * as host from '../../../../script.js';
import {sourceFields,renderText,inlineMode,displayMailTitle,displayDeadline,editableText} from './language.js';
import {prepareInsert,prepareDefer,prepareDismiss,commit,persist,changeInjection} from './ledger.js';
import {prefs,isEnabled,ask,latest,standing,crown,speech,checkSpace,translate,checkProfile,taskNames} from './council.js';
import {HANJA,MEASURES,linkOf,flaw,preview,settle,changeText,changeParts,effectText,recordText} from './power.js';
import {rpPrompt} from './prompts.js';
import {activeFlags as flags,scope,signature,chain,stateIn,append,replay,receive,getStore,forecastUid,NOTICE} from './ledger.js';
import {mountSettings} from './settings.js';
import {countries} from './affairs.js';
import {ruler,minister} from './people.js';
import {labelKo,familyMark,factionColor,reviewBlocks,storageKey,restore,remember as rememberTray,forget,clearStrategyCache} from './court-ui.js';
const context=()=>SillyTavern.getContext();
const {eventSource:bus,eventTypes:ev}=context();
const dialog=document.createElement('dialog');
dialog.className='sgc-paper';
document.body.append(dialog);
let saving=false,active=null,settings,generation,waitingReply,currentView,session,panelId,cacheVersion=0;
const canOpen=(c=context())=>isEnabled(c)&&(flags(c).every(Boolean)||!!getStore(c).journal.length)&&!c.groupId&&!!c.getCurrentChatId()&&c.characterId!=null;
const ready=(country='')=>{
    const c=context(),current=latest(c);
    return flags(c).every(Boolean)&&!!current&&(!country||countries.includes(country));
};
const blocked='국가·책략 규약과 최신 5국 상태창이 필요합니다.';
const busy=()=>!!(host.isGenerating?.()||host.is_send_press||generation);
const usable=()=>canOpen()&&panelId===signature(context());
function node(tag,cls,text) {
    const n=document.createElement(tag);
    if(cls) n.className=cls;
    if(n.matches('.sgc-seal,.sgc-badge,.sgc-hanja,.sgc-kind,.sgc-order'))n.translate=false;
    if(text!=null)n.textContent=text;
    return n;
}
function btn(label,fn,cls='') {
    const b=node('button',cls,label);
    b.type='button';
    b.addEventListener('click',()=>{if(!b.disabled&&!saving)fn();});
    return b;
}
// The paper owns the scroll. Older WebViews need a height fallback for text fields.
function fitField(field){
    if(globalThis.CSS?.supports?.('field-sizing','content')||!field.isConnected)return;
    const paper=field.closest('dialog'),pos=paper?.scrollTop;
    field.style.height='auto';
    field.style.height=(field.scrollHeight+2)+'px';
    if(paper)paper.scrollTop=pos;
}
function input(label,val,rows=3){
    const x=node('textarea');x.rows=rows;x.value=val;x.setAttribute('aria-label',label);
    if(!globalThis.CSS?.supports?.('field-sizing','content')){
        x.addEventListener('input',()=>fitField(x));
        requestAnimationFrame(()=>fitField(x));
    }
    x.placeholder=label;return x;
}
function row(...parts){const r=node('div','sgc-row');r.append(...parts);return r;}
let dialogBack;
function close(){
    dialog.onscroll=null;
    clearTimeout(session?.timer);
    if(popup.open)popup.close();
    document.querySelector('dialog.sgc-confirm')?.close();
    active?.abort();
    active=null;
    dialog.close();
    dialog.replaceChildren();
    session=null;
}
const front=()=>popup.open?popup:dialog;
function tell(message){
    const msg=front().querySelector('.sgc-status');
    if(msg && dialog.open)msg.textContent=message;
    else window.toastr?.warning(message);
}
function sheet(title,sub='삼국시대',stamp='王命'){
    dialog.onscroll=null;
    dialog.classList.remove('sgc-meeting','sgc-proposal','sgc-document');dialogBack=()=>leave(close);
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
// One sheet for incoming letters and issued documents. Keep navigation and
// translation controls outside the ruled page, even while the body scrolls.
function documentSheet(title,country,back){
    const body=sheet(title);
    dialog.classList.add('sgc-document');
    dialogBack=back;
    const header=dialog.querySelector('header');
    const nav=node('nav','sgc-paper-tools'),tools=node('div','sgc-paper-options');
    nav.append(tools,header.querySelector('.sgc-x'));
    const heading=node('h2','sgc-paper-title',title);
    heading.translate=false;
    header.replaceChildren(heading);
    header.before(nav);
    const ridge=dialog.querySelector('.sgc-ridge');
    ridge.dataset.country=country;
    ridge.setAttribute('aria-hidden','true');
    return {body,tools,back:btn('돌아가기',back,'sgc-link sgc-doc-back')};
}
function senderStamp(label){
    const seal=node('span','sgc-sender-stamp');
    seal.translate=false;
    seal.setAttribute('role','img');
    seal.setAttribute('aria-label',label);
    const chars=Array.from(label);
    const side=Math.ceil(Math.sqrt(chars.length));
    seal.style.setProperty('--side',side);
    const rows=Math.ceil(chars.length/side);
    for(let i=rows;i>0;i--){
        const row=node('span');
        for(const ch of chars.splice(0,Math.ceil(chars.length/i)))row.append(node('span','',ch));
        seal.append(row);
    }
    return seal;
}
// A small window over the screen. Without `yes` it only tells something.
function question(message,yes,decline){
    const box=node('dialog','sgc-confirm');
    box.append(node('p','',message));
    const no=btn(yes?'아니오':'확인',()=>{box.close();decline?.()});
    box.onclick=e=>{
        const b=box.getBoundingClientRect();
        if(e.target===box&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))box.close();
    };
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
    settings?.refresh();notify();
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
    }finally{saving=false;settings?.refresh();notify()}
}
function home(){
    if(active||!canOpen())return;
    panelId=signature(context());session=null;
    const body=sheet('조정','삼국시대','朝廷');
    body.append(route('서신함','書函',()=>openBox()),route('내정','內政',()=>propose(true)));
    dialogBack=close;
}
function openBox(uid){
    if(active||!canOpen())return;
    panelId=signature(context());session=null;
    const view=replay(context());
    if(uid)return selectMail(uid,close);
    const body=sheet('서신함','삼국시대','書');
    const inbox=[...view.letters,...archiveEntries(view)].filter(m=>!m.royal).sort((a,b)=>a.uid-b.uid);
    if(!inbox.length)body.append(node('p','sgc-hint','아직 도착한 서신이 없습니다.'));
    for(const m of [...inbox].reverse()){
        const a=view.cases.get(m.id),{awaiting,due}=describe(a,m);
        const phase=a.closed?archiveLabel(a):awaiting?'삽입 대기':m.body?'작성 중':m.deferred?'미룸':'미개봉';
        const link=route('','',()=>selectMail(m.uid,openBox));
        mailStatus(link.lastChild,m,a,[a.country,phase],due);
        mailHeading(link.firstChild,m,a,mailTitle(m)+'　');
        body.append(link);
    }
    footer(btn('돌아가기',home,'sgc-light'));
    dialogBack=home;
}
function propose(focusInput=false){
    const back=home,royal=true;
    const body=sheet('내정','조정','內政');
    dialog.classList.add('sgc-proposal');
    const view=replay(context()),recent=view.letters.at(-1);
    let nation=recent?.country||'';
    const lands=node('div','sgc-lands');
    lands.setAttribute('role','group');lands.setAttribute('aria-label','국가 선택');
    const choose=country=>{
        nation=country;
        for(const b of lands.children)b.setAttribute('aria-pressed',String(b.dataset.country===country));
    };
    for(const country of countries){
        const b=btn(({당나라:'당',왜국:'왜'})[country]||country,()=>choose(country));
        b.dataset.country=country;b.setAttribute('aria-label',country);lands.append(b);
    }
    choose(nation);
    const field=input('조정에 올릴 안건','',5);
    field.maxLength=12000;
    field.inputMode='text';
    body.append(lands,field);
    field.placeholder='내정·전쟁·외교 등 논의할 안건을 적어 주세요.';
    if(!ready())body.append(node('p','sgc-hint','지금은 초안만 작성할 수 있습니다. 명령 하달에는 국가·책략 규약과 최신 5국 상태창이 필요합니다. 창을 닫으면 초안은 사라집니다.'));
    // Focus during the original tap, before rebuilding history. Returning from
    // an existing motion should leave the keyboard closed.
    if(focusInput===true)field.focus();
    const motions=[...view.letters,...archiveEntries(view)].filter(m=>m.royal).sort((a,b)=>b.uid-a.uid);
    if(motions.length){
        const list=node('div');
        for(const m of motions){
            const a=view.cases.get(m.id);
            list.append(route(m.title,[a.country,a.closed?archiveLabel(a):'작성 중'].join(' · '),()=>selectMail(m.uid,propose)));
        }
        body.append(disclosure('기존 안건',list));
    }
    dialogBack=back;
    footer(btn('돌아가기',back,'sgc-light'),btn('명령 하달',()=>{
        if(!usable())return close();
        if(!ready())return tell(blocked);
        const value=field.value.trim(),c=context();
        if(!countries.includes(nation))return tell('조정을 선택해 주세요.');
        if(!value||unsafe(value))return tell('일반 문장으로 적어 주세요.');
        // A direct motion is open-ended. A later report supplies its own event domain.
        const letter={id:0,kind:'제안',title:value.length>32?value.slice(0,31)+'…':value,event:'STRATEGY',due:'',royal,body:value};
        letter.country=nation;
        const op=append(c,{kind:'proposal',country:nation,letter});
        save();selectMail(op.n,()=>propose());
    },'sgc-dark'));
}
// Working copies are bound to the same conversation and message prefix as their letter.
// Only explicit insertions enter the RP journal's pending list.
function autosave(s){
    if(!s||s!==session||!s.owner||s.item.closed)return;
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>flushDraft(s),500);
}
function remember(s){
    rememberTray(s);
    autosave(s);
}
async function flushDraft(s,closing=false){
    clearTimeout(s?.timer);
    if(!s||s!==session||!usable()||s.item.closed)return false;
    s.timer=null;
    if(s.owner!==getStore(context())){
        tell('채팅 기록이 교체됐습니다. 현재 입력한 글을 복사한 뒤 서신함에서 다시 확인해 주세요.');
        return false;
    }
    if(!closing&&saving){autosave(s);return false}
    const c=context(),update=writeDraft(c,s);
    const check=update||s.unverified;
    if(!check&&!closing)return true;
    if(check)s.unverified=check;
    try{
        await persist(c,check);
        if(s.unverified===check)s.unverified=null;
        if(session===s&&usable())notify();
        return true;
    }catch{
        if(session===s&&usable()&&(closing||s.unverified===check))
            tell('임시 저장을 확인하지 못했습니다. 연결을 확인한 뒤 다시 닫아 주세요.');
        return false;
    }
}
function flushOnHide(){
    if(session?.timer&&!saving&&usable())void flushDraft(session);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushOnHide()});
window.addEventListener('pagehide',flushOnHide);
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
    const c=context(),view=replay(c),mail=view.letters.find(x=>x.uid===uid)||archiveEntries(view).find(x=>x.uid===uid);
    if(!mail)return openBox();
    const item=view.cases.get(mail.id),country=item.country||mail.country||'';
    if(item.closed){
        session=null;
        openArchive(item,mail,{sheet,node,btn,footer,bubble,senderStamp,changeRows,back,prefs:prefs(c),message:c.chat[mail.at-1]});
        dialogBack=back;
        return;
    }
    session={item,mail,country,topic:mail.title,cache:cacheVersion,plans:null,review:'',version:view.version,back,unsent:'',owner:getStore(c)};
    const {awaiting,tail,locked}=describe(item,mail);
    session.storage=cacheAddress(session);
    if(!locked&&!restoreDraft(session,lastDraft(c,item)))restore(session);
    if(!locked&&ready(country)){
        const s=session,talk=lastTalk();
        if(s.page==='decision'&&s.decision)return decide();
        if(awaiting&&s.page!=='meeting')return edictView(tail.uid);
        if(talk)return talkView(talk.uid);
        if(s.opinion&&s.unsent.trim())return meeting();
    }
    detail();
    if(ready()&&!mail.royal&&!mail.body&&mail.brief)run('petition');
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
const lastTalk=()=>describe(session.item,session.mail).records.findLast(h=>meetingTask(h.task));
function detail(){
    const s=session,a=s.item,m=s.mail,letter=!m.royal;
    const {locked,tail,due,awaiting,sent}=describe(a,m);
    const retired=!ready(s.country);
    s.page='detail';
    const src=letter&&m.body?sourceFields('petition',{...m,due}):{title:m.title};
    const back=()=>leave(s.back);
    const paper=letter?documentSheet(m.kind,s.country,back):null;
    const body=paper?.body||sheet(mailTitle(m),[s.country,routes[category(m)]].filter(Boolean).join(' · '),mailSeal(m));
    dialogBack=back;
    if(paper)paper.tools.append(btn('서신함',()=>leave(openBox),'sgc-link'));
    else headerTool('서신함',()=>leave(openBox));
    if(!locked&&!retired&&(m.body||tail)){
        const discard=btn('폐기',()=>discardQuestion(s),'sgc-link sgc-discard');
        if(paper)paper.tools.append(discard);
        else body.append(discard);
    }
    if(m.royal){
        // Nothing has been said or decided yet. In council the king puts this into words.
        body.append(node('p','sgc-sender','왕이 올리는 안건'),node('div','sgc-text sgc-edict',m.body));
    }else body.append(mailHeading(node('div','sgc-issue'),m,a));
    if(letter){
        if(m.body)body.append(live(node('div','sgc-text'),m.source,src,'body'));
        else if(retired)body.append(node('p','sgc-hint','작성되지 않은 이전 서신입니다.'));
        else body.append(btn('서신 펼치기',()=>run('petition'),'sgc-mid'));
        if(m.body&&!retired)translationTools(paper.tools,src,m.source,detail);
    }
    if(letter){
        const meta=node('div','sgc-letter-end');
        if(m.authorSeal)meta.append(senderStamp(m.authorSeal));
        else if(m.author)meta.append(live(node('span','sgc-sender'),m.source,src,'author'));
        const facts=[m.kind==='보고문'&&mailTitle(m),awaiting&&'삽입 대기'].filter(Boolean);
        if(facts.length)meta.append(node('span','sgc-hint sgc-letter-category',facts.join(' · ')));
        if(due)meta.append(mailStatus(node('span','sgc-hint sgc-document-due'),m,a,[],due));
        if(meta.childNodes.length)body.append(meta);
    }else if(tail)body.append(mailStatus(node('p','sgc-hint'),m,a,[awaiting?'삽입 대기':'작성 중'],due));
    const talk=lastTalk();
    if(tail?.order&&(!locked||sent))body.append(btn('내린 문서  〉',()=>edictView(tail.uid),'sgc-link'));
    if(retired)body.append(node('p','sgc-hint','이전 기록으로 열람만 할 수 있습니다.'));
    if(talk&&locked)body.append(btn('군의 기록  〉',()=>talkView(talk.uid),'sgc-link'));
    if(retired||locked||letter&&!m.body){
        if(!letter)bottom(footer(),'돌아가기',back,null);
        else footer(paper.back);
        return;
    }
    const f=footer(btn('군의',callCouncil,'sgc-mid'));
    if(letter){
        strategyToggle(f,false);
        f.firstChild.append(paper.back);
    }

    const stage=tail?.order?null:tail||reading(s);
    if(!letter)bottom(f,'돌아가기',back,stage);
    else if(stage)f.firstChild.append(stageButton(stage));
}
function callCouncil(){
    const s=session,talk=lastTalk();
    if(describe(s.item,s.mail).locked)return;
    if(talk)return talkView(talk.uid);
    // A first opinion is an editable draft. Only sending it may start the exchange.
    if(s.opinion&&s.unsent.trim())return meeting();
    run('open');
}
// A reading is independently insertable before any council has been played.
function reading(s){
    const m=s.mail;
    return m.body?{uid:null,country:s.country,read:true,end:m.inserted?s.item.through:Infinity}:null;
}
async function postpone(view,mail,next){
    const c=context(),stamp=signature(c);
    if(busy()||active||saving||!isEnabled(c))return;
    const temp=prepareDefer(c,mail.id,mail.uid,view.version);
    if(!temp){
        const live=replay(c),item=live.cases.get(mail.id);
        if(live.version!==view.version)return tell('현안이 변경됐어요. 서신함에서 다시 열어 주세요.');
        if(!item||mail.deferred||describe(item,mail).locked)next();
        return;
    }
    saving=true;
    try{
        await commit(c,temp);
        if(stamp===signature(context())){
            settings?.refresh();notify();next();
        }
    }catch(e){tell(e.message)}
    finally{saving=false}
}
// Only an explicit, confirmed discard may retire a draft without inserting it.
function discardQuestion(s){
    if(active||saving||!usable()||session!==s)return;
    const message=s.item.through?'이미 삽입한 기록만 남기고 이 현안을 종료할까요?':
        (s.mail.royal?'이 안건':'이 서신')+'과 진행 기록을 폐기할까요?';
    question(message,()=>finishSession(s,s.back));
}
async function finishSession(s,next){
    const c=context(),stamp=signature(c);
    if(saving||!usable()||s!==session||busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    clearTimeout(s.timer);
    const temp=prepareDismiss(c,s.item.id,s.mail.uid,s.version);
    const last=s.item.stages.at(-1);
    const discardKey=last?.order?.plan?.kind==='승부수'?rollKey(c,s.item.id,last):'';
    if(!temp)return tell('기록이 변경됐습니다. 서신함에서 다시 확인해 주세요.');
    saving=true;
    try{
        await commit(c,temp);
        if(discardKey)forgetRoll(discardKey);
        if(stamp!==signature(context())||session!==s)return;
        clearCards(s);
        stopTranslations();session=null;
        settings?.refresh();notify();next();
    }catch(e){if(stamp===signature(context()))tell(e.message)}
    finally{saving=false}
}
async function leave(next){
    const s=session;
    if(saving)return;
    if(!s||!usable()||s.item.closed||s.owner!==getStore(context()))return next();
    if(active){active.abort();active=null}
    const controls=[...dialog.querySelectorAll('button:not(:disabled),textarea:not(:disabled)')];
    controls.forEach(b=>b.disabled=true);
    saving=true;
    try{
        if(!await flushDraft(s,true)||s!==session||!usable())return;
        stopTranslations();session=null;next();
    }finally{
        saving=false;
        controls.forEach(b=>b.disabled=false);
    }
}
function stageButton(stage){
    const done=stage.end<=session.item.through;
    const insert=btn(done?'삽입됨':'삽입',()=>insertStage(stage),'sgc-link sgc-insert');
    insert.disabled=done;return insert;
}
function bottom(f,caption,back,stage){
    const links=node('div','sgc-links');
    links.append(btn(caption,back,'sgc-link'));
    if(stage)links.append(stageButton(stage));
    f.append(links);
}
// Inserting the final document is the one act that fixes an execution. The effect of its plan
// is worked out here from the figures and the setting of this very moment, a gamble is drawn
// here once, and all of it is saved in the same record as the insertion. Nothing before this
// (writing, reading, reviewing, asking again, cancelling) changes a figure or draws anything.
async function insertStage(stage){
    if(!ready(stage.country))return tell(blocked);
    if(!usable()||!session||active||saving||busy()||settings?.busy())return;
    const s=session,c=context(),stamp=JSON.stringify(prefs(c)),ac=active=new AbortController();
    const live=replay(c),now=stage.read?stage:live.cases.get(s.item.id)?.stages.find(h=>h.uid===stage.uid);
    if(live.version!==s.version||!now||now.end<=live.cases.get(s.item.id).through){active=null;return tell('이미 삽입했거나 변경된 기록입니다.')}
    const link=stage.order?.plan;
    let power=null,drawn='',draw;
    if(link){
        if(!link.card||!link.kind){active=null;return tell('책략 정보를 확인해 주세요.')}
        const nation=stage.country||s.country,{row}=figures(nation),gamble=link.kind==='승부수'&&!flaw(link)&&!!row;
        drawn=gamble?rollKey(c,s.item.id,stage):'';
        if(gamble)draw=heldRoll(drawn)??{roll:Math.random(),rate:prefs(c).failRate};
        power=settle(link,nation,row,draw);
    }
    if(power?.void){active=null;return tell(power.void)}
    const finish=!!stage.order;
    const candidate=prepareInsert(c,s.item.id,stage.uid,s.version,power,finish);
    if(!candidate){active=null;return tell('이미 삽입했거나 변경된 기록입니다.')}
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
        // The preflight candidate is disposable. Freeze this draw only when saving starts.
        if(drawn)holdRoll(drawn,draw);
        await commit(c,candidate.temp);
        // Saved. The draw has done its work and is not kept any longer.
        forgetRoll(drawn);
        const fixed=!power?'':power.void?' 국력 효과 없음 · '+power.void:' 선포·시행 시 · '+recordText(power);
        if(!usable()||session!==s)return;
        active=null;settings?.refresh();
        notify();
        if(finish){
            stopTranslations();clearTimeout(s.timer);
            clearCards(s);
            close();
            window.toastr?.success('주입 관리에 반영했습니다.'+fixed);return;
        }
        reloadSession(false);
        if(stage.read)detail();
        else if(stage.mailUid&&stage.mailUid!==session.mail.uid)detail();
        else talkView(stage.uid);
        tell('주입 관리에 반영했습니다.'+fixed);
    }catch(e){if(active===ac)tell(e.message)}
    finally{saving=false;if(active===ac)active=null;controls.forEach(b=>b.disabled=false)}
}
// Returns the element that holds the words.
function displayName(name){
    const p=prefs(context());
    return renderText(name,p.translateTo==='Korean'&&p.translateWhen==='auto'&&labelKo(name),p.trDisplay);
}
function bubble(list,who,value,kind='',note='',mark='',id={}){
    const line=node('div','sgc-bubble '+kind),text=node('div'),tag=node('b','',kind?who:displayName(who)),said=node('div','sgc-said',value);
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
    if(m.royal)return;
    const src=m.body?sourceFields('petition',m):{body:m.title};
    if(src.body){
        const said=live(bubble(list,mailTitle(m),'','sgc-brief',m.author),m.source,src,'body');
        if(m.author)live(said.previousElementSibling.querySelector('small'),m.source,src,'author');
    }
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
    // A suggested speech has its own display copy. Never translate a player's typed words by default.
    const lines=linesOf(h),opened=h.task==='open'||h.fromDraft,source=messageFields(lines.filter(m=>!m.king),opened?h.royalLine:'');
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
    translationTools(parent,source,h.uid,back);
    if(describe(session.item,session.mail).locked)return;
    // Previously approved cumulative insertion still works at any earlier stopping point.
    const mark=node('div','sgc-break');
    if(h.end>session.item.through)mark.append(btn('여기까지 삽입',()=>insertStage(h),'sgc-link'));
    parent.append(mark);
}
function meeting(h,appendOnly=false){
    const s=session,a=s.item,m=s.mail;
    const {records,tail,locked}=describe(a,m);
    s.page='meeting';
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
    }
    if(firstDraft){
        list.classList.add('sgc-awaiting');
        bubble(list,ruler(s.country),s.unsent,'sgc-king','전송 전 초안');
        preview=list.querySelector('.sgc-king .sgc-said');
    }
    const visible=firstDraft?[]:old?[h]:records.slice(0,records.indexOf(h)+1);
    for(const part of visible){
        // Earlier bubbles survive "continue". Their editor must reopen the live thread,
        // unless it was deliberately opened at an earlier insertion boundary.
        if(meetingTask(part.task))addExchange(list,part,()=>talkView(last?lastTalk()?.uid:h.uid));
    }
    if(locked||!last||!ready(s.country)){
        const f=footer();
        if(tail?.order)f.firstChild.append(btn('내린 문서 〉',()=>edictView(tail.uid),'sgc-link'));
        bottom(f,'현안으로',detail,locked?null:h);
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
            const draft=selectedDraft(s,field.value);
            if(field.value.trim())run('speak',draft?.original||field.value.trim(),null,{draft});
        },'sgc-light');
        field.oninput=()=>{
            if(s.unsent!==field.value){s.unsent=field.value;autosave(s)}
            if(preview){
                preview.textContent=s.unsent;
                preview.closest('.sgc-king').hidden=!s.unsent.trim();
            }
            send.disabled=!field.value.trim();
            fitField(field);
        };
        field.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send.click()}};
        speech.append(field);f.insertBefore(speech,bar);bar.classList.add('sgc-three');bar.append(send);
        strategyToggle(f,true);

        bar.append(btn('집행',()=>{
            if(!field.value.trim())return question('결정할 내용을 입력하세요.');
            const draft=selectedDraft(s,field.value);
            decide(draft?.original||field.value.trim(),null,draft);
        },'sgc-dark'));
        field.oninput();
        bottom(f,'현안으로',detail,h);
    }
    if(old&&list.children[offset])raise(body,list.children[offset],12);
    else if(s.scroll&&last)dialog.scrollTop=s.scroll;
    dialog.onscroll=()=>{if(body.isConnected)s.scroll=dialog.scrollTop};
}
// Scroll only the active sheet. Never scroll SillyTavern's chat or a page behind it.
function inset(paper){
    const bar=paper.querySelector(':scope > .sgc-paper-tools,:scope > header');
    return bar&&getComputedStyle(bar).position==='sticky'?bar.getBoundingClientRect().height:0;
}
function offsetIn(paper,el){
    return el.getBoundingClientRect().top-paper.getBoundingClientRect().top;
}
function raise(body,first,gap){
    const paper=body.closest('dialog');
    if(!paper||!first?.isConnected)return;
    paper.scrollTop+=offsetIn(paper,first)-inset(paper)-gap;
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
function selectedDraft(s,value){
    return s.opinion?.original&&s.opinion.value===value?s.opinion:null;
}
// A translated suggestion is an editable view of its original until the player changes the text.
function planCopy(plan,p,decision){
    const tr=trOf('plans'),values={};
    if(tr?.target!==p.translateTo||!p.translateTo||!plan)return values;
    const title=tr.values[plan.card+'.title'],action=tr.values[plan.card+'.action'];
    if(title)values.planTitle=title;
    if(action&&decision===plan.source)values.decision=action;
    return values;
}
async function decide(text,link,draft){
    const s=session,a=s.item,m=s.mail,{tail,awaiting,locked}=describe(a,m);
    if(active||locked)return;
    if(busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    s.page='decision';
    const d=s.decision??=awaiting?{...tail.order,text:tail.order.decision}:{...firstDecision(m),text:''};
    if(text!=null){
        d.text=text;d.edited=false;d.plan=link?.kind&&link.kind!=='응수타진'?link:undefined;
        d.general=link?.kind==='응수타진'?link.title:undefined;
        if(!formsFor(d.type).includes(d.form))d.form=firstDecision(m).form;
    }
    const p=prefs(context());
    const prior=awaiting&&text==null&&d.text===tail.order.decision?trOf(tail.uid):null;
    if(text!=null)d.copy=draft?{source:text,target:draft.target,values:{decision:draft.translated}}:null;
    // A translated suggestion belongs only to the exact wording it was made from.
    const copy=d.edited?{target:p.translateTo,values:{}}:
        (d.copy?.source===d.text?d.copy:prior)||{target:p.translateTo,values:planCopy(link||d.plan,p,d.text)};
    const body=sheet('결정',[s.country,routes[d.type]].filter(Boolean).join(' · '),'決'),choices=node('div');
    const back=()=>{
        const talk=lastTalk();
        if(talk)talkView(talk.uid);else if(s.opinion)meeting();else detail();
    };
    dialogBack=back;
    function draw(){
        const kinds=row(...formsFor(d.type).map(form=>{
            const b=btn(form,()=>{if(d.form!==form){d.form=form;autosave(s);draw()}},form===d.form?'sgc-selected':'');
            b.setAttribute('aria-pressed',form===d.form);return b;
        }));
        choices.replaceChildren(node('h4','','문서 종류'),kinds);
    }
    if(!d.general){draw();body.append(choices)}
    const original=d.text,edited=d.edited,display=edited?original:editableText(original,copy,'decision',p);
    const field=input('결정 내용',display,5);field.maxLength=2000;
    field.oninput=()=>{
        d.text=field.value===display?original:field.value;
        d.edited=field.value===display?edited:true;
        autosave(s);
    };
    autosave(s);
    body.append(node('h4','','결정 내용'),field);
    footer(btn('돌아가기',back,'sgc-light'),btn('결정',()=>{
        const value=d.text.trim();
        if(!value)return question('결정할 내용을 입력하세요.');
        if(unsafe(value))return tell('명령어나 태그 없이 일반 문장으로 적어 주세요.');
        if(d.general){
            if(!usable()||busy()||active||saving||!ready(s.country)||replay(context()).version!==s.version)return tell('현안 상태를 확인하세요.');
            const order={form:'응수타진',general:d.general,decision:value,type:d.type,noDocument:true};
            const translation=copy.target===p.translateTo&&value===original&&copy.values?.decision?
                {target:copy.target,values:{body:copy.values.decision}}:null;
            record('edict',{body:value,country:s.country,translation},'',order);save();return;
        }
        if(!formsFor(d.type).includes(d.form))return question('문서 종류를 고르세요.');
        const go=()=>run('edict',value,null,{order:{form:d.form,type:d.type,decision:value,
            ...(d.plan?{plan:{...d.plan}}:{})},decisionCopy:value===original?copy:null});
        go();
    },'sgc-dark'));
}
// The document itself. It counts only once it is inserted.
function edictView(uid){
    const s=session,h=stageAt(uid);
    if(!h)return detail();
    s.page='document';
    const {order:o}=h,done=h.end<=s.item.through,{locked}=describe(s.item,s.mail);
    const src=sourceFields('edict',h);
    const home=()=>done||locked?detail():decide();
    const paper=o.noDocument?null:documentSheet(o.form,h.country||s.country,home);
    const body=paper?.body||sheet(o.form,[h.country,routes[o.type]].filter(Boolean).join(' · '),forms[o.form]);
    dialogBack=home;
    body.append(live(node('div','sgc-text'),uid,src,'body'));
    const country=h.country||s.country;
    if(paper&&['교지','공표문'].includes(o.form)&&countries.includes(country)){
        const seal=node('span','sgc-royal-seal');
        seal.dataset.country=country;
        seal.translate=false;
        seal.setAttribute('role','img');
        seal.setAttribute('aria-label',country+' 어보');
        body.append(seal);
    }
    translationTools(paper?.tools||body,src,uid,()=>edictView(uid));

    if(o.plan){
        const box=node('div','sgc-plan-note'),p=h.power;
        const head=node('div','sgc-plan-head','책략');
        head.append(kindMark(o.plan.kind));
        box.append(head,live(node('h4'),uid,src,'planTitle'));
        // Before the insertion this is a preview. After it, the record that was saved once.
        if(!done)box.append(effectBox(o.plan,h.country||s.country,h).box);
        else if(!p)box.append(node('p','sgc-hint','국력 효과 기록이 없습니다.'));
        else if(p.void)box.append(node('p','sgc-warn','국력 효과 없음 · '+p.void));
        else{
            box.append(changeRows(p.kind==='승부수'?(p.failed?'승부수 실패':'승부수 성공'):'집행 확정',p.changes));
            if(p.kind==='승부수')box.append(node('p','sgc-hint','실패 확률 '+p.failRate+'%'));
        }
        body.append(paper?disclosure('책략',box):box);
    }
    if(o.noDocument){
        footer(btn('돌아가기',home,'sgc-link'),btn(done?'삽입됨':'삽입',()=>!done&&insertStage(h),'sgc-dark')).querySelector('.sgc-dark').disabled=done||locked;
        return;
    }
    const talk=lastTalk();
    if(talk)paper.tools.prepend(btn('군의 기록 〉',()=>talkView(talk.uid),'sgc-link'));
    if(!ready(s.country)||locked&&!done){
        if(done)footer(paper.back,stageButton(h));
        else footer(paper.back);
        return;
    }
    const bar=[],asks=['교지','공표문'].includes(o.form);
    if(asks||h.talk.ministers)bar.push(btn('지배층의 예상 반응',()=>asks?react(uid,'ministers'):reactionSheet(uid,'ministers'),'sgc-mid'));
    if(o.form==='공표문')bar.push(btn('백성들의 예상 반응',()=>react(uid,'people'),'sgc-mid'));
    const insert=btn(done?'삽입됨':'삽입',()=>insertStage(h),'sgc-dark sgc-insert');
    insert.disabled=done;
    footer(...bar,paper.back,insert);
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
            live(bubble(list,name,'','','',badge,m),part.uid,source,'line'+i);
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
        const view=popup.getBoundingClientRect(),{top}=first.getBoundingClientRect(),{bottom}=list.lastElementChild.getBoundingClientRect();
        if(!opening||top<view.top||bottom>view.bottom)raise(body,first,14);
        return ()=>{if(held)more.focus({preventScroll:true})};
    };
    const more=onward('더보기',()=>{held=document.activeElement===more;askReaction(uid,who,add)});
    more.classList.add('sgc-more');
    more.hidden=!h.talk[who];
    for(const part of h.talk[who]||[])draw(part);
    const f=node('footer');f.append(more);popup.append(f);
    if(!popup.open)popup.showModal();
    popup.scrollTop=place;
    popup.onscroll=()=>{if(body.isConnected)place=popup.scrollTop};
    return add;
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
// Only the short month/day display on the document changes. Dates in the
// inbox, model inputs and stored deadlines retain their original values.
function documentDeadline(value){
    const parts=/^(\d{1,2})월\s*(\d{1,2})일$/.exec(value);
    if(!parts)return value;
    const month=Number(parts[1]),day=Number(parts[2]);
    if(month<1||month>12||day<1||day>31)return value;
    const months=['','일','이','삼','사','오','유','칠','팔','구','시','십일','십이'];
    const digits=' 일이삼사오육칠팔구';
    return months[month]+'월 '+['','십','이십','삼십'][Math.floor(day/10)]+digits[day%10].trim()+'일';
}
function paintHeading(el,row,c){
    const msg=c.chat[row.mail.at-1],display=msg?.extra?.display_text;
    const tr=partial.get(row.mail.source)||row.saved;
    if(row.painted&&row.display===display&&row.tr===tr)return;
    Object.assign(row,{painted:true,display,tr});
    const title=row.parts?'':displayMailTitle(row.mail,msg,tr);
    let due=row.parts&&displayDeadline(row.mail,row.due,tr);
    if(due&&el.classList.contains('sgc-document-due')){
        el.title='기한 '+due;
        due=documentDeadline(due);
        el.classList.toggle('sgc-stamp-date',/^[가-힣]{1,2}월 [가-힣]{1,3}일$/.test(due));
    }
    const text=row.parts?[...row.parts,due].filter(Boolean).join(' · '):
        (row.prefix&&title.endsWith(row.prefix.trim())?'':row.prefix)+title;
    if(el.textContent!==text)el.textContent=text;
}
function refreshHeadings(){
    const c=context();
    for(const [el,row] of headings){
        if(!el.isConnected)headings.delete(el);
        else paintHeading(el,row,c);
    }
    if(!headings.size){clearInterval(headingTimer);headingTimer=null}
}
const mailStatus=(el,mail,item,parts,due)=>mailHeading(el,mail,item,'',parts,due);
function mailHeading(el,mail,item,prefix='',parts,due){
    const row={mail,prefix,parts,due,saved:item?.translations.get(mail.source)};
    paintHeading(el,row,context());
    if(['상소','보고문'].includes(mail.kind)){
        el.setAttribute('translate','no');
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
function trOf(uid){
    const s=session;
    if(!s||uid==null)return;
    return partial.get(uid)||(uid==='plans'?s.plansTr:uid==='review'?s.reviewTr:
        s.item.translations.get(uid));
}
// Redraw what is on screen. The line being read stays in place, however long the new text is.
function steady(draw){
    const places=[dialog,popup].filter(paper=>paper.open).map(paper=>{
        const edge=inset(paper)+24;
        const el=[...paper.querySelectorAll('.sgc-bubble,.sgc-pick,.sgc-unit,.sgc-text')].findLast(b=>offsetIn(paper,b)<edge);
        return {paper,el,was:el?offsetIn(paper,el):0};
    });
    draw();
    for(const {paper,el,was} of places)if(el?.isConnected)paper.scrollTop+=offsetIn(paper,el)-was;
}
const refresh=uid=>steady(()=>{for(const w of [...watched])if(w.uid===uid&&w.el.isConnected)w.draw()});
// If the translation connection itself is the reason, name it.
function translationTrouble(){
    const c=context(),id=prefs(c).translateConn;
    if(!id)return '';
    try{checkProfile(c,id);return ''}
    catch(e){return '번역 연결 프로필 확인 · '+e.message+' '}
}
function keepTranslation({uid,id,owner,target,source},values){
    const tr={target,values,...(source?.due?{dueSource:source.due}:{})};
    if(uid==='plans'||uid==='review'){if(owner===session){owner[uid+'Tr']=tr;remember(owner)}return}
    const targetItem=replay(context()).cases.get(id);
    if(!targetItem||targetItem.closed&&uid!==targetItem.mail[0]?.source&&!targetItem.stages.some(h=>h.uid===uid))return;
    append(context(),{kind:'translation',id,uid,...tr});
    for(const row of headings.values())if(row.mail.id===id&&row.mail.source===uid)row.saved=tr;
    refreshHeadings();
    save();
    if(session?.item.id===id)reloadSession(false);
}
// One after another, behind whatever the user does next.
let line=Promise.resolve();
function queueTranslation(uid,source){
    const p=prefs(context());
    if(!p.translateTo||jobs.has(uid)||!Object.keys(source).length)return;
    const job={uid,source,id:session.item.id,owner:session,settings:p,seed:trOf(uid),
        scope:scope(context()),target:p.translateTo,ac:new AbortController()};
    jobs.set(uid,job);troubles.delete(uid);refresh(uid);
    line=line.then(()=>work(job));
}
async function work(job){
    const {uid,ac,settings:p,source}=job;
    const alive=()=>!ac.signal.aborted&&jobs.get(uid)===job&&job.scope===scope(context());
    if(!alive())return;
    const old=job.seed,values={...(old?.target===job.target?old.values:{})};
    if(source.due&&old?.dueSource!==source.due)delete values.due;
    const cut=new AbortController();
    ac.signal.addEventListener('abort',()=>cut.abort());
    let got=false,timer;
    const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>cut.abort(),p.waitSeconds*1000)};
    wait();
    try{
        await translate(context(),p,job.source,cut.signal,part=>{
            if(!alive())return;
            Object.assign(values,part);got=true;wait();
            if(session===job.owner){partial.set(uid,{target:job.target,values:{...values},dueSource:source.due});refresh(uid)}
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
        const current=key!=='due'||!tr.dueSource||tr.dueSource===value;
        const box=boxes[key]=input('번역문',current&&tr.values[key]||value,value.length>90?5:2);
        body.append(node('p','sgc-hint',value),box);
    }
    footer(btn('취소',back,'sgc-light'),btn('저장',()=>{
        if(!usable()||replay(context()).version!==session.version)return tell('기록이 변경되었습니다.');
        const values=Object.fromEntries(Object.entries(boxes).map(([k,b])=>[k,b.value.trim()]));
        if(Object.values(values).some(x=>!x))return tell('빈 번역문이 있습니다.');
        keepTranslation({uid,id:session.item.id,owner,target,source},values);back();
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
function effectBox(link,country,documentStage=null){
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
    box.append(documentStage?changeRows('예상 국력 변화',seen.changes):
        node('p','sgc-expected','예상 국력 변화　'+seen.changes.map(changeText).join(' · ')));
    if(gamble){
        const c=context(),held=documentStage&&heldRoll(rollKey(c,session.item.id,documentStage));
        box.append(node('p','sgc-hint','실패 확률 '+(held?.rate??prefs(c).failRate)+'%'));
    }
    return {box};
}
// One draw for one execution. It is made when the document is inserted and kept until that
// insertion is saved, so that a save that failed and is tried again cannot draw anew.
const rolls=new Map();
function rollKey(c,id,stage){
    let n=0;for(const ch of JSON.stringify([c.characters[c.characterId]?.avatar,stage.order?.plan?.card,stage.body]))n=Math.imul(n,31)+ch.codePointAt(0)|0;
    return 'samguk-roll:'+c.getCurrentChatId()+':'+id+':'+stage.uid+':'+(n>>>0).toString(36);
}
function heldRoll(key){
    let saved=rolls.get(key);
    try{saved??=JSON.parse(localStorage.getItem(key)||'null')}catch{}
    if(typeof saved?.roll==='number'&&saved.roll>=0&&saved.roll<1&&
        Number.isInteger(saved.rate)&&saved.rate>=0&&saved.rate<=100)return saved;
}
function holdRoll(key,fixed){
    rolls.set(key,fixed);
    try{localStorage.setItem(key,JSON.stringify(fixed))}catch{}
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
    // Remember where the current card sat within the paper, even if text above it reflows.
    const anchor=()=>panel.querySelector('.sgc-pick[aria-expanded=true]')||toggle;
    function savePosition(){
        if(!panel.hidden&&panel.isConnected){
            s.trayTop=offsetIn(dialog,anchor());remember(s);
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
        if(!panel.isConnected||panel.hidden||session!==s)return;
        const target=anchor(),min=inset(dialog)+10;
        const max=Math.max(min,dialog.clientHeight-target.offsetHeight-16);
        const y=Math.max(min,Math.min(max,s.trayTop??min));
        dialog.scrollTop+=offsetIn(dialog,target)-y;
    }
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
                if(opening){s.trayTop=null;reposition()}
                savePosition();
            },'sgc-pick');
            pick.append(kindMark(p.kind),live(node('span'),'plans',src,p.id+'.title'));
            pick.setAttribute('aria-expanded',String(p.id===s.chosen));pick.dataset.card=p.id;
            const opinion=[btn('의견 제시',()=>run('draft',p.action,data=>{
                // How the question ends is up to the prompt. Nothing is added to it here.
                const tr=data.translation,translated=tr?.values?.text?{...tr,values:{text:speech(s.country,tr.values.text)}}:null;
                const text=speech(s.country,data.text);
                if(!text)return tell('책략 내용이 빠졌습니다. 의견 제시를 다시 눌러 주세요.');
                const p=prefs(context()),display=editableText(text,translated,'text',p);
                const next=suggestion(s.unsent,s.opinion,display);
                const original=suggestion(next.base,null,text).value.trim();
                if(next.value.length>2000||original.length>2000)return tell('발언을 넣을 자리가 부족합니다. 입력한 내용을 줄여 주세요.');
                if(translated?.values.text&&translated.target===p.translateTo){
                    next.original=original;next.target=translated.target;
                    next.translated=suggestion(next.base,null,translated.values.text).value.trim();
                }
                s.unsent=next.value;s.opinion=next;hide();
                const fill=()=>{
                    const field=dialog.querySelector('.sgc-speech textarea');
                    if(field){
                        field.value=s.unsent;field.oninput();field.focus({preventScroll:true});
                        if(offsetIn(dialog,field)<inset(dialog)||offsetIn(dialog,field)+field.offsetHeight>dialog.clientHeight)
                            raise(field.parentElement,field,16);
                    }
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
    popup.onscroll=null;popup.scrollTop=0;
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
        const el=node('div','sgc-person'),identity=node('div','sgc-identity'),title=node('b','',displayName(p?.name||name));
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
    popup.scrollTop=s.reviewTop||0;
    popup.onscroll=()=>{if(body.isConnected&&popup.open)s.reviewTop=popup.scrollTop};
}
const unsafe=s=>/\{\{|<\/?(?:script|state)\b|[\[［][ \t]*(?:SGK|EVENT)[ \t]*[:：]|^\s*\//im.test(s);
// Puts an answer on record and on screen. Returns what there is to translate.
function record(task,data,value,order,{draft,decisionCopy}={}){
    const s=session,a=s.item,c=context(),language=a.language||prefs(c).language;
    let ref,fields=data,display=data.translation;
    if(task==='petition'){
        const {translation,translationFailed,...letter}=data;
        // Preserve the localized rendering independently of the canonical RP subject.
        letter.displayTitle=letter.title!==s.mail.title?{language,text:letter.title}:null;
        letter.title=s.mail.title||letter.title;
        letter.due=s.mail.due||'';
        fields=letter;
        if(translation&&letter.due)translation.dueSource=letter.due;
        ref=append(c,{kind:'read',id:a.id,uid:s.mail.uid,data:letter,language});
    }else if(task==='edict'){
        order={...order,signer:data.signer||'',issuer:data.issuer||'',recipient:data.recipient||''};
        fields={body:data.body,order};
        const p=prefs(c),saved=planCopy(order.plan,p,order.decision);
        if(!order.noDocument&&decisionCopy?.target===p.translateTo&&decisionCopy?.values?.decision)
            saved.decision=decisionCopy.values.decision;
        if(Object.keys(saved).length){
            const prior=data.translation?.target===p.translateTo?data.translation.values:{};
            display={target:p.translateTo,values:{...prior,...saved}};
        }
        ref=append(c,{kind:'scene',id:a.id,mailUid:s.mail.uid,name:orderName(order,data.country),country:data.country,task,language,beats:[data.body],order});
    }else{
        const beats=[...data.beats],speakers=data.messages.map(m=>m.speaker);
        const royalLine=task==='open'?data.royalLine:task==='speak'?value:'';
        if(royalLine){beats.unshift(crown(data.country,royalLine));speakers.unshift(ruler(data.country))}
        if(task==='speak'){
            s.unsent='';s.opinion=null;
            if(draft&&draft.target===prefs(c).translateTo){
                const prior=data.translation?.target===draft.target?data.translation.values:{};
                display={target:draft.target,values:{...prior,royal:draft.translated}};
            }
        }
        ref=append(c,{kind:'scene',id:a.id,mailUid:s.mail.uid,name:taskNames[task],country:data.country,task,language,
            beats,speakers,identities:[...(royalLine?[{}]:[]),...data.messages.map(({country,house,faction,hanja})=>({country,house,faction,hanja}))],royalLine,...(draft?{fromDraft:true}:{}),due:data.due,...(data.named.length?{named:data.named}:{})});
    }
    const uid=ref.n;
    if(display)attach(uid,display);
    reloadSession(task!=='edict');
    if(meetingTask(task))s.decision=null;
    if(task==='petition')detail();
    else if(task==='edict')edictView(uid);
    else talkView(uid,task==='speak'||task==='debate');
    autosave(s);
    return {uid,source:sourceFields(task,fields)};
}
async function run(task,value='',after,options={}){
    if(active||settings?.busy())return tell('먼저 진행 중인 요청을 마쳐 주세요.');
    if(!usable()||!session)return close();
    if(busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    if(!ready(session.country))return tell(blocked);
    if(unsafe(value))return tell('명령어나 태그 없이 일반 문장으로 적어 주세요.');
    const view=replay(context());
    if(view.version!==session.version)return tell('현안이 변경됐어요. 서신함에서 다시 열어 주세요.');
    if(task==='petition'&&session.mail.body)return detail();
    if(task!=='petition'&&describe(session.item,session.mail).locked&&task!=='forecast'&&task!=='ministers')return;
    if(meetingTask(task)){
        const started=thread(session.item,session.mail).some(h=>meetingTask(h.task));
        if(task==='open'&&started)return detail();
        if(task==='debate'&&!started)return;
        if(task==='open')beginCouncil(session);
    }
    options.begin?.();
    const s=session,panel=front(),p=prefs(context()),ac=active=Object.assign(new AbortController(),{panel});
    const controls=[...panel.querySelectorAll('button:not(.sgc-x),textarea,select,input')].filter(b=>!b.disabled);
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
        const data=await ask({context,session:s,task,input:value,view,ensure,signal:ac.signal,talk:options.talk,order:options.order,uid:options.uid});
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
            data.translation?'누락된 번역은 원문으로 표시합니다.':'번역을 받지 못해 원문을 표시합니다. 번역 버튼으로 다시 시도하세요.';
        let kept;
        if(data.country)s.country=data.country;
        s.cache=cacheVersion;
        // Working copies belong to the chat, outside the world's event record.
        if(task==='plans'||task==='review'){
            if(data.plans){
                s.plans=data.plans;s.plansTr=data.translation;s.chosen=null;s.trayTop=null;
                s.review=null;s.reviewTop=0;s.reviewTr=null;
                if(task==='review'&&apart&&!data.translation)queueTranslation('plans',sourceFields('plans',s));
            }
            if(task==='review'){s.review=data.review;s.reviewTr=data.translation}
            remember(s);
            kept={uid:task,source:sourceFields(task,task==='review'?{review:s.review}:data)};
        }else if(task!=='draft'){
            kept=options.store?options.store(data):record(task,data,value,options.order,options);
            save();
        }
        continuation=()=>{
            tell('');
            if(apart&&kept&&!data.translation){
                const supplied=trOf(kept.uid);
                const pending=Object.fromEntries(Object.entries(kept.source).filter(([key])=>
                    supplied?.target!==p.translateTo||!supplied.values?.[key]));
                queueTranslation(kept.uid,pending);
            }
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
function availableLetters(c){
    if(!flags(c).every(Boolean)||!getStore(c).journal.length)return [];
    const view=replay(c),items=[],path=chain(c.chat);
    for(const mail of [...view.letters,...archiveEntries(view)]){
        if(mail.royal||mail.deferred||!Object.hasOwn(NOTICE,mail.kind))continue;
        const item=view.cases.get(mail.id),state=describe(item,mail);
        const mayDefer=!state.locked&&!mail.body&&!mail.inserted&&!state.records.length;
        const title=displayMailTitle(mail,c.chat[mail.at-1],item.translations.get(mail.source));
        const action=item.closed?archiveLabel(item):resumeLabel(item,mail,lastDraft(c,item,path));
        items.push({mail,title,mayDefer,action,key:JSON.stringify([c.getCurrentChatId(),mail.uid,mail.kind,title,mayDefer,action])});
    }
    return items;
}
function inlinePanel({key,mail:m,mayDefer,title,action}){
    const n=node('div','sgc-note'),panel=node('div','sgc-notice-text');
    n.translate=false;n.setAttribute('role','group');n.setAttribute('aria-label',title);
    const label=node('small','',title);label.translate=false;
    const act=defer=>{
        const c=context();
        if(!n.isConnected||active||saving||busy()||!canOpen(c)||!flags(c).every(Boolean))return;
        const current=availableLetters(c).find(x=>x.key===key&&x.mail.at===m.at);
        if(!current)return sync();
        if(!defer)return openBox(m.uid);
        if(current.mayDefer)postpone(replay(c),current.mail,sync);
    };
    const actions=row(btn(action+' 〉',()=>act(false)));
    if(mayDefer)actions.append(btn('미루기',()=>act(true)));
    panel.append(node('span','',m.kind==='보고문'?mailTitle(m)+'가 올라왔습니다.':NOTICE[m.kind]),label,actions);
    n.append(node('span','sgc-knot'),panel);
    return n;
}
const mailView=inlineMail({context,create:inlinePanel,
    eligible:(c,m)=>!!flags(c)[0]||!!m.extra?.samgukEligible||!!(getStore(c).journal.length&&/◆era:/.test(m.mes||''))});
function notify(){
    const c=context();
    if(!isEnabled(c))return mailView.stop();
    mailView.refresh(canOpen(c)?availableLetters(c):[]);
}
const insertion='samguk_royal_progress';
function inject(text=''){
    const c=context();
    if(text||c.extensionPrompts?.[insertion]?.value)c.setExtensionPrompt(insertion,text,1,prefs(c).depth,false,0);
}
function reset(){
    stopTranslations();
    if(dialog.open)close();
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
    notify();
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
    markEligible(c,c.chat[i]);
    const op=receive(context(),i,submitted);
    if(op){save();sync()}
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
    inject(rpPrompt(submitted,prefs(c).pieces));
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
    if(!m||m.is_user||m.is_system)return;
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
        if(name==='MESSAGE_UPDATED'&&(!dialog.open||usable())){
            refreshHeadings();sync();return;
        }
        waitingReply=null;reset();sync();
    });
}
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
function announceCourt(e){
    if(isEnabled(context())&&canOpen()&&flags(context()).every(Boolean))e.preventDefault();
}
function listen(on){
    if(listening===on)return;
    listening=on;
    for(const [name,fn] of listeners){
        if(on)bus.on(name,fn);
        else bus.removeListener(name,fn);
    }
    if(on){
        document.addEventListener('samguk:available',announceCourt);
        document.addEventListener('click',checkClick,true);
        const form=document.getElementById('form_sheld');
        if(form)formObserver.observe(form,{attributes:true,attributeFilter:['class']});
        toastObserver.observe(document.body,{childList:true});
    }else{
        document.removeEventListener('samguk:available',announceCourt);
        document.removeEventListener('click',checkClick,true);
        mailView.stop();formObserver.disconnect();toastObserver.disconnect();
        clearTimeout(timer);clearTimeout(lateTimer);
    }
}
if(ev.SETTINGS_UPDATED)bus.on(ev.SETTINGS_UPDATED,schedule);
mountSettings({blocked:()=>active||saving||busy(),transact,saveHook:toggleOnly=>{
    if(!toggleOnly){cacheVersion++;clearStrategyCache();if(session)clearCards(session)}
    sync();
}})
    .then(obj=>{settings=obj;sync()}).catch(e=>tell(e.message));
sync();

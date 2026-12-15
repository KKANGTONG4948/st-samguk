import * as host from '../../../../script.js';
import {sourceFields,renderText} from './language.js';
import {prepareInsert,prepareDiscard,commit,persist,changeInjection} from './ledger.js';
import {prefs,ask,latest,hasNumbers,crown,speech,checkSpace,translate} from './council.js';
import {fields} from './prompts.js';
import {activeFlags as flags,clean as plain,scope,signature,append,replay,worldPrompt,receive,NOTICE,EVENTS} from './ledger.js';
import {mountSettings} from './settings.js';
import {countries} from './affairs.js';
const context=()=>SillyTavern.getContext();
const {eventSource:bus,eventTypes:ev}=context();
const dialog=document.createElement('dialog');
dialog.className='sgc-paper';
document.body.append(dialog);
let saving=false,active=null,lastNotice='',notice=null,settings,generation,waitingReply,currentView,session,panelId,cacheVersion=0;
const enabled=()=>!!flags(context())[0]&&!context().groupId&&!!context().getCurrentChatId()&&context().characterId!=null;
const busy=()=>!!(host.isGenerating?.()||host.is_send_press||generation);
const usable=()=>enabled()&&panelId===signature(context());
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
function close(){
    document.querySelector('dialog.sgc-confirm')?.close();
    active?.abort();
    active=null;
    dialog.close();
    dialog.replaceChildren();
    session=null;
}
function dismiss(){notice?.remove();notice=null;}
function tell(message){
    const msg=dialog.querySelector('.sgc-status');
    if(msg && dialog.open)msg.textContent=message;
    else window.toastr?.warning(message);
}
function sheet(title,sub='삼국시대',stamp='王命'){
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
    const f=node('footer');f.append(row(...buttons));dialog.append(f);return f;
}
function label(caption,control){
    const el=node('label','sgc-line');el.append(node('span','',caption),control);return el;
}
function choose(values,value){
    const el=node('select');
    for(const [k,s] of values)el.add(new Option(s,k));
    el.value=value;
    if(el.selectedIndex<0)el.selectedIndex=0;
    return el;
}
function disclosure(text,content){
    const d=node('details'); d.append(node('summary','',text),content);return d;
}


dialog.addEventListener('cancel',e=>{e.preventDefault();leave(close)});
function route(title,sub,fn){
    const b=btn('',fn,'sgc-route');
    b.append(node('span','',title),node('small','',sub));return b;
}
function save(){
    settings?.refresh();
    const c=context(),stamp=scope(c);
    persist(c).catch(()=>{
        if(stamp!==scope(context()))return;
        const message='서버 저장 미확인 · 연결을 확인하고 다시 저장해 주세요.';
        tell(message);
        const status=dialog.querySelector('.sgc-status');
        if(!dialog.open||!status)return;
        const retry=btn('다시 저장',async()=>{
            if(stamp!==scope(context())||saving||busy()||active)return;
            retry.disabled=true;
            try{await persist(context());if(status.isConnected)status.textContent='저장됨'}
            catch{retry.disabled=false}
        },'sgc-link');
        status.append(retry);
    });
}
async function transact(c,edit){
    if(saving||busy()||active)return false;
    const stamp=scope(c);
    saving=true;settings?.refresh();
    try{return await changeInjection(c,edit)}
    catch(e){
        if(stamp===scope(context()))window.toastr?.error(e.message);
        return false;
    }finally{saving=false;settings?.refresh()}
}
function openBox(uid=0){
    if(active||!enabled())return;
    dismiss();panelId=signature(context());session=null;
    const view=replay(context());
    if(uid&&view.letters.some(m=>m.uid===uid))return selectMail(uid,true);
    const count=[...view.cases.values()].filter(i=>!i.transferred&&i.phase!=='종결').length;
    const body=sheet('서신함','삼국시대','王命');
    body.append(node('div','sgc-banner','미결 '+count+'건'));
    if(!view.letters.length)body.append(node('p','sgc-hint','아직 도착한 서신이 없습니다.'));
    for(const m of [...view.letters].reverse()){
        const item=view.cases.get(m.id);
        const title=m.kind+'　'+m.title;
        const sub='#'+m.id+' · '+item.phase+' · '+(item.due||'기한 미확인');
        const link=route(title,sub,()=>selectMail(m.uid,true));
        if(item.phase==='종결')link.classList.add('sgc-past');
        body.append(link);
    }
    footer(btn('제안',propose,'sgc-gold'));
}
function propose(){
    const body=sheet('제안','국정 안건','議'),field=input('무엇을 논의하시겠습니까?','',5);
    body.append(field,node('p','sgc-hint','제안하면 본 RP에 미결 현안으로 전달됩니다.'));
    footer(btn('취소',()=>openBox()),btn('제안하기',()=>{
        if(!usable())return close();
        if(!field.value.trim()||unsafe(field.value))return tell('안건을 일반 문장으로 적어 주세요.');
        const c=context(),nation=latest(c)?.nation;
        const op=append(c,{kind:'proposal',country:countries.includes(nation)?nation:'',letter:{id:0,kind:'제안',title:field.value.trim(),event:'DOMESTIC',due:''}});
        save();selectMail(op.n,false);
    },'sgc-gold'));
}
function recent(n){
    return history().filter(x=>!x.m.is_user).slice(0,n).map(x=>x.i);
}
function history(){
    return context().chat.map((m,i)=>({i,m})).filter(x=>!x.m.is_system&&plain(x.m.mes)&&!x.m.mes.includes('<samguk_opening>')).reverse();
}
function selectMail(uid,open){
    if(!usable())return close();
    const view=replay(context()),mail=view.letters.find(x=>x.uid===uid);
    if(!mail)return openBox();
    const item=view.cases.get(mail.id),state=latest(context()),country=countries.includes(state?.nation)?state.nation:item.country||'';
    const ids=mail.focus||(mail.kind==='제안'?recent(prefs(context()).focus):[mail.at-1]);
    session={item,mail,country,ids,topic:item.title,cache:cacheVersion,plans:null,review:'',version:view.version};
    detail();
    if(open&&mail.kind!=='제안'&&!mail.body)run('petition');
}
function reloadSession(){
    const view=replay(context()),s=session;
    s.mail=view.letters.find(m=>m.uid===s.mail.uid);s.item=view.cases.get(s.mail.id);s.topic=s.item.title;
    s.version=view.version;s.review='';s.plans=null;s.plansTr=null;s.reviewTr=null;s.cache=cacheVersion;
}
function noteFocus(parent,onChange){
    const b=btn('참고할 대화 · '+session.ids.length+'개  ﹀',()=>focusPick(onChange),'sgc-link');
    parent.append(b);
}
function focusPick(back){
    const body=sheet('참고할 대화',session.topic,'錄'),selected=new Set(session.ids),items=history();
    const count=node('span','sgc-gold'),list=node('div');
    let cursor=0;
    const more=btn('이전 대화 더 보기 ﹀',next,'sgc-link');
    function next(){
        more.remove();
        for(const {i,m} of items.slice(cursor,cursor+12)){
            const cb=node('input');cb.type='checkbox';cb.checked=selected.has(i);cb.setAttribute('aria-label','#'+i+' 선택');
            cb.onchange=()=>{cb.checked?selected.add(i):selected.delete(i);count.textContent=selected.size+'개 선택'};
            const item=node('div','sgc-item'),d=node('details'),summary=node('summary'),str=plain(m.mes);
            summary.append(node('small','','#'+i+' · '+(m.is_user?'내 입력':'응답')),node('span','',str.split('\n')[0]));
            d.append(summary,node('p','sgc-text',str));item.append(cb,d);list.append(item);
        }
        cursor+=12;if(cursor<items.length)list.append(more);
        count.textContent=selected.size+'개 선택';
    }
    const set=n=>{selected.clear();recent(n).forEach(i=>selected.add(i));cursor=0;list.replaceChildren();next()};
    body.append(row(btn('최근 응답 1개',()=>set(1)),btn('최근 응답 3개',()=>set(3))),label('직접 지정',count),list);next();
    footer(btn('돌아가기',()=>back(false)),btn('선택 완료',()=>{
        if(!selected.size)return tell('대화를 하나 이상 골라 주세요.');
        const ids=[...selected].sort((a,b)=>a-b),changed=ids.join()!==[...session.ids].sort((a,b)=>a-b).join();
        if(changed){session.ids=ids;session.review='';session.plans=null}
        back(changed);
    },'sgc-gold'));
}
function detail(){
    const s=session,a=s.item,m=s.mail,letter=m.kind!=='제안'&&!m.reopened;
    const body=sheet(m.kind,'서신함 · #'+a.id,m.kind==='국서'?'國書':m.kind==='밀서'?'密書':m.kind==='교지'?'敎旨':letter?'上疏':'議');
    const src=letter&&m.body?sourceFields('petition',m):{title:m.title},tr=a.translations.get(m.source);
    body.append(node('h3','sgc-issue',shown(src,tr,'title')));
    if(!letter&&!a.world&&!a.through){
        body.append(node('p','sgc-hint','구버전 제안 · 현재 본 RP에 전달되지 않습니다.'),btn('미결 현안으로 등록',()=>{
            if(!usable()||busy()||active||replay(context()).version!==s.version)return tell('응답이 끝난 뒤 서신함에서 다시 열어 주세요.');
            append(context(),{kind:'registerProposal',id:a.id});
            save();reloadSession();detail();
        },'sgc-link'));
    }
    if(letter){
        if(m.body)body.append(node('div','sgc-text',shown(src,tr,'body')));
        else body.append(btn(s.changed?'다시 작성':'서신 펼치기',()=>run('petition'),'sgc-gold'));
        if(m.author)body.append(node('p','sgc-sender',shown(src,tr,'author')));
        if(m.body)translationTools(body,src,tr,m.source,detail);
        if(m.body&&m.context&&a.mail.at(-1)===m)body.append(btn('후속 서신 다시 작성',()=>run('petition'),'sgc-link'));
        noteFocus(body,changed=>{
            if(changed)s.changed=true;
            detail();
            if(changed)run('petition');
        });
    }
    const newest=a.mail.at(-1);
    if(newest.uid!==m.uid)body.append(route('최근 서신 · '+newest.title,newest.kind,()=>selectMail(newest.uid,true)));
    body.append(node('h4','','현재 경과 · '+a.phase),node('p','sgc-hint','기한　'+(a.due||'판단 전')));
    if(a.summary)body.append(node('div','sgc-text',a.summary));
    if(s.changed)body.append(node('p','sgc-hint','새 참고 범위로 서신을 다시 작성해 주세요.'));
    showHistory(body);
    const tail=a.stages.at(-1);
    if(tail)body.append(btn('진행 기록 · '+a.stages.length+'단계  〉',()=>stageView(),'sgc-link'));
    if(a.phase==='종결'||s.changed||newest.uid!==m.uid||letter&&!m.body){
        bottom(footer(),'서신함',inbox,newest.uid===m.uid?tail:null);
        return;
    }
    if(tail?.task==='draft')body.append(btn('왕명 집행  〉',()=>stageView(),'sgc-link'));
    else body.append(btn('명령 내리기  〉',()=>ordersView(),'sgc-link'));
    toolbar(detail);
    const f=footer(btn('군의',callCouncil),btn('책략',()=>plans(detail),'sgc-gold'),btn('직접 작성',()=>write(detail)));
    bottom(f,'서신함',inbox,tail);
}
function showHistory(body,until){
    const all=session.item.history;
    const list=until?all.slice(0,all.findIndex(x=>x.uid===until)+1):all;
    if(!list.length)return;
    const log=node('div','sgc-log');
    for(const h of list)log.append(node('h4','',h.name),node('div','',shown(h,session.item.translations.get(h.uid),'body')));
    body.append(disclosure('전체 기록 · '+list.length,log));
}
function callCouncil(){
    const body=sheet('군의 소집',session.item.title,'軍議');
    const agenda=input('논의할 안건을 적어 주세요.',session.agenda??session.topic,4);
    agenda.oninput=()=>{session.agenda=agenda.value};
    noteFocus(body,()=>callCouncil());
    body.append(node('h4','','논의할 안건'),agenda);
    footer(btn('돌아가기',detail),btn('소집하기',()=>{
        session.topic=agenda.value.trim()||session.item.title;
        run('open');
    },'sgc-gold'));
}
function leave(next){
    const a=session?.item;
    if(saving)return;
    if(!usable()||!a?.stages.length||a.through>(a.offset||0))return next();
    // A late completion must not add a new stage under the discard confirmation.
    if(active){active.abort();active=null;detail()}
    const ask=node('dialog','sgc-confirm');
    ask.append(node('p','','삽입하지 않은 기록이 있습니다. 저장되지 않고 종료됩니다. 종료하시겠습니까?'));
    const no=btn('아니오',()=>ask.close()),yes=btn('네',async()=>{
        if(saving)return;
        const s=session;
        if(!usable()||s?.item!==a){ask.close();return}
        const c=context(),temp=prepareDiscard(c,a.id,s.version);
        ask.close();
        if(!temp)return tell('기록이 변경됐어요. 현안을 다시 확인해 주세요.');
        active?.abort();active=null;
        saving=true;
        try{await commit(c,temp);if(usable()&&session===s){settings?.refresh();next()}}
        catch(e){tell(e.message)}
        finally{saving=false}
    });
    ask.append(row(yes,no));document.body.append(ask);
    ask.onclose=()=>ask.remove();ask.showModal();no.focus();
}
function inbox(){leave(()=>openBox())}
function toolbar(back){
    const h=dialog.querySelector('header');
    h.classList.add('sgc-with-review');
    h.append(btn('ⓘ 책략 검토',()=>review(back),'sgc-link sgc-review'));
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
async function insertStage(stage){
    if(!usable()||!session||active||saving||busy()||settings?.busy())return;
    const s=session,c=context(),stamp=JSON.stringify(prefs(c)),ac=active=new AbortController();
    const candidate=prepareInsert(c,s.item.id,stage.uid,s.version);
    if(!candidate){active=null;return tell('이미 삽입했거나 변경된 기록입니다.')}
    const check=()=>{
        if(!usable()||ac.signal.aborted||ac!==active||s!==session||busy()||
           replay(c).version!==s.version||stamp!==JSON.stringify(prefs(context())))throw Error('기록 또는 설정이 바뀌었습니다.');
    };
    const controls=[...dialog.querySelectorAll('button:not(:disabled)')];
    controls.forEach(b=>b.disabled=true);
    try{
        tell('컨텍스트 확인 중…');
        await checkSpace(c,worldPrompt(candidate.view,prefs(c).prompts.background),check);
        check();saving=true;
        await commit(c,candidate.temp);
        if(!usable()||session!==s)return;
        active=null;settings?.refresh();
        if(candidate.finish)openBox();
        else{
            reloadSession();
            stageView(session.item.stages.findIndex(h=>h.uid===stage.uid));
        }
        tell('주입 관리에 반영했습니다.');
    }catch(e){if(active===ac)tell(e.message)}
    finally{saving=false;if(active===ac)active=null;controls.forEach(b=>b.disabled=false)}
}
function stageView(index=session.item.stages.length-1){
    const a=session.item,h=a.stages[index];
    if(!h)return detail();
    const last=index===a.stages.length-1,r=h.report,order=h.task==='draft';
    const back=()=>stageView(index);
    const title=r?routes[r.type][0]+(r.phase==='종결'?' 결과':' 보고'):order?'왕명':h.task==='open'?'군의':h.name;
    const body=sheet(title,a.title,r?'報':order?'命':'軍議');
    const nav=node('div','sgc-nav');
    const previous=btn('〈 이전',()=>stageView(index-1),'sgc-link'),next=btn('다음 〉',()=>stageView(index+1),'sgc-link');
    previous.disabled=!index;next.disabled=last;
    nav.append(previous,node('span','',(index+1)+' / '+a.stages.length+' 단계'),next);body.append(nav);
    if(r)body.append(node('h4','',r.phase+(r.balance?' · '+r.balance:'')));
    const orig={body:h.body,...(r?{summary:r.summary}:{})},tr=a.translations.get(h.uid);
    body.append(node('div','sgc-text',shown(orig,tr,'body')));
    if(r)body.append(node('p','sgc-hint',shown(orig,tr,'summary')));
    translationTools(body,orig,tr,h.uid,back);
    showHistory(body,h.uid);
    let f;
    if(!last||r?.phase==='종결'||a.world?.phase==='종결'){
        f=footer();
    }else{
        toolbar(back);
        if(order)f=footer(btn('집행과 보고',()=>ordersView(true),'sgc-gold'));
        else if(r)f=footer(btn('군의',callCouncil),btn('책략',()=>plans(back)),btn('명령 내리기',()=>order(r.type)));
        else f=footer(btn('설전',()=>run('debate')),btn('책략',()=>plans(back),'sgc-gold'),btn('왕의 발언',()=>write(back,true)));
    }
    bottom(f,'현안으로',detail,h);
}
function put(action){
    if(!usable()||!session)return close();
    if(!session.country)return run('country',action);
    if(busy()||saving||active||replay(context()).version!==session.version)return tell('현안이 변경됐거나 처리 중입니다.');
    if(unsafe(action)||!action.trim()||!speech(session.country,action))return tell('일반 문장으로 적어 주세요.');
    record('draft',{country:session.country,text:action,manual:true},'');
}
function shown(source,tr,key){
    const p=prefs(context());
    return renderText(source[key],p.translateTo&&tr?.target===p.translateTo?tr.values[key]:null,p.trDisplay);
}
function translationTools(parent,source,tr,uid,back,update){
    const p=prefs(context());
    if(!p.translateTo)return;
    const valid=tr?.target===p.translateTo;
    const saveValues=values=>{
        if(update)update({target:p.translateTo,values});
        else{
            append(context(),{kind:'translation',id:session.item.id,uid,target:p.translateTo,values});
            save();reloadSession();
        }
        back();
    };
    const bar=node('div','sgc-translate');
    bar.append(btn(valid?'재번역':'번역',async()=>{
        if(active||saving||busy()||settings?.busy()||!usable())return;
        const s=session,ac=active=new AbortController(),stamp=JSON.stringify(p);
        let expired=false;
        const timeout=setTimeout(()=>{expired=true;ac.abort()},p.waitSeconds*1000);
        const controls=[...dialog.querySelectorAll('button:not(:disabled):not(.sgc-x)')];
        controls.forEach(b=>b.disabled=true);
        tell('번역 중…');
        try{
            const values=await translate(context(),p,source,ac.signal);
            if(expired)throw Error('번역 시간 초과');
            if(active!==ac||!usable()||session!==s||ac.signal.aborted||busy()||stamp!==JSON.stringify(prefs(context()))||s.version!==replay(context()).version)return;
            saveValues(values);
        }catch{if(active===ac)tell(expired?`번역 대기 시간 ${p.waitSeconds}초를 넘겼습니다. 기존 내용을 유지합니다.`:'번역에 실패했습니다. 기존 내용을 유지합니다.')}
        finally{
            clearTimeout(timeout);if(active===ac)active=null;
            controls.forEach(b=>b.disabled=false);
        }
    },'sgc-link'));
    if(valid)bar.append(btn('번역 수정',()=>{
        const body=sheet('번역 수정',p.translateTo,'譯'),boxes={};
        for(const [key,value] of Object.entries(source)){
            const box=boxes[key]=input('번역문',tr.values[key]||'',value.length>90?5:2);
            body.append(node('p','sgc-hint',value),box);
        }
        footer(btn('취소',back),btn('저장',()=>{
            if(!usable()||replay(context()).version!==session.version)return tell('기록이 변경되었습니다.');
            const values=Object.fromEntries(Object.entries(boxes).map(([k,b])=>[k,b.value.trim()]));
            if(Object.values(values).some(x=>!x))return tell('빈 번역문이 있습니다.');
            saveValues(values);
        },'sgc-gold'));
    },'sgc-link'));
    parent.append(bar);
}
function write(back,speech=false){
    const body=sheet(speech?'왕의 발언':'직접 작성',session.topic);
    const x=input(speech?'신하들에게 건넬 말':'왕이 내릴 명을 적어 주세요.','',5);body.append(x);
    footer(btn('돌아가기',back),btn(speech?'발언하기':'왕명 기록',()=>{
        const v=x.value.trim();if(!v||unsafe(v))return tell('일반 문장으로 적어 주세요.');
        if(speech)run('speak',v);else put(v);
    },'sgc-gold'));
}
function plans(back){
    if(!session.plans||session.cache!==cacheVersion)return run('plans','',()=>plans(back));
    const body=sheet('책략',session.topic,'策略');
    const src=sourceFields('plans',session),tr=session.plansTr;
    translationTools(body,src,tr,null,()=>plans(back),v=>session.plansTr=v);
    session.plans.forEach((p,i)=>{
        const value=k=>shown(src,tr,i+'.'+k);
        const card=node('section'),details=node('div','sgc-analysis');
        const headings={conditions:'실행 조건',interests:'이해관계',failure:'실패 조건',effect:'예상 효과',fit:'현재 국력과의 적합성'};
        for(const [k,title] of Object.entries(headings))if(k!=='fit'||p.fit)details.append(node('h4','',title),node('div','',value(k)));
        card.append(disclosure(['안전책 安','모험책 險','승부책 危'][i]+'  ·  '+value('title'),details),
            btn(value('action'),()=>put(p.action),'sgc-action'),row(btn('선택',()=>put(p.action)),btn('대필',()=>run('draft',p.action),'sgc-gold')));
        body.append(card);
    });
    footer(btn('돌아가기',back),btn('직접 작성',()=>write(()=>plans(back))));
}
function review(back){
    if(!session.review||session.cache!==cacheVersion)return run('review','',()=>review(back));
    const body=sheet('책략 검토',session.topic,'檢討');
    const src={text:session.review},tr=session.reviewTr;
    body.append(node('div','sgc-text',shown(src,tr,'text')));
    translationTools(body,src,tr,null,()=>review(back),v=>session.reviewTr=v);
    const current=latest(context());
    if(hasNumbers(current)){
        const box=node('div','sgc-analysis');
        for(const [name,values] of Object.entries(current.scores)){
            box.append(node('h4','',name));
            ['전력 · 군량 · 지휘력','정치적 결속 · 세수 · 국고','신뢰도 · 외교망 · 교섭력'].forEach((axes,i)=>{
                box.append(label(axes,node('span','',values.slice(3*i,3*i+3).map(x=>x??'—').join(' / '))));
            });
        }
        body.append(disclosure('현재 국력',box));
    }
    footer(btn('돌아가기',back),btn('책략',()=>plans(back),'sgc-gold'));
}

const routes={domestic:['내정','집행','결정','보류','철회'],diplomacy:['외교','사신 파견','요구','양보','수락','거절'],war:['전쟁','출병 명령','공격','방어','휴전','퇴각']};
function ordersView(issued=false){
    const body=sheet('왕명 집행',session.topic,'命');
    const current=session.item.report?.type;
    for(const [k,[title,...actions]] of Object.entries(routes)){
        body.append(route(title,actions.join(' · '),()=>issued?run(k,'직전의 왕명을 이어서 집행한다.'):order(k)));
    }
    if(current)body.prepend(node('p','sgc-hint','이전 보고 · '+routes[current][0]));
    footer(btn('돌아가기',issued?()=>stageView():detail));
}
function order(type){
    const [title,...actions]=routes[type],body=sheet(title,session.topic,'命');
    const x=input('구체적인 명령을 적어 주세요.','',4);
    const action=choose(['직접 명령',...actions].map(x=>[x,x]),'직접 명령');
    body.append(label('명령',action));
    const target=choose([['','현안에 따름'],...countries.filter(n=>n!==session.country).map(n=>[n,n])],'');
    if(type!=='domestic')body.append(label('상대국',target));
    body.append(node('h4','','왕의 명'),x);
    footer(btn('돌아가기',()=>ordersView()),btn('명령 내리기',()=>{
        if(!x.value.trim()&&action.selectedIndex===0)return tell('구체적인 명령을 적어 주세요.');
        run(type,[target.value,action.selectedIndex?action.value:'',x.value.trim()].filter(Boolean).join(' · '));
    },'sgc-gold'));
}
const unsafe=s=>/\{\{|<\/?(?:script|state)\b|\[(?:SGK|EVENT):|^\s*\//im.test(s);
function record(task,data,value){
    const s=session,a=s.item,c=context();
    const language=a.language||prefs(c).language;
    let ref,tr=data.translation;
    if(task==='petition'){
        const {translation,translationFailed,...letter}=data;
        if(s.mail.context){
            letter.title=s.mail.context.title;
            letter.due=s.mail.context.due||s.mail.due;
        }
        ref=append(c,{kind:'read',id:a.id,uid:s.mail.uid,data:letter,focus:s.ids,language});
        s.changed=false;
    }else{
        const beats=task==='draft'?[crown(data.country,data.text)]:[...data.beats];
        const prefix=task==='speak'||(routes[task]&&value!=='직전의 왕명을 이어서 집행한다.');
        if(prefix)beats.unshift(crown(data.country,value));
        if(tr){
            const values={...tr.values};
            if(task==='draft'){values.body=crown(data.country,values.text);delete values.text}
            if(prefix)values.body=beats[0]+'\n\n'+values.body;
            tr={...tr,values};
        }
        ref=append(c,{kind:'scene',id:a.id,name:task==='draft'?'왕명':fields[task],country:data.country,task,language,focus:s.ids,
            beats,due:data.due,report:data.report,related:data.related});
    }
    if(tr)append(c,{kind:'translation',id:a.id,uid:ref.n,...tr});
    save();reloadSession();
    if(task==='petition')detail();else stageView();
}
async function run(task,value='',after){
    if(active||settings?.busy())return tell('먼저 진행 중인 요청을 마쳐 주세요.');
    if(!usable()||!session)return close();
    if(busy())return tell('현재 응답이 끝난 뒤 다시 시도해 주세요.');
    if(unsafe(value))return tell('명령어나 태그 없이 일반 문장으로 적어 주세요.');
    const view=replay(context());
    if(view.version!==session.version)return tell('현안이 변경됐어요. 서신함에서 다시 열어 주세요.');
    const ac=active=new AbortController(),s=session;
    const controls=[...dialog.querySelectorAll('button:not(.sgc-x),textarea,select,input')].filter(b=>!b.disabled);
    controls.forEach(b=>b.disabled=true);
    const seconds=prefs(context()).waitSeconds;
    let expired=false;
    const timer=setTimeout(()=>{expired=true;ac.abort()},seconds*1000);
    tell((fields[task]||'국적 확인')+' 진행 중…');
    function ensure(){
        if(!usable()||active!==ac||session!==s||ac.signal.aborted||busy()||replay(context()).version!==view.version)
            throw Error('대화나 기록이 바뀌어 중단했어요.');
    }
    try{
        const data=await ask({context,session:s,task,input:value,view,ensure,signal:ac.signal});
        ensure();
        s.country=data.country;s.cache=cacheVersion;
        if(task==='country')record('draft',{country:data.country,text:value,manual:true},'');
        else if(task==='plans'||task==='review'){
            s[task]=task==='plans'?data.plans:data.text;s[task+'Tr']=data.translation;after();
        }else record(task,data,value);
        if(data.translationFailed)tell('번역을 받지 못해 원문을 표시합니다. 번역 버튼으로 다시 시도하세요.');
    }catch(e){
        if(ac===active){
            tell(expired?`요청 대기 시간 ${seconds}초를 넘겼습니다. 고급에서 대기 시간을 늘리거나 다시 시도하세요.`:
                ac.signal.aborted?'요청이 중단됐어요. 다시 시도해 주세요.':e.message);
            const parent=dialog.querySelector('.sgc-status');
            if(parent){
                parent.append(btn('다시 시도',()=>run(task,value,after),'sgc-link'));
                if(e.rejectedText&&!ac.signal.aborted)parent.append(disclosure('기록되지 않은 응답',node('div','sgc-text',e.rejectedText)));
                parent.scrollIntoView?.({block:'nearest'});
            }
        }
    }finally{
        clearTimeout(timer);
        if(active===ac){active=null;controls.forEach(b=>b.disabled=false)}
    }
}
function notify(op){
    if(!op?.letter)return;
    const id=signature(context());
    if(lastNotice===id)return;
    lastNotice=id;dismiss();
    const m=op.letter;
    notice=node('div','sgc-note');notice.setAttribute('role','status');
    const show=btn('',()=>{if(id===signature(context()))openBox(op.n);else dismiss()});
    const label=node('span','',NOTICE[m.kind]);
    label.append(node('small','',m.title+'　·　펼쳐 보기  〉'));
    show.append(node('span','sgc-knot'),label);
    const x=btn('×',dismiss);x.setAttribute('aria-label','알림 닫기');
    notice.append(show,x);document.body.append(notice);
}
const insertion='samguk_royal_progress';
function inject(text=''){
    const c=context();
    if(text||c.extensionPrompts?.[insertion]?.value)c.setExtensionPrompt(insertion,text,1,prefs(c).depth,false,0);
}
function reset(){
    if(dialog.open)close();
    dismiss();
}
function sync(){
    const c=context(),existing=document.querySelector('#chat .sgc-order');
    const on=enabled();
    if(notice&&(!on||lastNotice!==signature(c)))dismiss();
    if(dialog.open&&!usable())close();
    if(!on){existing?.remove();inject();settings?.refresh();return}
    const i=c.chat.findLastIndex(m=>!m.is_user&&!m.is_system);
    const edit=i<0?null:document.querySelector('#chat .mes[mesid="'+i+'"] .mes_buttons .mes_edit');
    // The atlas keeps 圖 immediately before the pencil. Leave its slot intact.
    const anchor=edit?.previousElementSibling?.classList.contains('tm-mes-btn')?edit.previousElementSibling:edit;
    if(!anchor)existing?.remove();
    else if(!existing||existing.nextElementSibling!==anchor){
        const seal=existing||btn('命',()=>openBox(),'mes_button sgc-order interactable');
        seal.title='왕명 · 서신함';seal.setAttribute('aria-label',seal.title);anchor.before(seal);
    }
    settings?.refresh();
}
function track(name,fn){if(ev[name])bus.on(ev[name],fn)}
function accept(i,submitted){
    const op=receive(context(),i,submitted);
    if(op){save();notify(op)}
}
// Slash commands such as /inject can end before a generation actually starts.
track('GENERATION_STARTED',(type,options,dry)=>{
    if(dry||type==='quiet'||type==='impersonate')return;
    generation=waitingReply=null;reset();settings?.abort();inject();
});
track('GENERATION_AFTER_COMMANDS',(type,options,dry)=>{
    if(dry||type==='quiet'||type==='impersonate')return;
    const c=context();
    if(!enabled())return;
    const skip=['swipe','regenerate','continue'].includes(type)&&!c.chat.at(-1)?.is_user?1:0;
    const submitted=replay(c,Math.max(0,c.chat.length-skip));
    waitingReply=null;
    generation={scope:scope(c),submitted,before:signature(c)};
    inject(worldPrompt(submitted,prefs(c).prompts.background));
});
// MESSAGE_RECEIVED can be deferred by other async listeners even after the UI
// unlocks. Pair both signals with this exact reply, never with the next one.
function finishReply(g,m){
    const c=context();
    if(g.scope!==scope(c)||!enabled()||!m||m!==c.chat.at(-1)||m.is_user||m.is_system)return;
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
                waitingReply={...g,target:last,signature:endStamp};
            }
        }
        sync();
    },0);
});
track('CHAT_CHANGED',()=>{generation=waitingReply=null;inject();settings?.abort();reset();sync()});
for(const name of ['MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','MESSAGE_UPDATED']){
    track(name,()=>{waitingReply=null;reset();sync()});
}
let timer;
function schedule(){clearTimeout(timer);timer=setTimeout(sync,80)}
for(const name of ['CHAT_LOADED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED','MORE_MESSAGES_LOADED','APP_READY','SETTINGS_UPDATED'])track(name,schedule);
document.addEventListener('click',e=>{
    if(e.target.closest?.('#qr--bar,.qr--button,.qr--buttons,#send_but,#options,[data-qr--key],.qr--buttons-container')){
        schedule();setTimeout(sync,650);
    }
},true);
const form=document.getElementById('form_sheld');
if(form)new MutationObserver(()=>{if(form.classList.contains('script_success'))schedule()}).observe(form,{attributes:true,attributeFilter:['class']});
new MutationObserver(list=>{
    if(list.some(change=>[...change.addedNodes].some(n=>n.id==='toast-container'||n.classList?.contains('toast'))))schedule();
}).observe(document.body,{childList:true});
mountSettings({blocked:()=>active||saving||busy(),transact,saveHook:()=>{cacheVersion++;if(session){session.review='';session.plans=null}}})
    .then(obj=>{settings=obj;sync()}).catch(e=>tell(e.message));
sync();


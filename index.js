import * as host from '../../../../script.js';
import {prefs,ask,latest,hasNumbers,crown} from './council.js';
import {fields} from './prompts.js';
import {activeFlags as flags,clean as plain,scope,signature,append,replay,worldPrompt,receive,NOTICE,EVENTS} from './ledger.js';
import {mountSettings} from './settings.js';
import {countries} from './affairs.js';
const context=()=>SillyTavern.getContext();
const {eventSource:bus,eventTypes:ev}=context();
const dialog=document.createElement('dialog');
dialog.className='sgc-paper';
document.body.append(dialog);
let active=null,lastNotice='',notice=null,settings,generation,waitingReply,currentView,session,panelId,cacheVersion=0;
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
    b.addEventListener('click',()=>{if(!b.disabled)fn();});
    return b;
}
function input(label,val,rows=3){
    const x=node('textarea');x.rows=rows;x.value=val;x.setAttribute('aria-label',label);
    x.placeholder=label;return x;
}
function row(...parts){const r=node('div','sgc-row');r.append(...parts);return r;}
function close(){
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
    const x=btn('×',close,'sgc-x');x.setAttribute('aria-label','닫기');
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


dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
function route(title,sub,fn){
    const b=btn('',fn,'sgc-route');
    b.append(node('span','',title),node('small','',sub));return b;
}
function save(){
    settings?.refresh();
    context().saveMetadata().catch(()=>tell('채팅 저장에 실패했어요. 서버 연결을 확인하세요.'));
}
function openBox(uid=0){
    if(active||!enabled())return;
    dismiss();panelId=signature(context());session=null;
    const view=replay(context());
    if(uid&&view.letters.some(m=>m.uid===uid))return selectMail(uid,true);
    const count=[...view.cases.values()].filter(i=>i.phase!=='종결').length;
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
    s.version=view.version;s.review='';s.plans=null;s.cache=cacheVersion;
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
    const s=session,a=s.item,m=s.mail,letter=m.kind!=='제안';
    const body=sheet(m.kind,'서신함 · #'+a.id,m.kind==='국서'?'國書':m.kind==='밀서'?'密書':m.kind==='교지'?'敎旨':letter?'上疏':'議');
    body.append(node('h3','sgc-issue',m.title));
    if(!letter&&!a.world&&!a.through){
        body.append(node('p','sgc-hint','구버전 제안 · 현재 본 RP에 전달되지 않습니다.'),btn('미결 현안으로 등록',()=>{
            if(!usable()||busy()||active||replay(context()).version!==s.version)return tell('응답이 끝난 뒤 서신함에서 다시 열어 주세요.');
            append(context(),{kind:'registerProposal',id:a.id});
            save();reloadSession();detail();
        },'sgc-link'));
    }
    if(letter){
        if(m.body)body.append(node('div','sgc-text',m.body));
        else body.append(btn(s.changed?'다시 작성':'서신 펼치기',()=>run('petition'),'sgc-gold'));
        if(m.author)body.append(node('p','sgc-sender',m.author));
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
    if(a.phase==='종결'||s.changed||newest.uid!==m.uid||letter&&!m.body){
        footer(btn('서신함',()=>openBox()));return;
    }
    if(a.history.some(h=>['open','debate','speak'].includes(h.task)))body.append(btn('논의 이어 보기  〉',scene,'sgc-link'));
    if(a.report)body.append(btn('최근 보고  〉',reportView,'sgc-link'));
    if(a.history.at(-1)?.task==='draft')body.append(btn('왕명 집행  〉',draftView,'sgc-link'));
    else body.append(btn('명령 내리기  〉',ordersView,'sgc-link'));
    const f=footer(btn('군의',callCouncil),btn('책략',()=>plans(detail),'sgc-gold'),btn('직접 작성',()=>write(detail)));
    f.append(btn('서신함',()=>openBox(),'sgc-link'),btn('ⓘ 책략 검토',()=>review(detail),'sgc-link'));
}
function showHistory(body){
    const list=session.item.history;
    if(!list.length)return;
    const log=node('div','sgc-log');
    for(const h of list)log.append(node('h4','',h.name),node('div','',h.body));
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
function scene(){
    const a=session.item,last=a.history.findLast(h=>['open','speak','debate'].includes(h.task));
    const body=sheet(last?.task==='debate'?'설전':'군의',a.title,'軍議');
    body.append(node('div','sgc-text',last?.body));showHistory(body);
    const f=footer(btn('설전',()=>run('debate')),btn('책략',()=>plans(scene),'sgc-gold'),btn('왕의 발언',()=>write(scene,true)));
    f.append(btn('현안으로',detail,'sgc-link'),btn('ⓘ 책략 검토',()=>review(scene),'sgc-link'));
}
function write(back,speech=false){
    const body=sheet(speech?'왕의 발언':'직접 작성',session.topic);
    const x=input(speech?'신하들에게 건넬 말':'왕이 내릴 명을 적어 주세요.','',5);body.append(x);
    footer(btn('돌아가기',back),btn(speech?'발언하기':'입력창으로',()=>{
        const v=x.value.trim();if(!v||unsafe(v))return tell('일반 문장으로 적어 주세요.');
        if(speech)run('speak',v);else put(v);
    },'sgc-gold'));
}
function put(action){
    if(!usable())return close();
    if(!session.country)return run('country',action);
    const el=document.getElementById('send_textarea');
    if(!el)return tell('실리태번 입력창을 찾지 못했어요.');
    if(el.value.trim()&&!window.confirm('이미 입력한 글 뒤에 왕명을 덧붙일까요?'))return;
    el.value+=(el.value&&!el.value.endsWith('\n')?'\n':'')+crown(session.country,action);
    el.dispatchEvent(new Event('input',{bubbles:true}));close();el.focus();
}
function plans(back){
    if(!session.plans||session.cache!==cacheVersion)return run('plans','',()=>plans(back));
    const body=sheet('책략',session.topic,'策略');
    session.plans.forEach((p,i)=>{
        const card=node('section'),details=node('div','sgc-analysis');
        const headings={conditions:'실행 조건',interests:'이해관계',failure:'실패 조건',effect:'예상 효과',fit:'현재 국력과의 적합성'};
        for(const [k,title] of Object.entries(headings))if(k!=='fit'||p.fit)details.append(node('h4','',title),node('div','',p[k]));
        card.append(disclosure(['안전책 安','모험책 險','승부책 危'][i]+'  ·  '+p.title,details),
            btn(p.action,()=>put(p.action),'sgc-action'),row(btn('선택',()=>put(p.action)),btn('대필',()=>run('draft',p.action),'sgc-gold')));
        body.append(card);
    });
    footer(btn('돌아가기',back),btn('직접 작성',()=>write(()=>plans(back))));
}
function review(back){
    if(!session.review||session.cache!==cacheVersion)return run('review','',()=>review(back));
    const body=sheet('책략 검토',session.topic,'檢討');
    body.append(node('div','sgc-text',session.review));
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
function draftView(){
    const body=sheet('왕명',session.topic);
    body.append(node('div','sgc-text',session.item.history.at(-1)?.body));
    footer(btn('현안으로',detail),btn('집행과 보고',()=>ordersView(true),'sgc-gold'));
}
function ordersView(issued=false){
    const body=sheet('왕명 집행',session.topic,'命');
    const current=session.item.report?.type;
    for(const [k,[title,...actions]] of Object.entries(routes)){
        body.append(route(title,actions.join(' · '),()=>issued?run(k,'직전의 왕명을 이어서 집행한다.'):order(k)));
    }
    if(current)body.prepend(node('p','sgc-hint','이전 보고 · '+routes[current][0]));
    footer(btn('돌아가기',issued?draftView:detail));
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
function reportView(){
    const a=session.item,r=a.report;
    const body=sheet(routes[r.type][0]+(a.phase==='종결'?' 결과':' 보고'),a.title,'報');
    body.append(node('h4','',a.phase+(r.balance?' · '+r.balance:'')),
        node('div','sgc-text',a.history.findLast(h=>h.task===r.type)?.body),node('p','sgc-hint',r.summary));
    showHistory(body);
    if(a.phase==='종결'){footer(btn('서신함',()=>openBox()));return}
    const f=footer(btn('군의',callCouncil),btn('책략',()=>plans(reportView)),btn('명령 내리기',()=>order(r.type)));
    f.append(btn('현안으로',detail,'sgc-link'),btn('ⓘ 책략 검토',()=>review(reportView),'sgc-link'));
}
const unsafe=s=>/\{\{|<\/?(?:script|state)\b|\[(?:SGK|EVENT):|^\s*\//im.test(s);
function record(task,data,value){
    const s=session,a=s.item,c=context();
    if(task==='petition'){
        append(c,{kind:'read',id:a.id,uid:s.mail.uid,data,focus:s.ids});
        s.changed=false;
    }else{
        const beats=task==='draft'?[crown(data.country,data.text)]:[...data.beats];
        if(task==='speak'||(routes[task]&&a.history.at(-1)?.task!=='draft'))beats.unshift(crown(data.country,value));
        append(c,{kind:'scene',id:a.id,name:fields[task],country:data.country,task,focus:s.ids,beats,
            body:beats.join('\n\n'),due:data.due,report:data.report,related:data.related});
    }
    save();reloadSession();
    if(task==='petition')detail();
    else if(task==='draft')draftView();
    else if(routes[task])reportView();
    else scene();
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
    const timer=setTimeout(()=>ac.abort(),150000);
    tell((fields[task]||'국적 확인')+' 진행 중…');
    function ensure(){
        if(!usable()||active!==ac||session!==s||ac.signal.aborted||busy()||replay(context()).version!==view.version)
            throw Error('대화나 기록이 바뀌어 중단했어요.');
    }
    try{
        const data=await ask({context,session:s,task,input:value,view,ensure,signal:ac.signal});
        ensure();
        s.country=data.country;s.cache=cacheVersion;
        if(task==='country')put(value);
        else if(task==='plans'||task==='review'){
            s[task]=task==='plans'?data.plans:data.text;after();
        }else record(task,data,value);
    }catch(e){
        if(ac===active){
            tell(ac.signal.aborted?'요청이 중단됐어요. 다시 시도해 주세요.':e.message);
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
    if(text||c.extensionPrompts?.[insertion]?.value)c.setExtensionPrompt(insertion,text,1,0,false,0);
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
    if(existing&&existing.nextElementSibling!==edit)existing.remove();
    if(edit&&!edit.previousElementSibling?.classList.contains('sgc-order')){
        const seal=btn('命',()=>openBox(),'sgc-order');
        seal.title='왕명 · 서신함';seal.setAttribute('aria-label',seal.title);edit.before(seal);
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
mountSettings({blocked:()=>active||busy(),saveHook:()=>{cacheVersion++;if(session){session.review='';session.plans=null}}})
    .then(obj=>{settings=obj;sync()}).catch(e=>tell(e.message));
sync();


import {languages} from './language.js';
import {key,prefs,isEnabled,waitSeconds,lineCounts,testProfile,profileModel,taskNames} from './council.js';
import {failRate} from './power.js';
import {fields,groups,defaults,stamps,textOf,leftovers,rpPrompt,usedBy,outline,macrosOf,problems} from './prompts.js';
import {recipes} from './recipes.js';
import {sent,asText} from './requests.js';
import {activeFlags,replay,passage,scope,stageInjection,signature,getStore,unresolved,matter,missedFollowup,receive,mailRates} from './ledger.js';
const ctx=()=>SillyTavern.getContext();
function el(tag,name,text){
    const n=document.createElement(tag);n.className=name;n.textContent=text??'';return n;
}
function renderList(container,total,blocking,refresh,transact,mend){
    const c=ctx(),now=scope(c),box=container;
    box.replaceChildren();
    if(!c.getCurrentChatId()||c.groupId){
        total.textContent='';box.append(el('p','sg-empty','1인 채팅을 선택해 주세요.'));return;
    }
    const view=replay(c);
    const affairs=unresolved(view),count=affairs.length;
    const missed=!blocking()&&missedFollowup(c,view);
    if(missed){
        const stamp=signature(c),repair=el('button','menu_button','마지막 응답 반영');
        repair.type='button';repair.title=missed;
        repair.onclick=async()=>{
            const live=ctx();
            if(blocking()||stamp!==signature(live)||missed!==missedFollowup(live))return refresh();
            repair.disabled=true;
            const fixed=mend(live.chat.length-1);
            const current=signature(live);
            const received=await transact(live,temp=>receive(temp,temp.chat.length-1,replay(live,live.chat.length-1)));
            if((received||fixed)&&current===signature(ctx()))
                window.toastr?.success?.('마지막 응답을 반영했어요.');
        };
        box.append(el('p','sg-empty','미반영 · '+missed),repair);
    }
    total.textContent='미결 '+count+' · 경과 '+view.pending.length;
    if(!activeFlags(c).every(Boolean))box.append(el('p','sg-empty','국가·책략 규약 모두 필요 · 전달 일시정지'));
    else{
        const preview=el('details','sg-record');
        preview.append(el('summary','','본 RP 주입문 미리보기'));
        preview.ontoggle=()=>{
            if(!preview.open||now!==scope(ctx()))return;
            const text=rpPrompt(replay(ctx()),prefs(ctx()).pieces);
            const body=preview.querySelector('p')||el('p','sgc-log');
            body.textContent=text;
            preview.append(body);
        };
        box.append(preview);
    }
    if(!count&&!view.pending.length)box.append(el('p','sg-empty','현재 주입 중인 기록이 없습니다.'));
    function handle(label,kind,g){
        const b=el('button','menu_button',label);
        b.type='button';b.title=g.title;
        b.onclick=async()=>{
            if(blocking()){window.toastr?.warning('응답이 끝난 뒤 다시 시도해 주세요.');return}
            if(now!==scope(ctx()))return refresh();
            if(kind==='purge'&&!window.confirm('「'+g.title+'」 주입문을 영구삭제할까요?\n이 분기에서는 복원할 수 없어요. 채팅 원문과 분기 재현용 기록은 남아요.'))return;
            await transact(ctx(),temp=>stageInjection(temp,kind,g));
        };
        return b;
    }
    if(count)box.append(el('h3','','미결 현안'));
    for(const t of affairs){
        const d=el('details','sg-record');
        d.append(el('summary','','#'+t.id+' · '+t.title),el('p','sgc-log',matter(t)),handle('삭제','hideMatter',t));
        box.append(d);
    }
    if(view.pending.length)box.append(el('h3','','반영 대기 중인 경과'));
    for(const g of view.pending){
        const d=el('details','sg-record');
        d.append(el('summary','','#'+g.id+' · '+g.title),el('p','sgc-log',passage(g)),handle('삭제','hide',g));box.append(d);
    }
    if(view.trash.size){
        const bin=el('div','sg-bin');bin.append(el('h3','','삭제한 기록'));
        for(const g of [...view.trash.values()].reverse()){
            const d=el('details','sg-record');
            d.append(el('summary','',(g.matter?'현안':'경과')+' #'+g.id+' · '+g.title),el('p','sgc-log',g.matter||passage(g)));
            const r=el('div','sg-revert');
            r.append(handle('복원','restore',g),handle('영구삭제','purge',g));bin.append(d,r);
        }
        box.append(bin);
    }
}
export async function mountSettings({blocked,saveHook,transact,mend}){
    const path=new URL('./settings.html',import.meta.url);
    const result=await fetch(path);
    if(!result.ok)throw Error('설정 파일을 불러오지 못했습니다.');
    const t=document.createElement('template');
    t.innerHTML=await result.text();
    const root=t.content.firstElementChild;
    const host=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
    if(!host||document.getElementById(root.id))return;
    host.append(root);
    const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
    const toggle=$('#sgk-enabled'),switchRow=$('.sgk-switch-row'),controls=$('#sgk-controls');
    const tabs=all('[role=tab]'),panels=all('[role=tabpanel]'),profile=$('#sgk-profile'),probe=$('#sgk-test'),status=$('#sgk-test-result');
    const limit=$('#sgk-limit'),wait=$('#sgk-wait'),effort=$('#sgk-p2 select');
    const promptView=saved=>Object.fromEntries(Object.keys(fields).map(k=>[k,textOf(saved,k)]));
    const menu=$('#sgk-which'),text=$('textarea'),conf=prefs(ctx()),draft=promptView(conf.pieces);
    const depth=$('#sgk-depth'),reserve=$('#sgk-reserve');
    // SillyTavern handles the drawer animation and icon. Keep each section independent.
    for(const header of all('.sgk-group > .inline-drawer-toggle')){
        header.addEventListener('click',()=>{
            header.setAttribute('aria-expanded',String(header.querySelector('.inline-drawer-icon').classList.contains('down')));
        });
        header.onkeydown=e=>{
            if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(!e.repeat)header.click()}
        };
    }
    const sliders=all('.sgk-rate').map(row=>{
        const [range,number]=row.querySelectorAll('input');
        const set=n=>{
            range.value=number.value=String(n);
            range.setAttribute('aria-valuetext',n+'%');
        };
        range.oninput=()=>set(range.valueAsNumber);
        number.oninput=()=>{
            if(!number.validity.valid)return;
            range.value=number.value;
            range.setAttribute('aria-valuetext',number.value+'%');
        };
        number.onchange=()=>{
            if(Number.isFinite(number.valueAsNumber))set(Math.min(100,Math.max(0,Math.round(number.valueAsNumber))));
        };
        return {kind:row.dataset.kind,number,set};
    });
    // The chance that a gamble fails is one more slider of the same make, kept apart from the letters.
    const gamble=sliders.find(row=>row.kind==='승부수'),rates=sliders.filter(row=>row!==gamble);
    function showRates(values,fail){for(const row of rates)row.set(values[row.kind]);gamble.set(failRate(fail))}
    showRates(conf.mailRates,conf.failRate);
    const counts=all('.sgk-count input'),whole=box=>box.validity.valid&&Number.isSafeInteger(box.valueAsNumber);
    function checkCounts(){
        for(const box of counts)box.setAttribute('aria-invalid',String(!whole(box)));
        $('#sgk-count-hint').hidden=counts.every(whole);
    }
    function showCounts(values){for(const box of counts)box.value=values[box.dataset.task];checkCounts()}
    for(const box of counts)box.oninput=checkCounts;
    showCounts(conf.lineCounts);
    const trProfile=$('#sgk-tr-profile'),trProbe=$('#sgk-tr-test'),trResult=$('#sgk-tr-result'),model=$('#sgk-model');
    const when=$('#sgk-when'),mode=$('#sgk-display');
    when.value=conf.translateWhen;mode.value=conf.trDisplay;model.value=conf.translateModel;
    const custom='__custom__';
    function languageBox(selector,value,optional){
        const select=$(selector),field=$(selector+'-custom');
        if(optional)select.add(new Option('사용 안 함',''));
        for(const [k,v] of Object.entries(languages))select.add(new Option(v,k));
        select.add(new Option('직접 입력',custom));
        select.value=Object.hasOwn(languages,value)||!value?value:custom;
        if(select.value===custom)field.value=value;
        const update=()=>{field.hidden=select.value!==custom};
        update();select.onchange=()=>{update();syncLanguage()};
        return ()=>select.value===custom?field.value.trim():select.value;
    }
    const language=languageBox('#sgk-lang',conf.language),target=languageBox('#sgk-target',conf.translateTo,true);
    function syncLanguage(){
        const separate=!!trProfile.value,auto=when.value==='auto',on=!!$('#sgk-target').value;
        $('#sgk-tr-options').hidden=!on;$('#sgk-tr-off').hidden=on;
        $('#sgk-tr-own').hidden=!separate;
        $('#sgk-cost').textContent=(auto?(separate?'생성 1회 + 번역 1회로 나누어 요청합니다.':'생성과 번역을 한 번에 요청합니다.'):'번역할 때마다 1회 호출합니다.')+' 번역 연결은 기본에서 고릅니다.';
        trProbe.disabled=!!checking||!separate;
    }
    // saveSettingsDebounced schedules an application-wide write. Mark only the
    // matching panel after ST confirms success, never after a click alone.
    const pendingSaves=new Map();
    // Never copy credentials, server profiles, or chat data to the recovery slot.
    const recovery=el('button','menu_button','이 기기의 설정 복원');
    recovery.type='button';recovery.hidden=true;
    $('#sgk-p0').append(recovery);
    const account=await import('../../../user.js').catch(()=>null);
    function backupKey(){
        if(!account?.getCurrentUserHandle||account.accountsEnabled&&!account.currentUser?.handle)return null;
        return 'st-samguk:settings:1:'+account.getCurrentUserHandle();
    }
    function settingsCopy(source){
        const init=prefs({extensionSettings:{}}),copy={};
        for(const [k,v] of Object.entries(init)){
            if(k==='pieces')continue;
            const val=source?.[k];
            copy[k]=typeof val===typeof v&&(typeof v!=='number'||(Number.isSafeInteger(val)&&val>=0))?val:v;
        }
        copy.waitSeconds=waitSeconds(copy.waitSeconds);
        copy.mailRates=mailRates(source?.mailRates);
        copy.failRate=failRate(source?.failRate);
        copy.lineCounts=lineCounts(source?.lineCounts);
        // Texts of older versions are kept as well, even where no request reads them any more.
        copy.pieces=Object.fromEntries(Object.entries(source?.pieces||{}).filter(([,v])=>typeof v==='string'));
        return copy;
    }
    function backup(){
        try{
            const id=backupKey();
            if(!id)return;
            const snapshot=JSON.parse(localStorage.getItem(id)||'null');
            if(snapshot?.settings&&typeof snapshot.time==='number')return snapshot;
        }catch{}
    }
    function checkRecovery(){
        const device=backup();
        recovery.hidden=!device||JSON.stringify(settingsCopy(device.settings))===JSON.stringify(settingsCopy(prefs(ctx())));
    }
    function persist(c,panel,next){
        const note=panel.querySelector('.sgk-note');
        c.extensionSettings[key]=next;
        for(const entry of pendingSaves.values())entry.snapshot=JSON.stringify(next);
        pendingSaves.set(panel,{snapshot:JSON.stringify(next),account:backupKey()});
        note.textContent='저장 요청됨';
        try{c.saveSettingsDebounced()}
        catch{pendingSaves.delete(panel);note.textContent='저장 요청 실패'}
        saveHook(panel===switchRow);
    }
    const current=ctx();
    if(current.eventTypes?.SETTINGS_UPDATED)current.eventSource?.on(current.eventTypes.SETTINGS_UPDATED,()=>{
        const saved=prefs(ctx());
        for(const [panel,entry] of pendingSaves){
            if(entry.snapshot!==JSON.stringify(saved))continue;
            const note=panel.querySelector('.sgk-note');
            if(note?.textContent==='저장 요청됨')note.textContent='저장됨';
            pendingSaves.delete(panel);
            if(entry.account&&entry.account===backupKey()){
                try{
                    localStorage.setItem(entry.account,JSON.stringify({time:Date.now(),settings:settingsCopy(saved)}));
                    recovery.hidden=true;
                }catch{note.textContent='서버 저장됨 · 기기 백업 불가'}
            }
        }
    });
    let dirtyTr=false;
    let checking,options='',lastChat,lastList,dirtyProfile=false;
    // Save just this preference, independently of any unsaved panel edits.
    toggle.onchange=()=>{
        const c=ctx();
        persist(c,switchRow,{...prefs(c),enabled:toggle.checked});
        refresh();
    };
    toggle.disabled=false;
    function refresh(){
        const c=ctx(),on=isEnabled(c);
        toggle.checked=on;
        controls.hidden=!on;
        $('#sgk-off-hint').hidden=on;
        $('.sgk-switch-value').textContent=on?'켜짐':'꺼짐';
        if(!on){lastList=undefined;return}
        const flag=activeFlags(c),chat=scope(c);
        if(lastChat!==chat){checking?.abort();status.textContent='';lastChat=chat}
        const state=$('.sg-state');
        state.replaceChildren();
        if(!c.getCurrentChatId()||c.groupId)state.textContent='채팅 미선택';
        else for(const i of [1,0]){
            if(!i)state.append(el('i',''));
            const s=el('span',flag[i]?'on':'',i?'국가 정세':'책략 호출');
            s.append(el('b','',flag[i]?'적용':'해제'));state.append(s);
        }
        const profiles=(c.extensionSettings.connectionManager?.profiles||[]).filter(p=>p.mode!=='tc'&&profileModel(p));
        const key=JSON.stringify(profiles.map(p=>[p.id,p.name,profileModel(p)]));
        if(key!==options){
            const selectedTr=dirtyTr?trProfile.value:prefs(c).translateConn;
            trProfile.replaceChildren(new Option('생성 프로필과 동일',''));
            for(const p of profiles)trProfile.add(new Option(p.name,p.id));
            if(selectedTr&&!profiles.some(p=>p.id===selectedTr))trProfile.add(new Option('연결을 확인하세요',selectedTr));
            trProfile.value=selectedTr;
            const chosen=dirtyProfile?profile.value:prefs(c).profile;
            profile.replaceChildren(new Option('보조 프로필 선택',''));
            for(const p of profiles)profile.add(new Option(p.name,p.id));
            if(chosen&&!profiles.some(p=>p.id===chosen))profile.add(new Option('연결을 확인하세요',chosen));
            profile.value=chosen;
            options=key;status.textContent='';
        }
        probe.disabled=!!checking||!profile.value;syncLanguage();
        if(!$('#sgk-injections').hidden){
            const revision=signature(c)+':'+(getStore(c).journal.at(-1)?.n??0)+':'+!!(blocked()||checking);
            if(lastList!==revision){
                renderList($('.sg-list'),$('.sg-total'),()=>blocked()||checking,refresh,transact,mend);
                lastList=revision;
            }
        }else lastList=undefined;
    }
    const show=i=>{
        tabs.forEach((t,k)=>{t.setAttribute('aria-selected',k===i);t.tabIndex=k===i?0:-1;panels[k].hidden=i!==k});
        refresh();
    };
    tabs.forEach((t,i)=>{
        t.onclick=()=>show(i);
        t.onkeydown=e=>{
            const dir={ArrowLeft:-1,ArrowRight:1}[e.key];if(!dir)return;
            e.preventDefault();const j=(i+dir+tabs.length)%tabs.length;show(j);tabs[j].focus();
        };
    });
    $('.inline-drawer-toggle').addEventListener('click',()=>{checkRecovery();refresh()});
    recovery.onclick=()=>{
        const saved=backup(),c=ctx();
        if(!saved||blocked()||checking||pendingSaves.size)return;
        const next=settingsCopy(saved.settings);
        const name=c.extensionSettings.connectionManager?.profiles?.find(x=>x.id===next.profile)?.name;
        if(!window.confirm(new Date(saved.time).toLocaleString()+'에 이 브라우저에 보관된 삼국시대 설정을 복원할까요?\n보조 프로필 · '+(name||'연결 확인 필요')+'\n저장한 프롬프트와 이 확장의 설정을 교체합니다.'))return;
        dirtyProfile=dirtyTr=false;options='';status.textContent=trResult.textContent='';
        limit.value=next.maxTokens;wait.value=next.waitSeconds;depth.value=next.depth;reserve.value=next.reserve;
        showRates(next.mailRates,next.failRate);showCounts(next.lineCounts);
        effort.selectedIndex=Math.max(0,efforts.indexOf(next.effort));
        when.value=next.translateWhen;mode.value=next.trDisplay;model.value=next.translateModel;
        for(const [id,v] of [['#sgk-lang',next.language],['#sgk-target',next.translateTo]]){
            const manual=v&&!Object.hasOwn(languages,v);
            $(id).value=manual?custom:v;
            $(id+'-custom').hidden=!manual;$(id+'-custom').value=manual?v:'';
        }
        Object.assign(draft,promptView(next.pieces));
        persist(c,$('#sgk-p0'),{...prefs(c),...next});display();refresh();
    };
    checkRecovery();
    profile.onfocus=refresh;
    profile.onchange=()=>{dirtyProfile=true;checking?.abort();status.textContent='';probe.disabled=!profile.value||!!checking;syncLanguage()};
    trProfile.onchange=()=>{dirtyTr=true;checking?.abort();trResult.textContent='';syncLanguage()};
    when.onchange=syncLanguage;
    trProbe.onclick=async()=>{
        const id=trProfile.value;
        if(!id||checking||blocked())return;
        const check=checking=new AbortController(),timer=setTimeout(()=>check.abort(),60000);
        trProbe.disabled=true;trResult.textContent='확인 중…';
        try{
            await testProfile(ctx(),id,check.signal,model.value.trim());
            if(!check.signal.aborted)trResult.textContent='연결 성공';
        }catch(e){trResult.textContent=check.signal.aborted?'테스트 중단':e.message}
        finally{clearTimeout(timer);checking=null;refresh()}
    };
    probe.onclick=async()=>{
        if(!profile.value||checking||blocked())return;
        const id=profile.value,check=checking=new AbortController(),timer=setTimeout(()=>check.abort(),60000);
        probe.disabled=true;status.textContent='확인 중…';
        try{
            await testProfile(ctx(),id,check.signal);
            if(id===profile.value&&!check.signal.aborted)status.textContent='연결 성공';
        }catch(e){if(id===profile.value)status.textContent=check.signal.aborted?'테스트 중단':e.message}
        finally{clearTimeout(timer);checking=null;probe.disabled=!profile.value}
    };
    const group=$('#sgk-group');
    groups.forEach(([name],i)=>group.add(new Option(name,i)));
    const ARCHIVE='archive',kept=()=>leftovers(prefs(ctx()).pieces),stored=k=>k in fields?null:prefs(ctx()).pieces[k];
    if(Object.keys(kept()).length)group.add(new Option('이전 문안 보관',ARCHIVE));
    // Edited while the default was another one. The edit stays in use until the user decides.
    const outdated=k=>k in fields&&!!prefs(ctx()).pieces[k]&&prefs(ctx()).stamps?.[k]!==stamps[k];
    function listItems(key){
        menu.replaceChildren();
        const archive=group.value===ARCHIVE;
        for(const [k,v] of Object.entries(archive?kept():groups[group.value][1]))
            menu.add(new Option(v+(archive||!prefs(ctx()).pieces[k]?'':outdated(k)?' · 고침 (이전 기본값)':' · 고침'),k));
        if(key)menu.value=key;
    }
    function edit(key){
        group.value=groups.findIndex(([,items])=>key in items);
        listItems(key);display();
    }
    group.onchange=()=>{listItems();display()};
    listItems();
    $('#sgk-problems').textContent=problems.join(' ');$('#sgk-problems').hidden=!problems.length;
    const combos=$('#sgk-recipes'),which=combos.querySelector('select'),order=combos.querySelector('ol');
    const named=task=>({main:'본 RP 주입',main_idle:'본 RP 주입 · 전달할 현안이 없을 때'}[task]||taskNames[task]);
    for(const task of Object.keys(recipes))which.add(new Option(named(task),task));
    which.onchange=()=>{
        // The same table builds the real request, so the two cannot differ.
        const jump=(key,name)=>{
            const open=el('button','sgk-jump',name);open.type='button';open.onclick=()=>{edit(key);text.scrollIntoView({block:'center'})};return open;
        };
        order.replaceChildren(...outline(which.value).map(({key,name,when,choices})=>{
            const li=document.createElement('li');
            if(key)li.append(jump(key,name));else li.textContent=name;
            if(when)li.append(el('small','',when));
            for(const one of choices||[])li.append(jump(one.key,one.name),el('small','',one.when));
            return li;
        }),...which.value==='main_idle'?[]:[el('li','',which.value==='main'?'현안 태그 규칙 · 코드가 붙임':'출력 형식 · 코드가 붙임')]);
    };
    which.onchange();
    const log=$('#sgk-sent'),pick=log.querySelector('select'),about=log.querySelector('small'),parts=log.querySelector('.sgk-parts'),copy=log.querySelector('button');
    function listSent(){
        pick.replaceChildren(...sent.map((item,i)=>new Option(item.at.toLocaleTimeString('ko-KR')+' · '+item.name+' · '+item.state,i)));
        pick.hidden=copy.hidden=!sent.length;
        if(sent.length)return showSent();
        parts.replaceChildren();about.textContent='이 창을 연 뒤로 보낸 요청이 없습니다. 최근 20개를 보여 주며 새로고침하면 사라집니다.';
    }
    async function showSent(){
        const item=sent[pick.value],count=async s=>{try{return await ctx().getTokenCountAsync(s)}catch{return null}};
        const size=n=>n==null?'':' · '+n.toLocaleString()+'토큰';
        const rows=[...item.parts,{name:'응답',text:item.answer||item.state}].map(p=>{
            const d=el('details','sg-record'),s=el('summary','',p.name+(p.role?p.role==='system'?' · 시스템':' · 사용자':''));
            d.append(s,el('p','sgk-raw',p.text));return {s,p,d};
        });
        parts.replaceChildren(...rows.map(r=>r.d));
        about.textContent=[item.model,item.seconds&&item.seconds+'초'].filter(Boolean).join(' · ');
        let total=0;
        for(const {s,p} of rows){
            const n=await count(p.text);
            if(sent[pick.value]!==item)return;
            s.append(size(n));if(p.role)total+=n||0;
        }
        about.append(' · 보낸 글'+size(total).replace(' · ',' '));
    }
    log.ontoggle=()=>{if(log.open)listSent()};
    pick.onchange=showSent;
    copy.onclick=async()=>{
        const item=sent[pick.value];if(!item)return;
        // The clipboard itself is only there on https and localhost. SillyTavern's own copy works on both.
        try{await (await import('../../../utils.js')).copyText(asText(item));copy.textContent='복사했습니다'}
        catch{copy.textContent='복사하지 못했습니다'}
        setTimeout(()=>copy.textContent='전체 복사',1800);
    };
    limit.value=conf.maxTokens;wait.value=conf.waitSeconds;depth.value=conf.depth;reserve.value=conf.reserve;
    const efforts=['','low','medium','high'];
    effort.selectedIndex=Math.max(0,efforts.indexOf(conf.effort));
    function display(){
        const old=stored(menu.value);
        text.readOnly=old!=null;$('#sgk-p1 .sgk-actions').hidden=old!=null;
        $('#sgk-stale').hidden=!outdated(menu.value);
        if(old!=null){
            text.value=old;text.scrollTop=0;
            $('#sgk-used').textContent='이전 버전에서 고쳐 저장한 글입니다. 지금은 어떤 요청에도 들어가지 않으며 보관만 합니다.';
            return;
        }
        $('#sgk-stale').textContent='기본 문안이 바뀌기 전에 고쳐 저장한 글이 쓰이고 있습니다. ‘기본값으로’를 누르면 새 기본 문안을 볼 수 있고, 저장하기 전까지는 바뀌지 않습니다. 지금 글을 그대로 쓰려면 ‘이 항목 저장’을 누르세요.';
        text.value=draft[menu.value];text.scrollTop=0;
        $('#sgk-p1 .sgk-note').textContent=text.value===textOf(prefs(ctx()).pieces,menu.value)?'저장됨':'수정 중';
        const macros=macrosOf(menu.value);
        $('#sgk-used').textContent='쓰이는 곳: '+(menu.value==='translate_together'?'번역을 함께 받는 모든 생성 요청의 출력 형식':
            usedBy(menu.value).map(t=>({main:'본 RP 주입',main_idle:''}[t]??taskNames[t])).filter(Boolean).join(', '))+
            (macros?'\n넣을 수 있는 자리표시: '+macros:'');
    }
    menu.onchange=display;display();
    text.oninput=()=>{draft[menu.value]=text.value};
    $('#sgk-reset').onclick=()=>{draft[menu.value]=defaults[menu.value];display()};
    for(const panel of panels){
        const help=panel.querySelector('.sgk-help'),tip=panel.querySelector('.sgk-tip');
        if(help)help.onclick=()=>{tip.hidden=!tip.hidden;help.setAttribute('aria-expanded',!tip.hidden)};
        const save=panel.querySelector('.sgk-actions button');if(!save)continue;
        const note=panel.querySelector('.sgk-note');
        panel.oninput=e=>{if(panel.id!=='sgk-p1'||e.target===text)note.textContent='수정 중'};
        save.onclick=()=>{
            if(checking||blocked()){note.textContent='생성 후 저장하세요';return}
            const c=ctx(),next=prefs(c);
            if(panel.id==='sgk-p0'){
                dirtyProfile=dirtyTr=false;next.profile=profile.value;
                next.translateConn=trProfile.value;next.translateModel=model.value.trim();
            }else if(panel.id==='sgk-p2'){
                const invalid=[limit,wait,...counts,...sliders.map(r=>r.number),depth,reserve].find(b=>!whole(b));
                if(invalid){
                    const header=invalid.closest('.sgk-group').querySelector('.inline-drawer-toggle');
                    if(header.getAttribute('aria-expanded')==='false')header.click();
                    note.textContent=counts.includes(invalid)?'발언 수를 확인하세요':'정수 범위를 확인하세요';
                    requestAnimationFrame(()=>{invalid.focus();invalid.reportValidity()});
                    return;
                }
                next.mailRates=mailRates(Object.fromEntries(rates.map(r=>[r.kind,r.number.valueAsNumber])));
                next.failRate=failRate(gamble.number.valueAsNumber);
                next.lineCounts=lineCounts(Object.fromEntries(counts.map(b=>[b.dataset.task,b.valueAsNumber])));
                next.maxTokens=Number(limit.value);next.waitSeconds=wait.valueAsNumber;next.effort=efforts[effort.selectedIndex];
                next.depth=depth.valueAsNumber;next.reserve=reserve.valueAsNumber;
            }else if(panel.id==='sgk-p3'){
                if(!language()||($('#sgk-target').value&&!target())||/[{}<>\[\]]/.test(language()+target())){note.textContent='언어를 입력하세요';return}
                Object.assign(next,{language:language(),translateTo:target(),translateWhen:when.value,trDisplay:mode.value});
            }else{
                if(!text.value.trim()){note.textContent='내용을 입력하세요';return}
                const k=menu.value,p={...next.pieces},seen={...next.stamps};
                if(!(k in fields))return;
                if(text.value===defaults[k]){delete p[k];delete seen[k]}else{p[k]=text.value;seen[k]=stamps[k]}
                next.pieces=p;next.stamps=seen;
            }
            persist(c,panel,next);
            if(panel.id==='sgk-p1'){listItems(menu.value);$('#sgk-stale').hidden=!outdated(menu.value)}
        };
    }
    show(0);
    return {refresh,busy:()=>!!checking,abort:()=>checking?.abort()};
}

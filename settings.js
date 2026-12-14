import {key,prefs,testProfile,profileModel} from './council.js';
import {fields,defaults} from './prompts.js';
import {activeFlags,replay,passage,scope,stageInjection,signature,getStore,worldPrompt,unresolved,matter,missedFollowup,receive} from './ledger.js';
const ctx=()=>SillyTavern.getContext();
function el(tag,name,text){
    const n=document.createElement(tag);n.className=name;n.textContent=text??'';return n;
}
function renderList(container,total,blocking,refresh){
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
            if(!receive(live,live.chat.length-1,view))return refresh();
            refresh();
            try{await live.saveMetadata()}
            catch{window.toastr?.error?.('주입 변경을 저장하지 못했어요. 연결을 확인하세요.');return}
            window.toastr?.success?.('마지막 응답을 반영했어요.')
        };
        box.append(el('p','sg-empty','미반영 · '+missed),repair);
    }
    total.textContent='미결 '+count+' · 경과 '+view.pending.length;
    if(!activeFlags(c)[0])box.append(el('p','sg-empty','책략 호출 해제 · 전달 일시정지'));
    else if(count||view.pending.length){
        const preview=el('details','sg-record');
        preview.append(el('summary','','본 RP 주입문 미리보기'));
        preview.ontoggle=()=>{
            if(!preview.open||now!==scope(ctx()))return;
            const text=worldPrompt(replay(ctx()),prefs(ctx()).prompts.background);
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
            if(kind==='purge'&&!window.confirm('「'+g.title+'」 주입문을 영구삭제할까요?\n복원할 수 없어요. 서신과 채팅은 남아요.'))return;
            if(!stageInjection(ctx(),kind,g))return refresh();
            refresh();
            try{await ctx().saveMetadata()}catch{window.toastr?.error('주입 변경을 저장하지 못했어요. 연결을 확인하세요.')}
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
export async function mountSettings({blocked,saveHook}){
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
    const tabs=all('[role=tab]'),panels=all('[role=tabpanel]'),profile=$('#sgk-profile'),probe=$('#sgk-test'),status=$('#sgk-test-result');
    const focus=$('#sgk-p0 select:not(#sgk-profile)'),limit=$('#sgk-p2 input'),effort=$('#sgk-p2 select');
    const menu=$('#sgk-which'),text=$('textarea'),conf=prefs(ctx()),draft={...defaults,...conf.prompts};
    let checking,options='',lastChat,lastList,dirtyProfile=false;
    function refresh(){
        const c=ctx(),flag=activeFlags(c),chat=scope(c);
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
            const chosen=dirtyProfile?profile.value:prefs(c).profile;
            profile.replaceChildren(new Option('보조 프로필 선택',''));
            for(const p of profiles)profile.add(new Option(p.name,p.id));
            profile.value=profiles.some(p=>p.id===chosen)?chosen:'';
            options=key;status.textContent='';
        }
        probe.disabled=!!checking||!profile.value;
        if(!$('#sgk-injections').hidden){
            const revision=signature(c)+':'+getStore(c).journal.length+':'+!!(blocked()||checking);
            if(lastList!==revision){
                renderList($('.sg-list'),$('.sg-total'),()=>blocked()||checking,refresh);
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
    $('.inline-drawer-toggle').addEventListener('click',refresh);
    profile.onfocus=refresh;
    profile.onchange=()=>{dirtyProfile=true;checking?.abort();status.textContent='';probe.disabled=!profile.value||!!checking};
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
    for(const [k,v] of Object.entries(fields))menu.add(new Option(v,k));
    focus.selectedIndex=conf.focus===3?1:0;limit.value=conf.maxTokens;
    const efforts=['','low','medium','high'];
    effort.selectedIndex=Math.max(0,efforts.indexOf(conf.effort));
    function display(){
        text.value=draft[menu.value];text.scrollTop=0;
        $('#sgk-p1 .sgk-note').textContent=text.value===(prefs(ctx()).prompts[menu.value]||defaults[menu.value])?'저장됨':'수정 중';
    }
    menu.onchange=display;display();
    text.oninput=()=>{draft[menu.value]=text.value};
    $('#sgk-reset').onclick=()=>{draft[menu.value]=defaults[menu.value];display()};
    for(const panel of panels){
        const help=panel.querySelector('.sgk-help'),tip=panel.querySelector('.sgk-tip');
        help.onclick=()=>{tip.hidden=!tip.hidden;help.setAttribute('aria-expanded',!tip.hidden)};
        const save=panel.querySelector('.sgk-actions button');if(!save)continue;
        const note=panel.querySelector('.sgk-note');
        panel.oninput=e=>{if(e.target!==menu)note.textContent='수정 중'};
        save.onclick=()=>{
            if(checking||blocked()){note.textContent='생성 후 저장하세요';return}
            const c=ctx(),next=prefs(c);
            if(panel.id==='sgk-p0'){
                dirtyProfile=false;next.profile=profile.value;next.focus=focus.selectedIndex?3:1;
            }else if(panel.id==='sgk-p2'){
                if(!limit.value||!limit.reportValidity()){note.textContent='512~8192';return}
                next.maxTokens=Number(limit.value);next.effort=efforts[effort.selectedIndex];
            }else{
                if(!text.value.trim()){note.textContent='내용을 입력하세요';return}
                const p={...next.prompts};
                if(text.value===defaults[menu.value])delete p[menu.value];else p[menu.value]=text.value;
                next.prompts=p;
            }
            c.extensionSettings[key]=next;c.saveSettingsDebounced();saveHook();note.textContent='저장됨';
        };
    }
    show(0);
    return {refresh,busy:()=>!!checking,abort:()=>checking?.abort()};
}

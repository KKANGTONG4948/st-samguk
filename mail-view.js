// This grammar is for display only. Never feed translated or repaired text to receive().
// C-호출숨김.json uses the same pattern. An unmatched ordinary bracket is not a control.
const gap=String.raw`[ \t\u00a0\u200b\ufeff]*`;
const prefix=String.raw`[\[［【]`+gap;
const event='(?:EVENT|이벤트)'+gap+'[:：]'+gap+'(?:WAR|DIPLOMACY|DOMESTIC|STRATEGY|전쟁|외교|내정|책략|전략)';
const directive='SGK'+gap+'[:：]'+gap+'(?:MAIL|BRIEF|CASE|SEEN|RP|READ|서신|메일|요지|요약|현안|사례|진행|확인|열람)'+gap+String.raw`[|｜][^\]］】\[［【\r\n]*`;
const tag=prefix+'(?:'+event+gap+'|'+directive+')'+String.raw`(?:[\]］】]|(?=\r?$))`;
const start='(?:<!--|&lt;!--)',end='(?:-->|--&gt;)';
const whole=start+'\\s*'+tag+'(?:\\s*'+tag+')*\\s*'+end;
const one='(?:'+start+gap+')?'+tag+'(?:'+gap+tag+')*(?:'+gap+end+')?';
export const displayControls=new RegExp('^'+gap+'(?:'+whole+'|'+one+')'+gap+'(?:\\r\\n?|\\n|$|(?=<choices>))','gim');
const begins=new RegExp(prefix+'(?:SGK|EVENT|이벤트)'+gap+'[:：]','i');
const protectedElements='iframe,textarea,script,style,button,input,select,svg,.sgc-note,[contenteditable="true"]';
const block='br,p,div,section,article,li,pre,blockquote,hr,h1,h2,h3,h4,h5,h6';

// Use logical lines, including <br> and fragmented inline text. Keep all other
// nodes intact: rebuilding mes_text can destroy Helper frames and their listeners.
export function hideControls(root){
    if(!begins.test(root.textContent))return;
    let text='';
    const spans=[];
    function boundary(){if(text&&!text.endsWith('\n'))text+='\n'}
    function visit(el){
        if(el.nodeType===3){
            spans.push({el,start:text.length,end:text.length+el.length});
            text+=el.data;
        }else if(el.nodeType===1){
            if(el.matches(protectedElements)){boundary();return}
            const wrap=el.matches(block);
            if(wrap)boundary();
            for(const child of el.childNodes)visit(child);
            if(wrap)boundary();
        }
    }
    visit(root);
    let pos=spans.length-1;
    for(const hit of [...text.matchAll(displayControls)].reverse()){
        const end=hit.index+hit[0].length;
        while(pos>=0&&spans[pos].start>=end)pos--;
        for(let i=pos;i>=0&&spans[i].end>hit.index;i--){
            const part=spans[i],from=Math.max(hit.index,part.start);
            const n=Math.min(part.end,end)-from;
            if(n>0)part.el.deleteData(from-part.start,n);
        }
    }
}

const choiceStart='.sg4-guide,.custom-sg4-guide,choices,iframe[title^="수묵 선택지"]';
function anchor(body){
    const marker=body.querySelector(choiceStart);
    if(marker?.tagName==='IFRAME')return marker.closest('.TH-render')||marker;
    if(marker)return marker;
    // Helper can replace the code block before exposing its iframe.
    return [...body.querySelectorAll('pre')].find(pre=>pre.textContent.trimStart().startsWith('<!--SG4CHOICE-->'))||null;
}

// Repainting an ST message never receives a letter or draws a probability.
// The journal of the selected branch is the sole source of active links.
export function inlineMail({context,create,eligible}){
    let chat=null,frame=0,entries=new Map(),owner;
    const dirty=new Set(),owned=new WeakSet();
    function paint(row){
        if(!chat?.contains(row))return;
        const body=row.querySelector('.mes_text'),index=Number(row.getAttribute('mesid'));
        if(!body)return;
        const c=context(),msg=c.chat[index],entry=entries.get(index);
        const usable=msg&&!msg.is_user&&!msg.is_system&&!c.groupId&&eligible(c,msg);
        const old=body.querySelector('.sgc-note');
        if(!usable||owner!==c.chat||!entry||entry.message!==msg||entry.raw!==msg.mes||entry.swipe!==msg.swipe_id||
            body.querySelector('textarea,[contenteditable="true"]')){
            old?.remove();
            if(usable)hideControls(body);
            return;
        }
        hideControls(body);
        const next=anchor(body);
        const panel=owned.has(old)&&old.dataset.letter===entry.key?old:create(entry);
        if(panel!==old){owned.add(panel);old?.remove();panel.dataset.letter=entry.key}
        if(next){
            if(panel.nextSibling!==next)next.before(panel);
        }else if(body.lastChild!==panel)body.append(panel);
    }
    function flush(){
        frame=0;
        for(const row of dirty)paint(row);
        dirty.clear();
    }
    const observer=new MutationObserver(changes=>{
        for(const change of changes){
            const target=change.target.nodeType===1?change.target:change.target.parentElement;
            if(target?.closest('.sgc-note,textarea,script,style'))continue;
            const row=target?.closest('.mes[mesid]');
            if(row&&target.closest('.mes_text'))dirty.add(row);
            for(const n of change.addedNodes){
                if(n.nodeType!==1)continue;
                if(n.matches('.mes[mesid]'))dirty.add(n);
                else if(row&&n.matches('.mes_text'))dirty.add(row);
                else if(!row)for(const r of n.querySelectorAll('.mes[mesid]'))dirty.add(r);
            }
        }
        if(dirty.size&&!frame)frame=requestAnimationFrame(flush);
    });
    function stop(){
        observer.disconnect();cancelAnimationFrame(frame);frame=0;dirty.clear();
        chat?.querySelectorAll('.sgc-note').forEach(n=>n.remove());
        entries.clear();chat=owner=null;
    }
    function refresh(items){
        const root=document.getElementById('chat');
        if(!root){stop();return}
        if(root!==chat){
            stop();chat=root;
            observer.observe(chat,{childList:true,subtree:true,characterData:true});
        }
        const c=context();
        owner=c.chat;entries=new Map();
        for(const item of items){
            const i=item.mail.at-1,message=c.chat[i];
            if(!message)continue;
            entries.set(i,{...item,message,raw:message.mes,swipe:message.swipe_id});
        }
        for(const row of chat.querySelectorAll('.mes[mesid]'))paint(row);
    }
    return {refresh,stop};
}

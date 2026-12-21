// Display copies for the settings drawer. Nothing here is written to the journal.
import {linesOf} from './flow.js';
import {renderText} from './language.js';
import {translate} from './council.js';
import {signature} from './ledger.js';

function savedPairs(view,target){
    const pairs=new Map();
    const put=(source,copy)=>{
        if(!source||!copy)return;
        const key=source.trim(),value=copy.trim();
        // Identical words with conflicting translations cannot safely be reused.
        if(pairs.has(key)&&pairs.get(key)!==value)pairs.set(key,null);
        else pairs.set(key,value);
    };
    for(const item of view.cases.values()){
        const values=id=>{
            const t=item.translations.get(id);
            return t?.target===target?t.values:{};
        };
        for(const m of item.mail){
            const tr=values(m.source);
            put(m.body,tr.body);put(m.author,tr.author);
            if(!/[가-힣]/.test(m.title))put(m.title,tr.title);
            if(item.translations.get(m.source)?.dueSource===m.due)put(m.due,tr.due);
        }
        for(const stage of item.stages){
            const tr=values(stage.uid),o=stage.order;
            if(o){
                put(stage.body,tr.body);put(o.decision,tr.decision);put(o.signer,tr.signer);
                put(o.to||o.recipient,tr.recipient);put(o.issuer,tr.issuer);
                continue;
            }
            let i=0;
            for(const line of linesOf(stage))put(line.text,line.king?tr.royal:tr['line'+i++]);
        }
    }
    return pairs;
}

// Preserve the literal stage/signal syntax and numeric state in the preview.
// Split at document boundaries, not at punctuation inside ordinary sentences.
const fixed=/(\r?\n|<!--|-->|<[^<>\r\n]+>|\[[^\]\r\n]*\]|◆[^\r\n]+|◇[^\r\n]+|#\d+(?:\.\d+)?|：| · | → | \/ )/g;
export function displayParts(input,known,cache,target){
    const text=String(input||''),parts=[];
    function add(source){
        const key=source.trim();
        if(!key||!/\p{L}/u.test(key)){parts.push(source);return}
        const copy=known.get(key)??cache.get(key);
        if(copy){parts.push(source.replace(key,()=>copy));return}
        if(target==='Korean'&&/[가-힣]/.test(key)&&!/[a-zぁ-んァ-ヶа-я]/i.test(key)){
            parts.push(source);return;
        }
        parts.push({source,key});
    }
    // Letter bodies often contain blank lines. Resolve them before tokenizing.
    const blocks=[...known].filter(([k,v])=>v&&k.includes('\n')&&text.includes(k)).sort((a,b)=>b[0].length-a[0].length);
    let rest=text;
    function split(s){s.split(fixed).forEach((part,i)=>i%2?parts.push(part):add(part))}
    while(rest){
        const found=blocks.map(([k,v])=>[rest.indexOf(k),k,v]).filter(([at])=>at>=0).sort((a,b)=>a[0]-b[0])[0];
        if(!found){split(rest);break}
        const [at,k,v]=found;
        split(rest.slice(0,at));parts.push(v);rest=rest.slice(at+k.length);
    }
    const missing=[...new Set(parts.filter(x=>typeof x!=='string').map(x=>x.key))];
    return {missing,read:()=>parts.map(x=>typeof x==='string'?x:x.source.replace(x.key,()=>cache.get(x.key)||x.key)).join('')};
}

export function injectionReader(context,blocked){
    const cache=new Map();
    let scopeKey='',running=null,list=0;
    function abort(){
        running?.abort();running=null;
    }
    function bind(view,p){
        abort();
        const stamp=signature(context()),id=++list;
        const next=JSON.stringify([stamp,p.translateTo,p.translateConn,p.translateModel,p.profile]);
        if(next!==scopeKey){cache.clear();scopeKey=next}
        const known=savedPairs(view,p.translateTo);
        let queue=Promise.resolve();
        return function record(d,body,raw,title=''){
            const label=d.querySelector('summary'),get=()=>typeof raw==='function'?raw():raw;
            const permitted=!!p.translateTo&&p.trDisplay!=='source'&&p.enabled;
            const controls=document.createElement('div');
            controls.className='sg-read-tools';
            const status=document.createElement('small');
            status.setAttribute('role','status');
            const button=document.createElement('button');
            button.type='button';button.className='menu_button';
            controls.append(status,button);body.after(controls);
            let original=false,working=false;
            const alive=()=>id===list&&body.isConnected&&d.closest('[role=tabpanel]')?.hidden===false&&stamp===signature(context());
            function draw(){
                const source=get();
                if(!permitted){body.textContent=source;controls.hidden=true;return []}
                const a=displayParts(title,known,cache,p.translateTo);
                const b=displayParts(source,known,cache,p.translateTo);
                const missing=[...new Set([...a.missing,...b.missing])];
                const mode=original?'source':p.trDisplay;
                if(title)label.textContent=renderText(title,a.read(),mode);
                body.textContent=renderText(source,b.read(),mode);
                button.textContent=missing.length?'번역':original?'번역문':'원문';
                controls.hidden=!missing.length&&b.read()===source&&a.read()===title;
                return missing;
            }
            function request(){
                if(working||!alive()||!d.open)return;
                working=true;button.disabled=true;status.textContent='번역 중…';
                queue=queue.then(async()=>{
                    if(!alive()||!d.open)return;
                    if(blocked()){status.textContent='생성 후 다시 시도해 주세요.';return}
                    const keys=draw();
                    if(!keys.length){status.textContent='';return}
                    const cut=new AbortController();
                    running=cut;
                    let timeout;
                    const renew=()=>{clearTimeout(timeout);timeout=setTimeout(()=>cut.abort(),p.waitSeconds*1000)};
                    renew();
                    try{
                        await translate(context(),p,Object.fromEntries(keys.map((k,i)=>[i,k])),cut.signal,part=>{
                            if(!alive()||cut.signal.aborted)return;
                            renew();
                            for(const [i,value] of Object.entries(part))cache.set(keys[i],value);
                            while(cache.size>600)cache.delete(cache.keys().next().value);
                            draw();
                        });
                        if(alive())status.textContent='';
                    }catch{
                        if(alive())status.textContent='번역 미완료 · 원문 유지';
                    }finally{
                        clearTimeout(timeout);
                        if(running===cut)running=null;
                    }
                }).finally(()=>{working=false;button.disabled=false});
            }
            button.onclick=()=>{
                if(draw().length)request();
                else{original=!original;draw()}
            };
            if(title&&permitted)label.textContent=renderText(title,displayParts(title,known,cache,p.translateTo).read(),p.trDisplay);
            d.ontoggle=()=>{
                if(!d.open||!alive())return;
                if(draw().length&&p.translateWhen==='auto')request();
            };
        };
    }
    return {bind,abort};
}

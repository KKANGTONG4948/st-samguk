import {worldParts} from './ledger.js';
import {reportNames} from './flow.js';
import {nationIn,ruler} from './people.js';
import {pieces,recipes,slots as slotNames,openings,materials,retired} from './recipes.js';
// Reads the prompt files and joins them in the order of recipes.js. Nothing here knows what a
// prompt says, and the functions only know the name of their own recipe.
export const groups=Object.entries(pieces).map(([name,items])=>[name,Object.fromEntries(Object.entries(items).map(([k,[label]])=>[k,label]))]);
export const fields=Object.assign({},...groups.map(([,items])=>items));
const files=Object.assign({},...Object.values(pieces));
async function read(name){
    const url=new URL('./prompts/'+name+'.txt',import.meta.url);
    if(url.protocol==='file:')return (await import('node:fs/promises')).readFile(url,'utf8');
    const answer=await fetch(url,{cache:'no-cache'});
    if(!answer.ok)throw Error(answer.status);
    return answer.text();
}
// Mistakes in the table or a file that did not load. The settings screen shows them.
export const problems=[];
export const defaults=Object.fromEntries(await Promise.all(Object.entries(files).map(async([key,[label,file]])=>{
    const text=await read(file).then(s=>s.replace(/^﻿/,'').replace(/\r\n?/g,'\n').trim(),()=>'');
    if(!text)problems.push('‘'+label+'’ 프롬 파일(prompts/'+file+'.txt)을 읽지 못했습니다.');
    return [key,text];
})));
// Names each default, so that an edit made on another default can be told apart.
export const stamps=Object.fromEntries(Object.entries(defaults).map(([k,text])=>{
    let n=0;for(const ch of text)n=Math.imul(n,31)+ch.codePointAt(0)|0;
    return [k,text.length+'-'+(n>>>0).toString(36)];
}));
// What the user once saved under a key that no request reads any more. The text is kept and
// shown on its own, so that nothing is lost and nothing old slips into a new request.
export const leftovers=saved=>Object.fromEntries(Object.entries(saved||{}).filter(([k,v])=>typeof v==='string'&&v.trim()&&!(k in fields)).map(([k])=>{
    const [,country,slot]=k.match(/^sample_([^_]+)_(.+)$/)||[];
    return [k,retired[k]||(country?'예문 '+country+' / '+(reportNames[slot]||slot):'옛 항목 '+k)];
}));

// Slots that depend on the situation. Each returns the keys of the pieces to use.
const slots={
    '@문서지침':o=>(o.guides||[]).map(g=>'guide_'+g),
    '@개회':o=>openings[o.entry]?[openings[o.entry][0]]:[],
    '@이름표시':o=>o.roster?[]:['speakers'],
    '@이어보기':o=>o.more?['more']:[],
    '@내분위기':o=>o.home?['moods']:[],
    '@양국분위기':o=>o.home?['moods']:[],
    '@국력':o=>o.numbers?['fit']:[],
    '@왕명문서':o=>o.needs?.orders?['main_orders']:[],
    '@비공개':o=>o.needs?.secret?['main_secret']:[],
    '@결착':o=>o.needs?.settled?['main_settled']:[],
    '@신하표시':o=>o.needs?.ministers?['main_ministers']:[],
};
for(const [task,list] of Object.entries(recipes))for(const key of list)
    if(key!=='@자료'&&!(key in slots)&&!(key in fields))problems.push('조합표의 ‘'+task+'’에 모르는 조각 ‘'+key+'’이 있습니다.');

const macro=/\{\{\s*([^{}]+?)\s*\}\}/g;
// An unknown value reads 미상, and no brace is left behind.
export const fill=(text,values={})=>text.replace(macro,(_,name)=>values[name]||'미상');
export const textOf=(prompts,key)=>prompts?.[key]?.trim()||defaults[key]||'';

// ---- Forms: one file per country, one section per kind of document ----
const formNames={상소:'상소',국서:'국서',밀서:'밀서',교지:'교지',공표문:'공표문 및 방',...reportNames};
const bare=s=>s.replace(/\s/g,'');
const headingOf=line=>{
    const inside=line.match(/^\s*[\[［]([^\[\]［］]+)[\]］]\s*$/)?.[1];
    return inside&&Object.keys(formNames).find(k=>bare(formNames[k])===bare(inside)||k===inside.trim());
};
// Only a line that is nothing but a known kind in brackets starts a section. The brackets
// inside a form, such as [관등], are places to fill in.
function section(text,slot){
    const lines=text.split('\n'),start=lines.findIndex(l=>headingOf(l)===slot);
    if(start<0)return [];
    const end=lines.findIndex((l,i)=>i>start&&headingOf(l));
    return lines.slice(start+1,end<0?undefined:end);
}
// 말머리(당에 보내는 경우) is meant for one receiver, and whatever else the section says to that
// throne goes with it. 신하가 황제에게 올리는 … is meant for a subject who writes to his own ruler.
const onlyTo=/^[^:：\[\]]{0,20}[(（]\s*([^()（）]{1,12}?)\s*에(?:게)?\s*보내는\s*경우\s*[)）]/;
const fromSubject=/신하가\s*(?:황제|천황|대왕|군주|왕)에게\s*올리는/;
export function form(prompts,slot,{발신국:from='',발신자:sender='',수신국:to='',수신자:receiver=''}={}){
    const country=nationIn(from),land=nationIn(to),text=country?textOf(prompts,'form_'+country):'',name=(country||'발신국 미상')+' / '+(formNames[slot]||slot);
    let lines=section(text,slot);
    const other=lines.map(l=>l.match(onlyTo)?.[1]).find(t=>t&&nationIn(t)!==land);
    if(other){
        const throne=nationIn(other)==='당나라'?/황제/:null;
        lines=lines.filter(l=>nationIn(l.match(onlyTo)?.[1]||'')===land&&land||!onlyTo.test(l)&&!throne?.test(l));
    }
    if(lines.some(l=>fromSubject.test(l))&&!(sender!==ruler(country)&&country===land&&receiver===ruler(land)))lines=[];
    return {name,text:lines.join('\n').trim()||'이 문서에는 따로 지정한 서식이 없다.'};
}

// ---- The table of moods: the guidance above it and the columns of the countries at hand ----
export function moodOf(text,countries){
    const lines=text.split('\n'),cells=line=>line.replace(/^\s*\|/,'').replace(/\|\s*$/,'').split('|').map(s=>s.trim());
    const top=lines.findIndex(l=>l.includes('|')&&cells(l).some(c=>nationIn(c)));
    if(top<0)return text;
    const head=cells(lines[top]),columns=[0,...countries.map(n=>head.findIndex(c=>nationIn(c)===n)).filter(i=>i>0)];
    // A table the user rebuilt in another shape goes as a whole.
    if(columns.length<2)return text;
    return lines.map((line,i)=>i<top||!line.includes('|')?line:columns.map(c=>cells(line)[c]??'').join(/^[\s|:-]+$/.test(line)?'|':' | ')).join('\n');
}

// Returns the pieces before and after the material, each with its name.
export function compose(task,options){
    const before=[],after=[],used=new Set();
    let side=before;
    for(const entry of recipes[task]){
        if(entry==='@자료'){side=after;continue}
        for(const key of entry in slots?slots[entry](options):[entry]){
            if(used.has(key))continue;
            used.add(key);
            let text=textOf(options.prompts,key),name=fields[key],values=options.values;
            if(!text)throw Error('‘'+(fields[key]||key)+'’ 프롬이 비어 있습니다. 프롬프트 설정을 확인해 주세요.');
            if(key==='moods'){
                const lands=[options.home,...(entry==='@양국분위기'?[options.foe]:[])].filter((n,i,all)=>'form_'+n in fields&&all.indexOf(n)===i);
                text=moodOf(text,lands);name+=' · '+lands.join(', ');
            }
            if(key==='paper'&&options.form){
                // {{문서 예문}} is the name this place had up to 0.6.1. A text saved back then still works.
                name+=' · 서식 '+options.form.name;
                values={...values,'문서 서식':options.form.text,'문서 예문':options.form.text};
            }
            side.push({key,name,text:values?fill(text,values):text});
        }
    }
    return {before,after};
}
// Joins pieces, material and answer format into one request. `parts` is what the request
// viewer shows, so it is always the text that was really sent.
export function assemble(task,options,material,format){
    const {before,after}=compose(task,options),join=list=>list.filter(Boolean).join('\n\n');
    const system=before.map(p=>({...p,role:'system'}));
    const user=[...material.map(([name,...lines])=>({name,text:join(lines)})),...after,{name:'출력 형식',text:join(format)}]
        .filter(p=>p.text).map(p=>({...p,role:'user'}));
    return {parts:[...system,...user],system:system.map(p=>p.text).join('\n\n\n'),user:join(user.map(p=>p.text))};
}
// Called only with the event contract enabled. The very first turn has no ledger yet.
export function rpPrompt(view,prompts={}){
    const world=worldParts(view),{before,after}=compose(world?'main':'main_idle',{prompts,needs:world?.needs});
    return [...before.map(p=>p.text),world?.material,...after.map(p=>p.text),world?.format].filter(Boolean).join('\n\n');
}
// What the settings screen shows for one function: every piece in order, when it goes in, and
// the item to open. `choices` lists the pieces a slot picks one of.
const entrance={'@문서지침':'guide_상소','@이름표시':'speakers','@이어보기':'more','@내분위기':'moods','@양국분위기':'moods','@국력':'fit',
    '@왕명문서':'main_orders','@비공개':'main_secret','@결착':'main_settled','@신하표시':'main_ministers'};
export const outline=task=>recipes[task].map(entry=>{
    if(entry in fields)return {key:entry,name:fields[entry],when:entry==='paper'?'보낸 나라와 문서 종류에 맞는 서식 하나를 {{문서 서식}} 자리에 넣음':''};
    const [name,when]=entry==='@자료'&&materials[task]||slotNames[entry];
    return {key:entrance[entry],name,when,...(entry==='@개회'?{choices:Object.values(openings).map(([key,when])=>({key,name:fields[key],when}))}:{})};
});
// Which functions use a piece. Shown under the prompt editor.
const written={petition:['상소','국서','밀서','domestic','diplomacy','war','follow'],edict:['국서','밀서','교지','공표문']};
export function usedBy(key){
    if(key.startsWith('form_'))return Object.keys(written);
    const everything={home:'백제',foe:'신라',numbers:true,more:true,needs:{orders:1,secret:1,settled:1,ministers:1}};
    return Object.keys(recipes).filter(task=>Object.keys(openings).some(entry=>recipes[task].some(slot=>slot===key||
        slot in slots&&slots[slot]({...everything,entry,guides:written[task]}).includes(key))));
}
// The macros a piece may use. Anything else becomes 미상.
export function macrosOf(key){
    if(key.startsWith('translate_'))return '{{translation}}';
    const shared=key==='continuity'||key in pieces['본 RP 전달']?'{{user}} {{char}}':'{{user}} {{char}} {{해당국가}} {{language}}';
    return [...new Set(((files[key]?.[2]||'')+' '+shared).trim().match(/\{\{[^}]+\}\}/g))].join('  ');
}
// 고구려와 백제, 말갈과 신라
export function landOf(home,foe){
    if(!home||!foe||foe===home)return home||foe||'';
    const last=home.charCodeAt(home.length-1)-0xac00;
    return home+(last>=0&&last<11172&&last%28?'과 ':'와 ')+foe;
}

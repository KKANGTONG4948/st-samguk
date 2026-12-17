import {worldParts} from './ledger.js';
import {reportNames} from './flow.js';
import {pieces,recipes,slots as slotNames,materials} from './recipes.js';
import {samples} from './samples.js';
// Reads the prompt files and joins them in the order of recipes.js. Nothing here knows what a
// prompt says, and the functions only know the name of their own recipe.
// Every form and sample is an item of its own, under a fixed key such as sample_백제_상소.
const sampleKey=(country,slot)=>'sample_'+country+'_'+slot;
const sampleText={},sampleItems={};
for(const [country,list] of Object.entries(samples))for(const [slot,text] of Object.entries(list)){
    sampleText[sampleKey(country,slot)]=text;
    sampleItems[sampleKey(country,slot)]=[country+' / '+(reportNames[slot]||slot)];
}
const table=Object.entries(pieces);
table.splice(2,0,['서식과 예문',sampleItems]);
export const groups=table.map(([name,items])=>[name,Object.fromEntries(Object.entries(items).map(([k,[label]])=>[k,label]))]);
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
Object.assign(defaults,sampleText);

// Slots that depend on the situation. Each returns the keys of the pieces to use. The reading
// guide goes with both moods, and compose() keeps only its first copy.
const mood=country=>'mood_'+country in fields?['mood_guide','mood_'+country]:[];
const slots={
    '@문서지침':o=>(o.guides||[]).map(g=>'guide_'+g),
    '@집행요약':o=>o.progress?['progress']:[],
    '@내분위기':o=>mood(o.home),
    '@상대분위기':o=>o.foe!==o.home?mood(o.foe):[],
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
// The one form and sample that goes into {{문서 예문}} of the shared document prompt.
export function sample(prompts,country,slot){
    const key=sampleKey(country,slot);
    return key in sampleText?{name:'예문 '+fields[key],text:textOf(prompts,key)}:{name:'예문 없음',text:'맞는 예문이 없다.'};
}
// Returns the pieces before and after the material, each with its name.
export function compose(task,options){
    const before=[],after=[],used=new Set(),example=options.sample;
    let side=before;
    for(const entry of recipes[task]){
        if(entry==='@자료'){side=after;continue}
        for(const key of entry in slots?slots[entry](options):[entry]){
            if(used.has(key))continue;
            used.add(key);
            const text=textOf(options.prompts,key),inside=key==='paper'&&example;
            if(!text)throw Error('‘'+(fields[key]||key)+'’ 프롬이 비어 있습니다. 프롬프트 설정을 확인해 주세요.');
            const values=options.values&&(inside?{...options.values,'문서 예문':fill(example.text,options.values)}:options.values);
            side.push({key,name:fields[key]+(inside?' · '+example.name:''),text:values?fill(text,values):text});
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
// What the settings screen shows for one function: every piece in order, when it goes in,
// and the item to open. A slot with several pieces opens the first of them.
const entrance={'@문서지침':'guide_상소','@집행요약':'progress','@내분위기':'mood_guide','@상대분위기':'mood_guide','@국력':'fit',
    '@왕명문서':'main_orders','@비공개':'main_secret','@결착':'main_settled','@신하표시':'main_ministers'};
export const outline=task=>recipes[task].map(entry=>{
    if(entry in fields)return {key:entry,name:fields[entry],when:entry==='paper'?'나라와 종류에 맞는 서식과 예문 하나를 {{문서 예문}} 자리에 넣음':''};
    const [name,when]=entry==='@자료'&&materials[task]||slotNames[entry];
    return {key:entrance[entry],name,when};
});
// Which functions use a piece. Shown under the prompt editor.
const written={petition:['상소','국서','밀서','domestic','diplomacy','war','follow'],edict:['국서','밀서','교지','공표문']};
const everything={progress:true,numbers:true,needs:{orders:1,secret:1,settled:1,ministers:1}};
export function usedBy(key){
    const [kind,country,slot]=key.split('_');
    // No secret letter of the king takes the sample: it suits a minister's letter only.
    if(kind==='sample')return Object.keys(written).filter(task=>written[task].includes(slot)&&!(task==='edict'&&slot==='밀서'));
    const home=country in samples?country:Object.keys(samples)[0],foe=Object.keys(samples).find(n=>n!==home);
    const cases=task=>[{home,foe},{home:foe,foe:home}].map(sides=>({...everything,...sides,guides:written[task]}));
    return Object.keys(recipes).filter(task=>cases(task).some(o=>recipes[task].some(entry=>entry===key||entry in slots&&slots[entry](o).includes(key))));
}
// The macros a piece may use. Anything else becomes 미상.
export function macrosOf(key){
    const own=key in sampleText?files.paper[2].replace(' {{문서 예문}}',''):files[key][2]||'';
    if(key==='translation')return '';
    const shared=key==='continuity'||key in pieces['본 RP 전달']?'{{user}} {{char}}':'{{user}} {{char}} {{해당국가}} {{language}}';
    return [...new Set((own+' '+shared).trim().match(/\{\{[^}]+\}\}/g))].join('  ');
}
// 고구려와 백제, 말갈과 신라
export function landOf(home,foe){
    if(!home||!foe||foe===home)return home||foe||'';
    const last=home.charCodeAt(home.length-1)-0xac00;
    return home+(last>=0&&last<11172&&last%28?'과 ':'와 ')+foe;
}

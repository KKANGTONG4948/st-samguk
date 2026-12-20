import {messageFields,meetingTask} from './flow.js';
import {textOf,fill} from './prompts.js';
import {controlZone} from './affairs.js';
export const languages={Korean:'한국어',English:'영어',Japanese:'일본어','Simplified Chinese':'중국어 간체','Traditional Chinese':'중국어 번체',French:'프랑스어',Spanish:'스페인어',German:'독일어',Russian:'러시아어',Portuguese:'포르투갈어',Vietnamese:'베트남어',Thai:'태국어',Indonesian:'인도네시아어'};
export const inlineMode=p=>!!p.translateTo&&p.translateWhen==='auto'&&!p.translateConn;
const translateGuide=p=>fill(textOf(p.pieces,'translate_together'),{translation:p.translateTo});
// A card is translated under its own name, so that a translation can never land on another card.
// Its kind and its figures are values, and never go through a translation.
export const planFields=['title','action','deal','fit','basis'];
export function sourceFields(task,data){
    if(data.messages)return messageFields(data.messages,data.royalLine);
    const fields={};
    if(task==='review'){
        data.review.people.forEach((r,i)=>fields['person'+i]=r.text);
        data.review.qa.forEach((r,i)=>{fields['q'+i]=r.q;fields['a'+i]=r.a});
        data.review.analyses.forEach((r,i)=>{for(const k of ['how','interests','cost','failure'])fields['analysis'+i+'.'+k]=r[k]});
    }
    if(data.plans)data.plans.forEach(plan=>{
        for(const k of planFields)if(plan[k])fields[plan.id+'.'+k]=plan[k];
    });
    else if(task==='petition')Object.assign(fields,{title:data.title,body:data.body,...(data.author?{author:data.author}:{})});
    else if(data.text)fields.text=data.text;
    else if(data.body)fields.body=data.body;
    return fields;
}
export const languageName=lang=>languages[lang]||lang;
export function languageRule(p,task){
    if(task==='country')return '';
    const base=['JSON keys, and values that code reads such as country, domain, kind, gainStat, lossStat, gain and outcome, are exceptions to the rule on the output language. Write them exactly in the given form.'];
    if(inlineMode(p)){
        const fields=meetingTask(task)||['forecast','ministers'].includes(task)?(task==='open'?'royal (the translation of royalLine), ':'')+'line0, line1, … (each text of messages translated in order, without the name of the speaker)':
            task==='plans'?planFields.map(k=>'0.'+k).join(', ')+', repeated for every plan under its place in the list: 0, 1, 2, 3. Leave out empty items. kind, gainStat and lossStat are not translated':
            task==='petition'?'title, body, author (if there is one)':task==='review'?'person0, person1, … (people text only), q0, a0, q1, a1, …, analysis0.how, analysis0.interests, analysis0.cost, analysis0.failure etc. for each analysis. If plans are generated too, include '+planFields.map(k=>'0.'+k).join(', ')+' etc. for each plan, omitting empty items':task==='draft'?'text':
            ['parley','battle'].includes(task)?'ours, theirs, board.ours, board.theirs, board.found, move.<name of the branch>, result.<name of the field> (except outcome). Leave out empty items':
            task==='settle'?'result.<name of the field> (except outcome). Leave out empty items':
            'body (the whole document)';
        base.push('Only after the whole original format is finished, as an exception, write [번역] on a line of its own and add one translation JSON object on the next line. Leave the original format as it is. '+translateGuide(p)+' The keys are '+fields+'. Each value is the translated text as a string.');
    }
    return base.join('\n');
}
export function separate(raw){
    const m=raw.match(/^[ \t]*\[번역\][ \t]*\r?$/m);
    return m?[raw.slice(0,m.index).trim(),raw.slice(m.index+m[0].length).trim()]:[raw,''];
}
const loose=raw=>{
    const text=String(raw??'').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi,'').replace(/`{3}(?:json)?/gi,'').trim();
    try{return JSON.parse(text)}catch{}
    const [open,close]=/^[^{]*\[/.test(text)?['[',']']:['{','}'];
    return JSON.parse(text.slice(text.indexOf(open),text.lastIndexOf(close)+1));
};
export function parseTranslation(raw,original){
    const parsed=loose(raw);
    const values={};
    for(const key of Object.keys(original)){
        const value=parsed?.[key];
        if(typeof value!=='string'||value.length>30000)throw Error('일부 번역이 빠졌습니다.');
        // An empty answer means the text is in that language already.
        values[key]=value.trim()||original[key];
    }
    return values;
}
// Separate translation. One request carries up to 30 texts or about 5,000 characters, so one
// bad answer cannot spoil a long scene.
export function batches(fields){
    const out=[];
    let size=Infinity;
    for(const [key,value] of Object.entries(fields)){
        if(size+value.length>5000||out.at(-1).length>=30){out.push([]);size=0}
        out.at(-1).push(key);size+=value.length;
    }
    return out;
}
export function parseItems(raw,keys,fields){
    const data=loose(raw),list=Array.isArray(data)?data:data?.items;
    if(!Array.isArray(list))throw Error('번역 응답을 읽지 못했습니다.');
    const values={};
    for(const entry of list){
        const key=keys[Number(entry?.id)];
        if(key===undefined||typeof entry.text!=='string'||entry.text.length>30000)continue;
        // An empty answer means the text is in that language already.
        values[key]=entry.text.trim()||fields[key];
    }
    if(!Object.keys(values).length)throw Error('번역 응답이 비어 있습니다.');
    return values;
}
export function renderText(original,translated,mode){
    if(!translated||translated===original||mode==='source')return original;
    return mode==='both'?original+'\n\n'+translated:translated;
}

// Interpres can finish after the notice opens. Its copy is for display only.
// Never use translated control lines for receiving mail or identifying a case.
function interpresTitle(m,msg){
    const display=msg?.extra?.display_text;
    if(!display||typeof display!=='string'||msg.is_user||msg.is_system)return '';
    const original=controlZone(msg.mes).pair;
    if(!original||original.title!==m.title||original.kind!==m.kind||original.event!==m.event)return '';
    if(original.id==='NEW'?m.id!==m.uid:Number(original.id)!==m.id)return '';
    const translated=controlZone(display.replace(/^[ \t]*[\[［][ \t]*(?:EVENT|SGK)[^\r\n]*$/gmi,
        line=>line.replaceAll('［','[').replaceAll('］',']').replaceAll('：',':')
            .replace(/[ \t]*[|｜][ \t]*/g,'|'))).pair;
    if(!translated||translated.id!==original.id||translated.kind!==original.kind||
        translated.event!==original.event||/[<>{}]/.test(translated.title))return '';
    return translated.title!==m.title?translated.title:'';
}
export function displayMailTitle(m,msg,tr,p){
    if(p.trDisplay==='source'||!['상소','보고문'].includes(m.kind))return m.title;
    const stored=p.translateTo&&tr?.target===p.translateTo&&tr.values?.title;
    const generated=m.displayTitle?.language===(p.translateTo||p.language)&&m.displayTitle?.text;
    const title=(stored&&stored!==m.title&&stored)||interpresTitle(m,msg)||generated;
    return renderText(m.title,title,p.trDisplay);
}

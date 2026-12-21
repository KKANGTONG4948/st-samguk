import {messageFields,meetingTask,mailTitle} from './flow.js';
import {textOf,fill} from './prompts.js';
import {controlZone} from './affairs.js';
export const languages={Korean:'한국어',English:'영어',Japanese:'일본어','Simplified Chinese':'중국어 간체','Traditional Chinese':'중국어 번체',French:'프랑스어',Spanish:'스페인어',German:'독일어',Russian:'러시아어',Portuguese:'포르투갈어',Vietnamese:'베트남어',Thai:'태국어',Indonesian:'인도네시아어'};
export const inlineMode=p=>!!p.translateTo&&p.translateWhen==='auto'&&!p.translateConn;
const translateGuide=p=>fill(textOf(p.pieces,'translate_together'),{translation:p.translateTo});
// A card is translated under its own name, so that a translation can never land on another card.
// Its kind and its figures are values, and never go through a translation.
export const planFields=['title','action','deal','fit','basis'];
// Only prose and display labels enter the translation. The journal keeps its values.
export function sourceFields(task,data,order=data.order){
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
    else if(task==='petition'){
        for(const key of ['title','body','author','due']){
            if((key==='title'||key==='due')&&koreanLabel(data[key]))continue;
            if(data[key]&&data[key]!=='-')fields[key]=data[key];
        }
    }else if(task==='edict'){
        fields.body=data.body;
        if(!order?.noDocument){
            const parts={signer:data.signer||order?.signer,issuer:data.issuer||order?.issuer,
                recipient:order?.to||data.recipient||order?.recipient,decision:order?.decision,planTitle:order?.plan?.title};
            for(const [key,value] of Object.entries(parts))if(value)fields[key]=value;
        }
    }
    else if(data.text)fields.text=data.text;
    else if(data.body)fields.body=data.body;
    return fields;
}
export const languageName=lang=>languages[lang]||lang;
export function languageRule(p,task){
    const base=['JSON keys, and values that code reads such as country, domain, kind, gainStat, lossStat, gain and outcome, are exceptions to the rule on the output language. Write them exactly in the given form.'];
    if(inlineMode(p)){
        const fields=meetingTask(task)||['forecast','ministers'].includes(task)?(task==='open'?'royal (the translation of royalLine), ':'')+'line0, line1, … (each text of messages translated in order, without the name of the speaker)':
            task==='plans'?planFields.map(k=>'0.'+k).join(', ')+', repeated for every plan under its place in the list: 0, 1, 2, 3. Leave out empty items. kind, gainStat and lossStat are not translated':
            task==='petition'?'body and author. Omit Korean title and due. Only include title or due for a non-Korean source field, preserving the exact deadline in 써야할문서.기한. Omit fields with no source':
            task==='edict'?'body, signer, issuer, recipient, decision (왕이최종결정한내용) and planTitle (선택한책략.title). Translate each provided value, omit absent ones':
            task==='review'?'person0, person1, … (people text only), q0, a0, q1, a1, …, analysis0.how, analysis0.interests, analysis0.cost, analysis0.failure etc. for each analysis. If plans are generated too, include '+planFields.map(k=>'0.'+k).join(', ')+' etc. for each plan, omitting empty items':task==='draft'?'text':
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
        if(typeof value!=='string'||value.length>30000)continue;
        // An empty answer means the text is in that language already.
        values[key]=value.trim()||original[key];
    }
    if(!Object.keys(values).length)throw Error('번역 응답이 비어 있습니다.');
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
        if(!/^(?:0|[1-9]\d*)$/.test(String(entry?.id)))continue;
        const key=keys[Number(entry.id)];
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

// Editable fields contain one version only. Preserve the exact original until the
// player changes the suggestion, so a bilingual view cannot duplicate an order.
export function editableText(original,translation,key,p){
    const copy=p.translateTo&&p.trDisplay!=='source'&&translation?.target===p.translateTo&&translation.values?.[key];
    return copy?.trim?.()||original;
}
// Only labels are fixed in Korean. Do not alter the source letter, CASE or chat.
const koreanLabel=s=>typeof s==='string'&&/[가-힣]/u.test(s)&&
    !/[^\p{Script=Hangul}\p{Script=Han}\p{N}\p{P}\p{Zs}]/u.test(s)?s.trim():'';
const months='january february march april may june july august september october november december'.split(' ');
// Only convert complete, unambiguous dates. Do not calculate a new date in story time.
function koreanDate(value){
    const date=value.trim().toLowerCase();
    const en=date.match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{3,4})(?:\s+ce)?)?$/);
    const rev=date.match(/^(\d{1,2})\s+([a-z]+)\.?(?:\s+(\d{3,4})(?:\s+ce)?)?$/);
    const numeric=date.match(/^(\d{3,4})-(\d{1,2})-(\d{1,2})$/)||
        date.match(/^(?:(\d{3,4})年\s*)?(\d{1,2})月\s*(\d{1,2})日$/);
    if(!en&&!rev&&!numeric)return '';
    const name=en?.[1]||rev?.[2];
    const year=numeric?.[1]||en?.[3]||rev?.[3];
    const month=numeric?Number(numeric[2]):months.findIndex(m=>m===name||m.slice(0,3)===name)+1;
    const day=Number(numeric?.[3]||en?.[2]||rev?.[1]);
    if(month>=1&&month<=12&&day>=1&&day<=31)return (year?year+'년 ':'')+month+'월 '+day+'일';
    return '';
}
export function displayDeadline(mail,due,tr){
    if(!due||due==='-')return '';
    const current=tr?.target==='Korean'&&(tr.dueSource??mail.due)===due;
    return koreanLabel(due)||koreanDate(due)||koreanLabel(current&&tr.values?.due)||'기한 확인 필요';
}
// Interpres can finish after the notice opens. Its copy is for display only.
// Never use translated control lines for receiving mail or identifying a case.
function interpresTitle(m,msg){
    const display=msg?.extra?.display_text;
    if(!display||typeof display!=='string'||msg.is_user||msg.is_system)return '';
    const original=controlZone(msg.mes).pair;
    if(!original||original.country!==m.country||original.title!==m.title||original.kind!==m.kind||original.event!==m.event)return '';
    if(original.id==='NEW'?m.id!==m.uid:Number(original.id)!==m.id)return '';
    const translated=controlZone(display.replace(/^[ \t]*[\[［][ \t]*(?:EVENT|SGK)[^\r\n]*$/gmi,
        line=>line.replaceAll('［','[').replaceAll('］',']').replaceAll('：',':')
            .replace(/[ \t]*[|｜][ \t]*/g,'|'))).pair;
    if(!translated||translated.country!==original.country||translated.id!==original.id||translated.kind!==original.kind||
        translated.event!==original.event||/[<>{}]/.test(translated.title))return '';
    return translated.title!==m.title?translated.title:'';
}
export function displayMailTitle(m,msg,tr){
    if(!['상소','보고문'].includes(m.kind))return m.title;
    // A protected control comment often has no Interpres copy. Never guess a sender
    // or reveal the private BRIEF just to supply a more specific heading.
    return koreanLabel(m.title)||koreanLabel(tr?.target==='Korean'&&tr.values?.title)||
        koreanLabel(m.displayTitle?.text)||koreanLabel(interpresTitle(m,msg))||
        [koreanLabel(m.country),mailTitle(m)].filter(Boolean).join(' ');
}

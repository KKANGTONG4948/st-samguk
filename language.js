import {messageFields,meetingTask} from './flow.js';
import {textOf,fill} from './prompts.js';
export const languages={Korean:'한국어',English:'영어',Japanese:'일본어','Simplified Chinese':'중국어 간체','Traditional Chinese':'중국어 번체',French:'프랑스어',Spanish:'스페인어',German:'독일어',Russian:'러시아어',Portuguese:'포르투갈어',Vietnamese:'베트남어',Thai:'태국어',Indonesian:'인도네시아어'};
export const inlineMode=p=>!!p.translateTo&&p.translateWhen==='auto'&&!p.translateConn;
const translateGuide=p=>fill(textOf(p.pieces,'translate_together'),{translation:p.translateTo});
const planFields=['title','action','conditions','interests','failure','effect','fit'];
export function sourceFields(task,data){
    if(data.messages)return messageFields(data.messages,data.royalLine);
    const fields={};
    if(task==='plans')data.plans.forEach((plan,i)=>{
        for(const k of planFields)if(plan[k])fields[i+'.'+k]=plan[k];
    });
    else if(task==='petition')Object.assign(fields,{title:data.title,body:data.body,...(data.author?{author:data.author}:{})});
    else if(data.text)fields.text=data.text;
    else if(data.body)fields.body=data.body;
    return fields;
}
export const languageName=lang=>languages[lang]||lang;
export function languageRule(p,task){
    if(task==='country')return '';
    const base=['JSON 키와 country, domain, kind, gain, outcome처럼 코드가 읽는 값은 출력 언어 규칙의 예외다. 지정한 형식을 그대로 쓴다.'];
    if(inlineMode(p)){
        const fields=meetingTask(task)||['forecast','ministers'].includes(task)?(task==='open'?'royal(royalLine의 번역), ':'')+'line0, line1, … (messages의 각 text를 순서대로 번역, 화자 이름 생략)':task==='plans'?'0.title, 0.action, 0.conditions, 0.interests, 0.failure, 0.effect, 0.fit을 각 책략에 대해 0, 1, 2로 반복한다. 빈 항목은 생략한다.':
            task==='petition'?'title, body, author(있다면)':task==='review'||task==='draft'?'text':
            ['parley','battle'].includes(task)?'ours, theirs, board.ours, board.theirs, board.found, move.갈래 이름, result.칸 이름(outcome 제외). 빈 항목은 생략한다':
            task==='settle'?'result.칸 이름(outcome 제외). 빈 항목은 생략한다':
            'body(문서 전체)';
        base.push('원문 형식을 모두 마친 뒤에만 예외적으로 한 줄에 [번역]을 쓰고 다음 줄에 번역 JSON 객체 하나를 덧붙인다. 원문 형식은 그대로 둔다. '+translateGuide(p)+' 키는 '+fields+'. 각 값은 번역문 문자열이다.');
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
// Separate translation. The batches and the answer format come from st-community by keror01108,
// used and changed here with the author's permission. One request carries up to 30 texts or
// about 5,000 characters, so one bad answer cannot spoil a long scene.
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

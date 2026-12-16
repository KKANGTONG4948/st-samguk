import {messageFields,meetingTask} from './flow.js';
import {defaults} from './prompts.js';
export const languages={Korean:'한국어',English:'영어',Japanese:'일본어','Simplified Chinese':'중국어 간체','Traditional Chinese':'중국어 번체',French:'프랑스어',Spanish:'스페인어',German:'독일어',Russian:'러시아어',Portuguese:'포르투갈어',Vietnamese:'베트남어',Thai:'태국어',Indonesian:'인도네시아어'};
export const inlineMode=p=>!!p.translateTo&&p.translateWhen==='auto'&&!p.translateConn;
export const translateGuide=p=>p.prompts?.translation?.trim()||defaults.translation;
const planFields=['title','action','conditions','interests','failure','effect','fit'];
export function sourceFields(task,data){
    if(data.messages)return messageFields(data.messages);
    const fields={};
    if(task==='plans')data.plans.forEach((plan,i)=>{
        for(const k of planFields)if(plan[k])fields[i+'.'+k]=plan[k];
    });
    else if(task==='petition')Object.assign(fields,{title:data.title,body:data.body,...(data.author?{author:data.author}:{})});
    else if(data.text)fields.text=data.text;
    else if(data.beats){
        fields.body=data.beats.join('\n\n');
        if(data.report)fields.summary=data.report.summary;
    }
    return fields;
}
export function languageRule(p,task,lang){
    if(task==='country')return '';
    const base=[p.prompts?.language||defaults.language,'생성 언어 '+lang+'. JSON 키, country, phase, balance, 기한 표기, 프로토콜과 [장면] 표기는 지정한 형식을 그대로 지킨다.'];
    if(inlineMode(p)){
        const fields=meetingTask(task)||task==='forecast'?'line0, line1, … (messages의 각 text를 순서대로 번역, 화자 이름 생략)':task==='plans'?'0.title, 0.action, 0.conditions, 0.interests, 0.failure, 0.effect, 0.fit을 각 책략에 대해 0, 1, 2로 반복한다. 빈 항목은 생략한다.':
            task==='petition'?'title, body, author(있다면)':task==='review'||task==='draft'?'text':
            ['domestic','diplomacy','war'].includes(task)?'body(장면 전체), summary':'body(장면 전체)';
        base.push('원문 형식을 모두 마친 뒤에만 예외적으로 한 줄에 [번역]을 쓰고 다음 줄에 번역 JSON 객체 하나를 덧붙인다. 원문 형식은 그대로 둔다. '+translateGuide(p)+' 목표 언어 '+p.translateTo+'. 키는 '+fields+'. 각 값은 번역문 문자열이다.');
    }
    return base.join('\n');
}
export function separate(raw){
    const m=raw.match(/^[ \t]*\[번역\][ \t]*\r?$/m);
    return m?[raw.slice(0,m.index).trim(),raw.slice(m.index+m[0].length).trim()]:[raw,''];
}
export function parseTranslation(raw,original){
    const parsed=JSON.parse(raw.trim().replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi,''));
    const values={};
    for(const key of Object.keys(original)){
        const value=parsed?.[key];
        if(typeof value!=='string'||!value.trim()||value.length>30000)throw Error('일부 번역이 비어 있습니다.');
        values[key]=value.trim();
    }
    return values;
}
export function renderText(original,translated,mode){
    if(!translated||mode==='source')return original;
    return mode==='both'?original+'\n\n'+translated:translated;
}

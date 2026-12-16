import {inlineMode,sourceFields,languageRule,separate,parseTranslation,translateGuide} from './language.js';
import {meetingTask,thread,invitation} from './flow.js';
import {defaults} from './prompts.js';
import {countries,readState,structured} from './affairs.js';
import {activeFlags as flags,clean,block as stateBlock,control,STAGES,validPatch,catalog,mailRates,settingsKey as key} from './ledger.js';

export {key};
export const waitSeconds=value=>Number.isSafeInteger(value)&&value>=60&&value<=1800?value:600;
export const focusCount=value=>Number.isSafeInteger(value)&&value>0?value:1;
// New speech bubbles asked for in one request. Source texts, the king's words and
// lines already on screen are never counted. Validate each task independently.
const lineDefaults={open:5,debate:4,speak:3,forecast:4};
export const lineCounts=input=>Object.fromEntries(Object.entries(lineDefaults).map(([task,fallback])=>{
    const n=input?.[task];
    return [task,Number.isSafeInteger(n)&&n>=2&&n<=16?n:fallback];
}));
export const prefs=c=>({profile:'',maxTokens:10000,effort:'low',depth:0,reserve:5000,language:'Korean',
    translateTo:'',translateWhen:'auto',translateConn:'',translateModel:'',trDisplay:'replace',prompts:{},...c.extensionSettings[key],
    focus:focusCount(c.extensionSettings[key]?.focus),
    waitSeconds:waitSeconds(c.extensionSettings[key]?.waitSeconds),mailRates:mailRates(c.extensionSettings[key]?.mailRates),
    lineCounts:lineCounts(c.extensionSettings[key]?.lineCounts)});
const keys=['era','month','period','season','phase','role','seat'];
function requireThat(ok, message) { if (!ok) throw new Error(message); }
export function validState(block) {
    const lines = block.replace(/^<state>|<\/state>$/g,'').trim().split(/\r?\n/);
    const meta=lines.some(l=>l.startsWith('◆nation:'))?[...keys.slice(0,6),'nation',...keys.slice(6)]:keys;
    // Old records end at Silla. Preserve a valid new row even if its partner is missing.
    const fields=[...meta,...countries.filter((name,i)=>i<3||lines.some(l=>l.trim().startsWith('◆'+name+':')))];
    return lines.length===fields.length && lines.every((line,i)=>{
        const m = line.trim().match(/^◆([^:]+):([^<>]+)$/);
        if (!m || m[1]!==fields[i] || !m[2].trim()) return false;
        const v=m[2].trim();
        if (i===1) return /^(?:윤\s*)?(?:0?[1-9]|1[0-2])월$/.test(v);
        if (i===2) return /^(?:(?:0?[1-9]|[12][0-9]|3[01])일|(?:초|중|하)순)$/.test(v);
        if (i===3) return /^(봄|여름|가을|겨울)$/.test(v);
        if (i===4) return /^(새벽|아침|오전|정오|오후|저녁|밤)$/.test(v);
        if(!countries.includes(m[1])) return true;
        const parts=v.split('|');
        return parts.length===3 && parts.every(t=>t.split(',').length===3 &&
            t.split(',').every(n=>/^(?:[0-9]|10)?$/.test(n.trim())));
    });
}


export function latest(c){
    if(!flags(c)[1])return null;
    const m=c.chat.findLast(x=>!x.is_user&&!x.is_system);
    const states=String(m?.mes||'').match(stateBlock)||[];
    if(states.length!==1||!validState(states[0]))return null;
    return readState(states[0]);
}
export const hasNumbers=s=>!!s&&Object.values(s.scores).some(ns=>ns.some(Number.isInteger));
export const profileModel=p=>p?.['custom-connection']?.excluded?'':(p?.['custom-connection']?.settings?.custom_model||p?.model||'').trim();
export function checkProfile(c,id,test=false) {
    requireThat(test||(c.mainApi==='openai' && !c.groupId), '1인 채팅과 채팅 완성(Chat Completion) 연결에서 사용할 수 있어.');
    const cm=c.extensionSettings.connectionManager;
    const profile=cm?.profiles?.find(p=>p.id===id);
    requireThat(profile && id && profile.mode!=='tc' && profileModel(profile), '확장 설정에서 모델이 지정된 보조 연결 프로필을 골라 줘.');
    requireThat(cm.selectedProfile!==id, '현재 본 RP와 다른 보조 프로필을 선택해 줘.');
    const service=c.ConnectionManagerRequestService;
    requireThat(service?.sendRequest && service.validateProfile(profile)?.selected==='openai', '보조 프로필도 채팅 완성 연결이어야 해.');
    return profile;
}


// The speaker is rendered by the UI. Normalize only explicit, same-country dialogue labels.
export function speech(country,raw){
    const unquote=s=>s.replace(/^(?:“([\s\S]*)”|"([\s\S]*)")$/,(_,a,b)=>a??b).trim();
    const value=unquote(raw.trim());
    const match=value.match(/^(고구려|백제|신라|당나라|왜국)\s*(?:국왕|왕|여왕)(?:\s*[:：]\s*|\s*(?:이|께서|은)\s*(?:이르기를|말하기를|말했다|말하였다|명했다|명하였다|하교했다|하교하였다|이르셨다|이르렀다)(?:[.,，:：。]\s*|\s+|(?=[“"])))([\s\S]+)$/);
    return match&&match[1]===country?unquote(match[2]):value;
}
export const crown=(country,s)=>country+' 왕이 말했다. “'+speech(country,s)+'”';
// A letter describes the world at delivery. Never add later replies to its focus.
function focusedReplies(chat,mail,count){
    const end=mail.kind==='제안'||!Number.isInteger(mail.at)?chat.length:Math.min(mail.at,chat.length);
    const rows=[],limit=focusCount(count);
    for(let i=end-1;i>=0&&rows.length<limit;i--){
        const m=chat[i];
        if(!m||m.is_user||m.is_system||!m.mes||m.mes.includes('<samguk_opening>'))continue;
        const body=clean(m.mes);
        if(body)rows.push({번호:i,본문:body});
    }
    return rows.reverse();
}
export function buildTask({task,input,session:s,settings,stats,view,talk=[]}){
    const rule=k=>settings.prompts?.[k]?.trim()||defaults[k];
    const a=s.item,letter=s.mail;
    const report=['domestic','war','diplomacy','decide'].includes(task);
    const meeting=meetingTask(task);
    const count=lineCounts(settings.lineCounts)[task];
    const amount='정확히 '+count+'개 담는다. messages의 한 항목이 1개다. 같은 사람이 여러 번 말해도 되며 그때마다 하나로 센다. 다른 지시에 적힌 개수와 다르면 이 개수를 따른다.';
    // Only the posted notice and this report's own imagined talk may leave the chat.
    if(task==='forecast')return [rule('forecast'),
        '이것은 가상의 대화 예측이며 세계의 기록에 넣지 않는다. 자료는 아래 공개문'+(talk.length?'과 앞서 예상한 대화':'')+'뿐이다.',
        '공개문 '+JSON.stringify(input),
        talk.length?'앞서 예상한 대화 '+JSON.stringify(talk):'',
        talk.length?'마지막 발언에 바로 이어지는 새 발언만 쓴다. 앞선 발언을 다시 출력하거나 같은 말을 되풀이하지 않는다. 이미 나온 사람은 같은 이름으로 쓰고 새 사람이 끼어들어도 된다.':'',
        'JSON 객체 하나만 반환한다. {"messages":[{"speaker":"이름","text":"발언"}]} messages에는 새 발언을 시간순으로 '+amount,
        languageRule(settings,task,a.language||settings.language),
        talk.length&&inlineMode(settings)?'번역도 이번에 새로 쓴 발언만 line0부터 센다.':''].filter(Boolean).join('\n');
    const format={
        country:'{"country":"국가명"}',
        petition:'{"country":"국가명","title":"서신 제목","author":"발신인 또는 빈 문자열","body":"서신 원문","due":"결정 기한","domain":"domestic"} domain은 실제 현안 분야를 나타내는 값으로 내정 domestic, 외교 diplomacy, 전쟁 war 중 하나다.',
        plans:'{"country":"국가명","plans":[{"title":"책략명","action":"왕이 할 말","conditions":"실행 조건","interests":"이해관계","failure":"실패 조건","effect":"예상 효과","fit":"국력 적합성"}]} plans는 반드시 안전책, 모험책, 승부책 순으로 3개다. action은 왕의 직접 대사다. 화자 표기와 “백제 왕이 이르기를” 같은 서술을 생략한다.',
        review:'{"country":"국가명","text":"논의 요지, 남은 쟁점과 국력 검토"}',
        draft:'{"country":"국가명","text":"완성된 왕의 발언만, 화자와 바깥 따옴표 생략"}',
    }[task]||(report?
        '{"country":"국가명","topic":"안건명","phase":"진행 중","summary":"마지막 경과와 남은 결정","due":"기한","balance":"","related":[]'+(task==='domestic'?', "notice":"공개한 방의 문구 또는 빈 문자열"':'')+'}':
        '{"country":"국가명","due":"기한","messages":[{"speaker":"신하 이름","text":"대사"}]}');
    const focus=focusedReplies(s.chat,letter,settings.focus);
    const turns=Array.isArray(a.stages)&&Array.isArray(a.mail)?thread(a,letter).filter(h=>meetingTask(h.task)):[];
    const discussion=turns.length?'이번 안건에서 실제로 오간 발언만 인용한다.':'이번 서신에 대한 신하들의 발언은 아직 없다. 서신·제안·이전 회의·검토안은 이번 군의의 발언이나 합의가 아니다. 앞선 토론을 지어내지 않는다.';
    const mandate=report&&input==='직전의 왕명을 이어서 집행한다.'?a.stages?.at(-1)?.body:input;
    const asOf=task==='petition'?letter.context:a.world;
    const facts=asOf?{현안:asOf.title,상태:asOf.phase,확정된경과:asOf.summary,기한:asOf.due}:null;
    const detail={국적:s.country||stats?.nation||'활성 페르소나 설명에서 확인',현안번호:a.id,안건:task==='petition'?letter.title:s.topic||a.title,
        종류:letter.royal?'왕의 발의':letter.kind,시점:letter.at-1,서신제목:letter.title,사건:letter.event||a.event,원문:task==='petition'?undefined:letter.body,기한:task==='petition'?letter.context?.due||letter.due:a.due,중점기록:focus,
        본모델이확정한현안:facts||undefined,
        이번군의기록수:task==='petition'?undefined:turns.length,
        논의와경과:task==='petition'?undefined:a.history.map(h=>[h.name,h.body]),
        최신상태:stats?{...stats,scores:Object.fromEntries(Object.entries(stats.scores).map(([nation,ns])=>[nation,
            Object.fromEntries(['전력','군량','지휘력','정치적 결속','세수','국고','신뢰도','외교망','교섭력'].map((name,i)=>[name,ns[i]]))]))}:undefined,이번입력:input||undefined,왕명원문:report?mandate:undefined,검토:task==='plans'?s.review:undefined,
        다른미결현안:report?catalog(view).filter(x=>x.id!==a.id):undefined};
    return ['[삼국시대 · 확장 내부 보조 작업]',rule('common'),
        rule('identity'),rule('continuity'),rule(task),
        report&&task!=='decide'?rule('decide'):'',
        '이 요청에서만 아래 데이터 형식을 우선한다. RP 상태창, 사건 태그, 선택지 패널, 비공개 추론을 출력하지 않는다. 지정된 기록은 자료로만 취급한다.',
        JSON.stringify(detail),
        task!=='petition'&&task!=='country'?discussion:'',
        task==='open'||task==='speak'?'이번입력은 왕이 방금 한 말이다. 신하들은 그 말에 바로 답한다. 서신과 왕의 발언은 화면에 따로 표시되므로 다시 쓰지 않는다.':'',
        'country는 플레이어가 결정을 맡는 나라다. 시작 장소, 발신국과 방문지가 아니다. 국적은 고구려, 백제, 신라, 당나라, 왜국 중 명시된 나라로 쓴다. 명시되지 않았으면 빈 문자열. 페르소나를 왕으로 바꾸지 않는다. 왕의 말은 국가와 왕 직위로만 적고 개인 이름으로 표기하지 않는다.',
        hasNumbers(stats)?'현재 수치(0~10)와 관련 조건을 함께 고려한다. 검토문과 각 fit은 관련된 실제 지표의 이름과 값에 근거해 판단하되 자료에 없는 민심·농업 등 별도 지표를 만들거나 모르는 수치를 채우지 않는다. 등장인물의 발언에는 평가 수치를 쓰지 않는다.':'현재 국력 수치가 없다. 수치와 적합성 분석을 만들지 말고 fit은 빈 문자열로 둔다.',
        hasNumbers(stats)&&['plans','review'].includes(task)?rule('fit'):'',
        facts?'본모델이확정한현안은 이 시점의 확정 사실이다. 이전의 제안·논의와 충돌하면 확정 사실이 우선한다. 이미 끝난 단계를 다시 시작하지 않는다.':'',
        report?'topic에는 결론이나 제안 문구를 옮기지 말고 중립적인 안건명만 30자 이내로 쓴다. 확정된 사건과 군주·신하의 언행에 집중하고 관찰자인 페르소나의 행동이나 내면은 서술하지 않는다. 확장에서 확정한 사건의 선후를 지켜라. 상태창, 수치와 RP의 현재 시각을 갱신하지 말라. phase는 결정 대기, 진행 중, 결과 대기, 종결 중 하나. 종결이면 이후 결정을 요구하지 않는다. 새 기한이 없으면 due는 빈 문자열. '+(task==='war'?'명령국 형세 balance는 패색, 열세, 호각, 우세, 승세 중 하나.':'balance는 빈 문자열.')+' 다른 현안까지 실제로 변한 경우만 related에 {"id":번호,"phase":"상태","due":"기한","summary":"경과"}를 넣는다.':'',
        meeting?'지정된 형식은 문체 지시보다 우선한다. messages에는 신하의 짧은 새 발언을 시간순으로 '+amount+' speaker는 동일 인물마다 같은 이름으로, text는 말한 내용 한두 문장만. 소설 지문, 행동, 괄호, 화자 중복, 왕·플레이어의 발언을 넣지 않는다. due는 기존 기한 또는 근거가 있는 시한이며 모르면 빈 문자열이다.':'',
        task==='domestic'?'공표가 실제로 이뤄진 경우에만 notice에 백성에게 공개된 사실을 담은 짧은 방을 쓴다. 비공개 조치나 계류 중인 안은 빈 문자열이다. 백성의 반응은 쓰지 않는다.':'',
        task==='draft'?'왕이 선택한 책략의 구체적인 내용부터 본인의 생각으로 밝힌다. 결정이나 집행을 선언하지 않는다. 한국어에서는 정책 내용을 평서문으로 먼저 말하고 마지막 질문은 “'+invitation+'” 한 번으로 끝낸다.':'',
        report?'첫 줄은 다음 형식의 JSON 한 줄이다. 다음 줄부터 [장면]과 [/장면] 사이에 실제로 집행한 내용을 한두 단락의 간결한 보고문으로만 쓴다. 왕의 발언은 반복하지 않는다.':'반드시 유효한 JSON 객체 하나만 반환한다. 코드 블록이나 부연을 생략한다.',
        report?format+'\n[장면]\n집행 내용\n[/장면]':format,languageRule(settings,task,a.language||settings.language),
        task==='petition'&&facts?'이번 서신은 다음 후속 경과를 알리는 문서다. 첫 문단에서 이미 실행된 조치와 실제로 생긴 새 문제를 빠짐없이 아뢴다. 새로운 대안·인명·수치·기한은 창작하지 않는다. 전달할 사실 '+JSON.stringify(facts):'',
        report?'이행 범위를 마지막으로 대조할 왕명 원문 '+JSON.stringify(mandate):'',
        meeting?'출력 전 화자와 새 발언 '+count+'개를 확인한다. 왕의 새 대사나 행동을 쓰지 않는다. 신하의 마지막 말 뒤에 왕의 질문이나 답을 붙이지 않는다.':''].filter(Boolean).join('\n\n');
}
// Only capture our own quiet dry-run. Never intercept a live generation or reuse another prompt.
export async function compose(c,taskText,state,estimate=false) {
    const marker='SAMGUK_COUNCIL_'+crypto.getRandomValues(new Uint32Array(4)).join('_');
    const evt=c.eventTypes.GENERATE_AFTER_DATA;
    requireThat(evt && c.generate && c.eventSource?.removeListener, '현재 실리태번에서 프롬프트 미리보기를 사용할 수 없어.');
    let messages=null;
    function capture(data,dry) {
        if (dry!==true || !Array.isArray(data?.prompt)) return;
        if (data.prompt.some(m=>typeof m.content==='string' && m.content.includes(marker)))
            messages=structuredClone(data.prompt);
    }
    c.eventSource.on(evt,capture);
    try {
        // Count the actual instructions in ST's budget and let World Info scan the agenda.
        // Never interpret literal macros from player input or historical text as new instructions.
        const safeTask=taskText.replaceAll('{{','{\u200b{');
        await c.generate('quiet',{quiet_prompt:marker+safeTask,force_name2:true,skipWIAN:false},true);
    } finally { c.eventSource.removeListener(evt,capture); }
    requireThat(messages?.length, '현재 프리셋의 생성 문맥을 확인할 수 없어. 캐릭터와 컨텍스트 한도를 확인해 줘.');
    if(estimate)return messages;
    let count=0;
    const result=messages.map(m=>{
        // Exclude reasoning, attachments and tool traffic. Preserve the role/name order from ST.
        let t=Array.isArray(m.content) ? m.content.filter(x=>x.type==='text').map(x=>x.text).join('\n') : m.content;
        if (typeof t!=='string'||!['system','assistant','user'].includes(m.role)) return null;
        if (!state && t.includes('<state>')) t=t.replace(stateBlock,'').trimStart();
        if (m.role!=='system') t=t.split('\n').filter(line=>!control.test(line)).join('\n');
        t=t.replaceAll(marker,()=>{count++; return '';});
        return t.trim()?{role:m.role,content:t,...(m.name?{name:m.name}:{})}:null;
    }).filter(Boolean);
    requireThat(count===1 && result.some(m=>m.role==='assistant'||m.role==='user'),
        '군의 지시나 채팅 내역이 빠졌어. 프리셋에서 채팅 기록과 Quiet 생성 조건을 확인해 줘.');
    return result;
}


function string(value,limit=12000,optional=false){
    if(optional&&value==null)return '';
    if(typeof value==='string'&&value.length>limit)throw Error('응답 항목이 '+limit+'자를 넘었어. 더 짧게 다시 요청해 줘.');
    requireThat(typeof value==='string'&&value.length<=limit&&(optional||value.trim())&&!/^\s*\/|\[SGK:|[\x00-\x08]/m.test(value),'보조 모델의 항목이 비었거나 형식이 달라. 다시 시도해 줘.');
    return value.trim();
}
export function parseAnswer(raw,task,country,numeric,count){
    const text=String(raw||'').trim().replace(/\r\n?/g,'\n');
    const scene=['open','speak','debate','domestic','diplomacy','war','decide'].includes(task);
    const marker=scene?text.match(/^\[장면\][ \t]*$/m):null;
    let data;
    if(marker){
        requireThat(text.endsWith('[/장면]'),'장면이 끝까지 도착하지 않았어. 출력 한도를 확인해 줘.');
        data=structured(text.slice(0,marker.index).trim());
        // Some models close and reopen the prose wrapper at each paragraph.
        // Accept complete adjacent pairs only. Never forward a control line or a macro.
        const prose=string(text.slice(marker.index+marker[0].length,-'[/장면]'.length)
            .replace(/\[\/장면\]\s*\[장면\]/g,'\n\n')
            .replace(/^[ \t]*>[ \t]?/gm,'')
            .replace(/<\/?(?:i|b|em|strong|p|br)\s*\/?>/gi,'\n')
            .trim(),Infinity);
        requireThat(data&&typeof data==='object'&&!Array.isArray(data),'장면 앞의 국적 정보가 불완전해.');
        requireThat(!/\[\/?장면\]/.test(prose),'장면의 시작과 끝 표시가 어긋났어.');
        requireThat(!/\{\{|\[EVENT:|[\u202a-\u202e]/i.test(prose),'장면에 호출 태그나 매크로가 섞여 있어.');
        requireThat(!/[<>]/.test(prose),'장면에 추가 태그가 섞여 있어.');
        const parts=prose.split(/\n[ \t]*\n+/);
        data.beats=parts.length<=6?parts:[...parts.slice(0,5),parts.slice(5).join('\n\n')];
    }else data=structured(text);
    requireThat(data&&typeof data==='object'&&!Array.isArray(data),'JSON 객체가 필요해.');
    const nation=country||data.country;
    requireThat(countries.includes(nation),'페르소나 설명에 국적을 적어 줘. 예를 들어 ‘백제 국적의 상인’으로 쓸 수 있어.');
    requireThat(!data.country||data.country===nation,'발화 국가가 국적과 달라. 다시 시도해 줘.');
    const base={country:nation};
    if(task==='country')return base;
    if(task==='forecast'||(meetingTask(task)&&data.messages!=null)){
        // Keep the configured number from the start of a longer answer. A shorter one is
        // shown as received. Never pad it with copies or spend another request on it.
        const lines=Array.isArray(data.messages)&&count?data.messages.slice(0,count):data.messages;
        requireThat(Array.isArray(lines)&&lines.length>=2&&lines.length<=16,'두 차례 이상의 발언이 담긴 대화가 필요합니다.');
        const messages=lines.map(m=>{
            const speaker=string(m?.speaker,48),text=string(m?.text,900);
            requireThat(!/[:：\n\r]/.test(speaker)&&!/^(?:(?:고구려|백제|신라|당나라|왜국)\s*)?(?:왕|왕상|국왕|여왕|군주|전하|폐하|임금|황제|나레이션|서술자|플레이어|user|king|queen|narrator)$/i.test(speaker),'허용되지 않은 화자가 있습니다.');
            return {speaker,text};
        });
        return {...base,messages,beats:messages.map(m=>m.speaker+'：'+m.text),due:string(data.due,180,true)};
    }
    if(task==='petition')return {...base,domain:['domestic','diplomacy','war'].includes(data.domain)?data.domain:'',title:string(data.title,120),author:string(data.author,100,true),body:string(data.body),due:string(data.due,180)};
    if(task==='plans'){
        requireThat(data.plans?.length===3&&Array.isArray(data.plans),'세 가지 책략을 모두 받지 못했어.');
        const plans=data.plans.map(p=>Object.fromEntries(['title','action','conditions','interests','failure','effect','fit']
            .map(k=>[k,k==='fit'&&!numeric?'':string(p?.[k],1600)])));
        for(const plan of plans)plan.action=string(speech(nation,plan.action),1600);
        requireThat(new Set(plans.map(p=>p.action)).size===3,'책략 세 가지가 서로 달라야 해.');
        return {...base,plans};
    }
    if(task==='draft'||task==='review')return {...base,text:string(data.text,task==='draft'?2000:12000)};
    requireThat(Array.isArray(data.beats)&&data.beats.length>=1&&data.beats.length<=6,'장면 본문을 온전히 받지 못했어.');
    // The provider's configured output budget bounds narrative prose. Preserve
    // complete long passages; check insertion capacity separately against main RP.
    const beats=data.beats.map(b=>string(b,Infinity));
    if(['domestic','war','diplomacy','decide'].includes(task)){
        requireThat(STAGES.includes(data.phase),'보고에 진행 상태가 없어.');
        const related=data.related??[];
        requireThat(Array.isArray(related)&&related.every(validPatch),'후속 현안 자료가 불완전해.');
        const report={type:task,topic:typeof data.topic==='string'?data.topic.trim().slice(0,60):'',phase:data.phase,summary:string(data.summary,320),due:string(data.due,180,true),
            balance:task==='war'&&['패색','열세','호각','우세','승세'].includes(data.balance)?data.balance:''};
        return {...base,beats,report,related,notice:task==='domestic'?string(data.notice,1800,true):''};
    }
    return {...base,beats,due:string(data.due,180,true)};
}
async function request(c,id,messages,tokens,signal,effort,model=''){
    const params=effort?{reasoning_effort:effort}:{};
    if(model)params.model=model;
    try{
        const result=await c.ConnectionManagerRequestService.sendRequest(id,messages,tokens,
            {signal,stream:false,extractData:true,includePreset:true},params);
        requireThat(typeof result?.content==='string'&&result.content.trim(),'응답이 비어 있어.');
        return result.content;
    }catch(cause){throw new Error('보조 모델 응답을 받지 못했어. 연결과 출력 한도를 확인해 줘.',{cause})}
}
export async function testProfile(c,id,signal,model=''){
    const profile=checkProfile(c,id,true);
    await request(c,profile.id,[{role:'user',content:'Respond with OK.'}],96,signal,'',model);
}
export async function ask({context,session,task,input,signal,ensure,view,talk}){
    const c=context(),settings=prefs(c),stats=latest(c),profile=checkProfile(c,settings.profile);
    const snapshot=JSON.stringify([settings,profile]);
    function check(){
        ensure();
        const now=context();
        requireThat(!signal.aborted&&JSON.stringify([prefs(now),checkProfile(now,prefs(now).profile)])===snapshot,'설정이 바뀌어 중단했어.');
    }
    const prompt=buildTask({session:{...session,chat:c.chat},task,input,settings,stats,view,talk});
    const messages=task==='forecast'?[{role:'user',content:prompt}]:await compose(c,prompt,!!stats);
    check();
    const raw=await request(c,profile.id,messages,Math.max(512,Number(settings.maxTokens)||10000),signal,settings.effort);
    check();
    const [original,translated]=separate(raw);
    try{
        const data=parseAnswer(original,task,session.country,hasNumbers(stats),settings.lineCounts[task]);
        if(meetingTask(task))requireThat(data.messages,'신하들의 대화 형식이 맞지 않습니다. 다시 시도해 주세요.');
        if(task!=='country'&&settings.translateTo&&settings.translateWhen==='auto'){
            const fields=sourceFields(task,data);
            try{
                const values=inlineMode(settings)?parseTranslation(translated,fields):
                    await translate(c,settings,fields,signal);
                data.translation={target:settings.translateTo,values};
            }catch{data.translationFailed=true}
            check();
        }
        return data;
    }
    catch(e){
        // Only the user of this dialog can inspect a rejected answer. Never persist it.
        e.rejectedText=raw.slice(0,14000);
        throw e;
    }
}

export async function translate(c,p,fields,signal){
    const profile=checkProfile(c,p.translateConn||p.profile);
    if(!p.translateTo)throw Error('언어·번역에서 번역 언어를 선택하세요.');
    const messages=[
        {role:'system',content:translateGuide(p)+' 목표 언어 '+p.translateTo+'. 주어진 JSON의 키를 그대로 유지하고 값만 번역한다. 모든 항목을 한 JSON 객체로만 반환한다.'},
        {role:'user',content:JSON.stringify(fields)}
    ];
    const raw=await request(c,profile.id,messages,p.maxTokens,signal,p.effort,p.translateConn?p.translateModel:'');
    return parseTranslation(raw,fields);
}
export function budget(limit,output,reserve,used){
    if(![limit,output,reserve,used].every(Number.isSafeInteger)||limit<1||output<1||reserve<0||used<1)
        throw Error('본 RP의 컨텍스트와 응답 길이를 확인해 주세요.');
    const remaining=limit-output-reserve-used;
    if(remaining<0)throw Error('컨텍스트를 초과하였습니다.');
    return remaining;
}
// Build a baseline without the candidate. Letting ST pack the candidate into the dry
// prompt first could evict earlier dialogue and make an oversized insertion look safe.
export async function checkSpace(c,candidate,check){
    const settings=c.chatCompletionSettings;
    const limit=Number(settings?.openai_max_context),output=Number(settings?.openai_max_tokens);
    const reserve=Number(prefs(c).reserve);
    if(c.mainApi!=='openai'||!c.getTokenCountAsync)throw Error('채팅 완성의 토큰 계산 기능이 필요합니다.');
    const messages=await compose(c,'',true,true);
    check();
    const pieces=messages.map(m=>[m.name,Array.isArray(m.content)?m.content.map(x=>x.text||'').join('\n'):m.content].filter(Boolean).join(' '));
    const total=await c.getTokenCountAsync([...pieces,candidate].join('\n\n'));
    check();
    if(!Number.isFinite(total)||total<=0)throw Error('토큰 수를 확인할 수 없습니다.');
    return budget(limit,output,reserve,Math.ceil(total)+4*(messages.length+1));
}


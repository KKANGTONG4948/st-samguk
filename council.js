import {inlineMode,sourceFields,languageRule,languageName,separate,parseTranslation,batches,parseItems} from './language.js';
import {meetingTask,category,routes,reportNames,entryOf,retiredKind} from './flow.js';
import {assemble,form} from './prompts.js';
import {open as log} from './requests.js';
import {countries,readState,structured,validState} from './affairs.js';
import {plainKind,KINDS,MEASURES,marked,grades,failRate,flaw,recordText,after as withRecord} from './power.js';
import {courtiers,ruler,nationIn,casting,unnamed,seats,markOf} from './people.js';
import {recordOf,speakersOf} from './record.js';
import {gather,visible} from './rp.js';
import {activeFlags as flags,stateIn,replay,mailRates,oldPrivate,archivedMatter,settingsKey as key} from './ledger.js';

export {key,validState};
export const waitSeconds=value=>Number.isSafeInteger(value)&&value>=60&&value<=1800?value:600;
// New speech bubbles asked for in one request. Source texts, the king's words and
// lines already on screen are never counted. Validate each task independently.
const lineDefaults={open:5,debate:4,speak:3,ministers:4,forecast:4};
export const lineCounts=input=>Object.fromEntries(Object.entries(lineDefaults).map(([task,fallback])=>{
    const n=input?.[task];
    return [task,Number.isSafeInteger(n)&&n>=2&&n<=16?n:fallback];
}));
// The extension switch belongs to the user. QR contracts belong to the chat.
export const isEnabled=c=>c.extensionSettings?.[key]?.enabled!==false;
export const prefs=c=>({profile:'',maxTokens:10000,effort:'low',depth:0,reserve:5000,language:'Korean',
    translateTo:'',translateWhen:'auto',translateConn:'',translateModel:'',trDisplay:'replace',pieces:{},stamps:{},...c.extensionSettings[key],
    enabled:isEnabled(c),waitSeconds:waitSeconds(c.extensionSettings[key]?.waitSeconds),mailRates:mailRates(c.extensionSettings[key]?.mailRates),
    failRate:failRate(c.extensionSettings[key]?.failRate),
    lineCounts:lineCounts(c.extensionSettings[key]?.lineCounts)});
export function requireThat(ok, message) { if (!ok) throw new Error(message); }
// The last status window that counts. A reply that left its window out does not wipe the one
// before it, and hiding a message does not take its window away. Once the new scale has been
// written, a later window without its mark is a slip of the model and not an old record.
export function latest(c){
    if(!flags(c)[1])return null;
    const m=c.chat.findLast(m=>!m.is_user&&!m.is_system);
    const found=stateIn(m);
    return found?readState(found):null;
}
// The status window as it stood after the first `end` messages.
export const stateAt=(c,end=c.chat.length)=>latest({...c,chat:c.chat.slice(0,end)});
// The same window with every settled execution that it has not taken in yet. These are the
// figures that hold now, and the ones the next change starts from.
export function standing(c,end=c.chat.length,view=replay(c,end)){
    const s=stateAt(c,end);
    if(!s)return s;
    const scores={...s.scores};
    for(const x of view.executions)if(!x.reflected&&x.power.changes&&scores[x.power.nation])scores[x.power.nation]=withRecord(scores[x.power.nation],x.power);
    return {...s,scores};
}
// The status window with the name of every figure written out, and the grades that follow.
export const national=s=>s?{nation:s.nation,role:s.role,seat:s.seat,date:s.date,season:s.season,phase:s.phase,점수범위:'1~30',등급범위:'1~10 · 영역별 세 점수 중 최저점 기준',
    scores:Object.fromEntries(Object.entries(s.scores).map(([nation,ns])=>[nation,Object.fromEntries(MEASURES.map((name,i)=>[name,ns[i]]))])),
    등급:Object.fromEntries(Object.entries(s.scores).map(([nation,ns])=>[nation,grades(ns)]))}:undefined;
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
    const match=value.match(/^(고구려|백제|신라|당나라|왜국)\s*(?:국왕|왕|여왕|태왕|대왕|어라하|황제)(?:\s*[:：]\s*|\s*(?:이|께서|은)\s*(?:이르기를|말하기를|말했다|말하였다|명했다|명하였다|하교했다|하교하였다|이르셨다|이르렀다)(?:[.,，:：。]\s*|\s+|(?=[“"])))([\s\S]+)$/);
    return match&&match[1]===country?unquote(match[2]):value;
}
export const crown=(country,s)=>ruler(country)+'：'+speech(country,s);
// Sender and receiver of the document that a task writes.
export function parties(task,mail,home,order){
    const king=ruler(home);
    if(task==='edict')return {kind:order.form,fromCountry:home,from:order.signer||(order.form==='공표문'?'결정에 근거한 공표 명의 · 별도 위임이 없으면 '+king:king),
        toCountry:order.toCountry||home,to:order.to||{교지:'왕이 정한 내용에 적힌 대상',공표문:'백성'}[order.form]};
    return {kind:mail.kind,fromCountry:home,from:mail.author||'해당 직무의 담당자 (소속과 직책만)',toCountry:home,to:king};
}
// How far a request may read. A letter is written by somebody who knows nothing that came after
// it, however late it is opened. What ministers would say to a document belongs to the day it was
// written. Everything else is spoken and decided now.
export function horizon(chat,task,s,uid){
    const at=task==='petition'&&s.mail.kind!=='제안'?s.mail.at:['ministers','forecast'].includes(task)?s.item.stages.find(h=>h.uid===uid)?.at:null;
    return Number.isInteger(at)?Math.min(at,chat.length):chat.length;
}
// A report uses the known progress on arrival. Other tasks use the selected journal snapshot.
function settled(then,a,letter){
    const now=then?letter.context:a.world;
    if(!now)return undefined;
    return {현안:now.title,상태:now.phase,확정된경과:now.summary||undefined,기한:now.due};
}
// Returns the prompts and the material of one request. `rp`, `sheets` and `roster` come from rp.js.
// How to write and argue is left to the prompts. The lines here only say what the material is,
// which piece speaks for which field, and which shape the answer must have.
// `executed` lists the royal orders of other matters that were carried out, as far as this request
// may know of them.
export function buildTask({task,input,session:s,settings,stats,talk=[],order,uid=0,then=task==='petition',rp='',sheets=[],roster=[],persona='',names={},executed=[]}){
    const a=s.item,letter=s.mail,home=s.country||stats?.nation||'',lang=a?.language||settings.language;
    const count=lineCounts(settings.lineCounts)[task],numbers=hasNumbers(stats),entry=task==='open'?entryOf(letter):'';
    // The sentences the extension itself adds are English. Keys, tags, names of the material and
    // the values that code reads stay as they are stored.
    const amount='exactly '+count+' of them. One item of messages is one utterance. The same person may speak more than once, and each time counts as one. Where another instruction gives a different number, this number holds.';
    const lines='Put the new utterances into messages in the order in which they are spoken, '+amount;
    const rule=languageRule(settings,task),type=order?.type||category(letter),foe=[order?.foe,letter.foe,a.foe,order?.toCountry,letter.fromCountry].find(x=>x&&x!==home)||'';
    const doc=['petition','edict'].includes(task)?parties(task,letter,home,order):null;
    const land=home;
    const prior=letter.prior,follow=task==='petition'&&!!prior,report=doc?.kind==='보고문';
    // The one who answers for an order adds the guide for follow-up reports. Nobody else does.
    const guides=doc?report?[type,...(follow?['follow']:[])]:[doc.kind]:[];
    const meeting=meetingTask(task),court=meeting;
    const party=court?seats(roster,sheets,home,{persona:names.user,korean:lang==='Korean'}):[];
    if(court)requireThat(party.length,'자국 군의 명단을 읽을 수 없습니다. 해당 국가의 월드인포 활성화와 Council members 열, 페르소나를 확인해 주세요.');
    const about={...names,해당국가:land,language:languageName(lang),상대국:foe,'발언 수':count?String(count):'',
        ...(doc?{발신국:doc.fromCountry,발신자:doc.from,수신국:doc.toCountry,수신자:doc.to,문서종류:report?reportNames[type]:doc.kind}:{})};
    const result=(material,format)=>assemble(task,{includePlans:task==='review'&&!s.plans,prompts:settings.pieces,home,foe,guides,numbers,entry,roster:party.length>0,more:talk.length>0,
        form:doc&&form(settings.pieces,report?type:doc.kind,about),values:about},material,format);
    const once='Return exactly one valid JSON object. Leave out code fences and any remark.';
    const shape='The output format of this request comes before any instruction on style.';
    if(task==='country')return result([['본 RP의 국적 근거',rp],['페르소나','Persona description\n'+(persona||'none')]],[
        'Write the stated nationality as one of 고구려, 백제, 신라, 당나라, 왜국. If none is stated, leave an empty string.',once+' {"country":"country name"}']);
    // What these same people were imagined to say before. The other side never gets to see it.
    const before=['앞서 예상한 대화',talk.length&&'Dialogue expected earlier (앞서 예상한 대화) '+JSON.stringify(talk),talk.length&&'The dialogue expected earlier is already on screen. Put only the new utterances that follow it into messages.'];
    const recount=talk.length&&inlineMode(settings)?'Number the translation from line0 as well, counting only the utterances written this time.':'';
    requireThat(!retiredKind(letter.kind)&&!retiredKind(order?.form),'이전 문서는 열람만 할 수 있습니다.');
    const record=recordOf(a,letter,{writing:task==='petition',skip:uid,opening:task==='open'});
    const facts=settled(then,a,letter),spoke=court?[...new Set([...speakersOf(a),...talk.map(m=>m.speaker)])]:[];
    const detail={국적: home||'미상',현안번호:a.id,안건:task==='petition'?letter.title:s.topic||a.title,
        분야:letter.royal&&letter.event==='STRATEGY'?'국정 안건 (내정·전쟁·외교 포함)':routes[type],상대국:foe||undefined,
        써야할문서:doc?{종류:about.문서종류,발신국:doc.fromCountry||'미상',발신자:doc.from||'미상',수신국:doc.toCountry,수신자:doc.to,
            ...(task==='petition'?{제목:letter.title,기한:letter.context?.due||letter.due,시점:letter.at-1}:{})}:undefined,
        연결된왕명:follow&&!oldPrivate(prior.form)?prior.form+(prior.to?' · 받는 이 '+prior.to:''):undefined,
        본RP가확정한경과:facts,
        최신상태:national(stats),
        군의인물명단:party.length?party.map(p=>p.name+(p.hanja&&p.hanja!==p.name?'('+p.hanja+')':'')):undefined,
        발화시점의소속:court?party.map(p=>[p.name,p.house,p.faction]):undefined,
        이미말한신하:court?spoke:undefined,
        왕이최종결정한내용:task==='edict'?order.decision:undefined,
        선택한책략:task==='edict'&&order.plan?{title:order.plan.title,action:order.plan.source}:undefined,
        왕의문서:task==='ministers'?{종류:order.form,본문:input}:undefined,
        방:task==='forecast'?input:undefined,
        왕이올리는안건:letter.royal?letter.body:undefined,
        왕이방금한말:task==='speak'?input:undefined,
        왕이제시할방안:task==='draft'?input:undefined,
        검토할책략:task==='review'?s.plans?.map(({title,kind,action,deal,fit},index)=>({index,title,kind,action,deal,fit})):undefined,
        다른현안의집행:['plans','review'].includes(task)&&executed.length?executed:undefined};
    const cards='{"country":"country name","plans":[{"kind":"정수","title":"title","action":"king’s proposed words","deal":"one sentence summary","fit":"short feasibility assessment","stats":["지휘력","병참력"],"gainStat":"지휘력","lossStat":"","basis":"grounds"}]}';
    const cardRules=' Write 2–4 distinct cards total. Include exactly ONE 응수타진 tailored to this issue (maintain, defer, refuse or stay out, no new orders, no numerical effects, gainStat and lossStat both empty). Other cards: 정수, 강수 or 승부수. For these cards give one gainStat. Only 강수 has a different nonempty lossStat. Use exact names from '+MEASURES.join(', ')+' for nonempty indicators. stats: one or two distinct relevant indicators for each graph; never give scores. Give short deal and basis. '+(numbers?'Keep fit to one or two short sentences.':'Leave fit empty.');
    const reviewFields='"people":[{"name":"speaker","text":"analysis"}],"qa":[{"q":"question","a":"answer"}],"analyses":[{"index":0,"how":"content and mechanism","interests":"goals and interests","cost":"conditions, resources and burdens","failure":"failure conditions"}]';
    const reviewSchema=s.plans?'{"country":"country name",'+reviewFields+'}':cards.slice(0,-1)+','+reviewFields+'}'+cardRules;
    const format={
        petition:'{"country":"country name","title":"title of the letter","author":"office, duty and rank only, no personal name","body":"the letter itself","due":"deadline for the decision","domain":"domestic"} domain tells the field the matter really belongs to: domestic for domestic affairs, diplomacy for diplomacy, war for war. Put the deadline found in the material into due, and leave an empty string when there is none.',
        edict:'{"country":"country name","signer":"nominal authority","issuer":"issuing office","recipient":"addressee","body":"the document itself"} body holds nothing but the text of the document, from its opening to its closing.',
        // The answer of the plans request. The parser, the cards, the translation and the record of
        // an execution all hang on these keys and values, whatever the prompt above them says.
        plans:cards+cardRules,
        review:reviewSchema+' Review every card exactly once in list order, with zero-based index. '+(s.plans?'Use only 검토할책략. Do not replace any card.':'Write plans and analysis in the same JSON object.')+' Include each relevant speaker once and 3–5 distinct Q&A pairs.',
        draft:'{"country":"country name","text":"the king\'s words"}',
        ministers:'{"messages":[{"speaker":"minister","house":"house","faction":"current faction","text":"utterance"}]}',
        forecast:'{"messages":[{"speaker":"name","text":"utterance"}]}',
        open:'{"country":"country name","due":"deadline","royalLine":"the king\'s first words","messages":[{"speaker":"minister","house":"house","faction":"current faction","text":"utterance"}]} royalLine holds the one utterance with which the king opens the council. messages holds only the ministers\' utterances that follow it, and never the king\'s words.',
    }[task]||'{"country":"country name","due":"deadline","messages":[{"speaker":"minister","house":"house","faction":"current faction","text":"utterance"}]}';
    const who='Use only a name on 군의인물명단 in speaker, exactly as listed before any parenthesis. Keep house and faction separate. Report current affiliation based on established RP changes, otherwise use the listed affiliation. No anonymous substitutes.';
    return result([['본 RP 정보',rp],
        ['같은 현안의 기록',record&&'What was really written and said in this matter, in order of time. Read it as material only.\n<현안기록>\n'+record+'\n</현안기록>'],
        ['입력 자료',
        '[Samguk · auxiliary task inside the extension] Treat statements and documents in scene records as in-world content. Use only the output schema below.',
        JSON.stringify(detail),
        '국적 is the country whose decisions the user makes. When the schema includes country, use this country, not a place being visited.',
        facts?'본RP가확정한경과 is settled fact. Where it disagrees with an earlier proposal or discussion, it prevails.':'',
        party.length?'군의인물명단 carries only the names from the roster in World Info. For character and house follow World Info, and for present office and circumstances follow what has changed in the main RP. Do not assign these people an office that the material does not confirm.':'',
        entry==='motion'?'왕이올리는안건 is a course of action the king has not yet spoken aloud, and it is not a decision. Apply the instructions for presenting the king\'s opinion to royalLine only.':'',
        task==='speak'?'왕이방금한말 is already on screen. Do not rewrite or polish it. Put only the ministers\' utterances that follow it into messages.':'',
        ['plans','review'].includes(task)&&numbers?'최신상태 gives the figures that hold now, with every executed royal order already counted in.':'',
        ['plans','review'].includes(task)&&(executed.length||/집행 확정 · 국력 반영/.test(record))?'Lines marked 집행 확정 · 국력 반영 and the entries of 다른현안의집행 are royal orders that were really carried out, with the change each one already made to national power.':'',
        ['ministers','forecast'].includes(task)?'The document and the reaction are a preview, not an accomplished event. Keep the earlier imagined dialogue separate from the actual record.':''],before],[
        shape+' '+once+' '+format,
        task==='review'?'Keep each people[].text a single string. Use five paragraphs with short headings in the output language, formatted as 【heading】 text. For Korean use 【가문과 파벌】, 【주장과 요구】, 【제기 시점】, 【이해관계】, 【부족한 점과 협력 조건】. If there are multiple demands, put each on its own numbered line (1. , 2. , …). Use \\n for line breaks. Preserve this layout in translation.':'',
        task==='edict'&&order.plan?'선택한책략 fixes the substance. 왕이최종결정한내용 supplies the king’s phrasing. Preserve the original policy even if the phrasing changes.':'',
        doc?'Square brackets in the form are places to fill with real content. Leave no square brackets or blanks in the text of the document.':'',
        doc?'Do not invent prior correspondence, return, delegation, consent or events to fill a template. The decision maker, nominal authority, actual issuer, and recipient are separate. Only name an office as issuer when authorized. Leave unknown routing empty. Document preparation does not imply delivery or execution.':'',
        task==='petition'?'Render the supplied 제목 faithfully in the same language as the letter in title. Keep the subject unchanged. State only established facts and sincere intent as of receipt, including the original deadline. Give the duty or office in author. Do not invent personal names.':'',
        task==='forecast'?'Private background is for plausibility only. The only official public disclosure is the supplied notice.':'',
        task==='edict'?'Among the demands received, do not dress up one that the king did not answer as a deferral or a refusal.':'',
        count?lines+(court?' '+who:'')+(meeting?' due is the existing deadline or a time limit that has grounds. Leave an empty string when it is unknown.':''):'',
        rule,recount]);
}
// Measures the main RP itself, so this one still builds its whole prompt. Only capture our
// own quiet dry-run. Never intercept a live generation.
async function mainPrompt(c) {
    const marker='SAMGUK_COUNCIL_'+crypto.getRandomValues(new Uint32Array(4)).join('_');
    const evt=c.eventTypes.GENERATE_AFTER_DATA;
    requireThat(evt && c.generate && c.eventSource?.removeListener, '현재 실리태번에서 프롬프트 미리보기를 사용할 수 없어.');
    let messages=null;
    function capture(data,dry) {
        if (dry!==true || !Array.isArray(data?.prompt)) return;
        if (data.prompt.some(m=>typeof m.content==='string' && m.content.includes(marker)))
            messages=structuredClone(data.prompt);
    }
    const slots=c.extensionPrompts||{},key='2_floating_prompt';
    const stub={position:-1,depth:0,scan:false,role:0,value:''};
    if(!slots[key])slots[key]=stub;
    c.eventSource.on(evt,capture);
    try{await c.generate('quiet',{quiet_prompt:marker,force_name2:true,skipWIAN:false},true)}
    finally{c.eventSource.removeListener(evt,capture);if(slots[key]===stub)delete slots[key]}
    requireThat(messages?.length, '현재 프리셋의 생성 문맥을 확인할 수 없어. 캐릭터와 컨텍스트 한도를 확인해 줘.');
    return messages;
}

export function string(value,limit=12000,optional=false){
    if(optional&&value==null)return '';
    if(typeof value==='string'&&value.length>limit)throw Error('응답 항목이 '+limit+'자를 넘었어. 더 짧게 다시 요청해 줘.');
    requireThat(typeof value==='string'&&value.length<=limit&&(optional||value.trim())&&!/^\s*\/|\[SGK:|[\x00-\x08]/m.test(value),'보조 모델의 항목이 비었거나 형식이 달라. 다시 시도해 줘.');
    return value.trim();
}
// The written items of a card, in the order the cards show them, and the names they go by.
export const planLabels={title:'책략명',action:'왕의 말',deal:'핵심 거래',mechanism:'작동 방식',interests:'이해득실',conditions:'실행 조건',cost:'비용과 위험',failure:'실패 조건',fit:'국력 적합성',basis:'분류 근거'};
// Every card gets a name of its own when it is made. Two cards of the same kind for the same
// figure are still two cards, and a card made again is never taken for the one before.
const cardId=()=>'c'+Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('');
const shown=v=>v==null||v===''?'(없음)':'‘'+String(typeof v==='string'?v:JSON.stringify(v)).slice(0,40)+'’';
// No one at court speaks for the throne.
const throne=/^(?:(?:고구려|백제|신라|당나라|당|왜국|왜)\s*)?(?:왕|왕상|국왕|여왕|대왕|태왕|어라하|건길지|천황|천자|성상|군주|전하|폐하|임금|황제|나레이션|서술자|플레이어|사용자|user|king|queen|emperor|empress|narrator)$/i;
const label=/^(?:[가-힣]{0,4}\s?(?:왕|대왕|태왕|여왕|황제|어라하|천황)|king|emperor)\s*[:：]\s*/i;
// `cast` says who may speak here: the active roster and sheets, the persona, the marks in use.
export function parseAnswer(raw,task,country,numeric,count,from='',cast={}){
    const data=structured(String(raw||'').trim().replace(/\r\n?/g,'\n'));
    requireThat(data&&typeof data==='object'&&!Array.isArray(data),'JSON 객체가 필요해.');
    const named=nationIn(data.country);
    const nation=country||named;
    requireThat(countries.includes(nation),'페르소나 설명에 국적을 적어 줘. 예를 들어 ‘백제 국적의 상인’으로 쓸 수 있어.');
    requireThat(!named||named===nation,'발화 국가가 국적과 달라. 다시 시도해 줘.');
    const base={country:nation};
    if(task==='country')return base;
    if(meetingTask(task)||task==='forecast'||task==='ministers'){
        // Lines of people who may not speak here are left out, and the rest stays in order.
        // Keep the configured number from the start of a longer answer. A shorter one is
        // shown as received. Never pad it with copies or spend another request on it.
        const lines=Array.isArray(data.messages)?data.messages:[],messages=[],kept=[],named=new Set(),nameless=new Map(),said=lines.map(m=>String(m?.speaker??''));
        requireThat(lines.length>=2,'두 차례 이상의 발언이 담긴 대화가 필요합니다.');
        const {sheets=[],roster=[],persona='',korean=true,evidence='',taken=[]}=cast,court=seats(roster,sheets,nation,{persona,korean});
        if(meetingTask(task))requireThat(court.length,'군의 명단이 비어 있습니다.');
        let dropped=0,royalLine='';
        if(task==='open'){
            // The king opens once. Some models put that line first among the others.
            const first=throne.test(String(lines[0]?.speaker||'').trim())?lines[0].text:'';
            royalLine=string(data.royalLine,3000,true)||string(first,3000,true);
            royalLine=speech(nation,royalLine.replace(label,''));
            requireThat(royalLine,'군의를 여는 왕의 첫 발언을 받지 못했습니다.');
        }
        for(const [i,m] of lines.entries()){
            if(messages.length===(count||16))break;
            const speaker=string(m?.speaker,48);
            const text=string(m?.text,3000);
            requireThat(!/[:：\n\r]/.test(speaker),'허용되지 않은 화자가 있습니다.');
            if(throne.test(speaker)&&task==='open'&&!i)continue;
            const who=throne.test(speaker)?null:!meetingTask(task)?persona&&speaker.trim()===persona?null:{speaker}:casting(speaker,{sheets,home:nation,persona,evidence,court,taken});
            if(!who){dropped++;continue}
            if(!who.speaker){
                if(!nameless.has(speaker))nameless.set(speaker,unnamed(who.post,[...taken,...said,...nameless.values()]));
                who.speaker=nameless.get(speaker);
            }
            if(who.name)named.add(who.name);
            const identity=who.name?{house:who.house||'',country:nation,faction:who.faction||'',...(who.hanja?{hanja:who.hanja}:{})}:{};
            if(who.name&&m.faction&&m.faction!==who.faction&&m.faction!=='—'&&String(m.faction).length<35&&cast.history?.includes(m.faction))identity.faction=string(m.faction,35);
            const say=text.replace(/^([^：:\n]{1,48})[:：]\s*/, (s,n)=>[speaker,who.speaker].includes(n.trim())?'':s).trim();
            requireThat(say,'발언이 비었습니다.');
            messages.push({speaker:who.speaker,text:say,...identity});kept.push(i);
        }
        requireThat(messages.length>=2,'화자 규칙에 맞는 발언이 두 개보다 적습니다.');
        return {...base,...(royalLine?{royalLine}:{}),messages,kept,dropped,named:[...named],beats:messages.map(m=>m.speaker+'：'+m.text),due:string(data.due,180,true)};
    }
    if(task==='petition'){
        return {...base,domain:Object.hasOwn(routes,data.domain)?data.domain:'',title:string(data.title,180),author:string(data.author,100,true),body:string(data.body),due:string(data.due,180,true)};
    }
    if(task==='edict')return {...base,body:string(data.body),signer:string(data.signer,100,true),issuer:string(data.issuer,100,true),recipient:string(data.recipient,120,true)};
    if(task==='review'){
        const cards=cast.plans?null:parseAnswer(JSON.stringify(data),'plans',country,numeric);
        const list=cast.plans||cards.plans;
        requireThat(Array.isArray(data.people)&&data.people.length<=64&&Array.isArray(data.qa)&&data.qa.length>=3&&data.qa.length<=5,'인물 해설 또는 문답 형식이 올바르지 않습니다.');
        requireThat(Array.isArray(data.analyses)&&data.analyses.length===list.length,'모든 책략의 검토가 필요합니다.');
        const people=data.people.map(p=>({name:string(p?.name,80),text:string(p?.text,2000)}));
        const qa=data.qa.map(p=>({q:string(p?.q,300),a:string(p?.a,2000)}));
        const analyses=list.map((plan,index)=>{
            const a=data.analyses.find(r=>r?.index===index||r?.index===String(index));
            requireThat(a,'책략별 분석 순서가 잘못됐습니다.');
            return {id:plan.id,how:string(a.how,2000),interests:string(a.interests,2000),cost:string(a.cost,2000),failure:string(a.failure,1000)};
        });
        return {...base,...cards,review:{people,qa,analyses}};
    }
    if(task==='plans'){
        // Nothing is mended here. A list of the wrong length, a missing item, a kind or a figure
        // that is not one of the fixed values: each is said as it is, and no card is made.
        const again=' 책략을 다시 요청해 주세요.';
        requireThat(Array.isArray(data.plans),'책략 목록(plans)을 받지 못했습니다.'+again);
        requireThat(data.plans.length>=2&&data.plans.length<=4,'책략은 2~4개여야 하는데 '+data.plans.length+'개를 받았습니다.'+again);
        const plans=data.plans.map((p,i)=>{
            const at=(i+1)+'번째 책략',text=k=>{
                try{return string(p?.[k],1600)}
                catch(e){throw Error(at+'의 ‘'+planLabels[k]+'’ 항목이 비었거나 형식이 다릅니다.'+again,{cause:e})}
            };
            const value=k=>typeof p?.[k]==='string'?p[k].trim():p?.[k]==null?'':null;
            const kind=value('kind')==='응수타진'?'응수타진':plainKind(value('kind')),gainStat=value('gainStat'),lossStat=value('lossStat');
            const passive=kind==='응수타진';
            requireThat(passive||KINDS.includes(kind),at+'의 종류를 확인해 주세요.'+again);
            requireThat(passive?gainStat===''&&lossStat==='':MEASURES.includes(gainStat),at+'의 국력 지표가 올바르지 않습니다.'+again);
            requireThat(lossStat!==null&&(!lossStat||MEASURES.includes(lossStat)),at+'의 저하 지표가 올바르지 않습니다.'+again);
            const reason=passive?'':flaw({kind,gain:gainStat,loss:lossStat});
            requireThat(!reason,at+': '+reason+again);
            const stats=p.stats??[gainStat,lossStat].filter(Boolean);
            requireThat(Array.isArray(stats)&&stats.length>=1&&stats.length<=2&&new Set(stats).size===stats.length&&stats.every(x=>MEASURES.includes(x)),at+'의 그래프 지표를 확인해 주세요.'+again);
            const plan={id:cardId(),kind,gainStat,lossStat,stats,...Object.fromEntries(['title','action','deal','fit','basis'].map(k=>[k,k==='fit'&&!numeric?'':text(k)]))};
            plan.action=string(speech(nation,plan.action),1600);
            return plan;
        });
        requireThat(plans.filter(p=>p.kind==='응수타진').length===1,'응수타진은 한 장이어야 합니다.'+again);
        requireThat(new Set(plans.map(p=>p.action)).size===plans.length,'왕의 말이 똑같은 책략이 둘 이상 있습니다.'+again);
        return {...base,plans};
    }
    return {...base,text:string(data.text,task==='draft'?2000:12000)};
}
// Shown in the request viewer and on the progress line.
export const taskNames={country:'국적 확인',translate:'번역',test:'연결 시험',petition:'서신 작성',edict:'왕의 문서 발신',open:'군의 시작',debate:'군의 지속',speak:'왕의 발언 전송',draft:'의견 제시 대필',
    ministers:'지배층의 예상 반응',forecast:'백성들의 예상 반응',plans:'책략 생성',review:'책략 검토',parley:'설전',battle:'전투',settle:'결착'};
// Two checks before a request. A Vertex profile loses its sign-in fields when
// the preset is merged in, and a preset made for another service brings the wrong ones.
function vertexFields(c,profile){
    if(c.CONNECT_API_MAP?.[profile.api]?.source!=='vertexai')return null;
    const cc=c.chatCompletionSettings??{};
    return {vertexai_auth_mode:['express','full'].includes(cc.vertexai_auth_mode)?cc.vertexai_auth_mode:'express',
        vertexai_region:String(profile['api-url']||cc.vertexai_region||'us-central1').trim(),
        vertexai_express_project_id:String(cc.vertexai_express_project_id??'').trim()};
}
function presetFits(c,profile){
    try{
        const source=c.CONNECT_API_MAP?.[profile.api]?.source;
        const preset=profile.preset&&source&&c.getPresetManager?.('openai')?.getCompletionPresetByName?.(profile.preset);
        const made=preset&&(preset.chat_completion_source??c.chatCompletionSettings?.chat_completion_source);
        return !made||made===source;
    }catch{return true}
}
async function request(c,profile,{task,parts,system,user},tokens,signal,effort,model=''){
    const messages=[{role:'system',content:system},{role:'user',content:user}].filter(m=>m.content);
    const finish=log({task,name:taskNames[task]||task,model:model||profileModel(profile)+' ('+profile.name+')',parts});
    const vertex=vertexFields(c,profile),params={...vertex,...(effort?{reasoning_effort:effort}:{}),...(model?{model}:{})};
    try{
        const result=await c.ConnectionManagerRequestService.sendRequest(profile.id,messages,tokens,
            {signal,stream:false,extractData:true,includePreset:!vertex&&presetFits(c,profile)},params);
        // Some services break a character on the way. Its leftover marks are not part of the text.
        const text=typeof result?.content==='string'?result.content.replace(/\uFFFD+/g,''):'';
        requireThat(text.trim(),'응답이 비어 있어.');
        finish('받음',text);
        return text;
    }catch(cause){
        // SillyTavern wraps the real reason.
        const reason=String(cause?.cause?.message||cause?.message||'').trim().slice(0,160);
        finish(signal?.aborted?'중단함':'실패 · '+reason);
        throw new Error('보조 모델 응답을 받지 못했어. 연결과 출력 한도를 확인해 줘.'+(reason?' ('+reason+')':''),{cause});
    }
}
export async function testProfile(c,id,signal,model=''){
    const profile=checkProfile(c,id,true);
    await request(c,profile,{task:'test',parts:[{role:'user',name:'시험 문구',text:'Respond with OK.'}],user:'Respond with OK.'},96,signal,'',model);
}
// Everything the main RP offers for this task. The topic only wakes world info the way the
// letter itself would.
export function bundle(c,s,extra='',end=c.chat.length){
    const m=s.mail,topic=[s.country,...speakersOf(s.item),m.title,m.body,m.from,m.foe||s.item.foe,oldPrivate(m.prior?.form)?'':m.previous,extra].filter(Boolean).join('\n');
    return gather(c,{end,topic});
}
// Sends one request and returns the checked answer with the settings it was made under.
export async function send({task,context,signal,ensure,build,parse,end=c=>c.chat.length,cutoff}){
    const c=context(),settings=prefs(c),profile=checkProfile(c,settings.profile);
    const n=end(c),view=task==='country'?null:replay(c,n,cutoff??Infinity),stats=view?standing(c,n,view):null;
    const snapshot=JSON.stringify([settings,profile]);
    function check(){
        ensure();
        const now=context();
        requireThat(!signal.aborted&&JSON.stringify([prefs(now),checkProfile(now,prefs(now).profile)])===snapshot,'설정이 바뀌어 중단했어.');
    }
    const prompt=await build({c,settings,stats,view});
    check();
    const raw=await request(c,profile,{task,...prompt},Math.max(512,Number(settings.maxTokens)||10000),signal,settings.effort);
    check();
    try{return await parse(raw,{settings,stats})}
    catch(e){
        // Only the user of this dialog can inspect a rejected answer. Never persist it.
        e.rejectedText=raw.slice(0,14000);
        throw e;
    }
}
// Reads an answer and the translation that came along. A broken one never costs the original.
export function receive(raw,settings,parse,fields){
    const [original,translated]=separate(raw),data=parse(original);
    if(!inlineMode(settings))return data;
    try{
        // Line numbers of the translation follow the answer as it was written, dropped lines included.
        // A card is known by its own name here, and by its place in the list to the model.
        const place=new Map((data.plans||[]).map((p,i)=>[p.id,i])),card=key=>place.has(key.split('.')[0])?place.get(key.split('.')[0])+key.slice(key.indexOf('.')):key;
        const texts=fields(data),from=key=>data.kept&&key.startsWith('line')?'line'+data.kept[key.slice(4)]:card(key);
        const got=parseTranslation(translated,Object.fromEntries(Object.entries(texts).map(([k,v])=>[from(k),v])));
        data.translation={target:settings.translateTo,values:Object.fromEntries(Object.keys(texts).map(k=>[k,got[from(k)]]))};
    }catch{data.translationFailed=true}
    return data;
}
export const namesOf=c=>({user:c.name1||'사용자',char:c.name2||'캐릭터'});
// The royal orders of other matters that were carried out, with what each did to national power.
export const executedElsewhere=(view,id)=>view.executions.filter(x=>x.id!==id&&x.power.changes).map(x=>{
    const archived=oldPrivate(x.form)||x.inactive||archivedMatter(view.cases.get(x.id));
    return {현안:archived?undefined:view.cases.get(x.id)?.title,책략:archived?undefined:x.power.title||undefined,국력반영:recordText(x.power)};
});
export function ask({context,session,task,input,signal,ensure,talk,order,uid}){
    const cast={},end=c=>horizon(c.chat,task,session,uid);
    const cutoff=task==='petition'&&session.mail.kind!=='제안'?session.mail.uid:['forecast','ministers'].includes(task)?uid:undefined;
    return send({task,context,signal,ensure,end,cutoff,
        build:async({c,settings,stats,view})=>{
            const names=namesOf(c);
            if(task==='country')return buildTask({session,task,input,settings,names,
                rp:JSON.stringify(visible(c.chat,end(c))),persona:c.getCharacterCardFields?.().persona||c.powerUserSettings?.persona_description||''});
            const item=view.cases.get(session.item.id),mail=item?.mail.find(m=>m.uid===session.mail.uid);
            requireThat(cutoff==null||mail,'해당 시점의 기록을 찾지 못했습니다. 현안을 다시 열어 주세요.');
            const source=cutoff==null?session:{...session,item,mail,topic:mail.title};
            const {text:rp,sheets,roster}=await bundle(c,source,task==='petition'?'':input,end(c));
            const prompt=buildTask({session:source,task,input,settings,stats,talk,order,uid,names,rp,sheets,roster,
                executed:['plans','review'].includes(task)?executedElsewhere(view,source.item.id):[]});
            Object.assign(cast,{plans:session.plans,sheets,roster,history:JSON.stringify(visible(c.chat,end(c))),korean:(source.item?.language||settings.language)==='Korean',persona:c.name1||'',evidence:prompt.user,taken:[...(source.item.stages?speakersOf(source.item):[]),...(talk||[]).map(m=>m.speaker)]});
            return prompt;
        },
        parse:(raw,{settings,stats})=>task==='country'?parseAnswer(raw,task,session.country):
            receive(raw,settings,text=>parseAnswer(text,task,session.country,hasNumbers(stats),settings.lineCounts[task],session.mail.fromCountry,cast),data=>sourceFields(task,data))});
}

// Hands over each finished batch at once, so a later failure keeps what is done.
export async function translate(c,p,fields,signal,arrived=()=>{}){
    const profile=checkProfile(c,p.translateConn||p.profile),done={};
    if(!p.translateTo)throw Error('언어·번역에서 번역 언어를 선택하세요.');
    for(const keys of batches(fields)){
        const prompt=assemble('translate',{prompts:p.pieces,values:{translation:p.translateTo}},[['번역할 글',JSON.stringify({items:keys.map((k,id)=>({id,text:fields[k]}))})]],
            ['Keep every id. Reply with JSON only, in this exact shape: {"items":[{"id":0,"text":"..."}]}']);
        const raw=await request(c,profile,{task:'translate',...prompt},p.maxTokens,signal,p.effort,p.translateConn?p.translateModel:'');
        const values=parseItems(raw,keys,fields);
        Object.assign(done,values);
        await arrived(values);
    }
    return done;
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
    const messages=await mainPrompt(c);
    check();
    const pieces=messages.map(m=>[m.name,Array.isArray(m.content)?m.content.map(x=>x.text||'').join('\n'):m.content].filter(Boolean).join(' '));
    const total=await c.getTokenCountAsync([...pieces,candidate].join('\n\n'));
    check();
    if(!Number.isFinite(total)||total<=0)throw Error('토큰 수를 확인할 수 없습니다.');
    return budget(limit,output,reserve,Math.ceil(total)+4*(messages.length+1));
}


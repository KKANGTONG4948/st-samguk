// Run with: node regression.mjs
// Everything is checked against the text that is really handed to the model. No network is used.
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as L from './ledger.js';import * as F from './flow.js';import * as C from './council.js';import * as P from './prompts.js';
import * as Q from './requests.js';import * as H from './people.js';import * as S from './sim.js';import * as X from './recipes.js';
import {parseTranslation,renderText} from './language.js';
const pass=m=>console.log('PASS '+m);
const order=(t,...words)=>{let at=-1;for(const w of words){const i=t.indexOf(w,at+1);assert(i>at,'order: '+w);at=i}};
const has=(t,...w)=>w.forEach(x=>assert(t.includes(x),'missing: '+x)),no=(t,...w)=>w.forEach(x=>assert(!t.includes(x),'must not appear: '+x));
const tag=(kind,ref,title,who='',ev='DOMESTIC')=>'[EVENT:'+ev+']\n[SGK:MAIL|'+ref+'|'+kind+'|'+title+'|보름'+(who?'|'+who:'')+']';
const says=[['달솔(갑)','신이 말합니다.'],['은솔(을)','신도 말합니다.']],two=says.map(([speaker,text])=>({speaker,text}));
// Character sheets written for this test. The extension knows no names of its own.
const sheet=(name,latin,country,post)=>({world:'t',uid:name,comment:'# '+name,content:latin+' ('+name+')\n'+country+' | '+post+'\nMale\nPersonality: calm.'});
const card=[sheet('연개소문','Yeon Gaesomun','Goguryeo','Dongbu Daein'),sheet('김춘추','Kim Chunchu','Silla','Ichan'),sheet('계백','Gyebaek','Baekje','General'),
    sheet('나카노오에 황자','Prince Nakanooe','Wa','Prince'),sheet('이세민','Li Shimin','Tang','Emperor'),{world:'t',uid:'p',comment:'세계관',content:'◇세계관 설명'}];
const state=(nation,day='7일',rows=[])=>['<state>','◆era:영류왕 23년(640년)','◆month:5월','◆period:'+day,'◆season:여름','◆phase:아침','◆role:상인','◆nation:'+nation,'◆seat:'+nation+' → 도성',
    '◆고구려:9,7,8|6,8,7|5,4,6','◆백제:8,7,7|8,8,7|7,8,7','◆신라:6,7,8|7,6,6|8,8,8',...rows,'</state>'].join('\n');
class World{
    constructor(home='백제'){
        this.home=home;this.answers=[];this.sent=[];this.off=new Set();this.day=1;this.extra=[];
        const bus=new EventEmitter(),me=this;
        this.c={chat:[],chatMetadata:{script_injects:{samguk_event_contract:{value:'on'},samguk_state_contract:{value:'on'}}},mainApi:'openai',
            extensionSettings:{[L.settingsKey]:{profile:'p'},connectionManager:{selectedProfile:'main',profiles:[{id:'p',name:'보조',mode:'cc',api:'openai',model:'m'}]}},
            characterId:0,characters:[{avatar:'a'}],name1:'서윤',name2:'삼국시대',getCurrentChatId:()=>'c',eventSource:bus,eventTypes:{WORLDINFO_SCAN_DONE:'scan'},extensionPrompts:{},
            getCharacterCardFields:()=>({description:'카드 설명 ◇봇카드',persona:'서윤은 백제 국적의 상인 ◇페르소나',personality:'',scenario:'',mesExamples:'◇대화예시 금지',system:'◇프리셋 금지'}),
            async getWorldInfoPrompt(){const on=[...card,...me.extra].filter(e=>!me.off.has(e.comment));
                bus.emit('scan',{activated:{entries:new Map(on.map(e=>[e.world+'.'+e.uid,e]))}});return {worldInfoBefore:on.map(e=>e.content).join('\n')}},
            ConnectionManagerRequestService:{validateProfile:()=>({selected:'openai'}),async sendRequest(id,messages){me.sent.push(messages);return {content:me.answers.shift()}}}};
        this.user('첫 입력');
    }
    get view(){return L.replay(this.c)}
    user(mes){this.c.chat.push({is_user:true,name:'서윤',mes,send_date:'u'+this.c.chat.length})}
    sheets(){return H.sheetsFrom([...card,...this.extra].filter(e=>!this.off.has(e.comment)))}
    turn(mes,tags='',opt={}){const before=this.view;this.c.chat.push({is_user:false,name:'삼국시대',mes:mes+'\n'+state(opt.nation||this.home)+(tags?'\n'+tags:''),send_date:'a'+this.c.chat.length});
        return L.receive(this.c,this.c.chat.length-1,before,{sheets:this.sheets(),random:()=>0,...opt})}
    session(id,uid){const v=this.view,item=v.cases.get(id),mail=uid?item.mail.find(m=>m.uid===uid):item.mail.at(-1);return {item,mail,country:item.country||this.home,topic:mail.title,version:v.version}}
    async ask(task,s,answer,o={}){
        this.answers.push(typeof answer==='string'?answer:JSON.stringify(answer));
        const data=await C.ask({context:()=>this.c,session:s,task,input:'',signal:new AbortController().signal,ensure(){},...o});
        const [sys,user]=this.sent.at(-1);this.last={system:sys.content,user:user?.content||'',all:sys.content+'\n'+(user?.content||''),parts:Q.sent[0].parts};
        return data;
    }
    async read(s,body){
        const data=await this.ask('petition',s,{country:s.country,title:s.mail.title,author:'',body,due:'사흘',domain:'domestic'});
        L.append(this.c,{kind:'read',id:s.item.id,uid:s.mail.uid,data:{...data,title:s.mail.title},language:'Korean'});return this.last;
    }
    async talk(s,task,line,says){
        // `line` is what the king says: written by the model in `open`, typed by the player in `speak`.
        const data=await this.ask(task,s,{country:s.country,due:'',...(task==='open'?{royalLine:line}:{}),messages:says.map(([speaker,text])=>({speaker,text}))},{input:task==='speak'?line:''});
        const beats=[...data.beats],speakers=data.messages.map(m=>m.speaker),royal=task==='open'?data.royalLine:task==='speak'?line:'';
        if(royal){beats.unshift(C.crown(s.country,royal));speakers.unshift(H.ruler(s.country))}
        L.append(this.c,{kind:'scene',id:s.item.id,mailUid:s.mail.uid,name:C.taskNames[task],country:s.country,task,language:'Korean',beats,speakers,royalLine:royal,due:'',full:2,named:data.named});
        return Object.assign(this.last,{data});
    }
    async decide(s,order,body,sim){
        const data=await this.ask('edict',s,{country:s.country,body},{order,input:order.decision}),sent=this.last;
        const op=L.append(this.c,{kind:'scene',id:s.item.id,mailUid:s.mail.uid,name:F.orderName(order,s.country),country:s.country,task:'edict',language:'Korean',beats:[data.body],order,full:1});
        this.insert(s.item.id,op.n,sim);return sent;
    }
    insert(id,uid,sim){const p=L.prepareInsert(this.c,id,uid,this.view.version,sim);if(!p)throw Error('insert refused');this.c.chatMetadata=p.temp.chatMetadata}
    main(pieces={}){return P.rpPrompt(this.view,pieces)}
    edit(pieces){this.c.extensionSettings[L.settingsKey]={...this.c.extensionSettings[L.settingsKey],pieces}}
}
// ---- State block ----
{
    const c=new World('고구려').c,read=(...a)=>{c.chat=[{mes:state(...a),send_date:'1'}];return C.latest(c)};
    for(const d of [...Array.from({length:31},(_,i)=>(i+1)+'일'),'01일','초순','중순','하순']){const s=read('고구려',d);assert.equal(s.date,'영류왕 23년(640년) 5월 '+d);assert.equal(s.nation,'고구려');assert.equal(s.scores.고구려[1],7)}
    for(const d of ['','0일','32일','-1일','1.5일','순','15'])assert.equal(read('고구려',d),null);
    const tang='◆당나라:10,9,8|7,6,5|4,3,2',wa='◆왜국:1,2,3|4,5,6|7,8,9',five=read('왜국','7일',[tang,wa]);
    assert.equal(five.nation,'왜국');assert.deepEqual(five.scores.당나라,[10,9,8,7,6,5,4,3,2]);assert.deepEqual(five.scores.왜국,[1,2,3,4,5,6,7,8,9]);
    assert.equal(read('왜국').scores.왜국,undefined);assert.equal(read('왜국','7일',[wa]).scores.당나라,undefined);
    for(const bad of [[wa,tang],[tang,tang],[tang,wa.replace('1,2,3','11,2,3')]])assert.equal(read('왜국','7일',bad),null);
    delete c.chatMetadata.script_injects.samguk_state_contract;assert.equal(C.latest(c),null);
    pass('state block: days, five nations, missing and invalid rows, switched off');
}
// ---- Settings ----
{
    const p=saved=>{const c=new World().c;c.extensionSettings[L.settingsKey]=saved;return C.prefs(c)};
    const lines={open:5,debate:4,speak:3,ministers:4,forecast:4};
    assert.deepEqual([p({}).reserve,p({}).maxTokens,p({}).waitSeconds,p({}).effort,p({}).lineCounts],[5000,10000,600,'low',lines]);
    for(const [given,want] of [[60,60],[900,900],[1800,1800],[59,600],[1801,600],[null,600],[99.2,600],['0',600]])assert.equal(p({waitSeconds:given}).waitSeconds,want);
    for(const task of Object.keys(lines)){
        for(const good of [2,7,16])assert.deepEqual(C.lineCounts({[task]:good}),{...lines,[task]:good});
        for(const bad of [0,1,17,2.5,'4','',null,NaN,Infinity])assert.deepEqual(C.lineCounts({[task]:bad}),lines);
    }
    assert.equal(C.budget(128000,10000,5000,113000),0);assert.throws(()=>C.budget(128000,10000,5000,113001),/컨텍스트를 초과/);assert.throws(()=>C.budget(100,90,-1,5));
    assert.deepEqual(parseTranslation('{"body":"가"}',{body:'A'}),{body:'가'});assert.throws(()=>parseTranslation('{}',{body:'A'}));
    assert.equal(renderText('A','가','both'),'A\n\n가');assert.equal(renderText('A','가','source'),'A');
    pass('saved settings: defaults, invalid values, line counts, token budget, translation text');
}
// ---- Mail rates: only a new letter is sampled, the rest of the reply still counts ----
{
    for(const [kind,who] of [['상소',''],['국서','신라'],['밀서','계백'],['보고문','']])for(const [rate,roll,arrives] of [[0,0,false],[1,0,true],[29,.29,false],[40,.39999,true],[40,.4,false],[100,1,true]]){
        const w=new World(),as=kind==='보고문'?'상소':kind;let draws=0;w.edit({});w.c.extensionSettings[L.settingsKey].mailRates={[as]:rate};
        const op=w.turn('본문',tag(kind,'NEW','새 소식',who),{random:()=>{draws++;return roll}});
        assert.equal(draws,rate>0&&rate<100?1:0);assert.equal(Boolean(op.letter),arrives,kind+rate);assert.equal(w.view.letters.length,Number(arrives));
        if(arrives)assert.equal(op.letter.kind,as);
        assert.equal(L.receive(w.c,w.c.chat.length-1,undefined,{sheets:w.sheets()}),undefined);
        w.c.chat.at(-1).swipe_id=1;assert.equal(w.view.letters.length,0);
    }
    pass('mail rates: one draw for a new letter only, the same reply is never drawn twice, swipes');
}
// ---- Inserting, receipts, discarding, saving ----
{
    const w=new World();w.turn('본문');const id=w.turn('본문',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');
    const before=w.main();await w.talk(w.session(id),'open','논의하라.',says);await w.talk(w.session(id),'debate','',[['달솔(갑)','둘째 말.'],['은솔(을)','셋째 말.']]);
    assert.equal(w.main(),before);const draft=L.prepareDiscard(w.c,id,w.view.version);
    assert.equal(L.replay(draft).cases.get(id).stages.length,0);assert(!/신이 말합니다|둘째 말/.test(JSON.stringify(L.getStore(draft))));assert.equal(w.main(),before);
    const [a,b]=w.view.cases.get(id).stages;w.insert(id,a.uid);
    has(w.main(),'상소원문','신이 말합니다.');no(w.main(),'둘째 말.');assert.equal(L.prepareInsert(w.c,id,a.uid,w.view.version),null);
    const steps=w.view.pending[0].steps.length;w.turn('뒤','[SGK:SEEN|'+id+'|1]');assert.equal(w.view.pending[0].steps.length,steps-1);
    assert(!L.prepareDiscard(w.c,id,w.view.version));
    w.insert(id,b.uid);const group=w.view.pending[0];assert(L.stageInjection(w.c,'hide',group));assert.equal(w.view.pending.length,0);no(w.main(),'둘째 말.');
    assert(L.stageInjection(w.c,'restore',[...w.view.trash.values()][0]));has(w.main(),'둘째 말.');
    w.turn('뒤','[SGK:SEEN|'+id+'|'+(group.steps.at(-1).seq+1)+']');assert.equal(w.view.pending.length,0);w.c.chat.at(-1).swipe_id=1;assert.equal(w.view.pending.length,1);
    w.turn('뒤','[SGK:SEEN|'+id+'|'+group.steps.at(-1).seq+']');assert.equal(w.view.pending.length,0);w.c.chat.at(-1).swipe_id=1;assert.equal(w.view.pending.length,1);
    pass('inserting stage by stage, receipts, hiding and restoring, discarding before anything was inserted');
}
{
    const w=new World(),c=w.c;w.turn('본문');const id=w.turn('본문',tag('상소','NEW','세곡')).n;await w.talk(w.session(id),'open','문장 } { " 따옴표',says);
    const uid=w.view.cases.get(id).stages[0].uid,was=JSON.stringify(c.chatMetadata),old=globalThis.fetch,op=()=>L.prepareInsert(c,id,uid,w.view.version);
    Object.assign(c,{getRequestHeaders:()=>({}),saveMetadata:async()=>{}});
    try{
        // A swallowed save error resolves to undefined just like a successful save in 1.19.1.
        globalThis.fetch=async()=>new Response('[{"chat_metadata":'+was+'}]');
        await assert.rejects(()=>L.commit(c,op().temp),/저장/);assert.equal(JSON.stringify(c.chatMetadata),was);
        globalThis.fetch=async()=>{const bytes=new TextEncoder().encode(JSON.stringify([{chat_metadata:c.chatMetadata},{mes:'x'}]));
            return new Response(new ReadableStream({start(out){for(let n=0;n<bytes.length;n+=5)out.enqueue(bytes.slice(n,n+5));out.close()}}))};
        await L.commit(c,op().temp);assert(w.view.pending[0].steps.length);assert.equal(op(),null);
    }finally{globalThis.fetch=old}
    pass('a save that never reached the disk is rolled back and can be repeated');
}
// ---- Counts, batches and translation ----
{
    const counts={open:6,debate:2,speak:9,ministers:7,forecast:11},doc={form:'공표문',type:'domestic',to:''};
    const w=new World();w.turn('본문');const id=w.turn('본문',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');w.edit({council:'신하 대여섯이 8개씩 말한다.'});w.c.extensionSettings[L.settingsKey].lineCounts=counts;
    for(const [task,n] of Object.entries(counts)){
        const data=await w.ask(task,w.session(id),{country:'백제',royalLine:'듣겠소.',messages:two},{input:'물음',...(task==='ministers'?{order:doc}:{})});
        assert.deepEqual(data.messages,two);has(w.last.user,'정확히 '+n+'개');for(const other of Object.values(counts))if(other!==n)no(w.last.user,'정확히 '+other+'개');
        if(task==='open'){has(w.last.system,'신하 대여섯이 8개씩 말한다.');has(w.last.user,'다른 지시에 적힌 개수와 다르면 이 개수를 따른다')}
    }
    const many=n=>JSON.stringify({country:'백제',messages:Array.from({length:n},(_,i)=>({speaker:i%2?'아낙':'수레꾼',text:'말 '+i}))});
    assert.equal(C.parseAnswer(many(9),'forecast','백제',false,4).messages.length,4);assert.equal(C.parseAnswer(many(3),'forecast','백제',false,4).messages.length,3);
    for(const n of [0,1])assert.throws(()=>C.parseAnswer(many(n),'forecast','백제',false,4));assert.throws(()=>C.parseAnswer(many(4).slice(0,-3),'forecast','백제',false,4));
    assert.throws(()=>C.parseAnswer('{"country":"신라","text":"발언"}','draft','백제'));
    assert.throws(()=>C.parseAnswer(JSON.stringify({country:'백제',royalLine:'듣겠소.',messages:[{speaker:'달솔(갑)',text:'[SGK:CASE|1]'},two[1]]}),'open','백제',false,4));
    pass('each request carries its own count, shorter answers are kept, broken or tagged answers are refused');

    const s=w.c.extensionSettings[L.settingsKey];Object.assign(s,{translateTo:'English',lineCounts:{}});w.c.extensionSettings.connectionManager.profiles.push({id:'tr',name:'번역',mode:'cc',api:'openai',model:'m'});
    const en=JSON.stringify({line0:'One',line1:'Two'}),said=JSON.stringify({messages:two});
    let data=await w.ask('forecast',w.session(id),said+'\n[번역]\n'+en,{input:'방'});assert.equal(data.translation.values.line1,'Two');has(w.last.all,'[번역]');
    s.translateConn='tr';let n=w.sent.length;data=await w.ask('forecast',w.session(id),said,{input:'방본문'});assert.equal(w.sent.length,n+1);assert(!data.translation);no(w.last.all,'[번역]');
    const texts={line0:two[0].text,line1:two[1].text},run=answer=>{w.answers.push(answer);return C.translate(w.c,C.prefs(w.c),texts,new AbortController().signal)};
    assert.deepEqual(await run(JSON.stringify({items:[{id:0,text:'One'},{id:1,text:'Two'}]})),{line0:'One',line1:'Two'});
    const only=w.sent.at(-1).map(m=>m.content).join('\n');has(only,'신이 말합니다.');no(only,'방본문','상소원문','◇');await assert.rejects(()=>run('부서진 답'));
    for(const off of [{translateWhen:'manual'},{translateTo:''}]){Object.assign(s,{translateWhen:'auto',translateTo:'English'},off);n=w.sent.length;data=await w.ask('forecast',w.session(id),said,{input:'방'});assert.equal(w.sent.length,n+1);assert(!data.translation)}
    pass('translation: in the same answer, on its own connection with the text only, unusable answer, manual, off');
}
// ---- Chats saved by 0.5.x ----
{
    const w=new World();w.turn('본문');const id=w.turn('본문',tag('상소','NEW','옛 현안')).n,s=w.session(id),put=o=>L.append(w.c,{id,country:'백제',...o});
    const one=put({kind:'scene',task:'open',name:'군의 시작',mailUid:s.mail.uid,royalLine:'옛물음',speakers:['백제 왕','진모','해수'],beats:[C.crown('백제','옛물음'),'진모：옛발언 하나','해수：옛발언 둘']});
    const two5=put({kind:'scene',task:'domestic',name:'내정 집행',mailUid:s.mail.uid,royalLine:'옛왕명',notice:'옛방',beats:['옛왕명','옛집행'],report:{type:'domestic',phase:'결과 대기',summary:'옛요약',due:'내일'}});
    put({kind:'forecast',uid:two5.n,messages:[{speaker:'길동',text:'옛반응'}]});put({kind:'translation',uid:one.n,target:'English',values:{line1:'Old'}});
    let item=w.view.cases.get(id);assert.deepEqual(F.linesOf(item.stages[0]).map(x=>x.text),['옛물음','옛발언 하나','옛발언 둘']);
    assert.equal(item.translations.get(one.n).values.line1,'Old');
    w.insert(id,two5.n);has(w.main(),'옛발언 하나','옛왕명','옛집행');no(w.main(),'옛반응');
    w.turn('뒤',tag('보고문',id,'새 경과'));await w.read(w.session(id),'새보고');assert.equal(w.view.cases.get(id).mail.at(-1).kind,'보고문');has(w.last.user,'옛물음','옛발언 하나','옛집행');no(w.last.user,'옛반응','progress');
    const saved=JSON.parse(JSON.stringify({chat:w.c.chat,chatMetadata:w.c.chatMetadata}));assert.deepEqual([...L.replay(saved).cases.get(id).mail].length,2);
    pass('records written by 0.5.x open, go to the main RP and lead into a new report');
}
// ---- One matter over three rounds ----
{
const w=new World('백제');
w.turn('본문◇가');w.user('입력◇나');w.turn('본문◇다');w.user('입력◇라');w.turn('본문◇마');w.user('입력◇바');w.turn('본문◇사');w.user('입력◇아');
const op1=w.turn('본문◇자','[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|상소|둑이 무너짐|사흘]'),id=op1.n;
w.user('늦게입력◇');w.turn('늦은본문◇나중');
let s=w.session(id),q=await w.read(s,'첫서신원문 둑이 무너졌습니다.');
order(q.user,'첫 입력','본문◇가','입력◇나','본문◇다','입력◇라','본문◇마','입력◇바','본문◇사','입력◇아','본문◇자');has(q.user,'◇봇카드','◇페르소나');no(q.user,'◇대화예시','◇프리셋','<현안기록>','늦게입력◇','늦은본문◇');
for(const line of ['본문◇가','본문◇자','입력◇나'])assert.equal(q.user.split(line).length,2);
assert(!q.all.includes('progress'));pass('1차 서신: 숨기지 않은 채팅을 처음부터 서신이 온 때까지 순서대로 한 번씩. 늦게 펼쳐도 뒤의 일은 없음');
s=w.session(id);q=await w.talk(s,'open','둑이 무너졌다 하니 경들의 생각을 듣겠소.',[['달솔(갑)','1차군의 흙부터 쌓으소서.'],['은솔(을)','1차군의 사람이 모자랍니다.'],['이찬 김춘추','남의 나라 사람']]);
has(q.user,'첫서신원문','본문◇가','늦은본문◇','늦게입력◇');assert.deepEqual(q.data.messages.map(m=>m.speaker),['달솔(갑)','은솔(을)']);assert.equal(q.data.dropped,1);pass('군의는 여는 때까지의 채팅을 봄, 타국 인물 발언 제외');
s=w.session(id);q=await w.decide(s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'1차결정 둑을 쌓되 속으로는 방령을 의심한다.'},'1차교지본문 둑을 쌓으라.');
order(q.user,'첫서신원문','경들의 생각을','1차군의 흙','1차군의 사람');has(q.user,'왕이최종결정한내용');pass('1차 교지: 서신, 군의, 최종 결정 자료');
let m=w.main();order(m,'사용자가 명시한 작물','다음은 현재 이야기와','미결 현안','수신 상소','첫서신원문','군의','경들의 생각을','1차군의 흙','왕의 결정','1차결정','발신 교지 · 백제 왕','1차교지본문','받은 상소와 보고문은','직위와 천간으로','[SGK:CASE|');no(m,'모든 밀서의 내용','삽입된 설전과 전투');
no(m.match(/<samguk_affairs>[\s\S]*<\/samguk_affairs>/)[0],'의심한다');assert.equal(m.split('경들의 생각을').length,2);pass('본 RP: 사실관계→기본→현안과 기록→왕명 문서→이름 없는 신하→태그 규칙. 왕의 첫 발언은 한 번');
// round 2
w.user('왕명뒤입력◇1');w.turn('왕명뒤본문◇1');w.user('왕명뒤입력◇2');w.turn('왕명뒤본문◇2','[SGK:SEEN|'+id+'|6]\n[SGK:CASE|'+id+'|결과 대기|보름|둑의 절반을 쌓음]');w.user('왕명뒤입력◇3');
w.turn('왕명뒤본문◇3','[EVENT:DOMESTIC]\n[SGK:MAIL|'+id+'|보고문|둑 공사의 경과|보름]');
w.user('2차도착뒤입력');w.turn('2차도착뒤본문');
s=w.session(id);q=await w.read(s,'2차서신원문 둑이 또 샜습니다.');
order(q.user,'[1차','첫서신원문','1차군의 흙','1차결정','1차교지본문');has(q.user,'본문◇가','늦은본문◇','왕명뒤본문◇1','왕명뒤본문◇3','왕명뒤입력◇3','둑의 절반을 쌓음');no(q.user,'2차도착뒤');no(q.all,'progress','집행 경과와 결과 요약');
const named=q.parts.map(p=>p.name);order(named.join('\n'),'전체 공통','문서 공통 · 서식 백제 / 내정 보고','내정 보고 지침','후속 보고 지침','서신 작성 기능','본 RP 정보');
pass('2차 서신: 앞 단계 원문과 그때까지의 채팅 전체, 후속 보고 지침이 더해짐, 요약은 요청하지 않음');
// what 0.6.1 saved along with the letter
w.c.chatMetadata[L.META].journal.findLast(e=>e.kind==='read').data.progress='옛요약1 둑의 절반을 쌓고 비에 일부가 무너짐';
m=w.main();no(m,'옛요약1');s=w.session(id);q=await w.talk(s,'open','다시 샌다 하오.',[['달솔(갑)','2차군의 다시 쌓으소서.'],['나솔(병)','2차군의 돌을 쓰소서.']]);
order(q.user,'첫서신원문','1차교지본문','2차서신원문');has(q.user,'왕명뒤본문◇2','2차도착뒤본문','"이미말한신하":["달솔(갑)","은솔(을)"]');no(q.user,'옛요약1');pass('2차 군의: 앞선 신하 표시가 이어짐');
s=w.session(id);await w.decide(s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'2차결정 돌로 쌓는다.'},'2차교지본문 돌을 쓰라.');
m=w.main();order(m,'수신 보고문 · 내정 보고','2차서신원문','2차군의 다시','2차결정','2차교지본문');no(m,'첫서신원문','1차교지본문','옛요약1');pass('본 RP: 이미 반영한 앞 단계는 빠지고 2차만 순서대로');
// round 3
w.user('3구간입력');w.turn('3구간본문◇1');w.turn('3구간본문◇2','[EVENT:DOMESTIC]\n[SGK:MAIL|'+id+'|보고문|돌둑의 완공|-]');
s=w.session(id);q=await w.read(s,'3차서신원문 다 쌓았습니다.');
order(q.user,'첫서신원문','1차군의 흙','1차결정','1차교지본문','옛요약1','2차서신원문','2차군의 다시','2차결정','2차교지본문');has(q.user,'3구간본문◇1','3구간본문◇2','왕명뒤본문◇1');no(q.user,'3차서신원문');
assert.equal(q.user.split('옛요약1').length,2);pass('3차 서신: 예전에 저장한 경과 요약은 지금도 읽고 한 번만 넣음');
s=w.session(id);q=await w.read(s,'3차서신원문 고침');assert.equal(w.session(id).mail.body,'3차서신원문 고침');assert.equal(w.session(id).mail.progress,undefined);
s=w.session(id);q=await w.talk(s,'open','다 쌓았다 하오.',[['달솔(갑)','3차군의 상을 주소서.'],['은솔(을)','3차군의 쉬게 하소서.']]);
order(q.user,'옛요약1','2차서신원문','3차서신원문');has(q.user,'이번 서신','아직 나온 말이 없다');pass('후속 서신을 다시 만들고 새 군의를 엶');
}
// ---- Ways into a council ----
{
    const start=async prepare=>{const w=new World('백제');w.turn('본문1');const id=await prepare(w);return {w,id,s:w.session(id)}};
    const letter=async w=>{const id=w.turn('본문2',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');return id};
    const motion=w=>L.append(w.c,{kind:'proposal',country:'백제',letter:{id:0,kind:'제안',title:'군포를 줄인다',event:'DOMESTIC',due:'',royal:true,type:'domestic',body:'군포를 반으로 줄인다. 올해만이다.'}}).n;
    const plain=w=>L.append(w.c,{kind:'proposal',country:'백제',letter:{id:0,kind:'제안',title:'저수지를 새로 판다',event:'DOMESTIC',due:''}}).n;
    const piece={letter:P.defaults.open_letter,motion:P.defaults.motion,plain:P.defaults.open_plain};
    for(const [entry,prepare] of Object.entries({letter,motion,plain})){
        const {w,id,s}=await start(prepare);assert.equal(F.entryOf(s.mail),entry);
        const q=await w.talk(s,'open','왕의첫말 '+entry,says),core=P.defaults.council.split('{{발언 수}}')[0];
        for(const [k,text] of Object.entries(piece))assert.equal(q.system.split(text).length-1,k===entry?1:0,entry+' '+k);
        order(q.system,P.defaults.talk.slice(0,20),'Aspect | Baekje\n',P.defaults.court.slice(0,30),core,piece[entry]);no(q.system,'Silla','{{');has(q.system,'발언 5개를 시간순으로');
        has(q.user,'"royalLine":"왕의 첫 발언"','정확히 5개');no(q.user,'이 안건을 논의해 보시오','왕이방금한말');
        assert.equal(q.user.includes('"왕이올리는안건":"군포를 반으로'),entry==='motion');if(entry==='motion'){assert.equal(q.user.split('올해만이다').length,2);has(q.user,'결정이 아니다')}
        const [h]=w.view.cases.get(id).stages;assert.deepEqual([h.speakers.length,h.beats.length,h.royalLine,h.full],[3,3,'왕의첫말 '+entry,2]);
        assert.deepEqual(F.linesOf(h).map(l=>!!l.king),[true,false,false]);
        const next=await w.talk(w.session(id),'debate','',says);has(next.system,P.defaults.more);for(const t of Object.values(piece))no(next.system,t);has(next.user,'왕의첫말 '+entry,'정확히 4개');no(next.user,'royalLine','왕이올리는안건',...(entry==='motion'?['올해만이다']:[]));
        const said=await w.talk(w.session(id),'speak','경은 말을 아끼시오.',says);no(said.system,P.defaults.more,...Object.values(piece));has(said.user,'"왕이방금한말":"경은 말을 아끼시오."','정확히 3개','이미 화면에 있다');no(said.user,'royalLine');
        w.insert(id,w.view.cases.get(id).stages.at(-1).uid);const main=w.main();order(main,'왕의첫말 '+entry,'신이 말합니다.','경은 말을 아끼시오.');assert.equal(main.split('왕의첫말 '+entry).length,2);if(entry==='motion')no(main,'올해만이다');
    }
    pass('군의 시작: 서신, 왕의 안건, 일반 제안이 각자 문구 하나만 쓰고 왕의 첫 발언은 한 번 저장·전달, 그 뒤로는 개회 문구 없음');
    // a first opinion: drafted, changed, then sent
    const {w,id,s}=await start(letter);
    const d=await w.ask('draft',s,{country:'백제',text:'세를 미루려 하오.'},{input:'세를 미룬다'});assert.equal(d.text,'세를 미루려 하오.');
    has(w.last.system,P.defaults.motion,P.defaults.court);no(w.last.system,P.defaults.council.slice(10,60),P.defaults.speakers);has(w.last.user,'"왕이제시할방안":"세를 미룬다"');no(w.last.user,'군의인물명단','이미말한신하');
    assert.equal(w.view.cases.get(id).stages.length,0);no(w.main(),'미루려');
    const q=await w.talk(w.session(id),'speak','고친 말이오. 세를 미루면 어떻겠소.',says);no(q.system,P.defaults.motion,P.defaults.open_letter);no(q.user,'세를 미루려 하오.','royalLine');
    assert.equal(w.view.cases.get(id).stages[0].royalLine,'고친 말이오. 세를 미루면 어떻겠소.');pass('책략 대필은 전송 전까지 기록되지 않고, 고쳐서 보낸 말이 그대로 개회사가 됨');
    // a decision without any council
    const b=await start(motion);await b.w.decide(b.s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'곧장 시행'},'교지본문');order(b.w.main(),'왕의 발의','올해만이다','곧장 시행','교지본문');pass('군의 없이 결정한 안건은 원래 적은 글이 전달됨');
    // how answers are read
    const read=o=>C.parseAnswer(JSON.stringify({country:'백제',due:'',...o}),'open','백제',false,5,'',{sheets:[]});
    assert.equal(read({royalLine:'백제 왕이 말했다. “들으시오.”',messages:two}).royalLine,'들으시오.');assert.equal(read({royalLine:'왕: 들으시오.',messages:two}).royalLine,'들으시오.');
    const first=read({messages:[{speaker:'대왕',text:'들으시오.'},...two]});assert.deepEqual([first.royalLine,first.messages.length,first.dropped,first.kept.join()],['들으시오.',2,0,'1,2']);
    const both=read({royalLine:'들으시오.',messages:[{speaker:'왕',text:'들으시오.'},...two]});assert.deepEqual([both.messages.length,both.dropped],[2,0]);
    assert.throws(()=>read({messages:two}),/왕의 첫 발언/);pass('왕의 첫 발언: 화자 표시 정리, 배열에 섞여 온 경우, 빠진 경우');
    // translation numbers
    const t=await start(letter),set=t.w.c.extensionSettings[L.settingsKey];Object.assign(set,{translateTo:'English'});
    const raw=JSON.stringify({country:'백제',due:'',royalLine:'들으시오.',messages:two})+'\n[번역]\n'+JSON.stringify({royal:'Listen.',line0:'One',line1:''});
    const data=await t.w.ask('open',t.s,raw);assert.deepEqual(data.translation.values,{royal:'Listen.',line0:'One',line1:'신도 말합니다.'});has(t.w.last.user,'royal(royalLine의 번역)','natural English translation');no(t.w.last.user,'{{translation}}');
    assert.equal(renderText('신도 말합니다.',data.translation.values.line1,'both'),'신도 말합니다.');
    const bad=await t.w.ask('open',t.s,raw.replace('"royal":"Listen.",',''));assert(bad.translationFailed&&bad.royalLine);pass('번역: 왕의 말은 따로, 신하의 번호는 0부터. 빈 번역은 원문으로');
}
// ---- Forms of five countries and eight kinds ----
{
    const {readFileSync}=await import('node:fs'),file={고구려:'goguryeo',백제:'baekje',신라:'silla',당나라:'tang',왜국:'wa'},kinds={상소:'상소',국서:'국서',밀서:'밀서',교지:'교지',domestic:'내정 보고',diplomacy:'외교 보고',war:'전황 보고',공표문:'공표문 및 방'};
    let n=0;
    for(const [land,name] of Object.entries(file))for(const [slot,head] of Object.entries(kinds)){
        const text=readFileSync(new URL('./prompts/form-'+name+'.txt',import.meta.url),'utf8'),want=text.split('['+head+']\n')[1].split(/\n\[(?:상소|국서|밀서|교지|내정 보고|외교 보고|전황 보고|공표문 및 방)\]/)[0].trim();
        const abroad=['국서','밀서'].includes(slot),to=slot==='밀서'?land:land==='당나라'?'백제':'당나라';
        const got=P.form({},slot,{발신국:land,발신자:slot==='밀서'?'어느 신하':H.ruler(land),수신국:abroad?to:land,수신자:abroad?H.ruler(to):H.ruler(land)});
        assert.equal(got.text,want,land+head);assert.equal(got.name,land+' / '+head);n++;
    }
    assert.equal(n,40);
    const f=(from,to,slot,sender)=>P.form({},slot,{발신국:from,발신자:sender||H.ruler(from),수신국:to,수신자:H.ruler(to)}).text;
    no(f('백제','고구려','국서'),'당에','황제');no(f('신라','왜국','국서'),'황제','표를');no(f('당나라','백제','밀서'),'밀주','관직');has(f('당나라','당나라','밀서','방현령'),'봉하여');
    for(const same of ['당','Tang','唐'])assert.equal(f(same,'백제','국서','당나라 황제'),f('당나라','백제','국서'));assert.equal(f('Wa','백제','국서'),f('왜국','백제','국서'));
    const edited=P.form({form_백제:'# 내 서식\n[교지]\n말머리: 왕이 [누구]에게 이른다.\n[밀서]\n따로'},'교지',{발신국:'백제',수신국:'백제',발신자:'백제 왕',수신자:'백성'}).text;assert.equal(edited,'말머리: 왕이 [누구]에게 이른다.');
    pass('문서 서식: 5개국 8종 40개가 원문의 그 구간과 같고, 상대가 정해진 서식은 그 상대에게만');
    // the real requests
    const w=new World('백제');w.turn('본문');const id=w.turn('본문',tag('국서','NEW','화친','신라','DIPLOMACY')).n;let q=await w.read(w.session(id),'신라국서원문');
    has(q.system,'발신국: 신라','수신국: 백제');assert(q.parts.some(p=>p.name==='문서 공통 · 서식 신라 / 국서'));no(q.system,'표를 올립니다','{{');has(q.user,'"국적":"백제"','서신 작성 기능을 문서 공통보다 우선');
    q=await w.talk(w.session(id),'open','신라가 화친을 청했소.',says);has(q.system,'Aspect | Baekje\n');no(q.system,'Aspect | Baekje | Silla');
    q=await w.decide(w.session(id),{form:'국서',type:'diplomacy',to:'당나라 황제',toCountry:'당나라',foe:'',decision:'알린다'},'국서본문');has(q.system,'백제왕 신은 황제 폐하께');assert(q.parts.some(p=>p.name==='왕의 문서 발신 기능'));has(q.user,'유보나 거절로');
    const war=w.turn('본문',tag('상소','NEW','적이 옴','','WAR')).n;await w.read(w.session(war),'적이 옵니다.');await w.decide(w.session(war),{form:'교지',type:'war',to:'',toCountry:'',foe:'신라',decision:'막는다'},'막으라');w.turn('뒤',tag('보고문',war,'싸움의 결과','','WAR'));
    q=await w.read(w.session(war),'막았습니다.');has(q.system,'문서의 종류: 전황 보고');order(q.parts.map(p=>p.name).join('\n'),'서식 백제 / 전황 보고','전황 보고 지침','후속 보고 지침','서신 작성 기능');no(q.all,'전쟁 보고');
    // a letter without a deadline, and one from our own general
    const own=w.turn('본문',tag('밀서','NEW','성의 일','계백','WAR').replace('|보름|','|-|')).n,got=await w.ask('petition',w.session(own),{country:'백제',title:'성의 일',author:'계백',body:'아뢰옵니다.',due:'',domain:'war'});assert.equal(got.due,'');no(w.last.user,'"상대국"');has(w.last.user,'없으면 빈 문자열');
    pass('실제 요청: 받은 국서는 발신국 서식, 군의는 자국 분위기, 전쟁의 보고는 전황 보고');
}
// ---- The council roster ----
const book={world:'t',uid:'r',comment:'왕명 640 군의 인물성격',content:'# Council personalities · AD 640\n\n## 高句麗\n[淵氏派]\n淵蓋蘇文 | ruthless, his will prevails\n高延壽 | cautious\n\n## 百濟\n[王室派]\n太子 扶餘義慈 | dutiful†\n鬼室福信 | bold\n[砂氏派]\n砂宅智積 | devout\n階伯 | loyal'};
{
    const w=new World('백제');w.extra.push(book);
    assert(!w.sheets().some(p=>/군의|인물/.test(p.name)));assert.deepEqual(H.rosterFrom([book]).map(r=>r.country),['고구려','고구려','백제','백제','백제','백제']);
    const house={world:'t',uid:'h',comment:'백제 가문',content:'# 百濟 houses\n砂氏 | 砂宅 | 사비 | 귀족파 | 곡창\n木氏 | 木劦 | 웅진 | 귀족파 | 수군'};assert.equal(H.rosterFrom([house]).length,0);
    w.turn('본문1');const id=w.turn('본문2',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');w.c.extensionSettings[L.settingsKey].lineCounts={open:9};
    const q=await w.talk(w.session(id),'open','듣겠소.',[['砂宅智積','하나'],['달솔(갑)','둘'],['상좌평 사택지적','셋'],['귀실복신','넷'],['연개소문','다섯'],['장군 계백','여섯'],['성충','일곱'],['서윤','여덟'],['태자 부여의자','아홉']]);
    has(q.user,'"군의인물명단":["부여의자(扶餘義慈)","귀실복신(鬼室福信)","사택지적(砂宅智積)","계백(階伯)"]','명단에 없는 사람은 화자가 될 수 없다');no(q.all,'실명으로나올수있는신하',P.defaults.speakers.slice(0,40),'천간');
    assert.deepEqual(q.data.messages.map(m=>m.speaker),['사택지적','사택지적','귀실복신','계백','부여의자']);assert.equal(q.data.dropped,4);
    w.insert(id,w.view.cases.get(id).stages[0].uid);no(w.main(),'직위와 천간으로');pass('군의 명단: 명단의 자국 인물만 실명으로, 익명·타국·페르소나·명단 밖은 제외, 확인되지 않은 직함은 뗌');
    assert.equal(C.parseAnswer(JSON.stringify({country:'백제',royalLine:'듣겠소.',messages:[{speaker:'장군 계백',text:'a'},{speaker:'사택지적',text:'b'}]}),'open','백제',false,5,'',{sheets:w.sheets(),roster:H.rosterFrom([book]),evidence:'장군 계백이 들어왔다.'}).messages[0].speaker,'장군 계백');
    assert(!F.recipients('밀서','백제',w.sheets()).some(r=>/사택|복신/.test(r.label)));assert(!w.turn('본문',tag('밀서','NEW','청','사택지적'))?.letter);pass('명단에 이름만 있는 사람은 밀서를 주고받지 못함');
    // a matter that began without the roster
    const old=new World('백제');old.turn('본문');const id2=old.turn('본문',tag('상소','NEW','옛일')).n;await old.read(old.session(id2),'원문');await old.talk(old.session(id2),'open','듣겠소.',says);old.extra.push(book);
    const later=await old.talk(old.session(id2),'debate','',[['달솔(갑)','이어 말합니다.'],['나솔(병)','새 익명'],['사택지적','명단 인물']]);assert.deepEqual(later.data.messages.map(m=>m.speaker),['달솔(갑)','사택지적']);has(later.user,'달솔(갑), 은솔(을)만 예외');
    assert.deepEqual(old.view.cases.get(id2).stages[0].speakers,['백제 왕','달솔(갑)','은솔(을)']);pass('명단이 없을 때 나온 익명 신하는 그 현안에서 표시를 유지하고 새 익명은 생기지 않음');
    // a country without a roster
    const wa=new World('왜국');wa.extra.push(book);wa.turn('본문');const id3=wa.turn('본문',tag('상소','NEW','일')).n;await wa.read(wa.session(id3),'원문');const p=await wa.talk(wa.session(id3),'open','듣겠소.',[['나카노오에 황자','하나'],['대인(갑)','둘']]);
    has(p.system,P.defaults.speakers.slice(0,40));no(p.user,'군의인물명단');assert.equal(p.data.messages.length,2);
    w.off.add(book.comment);await w.ask('debate',w.session(id),{country:'백제',messages:two});no(w.last.user,'군의인물명단');pass('명단이 없는 나라와 명단을 끈 때는 기존 방식');
}
// ---- Imagined reactions: one function, two audiences, two records ----
{
    const w=new World('백제');w.extra.push(book);w.turn('본문1');const id=w.turn('본문2',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');
    await w.talk(w.session(id),'open','듣겠소.',[['사택지적','군의발언 하나'],['계백','군의발언 둘']]);
    const notice={form:'공표문',type:'domestic',to:'',toCountry:'',foe:'',decision:'숨긴속뜻 귀족을 떠본다'};
    const write=()=>{const s=w.session(id);return L.append(w.c,{kind:'scene',id,mailUid:s.mail.uid,name:F.orderName(notice,'백제'),country:'백제',task:'edict',language:'Korean',beats:['방본문 세를 반으로 한다.'],order:notice,full:2}).n},uid=write();
    const stage=()=>w.view.cases.get(id).stages.find(h=>h.uid===uid),names=()=>w.last.parts.map(p=>p.name);
    const react=async(task,lines)=>{const who=task==='ministers'?'ministers':'people',talk=(stage().talk[who]||[]).flatMap(part=>part.messages);
        const data=await w.ask(task,w.session(id),{messages:lines.map(([speaker,text])=>({speaker,text}))},{input:'방본문 세를 반으로 한다.',talk,order:notice,uid});
        L.append(w.c,{kind:'forecast',id,uid,who,messages:data.messages,...(talk.length?{more:true}:{})});return data};
    const common=['전체 공통','대화 공통','국가별 분위기 · 백제'];
    let d=await react('ministers',[['사택지적','신하예상 하나'],['귀실복신','신하예상 둘'],['달솔(정)','신하예상 익명'],['귀실복신','신하예상 셋']]);
    assert.deepEqual(names(),[...common,'조정과 지배층의 문화','예상 반응 기능','신하들의 예상 반응','본 RP 정보','같은 현안의 기록','입력 자료','출력 형식']);
    assert.deepEqual(d.messages.map(m=>m.speaker),['사택지적','귀실복신','귀실복신']);has(w.last.system,'예상 발언 4개를 시간순으로');has(w.last.user,'◇봇카드','◇페르소나','◇세계관','본문1','상소원문','군의발언 하나','"왕의문서":{"종류":"공표문","본문":"방본문','"군의인물명단"','정확히 4개');
    no(w.last.all,'숨긴속뜻',P.defaults.council.slice(10,60),P.defaults.more,P.defaults.continuity,P.defaults.speakers.slice(0,40),'{{');assert.equal(w.last.user.split('방본문').length,2);
    pass('신하 반응: 확정된 조합 순서, 군의와 같은 명단과 화자 기준, 군의 기능과 왕의 속뜻은 없음');
    d=await react('forecast',[['보리 장수','백성예상 하나'],['글 아는 노인','백성예상 둘'],['보리 장수','백성예상 셋'],['계백','백성예상 넷']]);
    assert.deepEqual(names(),[...common,'백성들의 문화','예상 반응 기능','백성들의 예상 반응','입력 자료','출력 형식']);assert.equal(d.messages.length,4);
    const given=JSON.parse(w.last.parts.find(p=>p.name==='입력 자료').text);assert.deepEqual(given,{해당국가:'백제',출력언어:'한국어',방:'방본문 세를 반으로 한다.'});
    no(w.last.all,'상소원문','군의발언','◇','본문1','신하예상','숨긴속뜻','군의인물명단','사택지적',P.defaults.court.slice(0,40),P.defaults.more);pass('백성 반응: 국가, 언어, 방의 본문만. 명단과 관직 검증을 적용하지 않음');
    await react('ministers',[['계백','신하더보기 하나'],['사택지적','신하더보기 둘']]);order(names().join('\n'),'신하들의 예상 반응','더보기 ( > )','입력 자료','앞서 예상한 대화','출력 형식');has(w.last.user,'신하예상 하나','신하예상 셋','새 발언만');no(w.last.user,'백성예상');assert.equal(w.last.system.split(P.defaults.more).length,2);
    await react('forecast',[['아낙','백성더보기 하나'],['보리 장수','백성더보기 둘']]);order(names().join('\n'),'백성들의 예상 반응','더보기 ( > )','입력 자료','앞서 예상한 대화','출력 형식');has(w.last.user,'백성예상 하나','백성예상 넷');no(w.last.user,'신하예상','신하더보기');
    const talk=stage().talk;assert.deepEqual([talk.ministers.length,talk.people.length,talk.ministers[1].messages.length],[2,2,2]);assert.notEqual(talk.ministers[1].uid,talk.people[1].uid);pass('이어 보기: 더보기 하나를 함께 쓰고 각자 앞선 대화만 이어 감, 다시 열 때 쓸 기록이 따로 남음');
    // neither record goes anywhere else
    w.insert(id,uid);no(w.main(),'예상','신하더보기','백성더보기');
    const s=w.session(id);for(const [task,o,answer] of [['plans',{},{country:'백제',plans:[1,2,3].map(i=>({title:'책'+i,action:'하라'+i,conditions:'가',interests:'나',failure:'다',effect:'라',fit:'마'}))}],['review',{},{country:'백제',text:'검토'}],['debate',{},{country:'백제',messages:[{speaker:'계백',text:'a'},{speaker:'사택지적',text:'b'}]}],['edict',{order:notice,input:'결정'},{country:'백제',body:'문서'}]]){await w.ask(task,s,answer,o);no(w.last.user,'신하예상','신하더보기','백성예상','백성더보기')}
    w.user('뒷날입력');w.turn('뒷날본문',tag('보고문',id,'거둔 세'));const q=await w.read(w.session(id),'보고원문');no(q.user,'신하예상','신하더보기','백성예상','백성더보기');has(q.user,'방본문','군의발언 하나');
    // the same document read again after the world has moved on
    const first=w.view.cases.get(id).mail[0];w.answers.push(JSON.stringify({messages:[{speaker:'계백',text:'a'},{speaker:'사택지적',text:'b'}]}));const back={...w.session(id,first.uid)};
    await C.ask({context:()=>w.c,session:back,task:'ministers',input:'방본문',signal:new AbortController().signal,ensure(){},talk:[],order:notice,uid});no(w.sent.at(-1)[1].content,'뒷날','보고원문','거둔 세');
    pass('예상 반응은 군의, 책략, 검토, 문서, 후속 서신, 본 RP 어디에도 들어가지 않고, 지난 문서의 반응은 뒷일을 모름');
    const t=w.c.extensionSettings[L.settingsKey];t.translateTo='English';const raw=JSON.stringify({messages:two})+'\n[번역]\n'+JSON.stringify({line0:'One',line1:'Two'});d=await w.ask('forecast',w.session(id),raw,{input:'방',talk:two});assert.equal(d.translation.values.line1,'Two');has(w.last.user,'line0부터 센다');pass('예상 반응의 번역은 새 발언만');
}
// ---- Summaries of other extensions, hidden messages ----
{
    const make=()=>{const w=new World('백제');w.turn('아주옛본문');w.user('아주옛입력');w.turn('옛본문');return w};
    const look=async(w,id)=>{await w.ask('debate',w.session(id),{country:'백제',messages:two});return w.last.user};
    const begin=async w=>{const id=w.turn('본문',tag('상소','NEW','세곡')).n;await w.read(w.session(id),'상소원문');await w.talk(w.session(id),'open','듣겠소.',says);return id};
    let w=make(),id=await begin(w),q=await look(w,id);has(q,'아주옛본문','아주옛입력');no(q,'이전 줄거리 요약');
    // the first summary extension hides what it has summarised
    const hide=(w,n,mark)=>w.c.chat.slice(0,n).forEach(m=>{m.is_system=true;(m.extra??={})[mark]=true});
    const slots=w.c.extensionPrompts;Object.assign(slots,{long_memory_main:{value:'외부갑본문'},long_memory_anchor:{value:'외부갑닻'},long_memory_recall:{value:''}});
    globalThis.Elephant={getMemory:()=>({}),getPromptText:()=>({main:'외부갑본문',anchor:'외부갑닻',recall:'외부갑회상'})};
    try{
        hide(w,3,'lm_hidden');q=await look(w,id);order(q,'<이전 줄거리 요약>','외부갑본문','외부갑닻','외부갑회상','<본 RP 채팅>');no(q,'아주옛본문','아주옛입력');for(const t of ['외부갑본문','외부갑닻'])assert.equal(q.split(t).length,2);
        has(q,'상소원문','신이 말합니다.');assert.equal(w.view.letters.length,1);
        w.c.extensionSettings.long_memory={enabled:false};no(await look(w,id),'외부갑');w.c.extensionSettings.long_memory={enabled:true};
        globalThis.Elephant.getMemory=()=>null;slots.long_memory_main.value=slots.long_memory_anchor.value='';no(await look(w,id),'외부갑');
    }finally{delete globalThis.Elephant}
    pass('요약 확장 1: 요약 세 갈래를 한 번씩, 숨긴 채팅은 제외, 꺼져 있거나 이 채팅의 것이 아니면 제외, 기록은 그대로');
    w=make();id=await begin(w);hide(w,2,'memoria_hidden');w.c.extensionPrompts.memoria_ledger={value:'외부을장부'};q=await look(w,id);has(q,'외부을장부','아주옛입력');no(q,'아주옛본문');
    w.c.extensionPrompts.memoria_archive={value:'외부을서고'};order(await look(w,id),'외부을서고','외부을장부');w.c.extensionPrompts['1_memory']={value:'기본요약'};no(await look(w,id),'기본요약');
    w.c.extensionSettings.memoria={enabled:false};q=await look(w,id);no(q,'외부을');has(q,'기본요약');pass('요약 확장 2: 장부만 있을 때와 나뉘어 있을 때, 끄면 읽지 않음');
    // a letter opened late
    w=make();const late=w.turn('본문',tag('상소','NEW','늦은 서신')).n;w.user('뒤입력');w.turn('뒤본문');w.c.extensionPrompts.memoria_ledger={value:'뒷일까지 담은 요약'};w.c.extensionPrompts['1_memory']={value:'기본요약 뒷일'};w.c.chat[1].extra={memory:'그때까지의 기본요약'};
    q=(await w.read(w.session(late),'원문')).user;no(q,'뒷일','뒤본문','뒤입력');has(q,'그때까지의 기본요약');q=(await w.talk(w.session(late),'open','듣겠소.',says)).user;has(q,'뒷일까지 담은 요약','뒤본문');pass('늦게 펼친 서신에는 그 뒤의 채팅도, 뒷일이 섞일 수 있는 요약도 넣지 않음');
    // records written by 0.6.1, with the flag in their name
    w=make();id=await begin(w);const db=w.c.chatMetadata[L.META];for(const e of db.journal)delete e.mark;
    hide(w,3,'lm_hidden');assert.equal(w.view.cases.get(id)?.stages.length,1);const was=w.c.chat[1].mes;
    w.c.chat[1].mes='고침';assert.equal(w.view.letters.length,0);w.c.chat[1].mes=was;w.c.chat[1].swipe_id=3;assert.equal(w.view.letters.length,0);delete w.c.chat[1].swipe_id;
    await w.talk(w.session(id),'debate','',says);assert(w.c.chatMetadata[L.META].journal.every(e=>e.mark&&e.anchor));
    w.c.chat.forEach(m=>{m.is_system=false});assert.equal(w.view.cases.get(id).stages.length,2);w.c.chat.length=3;assert.equal(w.view.letters.length,0);pass('숨김만 바뀌면 기록이 남고, 수정·스와이프·분기는 구별함. 0.6.1 기록도 읽음');
}
// ---- A secret letter in a public matter, answered, then talked about ----
{
    const w=new World('백제');w.turn('본문1');
    const id=w.turn('본문2',tag('상소','NEW','세곡 부족')).n;
    let s=w.session(id);await w.read(s,'공개상소원문');s=w.session(id);await w.talk(s,'open','논의하라.',says);
    s=w.session(id);await w.decide(s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'공개결정'},'공개교지본문');
    w.turn('중간본문','[SGK:SEEN|'+id+'|6]');
    const op=w.turn('본문3',tag('밀서',id,'밀서제목비밀','계백'));assert.equal(op.letter.from,'계백');
    s=w.session(id);let q=await w.read(s,'밀서원문비밀');w.c.chatMetadata[L.META].journal.findLast(e=>e.kind==='read').data.progress='밀서구간요약';has(q.user,'공개교지본문');
    const item=()=>w.view.cases.get(id);assert.equal(item().private,false);assert.equal(item().world.title,'세곡 부족');
    let m=w.main();has(m,'모든 밀서의 내용','<samguk_private>','밀서제목비밀');no(m.match(/<samguk_affairs>[\s\S]*?<\/samguk_affairs>/)[0],'비밀');
    pass('공개 현안에 밀서: 목록의 제목과 경과는 공개 내용 그대로, 밀서 제목은 비공개 기록에만');
    // plans for the secret letter may see it, the document too
    s=w.session(id);q=await w.ask('plans',s,{country:'백제',plans:[1,2,3].map(i=>({title:'책'+i,action:'하라'+i,conditions:'가',interests:'나',failure:'다',effect:'라',fit:'마'}))});has(q.plans[0].title,'책1');has(w.last.user,'밀서원문비밀');
    s=w.session(id);q=await w.decide(s,{form:'밀서',type:'domestic',to:'계백',toCountry:'백제',foe:'',decision:'비밀결정내용'},'보낸밀서본문비밀');has(q.user,'밀서원문비밀');
    m=w.main();order(m,'<samguk_private>','수신 밀서·비공개 · 계백 → 백제 왕','밀서원문비밀','왕의 결정·비공개','비밀결정내용','발신 밀서·비공개 · 백제 왕 → 계백','보낸밀서본문비밀','</samguk_private>');
    const open=m.match(/<samguk_events>[\s\S]*?<\/samguk_events>/)?.[0]||'';no(open,'비밀');pass('받은 밀서와 답한 밀서: 원문, 결정, 문서가 모두 비공개 기록에만');
    w.user('뒤');w.turn('뒤본문');w.turn('공개후속본문',tag('보고문',id,'공개보고제목'));
    s=w.session(id);q=await w.read(s,'공개보고원문');no(q.user,'밀서원문비밀','보낸밀서본문비밀','비밀결정내용','밀서제목비밀','밀서구간요약');has(q.user,'공개상소원문','공개교지본문','밀서. 내용은 비공개라');
    for(const [task,o] of [['open',{input:'논의하라.'}],['draft',{input:'세를 미룬다.'}],['review',{}]]){
        s=w.session(id);const says2={country:'백제',due:'',royalLine:'듣겠소.',messages:says.map(([speaker,text])=>({speaker,text}))};
        await w.ask(task,s,task==='open'?says2:{country:'백제',text:'글'},o);no(w.last.user,'밀서원문비밀','보낸밀서본문비밀','비밀결정내용','밀서제목비밀','밀서구간요약');has(w.last.user,'공개보고원문');
    }
    s=w.session(id);await w.ask('plans',s,{country:'백제',plans:[1,2,3].map(i=>({title:'책'+i,action:'하라'+i,conditions:'가',interests:'나',failure:'다',effect:'라',fit:'마'}))});no(w.last.user,'밀서원문비밀','비밀결정내용');
    await w.ask('ministers',s,{messages:says.map(([speaker,text])=>({speaker,text}))},{input:'공개문서',order:{form:'교지',type:'domestic',to:'',decision:'숨긴결정'}});no(w.last.user,'비밀','숨긴결정');has(w.last.user,'공개문서');
    pass('같은 현안의 공개 보고문·군의·의견 제시·검토·책략·신하 반응에는 밀서가 전혀 없음');
}
// ---- A matter that is nothing but secret letters ----
{
    const w=new World('백제');w.turn('본문1');const id=w.turn('본문2',tag('밀서','NEW','은밀한용건','연개소문')).n;
    let s=w.session(id);await w.read(s,'사적원문');let v=w.view.cases.get(id);assert(v.private);let m=w.main();
    const list=()=>w.main().match(/<samguk_affairs>[\s\S]*?<\/samguk_affairs>/)[0];no(list(),'은밀한용건');has(list(),'· 밀서 /');
    w.turn('본문3','[SGK:CASE|'+id+'|진행 중|-|비밀경과드러남]');no(list(),'비밀경과드러남');has(w.main(),'비밀경과드러남');
    s=w.session(id);await w.decide(s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'비밀뜻'},'겉으로내는교지');
    has(w.last.user,'드러내지 않는다');m=w.main();no(list(),'비밀','은밀한');
    const opens=m.match(/<samguk_events>[\s\S]*?<\/samguk_events>/)[0];has(opens,'겉으로내는교지');no(opens,'비밀뜻','사적원문');pass('밀서로만 된 현안: 목록에는 ‘밀서’만, 경과는 비공개 기록에. 교지로 답하면 교지만 공개');
    w.turn('뒤',tag('상소',id,'드러난일'));assert.equal(w.view.cases.get(id).private,false);has(list(),'드러난일');no(list(),'비밀','은밀한');pass('공개 서신이 오면 그때부터 공개 제목을 씀');
}
// ---- Who may send one ----
{
    const w=new World('백제');w.turn('본문');const bad=[],t=(who,o={})=>{const w2=new World('백제');Object.assign(w2,o);w2.turn('본문');return w2.turn('본문',tag('밀서','NEW','청',who),{refused:()=>bad.push(who)})};
    for(const who of ['성충','이름 없는 밀정','백제 왕','신라 사신','신라 조정','달솔(갑)',''])assert(!t(who)?.letter,who);assert.equal(bad.length,7);
    for(const [who,from,land] of [['계백','계백','백제'],['연개소문','연개소문','고구려'],['Yeon Gaesomun','연개소문','고구려'],['신라 왕','신라 왕','신라'],['당 황제','당나라 황제','당나라'],['이세민','당나라 황제','당나라'],['왜 천황','왜국 왕','왜국'],['신라 선덕여왕','신라 왕','신라']]){
        const l=t(who)?.letter;assert.deepEqual([l?.from,l?.fromCountry],[from,land],who)}
    assert(!t('계백',{off:new Set(['# 계백'])})?.letter);pass('밀서 발신자: 활성 시트 인물과 타국 군주만. 시트를 끄면 계백도 거절. 이세민은 당나라 황제로 한 번');
    const kept=w.turn('본문',tag('밀서','NEW','청','성충'));assert(kept&&!kept.letter);assert.equal(L.missedFollowup(w.c),null);
    assert.deepEqual(F.recipients('밀서','백제',w.sheets()).map(r=>r.label),['고구려 왕','신라 왕','당나라 황제 (이세민)','왜국 왕','연개소문 (고구려)','김춘추 (신라)','계백 (백제)','나카노오에 황자 (왜국)']);
    w.off.add('# 계백');assert(!F.recipients('밀서','백제',w.sheets()).some(r=>r.to==='계백'));
    w.extra.push({world:'u',uid:1,comment:'# 흑치상지',content:'Heukchi Sangji (흑치상지)\nBaekje | Dalsol\nMale, tall.'},{world:'u',uid:2,comment:'# 사비성',content:'백제의 도성. 강가에 있다.'});
    const after=F.recipients('밀서','백제',w.sheets()).map(r=>r.to);assert(after.includes('흑치상지')&&!after.includes('사비성'));pass('밀서 받는 대상: 활성 시트에서 바로. 새로 넣은 시트도 되고 장소 항목은 제외');
    const w3=new World('백제');w3.turn('본문');const a=w3.turn('본문',tag('국서','NEW','화친','','DIPLOMACY'));assert.equal(a.letter.kind,'국서');assert(!a.letter.from);pass('국서는 보낸 나라가 없어도 받음(보낸 이 미상)');
}
// ---- Foreign ruler's reply, debate, result ----
{
    const w=new World('백제');w.turn('본문1');const id=w.turn('본문2',tag('국서','NEW','당항성 문제','신라','DIPLOMACY')).n;
    let s=w.session(id);let q=await w.read(s,'신라국서원문');assert(q.parts.some(p=>p.name==='문서 공통 · 서식 신라 / 국서'));has(q.system,'신라');
    s=w.session(id);await w.talk(s,'open','논의하라.',[['달솔(갑)','내부논의 성을 주지 맙시다.'],['은솔(을)','내부논의 시간을 법시다.']]);
    s=w.session(id);const o={form:'국서',type:'diplomacy',to:'신라 왕',toCountry:'신라',foe:'신라',decision:'속뜻 시간을 벌고 몰래 성을 고친다.'};
    await w.ask('edict',s,{country:'백제',body:'보낼국서본문'},{order:o,input:o.decision});const doc=L.append(w.c,{kind:'scene',id,mailUid:s.mail.uid,name:F.orderName(o,'백제'),country:'백제',task:'edict',language:'Korean',beats:['보낼국서본문'],order:o,full:1});
    s=w.session(id);const sim={uid:doc.n,id,kind:'parley',home:'백제',foe:'신라',rounds:[]};
    const play=async(task,input,ans)=>{w.answers.push(JSON.stringify(ans));const d=await S.play({task,sim,input,order:o,body:'보낼국서본문',context:()=>w.c,session:s,signal:new AbortController().signal,ensure(){}});const [a,b]=w.sent.at(-1);w.last={system:a.content,user:b.content,parts:Q.sent[0].parts};return d};
    const moves={공세:'a',탐색:'b',후퇴:'c'};
    sim.rounds.push(await play('parley','',{theirs:'첫말',board:{ours:'x',theirs:'y',found:''},moves}));
    order(w.last.user,'신라국서원문','내부논의');has(w.last.user,'왕의결정_상대는모름','이번 요청은 첫 반응이다');assert.equal(w.last.parts.filter(p=>/분위기/.test(p.name)).map(p=>p.name).join(),'국가별 분위기 · 백제, 신라');
    has(w.last.system,'국서를 들고 간 우리 사신과 신라 측의 교섭');no(w.last.user,'한 줄씩이다');
    for(let i=1;i<=5;i++){const d=await play('parley','밀어붙인다',{ours:'우',theirs:'상',kind:'공세',gain:'ours',board:{ours:'',theirs:'',found:''},moves,...(i===5?{result:{outcome:'압승',agreed:'성을 돌려준다',pending:'',won:'성',lost:'',after:''}}:{})});sim.rounds.push(d);if(d.result)sim.result=d.result}
    assert.equal(sim.result.outcome,'압승');assert(!P.rpPrompt(w.view).includes('압승'));
    {
        const war={...sim,kind:'battle',result:undefined,rounds:[sim.rounds[0]]},ans={ours:'우',theirs:'상',kind:'공세',gain:'ours',board:{},moves:{공세:'a'},result:{outcome:'대승',won:'강'}};
        const round=async(picked,raw=JSON.stringify(ans))=>{w.answers.push(raw);const d=await S.play({task:'battle',sim:war,input:'모두 건다',picked,order:o,body:'문서',context:()=>w.c,session:s,signal:new AbortController().signal,ensure(){}});return [d,w.sent.at(-1).map(x=>x.content).join('\n')]};
        let [d,asked]=await round('승부');assert.equal(d.move,'승부');assert.equal(d.result.outcome,'대승');has(asked,'"고른갈래":"승부"','고른갈래에 정해져 있다');
        [d,asked]=await round('');assert.equal(d.move,'공세');assert.equal(d.result,undefined);no(asked,'고른갈래');
        [d]=await round('승부',JSON.stringify({...ans,ours:'중이\uFFFD\uFFFD고'}));assert.equal(d.ours,'중이고');
        pass('누른 수 카드의 갈래는 모델이 다르게 답해도 그대로, 직접 쓴 수만 모델이 판단, 깨진 글자는 걸러 냄');
    }
    w.insert(id,doc.n,S.finished(sim));
    let m=w.main();order(m,'수신 국서 · 신라 왕 → 백제 왕','신라국서원문','내부논의','왕의 결정','속뜻 시간을','발신 국서 · 백제 왕 → 신라 왕','보낼국서본문','설전 기록','설전 결착','결과 압승','받은 상소와 보고문은','삽입된 설전과 전투');no(m.match(/<samguk_affairs>[\s\S]*?<\/samguk_affairs>/)[0],'속뜻');
    pass('국서·설전: 상대국 분위기까지 한 번씩, 승패·기록·결착이 본 RP에 순서대로, 삽입 전에는 넘어가지 않음');
    w.user('뒤');w.turn('신라가 답했다',tag('국서',id,'신라의 답','신라','DIPLOMACY'));s=w.session(id);q=await w.read(s,'신라회답원문');
    has(q.user,'보낼국서본문','신라국서원문','결과 압승','신라가 답했다');no(q.user,'내부논의','속뜻','왕의 결정');pass('타국 군주의 회답: 우리 군의와 왕의 속뜻은 보내지 않음');
    // receipt, close, reopen
    const last=w.view.pending[0].steps.at(-1).seq;s=w.session(id);await w.talk(s,'open','마무리하라.',[['달솔(갑)','마지막논의 하나.'],['은솔(을)','마지막논의 둘.']]);
    w.turn('다 반영','[SGK:SEEN|'+id+'|'+last+']\n[SGK:CASE|'+id+'|종결|-|성을 돌려받음]');
    w.insert(id,w.view.cases.get(id).stages.at(-1).uid);
    let v=w.view;assert(!v.letters.some(x=>x.id===id));assert.equal(v.cases.get(id).mail.length,2);no(w.main(),'<samguk_affairs>');has(w.main(),'신라회답원문','마지막논의 하나');
    w.turn('다시','[SGK:CASE|'+id+'|진행 중|-|신라가 다시 성을 요구함]');v=w.view;assert(v.letters.some(x=>x.id===id));s=w.session(id);
    await w.talk(s,'open','다시 논의하라.',says);has(w.last.user,'신라국서원문','내부논의','보낼국서본문','신라회답원문','다시 열린 현안');pass('종결하면 서신함에서 빠지고, 다시 열리면 처음부터의 기록을 그대로 이어 봄');
    // discard new talk only
    const n=w.view.cases.get(id).stages.length,temp=L.prepareDiscard(w.c,id,w.view.version);assert(temp);assert.equal(L.replay(temp).cases.get(id).stages.length,n-1);assert.equal(L.replay(temp).cases.get(id).mail.length,3);pass('새 군의만 폐기되고 예전 기록은 남음');
}
// ---- Speakers ----
{
    const w=new World('백제'),sheets=w.sheets();
    const try1=(speaker,o={})=>{const d=C.parseAnswer(JSON.stringify({country:'백제',due:'',messages:[{speaker,text:'a'},{speaker:'달솔(갑)',text:'b'},{speaker:'은솔(을)',text:'c'}]}),'speak',o.home||'백제',false,5,'',{sheets:o.sheets||sheets,persona:'서윤',evidence:o.evidence||'',taken:o.taken||[]});return d.dropped?'제외':d.messages[0].speaker};
    const cases=[['상좌평(갑)','제외'],['상좌평 성충','제외'],['상좌평 계백','제외'],['계백','계백'],['장군 계백','장군 계백'],['달솔 계백(갑)','달솔 계백'],['달솔 성충','달솔(병)'],['달솔(성충)','달솔(병)'],['성충','신하(병)'],['이찬 김춘추','제외'],['백제 왕','제외'],['대왕','제외'],['서윤','제외'],['달솔(병)','달솔(병)']];
    for(const [a,b] of cases)assert.equal(try1(a),b,a);
    assert.equal(try1('상좌평 계백',{evidence:'상좌평 계백이 들어왔다.'}),'상좌평 계백');
    assert.equal(try1('상좌평 계백',{evidence:'상좌평 계백이 들어왔다.',sheets:sheets.filter(p=>p.name!=='계백')}),'제외');
    const g=H.sheetsFrom(card);assert.equal(C.parseAnswer(JSON.stringify({country:'고구려',messages:[{speaker:'대대로(갑)',text:'a'},{speaker:'동부대인 연개소문',text:'b'},{speaker:'대사자(을)',text:'c'}]}),'ministers','고구려',false,4,'',{sheets:g,persona:'서윤'}).messages.map(x=>x.speaker).join(),'동부대인 연개소문,대사자(을)');
    assert.throws(()=>C.parseAnswer(JSON.stringify({country:'백제',messages:[{speaker:'상좌평(갑)',text:'a'},{speaker:'달솔(을)',text:'b'}]}),'speak','백제',false,5,'',{sheets}),/두 개보다 적/);
    assert.equal(try1('달솔(갑)'),'달솔(갑)');assert.deepEqual(H.minister('장군 계백',['계백']),{name:'장군 계백',badge:'계'});assert.deepEqual(H.minister('달솔(갑)'),{name:'달솔(갑)',badge:'갑'});
    const peeps=C.parseAnswer(JSON.stringify({messages:[{speaker:'국왕',text:'a'},{speaker:'보리 장수',text:'b'},{speaker:'아낙',text:'c'}]}),'forecast','백제',false,4,'',{sheets:[]});assert.deepEqual(peeps.messages.map(x=>x.speaker),['보리 장수','아낙']);
    pass('화자: 시트 없는 유일 관직 제외, 시트 있는 재임자만 실명, 시트 없는 실명은 익명 표시로, 군주·페르소나·타국 인물 제외');
}
// ---- Editing pieces ----
{
    const run=async pieces=>{
        const w=new World('백제');w.edit(pieces);const out={};w.turn('본문1');const id=w.turn('본문2',tag('상소','NEW','세곡')).n;let s=w.session(id);out.상소=(await w.read(s,'원문')).all;
        s=w.session(id);out.군의=(await w.talk(s,'open','논의.',says)).all;s=w.session(id);out.지속=(await w.talk(s,'debate','',says)).all;s=w.session(id);out.발언=(await w.talk(s,'speak','그러하다.',says)).all;s=w.session(id);
        const d=await w.ask('draft',s,{country:'백제',text:'세를 미루려 하오. 시험끝말.'},{input:'미룬다'});out.의견=w.last.all;out.의견답=d.text;await w.ask('open',{...s,mail:{...s.mail,royal:true,kind:'제안'}},{country:'백제',royalLine:'듣겠소.',messages:two});out.직접=w.last.all;
        await w.ask('ministers',s,{messages:says.map(([speaker,text])=>({speaker,text}))},{input:'문서',order:{form:'공표문',type:'domestic',to:''}});out.신하반응=w.last.all;
        await w.ask('forecast',s,{messages:says.map(([speaker,text])=>({speaker,text}))},{input:'방'});out.백성=w.last.all;
        out.교지=(await w.decide(s,{form:'교지',type:'domestic',to:'',toCountry:'',foe:'',decision:'결정'},'교지')).all;out.본RP=w.main(pieces);
        w.turn('뒤',tag('보고문',id,'경과'));s=w.session(id);out.보고=(await w.read(s,'보고')).all;
        const t=w.turn('뒤2',tag('밀서','NEW','비밀','계백'));out.밀서본RP=w.main(pieces);out.요청수=w.sent.length;return out;
    };
    const base=await run({}),where=(o,mark)=>Object.keys(o).filter(k=>typeof o[k]==='string'&&o[k].includes(mark)),times=(t,m)=>t.split(m).length-1;
    const edit=async(key,head='',mark='시험표시◆')=>{const text=P.defaults[key],o=await run({[key]:head?text.replace(head,head+'\n'+mark):text+'\n'+mark});assert.equal(o.요청수,base.요청수);for(const k of where(o,mark))assert.equal(times(o[k],mark),1,key+' '+k);return where(o,mark)};
    const talks=['군의','지속','발언'],voices=['군의','지속','발언','의견','직접','신하반응'];
    const uses=async(key,want,head)=>assert.deepEqual((await edit(key,head)).sort(),[...want].sort(),key);
    await uses('more',['지속']);await uses('open_letter',['군의']);await uses('motion',['의견','직접']);await uses('open_plain',[]);await uses('council',[...talks,'직접']);await uses('speakers',[...talks,'직접','신하반응']);
    await uses('reaction',['신하반응','백성']);await uses('react_ministers',['신하반응']);await uses('react_people',['백성']);
    await uses('court',voices);await uses('people',['백성']);await uses('moods',[...voices,'백성']);await uses('talk',[...voices,'백성']);await uses('common',[...voices,'백성','상소','교지','보고']);
    await uses('paper',['상소','교지','보고']);await uses('petition',['상소','보고']);await uses('edict',['교지']);await uses('guide_상소',['상소']);await uses('guide_domestic',['보고']);await uses('guide_follow',['보고']);
    await uses('form_백제',['상소'],'[상소]');await uses('form_백제',['교지'],'[교지]');await uses('form_백제',['보고'],'[내정 보고]');await uses('form_백제',[],'[국서]');await uses('form_신라',[],'[상소]');
    await uses('main_secret',['밀서본RP']);await uses('main_orders',['본RP','밀서본RP']);
    pass('문안 수정: 고친 조각은 그것을 쓰는 요청에만 한 번씩 들어감');
    // texts saved under keys of older versions
    const old=Object.fromEntries(['open','debate','speak','draft','ministers','forecast','progress','language','translation','mood_백제','sample_백제_상소'].map(k=>[k,'옛문안◆'])),o=await run(old);
    assert.deepEqual(where(o,'옛문안◆'),[]);assert.deepEqual(Object.keys(P.leftovers({...old,common:'쓰임'})),Object.keys(old));assert.equal(P.leftovers(old).sample_백제_상소,'예문 백제 / 상소');
    const kept=await run({paper:'옛 문서 공통\n{{문서 예문}}'});has(kept.상소,'옛 문서 공통');no(kept.상소,'{{','미상');has(kept.상소,P.form({},'상소',{발신국:'백제'}).text);pass('예전에 고친 글: 없어진 항목은 보관만 하고, 남은 항목은 계속 쓰며 {{문서 예문}} 자리에는 새 서식이 들어감');
    // nothing of the old wording is left in what is sent
    // The injected text keeps {{user}} for SillyTavern, which fills it in itself.
    for(const [k,text] of Object.entries(base).filter(([,t])=>typeof t==='string'))no(text,...(/본RP/.test(k)?[]:['{{']),'경들은 어떻소','이 안건을 논의해 보시오','소집');
    // the displayed combination and the real request
    for(const [task,list] of Object.entries(X.recipes)){
        const shown=P.outline(task);assert.equal(shown.length,list.length);assert(shown.every(x=>x.name&&(!x.key||x.key in P.fields)&&(x.choices||[]).every(c=>c.key in P.fields)));
    }
    assert.deepEqual(P.problems,[]);for(const key of Object.keys(P.fields))assert(key.startsWith('translate_t')||P.usedBy(key).length,key);assert.equal(Object.keys(P.stamps).length,Object.keys(P.fields).length);
    pass('설정 화면의 조합은 요청이 읽는 표와 같고, 쓰이지 않는 조각이 없음');
}
console.log('ALL PASS');

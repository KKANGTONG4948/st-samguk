import assert from 'node:assert/strict';
import { replay,append,worldPrompt,prepareInsert,commit,prepareDiscard,receive,stageInjection,getStore } from './ledger.js';
import { budget,prefs,parseAnswer,buildTask,latest } from './council.js';
import { parseTranslation,renderText } from './language.js';
import { openingLine,invitationText } from './flow.js';
{
 const statement='먼저 사흘 치를 풀고 장부는 그사이 맞추겠소.';
 const question='난 이렇게 생각하는데 경들은 어떻소?';
 assert.equal(openingLine({kind:'상소',body:'상소 원문'}),'이 안건을 논의해 보시오.');
 assert.equal(openingLine({royal:true,body:statement}),statement);
 assert.equal(invitationText(statement,'Korean'),statement+'\n'+question);
 assert.equal(invitationText(statement+question+' '+question,'한국어'),statement+'\n'+question);
 assert.equal(invitationText(question,'ko'),'');
 assert.equal(invitationText('What do you think?','English'),'What do you think?');
}
const chat=()=>({chat:[{mes:'첫 장면',send_date:'640'}],chatMetadata:{script_injects:{samguk_event_contract:{value:'on'}}},extensionSettings:{},saveMetadata:async()=>true});
const propose=(c,title)=>append(c,{kind:'proposal',country:'백제',letter:{kind:'제안',title,due:'',event:'DOMESTIC'}}).n;
const scene=(c,id,task,txt,report,related)=>append(c,{kind:'scene',id,country:'백제',task,name:task,beats:[txt,txt+' 끝'],report,related,due:'오늘'}).n;
const preview=(c,id,n)=>prepareInsert(c,id,n,replay(c).version);
const send=async(c,id,n)=>{const op=preview(c,id,n);assert.ok(op);await commit(c,op.temp)};
const post=(c,text)=>{c.chat.push({mes:text,send_date:String(c.chat.length)});return receive(c,c.chat.length-1)};
{
 const c=chat();
 c.chatMetadata.script_injects.samguk_state_contract={value:'on'};
 function read(day,month='5월'){
  c.chat[0].mes=['<state>','◆era:영류왕 23년(640년)','◆month:'+month,'◆period:'+day,'◆season:여름','◆phase:아침','◆role:상인','◆nation:고구려','◆seat:고구려 → 평양성 → 시전','◆고구려:9,7,8|6,8,7|5,4,6','◆백제:8,7,7|8,8,7|7,8,7','◆신라:6,7,8|7,6,6|8,8,8','</state>'].join('\n');
  return latest(c);
 }
 for(const d of [...Array.from({length:31},(_,i)=>(i+1)+'일'),'01일','초순','중순','하순']){
  const state=read(d);assert.equal(state.date,'영류왕 23년(640년) 5월 '+d);assert.equal(state.nation,'고구려');assert.equal(state.scores.고구려[1],7);
 }
 assert.equal(read('12일','윤5월').date,'영류왕 23년(640년) 윤5월 12일');
 const legacy=c.chat[0].mes;
 const tang='◆당나라:10,9,8|7,6,5|4,3,2',wa='◆왜국:1,2,3|4,5,6|7,8,9';
 function withRows(...rows){
  c.chat[0].mes=legacy.replace('◆nation:고구려','◆nation:왜국').replace('</state>',[...rows,'</state>'].join('\n'));
  return latest(c);
 }
 const stats=withRows(tang,wa);
 assert.equal(stats.nation,'왜국');
 assert.deepEqual(Object.keys(stats.scores),['고구려','백제','신라','당나라','왜국']);
 assert.deepEqual(stats.scores.당나라,[10,9,8,7,6,5,4,3,2]);
 assert.deepEqual(stats.scores.왜국,[1,2,3,4,5,6,7,8,9]);
 const mail={kind:'상소',at:1,title:'현안'},item={id:1,title:'현안',history:[],stages:[]};
 for(const task of ['petition','open','plans','review','domestic','war','diplomacy']){
  const prompt=buildTask({task,input:'논의하시오.',session:{item,mail,chat:c.chat,country:'왜국'},settings:prefs(c),stats,view:replay(c)});
  const row=JSON.parse(prompt.split('\n').find(l=>l.startsWith('{"국적"')));
  assert.equal(row.국적,'왜국');
  for(const [name,scores] of Object.entries(stats.scores))assert.deepEqual(Object.values(row.최신상태.scores[name]),scores);
 }
 assert.equal(withRows().scores.왜국,undefined);
 assert.equal(withRows(wa).scores.당나라,undefined);
 assert.equal(withRows(tang).scores.당나라[0],10);
 assert.equal(withRows(tang,wa.replace('1,2,3','0,,3')).scores.왜국[1],null);
 for(const bad of [[wa,tang],[tang,tang],[tang,wa.replace('1,2,3','11,2,3')]])assert.equal(withRows(...bad),null);
 withRows(tang,wa);
 delete c.chatMetadata.script_injects.samguk_state_contract;
 assert.equal(latest(c),null);
 c.chatMetadata.script_injects.samguk_state_contract={value:'on'};
 console.log('PASS five nations, all 45 scores across seven tasks, missing and invalid data, legacy and state-off');
 for(const d of ['','0일','32일','-1일','1.5일','순','15'])assert.equal(read(d),null);
}
console.log('PASS exact days, legacy periods and invalid day rejection');
// The same setting drives petitions and council requests, including legacy records.
{
 const c=chat(),saved=c.extensionSettings.samgukRoyalSettings={};
 const mail={kind:'상소',at:8,title:'원문',focus:[9]},item={id:1,title:'논의',history:[]};
 c.chat=[
  {mes:'<samguk_opening>map</samguk_opening>'},{mes:'첫 응답'},
  {is_user:true,mes:'사용자 입력'},{mes:'둘째 응답'},{is_system:true,mes:'시스템'},
  {mes:'[EVENT:COUNCIL]'},{mes:'셋째 응답'},{mes:'도착 시점\n[EVENT:DOMESTIC]'},
  {mes:'나중에 온 응답'},{mes:'마지막 응답'}
 ];
 function rows(task='petition',letter=mail){
  const prompt=buildTask({task,input:'',session:{item,mail:letter,chat:c.chat,ids:[9],country:'백제'},settings:prefs(c),stats:null,view:{}});
  return JSON.parse(prompt.split('\n').find(line=>line.startsWith('{"국적"'))).중점기록.map(x=>[x.번호,x.본문]);
 }
 assert.equal(prefs(c).focus,1);
 assert.deepEqual(rows(),[[7,'도착 시점']]);
 for(const bad of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'abc',null]){
  saved.focus=bad;assert.equal(prefs(c).focus,1);
 }
 saved.focus=3;assert.deepEqual(rows().map(x=>x[0]),[3,6,7]);
 saved.focus=2;assert.deepEqual(rows('open').map(x=>x[0]),[6,7]);
 saved.focus=7;assert.deepEqual(rows('plans').map(x=>x[0]),[1,3,6,7]);
 assert.deepEqual(rows('open',{...mail,kind:'제안'}).map(x=>x[0]),[1,3,6,7,8,9]);
 assert.deepEqual(rows('open',{...mail,at:1}),[]);
 assert.deepEqual(rows('open',{...mail,at:0}),[]);
 assert.deepEqual(rows('open',{...mail,at:10,kind:'국서'}).map(x=>x[0]),[1,3,6,7,8,9]);
}
console.log('PASS numeric reply focus, saved preferences, historical cutoffs, legacy overrides, exclusions');
assert.equal(prefs(chat()).reserve,5000);
assert.equal(prefs(chat()).maxTokens,10000);
assert.equal(prefs(chat()).waitSeconds,600);
for (const [configured,expected] of [[60,60],[150,150],[900,900],[1800,1800],[59,600],[1801,600],[null,600],[99.2,600],['0',600]]){
    const c=chat();
    c.extensionSettings.samgukRoyalSettings={waitSeconds:configured,maxTokens:30000};
    assert.equal(prefs(c).waitSeconds,expected);
    assert.equal(prefs(c).maxTokens,30000);
}
assert.equal(prefs(chat()).effort,'low');
// Only new mail is sampled. Rejecting a candidate must still commit this turn's
// acknowledgements and must not give a duplicate event a second chance.
{
    const full={상소:100,국서:100,밀서:100,교지:100};
    const settings=c=>c.extensionSettings.samgukRoyalSettings??={};
    assert.deepEqual(prefs(chat()).mailRates,full);
    const bad=chat();
    settings(bad).mailRates={상소:0,국서:101,밀서:null,교지:-1};
    assert.deepEqual(prefs(bad).mailRates,{...full,상소:0});
    const noDraw=()=>{throw Error('unnecessary draw')};
    for(const kind of Object.keys(full)){
        for(const [rate,roll,deliver] of [[0,0,false],[1,0,true],[29,.29,false],[40,.39999,true],[40,.4,false],[100,1,true]]){
            const c=chat(),msg='기록\n[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|'+kind+'|새 소식|-]';
            c.chat[0].mes=msg;
            settings(c).mailRates={[kind]:rate};
            let draws=0;
            const op=receive(c,0,undefined,()=>{draws++;return roll});
            assert.equal(draws,rate>0&&rate<100?1:0);
            assert.equal(Boolean(op.letter),deliver);
            assert.equal(replay(c).letters.length,Number(deliver));
            assert.equal(replay(c).cases.size,Number(deliver));
            assert.equal(c.chat[0].mes,msg);
            settings(c).mailRates=full;
            assert.equal(receive(structuredClone({...c,saveMetadata:null}),0,undefined,noDraw),undefined);
            c.chat[0].swipe_id=1;
            assert.equal(replay(c).cases.size,0);
            assert.equal(receive(c,0,undefined,noDraw).letter.kind,kind);
            c.chat[0].swipe_id=0;
            assert.equal(replay(c).letters.length,Number(deliver));
        }
        const c=chat();
        settings(c).mailRates={상소:0,교지:0,국서:0,밀서:0};
        const id=propose(c,'제안 안건');
        const n=scene(c,id,'open','회의');
        await send(c,id,n);
        const body='[EVENT:LETTER]\n[SGK:MAIL|NEW|'+kind+'|생략할 후보|-]\n[SGK:CASE|1|진행 중|내일|회의 진행]\n[SGK:SEEN|1|2]';
        const op=post(c,body),view=replay(c);
        assert(!op.letter);assert.equal(view.cases.size,1);
        assert.equal(view.pending.length,0);assert.equal(view.cases.get(id).due,'내일');
        assert(!worldPrompt(view).includes('생략할 후보'));
        const next=post(c,'[EVENT:LETTER]\n[SGK:MAIL|1|'+kind+'|답신|-]');
        assert.equal(next.letter.id,id);assert.equal(replay(c).letters.length,2);
    }
    const c=chat();
    settings(c).mailRates={상소:0};
    assert(!post(c,'[EVENT:WAR]').letter);
    assert.equal(post(c,'[EVENT:LETTER]\n[SGK:MAIL|NEW|국서|별도 종류|-]').letter.kind,'국서');
    assert.equal(post(c,'[EVENT:LETTER]\n[SGK:MAIL|NEW|오류|오류|-]'),undefined);
    console.log('PASS four mail rates, identity, follow-ups, CASE + SEEN, legacy and user proposals');
}
assert.equal(budget(128000,10000,5000,113000),0);
assert.throws(()=>budget(128000,10000,5000,113001),/컨텍스트를 초과/);
assert.equal(budget(128000,10000,0,118000),0);
assert.throws(()=>budget(100,90,-1,5));
for(const task of ['domestic','diplomacy','war']){
 const c=chat(),a=propose(c,'시장'),b=propose(c,'다리'),original=worldPrompt(replay(c));
 const x=scene(c,a,'open','군의 기록'),y=scene(c,a,'debate','비공개 설전');
 scene(c,a,'draft','아직 전달 전');
 const z=scene(c,a,task,'최종 장면',{phase:'종결',type:task,summary:'완료',due:'내일'},[{id:b,phase:'진행 중',due:'다음 달',summary:'연관'}]);
 assert.equal(worldPrompt(replay(c)),original);
 assert.equal(replay(c).cases.get(b).due,'');
 const dry=preview(c,a,x);
 assert.equal(dry.finish,false);assert.equal(dry.view.pending[0].steps.length,2);
 assert(!worldPrompt(dry.view).includes('비공개'));
 const save=c.saveMetadata;c.saveMetadata=async()=>{throw Error('disconnect')};
 await assert.rejects(()=>commit(c,dry.temp));assert.equal(worldPrompt(replay(c)),original);
 c.saveMetadata=save;await send(c,a,x);
 assert(!preview(c,a,x));assert(!prepareDiscard(c,a,replay(c).version));
 assert.equal(replay(structuredClone({chat:c.chat,chatMetadata:c.chatMetadata})).cases.get(a).stages.length,4);
 post(c,'[SGK:SEEN|1|1]');assert.equal(replay(c).pending[0].steps.length,1);
 await send(c,a,y);assert.deepEqual(replay(c).pending[0].steps.map(s=>s.seq),[2,3,4]);
 await send(c,a,z);let v=replay(c);
 assert.equal(v.cases.get(b).due,'다음 달');
 assert.equal(v.cases.get(a).history.length,0);assert.deepEqual(v.letters.map(m=>m.id),[b]);
 assert.equal(v.pending[0].steps.length,7);
 assert(stageInjection(c,'hide',v.pending[0]));assert.equal(replay(c).pending.length,0);
 assert(stageInjection(c,'restore',[...replay(c).trash.values()][0]));
 assert(post(c,'[SGK:CASE|1|종결|-|최종 반영]\n[SGK:SEEN|1|8]'));assert.equal(replay(c).pending.length,0);
 c.chat.at(-1).swipe_id=1;assert.equal(replay(c).pending.length,1);
 c.chat.at(-1).swipe_id=0;assert.equal(replay(c).pending.length,0);
}
{
 const c=chat(),a=propose(c,'제안'),before=worldPrompt(replay(c));
 scene(c,a,'open','삭제할 논의');await commit(c,prepareDiscard(c,a,replay(c).version));
 assert.equal(worldPrompt(replay(c)),before);assert(!JSON.stringify(getStore(c)).includes('삭제할 논의'));
 assert.equal(replay(c).cases.get(a).stages.length,0);
 const stale=scene(c,a,'debate','발언');const draft=preview(c,a,stale);
 propose(c,'다른 현안');await assert.rejects(()=>commit(c,draft.temp));assert.equal(replay(c).pending.length,0);
}
assert.deepEqual(parseTranslation('{"body":"가"}',{body:'A'}),{body:'가'});
assert.throws(()=>parseTranslation('{}',{body:'A'}));
assert.equal(renderText('A','가','both'),'A\n\n가');
assert.equal(renderText('A','가','source'),'A');
assert.throws(()=>parseAnswer('{"country":"신라","text":"발언"}','draft','백제'));
console.log('PASS manual insert/skip, deadlines, discard, model receipts, retries, swipes, token boundary, translation');

{
 const c=chat();c.chatMetadata.script_injects.samguk_event_contract.value='on';
 const id=propose(c,'최초의 대여 제안');
 const h=scene(c,id,'draft','관인을 찍는다');
 await send(c,id,h);
 post(c,'장면\n[EVENT:DOMESTIC]\n[SGK:MAIL|1|상소|시장 후속|다음 장날]\n[SGK:CASE|1|결과 대기|다음 장날|관인 시행 후 판매자 거부]\n[SGK:SEEN|1|2]');
 post(c,'이후 변화\n[SGK:CASE|1|진행 중|다음 달|새로 합의]');
 const v=replay(c),item=v.cases.get(1),mail=item.mail.at(-1);
 const prompt=buildTask({task:'petition',input:'',session:{item,mail,chat:c.chat,ids:[1],country:'백제'},settings:prefs(c),stats:null,view:v});
 assert(prompt.includes('관인 시행 후 판매자 거부'));
 assert(!prompt.includes('최초의 대여 제안'));assert(!prompt.includes('새로 합의'));
 assert.equal(mail.context.due,'다음 장날');assert.equal(item.due,'다음 달');
 assert.equal(v.pending.length,0);
 console.log('PASS follow-up keeps CASE facts at delivery, no stale proposal or future updates');
}

{
 const c=chat(),id=propose(c,'구휼');
 const report=scene(c,id,'domestic','구휼을 마쳤다',{type:'domestic',phase:'종결',summary:'배급 완료'});
 await send(c,id,report);
 post(c,'[SGK:CASE|1|결과 대기|사흘|수령증 미도착]\n[SGK:SEEN|1|1]');
 assert(worldPrompt(replay(c)).includes('수령증 미도착'));
 post(c,'[EVENT:LETTER]\n[SGK:MAIL|1|상소|수령증 재확인|사흘]');
 assert.equal(replay(c).pending[0].steps[0].seq,2);
 assert.equal(replay(c).letters.length,1);
 assert.equal(replay(c).cases.get(id).stages.length,0);
 const next=scene(c,id,'debate','다음 논의');
 await send(c,id,next);assert.deepEqual(replay(c).pending[0].steps.map(t=>t.seq),[2,3,4]);
 console.log('PASS follow-up with outstanding partial receipt and newly opened stages');
}

// RP progress can arrive one or many turns before its matching acknowledgement.
for(const phase of ['결정 대기','종결']){
 const c=chat(),id=propose(c,'구휼');
 const n=scene(c,id,'domestic','장부 확인',{type:'domestic',phase,summary:'발송 전',due:'오늘'});
 await send(c,id,n);
 post(c,'[SGK:CASE|1|결과 대기|내일|관곡 발송 후 수령증 대기]');
 post(c,'[SGK:SEEN|1|1]');
 post(c,'[SGK:SEEN|1|2]');
 const v=replay(c),a=v.cases.get(id);
 assert.equal(v.letters.length,1);
 assert.equal(v.pending.length,0);
 for(const record of [a,a.world]){
   assert.deepEqual([record.phase,record.summary,record.due],['결과 대기','관곡 발송 후 수령증 대기','내일']);
 }
 assert(!worldPrompt(v).includes('발송 전'));
 const follow=scene(c,id,'open','다음 군의');
 await send(c,id,follow);
 assert.deepEqual(replay(c).pending[0].steps.map(s=>s.seq),[3,4]);
 post(c,'[SGK:CASE|1|종결|-|확인 완료]');
 assert.equal(replay(c).pending.length,1);
 post(c,'[SGK:SEEN|1|4]');
 assert.equal(replay(c).letters.length,0);
 assert.equal(replay(c).cases.get(id).stages.length,0);
 c.chat.at(-1).swipe_id=1;
 assert.equal(replay(c).pending[0].steps.length,2);
}
console.log('PASS delayed confirmation keeps current RP, reopen, close, swipe');
{
 const c=chat(),id=propose(c,'수령 확인'),x=scene(c,id,'domestic','삭제할 경과',{type:'domestic',phase:'종결',summary:'보류'});
 await send(c,id,x);
 assert(stageInjection(c,'hide',replay(c).pending[0]));
 const ref=[...replay(c).trash.values()][0];
 assert(stageInjection(c,'purge',ref));
 assert(!stageInjection(c,'restore',ref));
 assert(!JSON.stringify(getStore(c)).includes('삭제할 경과'));
 assert(!worldPrompt(replay(c)));
}
{
 const prose=Array.from({length:7},()=> '가'.repeat(3000)).join('\n\n');
 const got=parseAnswer('{"country":"백제"}\n[장면]\n'+prose+'\n[/장면]','open','백제',false);
 assert.equal(got.beats.join('\n\n'),prose);
 assert.equal(parseAnswer(JSON.stringify({country:'백제',beats:[prose]}),'open','백제',false).beats[0],prose);
 assert.throws(()=>parseAnswer('{"country":"백제"}\n[장면]\n'+prose,'open','백제',false));
}
console.log('PASS purge retired text, long responses and truncated prose rejection');
{
 const c=chat(),id=propose(c,'저장 확인'),x=scene(c,id,'open','문장 } { " 따옴표');
 const before=JSON.stringify(c.chatMetadata),oldFetch=globalThis.fetch;
 Object.assign(c,{characterId:0,characters:[{avatar:'test.png'}],getCurrentChatId:()=> 'chat',getRequestHeaders:()=>({}),saveMetadata:async()=>{}});
 try{
   // A swallowed save error resolves to undefined just like a successful save in 1.19.1.
   globalThis.fetch=async()=>new Response('[{"chat_metadata":'+before+'}]');
   await assert.rejects(()=>send(c,id,x),/저장/);
   assert.equal(replay(c).pending.length,0);
   assert.equal(JSON.stringify(c.chatMetadata),before);
   globalThis.fetch=async()=>{
     assert.equal(replay(c).pending.length,0);
     const bytes=new TextEncoder().encode(JSON.stringify([{chat_metadata:c.chatMetadata},{mes:'ignore'}]));
     return new Response(new ReadableStream({start(out){
       for(let n=0;n<bytes.length;n+=5)out.enqueue(bytes.slice(n,n+5));
       out.close();
     }}));
   };
   await send(c,id,x);assert(!preview(c,id,x));assert.equal(replay(c).pending[0].steps.length,2);
 }finally{globalThis.fetch=oldFetch}
}
console.log('PASS save readback rollback and retry with split UTF-8 header');

import {category,describe,thread,linesOf,suggestion,mailTitle} from './flow.js';
{
 const c=chat(),motion='올해 세를 어찌하면 좋겠는가?',directive='먼저 장부를 살피라.';
 const first=append(c,{kind:'proposal',country:'백제',letter:{kind:'제안',title:'징수',royal:true,type:'domestic',body:motion,due:'',event:'DOMESTIC'}});
 let v=replay(c),m=v.letters[0],a=v.cases.get(first.n);
 assert.equal(worldPrompt(v),'');assert.equal(mailTitle(m),'왕명');
 assert(describe(a,m).solo);
 const text=JSON.stringify({country:'백제',messages:[{speaker:'진모',text:'사흘만 미루시지요.'},{speaker:'해수',text:'장부가 먼저요.'}]});
 const data=parseAnswer(text,'open','백제',false);
 assert.throws(()=>parseAnswer(text.replace('진모','백제 왕'),'debate','백제',false));
 assert.throws(()=>parseAnswer(text.replace('해수','[SGK:CASE|1]'),'speak','백제',false));
 assert.throws(()=>parseAnswer(text.slice(0,-3),'speak','백제',false));
 const opening=append(c,{kind:'scene',name:'군의',id:a.id,mailUid:m.uid,country:'백제',task:'open',
    royalLine:motion,speakers:['백제 왕','진모','해수'],beats:['백제 왕이 말했다. “'+motion+'”',...data.beats]});
 const report=append(c,{kind:'scene',name:'내정 집행',id:a.id,mailUid:m.uid,task:'domestic',country:'백제',
    royalLine:directive,notice:'고을의 명부를 다시 살핀다.',beats:['백제 왕이 말했다. “'+directive+'”','장부를 대조했다.'],
    report:{type:'domestic',phase:'결과 대기',summary:'대조 중',due:'내일'}});
 append(c,{kind:'forecast',id:a.id,uid:report.n,messages:[{speaker:'길동',text:'예상 반응 전용 문장'}]});
 v=replay(c);m=v.letters[0];a=v.cases.get(first.n);
 assert.equal(worldPrompt(v),'');assert(describe(a,m).awaiting);assert(describe(a,m).locked);
 assert.equal(linesOf(a.stages[0])[1].text,'사흘만 미루시지요.');
 assert(!JSON.stringify(a.history).includes('예상 반응 전용'));
 const isolated=buildTask({task:'forecast',input:report.notice,session:{country:'백제',mail:m,item:a,chat:c.chat},settings:prefs(c),view:v});
 assert(isolated.includes(report.notice)&&!isolated.includes(motion)&&!isolated.includes(directive));
 await send(c,a.id,opening.n);
 assert(worldPrompt(replay(c)).includes(motion));assert(!worldPrompt(replay(c)).includes(directive));
 await send(c,a.id,report.n);
 const final=worldPrompt(replay(c));assert(final.includes(directive)&&!final.includes('예상 반응 전용'));
 assert.equal(preview(c,a.id,report.n),null);
 post(c,'[EVENT:LETTER]\n[SGK:MAIL|'+a.id+'|상소|누락된 집|내일]');
 v=replay(c);m=v.letters.at(-1);a=v.cases.get(a.id);
 assert.equal(mailTitle(m),'내정 보고');assert(m.previous.includes(directive));
 assert.equal(thread(a,m).length,0);assert(describe(a,m).solo&&!describe(a,m).locked);
 assert.equal(thread(a,a.mail[0]).length,2);
 const draft=suggestion('내가 쓴 말',null,'첫 의견');assert.equal(suggestion(draft.value,draft,'다른 의견').value,'내가 쓴 말\n다른 의견');
 console.log('PASS royal motion, separate threads, receipt boundaries, forecast isolation, private draft');
}
for(const [event,kind] of [['WAR','전황 보고'],['DIPLOMACY','외교 보고']]){
 const c=chat(),type=event==='WAR'?'war':'diplomacy';
 const first=post(c,'[EVENT:'+event+']\n[SGK:MAIL|NEW|밀서|첫 보고|내일]');
 const id=first.n;
 assert.equal(category(replay(c).letters[0]),type);
 const n=scene(c,id,type,'명령',{type,phase:'진행 중',summary:'시작',due:'다음 달'});
 await send(c,id,n);post(c,'[EVENT:LETTER]\n[SGK:MAIL|'+id+'|상소|후속|내일]');
 const v=replay(c),m=v.letters.at(-1);
 assert.equal(mailTitle(m),kind);assert.equal(category(m),type);assert(!describe(v.cases.get(id),m).solo);
 assert.equal(parseAnswer(JSON.stringify({country:'백제',phase:'진행 중',summary:'시작',beats:['경과'],notice:'방'}),type,'백제').notice,'');
}
console.log('PASS non-domestic orders, no public notice, correct follow-up routes');

import {defaults,rpPrompt} from './prompts.js';
const nextMail=(event='DOMESTIC',kind='상소',due='내일')=>
    '[EVENT:'+event+']\n[SGK:MAIL|1|'+kind+'|새 판단 요청|'+due+']';
async function executed(type='domestic',phase='결과 대기',royal=false){
    const c=chat();
    const id=royal?append(c,{kind:'proposal',country:'백제',letter:{kind:'제안',title:'안건',body:'아뢰라',royal:true,type,event:type.toUpperCase()}}).n:
        post(c,'[EVENT:'+type.toUpperCase()+']\n[SGK:MAIL|NEW|상소|이전 안건|오늘]').n;
    const n=scene(c,id,type,'왕명 원문',{type,phase,summary:'기존 결정',due:'이전 기한'});
    await send(c,id,n);
    return c;
}
// The next decision can precede a partial, late, or missing receipt of the old order.
for(const royal of [false,true])for(const seen of [0,1,2]){
    const c=await executed('domestic','종결',royal);
    post(c,nextMail()+(seen?'\n[SGK:SEEN|1|'+seen+']':''));
    const check=()=>{
        const v=replay(c),a=v.cases.get(1),m=v.letters.at(-1);
        assert.equal(m.followType,'domestic');assert.equal(m.context.phase,'결정 대기');
        assert.equal(a.phase,'결정 대기');assert.equal(a.world.phase,a.phase);
        assert.equal(a.world.title,m.title);assert.equal(a.due,'내일');
        assert(!describe(a,m).locked);assert.equal(a.through,2);
        assert.equal(v.letters.length,1);assert.equal(thread(a,m).length,0);
        return v.pending[0]?.steps.length||0;
    };
    assert.equal(check(),2-seen);
    c.chat.at(-1).swipe_id=1;assert.equal(replay(c).letters.length,0);
    delete c.chat.at(-1).swipe_id;assert.equal(check(),2-seen);
    if(seen<2){post(c,'[SGK:SEEN|1|2]');assert.equal(check(),0)}
}
{
    const c=await executed('domestic','종결');
    post(c,nextMail()+'\n[SGK:CASE|1|종결|-|최종 확인]');
    const v=replay(c),a=v.cases.get(1);
    assert.equal(a.phase,'종결');assert(describe(a,a.mail.at(-1)).locked);
    assert.equal(v.pending[0].steps.length,2);
}
console.log('PASS closed order reopens without CASE or SEEN, partial and late receipts, explicit closure');

const domains={domestic:'내정 보고',diplomacy:'외교 보고',war:'전황 보고'};
for(const from of Object.keys(domains))for(const to of Object.keys(domains)){
    for(const seen of [false,true]){
        const c=await executed(from);
        post(c,nextMail(to.toUpperCase(),to==='diplomacy'?'국서':'상소')+(seen?'\n[SGK:SEEN|1|2]':''));
        const v=replay(c),a=v.cases.get(1),m=v.letters.at(-1);
        assert.equal(category(m),to);assert.equal(m.type,to);assert.equal(mailTitle(m),domains[to]);
        assert.equal(category(a.mail[0]),from);assert.equal(describe(a,m).solo,to==='domestic');
        assert.equal(m.previous,'왕명 원문');assert.equal(a.stages[0].task,from);
    }
}
console.log('PASS all nine follow-up route pairs with and without SEEN, previous order intact');

{
    const c=chat();
    post(c,'[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|상소|조사|내일]');
    append(c,{kind:'read',uid:1,id:1,data:{body:'기한 원문',due:'내일',country:'백제'}});
    post(c,'[SGK:CASE|1|진행 중|다음 달|연장]');
    let a=replay(c).cases.get(1);
    assert.equal(describe(a,a.mail[0]).due,'다음 달');assert.equal(a.world.due,'다음 달');
    post(c,nextMail('DOMESTIC','상소','잘못된 기한')+'\n[SGK:CASE|1|진행 중|모레|추가 질의]');
    a=replay(c).cases.get(1);
    assert.equal(describe(a,a.mail[0]).due,'내일');assert.equal(a.mail.at(-1).due,'모레');
    assert.equal(a.mail.at(-1).context.due,'모레');assert.equal(a.world.due,'모레');
    post(c,'[SGK:CASE|1|결정 대기|사흘 뒤|다시 연장]');
    post(c,'[SGK:CASE|1|결정 대기|-|기한 유지]');
    a=replay(c).cases.get(1);
    assert.equal(describe(a,a.mail.at(-1)).due,'사흘 뒤');assert.equal(a.mail.at(-1).context.due,'모레');
    assert(worldPrompt(replay(c)).includes('기한 사흘 뒤'));
}
console.log('PASS current deadline for latest mail, historical dates, CASE precedence and dash');
{
    const c=chat(),empty=replay(c);
    assert.equal(worldPrompt(empty),'');assert.equal(rpPrompt(empty),defaults.continuity);
    const id=post(c,'보리밭 피해\n[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|상소|보리밭 조사|내일]').n;
    const v=replay(c),custom={continuity:'기존 곡물명을 유지한다.',background:'장면 밖의 경과'};
    const main=rpPrompt(v,custom);
    assert(main.includes(custom.continuity)&&main.includes(custom.background)&&main.includes('보리밭 조사'));
    const prompt=buildTask({session:{item:v.cases.get(id),mail:v.letters[0],chat:c.chat,country:'백제'},
        task:'petition',input:'',settings:{...prefs(c),prompts:custom},stats:null,view:v});
    assert(prompt.includes('보리밭 피해')&&prompt.includes(custom.continuity));
}
console.log('PASS editable continuity in first RP, active RP and supporting model prompts');

import {ask,lineCounts} from './council.js';
import {sourceFields} from './language.js';
import {forecastUid} from './ledger.js';
const lines=(n,from=1,who=['수레꾼','보리 장수'])=>Array.from({length:n},(_,i)=>({speaker:who[i%who.length],text:'발언 '+(from+i)}));
{
    const base={open:5,debate:4,speak:3,forecast:4};
    assert.deepEqual(prefs(chat()).lineCounts,base);
    for(const task of Object.keys(base)){
        for(const good of [2,7,16])assert.deepEqual(lineCounts({[task]:good}),{...base,[task]:good});
        for(const bad of [0,1,17,2.5,'4','',null,NaN,Infinity])assert.deepEqual(lineCounts({[task]:bad}),base);
    }
    // Saved settings from before 0.5.6 gain only the missing values.
    const c=chat();
    c.extensionSettings.samgukRoyalSettings={maxTokens:20000,focus:3,mailRates:{상소:40}};
    assert.deepEqual(prefs(c).lineCounts,base);
    assert.deepEqual([prefs(c).maxTokens,prefs(c).focus,prefs(c).mailRates.상소],[20000,3,40]);

    const answer=n=>JSON.stringify({country:'백제',due:'내일',messages:lines(n)});
    for(const task of Object.keys(base)){
        assert.deepEqual(parseAnswer(answer(9),task,'백제',false,4).messages,lines(4));
        assert.equal(parseAnswer(answer(20),task,'백제',false,16).messages.length,16);
        assert.deepEqual(parseAnswer(answer(3),task,'백제',false,4).messages,lines(3));
        for(const n of [0,1])assert.throws(()=>parseAnswer(answer(n),task,'백제',false,4),/두 차례/);
        assert.throws(()=>parseAnswer(answer(17),task,'백제',false),/두 차례/);
    }
    assert.equal(parseAnswer(answer(9),'open','백제',false,4).beats.length,4);
    console.log('PASS four line counts, independent defaults, longer and shorter answers');
}
// The whole request path with a stand-in for SillyTavern's connection service.
function service(c,saved,reply){
    const sent=[],heard=new Set();
    c.mainApi='openai';
    c.eventTypes={GENERATE_AFTER_DATA:'after'};
    c.eventSource={on:(_,f)=>heard.add(f),removeListener:(_,f)=>heard.delete(f)};
    c.generate=async(_,{quiet_prompt})=>{for(const f of heard)f({prompt:[{role:'user',content:'CHAT_LOG'},{role:'system',content:quiet_prompt}]},true)};
    c.extensionSettings.connectionManager={selectedProfile:'main',profiles:['main','gen','tr'].map(id=>({id,mode:'cc',model:id+'-model'}))};
    c.extensionSettings.samgukRoyalSettings={profile:'gen',...saved};
    c.ConnectionManagerRequestService={validateProfile:()=>({selected:'openai'}),
        sendRequest:async(id,messages,tokens,options,params)=>{
            sent.push({id,params,text:messages.map(m=>m.content).join('\n')});
            return {content:reply(id,sent.length)};
        }};
    return sent;
}
async function council(){
    const c=chat(),id=propose(c,'장터 세금'),order='밀실 왕명 원문';
    scene(c,id,'open','밀실 군의 발언');
    const report=append(c,{kind:'scene',id,task:'domestic',name:'내정 집행',country:'백제',royalLine:order,notice:'두 고을의 징수를 사흘 미룬다.',
        beats:[order,'밀실 집행 내용'],report:{type:'domestic',phase:'결과 대기',summary:'밀실 요약',due:'내일'}}).n;
    const look=()=>{
        const v=replay(c),item=v.cases.get(id);
        return {v,item,stage:item.stages.find(h=>h.uid===report),session:{item,mail:item.mail[0],country:'백제',topic:item.title}};
    };
    const call=(task,input,talk)=>{
        const {v,session}=look();
        return ask({context:()=>c,session,task,input,view:v,talk,ensure(){},signal:new AbortController().signal});
    };
    return {c,id,report,look,call};
}
{
    const counts={open:6,debate:2,speak:9,forecast:11};
    for(const [task,n] of Object.entries(counts)){
        const {c,call}=await council(),custom='신하 대여섯이 8개씩 말한다.';
        const sent=service(c,{lineCounts:counts,prompts:{open:custom}},()=>JSON.stringify({country:'백제',messages:lines(2)}));
        const data=await call(task,'물음',[]);
        assert.equal(sent.length,1);assert.equal(sent[0].id,'gen');
        assert(sent[0].text.includes('정확히 '+n+'개'));
        assert(!/3~7개|4~8개/.test(sent[0].text));
        for(const other of Object.values(counts))if(other!==n)assert(!sent[0].text.includes('정확히 '+other+'개'));
        // A short answer is kept as it is. No copy is added and no second request is made.
        assert.deepEqual(data.messages,lines(2));
        if(task==='open')assert(sent[0].text.includes(custom)&&sent[0].text.includes('다른 지시에 적힌 개수와 다르면 이 개수를 따른다'));
    }
    const {c,look}=await council(),{v,session}=look();
    const plans=buildTask({task:'plans',input:'',session:{...session,chat:c.chat},settings:prefs(c),stats:null,view:v});
    assert(plans.includes('순으로 3개다')&&!/정확히 \d+개/.test(plans));
    console.log('PASS each request carries its own count, one request per action, three plans unchanged');
}
// Five batches of four stay in order, keep their speakers and translate separately.
{
    const {c,id,report,look,call}=await council();
    const sent=service(c,{translateTo:'English',lineCounts:{forecast:4}},(_,n)=>{
        const part=lines(4,4*n-3);
        return JSON.stringify({messages:part})+'\n[번역]\n'+JSON.stringify(Object.fromEntries(part.map((m,i)=>['line'+i,'Line '+m.text.slice(3)])));
    });
    const prior=worldPrompt(replay(c));
    for(let k=1;k<=5;k++){
        const {stage}=look(),talk=(stage.forecast||[]).flatMap(p=>p.messages);
        assert.equal(talk.length,4*(k-1));
        const data=await call('forecast',stage.notice,talk);
        const op=append(c,{kind:'forecast',id,uid:report,messages:data.messages,...(talk.length?{more:true}:{})});
        append(c,{kind:'translation',id,uid:forecastUid(op),...data.translation});
        const {text}=sent.at(-1);
        assert(text.includes('두 고을의 징수를 사흘 미룬다.')&&!text.includes('밀실')&&!text.includes('CHAT_LOG'));
        assert.equal(text.includes('앞서 예상한 대화'),k>1);
        for(let i=1;i<=4*(k-1);i++)assert(text.includes('"발언 '+i+'"'));
    }
    assert.equal(sent.length,5);
    // Read it back from the saved chat, as a reload or a second visit would.
    const saved=JSON.parse(JSON.stringify({chat:c.chat,chatMetadata:c.chatMetadata}));
    const item=replay(saved).cases.get(id),{forecast}=item.stages.find(h=>h.uid===report);
    assert.deepEqual(forecast.flatMap(p=>p.messages),lines(20));
    assert.equal(new Set(forecast.map(p=>p.uid)).size,5);
    const english=forecast.flatMap(p=>Object.values(item.translations.get(p.uid).values));
    assert.deepEqual(english,lines(20).map((_,i)=>'Line '+(i+1)));
    // Translating one batch again leaves the other four alone.
    append(c,{kind:'translation',id,uid:forecast[2].uid,target:'English',values:{line0:'A',line1:'B',line2:'C',line3:'D'}});
    const again=replay(c).cases.get(id).translations;
    assert.equal(again.get(forecast[2].uid).values.line0,'A');
    assert.equal(again.get(forecast[0].uid).values.line0,'Line 1');assert.equal(again.get(forecast[4].uid).values.line3,'Line 20');
    // Imagined talk never becomes history, another task's material or RP text.
    const after=replay(c),now=after.cases.get(id);
    assert.equal(worldPrompt(after),prior);assert(!JSON.stringify([now.history,now.steps]).includes('발언 1'));
    for(const task of ['petition','open','debate','speak','plans','review','draft','domestic'])
        assert(!buildTask({task,input:'물음',session:{...look().session,chat:c.chat},settings:prefs(c),stats:null,view:after}).includes('발언 1'));
    await send(c,id,report);
    assert(worldPrompt(replay(c)).includes('밀실 집행 내용')&&!worldPrompt(replay(c)).includes('발언 1'));
    // A swipe of the reply that followed hides only what was added after it.
    const other=await council();
    append(other.c,{kind:'forecast',id:other.id,uid:other.report,messages:lines(4)});
    other.c.chat.push({mes:'다음 장면',send_date:'641',swipe_id:0});
    append(other.c,{kind:'forecast',id:other.id,uid:other.report,messages:lines(4,5),more:true});
    const shownLines=()=>other.look().stage.forecast.flatMap(p=>p.messages).length;
    assert.equal(shownLines(),8);other.c.chat.at(-1).swipe_id=1;assert.equal(shownLines(),4);
    other.c.chat.at(-1).swipe_id=0;assert.equal(shownLines(),8);
    // Discarding the order removes its imagined talk from the saved chat as well.
    const gone=await council(),first=append(gone.c,{kind:'forecast',id:gone.id,uid:gone.report,messages:lines(4)});
    const next=append(gone.c,{kind:'forecast',id:gone.id,uid:gone.report,messages:lines(4,5),more:true});
    for(const op of [first,next])append(gone.c,{kind:'translation',id:gone.id,uid:forecastUid(op),target:'English',values:{line0:'번역된 발언'}});
    const kept=append(gone.c,{kind:'translation',id:gone.id,uid:gone.report*1000+1,target:'English',values:{title:'다른 번역'}});
    const left=JSON.stringify(prepareDiscard(gone.c,gone.id,replay(gone.c).version).chatMetadata);
    assert(!/발언 \d|번역된 발언/.test(left)&&left.includes('"n":'+kept.n));
    console.log('PASS twenty lines in five batches, translations, isolation, saved chat, swipes and discard');
}
// Talk saved by 0.5.5 opens with its translation, and 더보기 continues below it.
{
    const {c,id,report,look}=await council();
    append(c,{kind:'forecast',id,uid:report,messages:lines(6)});
    append(c,{kind:'translation',id,uid:'forecast-'+report,target:'English',values:{line0:'Old 1',line5:'Old 6'}});
    let {stage,item}=look();
    assert.deepEqual(stage.forecast,[{uid:'forecast-'+report,messages:lines(6)}]);
    const op=append(c,{kind:'forecast',id,uid:report,messages:lines(4,7),more:true});
    append(c,{kind:'translation',id,uid:forecastUid(op),target:'English',values:{line0:'New 7'}});
    ({stage,item}=look());
    assert.deepEqual(stage.forecast.flatMap(p=>p.messages),lines(10));
    assert.deepEqual(stage.forecast.map(p=>item.translations.get(p.uid).values.line0),['Old 1','New 7']);
    console.log('PASS talk saved by earlier versions keeps its order and translation');
}
// With its own profile, translation is a separate request that carries only the text.
{
    const english=part=>JSON.stringify(Object.fromEntries(Object.keys(sourceFields('forecast',{messages:part})).map(k=>[k,'EN '+k])));
    const reply=id=>id==='tr'?english(lines(4)):JSON.stringify({country:'백제',messages:lines(6)});
    for(const task of ['forecast','open']){
        const {c,call}=await council();
        const sent=service(c,{translateTo:'English',translateConn:'tr',translateModel:'fast',lineCounts:{[task]:4}},reply);
        const data=await call(task,'두 고을의 징수를 사흘 미룬다.',[]);
        assert.deepEqual(sent.map(r=>r.id),['gen','tr']);
        assert.equal(sent[0].params.model,undefined);assert.equal(sent[1].params.model,'fast');
        assert(!sent[0].text.includes('[번역]'));
        assert(sent[1].text.includes('발언 4')&&!sent[1].text.includes('발언 5')&&!/두 고을|밀실|CHAT_LOG/.test(sent[1].text));
        assert.equal(data.translation.values.line3,'EN line3');assert(!data.translationFailed);
    }
    for(const saved of [{translateConn:''},{translateConn:'tr',translateTo:''},{translateConn:'tr',translateWhen:'manual'}]){
        const {c,call}=await council();
        const sent=service(c,{translateTo:'English',...saved},id=>reply(id)+(saved.translateConn===''?'\n[번역]\n'+english(lines(6)):''));
        const data=await call('forecast','방',[]);
        assert.deepEqual(sent.map(r=>r.id),['gen']);assert.deepEqual(data.messages,lines(4));
        assert.deepEqual(Object.keys(data.translation?.values||{}),saved.translateConn===''?['line0','line1','line2','line3']:[]);
        assert.equal(sent[0].text.includes('[번역]'),saved.translateConn==='');
    }
    // A failing translation profile never loses the generated talk.
    const {c,call}=await council();
    const sent=service(c,{translateTo:'English',translateConn:'tr'},id=>{if(id==='tr')throw Error('offline');return reply(id)});
    const data=await call('forecast','방',[]);
    assert.equal(sent.length,2);assert.deepEqual(data.messages,lines(4));assert(data.translationFailed&&!data.translation);
    console.log('PASS separate translation profile, text only, same-response mode, failure keeps the original');
}


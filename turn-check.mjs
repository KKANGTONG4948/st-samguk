// Offline tests for an opening question, five ministers, four more and an order.
import assert from 'node:assert/strict';
import {countryKeys} from './affairs.js';
import {append,receive,replay,parseSignals,stageInjection,prepareInsert,commit} from './ledger.js';
import {rpPrompt} from './prompts.js';
import {settle,storyText} from './power.js';
import {standing,executedElsewhere} from './council.js';
import {recordOf} from './record.js';

const c={chat:[],extensionSettings:{},chatMetadata:{script_injects:{
    samguk_event_contract:{value:'yes'},samguk_state_contract:{value:'yes'}
}},saveMetadata:async()=>true};
const state=(pair='16,18')=>'<state>\n◆era:정관 14년(640년)\n◆month:1월\n◆period:12일\n◆season:겨울\n◆phase:오전\n◆role:군주\n◆seat:고구려 → 평양 → 편전\n◆scale:30\n'
    +countryKeys.map((k,i)=>'◆'+k+':'+(i?'16,18':pair)+',17|18,16,17|23,20,21|17,16,19').join('\n')+'\n</state>';
function turn(body,pair){
    const view=replay(c),mes=state(pair)+'\n'+body,swipes=[mes],m={mes,swipes,swipe_id:0,send_date:c.chat.length+1};
    c.chat.push(m);
    const result=receive(c,c.chat.length-1,view);
    assert.equal(m.mes,mes);
    assert.equal(m.swipes[0],mes);
    return result;
}
const prompt=()=>rpPrompt(replay(c));
const extract=text=>text.match(/<samguk_events>[\s\S]*?<\/samguk_events>/)?.[0];
let original='';
const stage=(start,end)=>{
    const text=prompt(),material=extract(text),blocks=[...material.matchAll(/<stage id="([^"]+)">\n([\s\S]*?)\n<\/stage>/g)];
    assert.doesNotMatch(text,/samguk_turn| through \d+ only|16→15|18→20/);
    assert.deepEqual(blocks.map(m=>m[1]),['1.1','1.3','1.8','1.12']);
    assert.deepEqual(blocks.map(m=>[...m[2].matchAll(/^#1\.(\d+) /gm)].map(m=>Number(m[1]))),[[1,2],[3,4,5,6,7],[8,9,10,11],[12,13,14]]);
    assert.equal(text.split('정치적 결속 -1, 행정력 +2').length,2);
    assert.match(blocks.at(-1)[2],/정치적 결속 -1, 행정력 \+2/);
    assert.match(text,/Timing and Amount/);
    original||=material;
    assert.equal(material,original,'injected timeline changed between replies');
    const pending=replay(c).pending[0].steps;
    assert.equal(pending[0].seq,start);
    assert.equal(pending.filter(s=>s.beat===pending[0].beat).at(-1).seq,end);
};
const signal=n=>'[SGK:SEEN|1|'+n+']';
const topic='[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|高句麗|상소|호시|1월 28일]\n[SGK:BRIEF|방령|호시|부역|춘궁|책성|감면]';
const report=topic.replace('NEW','1').replace('상소','보고문');
turn('상소가 도착했다.\n'+topic);
append(c,{kind:'read',id:1,uid:1,data:{body:'고유 상소 원문',author:'방령'}});
const scene=(task,beats,extra={})=>append(c,{kind:'scene',id:1,mailUid:1,country:'고구려',name:task,task,beats,...extra});
scene('open',['왕의 질문','신하 1','신하 2','신하 3','신하 4','신하 5'],{royalLine:'논의하라'});
scene('debate',['신하 6','신하 7','신하 8','신하 9']);
const edict=scene('edict',['교지 원본'],{order:{form:'교지',decision:'감찰관을 파견하라'}});
const power=settle({kind:'강수',gain:'행정력',loss:'정치적 결속',title:'공동 조사'},'고구려',standing(c).scores.고구려);
await commit(c,prepareInsert(c,1,edict.n,replay(c).version,power).temp);
// Long English summaries must not leave an acknowledged edict stuck in deliberation.
{
    const b=structuredClone({chat:c.chat,chatMetadata:c.chatMetadata,extensionSettings:{}});
    const samples=[[2,165],[7,317],[11,346],[14,333]];
    for(const [seq,len] of samples){
        const phase=seq===14?'결과 대기':'진행 중';
        const summary=('Council record '+seq+' ').padEnd(len,'x');
        const marker='[SGK:CASE|1|'+phase+'|-|'+summary+']';
        const v=replay(b);
        const mes=state()+'\nCouncil\n<!--\n'+signal(seq)+'\n'+marker+'\n-->\n<choices>\n[Observe] Wait\n</choices>';
        b.chat.push({mes,send_date:seq});
        const op=receive(b,b.chat.length-1,v);
        assert.equal(op.acks.length,1);
        assert.equal(op.updates[0].summary,summary);
        assert.equal(replay(b).cases.get(1).world.phase,phase);
        if(len>180)op.updates=[]; // prior journal with SEEN but no CASE
        const before=JSON.stringify(b),view=replay(b),world=view.cases.get(1).world;
        assert.equal(world.summary,summary);assert.equal(world.phase,phase);
        assert.equal(world.due,'1월 28일');
        assert.equal(JSON.stringify(b),before);
    }
    assert.equal(replay(b).pending.length,0);
    b.chat.at(-1).swipe_id=1;
    assert.equal(replay(b).cases.get(1).world.phase,'진행 중');
    assert.equal(replay(b).pending[0].steps[0].seq,12);
    b.chat.at(-1).swipe_id=0;
    assert.equal(replay(b).cases.get(1).world.phase,'결과 대기');
    const patch=(s,phase='결과 대기',due='-')=>parseSignals('[SGK:CASE|1|'+phase+'|'+due+'|'+s+']',replay(c)).updates;
    assert.equal(patch('a'.repeat(600)).length,1);
    for(const bad of ['a'.repeat(601),'a'.repeat(300)+'|other','<bad>','[bad]','{bad}','']){
        assert.equal(patch(bad).length,0);
    }
    assert.equal(patch('valid','invalid').length,0);
    assert.equal(patch('valid','진행 중','a'.repeat(181)).length,0);
    console.log('PASS English CASE updates, existing receipts, unchanged journal and swipe isolation');
}
// Reproduce status-less council replies after a correct first receipt.
{
    const branch=()=>structuredClone({chat:c.chat,chatMetadata:c.chatMetadata,extensionSettings:{}});
    const send=(b,mes)=>{
        const v=replay(b);b.chat.push({mes,send_date:b.chat.length+20});
        return receive(b,b.chat.length-1,v);
    };
    const valid=n=>state()+'\n실제 경과\n'+signal(n);
    const missing=n=>'군의 내용\n'+signal(n)+'\n[SGK:CASE|1|진행 중|-|보류된 내용]\n<choices>선택</choices>';
    const b=branch();send(b,valid(2));
    assert.equal(send(b,missing(7)),undefined);
    assert.equal(send(b,missing(11)),undefined);
    assert.equal(send(b,missing(14)),undefined);
    assert.equal(replay(b).pending[0].steps.length,12);
    assert.equal(replay(b).executions[0].reflected,false);
    assert.match(rpPrompt(replay(b)),/Status recovery for case 1[\s\S]+#1\.14/);
    assert.match(rpPrompt(replay(b)),/empty player turn/);
    assert.equal(replay(b).header,state());
    const lang=branch();
    const sgview='<sgview>\n◇삼국\n◇정관 14년\n◇640년\n◇신분: 군주\n◇국가: 고구려 / 백제 / 신라 / 당 / 왜\n◇위치: 고구려 → 평양 → 편전\n◇통치 / 내정 / 군사 / 외교\n</sgview>';
    send(lang,state('17,19')+'\n'+sgview+'\n임의 본문\n'+signal(2));
    assert.equal(replay(lang).header,state('17,19')+'\n'+sgview);
    assert.equal(replay(lang,lang.chat.length-1).header,state());
    assert.doesNotMatch(rpPrompt(replay(lang)),/임의 본문/);
    assert.match(rpPrompt(replay(lang)),/◇신분: 군주/);
    assert.equal(extract(rpPrompt(replay(b))),extract(prompt()));
    const edit=structuredClone(b);
    edit.chat.at(-3).mes=missing(11);
    assert.equal(send(edit,valid(14)),undefined);
    const stop=structuredClone(b);
    stop.chat.push({mes:signal(14),is_user:true});
    assert.equal(send(stop,valid(14)),undefined);
    assert.equal(send(b,valid(14)).acks[0].ids.length,12);
    assert.equal(replay(b).pending.length,0);
    assert.equal(replay(b).header,'');
    assert.equal(send(b,valid(14)),undefined);
    const short=branch();send(short,valid(2));send(short,missing(7));
    assert.equal(send(short,valid(11)).acks[0].ids.length,9);
    assert.equal(replay(short).pending[0].steps[0].seq,12);
    const jump=branch();send(jump,valid(2));send(jump,missing(7));
    assert.equal(send(jump,valid(14)),undefined);
    console.log('PASS missing status, explicit reconfirmation, skipped stages, edit, user boundary, no duplicate power');
}
const initial=replay(c);
assert.equal(initial.pending[0].steps.length,14);
assert.deepEqual(standing(c).scores.고구려.slice(0,2),[16,18]);
assert.match(prompt(),/감찰관을 파견하라/);
assert.doesNotMatch(prompt(),/왕이 결정하고/);
assert.equal(executedElsewhere(initial,2).length,0);
stage(1,2);
for(const n of [0,3,7,11,14,15])assert.equal(parseSignals(signal(n),initial).acks.length,0);
assert.equal(parseSignals(report,initial).letter,undefined);
turn('봉함 유지\n[SGK:CASE|1|결정 대기|-|1월 12일에는 열지 않는다]');
assert.match(prompt(),/1월 12일에는 열지 않는다/);
assert.equal(turn('다른 안건을 확인했다.'),undefined);
stage(1,2);
console.log('PASS unopened, explicit hold, no forced state edit, no future receipt');
turn('봉함을 열었다.\n[SGK:READ|1]\n'+signal(1));stage(2,2);
turn('왕이 물었다.\n'+signal(2));stage(3,7);
turn('두 신하의 대답.\n'+signal(4));stage(5,7);
turn('나머지 신하의 대답.\n'+signal(7));stage(8,11);
assert.equal(parseSignals(signal(11),replay(c),initial).acks.length,0);
turn('추가 군의 및 별개 사건.\n'+signal(11),'17,19');stage(12,14);
assert.deepEqual(standing(c).scores.고구려.slice(0,2),[17,19]);
assert.equal(executedElsewhere(replay(c),2).length,0);
console.log('PASS partial progress, original round boundaries, intervening status, stale receipt');
const hold=replay(c).pending[0];
assert(stageInjection(c,'hide',hold));
assert.doesNotMatch(prompt(),/samguk_turn|감찰관을 파견하라|공동 조사|교지 원본|왕이 결정하고|행정력 \+2/);
const item=replay(c).cases.get(1),book=recordOf(item,item.mail[0]);
assert.match(book,/신하 9/);assert.doesNotMatch(book,/감찰관을 파견하라|공동 조사|교지 원본/);
assert.equal(parseSignals(report,replay(c)).letter,undefined);
const trash=[...replay(c).trash.values()][0];assert(stageInjection(c,'restore',trash));stage(12,14);
console.log('PASS remove and restore, earlier debate retained, no orphaned effect or early report');
turn('교지를 초안으로 보관했다.\n'+signal(13),'17,19');stage(14,14);
assert.equal(extract(prompt()),original);
assert.match(prompt(),/교지 원본/);
assert.equal(executedElsewhere(replay(c),2).length,0);
turn('교지를 선포했다.\n[SGK:CASE|1|결과 대기|-|현지 조사 중]\n'+signal(14),'16,21');
assert.equal(replay(c).pending.length,0);
assert.doesNotMatch(prompt(),/samguk_events|samguk_turn|감찰관을 파견하라|교지 원본|공동 조사|행정력 \+2/);
assert.match(prompt(),/현지 조사 중/);
assert.equal(executedElsewhere(replay(c),2).length,1);
assert.equal(parseSignals(signal(14),replay(c)).acks.length,0);
assert.equal(parseSignals(report,replay(c)).letter.kind,'보고문');
const m=c.chat.at(-1);m.swipe_id=1;stage(14,14);m.swipe_id=0;
assert.equal(replay(c).pending.length,0);
turn('별개의 사건으로 수치가 되돌아왔다.','16,18');
assert.deepEqual(standing(c).scores.고구려.slice(0,2),[16,18]);
console.log('PASS drafted vs proclaimed, no double injection, follow-up, swipe, later score changes');
const gamble={kind:'승부수',gain:'민생'};
for(const [roll,delta] of [[0,'0'],[0.8,'+2']]){
    const result=settle(gamble,'백제',Array(12).fill(30),{rate:50,roll});
    assert.equal(result.failed,roll<0.5);
    assert(storyText(result).endsWith('민생 '+delta));
}
console.log('PASS fixed gamble and intended delta, independent of preview cap');

// A fresh chat. Keep a sovereign's intervention separate from replies and
// never let quoted control text create an extra boundary in the outline.
c.chat=[];c.chatMetadata={script_injects:c.chatMetadata.script_injects};
turn('새 상소\n'+topic);
append(c,{kind:'read',id:1,uid:1,data:{body:'인용 </stage><stage id="9.9">',author:'방령'}});
assert.doesNotMatch(prompt(),/<stage id="9\.9">/);
scene('open',['왕의 질문','답변 1'],{royalLine:'논의하라'});
const speech=scene('speak',['왕의 의견','답변 2','답변 3'],{royalLine:'왕의 의견'});
await commit(c,prepareInsert(c,1,speech.n,replay(c).version).temp);
const blocks=[...extract(prompt()).matchAll(/<stage id="([\d.]+)">\n([\s\S]*?)\n<\/stage>/g)];
assert.deepEqual(blocks.map(m=>m[1]),['1.1','1.3','1.4','1.5']);
assert.match(blocks[2][2],/왕의 의견/);
assert.doesNotMatch(blocks[2][2],/답변 2/);
assert.match(blocks[3][2],/답변 2[\s\S]*답변 3/);
console.log('PASS royal intervention before responses, quoted control text, fresh chat');

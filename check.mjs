// Offline contract checks. Run with Node 22+ from the extension directory.
import assert from 'node:assert/strict';
import {parseAnswer,prefs,isEnabled,key} from './council.js';
import {linkOf,settle,changeParts,changeText} from './power.js';
import {sourceFields,displayMailTitle} from './language.js';
import {labelKo,familyMark,factionColor,reviewBlocks,storageKey,remember,restore,forget} from './court-ui.js';

const home='고구려';
const plans=['정수','강수','승부수','응수타진'].map((kind,i)=>({
    kind,title:'방안 '+i,action:'제안 '+i,deal:'요지 '+i,fit:'적합성 '+i,basis:'근거 '+i,
    stats:['민생','재정력'],gainStat:i===3?'':'민생',lossStat:i===1?'재정력':''
}));
const parse=(data,task='plans',cast={})=>parseAnswer(JSON.stringify(data),task,home,true,0,cast);
const review={
    people:[{name:'연개소문',text:'생각과 말'}],
    qa:[1,2,3].map(i=>({q:'질문 '+i,a:'답 '+i})),
    analyses:plans.map((_,index)=>({index,how:'작동 '+index,interests:'이해',cost:'비용',failure:'위험'})).reverse()
};
const batch=parse({plans,...review},'review');
const saved=batch.plans;
assert.equal(saved.length,4);
assert.deepEqual(parse(review,'review',{plans:saved}).review,batch.review);
assert.deepEqual(batch.review.analyses.map(p=>p.id),saved.map(p=>p.id));
assert.throws(()=>parse({...review,analyses:review.analyses.slice(1)},'review',{plans:saved}));
const fields=sourceFields('review',batch);
assert.equal(fields['analysis1.how'],'작동 1');
assert.equal(fields[saved[2].id+'.title'],'방안 2');
assert.equal(parse({plans:plans.slice(2)}).plans.length,2);
assert.throws(()=>parse({plans:plans.slice(0,3)}));
assert.throws(()=>parse({plans:[plans[0],{...plans[3],gainStat:'민생'}]}));
assert.throws(()=>parse({plans:[plans[0],plans[3],{...plans[3],action:'다른 말'}]}));
assert.throws(()=>parse({plans:[{...plans[0],stats:['알 수 없음']},plans[3]]}));
const row=Array(12).fill(10);
const deltas=(i,roll)=>settle(linkOf(saved[i]),home,row,{roll}).changes.map(x=>x.applied).sort();
assert.deepEqual(deltas(0),[1]);
assert.deepEqual(deltas(1),[-1,2]);
assert.deepEqual(deltas(2,.1),[0]);
assert.deepEqual(deltas(2,.9),[2]);
assert.equal(labelKo('北部高氏'),'북부고씨');
assert.equal(labelKo('北方派'),'북방파');
assert.equal(familyMark('北部高氏','高延壽'),'高');
assert.equal(familyMark('泗沘扶餘氏（義慈系）'),'扶餘');
assert.equal(factionColor(home,'北方派','가'),factionColor(home,'북방파','나'));
const s={item:{id:1,stages:[]},mail:{uid:2,title:'안건'},country:home,plans:saved,review:batch.review,chosen:saved[1].id,trayOpen:true,trayTop:41};
const store=new Map();
globalThis.sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
s.storage=storageKey('chat',s);
remember(s);
const reopened={storage:s.storage};
restore(reopened);
for(const k of ['plans','review','chosen','trayOpen','trayTop'])assert.deepEqual(reopened[k],s[k]);
assert.notEqual(storageKey('other',s),s.storage);
s.item.stages.push({uid:3,order:{decision:'문안 수정'}});
assert.equal(storageKey('chat',s),s.storage);
s.item.stages.push({uid:4,beats:['회의 지속']});
assert.notEqual(storageKey('chat',s),s.storage);
forget(s);restore(s);
assert.equal(s.plans,undefined);
console.log('PASS — strategy cards, review, effects, translations, affiliations and cache');

// The recipient, subject and original event must agree before using display_text.
const mail={id:7,uid:7,country:'백제',event:'DOMESTIC',kind:'상소',title:'Repair the canal'};
const incoming='Story\n[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|百濟|상소|Repair the canal|Before spring]\n[SGK:BRIEF|Governor|Drought|Repair|Rain|Farms|Start now]\n<choices>\n...\n</choices>';
const translated=incoming.replace('Repair the canal','수로 보수');
const subject=(display,tr,mode='replace',m=mail)=>displayMailTitle(m,
    {mes:incoming,extra:{display_text:display}},tr,{language:'English',translateTo:'Korean',trDisplay:mode});
const stored={target:'Korean',values:{title:'수로 정비'}};
assert.equal(subject(''),'백제 상소');
assert.equal(subject(translated),'수로 보수');
assert.equal(subject(translated.replaceAll('|',' ｜ ')),'수로 보수');
assert.equal(subject(translated,stored),'수로 정비');
assert.equal(subject(translated,stored,'source'),'수로 정비');
assert.equal(subject(translated,stored,'both'),'수로 정비');
assert.equal(subject(translated,{...stored,target:'Japanese'}),'수로 보수');
assert.equal(subject('',null,'replace',{...mail,displayTitle:{language:'Korean',text:'수로 공사'}}),'수로 공사');
for(const wrong of [translated.replace('NEW','9'),translated.replace('DOMESTIC','WAR'),
    translated.replace('상소','보고문'),translated.replace('수로 보수','<b>수로</b>'),
    translated.replace('[SGK:MAIL','[SGK:MAIL|NEW|상소|중복|오늘]\n[SGK:MAIL')]){
    assert.equal(subject(wrong),'백제 상소');
}
assert.equal(subject('',null,'replace',{...mail,kind:'보고문',event:'WAR'}),'백제 전황 보고');
assert.equal(subject('',null,'replace',{...mail,kind:'보고문',event:'DIPLOMACY'}),'백제 외교 보고');
assert.equal(subject('',null,'replace',{...mail,title:'Governor의 상소',brief:{author:'알리면 안 되는 인물'}}),'백제 상소');
assert.equal(subject(translated,stored,'both',{...mail,title:'남방 방령의 상소'}),'남방 방령의 상소');
assert.equal(subject(translated,null,'replace',{...mail,kind:'제안'}),mail.title);
assert.equal(mail.title,'Repair the canal');
console.log('PASS — original and translated mail titles, display modes and unrelated signals');

const account={extensionSettings:{[key]:{profile:'model',pieces:{review:'custom'}}}};
assert.equal(isEnabled(account),true);
assert.equal(prefs(account).enabled,true);
account.extensionSettings[key]={...prefs(account),enabled:false};
assert.equal(isEnabled(account),false);
assert.equal(prefs(account).enabled,false);
assert.equal(prefs(account).profile,'model');
assert.equal(prefs(account).pieces.review,'custom');
assert.equal(isEnabled({extensionSettings:{}}),true);

const compactReview='가문과 파벌: 서부연씨. 주장과 요구: 두 가지다. 첫째, 징발을 늦출 것. 둘째, 장부를 조사할 것. 제기 시점: 보름 전. 이해관계(개인·가문·파벌 구분): 공역. 부족한 점과 협력 조건: 왕의 위임.';
const sections=reviewBlocks(compactReview);
assert.equal(sections.length,5);
assert.deepEqual(sections[1],{heading:'주장과 요구',text:'두 가지다.',items:['징발을 늦출 것.','장부를 조사할 것.']});
assert.equal(sections[3].heading,'이해관계(개인·가문·파벌 구분)');
assert.equal(sections[4].text,'왕의 위임.');
assert.deepEqual(reviewBlocks('【House】 The house.\n【Requests】\n1. One.\n2. Two.')[1],{heading:'Requests',text:'',items:['One.','Two.']});
for(const text of ['자유로운 문장.\n다음 줄.','첫째, 하나뿐이다.','1. 하나\n3. 셋','연호: 정관 14년']){
    assert.deepEqual(reviewBlocks(text),[{heading:'',text,items:[]}]);
}
const projected={stat:'행정력',before:17,after:18,delta:1,applied:1};
assert.deepEqual(changeParts(projected),['행정력 17 → 18',' (+1)']);
assert.equal(changeText({...projected,before:30,after:30,applied:0}),'행정력 30 유지 (한도에 걸려 +1 적용 안 됨)');
assert.equal(changeText({...projected,delta:2}),'행정력 17 → 18 (+1, 한도에 걸려 +2 중 +1만 적용)');
assert.equal(changeText({...projected,applied:0,delta:0}),'행정력 17 유지');
console.log('PASS — extension preference, review sections and document change labels');

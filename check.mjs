// Offline contract checks. Run with Node 22+ from the extension directory.
import assert from 'node:assert/strict';
import {parseAnswer} from './council.js';
import {linkOf,settle} from './power.js';
import {sourceFields,displayMailTitle} from './language.js';
import {labelKo,familyMark,factionColor,storageKey,remember,restore,forget} from './court-ui.js';

const home='고구려';
const plans=['정수','강수','승부수','응수타진'].map((kind,i)=>({
    kind,title:'방안 '+i,action:'제안 '+i,deal:'요지 '+i,fit:'적합성 '+i,basis:'근거 '+i,
    stats:['민생','재정력'],gainStat:i===3?'':'민생',lossStat:i===1?'재정력':''
}));
const parse=(data,task='plans',cast={})=>parseAnswer(JSON.stringify(data),task,home,true,0,'',cast);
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
const mail={id:7,uid:7,event:'DOMESTIC',kind:'상소',title:'Repair the canal'};
const incoming='Story\n[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|상소|Repair the canal|Before spring]\n<choices>\n...\n</choices>';
const translated=incoming.replace('Repair the canal','수로 보수');
const subject=(display,tr,mode='replace',m=mail)=>displayMailTitle(m,
    {mes:incoming,extra:{display_text:display}},tr,{language:'English',translateTo:'Korean',trDisplay:mode});
const stored={target:'Korean',values:{title:'수로 정비'}};
assert.equal(subject(''),mail.title);
assert.equal(subject(translated),'수로 보수');
assert.equal(subject(translated.replaceAll('|',' ｜ ')),'수로 보수');
assert.equal(subject(translated,stored),'수로 정비');
assert.equal(subject(translated,stored,'source'),mail.title);
assert.equal(subject(translated,stored,'both'),mail.title+'\n\n수로 정비');
assert.equal(subject(translated,{...stored,target:'Japanese'}),'수로 보수');
assert.equal(subject('',null,'replace',{...mail,displayTitle:{language:'Korean',text:'수로 공사'}}),'수로 공사');
for(const wrong of [translated.replace('NEW','9'),translated.replace('DOMESTIC','WAR'),
    translated.replace('상소','보고문'),translated.replace('수로 보수','<b>수로</b>'),
    translated.replace('[SGK:MAIL','[SGK:MAIL|NEW|상소|중복|오늘]\n[SGK:MAIL')]){
    assert.equal(subject(wrong),mail.title);
}
assert.equal(subject(translated,null,'replace',{...mail,kind:'제안'}),mail.title);
assert.equal(mail.title,'Repair the canal');
console.log('PASS — original and translated mail titles, display modes and unrelated signals');

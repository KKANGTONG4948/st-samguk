import assert from 'node:assert/strict';
import {receive} from './council.js';
import {sourceFields,displayDeadline,languageRule,parseItems,editableText} from './language.js';
import {HANJA} from './power.js';
import {readFileSync} from 'node:fs';
import {rpPrompt} from './prompts.js';
import {replay} from './ledger.js';
import {controlZone} from './affairs.js';

const p={translateTo:'Korean',translateWhen:'auto',trDisplay:'replace'};
const doc={body:'Use the garrison.',order:{form:'교지',decision:'Shore up the wall.',plan:{kind:'정수',title:'The wall'},
    signer:'King',issuer:'Secretariat',recipient:'Governor'}};
const translated={body:'수비병을 쓰라.',decision:'성벽을 보강하라.',planTitle:'성벽',signer:'왕',recipient:'성주'};
const result=receive('example\n[번역]\n'+JSON.stringify({...translated,kind:'other'}),p,()=>structuredClone(doc),x=>sourceFields('edict',x));
assert(result.translationFailed);
assert.deepEqual(result.translation.values,translated);
assert.equal(result.order.plan.kind,'정수');
assert.equal(result.body,doc.body);
assert.deepEqual(Object.keys(sourceFields('edict',doc)),['body','signer','issuer','recipient','decision','planTitle']);
assert.equal(editableText('original',result.translation,'decision',{...p,trDisplay:'both'}),translated.decision);
assert.equal(editableText('original',result.translation,'decision',{...p,trDisplay:'source'}),'original');
assert.equal(editableText('original',result.translation,'decision',{...p,translateTo:'English'}),'original');
assert.equal(editableText('original',null,'decision',p),'original');
assert(languageRule(p,'petition').includes('due'));
const due={target:'Korean',dueSource:'March 23',values:{due:'3월 23일'}};
assert.equal(displayDeadline({},'March 23',due,p),'3월 23일');
assert.equal(displayDeadline({},'March 24',due,p),'3월 24일');
assert.equal(displayDeadline({},'After the rain',due,p),'기한 확인 필요');
assert.equal(displayDeadline({},'March 23',due,{...p,trDisplay:'source'}),'3월 23일');
assert.equal(displayDeadline({},'March 23',due,{...p,translateTo:''}),'3월 23일');
assert.equal(displayDeadline({},'March 23',due,{...p,trDisplay:'both'}),'3월 23일');
for(const [raw,expect] of [
    ['March 23rd, 640','640년 3월 23일'],['23 Mar 640','640년 3월 23일'],['0640-03-23','0640년 3월 23일'],
    ['3月23日','3월 23일'],['사흘 뒤','사흘 뒤'],['삼월 이십일','삼월 이십일'],['-',''],['',''],
    ['March 32','기한 확인 필요'],['Before March 23 or after rain','기한 확인 필요']
])assert.equal(displayDeadline({},raw),expect);
const conditional={target:'Korean',dueSource:'After the rain',values:{due:'비가 그친 뒤'}};
assert.equal(displayDeadline({},'After the rain',conditional),'비가 그친 뒤');
assert.equal(displayDeadline({},'After the harvest',conditional),'기한 확인 필요');
assert.deepEqual(sourceFields('petition',{title:'성주의 상소',author:'Governor',due:'3월 15일',body:'English body'}),
    {body:'English body',author:'Governor'});
const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const qr=json('./companion/삼국시대-통합QR_왕명_'+json('./manifest.json').version+'.json');
const contract=qr.qrList.find(x=>x.label==='책략 규약 적용').message;
const example=controlZone(contract.match(/<!--\n\[EVENT:[\s\S]*?\n-->/)[0].replaceAll('\\|','|')).pair;
assert.equal(example.title,'남방 방령의 상소');
assert.equal(example.due,'3월 15일');
assert.equal(example.brief.author,'Southern District Governor');
assert.match(contract,/MAIL deadline in Korean/);
assert.doesNotMatch(contract,/SGK:(?:CASE|RP|READ)\b/);
const idle=rpPrompt(replay({chat:[],chatMetadata:{},extensionSettings:{}}));
assert.match(idle,/SGK:MAIL.+each title in Korean/);
assert.match(idle,/each deadline in Korean/);
console.log('PASS Korean title and deadlines, fresh QR and first-turn activation');
const items={items:[{id:null,text:'wrong'},{id:1,text:'성주'},{id:'',text:'wrong'},{id:9,text:'wrong'}]};
assert.deepEqual(parseItems(JSON.stringify(items),['issuer','recipient'],sourceFields('edict',doc)),{recipient:'성주'});
const speech={messages:[{speaker:'淵蓋蘇文',hanja:'淵',text:'Hello'},{speaker:'高惠眞',hanja:'高',text:'Goodbye'}],kept:[0,2]};
const outcome=receive('example\n[번역]\n'+JSON.stringify({line0:'안녕',line1:'생략',line2:'잘 가요',hanja:'금지'}),p,
    ()=>speech,x=>sourceFields('speak',x));
assert.deepEqual(outcome.translation.values,{line0:'안녕',line1:'잘 가요'});
assert.deepEqual(HANJA,{정수:'正',강수:'強',승부수:'勝'});
for(const [kind,symbol] of Object.entries(HANJA)){
    const fields=sourceFields('plans',{plans:[{id:'card',title:'Timber',kind,seal:symbol,action:'Send help.',gainStat:'민생',gain:1}]});
    assert.deepEqual(fields,{'card.title':'Timber','card.action':'Send help.'});
}
console.log('PASS partial replies, display modes, IDs, changed deadlines, speaker mapping and protected marks');


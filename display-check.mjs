import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {displayControls} from './mail-view.js';
import {displayParts} from './injection-view.js';

const script=JSON.parse(readFileSync(new URL('./companion/C-호출숨김.json',import.meta.url),'utf8'));
assert.equal(script.findRegex,displayControls.toString());
assert.equal(script.markdownOnly,true);
assert.equal(script.promptOnly,false);
const strip=s=>s.replace(displayControls,'');
for(const signal of [
  '<!--\n[EVENT:DOMESTIC]\n[SGK:MAIL|NEW|高句麗|상소|성주의 상소|3월 20일]\n[SGK:BRIEF|성주|파종|기한|농민|-|연기]\n-->',
  '&lt;!--\r\n[SGK:SEEN|1|2]\r\n--&gt;',
  '[event : war]\n［SGK：요지｜내용］\n[SGK:CASE|1|진행 중|3월 20일|명령 대기',
  '[SGK:RP|1]\n[SGK:READ|1]\n[이벤트:외교]',
]){
  assert.equal(strip('본문\n'+signal+'\n선택지'),'본문\n선택지');
  assert.equal(strip(signal),'');
}
for(const s of ['EVENT:WAR','[EVENT:OTHER]','그의 [EVENT:WAR] 발언','[EVENT:WAR] 인용','[SGK:UNKNOWN|a]','<!--\n<state>\n◆era:640\n</state>\n-->'])assert.equal(strip(s),s);
const cache=new Map(),history=new Map([['One.\nTwo.','하나.\n둘.']]);
const s='<stage id="3">\n#1.2 · One.\nTwo.\nThree.\n[SGK:SEEN|1|2]\n</stage>';
const plan=displayParts(s,history,cache,'Korean');
assert.deepEqual(plan.missing,['Three.']);
cache.set('Three.','셋.');
assert.equal(plan.read(),s.replace('One.\nTwo.\nThree.','하나.\n둘.\n셋.'));
console.log('PASS display grammar, untouched prose, preview cache and stage markers');

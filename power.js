// National power. A country has twelve figures from 1 to 30 in four areas, and the grade of an
// area follows its lowest figure. Everything here is arithmetic: no model has a say in the
// amounts, the draw or the grades, and nothing in this file touches a chat or a setting.
export const MEASURES=['정치적 결속','행정력','학술력','생산력','민생','재정력','전력','병참력','지휘력','신뢰도','외교망','교섭력'];
export const AREAS={통치:[0,1,2],내정:[3,4,5],군사:[6,7,8],외교:[9,10,11]};
export const KINDS=['정수','강수','승부수'];
export const HANJA={정수:'正',강수:'強',승부수:'勝'};
export const kindName=k=>HANJA[k]?k+'('+HANJA[k]+')':k;
export const plainKind=v=>KINDS.find(k=>[k,kindName(k),HANJA[k]].includes(String(v).replace(/\s/g,'').replace('（','(').replace('）',')')))||'';
export const SCALE=30;
// The line that tells a status window of this scale from the 0–10 ones written before 0.8.0.
export const MARK='◆scale:'+SCALE;
export const marked=text=>new RegExp('^[ \\t]*'+MARK+'[ \\t]*$','m').test(String(text??''));
export const clamp=n=>Math.min(SCALE,Math.max(1,n));
export const grade=lowest=>Number.isInteger(lowest)?Math.ceil(lowest/3):null;
export const areaOf=stat=>Object.keys(AREAS).find(a=>AREAS[a].includes(MEASURES.indexOf(stat)))||'';
export function areaGrade(scores,area){
    const three=AREAS[area].map(i=>scores?.[i]);
    return three.every(Number.isInteger)?grade(Math.min(...three)):null;
}
export const grades=scores=>Object.fromEntries(Object.keys(AREAS).map(area=>[area,areaGrade(scores,area)]));
// A figure of the old ten-point window on the new scale. Its k points become grade k.
export const fromTen=v=>Number.isInteger(v)?(v===0?1:v*3):v;
export const failRate=v=>Number.isInteger(v)&&v>=0&&v<=100?v:50;

// What a kind of plan does to the figure it improves and to the one it gives up.
const AMOUNT={정수:{gain:1},강수:{gain:2,loss:-1},승부수:{gain:2}};
// The part of a card that the decision carries on: its kind and its figures, never its wording.
// `card` is the card's own name: the decision, the document and the record all point at it.
export const linkOf=plan=>({card:plan.id,source:plan.action.trim(),kind:plan.kind,title:plan.title,gain:plan.gainStat,loss:plan.lossStat||'',basis:plan.basis||''});
// Why a card cannot be carried out as it is, or an empty string.
export function flaw(link){
    if(!KINDS.includes(link?.kind))return '책략의 종류를 알 수 없습니다.';
    if(!MEASURES.includes(link.gain))return '개선할 지표를 알 수 없습니다.';
    if(link.kind==='강수'){
        if(!MEASURES.includes(link.loss))return '강수가 희생할 지표를 알 수 없습니다.';
        if(link.loss===link.gain)return '강수가 같은 지표를 올리고 내리게 되어 있습니다.';
    }else if(link.loss)return link.kind+'에는 희생할 지표를 둘 수 없습니다.';
    return '';
}
const change=(stat,before,delta)=>{const after=clamp(before+delta);return {stat,before,delta,applied:after-before,after}};
// The changes a plan would make to one country's twelve figures. A strong move takes and gives at
// once. `failed` is only ever true for a gamble. Returns null where a figure is missing.
function changesOf(link,row,failed=false){
    const at=stat=>row?.[MEASURES.indexOf(stat)],need=[link.loss,link.gain].filter(Boolean);
    if(row?.length!==12||!row.every(v=>Number.isInteger(v)&&v>=1&&v<=30)||!need.every(stat=>Number.isInteger(at(stat))))return null;
    const amount=AMOUNT[link.kind],out=[];
    if(link.loss)out.push(change(link.loss,at(link.loss),amount.loss));
    out.push(change(link.gain,at(link.gain),failed?0:amount.gain));
    return out;
}
const applied=(row,changes)=>{
    const next=[...row];
    for(const c of changes){const i=MEASURES.indexOf(c.stat);if(Number.isInteger(next[i]))next[i]=clamp(next[i]+c.applied)}
    return next;
};
// Grades of the touched areas before and after.
function moved(row,changes){
    const after=applied(row,changes),out=[];
    for(const area of new Set(changes.map(c=>areaOf(c.stat))))out.push({area,before:areaGrade(row,area),after:areaGrade(after,area)});
    return out;
}
// Shown before anything is fixed. For a gamble these are the changes of a success.
export function preview(link,row){
    const reason=flaw(link);
    if(reason)return {reason};
    const changes=changesOf(link,row);
    if(!changes)return {reason:'상태창에 이 책략이 쓰는 지표의 점수가 없습니다.'};
    return {changes,grades:moved(row,changes)};
}
// Fixes the outcome once. `rate` is the chance of failure in percent as it is set at this very
// moment, `roll` one number from 0 up to but not including 1. Only a gamble reads them.
export function settle(link,nation,row,{rate=50,roll=0}={}){
    const base={v:1,scale:SCALE,nation,card:link?.card||'',kind:link?.kind||'',title:link?.title||''};
    const reason=flaw(link)||(!nation?'국적을 알 수 없습니다.':'');
    if(reason)return {...base,void:reason};
    const gamble=link.kind==='승부수',failed=gamble&&roll<rate/100;
    const changes=changesOf(link,row,failed);
    if(!changes)return {...base,void:'상태창에 이 책략이 쓰는 지표의 점수가 없습니다.'};
    return {...base,changes,...(gamble?{failRate:rate,roll,failed}:{})};
}
// One country's figures with a settled record taken in.
export const after=(row,record)=>record?.changes?applied(row,record.changes):row;
const signed=n=>(n>0?'+':n<0?'−':'±')+Math.abs(n);
// 병참력 18 → 19 (+1). At the edge of the scale the real change is said as well.
export function changeParts(c){
    const value=c.stat+' '+c.before+(c.applied?' → '+c.after:' 유지');
    const detail=c.applied?signed(c.applied)+(c.applied!==c.delta?', 한도에 걸려 '+signed(c.delta)+' 중 '+signed(c.applied)+'만 적용':''):
        c.delta?'한도에 걸려 '+signed(c.delta)+' 적용 안 됨':'';
    return [value,detail?' ('+detail+')':''];
}
export const changeText=c=>changeParts(c).join('');
export const gradeText=g=>g.before===g.after?g.area+' '+g.after+'등급 유지':g.area+' '+g.before+' → '+g.after+'등급';
// 정치적 결속 −1 · 재정력 +2, without any score. Used where no figure is known.
export const effectText=link=>flaw(link)?'':link.kind==='승부수'?'성공하면 '+link.gain+' +2 · 실패하면 변동 없음':
    [link.loss&&link.loss+' −1',link.gain+' +'+AMOUNT[link.kind].gain].filter(Boolean).join(' · ');
// The same record as a sentence for the queue of the main RP.
export function storyText(record){
    if(!record||record.void)return '';
    const plan=record.title?'책략 「'+record.title+'」 · ':'';
    return record.nation+' · '+plan+recordText(record)+(record.failed?' · 기대한 이익은 생기지 않았다.':' · 이미 적용된 수치다.');
}
// One line of a settled record, as the letter box and the main RP read it.
export function recordText(record){
    if(!record||record.void)return '';
    const head=record.kind==='승부수'?(record.failed?'승부수(勝) 실패':'승부수(勝) 성공'):kindName(record.kind);
    return head+' · '+record.changes.map(c=>c.stat+' '+(c.applied?c.before+'→'+c.after:c.before+' 유지')).join(', ');
}

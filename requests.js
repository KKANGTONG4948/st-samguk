// The last requests exactly as they were sent. Kept in memory only, gone after a reload.
const KEEP=20;
export const sent=[];
export function open(entry){
    const item={...entry,at:new Date(),state:'진행 중',answer:''};
    sent.unshift(item);sent.length=Math.min(sent.length,KEEP);
    const start=performance.now();
    return (state,answer='')=>{item.state=state;item.answer=answer;item.seconds=Math.round((performance.now()-start)/100)/10};
}
export const asText=item=>['기능: '+item.name,'모델: '+item.model,'시각: '+item.at.toLocaleString('ko-KR'),'결과: '+item.state,
    ...item.parts.map(p=>'\n===== '+(p.role==='system'?'시스템':'사용자')+' · '+p.name+' =====\n'+p.text),'\n===== 응답 =====\n'+item.answer].join('\n');

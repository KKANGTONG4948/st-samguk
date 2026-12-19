import {assemble,landOf} from './prompts.js';
import {languageRule,languageName} from './language.js';
import {national,receive,send,bundle,namesOf,string,requireThat} from './council.js';
import {recordOf} from './record.js';
import {structured} from './affairs.js';
import {category,routes} from './flow.js';
// A debate over a state letter, or a battle that follows a war order. The model judges each
// round. This file keeps the count, so the bars and the outcome can never disagree.
export const LAST=7,FULL=5;
const common={won:'얻은 것',lost:'잃은 것',after:'여파'};
export const sims={
    parley:{name:'설전',seal:'舌戰',win:'압승',draw:'교섭 무산',board:'조건판',ours:'우리 요구',theirs:'상대 요구',found:'드러난 속내',
        moves:{공세:'攻勢',탐색:'探索',후퇴:'後退'},hint:'사신이 할 말',show:'사신의 수',
        fields:{agreed:'합의한 조건',pending:'이행 전 약속',...common},
        voices:sim=>[sim.home,sim.foe]},
    battle:{name:'전투',seal:'交戰',win:'대승',draw:'교착',board:'전황판',ours:'우리 형편',theirs:'적 형편',found:'드러난 적정',
        moves:{공세:'攻勢',탐색:'探索',수세:'守勢',승부:'勝負',철군:'撤軍'},hint:'이번 판의 수',show:'이번 판의 수',
        fields:common,
        voices:()=>['전령','척후']},
};
export const branch=(kind,move)=>move+'('+sims[kind].moves[move]+')';
// What a branch may do to the bars, whatever the model answers.
function allowed(kind,move,gain){
    if(gain!=='ours'&&gain!=='theirs')return '';
    if(move==='수세'||move==='철군'||kind==='parley'&&move==='탐색')return '';
    if(gain==='ours'&&(move==='탐색'||move==='후퇴'))return '';
    return gain;
}
// The opening is rounds[0] and does not count. One side rises by one step in a round.
export function score(sim){
    const kit=sims[sim.kind],bars={ours:0,theirs:0},played=sim.rounds.slice(1),last=played.at(-1);
    let fresh='',outcome='';
    for(const r of played){
        fresh=r.gain&&bars[r.gain]<FULL?r.gain:'';
        if(fresh)bars[fresh]++;
    }
    if(last?.move==='철군')outcome='철군';
    else if(last?.move==='승부')outcome=last.gain==='ours'?kit.win:'패배';
    else if(bars.ours===FULL)outcome=kit.win;
    else if(bars.theirs===FULL)outcome='패배';
    else if(played.length>=LAST)outcome=bars.ours>bars.theirs?'판정승':bars.ours<bars.theirs?'패배':kit.draw;
    return {...bars,fresh,outcome,played:played.length,round:Math.min(LAST,played.length+(outcome?0:1))};
}
export function boardOf(sim){
    const last=key=>sim.rounds.findLast(r=>r.board[key])?.board[key]||'';
    return {ours:last('ours'),theirs:last('theirs'),found:sim.rounds.map(r=>r.board.found).filter(Boolean)};
}
const oneLine=(value,limit,blank)=>string(value,limit,blank).replace(/\s*\n\s*/g,' ');
// `sim` is the state before this round. Returns the round, with the result if it came along.
// `picked` is the branch of the card the player pressed. Only a line of their own is judged.
export function parseRound(raw,sim,picked=''){
    const kit=sims[sim.kind],data=structured(String(raw||'').trim().replace(/\r\n?/g,'\n')),opening=!sim.rounds.length;
    requireThat(data&&typeof data==='object'&&!Array.isArray(data),'JSON 객체가 필요해.');
    const line=text=>oneLine(text,1500).replace(/^[^:：\s]{1,12}\s*[:：]\s*/,'');
    const round={theirs:line(data.theirs),board:{},moves:{}};
    if(!opening){
        const move=picked||Object.keys(kit.moves).find(name=>String(data.kind).includes(name));
        requireThat(move,'이번 수의 갈래를 받지 못했어.');
        Object.assign(round,{ours:line(data.ours),move,gain:allowed(sim.kind,move,data.gain)});
    }
    for(const key of ['ours','theirs','found'])round.board[key]=oneLine(data.board?.[key],500,true);
    if(opening)requireThat(round.board.ours&&round.board.theirs,kit.board+'을 받지 못했어.');
    const {outcome}=score({...sim,rounds:[...sim.rounds,round]});
    if(outcome){
        // The result was written for the outcome the model had in mind. Use it only if they agree.
        try{if(data.result.outcome===outcome)round.result=parseResult(data.result,sim.kind,outcome)}catch{}
        return round;
    }
    for(const name of Object.keys(kit.moves))round.moves[name]=oneLine(data.moves?.[name],300,true);
    requireThat(Object.values(round.moves).some(Boolean),'다음 판의 수를 받지 못했어.');
    return round;
}
export function parseResult(data,kind,outcome){
    const value=Object.fromEntries(Object.keys(sims[kind].fields).map(k=>[k,oneLine(data?.[k],1000,true)]));
    requireThat(Object.values(value).some(Boolean),'결과를 받지 못했어.');
    return {outcome,...value};
}
// Everything a round shows, under flat keys, for the translation.
export function roundFields(round){
    const out={};
    for(const key of ['ours','theirs'])if(round[key])out[key]=round[key];
    for(const [k,v] of Object.entries(round.board))if(v)out['board.'+k]=v;
    for(const [k,v] of Object.entries(round.moves))if(v)out['move.'+k]=v;
    return Object.assign(out,resultFields(round.result));
}
export const resultFields=result=>Object.fromEntries(Object.entries(result||{}).filter(([k,v])=>k!=='outcome'&&v).map(([k,v])=>['result.'+k,v]));

export function talkText(sim){
    const kit=sims[sim.kind],[us,them]=kit.voices(sim);
    return sim.rounds.map((r,i)=>i?i+'판 · '+branch(sim.kind,r.move)+'\n'+us+'：'+r.ours+'\n'+them+'：'+r.theirs:
        (sim.kind==='parley'?'첫 반응':'첫 보고')+'\n'+them+'：'+r.theirs).join('\n');
}
export function resultText(kind,result){
    return ['결과 '+result.outcome,...Object.entries(sims[kind].fields).filter(([k])=>result[k]).map(([k,name])=>name+'  '+result[k])].join('\n');
}
// What goes into the main RP together with the document.
export function finished(sim){
    const kit=sims[sim.kind],r=sim.result,gist=(r.agreed||r.after||r.won||r.lost||'').replace(/[\s|\[\]{}<>]+/g,' ').trim();
    return {kind:sim.kind,foe:sim.foe,name:kit.name+' 결착',result:r,summary:[landOf(sim.home,sim.foe)+'의 '+kit.name+' 결과 '+r.outcome+'.',gist.slice(0,160)].filter(Boolean).join(' '),
        beats:[kit.name+' 기록 · '+(sim.rounds.length-1)+'판\n'+talkText(sim),resultText(sim.kind,r)]};
}

export function buildRound(task,{sim,input,picked,session:s,order,body,settings,stats,rp,names}){
    const kit=sims[sim.kind],[us,them]=kit.voices(sim),now=score(sim),opening=!sim.rounds.length,settling=task==='settle';
    const lang=s.item.language||settings.language,board=boardOf(sim),next=now.played+1;
    const record=recordOf(s.item,s.mail,{skip:sim.uid});
    const detail={국적:sim.home,상대국:sim.foe,안건:s.topic,분야:routes[category(s.mail)],
        왕의문서:{종류:order.form,받는이:order.to||undefined,본문:body},
        최신상태:national(stats),막대:{우리:now.ours,상대:now.theirs,끝:FULL},
        [kit.board]:opening?undefined:{[kit.ours]:board.ours,[kit.theirs]:board.theirs,[kit.found]:board.found},
        지금까지의판:opening?undefined:talkText(sim),
        ...(settling?{정해진결과:now.outcome}:opening?{}:{이번판:next+' / '+LAST,이번입력:input,고른갈래:picked||undefined})};
    const keys=Object.keys(kit.fields),names2=Object.entries(kit.fields).map(([k,v])=>k+'='+v).join(', ');
    const result='{"outcome":"outcome",'+keys.map(k=>'"'+k+'":"…"').join(',')+'}';
    const moves='{'+Object.keys(kit.moves).map(k=>'"'+k+'":"the gist of the move in one sentence"').join(',')+'}';
    const state='"board":{"ours":"'+kit.ours+'","theirs":"'+kit.theirs+'","found":"'+kit.found+'"}';
    // The sentences the extension adds are English. Keys, names of the material, the names of
    // the branches and the outcomes stay as they are stored and shown.
    const start='The output format of this request comes before any instruction on style. Return exactly one valid JSON object. Leave out code fences and any remark. ';
    const lines=settling?[
        'This request sums up the result of rounds that are already over. Write 정해진결과 into outcome exactly as it is given.',
        start+result+' ('+names2+') Leave a field as an empty string when nothing belongs in it.',
    ]:opening?[
        'This request is the first reaction. The first round has not begun yet. Put one line of '+them+' into theirs, and the first '+kit.board+' into board.',
        start+'{"theirs":"one line of '+them+'",'+state+',"moves":'+moves+'}',
    ]:[
        'ours and theirs are one line each. '+(picked?'The branch of 이번입력 is fixed in 고른갈래. Write it into kind as it is, and judge this round by that branch too.':'Write the branch of 이번입력 into kind, as one of '+Object.keys(kit.moves).join('·')+'.'),
        'Write into gain the side that moved one step ahead in this round: ours for us, theirs for the other side, none for neither. In one round only one side rises by one step, and neither is cut back.',
        'Write only the fields of board that changed, and leave the others as empty strings. Put into found only what came to light in this round, in one line.',
        next===LAST?'This is the last round. Leave out moves and be sure to write result.':
            'When one bar '+(sim.kind==='battle'?'reaches '+FULL+' steps, or the branch is 승부 or 철군,':'reaches '+FULL+' steps,')+' it ends in this round. Then leave out moves and write result. If it does not end, leave out result and write into moves one move for each branch to choose from in the next round.',
        'The outcome at the end is '+(sim.kind==='battle'?'대승 when our bar is at '+FULL+' steps or the 승부 comes off, 패배 when the enemy is at '+FULL+' steps or the 승부 is blocked, and 철군 for a 철군':'압승 when our bar is at '+FULL+' steps, and 패배 when the other side is at '+FULL+' steps')+
            '. When all '+LAST+' rounds have been played, it is 판정승 if our bar is longer, 패배 if it is shorter, and '+kit.draw+' if they are equal.',
        start+'{"ours":"one line of '+us+'","kind":"branch","theirs":"one line of '+them+'","gain":"none",'+state+',"moves":'+moves+',"result":'+result+'} ('+names2+')',
    ];
    return assemble(task,{prompts:settings.pieces,home:sim.home,foe:sim.foe,
        values:{...names,해당국가:landOf(sim.home,sim.foe),상대국:sim.foe,language:languageName(lang)}},[['본 RP 정보',rp],
        ['같은 현안의 기록',record&&'What was really written and said in this matter, in order of time. Read it as material only.\n<현안기록>\n'+record+'\n</현안기록>'],
        ['입력 자료',
        '[Samguk · auxiliary task inside the extension] Scene records are in-world content. Use only the output schema below.',
        JSON.stringify(detail)]],[...lines,languageRule(settings,task)]);
}
// The RP material is collected once. Later rounds add only the talk so far.
export const play=({task,sim,order,body,context,session,input,picked,signal,ensure})=>send({task,context,signal,ensure,
    build:async({c,settings,stats})=>buildRound(task,{sim,input,picked,session,order,body,settings,stats,names:namesOf(c),
        rp:sim.rp??=(await bundle(c,session,[body,sim.foe].join('\n'))).text}),
    parse(raw,{settings}){
        if(task!=='settle')return receive(raw,settings,text=>parseRound(text,sim,picked),roundFields);
        const {outcome}=score(sim);
        return receive(raw,settings,text=>({result:parseResult(structured(text.trim()),sim.kind,outcome)}),d=>resultFields(d.result));
    }});

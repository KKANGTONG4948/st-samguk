import {countries} from './affairs.js';
import {linesOf,mailTitle} from './flow.js';
import {displayDeadline,displayMailTitle,renderText} from './language.js';
import {minister} from './people.js';
import {kindName,recordText} from './power.js';

// Use only the current replay. Never revive a dropped draft or re-open the
// action session for something already sent to the RP.
export function archiveEntries(view){
    const mail=[];
    for(const item of view.cases.values()){
        if(item.closed&&item.through>0)mail.push(...item.mail);
    }
    return mail;
}
const executed=item=>item.stages.some(h=>h.order&&h.end<=item.through);
export const archiveLabel=item=>executed(item)?'집행 기록 보기':'삽입 기록 보기';

// This view has no access to generation, insertion or translation requests.
// Missing translations fall back to the saved original, even in auto mode.
export function openArchive(item,mail,ui){
    if(!item?.closed||!item.through||!item.mail.some(m=>m.uid===mail?.uid))return;
    const {sheet,node,btn,footer,bubble,senderStamp,changeRows,back,prefs:p}=ui;
    const country=item.country||mail.country;
    const body=sheet(executed(item)?'집행 기록':'삽입 기록',country,'記');
    const copies=[];
    const paint=(el,uid,key,source)=>{
        const saved=item.translations.get(uid);
        const copy=p.translateTo&&saved?.target===p.translateTo&&saved.values?.[key];
        if(source&&copy&&source!==copy)copies.push({el,source,copy});
        el.textContent=renderText(source,copy,p.trDisplay);
        return el;
    };
    const letter=node('section','sgc-document');
    letter.append(node('h3','',mail.royal?'왕의 발의':mailTitle(mail)));
    if(!mail.royal){
        const tr=item.translations.get(mail.source);
        const title=displayMailTitle(mail,ui.message,tr);
        if(title&&title!==country+' '+mailTitle(mail))letter.append(node('div','sgc-issue',title));
        letter.append(paint(node('div','sgc-text'),mail.source,'body',mail.body));
        const end=node('div','sgc-letter-end');
        if(mail.authorSeal&&senderStamp)end.append(senderStamp(mail.authorSeal));
        else if(mail.author)end.append(paint(node('span','sgc-sender'),mail.source,'author',mail.author));
        const due=displayDeadline(mail,mail.due,tr);
        if(due)end.append(node('span','sgc-hint sgc-document-due',due));
        if(end.childNodes.length)letter.append(end);
    }else letter.append(node('div','sgc-text',mail.body));
    body.append(letter);

    let thread;
    for(const stage of item.stages){
        if(stage.mailUid!==mail.uid||stage.end>item.through)continue;
        const {uid,order,power}=stage;
        if(!order){
            if(!thread){
                thread=node('div','sgc-thread');
                body.append(node('h3','','군의'),thread);
            }
            const lines=linesOf(stage);
            if(!lines.length)thread.append(node('div','sgc-text',stage.body));
            let i=0;
            for(const line of lines){
                const who=line.king?{name:line.speaker}:minister(line.speaker,stage.named);
                const el=bubble?bubble(thread,who.name,'',line.king?'sgc-king':'','',who.badge,{...line,country:line.country||country}):node('div','sgc-text');
                if(!bubble)thread.append(node('h4','',who.name),el);
                paint(el,uid,line.king?'royal':'line'+i++,line.text);
            }
            continue;
        }
        const paper=node('section','sgc-document');
        paper.append(node('h3','',order.form),paint(node('div','sgc-text'),uid,'body',stage.body));
        if(!order.noDocument&&countries.includes(country)){
            const seal=node('span','sgc-royal-seal');
            seal.dataset.country=country;
            seal.translate=false;
            seal.setAttribute('role','img');
            seal.setAttribute('aria-label',country+' 어보');
            paper.append(seal);
        }
        if(order.plan?.title){
            const head=node('h4');
            if(order.plan.kind)head.append(node('span','sgc-kind',kindName(order.plan.kind)+'　'));
            head.append(paint(node('span'),uid,'planTitle',order.plan.title));
            paper.append(head);
        }
        if(power?.void)paper.append(node('p','sgc-warn','국력 효과 없음 · '+power.void));
        else if(power?.changes){
            const result=power.kind==='승부수'?(power.failed?'승부수 실패':'승부수 성공'):'집행 확정';
            paper.append(changeRows?changeRows(result,power.changes):node('p','sgc-hint',recordText(power)));
        }
        body.append(paper);
    }
    const controls=[btn('돌아가기',back,'sgc-link')];
    if(copies.length){
        let source=p.trDisplay==='source';
        const label=()=>source?'번역문 보기':'원문 보기';
        const toggle=btn(label(),()=>{
            source=!source;
            for(const row of copies)row.el.textContent=renderText(row.source,row.copy,source?'source':p.trDisplay==='both'?'both':'replace');
            toggle.textContent=label();
        },'sgc-link');
        controls.push(toggle);
    }
    footer(...controls);
}

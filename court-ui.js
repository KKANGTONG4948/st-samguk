import { readName } from './hanja.js';

// Keep the original affiliations in the record. Only their presentation changes.
const terms = {
    貞觀:'정관',榮留王:'영류왕',善德女王:'선덕여왕',武王:'무왕',仁平:'인평',高陵:'고릉',杜陵:'두릉',萬年:'만년',平壤:'평양',遼東:'요동',扶餘:'부여',泗沘:'사비',淵氏:'연씨',金氏:'김씨',黑齒:'흑치',
    鬼室:'귀실',砂宅:'사택',柰祇:'내기',熊津:'웅진',禰氏:'예씨',白巖:'백암',長孫:'장손',洛陽:'낙양',
    臨淄:'임치',鉅鹿:'거록',茌平:'치평',李氏:'이씨',虞鄉:'우향',龍春:'용춘',金官:'금관',毗曇:'비담',
    蘇我:'소가',阿倍:'아베',大伴:'오토모',阿曇:'아즈미',上毛野:'가미쓰케노',葛野:'가도노',
    書直:'후미노아타이',地域動員派:'지역동원파',使行交涉派:'사행교섭파',大夫合議派:'대부합의파',
    家:'가',氏:'씨',派:'파',系:'계',緣氏:'연씨',黨:'당',閼川:'알천',王京:'왕경',淵:'연'
};
const phrases=new RegExp(Object.keys(terms).sort((a,b)=>b.length-a.length).join('|'),'gu');
export function labelKo(name=''){
    return String(name||'').normalize('NFC').replace(phrases,m=>terms[m])
        .replace(/[\u3400-\u9fff]+/gu,x=>readName(x)).replace(/（/g,'(').replace(/）/g,')').replace(/\s+/g,' ').trim();
}
const compound=['長孫','扶餘','砂宅','鬼室','黑齒','蘇我','阿倍','大伴','阿曇','上毛野','藥師','書直','司馬','諸葛','乙支','獨孤','宇文','慕容','尉遲'];
export function familyMark(house='',hanja='',speaker=''){
    const clan=String(house||'').split(/[（(]/)[0].trim();
    const name=hanja||speaker;
    const stem=clan.match(/([\u3400-\u9fff]+)氏$/u)?.[1];
    const multi=compound.find(c=>stem?.endsWith(c)||name.startsWith(c)||clan===c||clan.startsWith(c)&&/[臣連君]$/.test(clan));
    if(multi)return multi;
    if(stem)return stem.slice(-1);
    if(clan.endsWith('秦造'))return '秦';
    if(clan==='王室')return '王';
    return /^[\u3400-\u9fff]/u.test(name)?name[0]:'';
}
export function factionColor(country,faction,person){
    const key=country+':'+(labelKo(faction).replace(/\s/g,'')||person);
    let hash=0;
    for(const c of key)hash=(Math.imul(hash,31)+c.codePointAt(0))>>>0;
    return 'hsl('+(hash%360)+' 45% 32%)';
}

// The stored text and its translation keys stay intact. Older reviews ran the
// Korean headings and the enumeration into a single paragraph.
const headings=/(?:^|\s)(?:【([^【】\n]{1,60})】|((?:가문과 파벌|주장과 요구|제기 시점|이해관계|부족한 점과 협력 조건)(?:\s*[(（][^()（）\n]{1,48}[)）])?)\s*[:：])/gu;
const ordinals=['첫째','둘째','셋째','넷째','다섯째','여섯째','일곱째','여덟째','아홉째','열째'];
function section(heading,content){
    const text=content.trim(),plain={heading,text,items:[]};
    const marks=[...text.matchAll(/(?:^|\s)([가-힣]{1,2}째)[,，]|^[ \t]*(\d{1,2})[.)、][ \t]+/gmu)]
        .filter(m=>m[2]||ordinals.includes(m[1]));
    if(marks.length<2||marks.some((m,i)=>(m[2]?Number(m[2]):ordinals.indexOf(m[1])+1)!==i+1))return plain;
    const items=marks.map((m,i)=>text.slice(m.index+m[0].length,marks[i+1]?.index).trim());
    if(items.some(item=>!item))return plain;
    return {heading,text:text.slice(0,marks[0].index).trim(),items};
}
export function reviewBlocks(text){
    const parts=[];
    let at=0,title='';
    for(const m of text.matchAll(headings)){
        if(title||m.index>at)parts.push(section(title,text.slice(at,m.index)));
        title=(m[1]||m[2]).trim();at=m.index+m[0].length;
    }
    parts.push(section(title,text.slice(at)));
    return parts;
}

// Only cache private UI state in this tab. Never append unselected plans to the RP journal.
const prefix='sgc:strategy:091:';
const keys=['plans','plansTr','review','reviewTr','trayOpen','chosen','trayTop','footerTop','reviewTop'];
export function storageKey(signature,s){
    const data=JSON.stringify([signature,s.country,s.item.id,s.mail.uid,s.mail.title,s.mail.body,
        s.item.stages.filter(h=>!h.order).map(h=>[h.uid,h.beats]),s.item.language]);
    let a=5381,b=2166136261;
    for(let i=0;i<data.length;i++){const x=data.charCodeAt(i);a=(Math.imul(33,a)^x)>>>0;b=Math.imul(b^x,16777619)>>>0}
    return prefix+a.toString(36)+'-'+b.toString(36);
}
export function remember(s){
    if(!s?.storage||!s.plans)return;
    try{
        const data=Object.fromEntries(keys.map(k=>[k,s[k]]));
        const order=JSON.parse(sessionStorage.getItem(prefix)||'[]').filter(k=>typeof k==='string'&&k.startsWith(prefix)&&k!==s.storage);
        while(order.length>=16)sessionStorage.removeItem(order.shift());
        sessionStorage.setItem(s.storage,JSON.stringify(data));
        sessionStorage.setItem(prefix,JSON.stringify([...order,s.storage]));
    }catch{/* Disabled storage still allows in-window reuse. */}
}
export function restore(s){
    try{
        const data=JSON.parse(sessionStorage.getItem(s.storage)||'null');
        if(data?.plans?.length&&Array.isArray(data.plans)&&data.plans.every(p=>p.id&&p.action&&p.title&&Array.isArray(p.stats))){
            for(const k of keys)s[k]=data[k];
        }
    }catch{}
}
export function forget(s){
    if(!s)return;
    try{if(s.storage)sessionStorage.removeItem(s.storage)}catch{}
    for(const key of keys)delete s[key];
}
export function clearStrategyCache(){
    try{for(const key of Object.keys(sessionStorage))if(key.startsWith(prefix))sessionStorage.removeItem(key)}catch{}
}

import {isHanja,readsAs,readName} from './hanja.js';
// Who may appear by name. Nobody is listed here: people come from the world info that is really
// active. It speaks of them in two ways, and each gives a right of its own.
// A character sheet is an entry titled "# 이름" whose opening lines name one country, for example
// "Goguryeo | Dongbu Daein" or "General of Baekje". Only a sheet lets someone write or receive a
// secret letter and carry an office that one man holds at a time.
// A council roster has "## 나라", "[파벌]" and "이름 | 성격" lines. It says who may speak in council.
const nations={
    고구려:['고구려','Goguryeo','Koguryo','高句麗','高句丽'],
    백제:['백제','Baekje','Paekche','百濟','百济'],
    신라:['신라','Silla','新羅','新罗'],
    당나라:['당나라','당','대당','Tang','唐','大唐'],
    왜국:['왜국','왜','Wa','Yamato','倭','倭國','倭国','야마토'],
};
// Short names such as 당 or Wa count only as a word of their own.
const inText={고구려:/고구려|Goguryeo|Koguryo|高句[麗丽]/i,백제:/백제|Baekje|Paekche|百[濟济]/i,신라:/신라|Silla|新[羅罗]/i,
    당나라:/당나라|대당|(?:^|[^가-힣])당(?=$|[^가-힣]|의 |나라)|\bTang\b|唐/i,왜국:/왜국|야마토|(?:^|[^가-힣])왜(?=$|[^가-힣]|의 )|\bWa\b|\bYamato\b|倭/i};
const throne='국왕|대왕|태왕|여왕|왕|황제|천자|천황|國王|大王|女王|王|皇帝|天皇|king|queen|emperor|empress';
const plain=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').toLowerCase().replace(/[\s\-‐·・'’‘]/g,'');
// Words that mark an entry about a country or a group rather than one person.
const subject=/문화|분위기|가문|씨족|제도|지리|역사|세력|관직|풍속|설정|목록|명단|군의|용어|에셋|culture|clan|country|council|roster/i;
// Something in the text has to speak of one person. A city or a battle has no age or face.
const human=/\b(?:male|female|he|she|his|her|aged?|hair|eyes|personality|speech)\b|남성|여성|남자|여자|성별|나이|성격|말투|외모|성품/i;
function person(entry){
    const title=String(entry?.comment||'').trim(),name=title.replace(/^#+\s*/,'').replace(/\s*[(（].*$/,'').trim();
    if(!title.startsWith('#')||Array.from(name).length<2||subject.test(title)||Object.values(inText).some(r=>r.test(title)))return null;
    const content=String(entry.content||'');
    // A table of houses has a row of cells for each of them. A sheet has a line or two.
    if(seatsIn(entry).length||content.split('\n').filter(l=>l.split('|').length>3).length>4)return null;
    const head=content.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,3),opening=head.join(' | ');
    // Whoever is introduced by two countries belongs to the one named first.
    const country=Object.keys(inText).filter(n=>inText[n].test(opening)).sort((a,b)=>opening.search(inText[a])-opening.search(inText[b]));
    if(!country.length||!human.test(content))return null;
    const first=head[0].replace(/^#+\s*/,''),inside=first.match(/[(（]([^()（）]+)[)）]/)?.[1]||'';
    const aliases=inText[country[0]].test(first)?[]:[first.replace(/\s*[(（].*$/,''),...inside.split(/[,，/·]/)].map(s=>s.trim());
    const posts=head.slice(inText[country[0]].test(first)?0:1).flatMap(l=>l.split('|')).map(s=>s.trim());
    const ruler=posts.some(s=>new RegExp('^(?:(?:emperor|king|queen|empress)(?: of .{1,20})?|.{0,8}(?:'+throne+'))$','i').test(s));
    return {name,country:country[0],ruler,aliases:[...new Set(aliases)].filter(s=>Array.from(s).length>1&&s!==name),head:head.join('\n').slice(0,400)};
}
// The active sheets, from the entries SillyTavern reports. One person appears once.
export function sheetsFrom(entries){
    const found=new Map();
    for(const entry of entries||[]){const p=person(entry);if(p&&!found.has(p.name))found.set(p.name,p)}
    return [...found.values()];
}
// ---- The council roster ----
const nationsIn=text=>Object.keys(inText).filter(n=>inText[n].test(text));
// 太子 扶餘義慈, 淵蓋蘇文(연개소문) or Yeon Gaesomun (淵蓋蘇文). A title stands before the name.
function namesOf(raw){
    const text=raw.replace(/[†‡*]/g,'').trim(),inside=text.match(/[(（]([^()（）]+)[)）]/)?.[1]||'';
    return [text.replace(/\s*[(（].*$/,''),...inside.split(/[,，/·]/)].map(s=>s.trim()).filter(Boolean)
        .map(s=>/[a-z]/i.test(s)?s:s.split(/\s+/).at(-1)).filter(s=>Array.from(s).length>1);
}
function seatsIn(entry){
    const lines=String(entry?.content||'').split(/\r?\n/).map(s=>s.trim()),title=String(entry?.comment||'')+' '+(lines.find(Boolean)||'');
    const only=nationsIn(title),whole=only.length===1?only[0]:'',rows=[];
    let country=whole,faction='',factions=0;
    for(const line of lines){
        const heading=line.match(/^(#+)\s*(.+?)\s*#*$/),group=line.match(/^[\[［]([^\[\]［］]+)[\]］]$/);
        if(heading){
            const land=nationIn(heading[2].replace(/\s*[(（].*$/,''));
            if(land){country=land;faction=''}else if(heading[1].length<3){country=whole;faction=''}else faction=heading[2];
        }else if(group){faction=group[1].trim();if(/[派파]$|faction/i.test(faction))factions++}
        else{
            const row=line.match(/^(?:[-*•]\s*)?([^|｜:：<>{}◆]{2,40}?)\s*[|｜]\s*([^|｜]+)$/),names=row&&country?namesOf(row[1]):[];
            if(names.length)rows.push({country,faction,names,traits:row[2].trim()});
        }
    }
    const told=/군의|인물|명단|신하|council|roster|ministers?\b|courtiers?\b|personalit/i.test(title);
    return rows.length>1&&(factions||told)?rows:[];
}
// Everybody on the active rosters, whichever entry or entries they are written in.
export const rosterFrom=entries=>[...entries||[]].flatMap(seatsIn);
// The same man written in Chinese characters and in Hangul, or twice alike.
export function sameName(a,b){
    const x=plain(a),y=plain(b);
    if(!x||!y)return false;
    if(x===y)return true;
    const [hanja,hangul]=[...x].every(isHanja)?[[...x],[...y]]:[[...y],[...x]];
    if(hanja.length<2||hanja.length!==hangul.length||!hanja.every(isHanja)||!hangul.every(ch=>/[가-힣]/.test(ch)))return false;
    const read=hanja.map((ch,i)=>readsAs(ch,hangul[i]));
    // One character the table does not know may pass when the others agree.
    return !read.includes(false)&&read.filter(r=>r===null).length<=(hanja.length>2?1:0);
}
// The people of one country who may speak in council, each with the one name used for them
// everywhere. An active sheet of the same person gives that name and its other spellings.
export function seats(roster,sheets,country,{persona='',korean=true}={}){
    const out=[];
    for(const {names,faction,traits} of (roster||[]).filter(r=>r.country===country)){
        const sheet=sheets.find(p=>p.country===country&&[p.name,...p.aliases].some(n=>names.some(m=>sameName(m,n))));
        const hanja=names.find(n=>[...n].every(isHanja))||'',known=names.find(n=>/^[가-힣\s]+$/.test(n));
        const name=sheet?.name||(korean?known||hanja&&readName(hanja):hanja||known)||names[0];
        const all=[...new Set([name,...names,...(sheet?[sheet.name,...sheet.aliases]:[])])];
        // The king and the persona are never ministers.
        if(sheet?.ruler||persona&&all.some(n=>sameName(n,persona))||out.some(p=>p.name===name))continue;
        out.push({name,hanja,names:all,faction,traits,sheet:sheet||null});
    }
    return out;
}
function seatOf(speaker,list){
    const whole=speaker.replace(/\s*[(（][^()（）]*[)）]/g,'').trim(),words=[whole,...speaker.split(/[\s()（）·,，/]+/)].filter(Boolean);
    const exact=list.filter(p=>p.names.some(n=>words.some(w=>sameName(n,w))||[...n].every(isHanja)&&plain(speaker).includes(plain(n))));
    if(exact.length)return exact.length===1?exact[0]:null;
    // 의자 for 부여의자, 복신 for 귀실복신.
    const given=list.filter(p=>p.names.some(n=>/^[가-힣]{4,}$/.test(n)&&words.some(w=>w===n.slice(-2))));
    return given.length===1?given[0]:null;
}
const alias=(p,text)=>[p.name,...p.aliases].find(n=>plain(text).includes(plain(n)));
export const personIn=(text,sheets=[])=>sheets.find(p=>alias(p,text));
export function nationIn(text){
    const bare=plain(text).replace(new RegExp('(?:의)?(?:'+throne+'|군주|조정|사신|court)$'),'');
    return Object.keys(nations).find(n=>nations[n].some(a=>plain(a)===bare))||'';
}
export const ruler=country=>country?country+(country==='당나라'?' 황제':' 왕'):'';
// Who may write or receive a secret letter: a person with an active sheet, or a ruler.
// The home ruler is the player's side, and an envoy or an unnamed man is nobody in particular.
export function correspondent(text,sheets,home){
    const known=personIn(text,sheets),king=country=>country&&country!==home?{from:ruler(country),fromCountry:country}:null;
    if(known)return known.ruler?king(known.country):{from:known.name,fromCountry:known.country};
    if(/(?:조정|사신|관리|court|envoy)\s*$/i.test(text))return null;
    return king(nationIn(text)||(new RegExp('(?:'+throne+'|태종|고조)$','i').test(text.trim())?Object.keys(inText).find(n=>inText[n].test(text)):''));
}
export function correspondents(sheets,home){
    // A throne is addressed by its title, whether or not its holder has a sheet.
    const kings=Object.keys(nations).filter(n=>n!==home).map(n=>{
        const p=sheets.find(p=>p.ruler&&p.country===n);
        return {to:ruler(n),toCountry:n,label:ruler(n)+(p?' ('+p.name+')':'')};
    });
    const known=sheets.filter(p=>!p.ruler).map(p=>({to:p.name,toCountry:p.country,label:p.name+' ('+p.country+')'}));
    return [...kings,...known];
}
// Ministers who may speak under their own name in this request.
export const courtiers=(sheets,country,persona='')=>sheets.filter(p=>p.country===country&&!p.ruler&&!(persona&&alias(p,persona)));

// Offices only one man holds at a time. The list guards the few that are beyond dispute.
// Every other office is left to the prompt 신하 이름 표시.
const single={대대로:['대대로','Daedaero','大對盧'],대막리지:['대막리지','태대막리지','Dae Makniji','Daemakniji','大莫離支'],
    상좌평:['상좌평','Sangjwapyeong','上佐平'],상대등:['상대등','Sangdaedeung','上大等'],오오미:['오오미','오호오미','Ōomi']};
const office=text=>Object.values(single).find(list=>list.some(n=>plain(text).includes(plain(n))));
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// Does any record say that this person holds the office now? The words have to stand together.
function holds(p,titles,evidence){
    const names=[p.name,...p.aliases].map(escape).join('|'),offices=titles.map(escape).join('|');
    const near=new RegExp('(?:'+offices+')[^.。!?\\n]{0,8}(?:'+names+')|(?:'+names+')[^.。!?\\n]{0,10}(?:'+offices+')','i');
    return titles.some(t=>plain(p.head).includes(plain(t)))||near.test(evidence);
}
const stems=['갑','을','병','정','무','기','경','신','임','계'];
export const markOf=speaker=>speaker.match(/\S\s*[(（]\s*([^()（）\s]{1,12})\s*[)）]\s*$/)?.[1]||'';
// Decides who a speaker is. null: this person may not speak here as our minister.
// Where a roster is active, only the people on it speak, always under their own name. A title
// before the name stays only if the active sheet or the record bears it out.
// Without a roster a sheeted courtier keeps the name, a marked one stays as written, and anybody
// else who was given a bare name becomes 신하 with a mark.
export function casting(speaker,{sheets,home,persona='',evidence='',court=[],taken=[]}){
    if(persona&&Array.from(persona).length>1&&plain(speaker).includes(plain(persona)))return null;
    if(court.length){
        const seat=seatOf(speaker,court);
        // Whoever already spoke about this matter without a name goes on as before.
        if(!seat)return taken.includes(speaker.trim())&&stems.includes(markOf(speaker))?{speaker:speaker.trim()}:null;
        const title=speaker.replace(/\s*[(（][^()（）]*[)）]/g,'').split(/\s+/).filter(w=>!seat.names.some(n=>sameName(n,w)||plain(n).includes(plain(w)))).join(' ').trim();
        const proven=title&&seat.sheet&&holds(seat.sheet,[title,...(office(title)||[])],evidence);
        return {speaker:proven?title+' '+seat.name:seat.name,name:seat.name};
    }
    const known=personIn(speaker,sheets),post=office(speaker);
    if(known){
        if(known.country!==home||known.ruler||post&&!holds(known,post,evidence))return null;
        const bare=speaker.replace(/\s*[(（][^()（）]*[)）]\s*$/,'').trim();
        return {speaker:alias(known,bare)?bare:speaker,name:known.name};
    }
    if(post)return null;
    if(stems.includes(markOf(speaker)))return {speaker};
    // 달솔 성충 and 달솔(성충) keep the office only.
    const words=speaker.replace(/[(（][^()（）]*[)）]/g,' x').trim().split(/\s+/);
    return {speaker:'',post:words.slice(0,-1).join(' ')||'신하'};
}
// The next unused mark for a minister who came without one. A matter with more than ten
// unnamed men uses a mark again, under another office.
export function unnamed(post,taken){
    const all=[...taken],used=list=>new Set(list.map(markOf));
    const free=set=>stems.find(s=>!set.has(s));
    return post+'('+(free(used(all))||free(used(all.filter(s=>s.startsWith(post))))||stems[all.length%10])+')';
}
// How a stored speaker is shown. The record itself is never rewritten.
export function minister(speaker,named=[]){
    const mark=markOf(speaker),name=named.find(n=>speaker.includes(n));
    return {name:speaker,badge:Array.from(name||mark||speaker.trim().split(/\s+/).pop())[0]};
}

const countries=['고구려','백제','신라','당나라','왜국'];
const countryKeys=['高句麗','百濟','新羅','唐','倭'];
function countryName(v){return countries[countryKeys.indexOf(v)]||({당:'당나라',왜:'왜국'})[v]||v}
function parseState(block){
    const m=String(block||'').trim().match(/^<state>\s*([\s\S]*?)\s*<\/state>$/);
    if(!m)return null;
    const a=m[1].split(/\r?\n/),keys=['era','month','period','season','phase','role','seat','scale',...countries];
    if(a.length!==keys.length)return null;
    const data=Object.create(null),rawKeys={},scores={};
    for(const [i,line] of a.entries()){
        const row=line.trim().match(/^◆([^:]+):([^<>◆&{}\x60$\\~]{1,120})$/);
        if(!row)return null;
        const key=countryName(row[1]),v=row[2].trim();
        if(key!==keys[i]||!v)return null;
        data[key]=v; rawKeys[key]=row[1];
        if(i>=keys.length-countries.length){
            const groups=v.split('|');
            if(groups.length!==4||groups.some(t=>t.split(',').length!==3||!t.split(',').every(n=>/^(?:[1-9]|[12]\d|30)$/.test(n.trim()))))return null;
            scores[key]=v.split(/[,|]/).map(Number);
        }
    }
    if(data.scale!=='30'||!/^.{1,60}[年년]\s*[(（]\s*(?:서기\s*)?\d{3,4}[년年]\s*[)）]$/.test(data.era)||
      !/^(?:윤|閏)?\s*(?:0?[1-9]|1[0-2])[月월]$/.test(data.month)||!/^(?:0?[1-9]|[12]\d|3[01])[日일]$/.test(data.period)||
      !/^(春|夏|秋|冬|봄|여름|가을|겨울)$/.test(data.season)||!/^(黎明|早朝|午前|正午|午後|黃昏|夜間|새벽|아침|오전|정오|오후|저녁|밤)$/.test(data.phase)||
      /[|→]/.test(data.role)||data.seat.includes('|')||data.seat.split('→').length!==3||data.seat.split('→').some(t=>!t.trim()))return null;
    return {data,rawKeys,scores};
}
// Only the control block at the end of the narrative is authoritative.
const tag=/^\[(?:EVENT:|SGK:(?:MAIL|BRIEF|CASE|SEEN|RP|READ)\|)[^\]\r\n]*\]$/;
export const safeField=(v,n=180)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[<>{}\[\]［］|｜\r\n]/.test(v);
// Only unpack complete state and control comments. Leave ordinary HTML comments alone.
export function protocolText(value){
    const s=String(value??'');
    if(!s.includes('<!--'))return s;
    return s.replace(/<!--([\s\S]*?)-->/gm,(all,inside)=>{
        const record=inside.trim();
        if(!/^[ \t]*\r?\n/.test(inside)||!/\r?\n[ \t]*$/.test(inside)||record.includes('<!--')||record.includes('-->'))return all;
        if(/^<state>\s*◆era:[^<>]*<\/state>$/i.test(record))return record;
        if(record&&record.split(/\r?\n/).every(line=>!line.trim()||/^\[(?:EVENT:|SGK:(?:MAIL|BRIEF|CASE|SEEN|RP|READ)\|)[^\]\r\n]*\]$/.test(line.trim())))return record;
        return all;
    });
}
function controlZone(text){
    const body=protocolText(text).split(/<choices\b/i)[0].trimEnd().split(/\r?\n/);
    const tail=[];
    while(body.length){
        const line=body.at(-1).trim();
        if(line&&!tag.test(line))break;
        body.pop();
        if(line)tail.unshift(line);
    }
    // A partial wrapper may be the last part of a streaming message.
    if(tail.length&&body.at(-1)?.trim()==='<!--')return {tail:[],body:body.join('\n'),has:false,pair:null};
    const lines=tail.filter(l=>/^\[(?:EVENT:|SGK:(?:MAIL|BRIEF)\|)/.test(l));
    const event=lines[0]?.match(/^\[EVENT:(DOMESTIC|DIPLOMACY|WAR|STRATEGY)\]$/)?.[1];
    const get=(i,name)=>lines[i]?.startsWith('[SGK:'+name+'|')?lines[i].slice(name.length+6,-1).split('|').map(s=>s.trim()):[];
    const mail=get(1,'MAIL'),fields=get(2,'BRIEF');
    const [id,key,kind,title,due]=mail;
    const valid=lines.length===3&&event&&mail.length===5&&/^(NEW|[1-9]\d{0,12})$/.test(id)&&
        countryKeys.includes(key)&&['상소','보고문'].includes(kind)&&!(id==='NEW'&&kind==='보고문')&&
        safeField(title)&&safeField(due)&&fields.length===6&&fields.every(v=>safeField(v,600))&&fields[1]!=='-';
    const [author,circumstances,position,grounds,interests,request]=fields;
    return {tail,body:body.join('\n').trim(),has:!!lines.length,pair:valid?{
        event,id,country:countryName(key),kind,title,due,brief:{author,circumstances,position,grounds,interests,request}
    }:null};
}
export {countries,countryName,countryKeys,controlZone};
export const validState=block=>!!parseState(block);
export function readState(s){
    const {data:d={},rawKeys={},scores={}}=parseState(s)||{};
    return {season:d.season||'',phase:d.phase||'',role:d.role||'',seat:d.seat?.split('→').map(x=>x.trim())||[],date:[d.era,d.month,d.period].filter(Boolean).join(' '),scores,rawKeys};
}
export function structured(text){
    const start=text.indexOf('~~~')===0?'~~~':String.fromCharCode(96).repeat(3);
    if(text.startsWith(start)&&text.endsWith(start))text=text.slice(3,-3).replace(/^\s*json\s*/i,'').trim();
    let value;
    try {value=JSON.parse(text);}catch{
        // A remark before or after the object does not spoil it.
        try{value=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1));}
        catch{throw new Error('응답의 자료 형식이 불완전해. 다시 시도해 줘.');}
    }
    // Check the wrapper too. A valid JSON core cannot legitimize pasted RP tags outside it.
    const raw=text+'\n'+JSON.stringify(value);
    if(/[<>]|\{\{|[\[［]\s*(?:EVENT|SGK)\s*[:：]|!\[[^\]]*\]\(|◆(?:era|scale)\s*[:：]|[\u202a-\u202e]/i.test(raw))throw new Error('허용하지 않는 표시가 포함돼 있어.');
    return value;
}

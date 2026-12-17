export const countries=['고구려','백제','신라','당나라','왜국'];
export const eventsKR={WAR:'전쟁',DIPLOMACY:'외교',DOMESTIC:'내정',DEBATE:'설전',
    DUEL:'일기토',LETTER:'서신',COUNCIL:'군의',STRATEGY:'책략'};

export function readState(s) {
    const data=Object.fromEntries(Array.from(s.matchAll(/^◆([^:\r\n]+):([^\r\n]*)/gm),m=>[m[1],m[2].trim()]));
    const scores={};
    for (const name of countries) if(data[name]){
        scores[name]=data[name].split(/[,|]/).map(v=>/^(?:[0-9]|10)$/.test(v.trim())?Number(v):null);
    }
    return {nation:data.nation||'',role:data.role||'',seat:data.seat?.split('→').map(x=>x.trim())||[],date:[data.era,data.month,data.period].filter(Boolean).join(' '),scores};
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
    const raw=JSON.stringify(value);
    if(/[<>]|\{\{|\[EVENT:|[\u202a-\u202e]/i.test(raw))throw new Error('허용하지 않는 표시가 포함돼 있어.');
    return value;
}


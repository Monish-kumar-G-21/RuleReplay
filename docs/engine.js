// The same engine runs in the public demo, the private app and the Node test suite.
(function(root){
"use strict";
const fields = {
  cgpa:"CGPA", degree:"Degree", branch:"Branch", batch:"Graduation year",
  active:"Active backlogs", history:"Backlog history", tenth:"Class X", twelfth:"Class XII", deadline:"Deadline"
};
const norm = s => String(s).toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
const IS = 330*60000;
function deadline(raw) {
  const m=raw.match(/\b(?:(20\d\d)[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})[ ./-]+([a-z]{3,9}|\d{1,2})[ ,./-]+(20\d\d))(?=\b|T)(?:[ ,T]+(?:by |at )?(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?)?/i);
  if(!m || /(?:UTC|GMT|[ECMP]S[T]|[+-]\d\d:?\d\d|:\d\dZ)/i.test(raw)) return null;
  const y=+(m[1]||m[6]), d=+(m[3]||m[4]), mo=m[2]||m[5];
  const month=Number(mo)||'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(mo.slice(0,3).toLowerCase())+1;
  const min=+(m[8]||0), ap=m[9]?.toLowerCase();
  let h=m[7]===undefined?null:+m[7];
  if(h===null || h>23 || min>59 || (ap && (!h || h>12))) return null;
  if(ap) h=h%12+(ap==='pm'?12:0);
  const dt=new Date(Date.UTC(y,month-1,d,h,min));
  return dt.getUTCMonth()===month-1 && dt.getUTCDate()===d ? dt.valueOf()-IS : null;
}
function parse(text,version=1){
  const rules={}, flags=[];
  const lines=text.split(/\r?\n/);
  function warn(raw,line,why){flags.push({raw,line,version,why})}
  function record(key,op,val,line,raw){
    let next={op,val,line,raw,version};
    if(rules[key] && !same(rules[key],next)){
      warn(raw,line,"Conflicting "+fields[key]+" conditions");
      rules[key].conflict=true;
    }else if(!rules[key]) rules[key]=next;
  }
  lines.forEach((s,i)=>{
    const raw=s.trim().replace(/^[•*–-]\s*/,"");
    if(!raw) return;
    if(/\b(?:or|and)\s+(?:an?\s+)?(?:active |no |standing |pending )?(?:backlogs?|arrears?|batch|cgpa|class|degree|graduate|graduation)\b/i.test(raw) || /\b(?:only if|subject to|unless)\b/i.test(raw)){
      warn(raw,line,"Split compound conditions");return;
    }
    const line=i+1;
    const note=why=>warn(raw,line,why);
    const add=(k,o,v)=>record(k,o,v,line,raw);
    if(/^(?:title|company|role|posted|position|source|location|stipend|notice|reference|contact|published|salary|date)\s*:/i.test(raw) && /\b(cgpa|degree|graduate by|batch|backlogs?|eligib\w+|deadline|apply by)\b/i.test(raw))return note("Possible condition in heading");
    if(/^(?:title|company|role|posted|position|source|location|stipend|notice|reference|contact|published|salary|date)\s*:/i.test(raw) || /^https?:\/\/\S+$/i.test(raw) || /^(?:all )?other (?:rules|conditions|criteria|terms) (?:remain )?unchanged[.]?$/i.test(raw))return;
    if(/\b(?:unless|except|relaxation|excluding|either|waived|exempt|instead|removed|not applicable|not eligible|not allowed for)\b/i.test(raw))return note("Exception or removal needs review");
    if(/\b(deadline|last date|register by|apply by|registration (?:closes|ends)|last time|applications close)\b/i.test(raw)){
      const t=deadline(raw);
      if(t===null || /\b(?:cgpa|backlogs?|batch|or)\b/i.test(raw) || (raw.match(/\b20\d\d\b/g)||[]).length>1) return note("Check date, year and time (IST)");
      return add("deadline","by",t);
    }
    if(/\bcgpa\b/i.test(raw) || /\b(?:class\s+)?(?:10th|12th|class\s+xii|class\s+x|ssc|hsc)\b/i.test(raw)){
      let key=/\bcgpa\b/i.test(raw)?"cgpa":/12th|xii|hsc/i.test(raw)?"twelfth":"tenth";
      const clean=raw.replace(/(?:10th|12th|\/\s*10\b)/gi,"").replace(/(?:and|or)\s+above/ig," orAbove");
      const numbers=clean.match(/\d+(?:\.\d+)?/g)||[];
      if(numbers.length!==1 || +numbers[0]>(key==="cgpa"?10:100) || /\b(?:and|or|under|below|less|maximum|at most|not|up to|backlog|batch)\b|[<]|-\s*\d/i.test(clean) || (key==="cgpa" && /%|10th|12th/i.test(raw)) || (key!=="cgpa" && !raw.includes("%")))return note("Ambiguous numeric requirement");
      if(/\b(?:out of|averag\w+|relax\w+|preferred|optional|rounded|expected|aggregate|semester|in each)\b/i.test(raw))return note("Check the scale or scope of the marks");
      const strict=!/(?:and|or)\s+above|at least|>=|≥/i.test(raw) && /above|greater than|more than|>(?!=)/i.test(raw);
      return add(key,strict?">":">=",Number(numbers[0]));
    }
    if(/\b(?:backlogs?|arrears?)\b/i.test(raw)){
      const k=/history|ever|past|previous|historical/i.test(raw)?"history":/active|standing|current|pending|live/i.test(raw)?"active":null;
      if(!k || /\b(?:must have|at least|greater than|more than|exactly)\b/i.test(raw) || /\b(?:or|except|unless|and|not more|no more|at least)\b/i.test(raw))return note("Confirm backlog type or limit");
      if(/\b(no|zero|none|not permitted|not allowed)\b/i.test(raw) && !/[1-9]/.test(raw)) return add(k,"<=",0);
      const m=raw.match(/(?:max(?:imum)?(?: of)?|at most|up to|<=|≤|:)\s*(\d+)\b/i);
      if(m && (raw.match(/\d+/g)||[]).length===1) return add(k,"<=",Number(m[1]));
      return note("Check backlog requirement");
    }
    if(/\b(?:batch|class of|graduation year|year of (?:passing|graduation)|passing year|graduates?)\b/i.test(raw) && /\b20\d\d\b/.test(raw)){
      const years=raw.match(/\b20\d\d\b/g);
      if(years.length!==1 || /\b(?:only for|cgpa|backlog|active|branch|degree|arrear)\b/i.test(raw) || /before|after|onwards|and|above|below|later|earlier|\b(?:B|M)\.?\s*Tech/i.test(raw))return note("Check scope of graduation years");
      return add("batch","=",Number(years[0]));
    }
    const list=raw.match(/^(?:eligible\s+)?(degrees?|program(?:me)?s?|branches|branch|disciplines?)\s*[:–-]\s*(.+)$/i);
    if(list){
      const listText=list[2].replace(/electronics (?:&|and) communication engineering/ig,"Electronics & Communication Engineering");
      const values=listText.replace(/[.]$/,"").split(/\s*(?:,|;|\bor\b)\s*/i).filter(Boolean);
      if(!values.length || /[()&/]|\b(?:and|only|cgpa|backlogs?|batch|excluded|other than)\b/i.test(listText.replace(/Electronics & Communication Engineering/g,"ECE"))) return note("Check the list of eligible programmes");
      return add(/branch|discipline/i.test(list[1])?"branch":"degree","in",values);
    }
    if(!/^(?:eligibility(?: criteria)?|requirements?|amendment|corrigendum|eligibility update)[:.]?$/i.test(raw))note("Unclassified text");
  });
  if(!Object.keys(rules).length && !flags.length) warn("",1,"No supported criteria found");
  return {rules,flags};
}
function same(a,b){return a?.op===b?.op && JSON.stringify(a?.val)===JSON.stringify(b?.val) && !!a?.conflict===!!b?.conflict}
function replay(versions){
  let rules={},flags=[];
  return versions.map((v,i)=>{
    const p=parse(v.text,i+1);
    if(i===0 || !v.patch){rules={};flags=[]}
    rules={...rules,...p.rules};
    flags=[...flags,...p.flags];
    return {...v,rules,flags,index:i+1};
  });
}
function diff(a,b){
  return Object.keys(fields).filter(k=>!same(a?.rules[k],b.rules[k])).map(key=>({
    key,before:a?.rules[key],after:b.rules[key],kind:!a?.rules[key]?"Added":!b.rules[key]?"Removed":"Changed"
  }));
}
function evaluate(v,p,now=Date.now()){
  const checks=[];
  for(const [k,r] of Object.entries(v.rules)){
    if(k==="deadline")continue;
    const a=p[k];
    let state="review";
    if(!r.conflict && a!==undefined && a!==null && String(a).trim()!==""){
      let ok;
      if(r.op==="in")ok=r.val.some(s=>norm(s)===norm(a)||["all","any","allbranches","alldisciplines","alldegrees"].includes(norm(s)));
      else if(Number.isFinite(+a))ok=r.op===">"?+a>r.val:r.op===">="?+a>=r.val:r.op==="<="?+a<=r.val:+a===r.val;
      if(ok!==undefined)state=ok?"pass":"fail";
    }
    checks.push({key:k,state});
  }
  const due=v.rules.deadline;
  const review=v.flags.length>0 || !checks.length || checks.some(c=>c.state==="review");
  const status=review?"review":checks.some(c=>c.state==="fail")?"fail":"pass";
  return {checks,status,closed:!!due && !due.conflict && now>due.val,
    passed:checks.filter(c=>c.state==="pass").length};
}
function show(rule){
  if(!rule)return "—";
  if(rule.conflict)return "Conflicting values";
  if(rule.op==="by")return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(rule.val)+" IST";
  if(rule.op==="in")return rule.val.join(", ");
  return ({">=":"≥ ", "<=":"≤ ",">":"> ","=":""}[rule.op]||"")+rule.val;
}
// Retrieve source lines using BM25 with query expansion and version-aware tie breaking.
function retrieve(versions,question){
  const words=s=>(s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(t=>!['and','the','for','to','is','a','what','when','do','i','my','of','was','are','how','in','it','can','this'].includes(t));
  let q=words(question);
  if(/apply|until|register|close|deadline|due date/i.test(question))q.push("deadline","registration","closes","apply");
  if(/degree|program|discipline/i.test(question))q.push("degree","degrees","branches","programmes");
  if(/grade|score|gpa|cutoff|cut.off|marks/i.test(question))q.push("cgpa","cutoff");
  if(/arrear|backlog/i.test(question))q.push("backlogs","backlog","arrears");
  if(/eligible|eligibility|changed|change|match|qualify/i.test(question))q.push("cgpa","batch","degree","backlogs","eligible","branch","deadline");
  const seen=new Map();
  for(const v of versions){
    for(const [i,s] of v.text.split(/\r?\n/).entries()){
      const text=s.trim();
      if(text) seen.set(text,{text,ref:"V"+v.index+" L"+(i+1),tokens:words(text),v:v.index});
    }
  }
  const docs=[...seen.values()], n=docs.length;
  const avg=docs.reduce((a,b)=>a+b.tokens.length,0)/(n||1)||1;
  for(const d of docs)d.score=0;
  for(const t of new Set(q)){
    const df=docs.filter(d=>d.tokens.includes(t)).length;
    const idf=Math.log(1+(n-df+0.5)/(df+0.5));
    for(const d of docs){
      const f=d.tokens.filter(x=>x===t).length;
      d.score+=idf*(2.2*f)/(f+1.2*(.25+.75*d.tokens.length/avg));
    }
  }
  return docs.filter(d=>d.score>0).sort((a,b)=>b.score-a.score||b.v-a.v).slice(0,5).map(({text,ref})=>({text,ref}));
}
function compareGroup(previous,current,profiles){
  if(!Array.isArray(profiles)||profiles.length<1||profiles.length>20000)throw Error("Provide 1 to 20,000 profiles.");
  const counts={gain:0,loss:0,stable:0,out:0,review:0};
  for(const p of profiles){
    if(!p||typeof p!=="object"||Array.isArray(p))throw Error("Each entry must be a profile.");
    for(const [k,v] of Object.entries(p)){
      if(!Object.hasOwn(fields,k)||k==="deadline")throw Error("Unknown field. Remove identifiers.");
      if(["degree","branch"].includes(k)){
        if(typeof v!=="string"||v.length>80)throw Error("Invalid degree or branch.");
      }else if(!Number.isFinite(v)||v<0||v>({cgpa:10,tenth:100,twelfth:100,batch:2200}[k]||999)||(["batch","active","history"].includes(k)&&!Number.isInteger(v)))throw Error("Check numeric fields.");
    }
    const a=evaluate(previous,p).status,b=evaluate(current,p).status;
    if(a==="review"||b==="review")counts.review++;
    else if(a===b)counts[b==="pass"?"stable":"out"]++;
    else counts[b==="pass"?"gain":"loss"]++;
  }
  return counts;
}

root.RR={compareGroup,fields,parse,replay,diff,evaluate,show,retrieve,deadline};
})(globalThis);

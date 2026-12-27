"use strict";
const $=id=>document.getElementById(id);
const local=document.documentElement.dataset.build==="local";
const {fields,show,parse,replay,diff,evaluate,retrieve}=RR;
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon=(d)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const check=icon('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>');
const info=icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/>');
const user=icon('<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>');
const download=icon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>');
const inbox=icon('<path d="M3 13l3-9h12l3 9v7H3zM3 13h6l1 3h4l1-3h6"/>');
$("glass").innerHTML=icon('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>');
const statusName={pass:"Meets rules",review:"Review needed",fail:"Below criteria",closed:"Closed"};
const switcher=()=>privateView?"Private workspace":local?"Sample workspace":"Browser demo";
const date=s=>new Date(s).toLocaleDateString("en-GB",{month:"short",day:"numeric",year:"numeric",timeZone:"Asia/Kolkata"});
const btn=(a,label,css="btn small",value="")=>`<button class="${css}" type="button" data-do="${a}" data-v="${esc(value)}">${label}</button>`;
const pill=status=>`<span class="pill ${status}">${statusName[status]}</span>`;
let data=sampleData(),privateView=false,selected=data.tracks[0].id,rev=2,baseline=1,tab="Changes",filter="All",polling=false;
let original=data,live,lastSeen=0,toastTimer,focusLine="",loadError="";
const current=()=>data.tracks.find(t=>t.id===selected);
const here=()=>replay(current()?.versions||[]);
const dialog=$("dialog");
function toast(msg){
  $("toast").textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").textContent="",4500);
}
function modal(title,body){
  dialog.innerHTML=`<div class="line"><h3 id="dialog-title">${esc(title)}</h3>${btn("close","×","x")}</div>${body}<div role="alert" class="error" id="err"></div>`;
  dialog.querySelector(".x").setAttribute("aria-label","Close");
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
async function api(path,obj){
  const res=await fetch("/api/"+path,obj===undefined?{}:{method:"POST",headers:{"X-RuleReplay":"1","Content-Type":"application/json"},body:obj instanceof Blob?obj:JSON.stringify(obj)});
  const value=await res.json();
  if(!res.ok)throw Error(value.error||"Local request failed. Check your workspace.");
  return value;
}
function choose(id,index){
  selected=id;rev=index??((current()?.versions.length||1)-1);baseline=rev-1;
  tab=rev>0?"Changes":"Checks";focusLine="";
}
function clearList(){
  filter="All";$("search").value="";
}
function switchView(privateMode){
  privateView=privateMode;data=privateView?live:original;
  clearList();
  choose(data.tracks[0]?.id);draw();
}
function impact(v,p=data.profile){
  const e=evaluate(v,p,privateView?Date.now():Date.parse("2026-12-10T00:00:00Z"));
  return {...e,kind:e.closed?"closed":e.status};
}
function draw(){
  $("mode").textContent=switcher();
  $("mode").classList.toggle("local",privateView);
  $("profile").innerHTML=user+" Profile";
  $("watch").innerHTML=privateView?inbox+" Inbox":local?"My workspace":"How to run";
  $("banner").innerHTML=loadError?`<div class="banner">${esc(loadError)}</div>`:
    privateView?(data.issues.length?`<div class="banner">${btn("watch",`${data.issues.length} inbox files need attention`,"link")}</div>`:""):"";
  renderList();detail();
}
function renderList(){
  const q=$("search").value.trim().toLowerCase();
  let n=0;
  const cards=data.tracks.map((t,i)=>{
    const v=replay(t.versions).at(-1), s=impact(v).kind;
    const matches=`${t.title} ${t.org} ${t.category}`.toLowerCase().includes(q);
    if(!matches || (filter==="Review"&&s!=="review") || (filter==="Revised"&&v.index<2))return "";
    n++;
    const abbr=t.org.split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase();
    return `<button class="card ${t.id===selected?"on":""}" aria-pressed="${t.id===selected}" data-do="card" data-v="${esc(t.id)}"><span class="stamp"><span class="monogram color${i%4}">${esc(abbr)}</span>${esc(t.org)}</span><b>${esc(t.title)}</b><span class="line">${pill(s)}<small>${v.index} version${v.index===1?"":"s"}</small></span></button>`;
  });
  $("filters").innerHTML=["All","Revised","Review"].map(x=>btn("filter",x+(x==="All"?" "+data.tracks.length:""),x===filter?"on":"",x)).join("");
  $("list").innerHTML=n?cards.join(""):`<div class="empty">${data.tracks.length?'No matches. '+btn("clear","Clear filters","link"):"Your notices will appear here."}</div>`;
  $("legend").innerHTML=privateView?"Local archive · Checks inbox every 15 seconds":"Fictional profile · 10 Dec 2026 snapshot<br>Demo edits last until you reload.";
}
function headline(a,v,p=data.profile){
  const e=impact(v,p),old=a?impact(a,p):null;
  const newly=e.status==="pass"&&old?.status==="fail";
  const title=e.closed?"Registration has closed":e.status==="review"?"A few details need checking":e.status==="fail"?"Some criteria aren’t met":newly?"You now meet the listed criteria":"You meet the listed criteria";
  const reason=e.checks.filter(x=>x.state==="fail").map(x=>fields[x.key]).join(", ");
  const c=v.rules.cgpa,b=a?.rules.cgpa;
  const desc=(c && b && !c.conflict && !b.conflict && show(b)!==show(c))?
    `The CGPA rule changed from ${show(b)} to ${show(c)}. ${p.cgpa!=null?"Your CGPA is "+esc(p.cgpa)+".":"Add your CGPA to check."}`:
    reason?"Check your profile against these rules: "+reason+".":e.status==="review"?"One or more conditions are unclear or your profile is incomplete.":e.closed?"Review the official notice for extensions.":"All recognised academic requirements match this profile.";
  return `<div class="hero ${e.kind}"><div class="icon">${e.kind==="pass"?check:info}</div><div><h3>${title}</h3><p>${desc}</p>${btn("tab","See individual checks →","link","Checks")}</div></div>
  <div class="facts"><span><strong>${e.passed}/${e.checks.length}</strong> checks passed</span><span>Deadline &nbsp;<strong>${esc(v.rules.deadline?show(v.rules.deadline):"Unconfirmed")}</strong></span></div>`;
}
function citation(r){
  return btn("cite",`V${r.version} · L${r.line}`,"link",r.version+":"+r.line);
}
function detail(){
  const t=current(),area=$("detail");
  if(!t){
    area.innerHTML=`<div class="empty"><h2>Start your private archive</h2><p>Paste a notice or upload a text PDF. Add your profile to see which conditions you meet.</p>${btn("new","+ New notice","btn primary")}<br>${btn("mode","Explore sample data","link")}</div>`;
    return;
  }
  const vs=here(),v=vs[rev],a=vs[baseline],changes=diff(a,v),e=impact(v);
  const opts=(until,id)=>vs.slice(0,until).map((x,i)=>`<option value="${i}" ${i===id?"selected":""}>V${i+1} · ${date(x.time).replace(/ 20(\d\d)$/," ’$1")}</option>`).join("");
  const select=(id,html)=>`<select aria-label="${id==="before"?"Earlier revision":"Selected revision"}" id="${id}">${html}</select>`;
  area.innerHTML=`<div class="line title"><div class="flex"><div class="meta">${esc(t.org)} <span> / </span> ${esc(t.category)}</div><h2>${esc(t.title)}</h2></div>${btn("append","+ Revision")}</div>
  <div class="versions"><div class="row">${rev>0?select("before",opts(rev,baseline))+" → ":""}${select("after",opts(vs.length,rev))}</div>${btn("timeline","History ("+vs.length+")","link")}</div>
  ${headline(a,v)}
  <div class="tabs">${["Changes","Checks","Sources","What if","Ask"].map(x=>btn("tab",x+(x==="Changes"?` <span class="count">${changes.length}</span>`:""),tab===x?"current":"",x)).join("")}</div>
  <div id="panel"></div><div class="bottom"><small>${v.patch?"Amendment":"Full notice"} · ${esc(v.label)}</small>${(a?btn("cohort","Compare profiles","link"):"")+btn("export",download+" Export report")}</div>`;
  const panel=$("panel");
  const warnings=v.flags.map(r=>btn("cite",`V${r.version} · L${r.line} &nbsp; ${esc(r.why)} — ${esc(r.raw.slice(0,110))}`,"warn review",r.version+":"+r.line)).join("");
  const table=(titles,rows)=>`<div class="table"><table><thead><tr>${titles.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  if(tab==="Changes"){
    panel.innerHTML=warnings+(changes.length?table(["Condition",a?"V"+a.index:"Before","V"+v.index,"Evidence"],changes.map(r=>`<tr class="changed"><td>${fields[r.key]}</td><td class="previous">${esc(show(r.before))}</td><td class="newval">${r.after?esc(show(r.after)):"Removed"}</td><td>${citation(r.after||r.before)}</td></tr>`)):"<p>No supported rule values changed. Review the source for other edits.</p>")+
    `<p class="note">${a?`${Object.keys(v.rules).length-changes.filter(r=>r.after).length} conditions unchanged. `:"First version. "}${v.patch?"Unmentioned conditions carry forward from earlier notices.":"This notice replaces the earlier rules."}</p>`;
  }
  if(tab==="Checks"){
    panel.innerHTML=warnings+table(["Condition","Required","Profile","Result"],e.checks.map(c=>`<tr><td>${fields[c.key]}<br>${citation(v.rules[c.key])}</td><td>${esc(show(v.rules[c.key]))}</td><td>${esc(data.profile[c.key]??"—")}</td><td>${pill(c.state)}</td></tr>`))+`<br>${btn("profile","Edit profile","link")}<p class="note">Degrees and branches use exact names ignoring punctuation and case. Check equivalences with the issuer.</p>`;
  }
  if(tab==="Sources"){
    panel.innerHTML=`<p>Original text in import order. Line numbers refer to the extracted text.</p>`+vs.slice(0,rev+1).reverse().map(x=>`<div class="source"><h4>V${x.index} · ${esc(x.label)}</h4><small>${x.patch?"Amendment":"Full replacement"} · ${date(x.time)}</small>${x.text.split(/\r?\n/).map((l,i)=>`<p class="${focusLine===x.index+":"+(i+1)?"focus":""}"><span class="mono">L${i+1}</span><span>${esc(l)}</span></p>`).join("")}</div>`).join("");
    panel.querySelector(".focus")?.scrollIntoView({block:"nearest"});focusLine="";
  }
  if(tab==="What if"){
    panel.innerHTML=`<p>Test a hypothetical profile. Nothing you enter here is saved.</p><br><form id="simulate">${profileForm()}<div id="estimate"></div></form>`;
    const sim=()=>{const f=$("simulate"),p=readProfile(f);$("estimate").innerHTML=f.checkValidity()?headline(a,v,p):"Check the values above."};
    $("simulate").oninput=sim;$("simulate").onsubmit=event=>event.preventDefault();sim();
  }
  if(tab==="Ask"){
    panel.innerHTML=`<form id="ask"><label>Ask about the source text<input required maxlength="400" name="question" placeholder="What changed in the CGPA cutoff?"></label><div class="row wrap">${["What changed?","When do I apply?","Which degrees are eligible?"].map(q=>btn("query",q,"question",q)).join("")}</div><div class="line">${privateView?'<label class="row"><input name="ai" type="checkbox"> Summarise with local Ollama</label>':"<small>Local evidence search · No AI connection</small>"}<button class="btn primary">Find evidence</button></div></form><div id="answer"></div>`;
    $("ask").onsubmit=ask;
  }
  if($("before"))$("before").onchange=e=>{baseline=Number(e.target.value);detail()};
  $("after").onchange=e=>{rev=+e.target.value;baseline=rev-1;detail()};
}
async function ask(event){
  event.preventDefault();
  const f=event.target,question=f.question.value.trim(),target=$("answer");
  const sources=retrieve(here().slice(0,rev+1),question);
  target.innerHTML=sources.length?`<br><div id="reply"></div><small>Matching source lines · Check version numbers for superseded values.</small>`+sources.map(s=>`<div class="source"><b>${s.ref}</b> &nbsp; ${esc(s.text)}</div>`).join(""):"<p>No matching lines. Try a term from the notice.</p>";
  if(sources.length&&privateView&&f.ai.checked){
    const r=$("reply");r.className="hint";r.textContent="Reading selected evidence on this computer…";
    try{r.textContent="AI summary · Verify against the lines below. "+(await api("ask",{sources,question})).answer}
    catch(e){r.textContent=e.message}
  }
}
function profileForm(){
  return `<div class="pair">${Object.keys(fields).filter(k=>k!=="deadline").map(k=>{
    const txt=["branch","degree"].includes(k);
    return `<label>${fields[k]}<input name="${k}" ${txt?'maxlength="80"':`type="number" step="${["cgpa","tenth","twelfth"].includes(k)?"0.01":"1"}" min="${k==="batch"?1900:0}" max="${k==="batch"?2200:k==="cgpa"?10:["active","history"].includes(k)?999:100}"`} value="${esc(data.profile[k]??"")}" placeholder="Unknown"></label>`;
  }).join("")}</div>`;
}
function readProfile(f){
  return Object.fromEntries([...new FormData(f)].filter(([,v])=>v.trim()).map(([k,v])=>[k,["branch","degree"].includes(k)?v.trim():Number(v)]));
}
function editor(title,content,action,save){
  modal(title,`<form id="edit">${content}<div class="row right">${btn("close","Cancel")}<button class="btn primary">${action}</button></div></form>`);
  $("edit").onsubmit=async event=>{
    event.preventDefault();const target=event.target,sub=target.querySelector(".primary");
    sub.disabled=true;
    try{await save(target);dialog.close();draw();toast(privateView?"Saved locally":"Updated in this demo session")}
    catch(e){if($("err"))$("err").textContent=e.message}
    finally{sub.disabled=false}
  };
}
function editNotice(append){
  const track=append?current():null;
  const base=track?.versions.at(-1).event;
  editor(append?"Add revision":"Add a notice",`
  ${privateView?"":'<div class="hint">Use sample data only. This demo resets on reload.</div>'}
  ${track?`<p>${esc(track.title)} · Will follow V${track.versions.length}</p><label>Update type<select name="kind"><option value="patch">Amendment · keep unmentioned rules</option><option value="full">Full replacement · start fresh</option></select></label>`:
  `<label>Opportunity<input required name="title" maxlength="100" placeholder="Graduate engineer"></label><div class="pair"><label>Organisation<input required name="org" maxlength="100" placeholder="Example Labs"></label><label>Category<select name="category"><option>Placement</option><option>Internship</option><option>Scholarship</option><option>Other</option></select></label></div>`}
  <label>Source label<input required name="label" maxlength="160" placeholder="Circular number or title"></label>
  <label>Import file or paste below<input type="file" id="file" accept="${privateView?".txt,.pdf":".txt"}"></label>
  <label>Notice text<textarea required rows="6" maxlength="24000" name="text" placeholder="Minimum CGPA: 7.5&#10;Degree: B.Tech, Integrated M.Tech&#10;Batch: 2028&#10;No active backlogs"></textarea></label>
  <small>One condition per line. Use explicit dates with a year and time (IST). ${privateView?"Only import trusted text PDFs or UTF-8 files.":"Text files only in the demo."}</small>
  <div id="preview" class="hint">Detected conditions appear here.</div>`,append?"Add revision":"Save notice",async f=>{
    const v=Object.fromEntries(new FormData(f));v.text=v.text.trim();
    if(!v.text||!v.label.trim()||(!track && (!v.title.trim()||!v.org.trim())))throw Error("Complete all fields.");
    v.patch=v.kind==="patch";delete v.kind;
    if(track){v.id=track.id;v.base=base}
    let id;
    if(privateView){
      ({id}=await api("revision",v));live=await api("state");data=live;
    }else{
      if(track?.versions.at(-1).text===v.text)throw Error("This revision is identical to the current notice.");
      id=track?.id||String(Date.now());
      const t=track||{title:v.title,org:v.org,category:v.category,id,versions:[]};
      if(!track)data.tracks.unshift(t);
      t.versions.push({...v,event:Date.now(),time:new Date().toISOString()});
    }
    clearList();choose(id);
  });
  const f=$("edit"),preview=()=>{
    const {rules,flags}=parse(f.elements.text.value);
    $("preview").textContent=Object.keys(rules).map(k=>fields[k]+" "+show(rules[k])).join("  ·  ")+(flags.length?`  ·  ${flags.length} to review`:"")||"No conditions found.";
  };
  f.elements.text.oninput=preview;
  $("file").onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>3000000)throw Error("Use files under 3 MB.");
      const pdf=file.name.toLowerCase().endsWith(".pdf");
      if(!privateView&&pdf)throw Error("PDF support requires the private workspace.");
      const text=pdf?(await api("pdf",file)).text:await file.text();
      if(text.length>24000 || text.includes("\0"))throw Error("Use up to 24,000 characters of plain text.");
      f.elements.text.value=text;f.elements.label.value=file.name.slice(0,160);$("err").textContent="";preview();
    }catch(err){$("err").textContent=err.message}
  };
}
function cohort(){
  const list=here(),v=list[rev],a=list[baseline];
  if(!a)return;
  modal("Impact across profiles",`<p>Compare V${a.index} to V${v.index}. Explore a synthetic cohort or load anonymised profiles for this comparison only. This measures academic checks, independent of the deadline.</p>
    <div id="analysis"></div>
    <details><summary>Use an anonymous JSON array</summary><p>Only fill in rule fields. Use numbers for marks, batch and backlog counts. Exclude names and contact details. The file stays in this tab.</p>
    <label>Up to 20,000 profiles · 3 MB<input id="cohort" type="file" accept=".json"></label>
    <code>[{"cgpa":7.8,"batch":2028,"degree":"Integrated M.Tech","active":0}]</code></details>`);
  const profiles=[];
  for(let n=725;n<=825;n++)for(const branch of ['ECE','EE','CS','ME','IT'])for(let batch=2024;batch<=2028;batch++)for(let active=0;active<4;active++)
    profiles.push({cgpa:n/100,branch,batch,active,degree:"Integrated M.Tech"});
  function run(ps,sample){
    const result=RR.compareGroup(a,v,ps);
    const fmt=n=>n.toLocaleString("en-IN");
    $("analysis").innerHTML=`<div class="group"><div class="line"><h4>${fmt(ps.length)} ${sample?"synthetic":"imported"} profile${ps.length===1?"":"s"}</h4><small>V${a.index} → V${v.index}</small></div>
      ${[["New matches",result.gain],["Lost matches",result.loss],["Still match",result.stable],["Still below criteria",result.out],["Require review",result.review]].map(([k,n])=>`<div><div class="line"><span>${k}</span><b>${fmt(n)}</b></div><progress aria-label="${k}" value="${n}" max="${ps.length}"></progress></div>`).join("")}</div>
    <p>${sample?"One profile per combination of CGPA 7.25–8.25 in 0.01 steps, 5 branches, 5 graduation years and 0–3 active backlogs. All use Integrated M.Tech. Other fields are unknown.":"Only your imported array is counted."} Unresolved conditions in either version go to review.</p>`;
  }
  run(profiles,true);
  $("cohort").onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f)return;
      if(f.size>3000000)throw Error("File exceeds 3 MB.");
      run(JSON.parse(await f.text()),false);$("err").textContent="";
    }catch(err){$("err").textContent="Use a valid array of anonymous profiles. "+err.message.slice(0,120)}
  };
}

function report(){
  const t=current(),vs=here().slice(0,rev+1),v=vs.at(-1);
  const body={project:"RuleReplay",generated:new Date().toISOString(),opportunity:t.title,organisation:t.org,
    disclaimer:"Advisory. Verify with issuer. Conditions outside supported fields need human review.",
    comparison:diff(vs[baseline],v),versions:vs.map(x=>({...x,outcome:impact(x)}))};
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:"application/json"}));
  a.download="RuleReplay-report.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  toast("Report includes source material. Keep it private.");
}
function log(history){
  const events=(history?[current()]:data.tracks).flatMap(t=>replay(t.versions).map((v,i,list)=>{
    const count=diff(list[i-1],v).length;
    return {id:t.id,i,event:v.event,html:`<b>${esc(t.title)} · V${i+1}</b><small>${esc(v.label)} · ${date(v.time)}</small><small>${i?count+" changes":"First notice"} · ${statusName[impact(v).kind]}</small>`};
  })).sort((a,b)=>b.event-a.event);
  modal(history?"Version history":"Activity",`<p>Replayed with the current profile. Select any version to inspect it.</p>`+(events.map(x=>btn("event",x.html,"act",x.id+":"+x.i)).join("")||"No imports yet."));
  $("dot").className="";
}
async function refresh(manual=false){
  if(!local||polling)return;
  polling=true;
  try{
    if(manual)await api("scan",{});
    const fresh=await api("state");
    const events=fresh.tracks.flatMap(t=>t.versions.map(v=>v.event));
    const latest=events.reduce((a,b)=>Math.max(a,b),0);
    const changed=latest>lastSeen||live?.issues.length!==fresh.issues.length||loadError;
    live=fresh;
    if(loadError){loadError="";draw()}
    if(privateView && (changed||manual)){
      data=live;
      if(!dialog.open) {
        if(manual || !current() || rev===current().versions.length-2)choose(current()?.id||data.tracks[0]?.id);
        draw();
      } else renderList();
      if(latest>lastSeen){
        $("dot").className="active";
        const changedTrack=data.tracks.find(t=>t.versions.at(-1).event===latest);
        const newVersions=replay(changedTrack.versions);
        const prev=newVersions.at(-2), now=newVersions.at(-1);
        const alertText=changedTrack.title+" · "+(prev?statusName[impact(prev).kind]+" → ":"")+statusName[impact(now).kind];
        toast(alertText);
        if("Notification" in window && Notification.permission==="granted")
          try{new Notification("RuleReplay",{body:"New revision received. Review it in your private workspace."})}catch{}
      }
    }
    lastSeen=latest;
  }catch{
    loadError="Private workspace disconnected. Make sure the local server is running.";
    $("banner").textContent=loadError;
  }finally{polling=false}
}
function watch(){
  if(!local)return modal("Run privately",`<p>This interactive sample runs entirely in your tab. Reloading clears your changes.</p><p>For persistent profiles, text PDFs, folder monitoring and optional local AI, download the repository and run <code>Start.cmd</code> on Windows or <code>python app.py --open</code>.</p><a href="https://github.com/Monish-kumar-G-21/RuleReplay">Open the repository ↗</a>`);
  if(!privateView){if(live)switchView(true);else toast("The local archive isn't connected yet.");return}
  modal("Monitored inbox",`<p>Save new UTF-8 text files or trusted PDFs in the selected opportunity’s folder. Each file is a full replacement unless it ends with <code>.patch.txt</code> or <code>.patch.pdf</code>.</p>
  <div class="hint">${selected?`<b>${esc(current().title)}</b><br><code>${esc(data.inbox+"/"+selected)}</code>`:"Create a notice to get its folder."}</div>
  <p>Use ordered names such as <code>001.patch.txt</code>. Never edit or reuse old files. The server scans every 15 seconds while running. Browser alerts require the private tab to stay open.</p>
  ${data.issues.map(x=>`<p class="error">${esc(x.path)} · ${esc(x.issue)}</p>`).join("")}
  <div class="row wrap">${btn("scan","Scan now","btn primary")}${btn("notify","Allow browser alerts")}${btn("mode","Show sample data","link")}</div>`);
}
function guide(){
  modal("How RuleReplay works",`<div class="stack"><div><b>1. Start with a full notice</b><p>Enter one condition per line. Use your exact degree and branch spelling. Set a profile with the button in the top bar. Unknown fields stay blank.</p></div>
  <div><b>2. Replay a change</b><p>Add a revision to the latest version. An amendment overrides listed fields only and keeps unresolved warnings. A full notice replaces all prior conditions. Import in publication order.</p></div>
  <div><b>3. Check the evidence</b><p>Select a line number to read the original. Use What if to test a different profile, or Ask to find relevant lines. A pass covers recognised rules only. An issuer makes the final decision.</p></div>
  <div class="hint">Example format<br>Minimum CGPA: 7.5<br>Degree: B.Tech, Integrated M.Tech<br>Batch: 2028<br>No active backlogs<br>Apply by 18 January 2027, 17:00 IST</div>
  <div><b>Privacy</b><p>The sample resets on reload. In the private workspace, text and profile are stored on this device. Exported reports contain the original text. Optional AI sends selected evidence to local Ollama only.</p></div></div>`);
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-do]");if(!b)return;
  const a=b.dataset.do,v=b.dataset.v;
  switch(a){
    case "close":dialog.close();break;
    case "home":clearList();choose(data.tracks[0]?.id);draw();break;
    case "mode":dialog.close();if(local&&live)switchView(!privateView);else watch();break;
    case "filter":filter=v;renderList();break;
    case "clear":clearList();renderList();break;
    case "card":choose(v);draw();break;
    case "tab":tab=v;detail();break;
    case "cite":focusLine=v;tab="Sources";detail();break;
    case "query":$("ask").question.value=v;$("ask").requestSubmit();break;
    case "cohort":cohort();break;
    case "export":report();break;
    case "guide":guide();break;
    case "watch":watch();break;
    case "scan":dialog.close();await refresh(true);watch();break;
    case "notify":
      if("Notification" in window){const p=await Notification.requestPermission();$("err").textContent="Browser notifications: "+p}
      else $("err").textContent="Browser alerts unavailable. Use Activity instead.";break;
    case "profile":
      editor("Your profile",`<p>${privateView?"Saved only on this device.":"Fictional example. Reload to reset."} Leave unknowns blank. Use counts for backlogs and percentages for school marks.</p>`+profileForm(),"Save profile",async f=>{
        const p=readProfile(f);if(privateView)await api("profile",p);data.profile=p;
      });break;
    case "new":editNotice(false);break;
    case "append":editNotice(true);break;
    case "timeline":log(true);break;
    case "alerts":log(false);break;
    case "event":{
      const [id,i]=v.split(":");dialog.close();clearList();choose(id,+i);draw();break;
    }
  }
});
$("search").oninput=renderList;
draw();
if(local)refresh().then(()=>{
  if(live?.tracks.length&&!dialog.open)switchView(true);
  setInterval(()=>refresh(),15000);
});

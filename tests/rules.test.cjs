const {test}=require("node:test");
const assert=require("node:assert/strict");
require("../docs/engine.js");
require("../docs/demo.js");
const {parse,replay,evaluate,diff,deadline,retrieve,show}=RR;
const profile=sampleData().profile;
const check=(text,p=profile)=>evaluate(parse(text),p).status;
for(const [text,expected] of [
 ["CGPA: 7.8","pass"],["CGPA > 7.8","fail"],["CGPA above 7.8","fail"],
 ["Minimum CGPA: 7.80/10","pass"],["CGPA: 7.8 and above","pass"],["7.8 CGPA or above","pass"],
 ["CGPA >= 8.0","fail"],["CGPA ≥ 7.8","pass"],["CGPA < 8","review"],
 ["CGPA: 13.0","review"],["At least 7 CGPA and no active backlogs","review"],
 ["CGPA: 7.5 except for students from ECE","review"],["CGPA: 7.5\nCGPA: 8","review"],
 ["CGPA: 7.5\nCGPA: 7.50","pass"],["CGPA: 7.5\nRequires a scholarship","review"],
 ["No active backlogs","pass"],["No history of backlogs","review"],["No backlogs","review"],
 ["Maximum 1 active backlog","pass"],["Active backlogs: 0","pass"],["Active backlogs: 0 or 1","review"],
 ["Batch: 2028","pass"],["Class of 2027","fail"],["Graduation year: 2027 or 2028","review"],
 ["Degree: B.Tech or Integrated MTech","pass"],["Degree: M.Tech","fail"],
 ["Degree: B.Tech (CSE)","review"],["Disciplines: Software Engineering, ECE","pass"],
 ["Eligible branches: CSE, ECE","fail"],["10th: 90%","fail"],["Class XII: 85%","pass"],
 ["12th: 85","review"],["CGPA: 8.0 or 70%","review"],["CGPA: 7.0\nDeadline: today by 4 PM","review"],
 ["Company: Acme","review"],["Apply by 12 January 2028, 12:00 IST","review"],["","review"]
]){
  test(text||"empty",()=>assert.equal(check(text),expected));
}
test("active and past arrears are distinct",()=>{
 const p={active:0,history:3};
 assert.equal(check("No active backlogs",p),"pass");
 assert.equal(check("No previous arrears",p),"fail");
});
test("zero and unknown are different",()=>{
 assert.equal(check("No active backlogs",{}),"review");
 assert.equal(check("CGPA: 7.5",{cgpa:0}),"fail");
});
test("strict boundary with fixture adapted from public RGUKT cutoff correction",()=>{
 const vs=replay([{text:"Minimum CGPA: Above 8.0"},{patch:true,text:"Revised CGPA cutoff: 7.5"}]);
 assert.deepEqual(vs.map(v=>evaluate(v,{cgpa:8}).status),["fail","pass"]);
});
test("dates use fixed IST regardless of browser zone",()=>{
 for(const s of ["18 January 2027, 17:00 IST","18 Jan 2027 at 5 PM","18/01/2027 17:00","2027-01-18T17:00"])
   assert.equal(deadline(s),Date.UTC(2027,0,18,11,30));
});
test("invalid dates stay unknown",()=>{
 for(const s of ["31 February 2026 10:00","28/02/2026","tomorrow","2027-01-18 17:00 UTC","01-03-2026 25:00"])
   assert.equal(deadline(s),null);
});
test("deadline and criteria are independent",()=>{
 const notice=parse("CGPA: 7.0\nDeadline: 1 Dec 2026 00:00");
 const at=Date.UTC(2026,10,30,18,30);
 assert.equal(evaluate(notice,profile,at).closed,false);
 assert.equal(evaluate(notice,profile,at+1).closed,true);
 assert.equal(evaluate(notice,profile,at+1).status,"pass");
});
test("replay does not mutate its input or old snapshots",()=>{
 const xs=sampleData().tracks[0].versions, before=JSON.stringify(xs);
 const [v1,v2,v3]=replay(xs);
 assert.equal(before,JSON.stringify(xs));
 assert.equal(v1.rules.cgpa.val,8);
 assert.equal(v2.rules.cgpa.version,1);
 assert.equal(v3.rules.cgpa.version,3);
 assert.equal(v3.rules.degree.version,1);
 assert.deepEqual(diff(v2,v3).map(d=>d.key),["cgpa","deadline"]);
 assert.equal(evaluate(v3,profile).passed,4);
});
test("an amendment keeps warnings while a replacement clears them",()=>{
 const [a,b,c]=replay([{text:"Batch: 2027\nReview needed"},{patch:true,text:"CGPA: 7.5"},{text:"CGPA: 7.5"}]);
 assert.equal(b.flags.length,1);
 assert.equal(evaluate(c,profile).status,"pass");
 assert.equal(diff(b,c)[0].kind,"Removed");
 assert.equal(show(c.rules.batch),"—");
});
test("source retrieval includes the exact line and revision",()=>{
 const vs=replay(sampleData().tracks[0].versions);
 assert.ok(retrieve(vs,"CGPA cutoff").some(x=>x.ref==="V3 L1"));
 assert.ok(retrieve(vs,"Which degrees are eligible?").some(x=>x.ref==="V1 L3"));
 assert.equal(retrieve(vs,"astrophysics").length,0);
});
test("one revision cannot change an unrelated track",()=>{
 const [a,b]=sampleData().tracks;
 assert.equal(replay(b.versions)[0].rules.degree,undefined);
 assert.ok(replay(a.versions)[0].rules.degree);
});
test("cohort applies both versions and partitions all outcomes",()=>{
 const [a,b]=replay([{text:"CGPA: 8.0"},{text:"CGPA: 7.5"}]);
 const ps=[{cgpa:7.8},{cgpa:9},{cgpa:7},{}];
 assert.deepEqual(RR.compareGroup(a,b,ps),{gain:1,loss:0,out:1,stable:1,review:1});
 assert.equal(RR.compareGroup(b,a,ps).loss,1);
 assert.throws(()=>RR.compareGroup(a,b,[{email:"private"}]));
 assert.throws(()=>RR.compareGroup(a,b,[{cgpa:17}]));
});

test('interactive demo and stricter branch benchmark have distinct cutoffs and scopes',()=>{
 const [,a,b]=replay(sampleData().tracks[0].versions);
 const [old,updated]=replay([{text:'Minimum CGPA: Above 8.0\nBranch: ECE, EE\nNo active backlogs\nBatch: 2026'},
   {text:'Revised CGPA cutoff: 7.5',patch:true}]);
 const profiles=[];
 for(let i=725;i<=825;i++)for(const branch of ['ECE','EE','CS','ME','IT'])
   for(let batch=2024;batch<=2028;batch++)for(let active=0;active<4;active++)
     profiles.push({cgpa:i/100,degree:'Integrated M.Tech',branch,batch,active});
 assert.equal(profiles.length,10100);
 assert.deepEqual(RR.compareGroup(a,b,profiles),{gain:250,loss:0,stable:130,out:9720,review:0});
 assert.deepEqual(RR.compareGroup(old,updated,profiles),{gain:102,loss:0,stable:50,out:9948,review:0});
});

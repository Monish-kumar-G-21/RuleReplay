// A deterministic sweep of 10,100 synthetic profiles. No student data or remote API.
const {performance}=require('node:perf_hooks');
const assert=require('node:assert/strict');
require('../docs/engine.js');
const {replay,evaluate}=RR;
const [old,updated]=replay([{text:'Minimum CGPA: Above 8.0\nBranch: ECE, EE\nNo active backlogs\nBatch: 2026'},
  {text:'Revised CGPA cutoff: 7.5',patch:true}]);
const start=performance.now();
let total=0,newMatches=0,stable=0;
for(let c=725;c<=825;c++){
 for(const branch of ['ECE','EE','CS','ME','IT']){
  for(const batch of [2024,2025,2026,2027,2028]){
   for(const active of [0,1,2,3]){
    const p={cgpa:c/100,branch,batch,active};
    const prev=evaluate(old,p).status,now=evaluate(updated,p).status;
    const expected=(batch===2026 && active===0 && ['ECE','EE'].includes(branch) && c>=750);
    assert.equal(prev,expected && c>800?'pass':'fail');
    assert.equal(now,expected?'pass':'fail');
    if(prev!==now)newMatches++;else stable++;
    total++;
   }
  }
 }
}
assert.equal(total,10100);
assert.equal(newMatches,102);
console.log(JSON.stringify({profiles:total,newMatches,stable,elapsed_ms:Math.round(performance.now()-start)}));

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../docs/engine.js');
const {replay,evaluate}=RR;
test('RGUKT Basar, March 2026 · amended cutoff does not waive a programme restriction',()=>{
  const md=fs.readFileSync('examples/real-case.md','utf8');
  const v=replay([...md.matchAll(/\x60{3}text\n([^\x60]+)\x60{3}/g)].map((m,i)=>({text:m[1],patch:i===1})));
  const p={cgpa:7.8,branch:'Electrical Engineering',degree:'B.Tech',batch:2026};
  assert.deepEqual(v.map(x=>evaluate(x,p).status),['fail','pass']);
  assert.equal(v[1].rules.branch.version,1);
  assert.equal(evaluate(v[1],{...p,branch:'Computer Science'}).status,'fail');
  assert.equal(evaluate(v[1],p,Date.UTC(2026,2,6,11,1)).closed,true);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const input={mode:'youtube',youtube_url:'https://www.youtube.com/watch?v=oNSQmInwKpM',transcript:'',destination:'가고시마',start_date:'2027-01-13',end_date:'2027-01-16',travelers:2,budget:null,preferences:'관광'};
function moduleFor(respond){
 const calls=[];class AI{interactions={create:async(req,options)=>{calls.push(req.model);return respond(req,options,calls.length);}};}
 const m={exports:{}};
 const source=ts.transpileModule(fs.readFileSync(new URL('../lib/generate-trip.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInThisContext(`(function(require,module,exports,process){${source}\n})`)(name=>name==='@google/genai'?{GoogleGenAI:AI}:{tripDates:()=>['2027-01-13'],validatePlan:(raw)=>raw},m,m.exports,{env:{GEMINI_API_KEY:'test-only'}});
 return {api:m.exports,calls};
}
test('busy video model falls back and preserves real structured output',async()=>{
 const {api,calls}=moduleFor((req,opt,n)=>{assert.ok(opt.signal);if(n===1)throw Object.assign(new Error('high demand'),{status:503});return {output_text:JSON.stringify({understood:true,items:[{place_name:'センガンエン',source_seconds:30}]})};});
 const result=await api.generateTrip(input);assert.deepEqual(calls,['gemini-flash-lite-latest','gemini-flash-latest']);assert.equal(result.items[0].source_seconds,30);
});
test('authentication failure is reported without trying more models',async()=>{
 const {api,calls}=moduleFor(()=>{throw Object.assign(new Error('permission denied'),{status:403});});
 await assert.rejects(api.generateTrip(input),e=>e.code==='AI_AUTH');assert.equal(calls.length,1);
});
test('all models busy reports busy rather than video access or connection error',async()=>{
 const {api,calls}=moduleFor(()=>{throw Object.assign(new Error('high demand'),{status:503});});
 await assert.rejects(api.generateTrip(input),e=>e.code==='AI_BUSY');assert.equal(calls.length,2);
});
test('quota error does not retry or change to a paid configuration',async()=>{
 const {api,calls}=moduleFor(()=>{throw Object.assign(new Error('quota exceeded'),{status:429});});
 await assert.rejects(api.generateTrip(input),e=>e.code==='QUOTA_EXCEEDED');assert.equal(calls.length,1);
});

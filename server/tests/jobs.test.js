import test from "node:test";
import assert from "node:assert/strict";
import { normalizeJob, filterJobs, searchJobs, safeUrl, boards, normalizeSmartRecruiter } from "../jobSources.js";
import { validateResume } from "../resume.js";
import { categorize } from "../categories.js";
import { simpleForm } from "../applicationForm.js";
const base={source:"Arbeitnow",externalId:"one",company:"Company",title:"Junior Software Developer",url:"https://example.com/job",location:"Berlin",remote:true,type:"Full-time",description:"<p>Django and React</p>",postedAt:new Date().toISOString()};
test("normalize provider data and reject unsafe links",()=>{
  const j=normalizeJob(base);assert.equal(j.id.length,64);assert.equal(j.description,"Django and React");assert.equal(safeUrl("javascript:alert(1)"),null);assert.equal(normalizeJob({...base,url:"http://example.com"}),null);
});
test("search filters match real known attributes only",()=>{
  const job=normalizeJob(base);assert.equal(filterJobs([job],{q:"Django Developer",location:"Berlin",mode:"remote",type:"full-time",experience:"Junior",days:"7"}).length,1);
  assert.equal(filterJobs([job],{location:"Pakistan"}).length,0);assert.equal(filterJobs([job],{salary:"listed"}).length,0);assert.equal(filterJobs([job],{mode:"onsite"}).length,0);
});
test("resume rejects oversized, invalid or disguised uploads",()=>{
  const good=Buffer.from("%PDF-1.7\nexample").toString("base64");assert.equal(validateResume("resume.pdf",good).mime,"application/pdf");assert.equal(validateResume("../resume.pdf",good),null);assert.equal(validateResume("resume.docx",good),null);assert.equal(validateResume("resume.pdf",Buffer.from("fake").toString("base64")),null);assert.equal(validateResume("resume.pdf",Buffer.alloc(2*1024*1024+1).toString("base64")),null);
});
test("direct apply rejects custom or compliance forms instead of bypassing questions",()=>{
  const question=(name)=>({required:true,fields:[{name}]});
  assert.equal(simpleForm({questions:[question("first_name"),question("last_name"),question("email"),question("resume")]}),true);
  assert.equal(simpleForm({questions:[question("question_123")]}),false);
  assert.equal(simpleForm({questions:[question("resume_text")]}),false);
  assert.equal(simpleForm({questions:[question("email")],data_compliance:[{}]}),false);
});
test("provider fetch normalizes live-format response, keeps source, and dedupes cached requests",async()=>{
  const orig=globalThis.fetch;let calls=0;
  try{
    globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({data:[{slug:"job1",title:"Backend Developer",company_name:"Example",location:"Europe",remote:true,url:"https://www.arbeitnow.com/jobs/job1",description:"Backend API",created_at:Date.now()/1000},{slug:"job1",title:"Backend Developer",company_name:"Example",location:"Europe",remote:true,url:"https://www.arbeitnow.com/jobs/job1"}]}));};
    const [a,b]=await Promise.all([searchJobs({source:"Arbeitnow",q:"Backend"}),searchJobs({source:"Arbeitnow",q:"Backend"})]);assert.equal(calls,1);assert.equal(a.jobs.length,1);assert.equal(a.jobs[0].source,"Arbeitnow");assert.equal(b.total,1);
  }finally{globalThis.fetch=orig;}
});

test("Pakistan market recognizes city-only locations",()=>{
  const pk=normalizeJob({...base,location:"Islamabad & Lahore"});
  const intl=normalizeJob({...base,externalId:"two",location:"Berlin"});
  assert.equal(filterJobs([pk,intl],{market:"pk",location:"Pakistan"}).length,1);
  assert.equal(filterJobs([pk,intl],{market:"international"}).length,1);
  assert.match(pk.location,/Pakistan/);
});
test("developer keyword matches software engineer and encoded description renders as text",()=>{
  const j=normalizeJob({...base,title:"Software Engineer I",description:"&lt;p&gt;Python&lt;/p&gt;"});
  assert.equal(j.description,"Python");assert.equal(filterJobs([j],{q:"software developer"}).length,1);
});
test("Pakistan public employer boards are configured with no submission key",()=>{
  assert.equal(boards().gomotive.company,"Motive");assert.equal(boards().careem.company,"Careem");
});

test("all-fields classification includes non-technical occupations",()=>{
  for(const [title,category] of [["Executive Chef","hospitality"],["Senior Medical Officer","health"],["Manager Tax","finance"],["School Teacher","education"],["HR Manager","hr"],["Civil Engineer","engineering"],["Quality Control Officer","manufacturing"],["Trade Desk G&O Trainee","agriculture"],["Media Planning Associate","creative"]]){
    assert.ok(categorize(title).includes(category),title);
  }
  assert.ok(!categorize("Software Engineer").includes("engineering"));
  assert.ok(categorize("Clerk","",true).includes("government"));
});
test("SmartRecruiters public listing normalizes an actual-shaped non-CS record",()=>{
  const job=normalizeSmartRecruiter({id:"123456",name:"Medical Officer",location:{city:"Multan",country:"pk",remote:false},function:{label:"Health Care Provider"},typeOfEmployment:{label:"Full-time"},experienceLevel:{label:"Associate"},releasedDate:"2026-12-10"},"BuchInternationalHospital","Buch International Hospital");
  assert.equal(job.source,"SmartRecruiters");assert.equal(job.url,"https://jobs.smartrecruiters.com/BuchInternationalHospital/123456");assert.ok(job.categories.includes("health"));assert.match(job.location,/Pakistan/);assert.equal(job.direct,null);
  assert.equal(filterJobs([job],{market:"pk",category:"health"}).length,1);
  assert.equal(filterJobs([job],{category:"technology"}).length,0);
});

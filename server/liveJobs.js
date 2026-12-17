import express from "express";
import { randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import pool from "./db.js";
import { searchJobs, safeUrl, clean, boards, greenhouseURL, fetchJSON, normalizeJob } from "./jobSources.js";
import { validateResume } from "./resume.js";
import { CATEGORY_IDS, categorize } from "./categories.js";
import { simpleForm } from "./applicationForm.js";

const router = express.Router();
router.use((req,res,next) => { res.set("Cache-Control","no-store"); next(); });
const limit = (n) => rateLimit({windowMs:60000,limit:n,keyGenerator:req=>String(req.user.id),message:{error:"Too many requests. Please wait a minute."}});
const wrap = fn => async(req,res,next)=>{try{await fn(req,res);}catch(err){console.error("Job feature:",err.code || err.name);res.status(500).json({error:"Job feature unavailable. Check database migration or try again."});}};
const idValid = id => typeof id==="string" && /^[a-f0-9]{64}$/.test(id);
function validJob(j) {
  if (!j || !idValid(j.id) || !safeUrl(j.url) || !["Arbeitnow","Jooble","Greenhouse","SmartRecruiters","SkillzDunya"].includes(j.source)) return null;
  const title=clean(j.title,160),company=clean(j.company,120);
  if(!title||!company)return null;
  return {id:j.id,url:safeUrl(j.url),title,company,source:j.source,location:clean(j.location),type:clean(j.type),salary:clean(j.salary),experience:clean(j.experience),department:clean(j.department),categories:Array.isArray(j.categories)?j.categories.filter(c=>CATEGORY_IDS.includes(c)):categorize(title,j.department),description:clean(j.description,16000),postedAt:typeof j.postedAt==="string"?j.postedAt:null,remote:j.remote===true?true:j.remote===false?false:null,direct:j.source==="Greenhouse"&&typeof j.direct?.board==="string"&&typeof j.direct?.jobId==="string"?{board:j.direct.board,jobId:j.direct.jobId}:null};
}
router.get("/search",limit(20),wrap(async(req,res)=>{
  const f=Object.fromEntries(["q","location","market","category","mode","type","experience","salary","days","source"].map(k=>[k,typeof req.query[k]==="string"?req.query[k].slice(0,160).trim():""]));
  if (!["","7","14","30"].includes(f.days)) f.days="";
  if (!["","pk","international"].includes(f.market)) f.market="";
  if (f.category&&!CATEGORY_IDS.includes(f.category))f.category="";
  const result=await searchJobs(f);
  res.status(result.failed?503:200).json(result);
}));
router.get("/resume",wrap(async(req,res)=>{
  const {rows}=await pool.query("SELECT filename, mime, octet_length(content) AS size, updated_at FROM jobtrack_resumes WHERE user_id=$1",[req.user.id]);
  res.json(rows[0]||null);
}));
router.put("/resume",limit(6),express.json({limit:"3mb"}),wrap(async(req,res)=>{
  const file=validateResume(req.body?.filename,req.body?.content);
  if(!file)return res.status(400).json({error:"Upload a valid PDF or DOCX file, maximum 2 MB."});
  const {rows}=await pool.query("INSERT INTO jobtrack_resumes(user_id,filename,mime,content) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET filename=EXCLUDED.filename,mime=EXCLUDED.mime,content=EXCLUDED.content,updated_at=NOW() RETURNING filename,mime,octet_length(content) AS size,updated_at",[req.user.id,file.name,file.mime,file.data]);
  res.json(rows[0]);
}));
router.get("/resume/download",wrap(async(req,res)=>{
  const {rows:[file]}=await pool.query("SELECT filename,content FROM jobtrack_resumes WHERE user_id=$1",[req.user.id]);
  if(!file)return res.status(404).json({error:"No resume uploaded."});
  res.attachment(file.filename).type("application/octet-stream").send(file.content);
}));
router.delete("/resume",wrap(async(req,res)=>{await pool.query("DELETE FROM jobtrack_resumes WHERE user_id=$1",[req.user.id]);res.status(204).end();}));
router.get("/saved",wrap(async(req,res)=>{
  const {rows}=await pool.query("SELECT job FROM jobtrack_saved_jobs WHERE user_id=$1 ORDER BY created_at DESC",[req.user.id]);res.json(rows.map(r=>r.job));
}));
router.put("/saved/:id",limit(30),wrap(async(req,res)=>{
  const job=validJob(req.body);
  if(!job||job.id!==req.params.id)return res.status(400).json({error:"Invalid job."});
  await pool.query("INSERT INTO jobtrack_saved_jobs(user_id,job_id,job) VALUES($1,$2,$3) ON CONFLICT(user_id,job_id) DO UPDATE SET job=EXCLUDED.job",[req.user.id,job.id,JSON.stringify(job)]);
  res.json(job);
}));
router.delete("/saved/:id",wrap(async(req,res)=>{await pool.query("DELETE FROM jobtrack_saved_jobs WHERE user_id=$1 AND job_id=$2",[req.user.id,req.params.id]);res.status(204).end();}));
router.get("/tracked",wrap(async(req,res)=>{
  const {rows}=await pool.query("SELECT job_id,state FROM jobtrack_submissions WHERE user_id=$1",[req.user.id]);res.json(rows);
}));
async function recordApplication(userId,job,method,alreadyReserved=false) {
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    if(!alreadyReserved){
      const lock=await client.query("INSERT INTO jobtrack_submissions(user_id,job_id,state) VALUES($1,$2,'pending') ON CONFLICT DO NOTHING RETURNING job_id",[userId,job.id]);
      if(!lock.rowCount){await client.query("ROLLBACK");return null;}
    }
    const {rows:[application]}=await client.query("INSERT INTO applications(id,user_id,company,role,status,application_date,notes) VALUES($1,$2,$3,$4,'Applied',CURRENT_DATE,$5) RETURNING id,company,role,status,TO_CHAR(application_date,'YYYY-MM-DD') AS date,notes",[randomUUID(),userId,job.company,job.title,method+" | "+job.source+"\n"+job.url]);
    await client.query("UPDATE jobtrack_submissions SET state='submitted',application_id=$3 WHERE user_id=$1 AND job_id=$2",[userId,job.id,String(application.id)]);
    await client.query("COMMIT");return application;
  }catch(err){await client.query("ROLLBACK").catch(()=>{});throw err;}finally{client.release();}
}
router.post("/confirm",limit(10),wrap(async(req,res)=>{
  const job=validJob(req.body?.job);
  if(!job||req.body?.confirmed!==true)return res.status(400).json({error:"Confirm that you submitted your application on the employer website."});
  const application=await recordApplication(req.user.id,job,"External application (user confirmed)");
  if(!application)return res.status(409).json({error:"This job is already tracked or an application attempt is pending."});
  res.status(201).json(application);
}));
router.post("/direct-apply",limit(3),wrap(async(req,res)=>{
  const {job:raw,firstName,lastName,email,phone,confirmed}=req.body||{};
  const job=validJob(raw), board=job?.direct?.board, jobId=job?.direct?.jobId;
  const config=board&&Object.hasOwn(boards(),board)?boards()[board]:null;
  if(confirmed!==true||!config?.apiKey||!/^\d+$/.test(jobId||""))return res.status(400).json({error:"Direct application is not enabled for this employer. Use its official application page."});
  if(![firstName,lastName,email].every(v=>typeof v==="string"&&v.trim()&&v.length<=255)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof phone!=="string"||phone.length>60)return res.status(400).json({error:"Enter valid name, email and phone details."});
  let detail;
  try{detail=await fetchJSON(greenhouseURL(board,jobId)+"?questions=true");}catch{return res.status(503).json({error:"Cannot verify the current job form. Apply on the official site."});}
  const canonical=normalizeJob({source:"Greenhouse",externalId:board+":"+jobId,company:config.company,title:detail.title,url:detail.absolute_url});
  if(!canonical||canonical.id!==job.id||!simpleForm(detail))return res.status(409).json({error:"Employer requires additional application questions. Please apply on the official site instead."});
  if(detail.questions.some(q=>q.required&&q.fields.some(f=>f.name==="phone"))&&!phone.trim())return res.status(400).json({error:"This employer requires a phone number."});
  const {rows:[file]}=await pool.query("SELECT filename,content,mime FROM jobtrack_resumes WHERE user_id=$1",[req.user.id]);
  if(!file)return res.status(400).json({error:"Upload your resume first."});
  const lock=await pool.query("INSERT INTO jobtrack_submissions(user_id,job_id,state) VALUES($1,$2,'pending') ON CONFLICT DO NOTHING RETURNING job_id",[req.user.id,job.id]);
  if(!lock.rowCount)return res.status(409).json({error:"Already tracked or a submission attempt is pending. Do not resend until verified."});
  const form=new FormData();
  for(const [key,value] of Object.entries({first_name:firstName.trim(),last_name:lastName.trim(),email:email.trim(),phone:phone.trim()}))if(value)form.set(key,value);
  form.set("resume",new Blob([file.content],{type:file.mime}),file.filename);
  try{
    const response=await fetch(greenhouseURL(board,jobId),{method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),headers:{Authorization:"Basic "+Buffer.from(config.apiKey+":").toString("base64")},body:form});
    if(!response.ok){
      if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429){
        await pool.query("DELETE FROM jobtrack_submissions WHERE user_id=$1 AND job_id=$2 AND state='pending'",[req.user.id,job.id]);
        return res.status(422).json({error:"Employer rejected the application request. Review the official form."});
      }
      throw new Error("Unknown submission result");
    }
    const application=await recordApplication(req.user.id,canonical,"Direct application (Greenhouse accepted)",true);
    res.status(201).json(application);
  }catch{
    await pool.query("UPDATE jobtrack_submissions SET state='uncertain' WHERE user_id=$1 AND job_id=$2 AND state='pending'",[req.user.id,job.id]).catch(()=>{});
    res.status(502).json({error:"Submission outcome could not be confirmed. Check with the employer before trying again; no application was marked Applied."});
  }
}));
export default router;

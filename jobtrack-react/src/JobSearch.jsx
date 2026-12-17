import { useEffect, useState } from "react";
import "./Jobs.css";

const initialFilters={q:"",location:"",market:"pk",category:"",mode:"",type:"",experience:"",salary:"",days:"",source:""};
const categories = {
  "":"All fields",
  finance:"Accounting, Banking & Finance", hr:"HR & Recruitment", sales:"Sales & Business Development",
  marketing:"Marketing & Communications", health:"Healthcare & Medical", education:"Education & Training",
  engineering:"Engineering & Construction", technology:"IT & Software", admin:"Administration & Operations",
  customer:"Customer Service", hospitality:"Retail & Hospitality", logistics:"Logistics & Supply Chain",
  legal:"Legal & Compliance", research:"Research & Science", creative:"Creative & Media",
  ngo:"NGOs & Social Impact", manufacturing:"Manufacturing & Skilled Trades", agriculture:"Agriculture",
  government:"Government & Public Sector", other:"Other fields"
};
const dateLabel=value=>value&&!Number.isNaN(Date.parse(value))?new Date(value).toLocaleDateString():"Date not listed";
const validUrl=value=>{try{return new URL(value).protocol==="https:"?value:null;}catch{return null;}};
function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=()=>reject(new Error("Unable to read resume."));r.readAsDataURL(file);});}

export function ResumePanel({apiRequest,resume,setResume}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  async function upload(event){
    const file=event.target.files?.[0]; event.target.value="";
    if(!file)return;
    setMessage("");setError("");
    if(!/\.(pdf|docx)$/i.test(file.name)||file.size>2*1024*1024||!file.size){setError("Choose a PDF or DOCX file of up to 2 MB.");return;}
    setBusy(true);
    try{setResume(await apiRequest("/jobs/resume",{method:"PUT",body:JSON.stringify({filename:file.name,content:await readFile(file)})}));setMessage("Resume saved.");}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  async function remove(){
    if(!window.confirm("Delete your saved resume?"))return;
    setBusy(true);setError("");setMessage("");
    try{await apiRequest("/jobs/resume",{method:"DELETE"});setResume(null);setMessage("Resume deleted.");}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <section className="panel resume-panel">
    <div><h1>My resume</h1><p className="muted">Keep your CV ready for applications. Only your account can access it.</p></div>
    {error&&<p role="alert" className="notice">{error}</p>}{message&&<p role="status" className="success-notice">{message}</p>}
    {resume?<div className="resume-file"><span className="file-icon">CV</span><div><strong>{resume.filename}</strong><p>{Math.ceil(resume.size/1024)} KB · Saved {dateLabel(resume.updated_at)}</p></div><div className="job-actions"><a className="secondary-btn" href="/api/jobs/resume/download" download>Download</a><button className="delete-btn" onClick={remove} disabled={busy}>Delete</button></div></div>:<div className="empty-jobs">No resume saved yet.</div>}
    <label className="upload-area">{resume?"Replace resume":"Upload your CV"}<span>PDF or DOCX · Maximum 2 MB</span><input type="file" accept=".pdf,.docx" onChange={upload} disabled={busy}/></label>
    {busy&&<p role="status">Working…</p>}
  </section>;
}

export default function JobSearch({apiRequest,user,onTracked,view,onNavigate}) {
  const [filters,setFilters]=useState(initialFilters),[jobs,setJobs]=useState([]),[saved,setSaved]=useState([]),[tracked,setTracked]=useState({}),[resume,setResume]=useState(null);
  const [sources,setSources]=useState(["Arbeitnow","Greenhouse","SmartRecruiters"]),[warnings,setWarnings]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[metaError,setMetaError]=useState(""),[message,setMessage]=useState(""),[total,setTotal]=useState(0),[selected,setSelected]=useState(null);
  const [confirmed,setConfirmed]=useState(false),[direct,setDirect]=useState(false),[details,setDetails]=useState({firstName:"",lastName:"",email:user.email||"",phone:""});
  const [limit,setLimit]=useState(12);
  async function refreshMetadata(){
    setMetaError("");
    try{
      const [r,s,t]=await Promise.all([apiRequest("/jobs/resume"),apiRequest("/jobs/saved"),apiRequest("/jobs/tracked")]);
      setResume(r);setSaved(s);setTracked(Object.fromEntries(t.map(x=>[x.job_id,x.state])));
    }catch(err){setMetaError(err.message);}
  }
  async function search(f=filters){
    setLoading(true);setError("");setWarnings([]);setJobs([]);setTotal(0);setLimit(12);
    try{
      const data=await apiRequest("/jobs/search?"+new URLSearchParams(f));
      setJobs(data.jobs);setTotal(data.total);setSources(data.availableSources);setWarnings(data.warnings);
    }catch(err){setError(err.message);}
    finally{setLoading(false);}
  }
  useEffect(()=>{refreshMetadata();search(initialFilters);},[]);
  useEffect(()=>{setSelected(null);setMessage("");},[view]);
  function change(e){setFilters(x=>({...x,[e.target.name]:e.target.value}));}
  async function toggleSave(job){
    setBusy(true);setError("");
    try{
      if(saved.some(j=>j.id===job.id)){await apiRequest("/jobs/saved/"+job.id,{method:"DELETE"});setSaved(s=>s.filter(j=>j.id!==job.id));}
      else {const value=await apiRequest("/jobs/saved/"+job.id,{method:"PUT",body:JSON.stringify(job)});setSaved(s=>[value,...s]);}
    }catch(err){setError(err.message);}finally{setBusy(false);}
  }
  function open(job){
    setSelected(job);setConfirmed(false);setDirect(false);setError("");setMessage("");
    const parts=(user.name||"").trim().split(/\s+/);
    setDetails({firstName:parts.shift()||"",lastName:parts.join(" "),email:user.email||"",phone:""});
  }
  async function submit(event){
    event.preventDefault();
    if(!confirmed||!selected||busy)return;
    if(direct&&!resume){setError("Upload your resume in My Resume first.");return;}
    setBusy(true);setError("");setMessage("");
    try{
      const app=await apiRequest(direct?"/jobs/direct-apply":"/jobs/confirm",{method:"POST",body:JSON.stringify({job:selected,confirmed:true,...(direct?details:{})})});
      setTracked(t=>({...t,[selected.id]:"submitted"}));onTracked(app);setMessage("Application recorded in your dashboard.");setSelected(null);
    }catch(err){setError(err.message);try{const t=await apiRequest("/jobs/tracked");setTracked(Object.fromEntries(t.map(x=>[x.job_id,x.state])));}catch{}}
    finally{setBusy(false);}
  }
  if(view==="resume")return <>{metaError&&<p className="notice" role="alert">{metaError}</p>}<ResumePanel apiRequest={apiRequest} resume={resume} setResume={setResume}/></>;
  const displaying=view==="saved"?saved:jobs;
  return <>
    <div className="page-heading"><div><h1>{view==="saved"?"Saved jobs":"Find your next opportunity"}</h1><p>{view==="saved"?"Your shortlist of opportunities.":"Search real vacancies from connected job sources."}</p></div><button className="secondary-btn" onClick={()=>onNavigate("resume")}>{resume?"My resume ✓":"Upload CV"}</button></div>
    {view!=="saved"&&<form className="panel job-search-form" onSubmit={e=>{e.preventDefault();search();}}>
      <div className="market-selector" aria-label="Job market">{[["pk","Pakistan"],["international","International"],["","All markets"]].map(([value,label])=><button type="button" key={value} aria-pressed={filters.market===value} disabled={loading} onClick={()=>{const f={...filters,market:value,location:"",source:""};setFilters(f);search(f);}}>{label}</button>)}</div><div className="job-search-main"><label>Job title or keyword<input name="q" placeholder="Software developer, Django…" value={filters.q} onChange={change}/></label><label>Location<input name="location" placeholder="City or country" value={filters.location} onChange={change}/></label><button className="primary-btn" disabled={loading}>Search jobs</button></div>
      <div className="job-filters">
        <label>Career field<select name="category" value={filters.category} onChange={change}>{Object.entries(categories).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>Work mode<select name="mode" value={filters.mode} onChange={change}><option value="">Any mode</option><option value="remote">Remote</option><option value="onsite">Onsite / non-remote</option><option value="hybrid">Hybrid</option></select></label>
        <label>Job type<select name="type" value={filters.type} onChange={change}><option value="">Any type</option><option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option></select></label>
        <label>Experience keyword<select name="experience" value={filters.experience} onChange={change}><option value="">Any level</option><option>Intern</option><option>Junior</option><option>Senior</option><option>Lead</option></select></label>
        <label>Date posted<select name="days" value={filters.days} onChange={change}><option value="">Any time</option><option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option></select></label>
        <label>Salary<select name="salary" value={filters.salary} onChange={change}><option value="">Any</option><option value="listed">Salary listed</option></select></label>
        <label>Source<select name="source" value={filters.source} onChange={change}><option value="">All connected</option>{sources.filter(s=>(filters.market!=="pk"||s!=="Arbeitnow")&&(filters.market!=="international"||s!=="SkillzDunya")).map(s=><option key={s}>{s}</option>)}</select></label>
      </div>
      <div className="job-search-bottom"><small>Browse all professions. Listings come from connected employer career pages and job feeds; availability varies by field and city. Remote does not guarantee worldwide eligibility.</small><button type="button" className="secondary-btn" disabled={loading} onClick={()=>{setFilters(initialFilters);search(initialFilters);}}>Reset filters</button></div>
    </form>}
    {metaError&&<p className="notice" role="alert">{metaError} <button className="secondary-btn" onClick={refreshMetadata}>Retry</button></p>}
    {error&&<p className="notice" role="alert">{error}</p>}
    {message&&<p className="success-notice" role="status">{message} <button className="secondary-btn" onClick={()=>onNavigate("dashboard")}>View applications</button></p>}
    {view!=="saved"&&warnings.map(w=><p key={w} className="notice">{w}</p>)}
    {view!=="saved"&&filters.category==="government"&&filters.market!=="international"&&<div className="panel"><h2>Government vacancies</h2><p>See current public-sector advertisements at the official National Jobs Portal. Broader in-app government coverage is available when a SkillzDunya or Jooble key is configured.</p><a className="secondary-btn" href="https://www.njp.gov.pk/" target="_blank" rel="noopener noreferrer">National Jobs Portal ↗</a></div>}
    {selected&&<section className="panel apply-panel" aria-label="Application details">
      <div className="section-heading"><h2>Apply to {selected.company}</h2><button className="secondary-btn" disabled={busy} onClick={()=>setSelected(null)}>Close</button></div>
      <h3>{selected.title}</h3><p className="muted">{selected.location} · {selected.source}</p>
      {selected.description&&<details><summary>Job description</summary><p className="job-description">{selected.description}</p></details>}
      <div className="resume-file"><span className="file-icon">CV</span><div><strong>{resume?.filename||"No CV uploaded"}</strong><p>{resume?"Your saved resume is ready.":"Upload a resume to prepare your application."}</p></div>{resume?<a className="secondary-btn" href="/api/jobs/resume/download" download>Download CV</a>:<button className="secondary-btn" onClick={()=>onNavigate("resume")}>Upload CV</button>}</div>
      {tracked[selected.id]?<p className="notice">{tracked[selected.id]==="submitted"?"Already tracked as submitted.":"A submission may have happened. Verify with the employer before submitting again."}</p>:<form onSubmit={submit}>
        {selected.direct&&<label className="inline-check"><input type="checkbox" checked={direct} onChange={e=>{setDirect(e.target.checked);setConfirmed(false);}}/> Use authorized direct application (simple employer forms only)</label>}
        {direct?<><div className="form-grid">{Object.entries({firstName:"First name",lastName:"Last name",email:"Email address",phone:"Phone number"}).map(([key,label])=><label key={key}>{label}<input value={details[key]} type={key==="email"?"email":key==="phone"?"tel":"text"} required={key!=="phone"} onChange={e=>setDetails(d=>({...d,[key]:e.target.value}))}/></label>)}</div><p className="muted">Your contact details and saved CV will be sent to {selected.company} after confirmation. Extra employer questions must be answered on their website.</p></>:<><p>Open the official listing, complete the employer form and attach your downloaded CV there. JobTrack cannot attach a file on an unrelated website.</p>{validUrl(selected.url)&&<a className="primary-btn" href={selected.url} target="_blank" rel="noopener noreferrer">Open application website ↗</a>}</>}
        <label className="inline-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{direct?"I approve sending my resume and details to this employer.":"I have submitted my application on the employer website."}</label>
        <button className="primary-btn" disabled={!confirmed||busy||(direct&&!resume)}>{busy?"Please wait…":direct?"Submit application with CV":"Confirm and track application"}</button>
      </form>}
    </section>}
    <div className="section-heading"><h2>{view==="saved"?saved.length+" saved jobs":loading?"Searching…":total+" matching jobs"}</h2>{view!=="saved"&&<p>Up to 100 results per search</p>}</div>
    {loading&&view!=="saved"?<div className="panel empty-jobs" role="status">Fetching real job postings…</div>:displaying.length===0?<div className="panel empty-jobs">{view==="saved"?"Save jobs to see them here.":error?"The job source is unavailable. Try again later.":"No matching jobs in the connected sources. Try a broader keyword, clear the city or reset filters."}</div>:<div className="job-grid">{displaying.slice(0,limit).map(job=><article className="panel job-card" key={job.id}>
      <div className="job-top"><div className="company-mark" aria-hidden="true">{job.company.slice(0,2).toUpperCase()}</div><span className="source-label">{job.source}</span></div>
      <h3>{job.title}</h3><p className="company-name">{job.company}</p><p className="muted">{job.location} · {dateLabel(job.postedAt)}</p>
      <div className="job-tags">{(job.categories||[]).slice(0,2).map(c=><span key={c}>{categories[c]||c}</span>)}{job.remote===true&&<span>Remote</span>}{job.type&&<span>{job.type}</span>}{job.experience&&<span>{job.experience}</span>}{job.salary&&<span>{job.salary}</span>}</div>
      <p className="job-snippet">{job.description||"See the original listing for full requirements."}</p>
      <div className="job-actions"><button className="primary-btn" onClick={()=>{open(job);window.scrollTo({top:0,behavior:"smooth"});}}>{tracked[job.id]==="submitted"?"View application":tracked[job.id]?"Check status":"Apply now"}</button><button className="secondary-btn" disabled={busy} onClick={()=>toggleSave(job)}>{saved.some(j=>j.id===job.id)?"Saved ✓":"Save"}</button>{validUrl(job.url)&&<a className="source-link" href={job.url} target="_blank" rel="noopener noreferrer">Listing ↗</a>}</div>
    </article>)}</div>}
    {displaying.length>limit&&<button className="secondary-btn load-more" onClick={()=>setLimit(l=>l+12)}>Load more</button>}
    <footer>Source: <a href="https://www.arbeitnow.com" target="_blank" rel="noopener noreferrer">Arbeitnow</a>{sources.includes("Jooble")?" · Jooble":""}{sources.includes("Greenhouse")?" · Greenhouse":""}{sources.includes("SmartRecruiters")?" · SmartRecruiters":""}{sources.includes("SkillzDunya")?" · SkillzDunya":""}. Listings can expire; verify requirements on the employer site.</footer>
  </>;
}

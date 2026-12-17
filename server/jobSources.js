import { createHash } from "node:crypto";
import { categorize } from "./categories.js";

const cache = new Map();
const pending = new Map();
const TTL = 10 * 60 * 1000;
export const clean = (v, max = 300) => String(v ?? "").replace(/&(?:lt|#60);/gi,"<").replace(/&(?:gt|#62);/gi,">").replace(/<[^>]*>/g," ").replace(/&(?:amp;|#38;)/g,"&").replace(/&(?:nbsp;|#160;)/g," ").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim().slice(0,max);
const PAKISTAN_LOCATION = /\b(pakistan|islamabad|lahore|karachi|rawalpindi|peshawar|quetta|multan|faisalabad|sialkot|gujranwala|bahawalpur|sukkur|abbottabad|sargodha|gilgit|mardan)\b/i;
export const isPakistan = location => PAKISTAN_LOCATION.test(location || "");
const locationLabel = value => { const loc = clean(value); return isPakistan(loc) && !/\bpakistan\b/i.test(loc) ? loc + ", Pakistan" : loc; };
const remoteFlag = loc => /\bhybrid\b/i.test(loc||"") ? null : /\bremote\b/i.test(loc||"") ? true : /\b(on[- ]?site|in[- ]office)\b/i.test(loc||"") ? false : null;
const PUBLIC_BOARDS = {gomotive:{company:"Motive"},careem:{company:"Careem"},flipdish:{company:"Flipdish"},vectara:{company:"Vectara"},brkz:{company:"BRKZ"},acumen:{company:"Acumen"},khanacademy:{company:"Khan Academy"},wppmedia:{company:"WPP Media",light:true}};
export function safeUrl(value) {
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function date(value) {
  const d = new Date(value);
  return value && Number.isFinite(d.valueOf()) ? d.toISOString() : null;
}
export function normalizeJob(j) {
  const url = safeUrl(j.url);
  const title = clean(j.title, 160), company = clean(j.company, 120);
  if (!url || !title || !company) return null;
  return { id: createHash("sha256").update(j.source + ":" + (j.externalId || url)).digest("hex"),
    title, company, url, location: locationLabel(j.location) || "Not specified",
    type: clean(j.type), salary: clean(j.salary), experience: clean(j.experience), department: clean(j.department), categories:categorize(title,j.department,j.government), description: clean(j.description, 16000),
    postedAt: date(j.postedAt), remote: j.remote === true ? true : j.remote === false ? false : null,
    source: j.source, direct: j.direct || null };
}
export async function fetchJSON(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(12000), headers: { Accept: "application/json", ...options.headers } });
  if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
  return response.json();
}
async function cached(key, work) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < TTL) return hit.value;
  if (pending.has(key)) return pending.get(key);
  const promise = Promise.resolve().then(work).then(value => {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, { time: Date.now(), value });
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}
export function boards() {
  let configured = {};
  try { configured = JSON.parse(process.env.GREENHOUSE_BOARDS || "{}"); } catch {}
  if (!configured || typeof configured !== "object" || Array.isArray(configured)) return {...PUBLIC_BOARDS};
  return {...PUBLIC_BOARDS,...Object.fromEntries(Object.entries(configured).filter(([k,v]) => /^[a-zA-Z0-9_-]+$/.test(k) && v && typeof v.company === "string").slice(0, 10))};
}
export const greenhouseURL = (board, id = "") => "https://boards-api.greenhouse.io/v1/boards/" + encodeURIComponent(board) + "/jobs" + (id ? "/" + encodeURIComponent(id) : "");
async function arbeitnow() {
  const result = await fetchJSON("https://www.arbeitnow.com/api/job-board-api");
  if (!Array.isArray(result.data)) throw new Error("Unexpected feed");
  return result.data.map(j => normalizeJob({source:"Arbeitnow", externalId:j.slug, title:j.title, company:j.company_name, location:j.location, type:j.job_types?.join(", "), description:j.description, postedAt:j.created_at ? j.created_at*1000 : null, remote:j.remote, url:j.url}));
}
async function jooble(q, location) {
  const region = String(process.env.JOOBLE_REGION || "pk").toLowerCase();
  const host = region === "us" ? "jooble.org" : /^[a-z]{2}$/.test(region) ? region + ".jooble.org" : "pk.jooble.org";
  const result = await fetchJSON("https://" + host + "/api/" + encodeURIComponent(process.env.JOOBLE_API_KEY), {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({keywords:q || "jobs",location:location || (region === "pk" ? "Pakistan" : ""),page:1,ResultOnPage:40})});
  if (!Array.isArray(result.jobs)) throw new Error("Unexpected feed");
  return result.jobs.map(j => normalizeJob({source:"Jooble", externalId:j.id, company:j.company, title:j.title, location:j.location, salary:j.salary, type:j.type, description:j.snippet, postedAt:j.updated, url:j.link, remote:/\bremote\b/i.test(j.location || "") ? true : null}));
}
async function greenhouse(board, config) {
  const result = await fetchJSON(greenhouseURL(board) + (config.light?"":"?content=true"));
  if (!Array.isArray(result.jobs)) throw new Error("Unexpected feed");
  return result.jobs.filter(j=>!j.application_deadline || Date.parse(j.application_deadline)>=Date.now()).map(j => normalizeJob({source:"Greenhouse", externalId:board+":"+j.id, company:config.company, title:j.title, location:j.location?.name, description:j.content, department:j.departments?.map(d=>d.name).join(", "), postedAt:j.first_published, type:j.metadata?.find(m=>/employment type/i.test(m.name))?.value, url:j.absolute_url, remote:remoteFlag(j.location?.name), direct:config.apiKey ? {board, jobId:String(j.id)} : null}));
}
// Public published employer postings, read-only (no application credentials).
const SMART_BOARDS = {deliveryhero:"Delivery Hero / foodpanda",METROMAKRO:"METRO",NielsenIQ:"NielsenIQ",AccorHotel:"Accor Hotels",AveryDennison:"Avery Dennison",SikaAG:"Sika",BuchInternationalHospital:"Buch International Hospital",LouisDreyfusCompany:"Louis Dreyfus Company"};
const GLOBAL_EDUCATION_BOARDS={KIPP:"KIPP Schools",UncommonSchools:"Uncommon Schools",TheUniversityofAuckland:"University of Auckland",EducationDevelopmentCenter:"Education Development Center"};
export function normalizeSmartRecruiter(j, board, companyName){
  if(!j.id || !/^\d+$/.test(String(j.id)))return null;
  const location=j.location||{}, city=[location.city, location.region, location.country==="pk"?"Pakistan":location.country?.toUpperCase()].filter(Boolean).join(", ");
  const loc=(location.fullLocation||city).replace(/,\s*,/g,",")+(location.hybrid?" · Hybrid":location.remote?" · Remote":"");
  return normalizeJob({source:"SmartRecruiters",externalId:board+":"+j.id,title:j.name,company:companyName,location:loc,type:j.typeOfEmployment?.label,experience:j.experienceLevel?.label,department:[j.function?.label,j.department?.label].filter(Boolean).join(" "),postedAt:j.releasedDate,remote:location.hybrid?null:typeof location.remote==="boolean"?location.remote:null,
    description:[j.function?.label&&"Job function: "+j.function.label,j.experienceLevel?.label&&"Experience level: "+j.experienceLevel.label,j.typeOfEmployment?.label&&"Employment: "+j.typeOfEmployment.label].filter(Boolean).join(". "),url:"https://jobs.smartrecruiters.com/"+encodeURIComponent(board)+"/"+encodeURIComponent(j.id)});
}
async function smartRecruiters(board,companyName,pakistan){
  const query=new URLSearchParams({limit:"100",destination:"PUBLIC",...(pakistan?{country:"pk"}:{})});
  const result=await fetchJSON("https://api.smartrecruiters.com/v1/companies/"+encodeURIComponent(board)+"/postings?"+query);
  if(!Array.isArray(result.content)) throw new Error("Unexpected feed");
  return result.content.map(j=>normalizeSmartRecruiter(j,board,companyName));
}
// The publisher's current anonymous access is deliberately small; enable bulk job search only with an approved key.
async function skillzDunya(filters){
  const params=new URLSearchParams({status:"open",international:"0",per_page:"100"});
  if(filters.q)params.set("q",filters.q);
  if(filters.location&&filters.location.toLowerCase()!=="pakistan"&&isPakistan(filters.location))params.set("city",filters.location.toLowerCase().trim().replace(/\s+/g,"-"));
  if(filters.category==="government")params.set("government","1");
  if(filters.days)params.set("posted_since",new Date(Date.now()-Number(filters.days)*86400000).toISOString().slice(0,10));
  const result=await fetchJSON("https://skillzdunya.com/api/v1/jobs?"+params,{headers:{"X-Api-Key":process.env.SKILLZDUNYA_API_KEY}});
  if(!Array.isArray(result.data))throw new Error("Unexpected feed");
  return result.data.filter(j=>!j.is_expired&&!j.is_international).map(j=>normalizeJob({source:"SkillzDunya",externalId:j.id,title:j.title,company:j.organization?.title,location:[...(j.cities||[]).map(c=>c.title),"Pakistan"].join(", "),salary:j.salary_range,experience:j.experience_required,department:(j.categories||[]).map(c=>c.title).join(" "),government:j.is_government,postedAt:j.published_at,description:[j.education_required,j.experience_required,j.deadline&&"Deadline: "+j.deadline].filter(Boolean).join(". "),url:j.source_url||j.url}));
}
export function filterJobs(jobs, {q="", location="", market="", category="", mode="", type="", experience="", salary="", days=""} = {}) {
  const matches = (value, search) => String(value).toLowerCase().includes(String(search).toLowerCase().trim());
  return jobs.filter(j => {
    if (!j) return false;
    const keyword = [j.title,j.company,j.description,j.department].join(" ");
    if(category && !(j.categories||categorize(j.title,j.department)).includes(category))return false;
    const title = j.title.replace(/[-–]/g," ");
    if (q && !q.trim().split(/\s+/).every(term=>{
      const t=term.toLowerCase();
      if(matches(keyword,term))return true;
      if(t==="developer")return /\b(software|frontend|front end|backend|back end|full stack|mobile|web)\b.*\bengineer\b/i.test(title);
      if(t==="frontend")return matches(keyword,"front-end")||matches(keyword,"front end");
      if(t==="backend")return matches(keyword,"back-end")||matches(keyword,"back end");
      return false;
    })) return false;
    if (market==="pk" && !isPakistan(j.location)) return false;
    if (market==="international" && isPakistan(j.location)) return false;
    if (location && !matches(j.location,location) && !(location.toLowerCase()==="pakistan"&&isPakistan(j.location))) return false;
    if (mode === "remote" && j.remote !== true) return false;
    if (mode === "onsite" && (j.remote !== false || matches(j.location,"hybrid"))) return false;
    if (mode === "hybrid" && !matches(j.location,"hybrid") && !matches(j.type,"hybrid")) return false;
    if (type && !matches(j.type,type)) return false;
    if (experience && !matches(j.title+" "+j.type+" "+j.experience,experience)) return false;
    if (salary === "listed" && !j.salary) return false;
    if (days && (!j.postedAt || Date.now()-Date.parse(j.postedAt)>Number(days)*86400000)) return false;
    return true;
  }).sort((a,b)=>(Date.parse(b.postedAt)||0)-(Date.parse(a.postedAt)||0));
}
export async function searchJobs(filters) {
  const sources = [];
  if (!filters.source || filters.source==="SmartRecruiters") {
    for (const [board,name] of Object.entries({...SMART_BOARDS,...(filters.market==="pk"?{}:GLOBAL_EDUCATION_BOARDS)})) {
      const markets=Object.hasOwn(GLOBAL_EDUCATION_BOARDS,board)?[false]:filters.market==="pk"?[true]:filters.market==="international"?[false]:[true,false];
      for (const pk of markets) sources.push(["SmartRecruiters: "+name,cached("sr:"+board+":"+pk,()=>smartRecruiters(board,name,pk))]);
    }
  }
  if(process.env.SKILLZDUNYA_API_KEY && filters.market!=="international" && (!filters.source || filters.source==="SkillzDunya")) sources.push(["SkillzDunya",cached(JSON.stringify(["skillz",filters]),()=>skillzDunya(filters))]);
  if (filters.source==="Arbeitnow" || (!filters.source && filters.market!=="pk")) sources.push(["Arbeitnow", cached("arbeitnow",arbeitnow)]);
  if (process.env.JOOBLE_API_KEY && (!filters.source || filters.source === "Jooble")) sources.push(["Jooble",cached(JSON.stringify(["jooble",filters.q,filters.location]),()=>jooble(filters.q,filters.location))]);
  if (!filters.source || filters.source === "Greenhouse") for(const [board, config] of Object.entries(boards())) sources.push(["Greenhouse: "+config.company,cached("gh:"+board,()=>greenhouse(board,config))]);
  const results = await Promise.allSettled(sources.map(s=>s[1]));
  const warnings=[], jobs=[];
  results.forEach((r,i)=>{if(r.status==="fulfilled") jobs.push(...r.value); else warnings.push(sources[i][0]+" is currently unavailable.");});
  if (!sources.length) warnings.push("This provider is not configured.");
  const unique = [...new Map(jobs.filter(Boolean).map(j=>[j.url,j])).values()];
  const filtered = filterJobs(unique,filters);
  return {jobs:filtered.slice(0,100),total:filtered.length,warnings,availableSources:["Arbeitnow","SmartRecruiters",...(process.env.SKILLZDUNYA_API_KEY?["SkillzDunya"]:[]),...(process.env.JOOBLE_API_KEY?["Jooble"]:[]),...(Object.keys(boards()).length?["Greenhouse"]:[])], failed:sources.length>0 && results.every(r=>r.status==="rejected")};
}

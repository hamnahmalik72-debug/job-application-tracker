// Broad job families, based on provider function/department or role title.
// A role can belong to more than one family; unknown roles stay searchable under All fields.
const rules = [
 ["finance",/\b(financ\w*|accountant|accounting|audit\w*|tax\w*|treasury|bank\w*|payroll|bookkeep\w*|credit|investment\w*|billing|actuar\w*)\b/i],
 ["hr",/\b(hr|human resources|people (partner|operations|business|team)|talent acquisition|recruit\w*|human capital|employee relations|compensation)\b/i],
 ["sales",/\b(sales\w*|business development|account executive|account manager|commercial|trade desk|salesperson|salesman|merchandis\w*)\b/i],
 ["marketing",/\b(marketing|brand\w*|communications?|public relations|advertis\w*|social media|media planning|media buying|media solutions|crm|content market\w*|growth market\w*)\b/i],
 ["health",/\b(health\w*|medical|doctor|physician|nurs\w*|clinical|patient|pharmac\w*|dent\w*|surgeon|infection control|physiother\w*|radiolog\w*|hospital|psycholog\w*|therap\w*)\b/i],
 ["education",/\b(educat\w*|teacher|teaching|tutor\w*|lecturer|professor|academ\w*|curriculum|school|faculty|training|trainer|learning and development|instructor)\b/i],
 ["engineering",/\b(civil|mechanical|electrical|construction|architect\w*|engineer\w*|engineering|survey\w*|maintenance|technician|quantity surveyor|instrumentation)\b/i],
 ["technology",/\b(software|developer|programmer|backend|frontend|front.end|back.end|full.stack|devops|cloud|cyber\w*|it support|information technology|computer science|data engineer|machine learning|ai engineer|network engineer|web development|qa engineer|mobile engineer)\b/i],
 ["admin",/\b(admin\w*|operations|office|executive assistant|secretar\w*|receptionist|project manager|program\w* manager|program\w* associate|coordinator|management|business analyst|business operations)\b/i],
 ["customer",/\b(customer (service|support|success|experience|care|education)|support specialist|contact center|call center|technical support|service desk|client service)\b/i],
 ["hospitality",/\b(hotel|hospitality|chef|cook|restaurant|waiter|barista|housekeep\w*|food and beverage|front desk|travel|tourism|retail|store manager|cashier|fresh produce)\b/i],
 ["logistics",/\b(logistics|supply chain|warehouse|procurement|purchasing|driver|transport\w*|delivery|inventory|shipping|fleet|dispatch\w*|supply planning)\b/i],
 ["legal",/\b(legal|lawyer|counsel|paralegal|compliance|risk analyst|regulatory|governance)\b/i],
 ["research",/\b(research\w*|scientist|science|laborator\w*|data analyst|statistic\w*|chemist|biolog\w*|economist)\b/i],
 ["creative",/\b(design\w*|creative|graphic\w*|writer|editor|journal\w*|illustrat\w*|photograph\w*|videograph\w*|animat\w*|content creat\w*|content director|director . content|media planning|media buying|media solutions)\b/i],
 ["ngo",/\b(ngo|non.profit|humanitarian|social impact|development sector|community|esg|social enterprise|fundraising|program associate|impact investment)\b/i],
 ["manufacturing",/\b(manufactur\w*|production|quality control|quality assurance|factory|industrial|machine operator|electrician|welder|plumber|mechanic|skilled trade|assembly)\b/i],
 ["agriculture",/\b(agricultur\w*|agronom\w*|farm\w*|livestock|veterinar\w*|grain|crop\w*|horticultur\w*|trade desk g&o|commodit\w*)\b/i],
 ["government",/\b(government|public sector|civil service|municipal)\b/i]
];
export const CATEGORY_IDS = [...rules.map(([id])=>id),"other"];
export function categorize(title, department="", government=false) {
 const t=String(title||""), d=String(department||""), text=t+" "+d;
 const categories=rules.filter(([,regex])=>regex.test(text)).map(([id])=>id);
 if(categories.includes("technology")&&!/\b(civil|electrical|mechanical|construction|hardware|manufactur\w*|industrial)\b/i.test(text)){
   const idx=categories.indexOf("engineering");if(idx>=0)categories.splice(idx,1);
 }
 if(government&&!categories.includes("government"))categories.push("government");
 return categories.length?categories:["other"];
}

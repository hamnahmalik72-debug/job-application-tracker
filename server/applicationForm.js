const basicFields=new Set(["first_name","last_name","email","phone","resume","resume_text"]);
export function simpleForm(detail) {
  return Array.isArray(detail.questions) && detail.questions.every(q=>Array.isArray(q.fields)&&q.fields.length&&q.fields.some(f=>basicFields.has(f.name)&&f.name!=="resume_text")&&q.fields.every(f=>basicFields.has(f.name))) &&
    !detail.location_questions?.length && !detail.compliance?.length && !detail.demographic_questions && !detail.data_compliance?.length && !(detail.data_compliance && !Array.isArray(detail.data_compliance));
}

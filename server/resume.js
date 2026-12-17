export const MAX_RESUME = 2 * 1024 * 1024;
export function validateResume(name, content) {
  if (typeof name !== "string" || !/^[^/\\\x00-\x1f]{1,180}\.(pdf|docx)$/i.test(name) || typeof content !== "string" || content.length > Math.ceil(MAX_RESUME/3)*4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content) || content.length % 4 !== 0) return null;
  const data = Buffer.from(content,"base64");
  const pdf = name.toLowerCase().endsWith(".pdf");
  if (!data.length || data.length > MAX_RESUME || data.toString("base64")!==content) return null;
  if(pdf ? data.subarray(0,5).toString()!=="%PDF-" : data.subarray(0,4).toString("hex")!=="504b0304" || !data.includes(Buffer.from("word/document.xml")) || !data.includes(Buffer.from("[Content_Types].xml"))) return null;
  return {name,data,mime:pdf?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
}

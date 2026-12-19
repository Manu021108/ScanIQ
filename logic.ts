export type Page={original:string,uri:string,text:string}
export type Field={label:string,value:string,page:number,evidence:string,verified:boolean}
export type Doc={id:string,title:string,folder:string,tags:string,star:boolean,pages:Page[],fields:Field[],category:string,updated:number}
const types:Record<string,RegExp>={
 'Bank statement':/bank statement|closing balance/i,Identity:/aadhaar|passport|identity card/i,
 Invoice:/invoice|gstin/i,Receipt:/receipt|cash memo/i,Certificate:/certificate|awarded to/i,
 Resume:/resume|work experience/i,'Medical report':/patient|laboratory/i,Letter:/dear |sincerely/i,'Business card':/www\.|@/i}
export function analyze(pages:Page[]){
 const text=pages.map(p=>p.text).join('\n')
 const category=Object.keys(types).find(k=>types[k].test(text))||'General'
 const fields:Field[]=[]
 pages.forEach((p,i)=>p.text.split('\n').forEach(line=>{
 const pair=line.match(/^\s*([^:]{2,40}):\s*(.+)$/)
 const email=line.match(/[\w.+-]+@[\w.-]+\.\w+/)
 const amount=line.match(/^(grand total|total|subtotal|tax|discount)\s+(.+)$/i)
 const m=pair||amount
 if(m||email)fields.push({label:m?m[1].trim():'Email',value:m?m[2].trim():email![0],evidence:line,page:i+1,verified:false})
 }))
 return {category,fields}
}
export function matches(d:Doc,q:string){
 return q.trim().toLowerCase().split(/\s+/).every(w=>[d.title,d.tags,d.folder,d.category,...d.pages.map(p=>p.text),...d.fields.map(f=>f.value)].join(' ').toLowerCase().includes(w))
}
export function csv(fields:Field[]){
 return ['Field,Value,Page,Verified,Evidence',...fields.map(f=>[f.label,f.value,f.page,f.verified,f.evidence].map(x=>'"'+String(x).replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(','))].join('\r\n')
}

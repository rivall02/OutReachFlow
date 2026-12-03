import { resolveMx, lookup } from 'node:dns/promises';
import { db, id, log, type Institution } from './db';

const emailRe=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
async function publicUrl(raw:string) {
  const url=new URL(raw);
  if(!['https:','http:'].includes(url.protocol) || url.username || url.password || url.port && !['80','443'].includes(url.port)) throw new Error('URL sumber tidak aman.');
  const addresses=await lookup(url.hostname,{all:true});
  if(!addresses.length || addresses.some(({address})=>/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|fc|fd|fe80)/i.test(address))) throw new Error('Alamat sumber privat diblokir.');
  return url;
}
async function fetchText(raw:string) {
  const url=await publicUrl(raw);
  const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'OutreachFlow/0.1 (public contact discovery)'}});
  if(!response.ok || !response.headers.get('content-type')?.includes('text/html')) return '';
  const content=await response.text();
  return content.slice(0,500000);
}
async function search(name:string,social:string):Promise<string[]> {
  if(!process.env.SEARCH_API_KEY) return [];
  const query=encodeURIComponent(`${name} ${social} official contact email`);
  const response=await fetch(`https://api.search.brave.com/res/v1/web/search?q=${query}&count=5`,{headers:{'X-Subscription-Token':process.env.SEARCH_API_KEY,'Accept':'application/json'},signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw new Error(`Search API HTTP ${response.status}`);
  const data=await response.json() as {web?:{results?:{url:string}[]}};
  return (data.web?.results||[]).map(item=>item.url);
}
function extract(text:string) {
  const decoded=text.replace(/&#64;|&#x40;/gi,'@').replace(/\s\[at\]\s|\s\(at\)\s/gi,'@').replace(/\s\[dot\]\s|\s\(dot\)\s/gi,'.');
  return [...new Set((decoded.match(emailRe)||[]).map(x=>x.toLowerCase()).filter(x=>!x.endsWith('.png')&&!x.endsWith('.jpg')))];
}
export async function discover(row:Institution) {
  const sources:string[]=[];
  if(row.website) sources.push(row.website.startsWith('http')?row.website:`https://${row.website}`);
  if(row.social.startsWith('http')) sources.push(row.social);
  try { sources.push(...await search(row.name,row.social)); } catch(e) { log(row.batch_id,row.id,'discovery_warning',(e as Error).message); }
  const visited:string[]=[];
  const candidates:{email:string;url:string;confidence:string;verified:string}[]=[];
  if(row.email) {
    let verified='syntax only';
    try {if((await resolveMx(row.email.split('@')[1])).length) verified='syntax and MX';} catch {}
    candidates.push({email:row.email.toLowerCase(),url:'manual',confidence:'manual',verified});
  }
  for(const raw of [...new Set(sources)].slice(0,8)) {
    try {
      const url=await publicUrl(raw);
      const html=await fetchText(url.href);
      visited.push(url.href);
      for(const email of extract(html)) {
        const domain=email.split('@')[1];
        let verified='syntax only';
        try {if((await resolveMx(domain)).length) verified='syntax and MX';} catch {}
        const confidence=domain===url.hostname.replace(/^www\./,'')?'high':'medium';
        candidates.push({email,url:url.href,confidence,verified});
      }
    } catch(e) {log(row.batch_id,row.id,'source_warning',`${raw}: ${(e as Error).message}`);}
  }
  db.transaction(()=>{
    const insert=db.prepare('INSERT OR IGNORE INTO candidates(id,institution_id,email,source_url,source_type,confidence,verified) VALUES(?,?,?,?,?,?,?)');
    for(const candidate of candidates) insert.run(id(),row.id,candidate.email,candidate.url,candidate.url==='manual'?'manual':'public web',candidate.confidence,candidate.verified);
    const best=candidates.find(c=>c.confidence==='high')||candidates[0];
    db.prepare("UPDATE institutions SET email=?,source_url=?,confidence=?,verified=?,status=?,checked_sources=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(best?.email||null,best?.url||null,best?.confidence||'not found',best?.verified||'not found',best?'needs_review':'email_not_found',JSON.stringify(visited),row.id);
    log(row.batch_id,row.id,best?'email_found':'email_not_found',best?`${candidates.length} kandidat ditemukan; menunggu persetujuan.`:'Tidak ada alamat email publik ditemukan.');
  })();
}

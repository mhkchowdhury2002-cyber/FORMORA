const cors=o=>({"Access-Control-Allow-Origin":o||"*","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Content-Type":"application/json; charset=utf-8"});
const out=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:h});
const uid=()=>crypto.randomUUID();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
async function hashToken(t){return b64(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))}
async function authorized(req,env){const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return false;const hash=await hashToken(token),row=await env.DB.prepare("SELECT token_hash FROM admin_sessions WHERE token_hash=? AND expires_at>CURRENT_TIMESTAMP").bind(hash).first();return !!row}
async function ensureAuthTables(DB){await DB.prepare("CREATE TABLE IF NOT EXISTS admin_auth(id INTEGER PRIMARY KEY CHECK(id=1),salt TEXT NOT NULL,password_hash TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();await DB.prepare("CREATE TABLE IF NOT EXISTS admin_sessions(token_hash TEXT PRIMARY KEY,expires_at TEXT NOT NULL)").run()}
async function passwordHash(password,salt){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},key,256);return b64(bits)}

export default{async fetch(req,env){
 const h=cors(env.ALLOWED_ORIGIN||req.headers.get("Origin")||"*");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(!env.DB)return out({error:"D1 binding DB is missing"},500,h);
 await ensureAuthTables(env.DB);
 const u=new URL(req.url),p=u.pathname;
 try{
  if(p==="/api/health")return out({ok:true,service:"FORMORA API"},200,h);
  if(p==="/api/admin/status"&&req.method==="GET"){const row=await env.DB.prepare("SELECT id FROM admin_auth WHERE id=1").first();return out({configured:!!row},200,h);}
  if(p==="/api/admin/setup"&&req.method==="POST"){const existing=await env.DB.prepare("SELECT id FROM admin_auth WHERE id=1").first();if(existing)return out({error:"Admin password already exists"},409,h);const b=await req.json();if(typeof b.password!=="string"||b.password.length<12)return out({error:"Use at least 12 characters"},400,h);if(b.password!==b.confirmPassword)return out({error:"Passwords do not match"},400,h);const salt=b64(crypto.getRandomValues(new Uint8Array(16))),ph=await passwordHash(b.password,salt);await env.DB.prepare("INSERT INTO admin_auth(id,salt,password_hash) VALUES(1,?,?)").bind(salt,ph).run();return out({ok:true},201,h);}
  if(p==="/api/admin/login"&&req.method==="POST"){const b=await req.json(),row=await env.DB.prepare("SELECT salt,password_hash FROM admin_auth WHERE id=1").first();if(!row)return out({error:"Admin setup required"},428,h);if(await passwordHash(String(b.password||""),row.salt)!==row.password_hash)return out({error:"Incorrect password"},401,h);const token=b64(crypto.getRandomValues(new Uint8Array(32))),hash=await hashToken(token);await env.DB.prepare("INSERT INTO admin_sessions(token_hash,expires_at) VALUES(?,datetime('now','+7 days'))").bind(hash).run();return out({ok:true,token},200,h);}
  if(p==="/api/forms"&&req.method==="GET"){if(!(await authorized(req,env)))return out({error:"Unauthorized"},401,h);let {results=[]}=await env.DB.prepare("SELECT * FROM forms ORDER BY updated_at DESC").all();return out({forms:results.map(x=>({...x,status:x.status==="published"?"Published":"Draft",questions:JSON.parse(x.questions_json)}))},200,h);}
  if(p==="/api/forms"&&req.method==="POST"){if(!(await authorized(req,env)))return out({error:"Unauthorized"},401,h);let b=await req.json();if(!b.title||!Array.isArray(b.questions))return out({error:"Title and questions required"},400,h);let id=uid();await env.DB.prepare("INSERT INTO forms(id,title,description,status,questions_json) VALUES(?,?,?,?,?)").bind(id,b.title,b.description||"","draft",JSON.stringify(b.questions)).run();return out({ok:true,id},201,h);}
  let m=p.match(/^\/api\/forms\/([a-zA-Z0-9-]+)$/);
  if(m&&req.method==="GET"){let f=await env.DB.prepare("SELECT * FROM forms WHERE id=? AND status='published'").bind(m[1]).first();return f?out({form:{...f,status:"Published",questions:JSON.parse(f.questions_json)}},200,h):out({error:"Not found"},404,h);}
  if(m&&req.method==="PUT"){if(!(await authorized(req,env)))return out({error:"Unauthorized"},401,h);let b=await req.json();await env.DB.prepare("UPDATE forms SET title=?,description=?,status=?,questions_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.title,b.description||"",b.status==="Published"?"published":"draft",JSON.stringify(b.questions||[]),m[1]).run();return out({ok:true},200,h);}
  if(m&&req.method==="DELETE"){if(!(await authorized(req,env)))return out({error:"Unauthorized"},401,h);await env.DB.prepare("DELETE FROM responses WHERE form_id=?").bind(m[1]).run();await env.DB.prepare("DELETE FROM forms WHERE id=?").bind(m[1]).run();return out({ok:true},200,h);}
  let r=p.match(/^\/api\/forms\/([a-zA-Z0-9-]+)\/responses$/);
  if(r&&req.method==="POST"){let f=await env.DB.prepare("SELECT id FROM forms WHERE id=? AND status='published'").bind(r[1]).first();if(!f)return out({error:"Form unavailable"},404,h);let b=await req.json(),id=uid();await env.DB.prepare("INSERT INTO responses(id,form_id,answers_json) VALUES(?,?,?)").bind(id,f.id,JSON.stringify(b.answers||{})).run();return out({ok:true,id},201,h);}
  if(p==="/api/responses"&&req.method==="GET"){if(!(await authorized(req,env)))return out({error:"Unauthorized"},401,h);let {results=[]}=await env.DB.prepare("SELECT * FROM responses ORDER BY submitted_at DESC").all();return out({responses:results.map(x=>({id:x.id,formId:x.form_id,answers:JSON.parse(x.answers_json),date:x.submitted_at}))},200,h);}
  return out({error:"Route not found"},404,h);
 }catch(e){return out({error:"Server error",detail:env.DEBUG_ERRORS==="true"?String(e):undefined},500,h);}
}};
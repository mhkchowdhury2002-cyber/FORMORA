const cors=o=>({"Access-Control-Allow-Origin":o||"*","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Content-Type":"application/json; charset=utf-8"});
const out=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:h});
const uid=()=>crypto.randomUUID();
function authorized(req,env){const a=req.headers.get("Authorization")||"";return !!env.ADMIN_PASSWORD&&a==="Bearer "+env.ADMIN_PASSWORD;}
export default{async fetch(req,env){
 const h=cors(env.ALLOWED_ORIGIN||req.headers.get("Origin")||"*");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(!env.DB)return out({error:"D1 binding DB is missing"},500,h);
 const u=new URL(req.url),p=u.pathname;
 try{
  if(p==="/api/health")return out({ok:true,service:"FORMORA API"},200,h);
  if(p==="/api/admin/login"&&req.method==="POST"){const b=await req.json();if(!env.ADMIN_PASSWORD)return out({error:"Admin password is not configured"},503,h);if(b.password!==env.ADMIN_PASSWORD)return out({error:"Incorrect password"},401,h);return out({ok:true,token:env.ADMIN_PASSWORD},200,h);}
  if(p==="/api/forms"&&req.method==="GET"){if(!authorized(req,env))return out({error:"Unauthorized"},401,h);let {results=[]}=await env.DB.prepare("SELECT * FROM forms ORDER BY updated_at DESC").all();return out({forms:results.map(x=>({...x,status:x.status==="published"?"Published":"Draft",questions:JSON.parse(x.questions_json)}))},200,h);}
  if(p==="/api/forms"&&req.method==="POST"){if(!authorized(req,env))return out({error:"Unauthorized"},401,h);let b=await req.json();if(!b.title||!Array.isArray(b.questions))return out({error:"Title and questions required"},400,h);let id=uid();await env.DB.prepare("INSERT INTO forms(id,title,description,status,questions_json) VALUES(?,?,?,?,?)").bind(id,b.title,b.description||"","draft",JSON.stringify(b.questions)).run();return out({ok:true,id},201,h);}
  let m=p.match(/^\/api\/forms\/([a-zA-Z0-9-]+)$/);
  if(m&&req.method==="GET"){let f=await env.DB.prepare("SELECT * FROM forms WHERE id=? AND status='published'").bind(m[1]).first();return f?out({form:{...f,status:"Published",questions:JSON.parse(f.questions_json)}},200,h):out({error:"Not found"},404,h);}
  if(m&&req.method==="PUT"){if(!authorized(req,env))return out({error:"Unauthorized"},401,h);let b=await req.json();await env.DB.prepare("UPDATE forms SET title=?,description=?,status=?,questions_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.title,b.description||"",b.status==="Published"?"published":"draft",JSON.stringify(b.questions||[]),m[1]).run();return out({ok:true},200,h);}
  if(m&&req.method==="DELETE"){if(!authorized(req,env))return out({error:"Unauthorized"},401,h);await env.DB.prepare("DELETE FROM forms WHERE id=?").bind(m[1]).run();return out({ok:true},200,h);}
  let r=p.match(/^\/api\/forms\/([a-zA-Z0-9-]+)\/responses$/);
  if(r&&req.method==="POST"){let f=await env.DB.prepare("SELECT id FROM forms WHERE id=? AND status='published'").bind(r[1]).first();if(!f)return out({error:"Form unavailable"},404,h);let b=await req.json(),id=uid();await env.DB.prepare("INSERT INTO responses(id,form_id,answers_json) VALUES(?,?,?)").bind(id,f.id,JSON.stringify(b.answers||{})).run();return out({ok:true,id},201,h);}
  if(p==="/api/responses"&&req.method==="GET"){if(!authorized(req,env))return out({error:"Unauthorized"},401,h);let {results=[]}=await env.DB.prepare("SELECT * FROM responses ORDER BY submitted_at DESC").all();return out({responses:results.map(x=>({id:x.id,formId:x.form_id,answers:JSON.parse(x.answers_json),date:x.submitted_at}))},200,h);}
  return out({error:"Route not found"},404,h);
 }catch(e){return out({error:"Server error",detail:env.DEBUG_ERRORS==="true"?String(e):undefined},500,h);}
}};
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const BUCKET="nautica-documentacion", MAX_BYTES=50*1024*1024;
const ALLOWED=["astronomia/","mareas/","puertos/","derroteros/","faros/","cartografia/","catalogos/","documentacion/"];
function out(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});}
Deno.serve(async(req:Request)=>{
 if(!["GET","POST"].includes(req.method))return out({error:"method_not_allowed"},405);
 const expected=Deno.env.get("NAUTICA_UPLOAD_TOKEN");if(!expected)return out({error:"uploader_not_configured"},503);
 const a=req.headers.get("authorization")??"",s=a.startsWith("Bearer ")?a.slice(7):"";
 if(!s||s.length!==expected.length)return out({error:"unauthorized"},401);
 let d=0;for(let i=0;i<expected.length;i++)d|=expected.charCodeAt(i)^s.charCodeAt(i);if(d!==0)return out({error:"unauthorized"},401);
 const raw=Deno.env.get("SUPABASE_SECRET_KEYS"),key=raw?JSON.parse(raw).default:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),url=Deno.env.get("SUPABASE_URL");
 if(!key||!url)return out({error:"supabase_admin_credentials_unavailable"},503);
 const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 if(req.method==="GET"){
  const prefix=new URL(req.url).searchParams.get("prefix")??"";
  if(prefix.startsWith("/")||prefix.includes("..")||prefix.includes("\\")||prefix.length>200)return out({error:"invalid_prefix"},400);
  const {data,error}=await sb.storage.from(BUCKET).list(prefix,{limit:1000,sortBy:{column:"name",order:"asc"}});
  if(error)return out({error:"storage_list_failed",detail:error.message},400);
  return out({ok:true,bucket:BUCKET,prefix,objects:(data??[]).map(x=>({name:x.name,id:x.id,metadata:x.metadata}))});
 }
 const path=(req.headers.get("x-upload-path")??"").trim();
 if(!path||path.startsWith("/")||path.includes("..")||path.includes("\\")||!ALLOWED.some(p=>path.startsWith(p)))return out({error:"invalid_path"},400);
 const type=(req.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
 if(!new Set(["application/pdf","application/json","text/csv","text/plain"]).has(type))return out({error:"unsupported_content_type"},415);
 const bytes=new Uint8Array(await req.arrayBuffer());if(!bytes.length||bytes.length>MAX_BYTES)return out({error:"invalid_file_size",max_bytes:MAX_BYTES},413);
 const {data,error}=await sb.storage.from(BUCKET).upload(path,bytes,{contentType:type,upsert:req.headers.get("x-overwrite")==="true",cacheControl:"3600"});
 if(error)return out({error:"storage_upload_failed",detail:error.message},400);
 return out({ok:true,bucket:BUCKET,path:data.path,bytes:bytes.length,content_type:type},201);
});
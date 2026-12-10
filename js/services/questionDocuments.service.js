import { getSupabase } from './supabaseClient.js';
import { logger } from '../utils/logger.js';
const BUCKET='nautica-documentacion';
export const QuestionDocumentsService={
 async getForQuestion(questionId){
  const id=Number(questionId); if(!Number.isSafeInteger(id)||id<=0)return[];
  const supabase=getSupabase(); if(!supabase)return[];
  const {data,error}=await supabase.from('question_document_fragments')
   .select('id,page_start,page_end,fragment_title,fragment_type,sort_order,document:nautical_documents!inner(id,title,description,storage_path,publication_year,edition,issuing_authority,usage_rights)')
   .eq('question_id',id).eq('verification_status','verified').order('sort_order');
  if(error){if(error.code!=='42P01'&&error.code!=='PGRST205')logger.warn('No se pudieron cargar los documentos:',error);return[];}
  const out=[];
  for(const item of data||[]){
   const d=item.document;if(!d?.storage_path||!['publico','uso_autorizado'].includes(d.usage_rights))continue;
   const {data:signed,error:signError}=await supabase.storage.from(BUCKET).createSignedUrl(d.storage_path,900);
   if(signError||!signed?.signedUrl){logger.warn('No se pudo abrir un documento autorizado:',signError);continue;}
   out.push({id:item.id,pageStart:item.page_start,pageEnd:item.page_end||item.page_start,title:item.fragment_title||d.title,documentTitle:d.title,publicationYear:d.publication_year,edition:d.edition,authority:d.issuing_authority,signedUrl:signed.signedUrl});
  }return out;
 }
};
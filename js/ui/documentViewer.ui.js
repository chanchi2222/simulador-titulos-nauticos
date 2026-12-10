import {QuestionDocumentsService} from '../services/questionDocuments.service.js';
import {showToast} from './toast.ui.js';
let activeDialog=null;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function close(){activeDialog?.remove();activeDialog=null;document.body.classList.remove('qdoc-modal-open');}
export async function openQuestionDocumentViewer(question,number){
 if(!question?.id)return showToast('Esta pregunta todavía no tiene documentación vinculada.','info');
 showToast('Buscando documentación verificada…','info',1800);
 const fragments=await QuestionDocumentsService.getForQuestion(question.id);
 if(!fragments.length)return showToast(question.needs_material?'La documentación está pendiente de verificar o de autorización.':'No hay fragmentos verificados para esta pregunta.','info',5000);
 close();
 const backdrop=el('div','qdoc-backdrop'),panel=el('section','qdoc-panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
 const header=el('header','qdoc-header'),heading=el('div','qdoc-heading');heading.append(el('p','qdoc-eyebrow','DOCUMENTACIÓN DE LA PREGUNTA'),el('h2','qdoc-title',`Pregunta ${number||''}`.trim()));
 const closeBtn=el('button','qdoc-close','×');closeBtn.type='button';closeBtn.setAttribute('aria-label','Cerrar visor');closeBtn.onclick=close;header.append(heading,closeBtn);
 const body=el('div','qdoc-body');body.append(el('p','qdoc-intro','Consulta el documento original. La página indicada se abre directamente; utiliza los controles del lector PDF para ampliar y desplazarte.'));
 fragments.forEach(f=>{const card=el('article','qdoc-document'),top=el('div','qdoc-document-top'),title=el('div','qdoc-document-title-wrap');title.append(el('h3','qdoc-document-title',f.title));const meta=[f.publicationYear,f.edition,f.authority].filter(Boolean).join(' · ');if(meta)title.append(el('p','qdoc-meta',meta));const pages=f.pageEnd>f.pageStart?`Páginas ${f.pageStart}–${f.pageEnd}`:`Página ${f.pageStart}`;top.append(title,el('span','qdoc-page-label',pages));const frame=el('iframe','qdoc-frame');frame.title=`${f.documentTitle}, ${pages}`;frame.loading='lazy';frame.referrerPolicy='no-referrer';frame.src=`${f.signedUrl}#page=${f.pageStart}&zoom=page-fit`;const actions=el('div','qdoc-actions'),open=el('button','qdoc-open-button','Abrir PDF completo');open.type='button';open.onclick=()=>{if(!window.open(f.signedUrl,'_blank','noopener,noreferrer'))showToast('El navegador ha bloqueado la pestaña nueva.','warning');};actions.append(open);card.append(top,frame,actions);body.append(card);});
 panel.append(header,body);backdrop.append(panel);backdrop.addEventListener('click',e=>{if(e.target===backdrop)close();});backdrop.addEventListener('keydown',e=>{if(e.key==='Escape')close();});document.body.append(backdrop);document.body.classList.add('qdoc-modal-open');activeDialog=backdrop;closeBtn.focus();
}
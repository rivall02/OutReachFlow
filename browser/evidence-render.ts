import html2canvas from 'html2canvas';
import {jsPDF} from 'jspdf';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {Verified} from './google';

GlobalWorkerOptions.workerSrc=pdfWorker;
const canvas=(width:number,height:number)=>{const element=document.createElement('canvas');element.width=width;element.height=height;return element;};
function line(parent:HTMLElement,label:string,value:string){const row=document.createElement('div');row.style.marginBottom='6px';const title=document.createElement('strong');title.textContent=`${label}: `;row.append(title,document.createTextNode(value));parent.append(row);}

export async function renderEvidence(message:Verified):Promise<Blob>{
  const page=document.createElement('article');page.setAttribute('aria-hidden','true');
  Object.assign(page.style,{position:'fixed',top:'0',left:'0',zIndex:'-100',width:'794px',padding:'64px',background:'#fff',color:'#1c3029',font:'16px/1.55 Arial, Helvetica, sans-serif',overflowWrap:'anywhere',pointerEvents:'none'});
  const title=document.createElement('h1');title.textContent=message.subject;Object.assign(title.style,{fontSize:'29px',lineHeight:'1.2',margin:'0 0 24px'});page.append(title);
  const meta=document.createElement('div');Object.assign(meta.style,{borderBottom:'1px solid #dce5df',paddingBottom:'18px',marginBottom:'22px'});
  line(meta,'Pengirim',message.sender);line(meta,'Penerima',message.recipient);line(meta,'Dikirim',new Date(message.sentAt).toLocaleString('id-ID'));page.append(meta);
  const body=document.createElement('div');body.textContent=message.text;Object.assign(body.style,{whiteSpace:'pre-wrap',lineHeight:'1.6'});page.append(body);
  const attachments=document.createElement('div');Object.assign(attachments.style,{borderTop:'1px solid #dce5df',marginTop:'28px',paddingTop:'18px'});line(attachments,'Lampiran',message.attachments.join(', ')||'Tidak ada');page.append(attachments);
  const ids=document.createElement('div');Object.assign(ids.style,{fontSize:'11px',color:'#61776b',borderTop:'1px solid #dce5df',marginTop:'24px',paddingTop:'14px'});line(ids,'Gmail message ID',message.gmailMessageId);line(ids,'RFC Message-ID',message.rfcMessageId||'Tidak tersedia');page.append(ids);
  document.body.append(page);
  let source:HTMLCanvasElement;
  try{source=await html2canvas(page,{backgroundColor:'#fff',scale:1.25,logging:false,useCORS:false});}finally{page.remove();}
  if(source.height>24000)throw new Error('Pesan terlalu panjang untuk bukti PNG pada browser ini.');
  const sliceHeight=Math.floor(source.width*297/210),count=Math.ceil(source.height/sliceHeight);
  if(count>12)throw new Error('Pesan melebihi batas 12 halaman bukti PDF.');
  const pdf=new jsPDF({unit:'mm',format:'a4',compress:true});
  for(let i=0;i<count;i++){
    if(i)pdf.addPage();
    const height=Math.min(sliceHeight,source.height-i*sliceHeight),part=canvas(source.width,height),context=part.getContext('2d');if(!context)throw new Error('Canvas PDF tidak tersedia.');
    context.fillStyle='#fff';context.fillRect(0,0,part.width,part.height);context.drawImage(source,0,i*sliceHeight,source.width,height,0,0,source.width,height);
    pdf.addImage(part.toDataURL('image/png'),'PNG',0,0,210,210*height/source.width);
  }
  const loadingTask=getDocument({data:new Uint8Array(pdf.output('arraybuffer'))});
  const documentPdf=await loadingTask.promise;
  try{
    const pages:HTMLCanvasElement[]=[];
    for(let i=1;i<=documentPdf.numPages;i++){
      const pdfPage=await documentPdf.getPage(i),viewport=pdfPage.getViewport({scale:1.5}),element=canvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),context=element.getContext('2d');
      if(!context)throw new Error('Canvas PNG tidak tersedia.');
      await pdfPage.render({canvasContext:context,viewport,canvas:element}).promise;pages.push(element);
    }
    const last=pages[pages.length-1],lastContext=last.getContext('2d');if(!lastContext)throw new Error('Canvas halaman akhir tidak tersedia.');
    const pixels=lastContext.getImageData(0,0,last.width,last.height).data;let contentRow=0;
    for(let row=last.height-1;row>=0;row--){let ink=false;for(let x=0;x<last.width;x+=2){const offset=(row*last.width+x)*4;if(pixels[offset]<245||pixels[offset+1]<245||pixels[offset+2]<245){ink=true;break;}}if(ink){contentRow=row;break;}}
    const cropHeight=Math.min(last.height,Math.max(180,contentRow+56));
    const output=canvas(Math.max(...pages.map(p=>p.width)),pages.slice(0,-1).reduce((n,p)=>n+p.height,0)+cropHeight),context=output.getContext('2d');if(!context)throw new Error('Canvas gabungan tidak tersedia.');
    context.fillStyle='#fff';context.fillRect(0,0,output.width,output.height);let y=0;for(let i=0;i<pages.length;i++){const item=pages[i],height=i===pages.length-1?cropHeight:item.height;context.drawImage(item,0,0,item.width,height,0,y,item.width,height);y+=height;}
    return await new Promise<Blob>((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(new Error('Gagal membuat PNG bukti.')),'image/png'));
  }finally{await loadingTask.destroy();}
}

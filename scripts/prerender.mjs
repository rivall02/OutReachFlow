import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';

const dist=resolve('dist');
const index=await readFile(resolve(dist,'index.html'),'utf8');
const root='<div id="root"></div>';
if(!index.includes(root))throw new Error('Elemen root tidak ditemukan pada hasil build.');

const server=await createServer({configFile:resolve('vite.config.ts'),server:{middlewareMode:true},appType:'custom'});
try{
  const {Landing}=await server.ssrLoadModule('/Landing.tsx');
  const homepage=renderToStaticMarkup(React.createElement(Landing));
  await writeFile(resolve(dist,'index.html'),index.replace(root,`<div id="root">${homepage}</div>`));
  const {Legal}=await server.ssrLoadModule('/Legal.tsx');
  for(const kind of ['privacy','terms']){
    const content=renderToStaticMarkup(React.createElement(Legal,{kind}));
    const title=kind==='privacy'?'Kebijakan Privasi':'Ketentuan Layanan';
    const page=index.replace('<title>OutreachFlow</title>',`<title>${title} — OutreachFlow</title>`).replace(root,`<div id="root">${content}</div>`);
    await writeFile(resolve(dist,`${kind}.html`),page);
  }
}finally{
  await server.close();
}

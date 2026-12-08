import {defineConfig,loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  return {root:path.resolve('browser'),plugins:[react()],base:'/',define:{'import.meta.env.VITE_GOOGLE_CLIENT_ID':JSON.stringify(env.VITE_GOOGLE_CLIENT_ID||env.GOOGLE_CLIENT_ID||'')},build:{outDir:path.resolve('dist'),emptyOutDir:true}};
});

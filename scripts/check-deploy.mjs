const required=['APP_DOMAIN','APP_URL','ALLOWED_GOOGLE_EMAILS','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','APP_ENCRYPTION_KEY'];
const missing=required.filter(key=>!process.env[key]?.trim());
if(missing.length) throw new Error(`Konfigurasi deploy belum lengkap: ${missing.join(', ')}`);
if(process.env.NODE_ENV!=='production') throw new Error('NODE_ENV harus production.');
if(process.env.APP_ENCRYPTION_KEY.length<32) throw new Error('APP_ENCRYPTION_KEY minimal 32 karakter.');
const appUrl=new URL(process.env.APP_URL);
if(appUrl.protocol!=='https:'||appUrl.hostname!==process.env.APP_DOMAIN||appUrl.pathname!=='/'||appUrl.search||appUrl.hash) throw new Error('APP_URL harus https://APP_DOMAIN tanpa path tambahan.');
if(!process.env.ALLOWED_GOOGLE_EMAILS.split(',').some(email=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))) throw new Error('ALLOWED_GOOGLE_EMAILS harus berisi minimal satu alamat email valid.');

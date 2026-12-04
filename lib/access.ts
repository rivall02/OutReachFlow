export function googleAccountAllowed(email:string, environment:string|undefined, allowlist:string|undefined) {
  if(environment!=='production') return true;
  return (allowlist||'').split(',').some(allowed=>allowed.trim().toLowerCase()===email.toLowerCase());
}

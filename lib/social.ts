export const socialPlatforms = [
  { value: 'instagram', label: 'Instagram', host: 'www.instagram.com', prefix: '' },
  { value: 'facebook', label: 'Facebook', host: 'www.facebook.com', prefix: '' },
  { value: 'tiktok', label: 'TikTok', host: 'www.tiktok.com', prefix: '@' },
  { value: 'linkedin', label: 'LinkedIn perusahaan', host: 'www.linkedin.com', prefix: 'company/' },
  { value: 'x', label: 'X', host: 'x.com', prefix: '' },
  { value: 'youtube', label: 'YouTube', host: 'www.youtube.com', prefix: '@' },
] as const;

export type SocialPlatform = (typeof socialPlatforms)[number]['value'] | 'url' | '';

export function applyPlatformToRows<T extends { platform: SocialPlatform }>(rows: T[], platform: SocialPlatform): T[] {
  return rows.map(row => ({ ...row, platform }));
}

const userPattern: Record<Exclude<SocialPlatform, 'url' | ''>, RegExp> = {
  instagram: /^[a-zA-Z0-9._]{1,30}$/,
  facebook: /^[a-zA-Z0-9.]{1,50}$/,
  tiktok: /^[a-zA-Z0-9._]{2,24}$/,
  linkedin: /^[a-zA-Z0-9-]{2,100}$/,
  x: /^[a-zA-Z0-9_]{1,15}$/,
  youtube: /^[a-zA-Z0-9._-]{3,30}$/,
};

export function socialProfileUrl(platform: SocialPlatform, input: string): string {
  const value = input.trim();
  if (!platform) throw new Error('Pilih platform media sosial.');
  if (!value) throw new Error('Isi username atau URL media sosial.');
  if (platform === 'url') {
    let url: URL;
    try { url = new URL(value); } catch { throw new Error('Masukkan URL media sosial lengkap, dimulai dengan https://.'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('URL media sosial harus memakai HTTPS tanpa kredensial atau port.');
    return url.href;
  }

  const selected = socialPlatforms.find(item => item.value === platform)!;
  let username = value;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try { url = new URL(value); } catch { throw new Error(`URL ${selected.label} tidak valid.`); }
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || (host !== selected.host && host !== selected.host.replace(/^www\./, ''))) throw new Error(`URL harus berasal dari ${selected.host}.`);
    let path: string;
    try { path = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, ''); } catch { throw new Error(`URL ${selected.label} tidak valid.`); }
    username = path.startsWith(selected.prefix) ? path.slice(selected.prefix.length) : path;
  }
  username = username.replace(/^@/, '');
  if (!userPattern[platform].test(username)) throw new Error(`Username ${selected.label} tidak valid. Isi username profil, bukan nama tampilan.`);
  return `https://${selected.host}/${selected.prefix}${encodeURIComponent(username)}/`;
}

export function importedSocial(value: string): { platform: SocialPlatform; account: string } {
  const account = value.trim();
  if (!account) return { platform: '', account: '' };
  return { platform: /^https?:\/\//i.test(account) ? 'url' : '', account };
}

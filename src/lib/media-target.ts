export function isSafeMediaTarget(target: string): boolean {
 try {const u = new URL(target); const h=u.hostname.toLowerCase();
 return u.protocol==='https:' && !u.username && !u.password && (!u.port || u.port==='443') && h.includes('.') && !/^\d/.test(h) && !h.includes(':') && !['localhost','metadata.google.internal'].includes(h) && !/\.(local|internal|localhost|test)$/.test(h);
 } catch {return false;}
}

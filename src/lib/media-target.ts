export function isSafeMediaTarget(target: string): boolean {
 try {const u = new URL(target); const h=u.hostname.toLowerCase();
 return u.protocol==='https:' && !u.username && !u.password && (!u.port || u.port==='443') && h.includes('.') && !/^\d/.test(h) && !h.includes(':') && !['localhost','metadata.google.internal'].includes(h) && !/\.(local|internal|localhost|test)$/.test(h);
 } catch {return false;}
}

/** The relay only contacts the one server origin saved in the caller's own account settings. */
export function isRegisteredMediaTarget(target: string, registeredOrigin: string | null | undefined): boolean {
 if (!registeredOrigin || !isSafeMediaTarget(target) || !isSafeMediaTarget(registeredOrigin)) return false;
 try { return new URL(target).origin === new URL(registeredOrigin).origin; } catch { return false; }
}

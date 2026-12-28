import { describe, expect, it } from 'vitest';
import { isSafeMediaTarget } from './media-target';
describe('media proxy destinations',()=>{
 it('accepts public HTTPS media servers',()=>expect(isSafeMediaTarget('https://music.example.com/rest/ping')).toBe(true));
 it.each(['http://music.example.com','https://127.0.0.1','https://10.0.0.1','https://[::1]','https://localhost','https://metadata.google.internal','https://music.local','https://user:password@example.com','https://example.com:8000','invalid'])('rejects unsafe target %s',(url)=>expect(isSafeMediaTarget(url)).toBe(false));
});

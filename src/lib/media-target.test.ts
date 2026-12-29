import { describe, expect, it } from 'vitest';
import { isRegisteredMediaTarget, isSafeMediaTarget } from './media-target';
describe('media proxy destinations',()=>{
 it('accepts public HTTPS media servers',()=>expect(isSafeMediaTarget('https://music.example.com/rest/ping')).toBe(true));
 it.each(['http://music.example.com','https://127.0.0.1','https://10.0.0.1','https://[::1]','https://localhost','https://metadata.google.internal','https://music.local','https://user:password@example.com','https://example.com:8000','invalid'])('rejects unsafe target %s',(url)=>expect(isSafeMediaTarget(url)).toBe(false));
});
describe('media proxy registered server',()=>{
 it('accepts the server saved in the account',()=>expect(isRegisteredMediaTarget('https://music.example.com/rest/ping','https://music.example.com')).toBe(true));
 it('rejects any other host',()=>expect(isRegisteredMediaTarget('https://other.example.org/rest/ping','https://music.example.com')).toBe(false));
 it('rejects lookalike hosts',()=>expect(isRegisteredMediaTarget('https://music.example.com.evil.org/x','https://music.example.com')).toBe(false));
 it('rejects every target when no server is saved',()=>expect(isRegisteredMediaTarget('https://music.example.com/rest/ping',null)).toBe(false));
 it('rejects an unsafe saved server',()=>expect(isRegisteredMediaTarget('https://10.0.0.1/x','https://10.0.0.1')).toBe(false));
});

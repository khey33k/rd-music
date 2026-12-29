import { describe, expect, it, vi, beforeEach } from 'vitest';
const from=vi.hoisted(()=>vi.fn());
vi.mock('./supabaseClient',()=>({supabase:{from}}));
import { fetchCloudLibrary, pushSharedTracks } from './cloudSync';
import type { Track } from '../types/music';
beforeEach(()=>from.mockReset());
describe('Cloud synchronization',()=>{
 it('continues after a short non-empty catalogue page',async()=>{
  const range=vi.fn().mockResolvedValueOnce({data:[{track_id:'a',title:'A',artist:'B'}],error:null}).mockResolvedValueOnce({data:[],error:null});
  const query:any={select:()=>query,order:()=>query,range,eq:()=>query,maybeSingle:()=>Promise.resolve({data:null,error:null}),then:(resolve:any)=>resolve({data:[],error:null})};
  from.mockReturnValue(query);
  const library=await fetchCloudLibrary('user-a');
  expect(library.tracks).toHaveLength(1);
  expect(range.mock.calls).toEqual([[0,999],[1,1000]]);
 });
 it('reads only the signed-in account’s own tracks',async()=>{
  const eq=vi.fn();
  const query:any={select:()=>query,order:()=>query,range:()=>Promise.resolve({data:[],error:null}),eq:(...a:unknown[])=>{eq(...a);return query;},maybeSingle:()=>Promise.resolve({data:null,error:null}),then:(resolve:any)=>resolve({data:[],error:null})};
  from.mockImplementation(()=>query);
  await fetchCloudLibrary('user-a');
  expect(eq).toHaveBeenCalledWith('added_by','user-a');
 });
 it('saves tracks as the account’s own copy, never onto another account’s row',async()=>{
  const upsert=vi.fn().mockResolvedValue({error:null});
  from.mockReturnValue({upsert});
  const track=(id:string):Track=>({id,title:id,artist:'Artist',album:'Album',artworkUrl:'',audioUrl:'',duration:1,source:'telegram',telegramFileId:id});
  await pushSharedTracks('mine',[track('a'),track('b')]);
  expect(upsert.mock.calls[0]?.[0].map((row:{added_by:string})=>row.added_by)).toEqual(['mine','mine']);
  expect(upsert.mock.calls[0]?.[1]).toEqual({onConflict:'added_by,track_id'});
 });
});

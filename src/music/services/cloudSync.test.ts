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
 it('does not overwrite another contributor’s shared track',async()=>{
  const upsert=vi.fn().mockResolvedValue({error:null});
  from.mockReturnValue({select:()=>({in:()=>Promise.resolve({data:[{track_id:'foreign',added_by:'other'}],error:null})}),upsert});
  const track=(id:string):Track=>({id,title:id,artist:'Artist',album:'Album',artworkUrl:'',audioUrl:'',duration:1,source:'telegram',telegramFileId:id});
  await pushSharedTracks('mine',[track('foreign'),track('new')]);
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(upsert.mock.calls[0]?.[0].map((row:{track_id:string})=>row.track_id)).toEqual(['new']);
 });
});

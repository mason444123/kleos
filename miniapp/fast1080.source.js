import {Input, ALL_FORMATS, BlobSource, Output, StreamTarget, Mp4OutputFormat, Conversion, Quality} from 'mediabunny';
const PREFIX='kleos-fast1080-v1-';
const validKey = key => typeof key === 'string' && /^kleos-fast1080-v1-[0-9a-f]{32}\.mp4$/.test(key);
async function directory(){if(!navigator.storage?.getDirectory) throw Error('OPFS_UNAVAILABLE');return navigator.storage.getDirectory();}
async function getSaved(key){if(!validKey(key))return null;try {const root=await directory();return await (await root.getFileHandle(key)).getFile();} catch (_) {return null;}}
async function removeSaved(key){if(!validKey(key))return;try{const root=await directory();await root.removeEntry(key);}catch(_) {}}
function randomKey(){const x=new Uint8Array(16);crypto.getRandomValues(x);return PREFIX+[...x].map(n=>n.toString(16).padStart(2,'0')).join('')+'.mp4';}
async function prepare(file,options={}){
 const report=typeof options.onProgress==='function'?options.onProgress:()=>{};
 const original=reason=>({kind:'original',file,reason});
 if(options.mode==='original')return original('requested');
 if(!globalThis.VideoEncoder || !globalThis.VideoDecoder || !navigator.storage?.getDirectory)return original('unsupported');
 const cap=options.maxShortSide||1080;
 let input,output,key,writer;
 try {
  input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)});
  const videos=await input.getVideoTracks(), audios=await input.getAudioTracks();
  if(videos.length!==1 || audios.length>1)return original('tracks');
  const [width,height]=await Promise.all([videos[0].getDisplayWidth(),videos[0].getDisplayHeight()]);
  if(!width||!height)return original('dimensions');
  if(Math.min(width,height)<=cap)return original('already_small');
  const root=await directory();key=randomKey();const handle=await root.getFileHandle(key,{create:true});writer=await handle.createWritable();
  const writable=new WritableStream({async write(chunk){await writer.write({type:'write',position:chunk.position,data:chunk.data});},async close(){await writer.close();writer=null;},async abort(){if(writer){await writer.abort();writer=null;}}});
  output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:new StreamTarget(writable,{chunked:true,chunkSize:1024*1024})});
  const dim=width<height?{width:cap}:{height:cap};
  const conversion=await Conversion.init({input,output,tracks:'all',showWarnings:false,video:{...dim,codec:'avc',quality:new Quality({bitrate:3_000_000}),hardwareAcceleration:'no-preference',allowTransformationMetadata:false},audio:{codec:'aac'}});
  if(!conversion.isValid || conversion.discardedTracks.length){await output.cancel();writer=null;await removeSaved(key);key=null;return original('unsupported_tracks');}
  conversion.onProgress=p=>report(Math.max(0,Math.min(99,Math.floor(p*100))));
  await conversion.execute();writer=null;
  const result=await handle.getFile();
  const check=new Input({formats:ALL_FORMATS,source:new BlobSource(result)});
  try {const [vs,as,srcDuration,dstDuration]=await Promise.all([check.getVideoTracks(),check.getAudioTracks(),input.computeDuration(),check.computeDuration()]);if(vs.length!==videos.length||as.length!==audios.length||!Number.isFinite(dstDuration)||Math.abs(dstDuration-srcDuration)>0.25)throw Error('OUTPUT_TRACKS');const [ow,oh]=await Promise.all([vs[0].getDisplayWidth(),vs[0].getDisplayHeight()]);if(Math.min(ow,oh)>cap+2||Math.abs((ow/oh)/(width/height)-1)>0.02)throw Error('OUTPUT_DIMENSIONS');} finally {check.dispose();}
  if(result.size>=file.size){await removeSaved(key);key=null;return original('not_smaller');}
  report(100);return {kind:'compressed',file:result,storageKey:key,details:{width,height}};
 } catch(e){if(output)try{await output.cancel();}catch(_){} if(writer)try{await writer.abort();}catch(_){} if(key)await removeSaved(key);return original('conversion_failed');}
 finally {input?.dispose();}
}
globalThis.KleosFast1080={prepare,getSaved,removeSaved};

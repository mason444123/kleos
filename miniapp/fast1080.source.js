import {Input, ALL_FORMATS, BlobSource, Output, StreamTarget, Mp4OutputFormat, Conversion, Quality} from 'mediabunny';
const PREFIX='kleos-fast1080-v1-';
const validKey = key => typeof key === 'string' && /^kleos-fast1080-v1-[0-9a-f]{32}\.mp4$/.test(key);
async function directory(){if(!navigator.storage?.getDirectory) throw Error('OPFS_UNAVAILABLE');return navigator.storage.getDirectory();}
async function getSaved(key){if(!validKey(key))return null;try {const root=await directory();return await (await root.getFileHandle(key)).getFile();} catch (_) {return null;}}
async function removeSaved(key){if(!validKey(key))return;try{const root=await directory();await root.removeEntry(key);}catch(_) {}}
function randomKey(){const x=new Uint8Array(16);crypto.getRandomValues(x);return PREFIX+[...x].map(n=>n.toString(16).padStart(2,'0')).join('')+'.mp4';}
async function estimate(file,options={}){
 const cap=options.maxShortSide||1080;
 let input;
 try {
  input=new Input({formats:ALL_FORMATS,source:new BlobSource(file)});
  const videos=await input.getVideoTracks(), audios=await input.getAudioTracks();
  const duration=await input.computeDuration();
  if(videos.length!==1||audios.length>1||!Number.isFinite(duration)||duration<=0)return {eligible:false,reason:'tracks'};
  const [width,height]=await Promise.all([videos[0].getDisplayWidth(),videos[0].getDisplayHeight()]);
  if(Math.min(width,height)<=cap)return {eligible:false,reason:'already_small',width,height,duration,originalBytes:file.size};
  const targetBitrate=options.bitrate||3_000_000;
  const audioBitrate=options.audioBitrate||128_000;
  const estimatedBytes=Math.ceil((targetBitrate+audioBitrate)*duration/8*1.08);
  return {eligible:true,width,height,duration,originalBytes:file.size,estimatedBytes,expectedSavings:file.size-estimatedBytes,expectedSavingsRatio:1-estimatedBytes/file.size};
 } catch(_){return {eligible:false,reason:'probe_failed'};} finally {input?.dispose();}
}
async function probeSpeed(options={}){
 if(!globalThis.VideoEncoder||!globalThis.VideoFrame||!globalThis.OffscreenCanvas)return {supported:false,reason:'unsupported'};
 const width=options.probeWidth||320,height=options.probeHeight||180,frames=options.probeFrames||12,fps=options.probeFps||24;
 let encoder,canvas;
 try {
  const support=await VideoEncoder.isConfigSupported({codec:'avc1.42001f',width,height,bitrate:500_000,framerate:fps});
  if(!support.supported)return {supported:false,reason:'unsupported'};
  canvas=new OffscreenCanvas(width,height);const ctx=canvas.getContext('2d');let chunks=0,bytes=0;
  encoder=new VideoEncoder({output:c=>{chunks++;bytes+=c.byteLength;},error:()=>{}});encoder.configure(support.config);
  const start=performance.now();
  for(let i=0;i<frames;i++){ctx.fillStyle=`rgb(${i*17%255},${i*31%255},${i*7%255})`;ctx.fillRect(0,0,width,height);const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps)});encoder.encode(frame,{keyFrame:i===0});frame.close();}
  await encoder.flush();const elapsedMs=performance.now()-start;
  return {supported:chunks>0,reason:chunks?'ok':'empty',probeFrames:frames,probeDuration:frames/fps,elapsedMs,bytes,encodeFps:frames/(elapsedMs/1000)};
 } catch(_){return {supported:false,reason:'probe_failed'};} finally {try{encoder?.close();}catch(_){}}
}
async function prepare(file,options={}){
 const report=typeof options.onProgress==='function'?options.onProgress:()=>{};
 const original=reason=>({kind:'original',file,reason});
 if(options.mode==='original')return original('requested');
 if(options.mode==='fast'){
  const plan=await estimate(file,options);
  if(!plan.eligible)return original(plan.reason||'unsupported');
  if(plan.expectedSavings<=0)return original('estimate_no_savings');
  const speed=await probeSpeed(options);
  if(!speed.supported)return original('speed_probe_unsupported');
  const uplink=Number.isFinite(options.uploadBytesPerSecond)&&options.uploadBytesPerSecond>0?options.uploadBytesPerSecond:0;
  if(uplink>0){
   const targetShort=options.maxShortSide||1080;const targetLong=Math.round(targetShort*Math.max(plan.width,plan.height)/Math.min(plan.width,plan.height));
   const pixels=(targetShort*targetLong)/(320*180);
   const encodeSeconds=(plan.duration/speed.probeDuration)*speed.elapsedMs/1000*pixels;
   const timeOriginal=file.size/uplink,timeCompressed=plan.estimatedBytes/uplink+encodeSeconds;
   if(timeCompressed>=timeOriginal)return original('original_faster');
   plan.speed={encodeFps:speed.encodeFps,encodeSeconds,uplinkBytesPerSecond:uplink,estimatedOriginalSeconds:timeOriginal,estimatedCompressedSeconds:timeCompressed};
  }
  options={...options,_plan:plan};
 }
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
globalThis.KleosFast1080={prepare,getSaved,removeSaved,estimate,probeSpeed};

(()=>{
  const oldUpload=window.upload;
  const API=new URL(document.querySelector('meta[name="kleos-api"]')?.content||location.origin,location.href).origin;
  const hashBlob=async blob=>{const b=new Uint8Array(await blob.arrayBuffer());return [...KleosSha.sha256.create().update(b).digest()].map(x=>x.toString(16).padStart(2,'0')).join('');};
  let controller=null;
  const SPEED_KEY='kleos_upload_bytes_per_second_v1';
  const measuredSpeed=()=>{try{const n=Number(localStorage.getItem(SPEED_KEY));return Number.isFinite(n)&&n>0?n:undefined}catch(_){return undefined}};
  const rememberMeasuredSpeed=(bytes,elapsedMs)=>{if(!Number.isFinite(bytes)||bytes<=0||!Number.isFinite(elapsedMs)||elapsedMs<=0)return;try{localStorage.setItem(SPEED_KEY,String(bytes/(elapsedMs/1000)))}catch(_){}};
  const headers=(extra={})=>({...extra,...(window.Telegram?.WebApp?.initData?{'X-Telegram-Init-Data':window.Telegram.WebApp.initData}:{})});
  async function req(path,opts={}){const r=await fetch(API+path,{...opts,signal:controller?.signal,headers:headers(opts.headers||{})});let body={};try{body=await r.json()}catch{}if(!r.ok){const e=new Error(body.detail||'Загрузка не удалась');e.status=r.status;e.body=body;throw e}return body}
  const oldRecover=window.recoverUpload;
  window.recoverUpload=async function(){const s=window.restoreUpload?.();if(!s?.v2||!s.job_id)return oldRecover?.();window.uploadStore?.(s);window.go?.('library');try{const st=await req(`/api/uploads/v2/${encodeURIComponent(s.job_id)}`);const n=(st.received||[]).length;window.uploadView?.(`Сохранено ${n} частей. Выбери то же видео, чтобы продолжить.`,0,s.size,true);return true}catch(_){window.uploadView?.('Не удалось проверить загрузку. Проверь сеть и выбери то же видео для продолжения.',0,s.size,true);return true}};
  window.kleosMeasuredUploadBytesPerSecond=measuredSpeed;
  window.cancelSpeedUpload=()=>controller?.abort();
  document.getElementById('speed-cancel')?.addEventListener('click',()=>window.cancelSpeedUpload());
  window.upload=async function(file,previous=null,prepared=null){
    if(window.__speedBusy)return;window.__speedBusy=true;controller=new AbortController();const size=file.size;
    const view=window.uploadView||(()=>{});view('Передача и проверка SHA256…',0,size);
    try{
      let session=previous;
      if(session?.fingerprint){const f=await hashBlob(file);if(f!==session.fingerprint||session.size!==size)throw Error('Выбери то же самое видео, чтобы продолжить загрузку.')}
      if(session&&!session.v2)return oldUpload.call(this,file,previous,prepared);
      let created;
      if(!session){const b=crypto.getRandomValues(new Uint8Array(16));session={upload_id:[...b].map(x=>x.toString(16).padStart(2,'0')).join(''),size,name:file.name,...(prepared?.storageKey?{preparedKey:prepared.storageKey}:{})};try{created=await req('/api/uploads/v2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({size,upload_id:session.upload_id,name:file.name})})}catch(e){if([404,405,501].includes(e.status))return oldUpload.call(this,file,previous,prepared);throw e}session.job_id=created.job_id;session.v2=true;session.chunk_size=created.chunk_size;window.uploadStore?.(session)}
      else {created={job_id:session.job_id,chunk_size:session.chunk_size};}
      if(!session.job_id)return oldUpload.call(this,file,previous,prepared);
      if(!created.job_id||!Number.isSafeInteger(created.chunk_size)||created.chunk_size<1)throw Error('Некорректный ответ сервера загрузки.');
      const status=await req(`/api/uploads/v2/${encodeURIComponent(session.job_id)}`);
      if(status.status&&status.status!=='uploading') { if(status.status==='error')throw Error(status.error||'Ошибка загрузки'); window.uploadFinished?.(session.job_id);return; }
      const chunkSize=created.chunk_size,total=Math.ceil(size/chunkSize),received=new Set((status.received||created.received||[]).map(Number));
      // Hash the full file concurrently with transfer; chunk hashes are checked server-side.
      const whole=(async()=>{const h=KleosSha.sha256.create(),block=4*1024*1024;for(let p=0;p<size;p+=block){h.update(new Uint8Array(await file.slice(p,p+block).arrayBuffer()));}return [...h.digest()].map(x=>x.toString(16).padStart(2,'0')).join('')})();
      let doneBytes=0;for(const i of received)if(i>=0&&i<total)doneBytes+=Math.min(chunkSize,size-i*chunkSize);
      const known=status.hashes||{};
      if(!session.fingerprint){for(const i of received){if(i<0||i>=total)throw Error('Сервер вернул неверный номер части.');const h=await hashBlob(file.slice(i*chunkSize,Math.min(size,(i+1)*chunkSize)));if(known[i]!==h)throw Error('SHA принятой части не совпал. Начни новую загрузку.');}}
      let queue=Array.from({length:total},(_,i)=>i).filter(i=>!received.has(i)),workers=4,failures=0;
      const post=async i=>{const part=file.slice(i*chunkSize,Math.min(size,(i+1)*chunkSize)),sha=await hashBlob(part),started=performance.now();await req(`/api/uploads/v2/${encodeURIComponent(session.job_id)}/chunk?index=${i}&sha256=${sha}`,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:part});rememberMeasuredSpeed(part.size,performance.now()-started);doneBytes+=part.size;view(`Загружаю… ${Math.floor(doneBytes/size*100)}%`,doneBytes,size)};
      while(queue.length){const batch=queue.splice(0,workers);const results=await Promise.allSettled(batch.map(post));const failed=[];for(let j=0;j<results.length;j++)if(results[j].status==='rejected')failed.push(batch[j]);if(failed.length){failures++;workers=failures>=3?1:Math.max(1,Math.floor(workers/2));queue=failed.concat(queue);if(failures>=6)throw results.find(x=>x.status==='rejected').reason}else failures=0;}
      const fingerprint=await whole;session.fingerprint=fingerprint;window.uploadStore?.(session);
      view('Видео передано. Проверяем файл…',size,size);
      await req(`/api/uploads/v2/${encodeURIComponent(session.job_id)}/complete`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fingerprint})});window.uploadFinished?.(session.job_id);
    }catch(e){if(e.name==='AbortError')view('Загрузка отменена. Можно продолжить позже.',0,size,true);else view(e.message||'Связь прервалась. Продолжи загрузку.',0,size,true)}finally{window.__speedBusy=false;controller=null;const f=document.getElementById('file'),r=document.getElementById('resume-file');if(f)f.value='';if(r)r.value='';}
  };
})();

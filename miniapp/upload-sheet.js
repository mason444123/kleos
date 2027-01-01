(()=>{
  const sheet=document.createElement('div'); sheet.className='upload-sheet'; sheet.id='upload-sheet'; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-labelledby','upload-sheet-title');
  sheet.innerHTML='<div class="upload-sheet-card"><h2 id="upload-sheet-title">Как отправить видео?</h2><p>Быстрый способ — отправить видео боту. Или выбери файл здесь, чтобы продолжить монтаж в KLEOS.</p><a class="cta" id="upload-telegram" href="https://t.me/KLEOSAibot" target="_blank" rel="noopener">Отправить в Telegram</a><button type="button" class="ghost" id="upload-gallery">Выбрать из галереи</button><button type="button" class="sheet-close" id="upload-dismiss">Закрыть</button></div>';
  document.body.append(sheet);
  const file=document.getElementById('file');
  const open=()=>{sheet.classList.add('on');document.getElementById('upload-telegram').focus();};
  const close=()=>sheet.classList.remove('on');
  document.getElementById('upload-open')?.addEventListener('click',open);
  document.getElementById('gallery-open')?.addEventListener('click',()=>file.click());
  document.getElementById('upload-gallery').onclick=()=>{close();file.click();};
  document.getElementById('upload-dismiss').onclick=close;
  sheet.addEventListener('click',e=>{if(e.target===sheet)close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  const slow=document.createElement('p');slow.className='upload-slow';slow.id='upload-slow';slow.innerHTML='Долго загружается? <a href="https://t.me/KLEOSAibot" target="_blank" rel="noopener">Попробуйте отправить видео файлом в чат с KLEOS</a>';
  document.getElementById('upload-card')?.append(slow);
  let last=0, timer=0, stamp=0;
  const bar=document.getElementById('upload-bar');
  if(bar){new MutationObserver(()=>{const n=bar.style.width;if(n!==last){last=n;stamp=Date.now();slow.classList.remove('on');}}).observe(bar,{attributes:true,attributeFilter:['style']});}
  timer=setInterval(()=>{const busy=document.getElementById('upload-card')&&!document.getElementById('upload-card').classList.contains('hidden')&&document.getElementById('upload-status')?.textContent.includes('Загружаю…');if(busy&&Date.now()-stamp>15000)slow.classList.add('on');else if(!busy)slow.classList.remove('on');},1000);
  window.kleosOpenRequestedJob=async()=>{
    const jid=new URLSearchParams(location.search).get('job');
    if(!jid||!/^[0-9a-f]{16}$/.test(jid))return false;
    try{const r=await api('/api/jobs/'+encodeURIComponent(jid));if(!r.ok)return false;const job=await r.json();if(!job||job.id&&job.id!==jid)return false;state.job=jid;jobStore(jid);go('editor');startPoll();return true;}catch(_){return false;}
  };
})();

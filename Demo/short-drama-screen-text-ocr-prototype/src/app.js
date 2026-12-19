(() => {
  'use strict';
  const KEY = 'dv.screen_text_ocr.20261127.v1';
  const PREVIEW_BOX_SECONDS = .5;
  const defaultTerms = () => [{source:'盛华集团',target:'Shenghua Group'},{source:'顾言',target:'Gu Yan'},{source:'林念',target:'Lin Nian'}];
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const I = s => `<i data-lucide="${s}"></i>`;
  const B = (text, action, cls = '', attrs = '') => `<button class="btn ${cls}" data-action="${action}" ${attrs}>${text}</button>`;
  const L = (text, action, id, cls = '') => `<button class="link ${cls}" data-action="${action}" data-id="${id}">${text}</button>`;
  const tag = (text, cls = '') => `<span class="tag ${cls}">${esc(text)}</span>`;
  const time = s => { const ms = Math.round(s * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2,'0')}:${String(Math.floor(ms / 60000) % 60).padStart(2,'0')}:${String(Math.floor(ms / 1000) % 60).padStart(2,'0')}.${String(ms % 1000).padStart(3,'0')}`; };
  const parseTime = s => { const m = /^(\d{2}):([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(s.trim()); return m ? +m[1]*3600 + +m[2]*60 + +m[3] + +m[4]/1000 : NaN; };
  const dict = {'盛华集团':'Shenghua Group','三年前':'Three years earlier','顾言 / 盛华集团总裁':'Gu Yan / CEO of Shenghua Group','股权转让协议':'Equity Transfer Agreement','林念 来电':'Incoming call: Lin Nian','欠款金额：300万元':'Amount due: RMB 3 million','欠款金额：300万兀':'Amount due: RMB 3 million','急诊室':'Emergency Room','未完待续':'To be continued','保密协议':'Confidentiality Agreement','今日 14:30 董事会':'Board meeting today at 2:30 PM','南城国际机场':'Nancheng International Airport','婚礼请柬':'Wedding Invitation','晚宴邀请函':'Gala Invitation'};
  const base = [
    [1,1,5.2,8.6,'盛华集团',99,true,true,'auto',{x:.15,y:.195,w:.54,h:.055}],
    [2,1,12.1,14.8,'三年前',96,true,false,'auto',{x:.28,y:.40,w:.44,h:.065}],
    [3,1,23.3,27.2,'顾言 / 盛华集团总裁',92,true,false,'auto',{x:.09,y:.70,w:.82,h:.065}],
    [4,1,31.5,35.4,'股权转让协议',72,false,false,'auto',{x:.14,y:.29,w:.67,h:.07}],
    [5,1,42.4,45.6,'林念 来电',97,true,false,'auto',{x:.23,y:.23,w:.55,h:.06}],
    [6,1,56.2,61.1,'欠款金额：300万兀',61,false,false,'auto',{x:.12,y:.33,w:.76,h:.07}],
    [7,1,72.5,76.2,'急诊室',95,true,false,'auto',{x:.25,y:.20,w:.50,h:.065}],
    [8,1,88.2,91.6,'未完待续',99,true,true,'auto',{x:.25,y:.45,w:.50,h:.07}],
    [9,2,4.2,7.3,'保密协议',93,true,false,'auto',{x:.20,y:.29,w:.60,h:.07}],
    [10,2,20.1,24.3,'今日 14:30 董事会',78,false,false,'auto',{x:.12,y:.33,w:.76,h:.07}],
    [11,3,7.2,11.4,'南城国际机场',98,true,false,'auto',{x:.15,y:.195,w:.70,h:.07}],
    [12,3,32.1,36.6,'婚礼请柬',94,true,false,'auto',{x:.20,y:.29,w:.60,h:.07}]
  ];
  const seed = () => ({version:1,nextId:13,rows:base.map(([id,ep,start,end,source,confidence,confirmed,reviewed,origin,box]) => ({id,ep,start,end,source,confidence,confirmed,reviewed,origin,box,text:id===4||id===10?'':dict[source],translatedSource:id===4||id===10?'':source,deleted:false,edited:false,history:[{at:'初始数据',text:'资产提取完成，连续帧识别结果已合并'}]})),finished:{}, extracted:true,terms:defaultTerms(),termsVersion:1});
  let state;try { state=JSON.parse(localStorage.getItem(KEY)) || seed(); if(state.version!==1)state=seed(); } catch {state=seed();}
  for (const r of state.rows) { r.locateConfidence ??= 94; r.at ??= r.start ?? 0; r.duration ??= Math.max(1.5, (r.end ?? r.at + 2) - r.at); }
  state.terms ??= defaultTerms();state.termsVersion ??= 1;state.trackVisibility ??= {};
  let stage='translation', tab='screen', ep=1, selected=1, checked=new Set(), batchMode=null, current=5.2, playing=false, videoMode='source', capture=false, boxEditId=null, draft=null, zoom=100, busy=false, persistent=true;
  let search='', filterStatus='', filterOrigin='', lowOnly=false, timer, playbackTimer, drawStart=null;
  let flashRowId=null, flashTimer;
  let dragOcrId=null, dragOcrClip=null, dragOcrLane=null, dragOcrStartX=0, dragOcrOrigin=0, dragOcrMoved=false;
  let candidatePanel=null, extractLoading=false;
  let lastTranslationRequest=null;
  const inputBaselines=new WeakMap();
  const d = $('#modal');
  $('#show-box').title='从出现时间起显示识别框 500ms；下一条提前出现时切换。暂停时保留当前帧的框。';
  const icons = () => window.lucide.createIcons({attrs:{'aria-hidden':'true'}});
  const rows = () => state.rows.filter(r=>!r.deleted && r.ep===ep).sort((a,b)=>a.start-b.start||a.id-b.id);
  const stale = r => !!r.text && r.translatedSource !== r.source;
  const needsAttention = r => (r.confidence ?? 100) < 85 || (r.locateConfidence ?? 100) < 85;
  const status = r => stale(r) ? ['原文已变更','warning','stale'] : needsAttention(r) ? ['需关注','warning','attention'] : !r.text ? ['待翻译','','untranslated'] : ['已翻译','green','translated'];
  const rowById = id => state.rows.find(r=>r.id===Number(id));
  const visible = () => rows();
  const batchSelectable = r => batchMode!=='translate'||!!r.source.trim();
  const batchSelectableRows = () => rows().filter(batchSelectable);
  const isEmptyText = value => !String(value??'').trim();
  function emptyContentMessage(r){
    const sourceEmpty=isEmptyText(r.source),targetEmpty=stage!=='extract'&&isEmptyText(r.text);
    return sourceEmpty&&targetEmpty?'画面字原文和译文均为空':sourceEmpty?'画面字原文为空':targetEmpty?'画面字译文为空':'';
  }
  function renderTextCell(r,field){
    const source=field==='source',empty=isEmptyText(r[field]),label=`画面字${r.id}${source?'原文':'译文'}`;
    return `<div class="screen-text-cell ${source?'':'target-column'} ${empty?'empty-text-cell':''}" data-text-cell="${field}"><textarea class="row-text" data-field="${field}" data-id="${r.id}" aria-label="${label}" aria-invalid="${empty}" ${empty?`aria-describedby="empty-content-${r.id}"`:''} placeholder="${empty?'空内容 · ':''}${source?'填写画面字原文':'填写译文'}" spellcheck="false">${esc(r[field])}</textarea></div>`;
  }
  const ocrCandidateText = r => ({'欠款金额：300万兀':'欠款金额：300万元','今日 14:30 董事会':'今日14:30 董事会','林念 来电':'林念 来电'}[r?.source] || r?.source || '盛华集团');
  function log(r,text) { r.history.unshift({at:new Date().toLocaleTimeString('zh-CN',{hour12:false}),text}); }
  function persist() { try {localStorage.setItem(KEY,JSON.stringify(state));persistent=true;} catch {persistent=false;} }
  function save() { $('#save-status').classList.add('saving');$('#save-status').title='正在保存至本地';persist();clearTimeout(timer);timer=setTimeout(()=>{$('#save-status').classList.remove('saving');$('#save-status').title=persistent?'本地已保存':'当前会话已保留，浏览器不支持持久保存';},300); }
  function toast(text,warn=false) {const n=document.createElement('div');n.className=warn?'warn':'';n.innerHTML=I(warn?'circle-alert':'circle-check')+`<span>${esc(text)}</span>`;$('#toasts').append(n);icons();setTimeout(()=>n.remove(),3500);}
  function modal(title,subtitle,body,foot='',icon='scan-text') {d.innerHTML=`<div class="modal-head"><div class="modal-title">${I(icon)}<div><h2 id="modal-title">${esc(title)}</h2>${subtitle?`<small>${esc(subtitle)}</small>`:''}</div></div>${B(I('x'),'close','text icon','aria-label="关闭弹窗"')}</div><div class="modal-body">${body}</div>${foot?`<div class="modal-foot">${foot}</div>`:''}`;if(!d.open)d.showModal();icons();}
  function close() {if(busy)return;d.close();draft=null;boxEditId=null;}
  function render() {
    document.body.classList.toggle('stage-extract',stage==='extract');
    $('#export-media-group').hidden=stage==='extract';
    $('#export-menu [data-action="download-audio"]').hidden=stage!=='dubbing';
    $('#export-menu [data-action="download-video"]').hidden=stage==='extract';
    $$('.demo-bar [data-stage]').forEach(b=>b.classList.toggle('active',b.dataset.stage===stage));
    $('#chapter-title').textContent=`第 ${ep} 集`;$('#episode').value=ep;
    $('#task-type').textContent=stage==='extract'?'字幕资产提取':'翻译并配音';
    $('#task-state').textContent=stage==='extract'?(state.finished[stage+':'+ep]?'处理已完成':'提取完成'):stage==='translation'?'翻译编辑中':'配音编辑中';
    $('#finish-button').textContent=state.finished[stage+':'+ep]?'校对已完成':'完成校对';$('#finish-button').disabled=!!state.finished[stage+':'+ep];
    $$('.content-tabs [data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-selected',String(b.dataset.tab===tab));});
    $('#screen-pane').hidden=tab!=='screen';$('#subtitle-pane').hidden=tab!=='subtitles';
    const screenLoading=$('#screen-loading');if(screenLoading)screenLoading.hidden=!extractLoading;
    $('#screen-count').textContent=rows().length;
    const batchTranslateButton=$('.screen-toolbar [data-action="batch-start-translate"]');if(batchTranslateButton)batchTranslateButton.hidden=stage==='extract';
    const untranslated=rows().filter(r=>!r.text).length;
    const n=$('#stage-notice');n.className='notice '+(stage==='extract'?'soft':'');n.hidden=stage==='translation';
    n.innerHTML=stage==='extract'?`${I('scan-text')}<span>视觉定位模型和 OCR 模型已完成两阶段提取。${untranslated?`${untranslated} 条尚无译文`: '结果可直接进入后续翻译'}。</span>${B('创建翻译任务 →','launch','text small')}`:stage==='dubbing'?`${I('info')}<span>沿用翻译阶段画面字，支持直接编辑出现时间、拖动轨道滑块与重新框选 OCR。画面字不参与 TTS。</span>`:'';
    $('#subtitle-rows').innerHTML=[['林念','G1','这份合约，你应该很熟悉。','This contract should look familiar.'],['顾言','G1','你为什么会有这个？','How did you get this?'],['林念','G2','三年前，你亲手签下的名字。','You signed it yourself three years ago.'],['顾言','G2','林念，事情不是你想的那样。',"Lin Nian, it’s not what you think."],['林念','G3','那你告诉我，真相是什么？','Then tell me the truth.']].map((a,i)=>`<article class="subtitle-grid subtitle-record"><div class="speaker"><b>${a[0][0]}</b>${a[0]}</div><span class="group">${a[1]}</span><div><small>${time(5.2+i*4.2)} → ${time(8.6+i*4.2)}</small><textarea aria-label="第${i+1}段原文" readonly>${a[2]}</textarea></div><div><small>${time(5.2+i*4.2)} → ${time(8.6+i*4.2)}${stage==='dubbing'?' · TTS 已合成':''}</small><textarea aria-label="第${i+1}段译文" readonly>${a[3]}</textarea></div></article>`).join('');
    state.episodeSubtitleTargets?.[ep]?.forEach((text,index)=>{const input=$$('#subtitle-rows .subtitle-record')[index]?.querySelectorAll('textarea')[1];if(input)input.value=text;});
    renderRows();renderTimeline();renderFrame();renderEpisodePage();icons();
  }
  function renderRows() {
    const list=visible();
    if(batchMode==='translate')list.filter(r=>!batchSelectable(r)).forEach(r=>checked.delete(r.id));
    $('#screen-rows').innerHTML=list.map((r,index)=>{
      const actionable=selected===r.id&&!batchMode;
      const rowCheck=batchMode?`<input type="checkbox" data-check="${r.id}" aria-label="选择画面字${r.id}"${checked.has(r.id)?' checked':''}${batchSelectable(r)?'':' disabled title="原文为空，无法翻译"'}>`:'';
      const rowActions=actionable?`<div class="inline-row-toolbar"><div class="inline-row-actions">${L('重新识别','recapture',r.id)}${stage!=='extract'?L('重新翻译','translate-one',r.id):''}<span class="toolbar-divider"></span>${L('删除','delete',r.id,'danger')}</div></div>`:'';
      const emptyMessage=emptyContentMessage(r);
      const article=`<article class="screen-record ${r.isBlank?'inline-empty-row':''} ${actionable?'selected':''} ${checked.has(r.id)?'checked':''} ${flashRowId===r.id?'newly-added':''} ${emptyMessage?'has-empty-content':''}" data-record="${r.id}"><div class="record-meta"><span>${String(r.id).padStart(3,'0')}</span><span class="empty-content-badge" id="empty-content-${r.id}" title="${emptyMessage}" ${emptyMessage?'':'hidden'}>${I('circle-alert')}<span>空内容</span></span></div>${rowActions}<div class="screen-grid row-main"><div>${rowCheck}</div><div class="time-field"><input class="time-input" data-time-field="start" data-id="${r.id}" value="${time(r.start)}" aria-label="画面字${r.id}出现时间" title="可手动编辑出现时间"><span class="time-sep">出现时间 · 可手动编辑</span></div>${renderTextCell(r,'source')}${renderTextCell(r,'text')}</div>${stage!=='extract'&&stale(r)?`<div class="stale-hint">${I('circle-alert')}原文已变更，保留原译文。请重新翻译或人工修改译文。</div>`:''}</article>`;
      const panel=candidatePanel?.id===r.id?renderCandidatePanel(r):'';
      const insert=index<list.length-1?`<div class="screen-insert"><button class="insert-screen-text" data-action="insert-between" data-id="${list[index+1].id}">插入</button></div>`:'';
      return article+panel+insert;
    }).join('');
    $('#empty').hidden=list.length>0;
    renderBatch();
    icons();
  }
  function refreshEditedRow(r) {
    const record=document.querySelector('[data-record="'+r.id+'"]');
    if(record){
      const message=emptyContentMessage(r),badge=record.querySelector('.empty-content-badge');
      record.classList.toggle('has-empty-content',!!message);badge.hidden=!message;badge.title=message;
      record.querySelectorAll('[data-text-cell]').forEach(cell=>{const field=cell.dataset.textCell,source=field==='source',empty=isEmptyText(r[field]),input=cell.querySelector('textarea');cell.classList.toggle('empty-text-cell',empty);input.setAttribute('aria-invalid',String(empty));input.placeholder=(empty?'空内容 · ':'')+(source?'填写画面字原文':'填写译文');if(empty)input.setAttribute('aria-describedby',badge.id);else input.removeAttribute('aria-describedby');});
      record.querySelector('.stale-hint')?.remove();
      if(stage!=='extract'&&stale(r))record.insertAdjacentHTML('beforeend','<div class="stale-hint">'+I('circle-alert')+'原文已变更，保留原译文。请重新翻译或人工修改译文。</div>');
    }
    icons();
  }
  function renderCandidatePanel(r){
    const p=candidatePanel;
    if(p.type==='translation'){
      const head=`<div class="candidate-panel-head"><div><strong>重新翻译${p.phase==='input'?'':'候选'}</strong><span>${p.loading?'正在生成候选译文…':'沿用最新已保存的 AI 术语映射'}</span></div><button class="btn text icon" data-action="dismiss-candidate" aria-label="关闭候选"><i data-lucide="x"></i></button></div>`;
      let body;
      if(p.phase==='input')body=`${instructionField('translation-instruction',p.instruction||'')}<div class="candidate-panel-actions">${B('确认重翻','confirm-screen-translation','small primary',`data-id="${r.id}"`)}${B('取消','dismiss-candidate','small')}</div>`;
      else if(p.loading)body='<div class="candidate-panel-card candidate-loading" aria-label="正在生成译文"><span></span><span></span><span></span></div>';
      else body=`${p.instruction?`<div class="instruction-echo">您的指令：${esc(p.instruction)}</div>`:''}<div class="candidate-panel-card"><div class="candidate-panel-text target">${esc(p.candidate)}</div><div class="candidate-panel-actions">${B('采用此候选','adopt-translation-candidate','small primary',`data-id="${r.id}"`)}${B('取消','dismiss-candidate','small')}</div></div>`;
      return `<div class="inline-candidate-panel translation-panel" data-candidate-panel="${r.id}">${head}${body}</div>`;
    }
    if(p.loading)return `<div class="inline-candidate-panel ocr-panel" data-candidate-panel="${r.id}"><div class="candidate-panel-head"><div><strong>重新识别候选</strong><span>正在识别框选区域…</span></div><button class="btn text icon" data-action="dismiss-candidate" aria-label="关闭候选"><i data-lucide="x"></i></button></div><div class="candidate-panel-card candidate-loading" aria-label="正在识别 OCR"><span></span><span></span><span></span></div></div>`;
    return `<div class="inline-candidate-panel ocr-panel" data-candidate-panel="${r.id}"><div class="candidate-panel-head"><div><strong>重新识别候选</strong></div><button class="btn text icon" data-action="dismiss-candidate" aria-label="关闭候选"><i data-lucide="x"></i></button></div><div class="candidate-panel-card"><div class="candidate-panel-text">${esc(p.candidate)}</div><div class="candidate-panel-actions"><button class="btn small primary" data-action="adopt-ocr-candidate" data-id="${r.id}">采用此候选</button><button class="btn small" data-action="dismiss-candidate">取消</button></div></div></div>`;
  }
  function showCandidatePanel(id,panel){
    candidatePanel={...panel,id};selected=Number(id);const r=rowById(id);if(r)seek(r.start);render();revealCandidate(id);
  }
  function revealCandidate(id){
    requestAnimationFrame(()=>{
      const panel=document.querySelector(`[data-candidate-panel="${id}"]`),record=document.querySelector(`[data-record="${id}"]`),scroller=$('.table-scroll');
      if(!panel||!record||!scroller||candidatePanel?.id!==id)return;
      const viewport=scroller.getBoundingClientRect(),top=viewport.top+$('.screen-head').offsetHeight+6,bottom=viewport.bottom-10;
      const paragraphRect=record.getBoundingClientRect(),panelRect=panel.getBoundingClientRect();
      // 空间足够时同时展示原段落与候选；较矮窗口优先保证候选操作可见。
      const anchor=panelRect.bottom-paragraphRect.top<=bottom-top?paragraphRect.top:panelRect.top;
      if(anchor<top)scroller.scrollTop+=anchor-top;
      else if(panelRect.bottom>bottom)scroller.scrollTop+=Math.min(panelRect.bottom-bottom,anchor-top);
    });
  }
  function renderBatch() {
    const all=batchSelectableRows();
    if(batchMode==='translate')rows().filter(r=>!batchSelectable(r)).forEach(r=>checked.delete(r.id));
    const ids=all.filter(r=>checked.has(r.id));
    $$('[data-check]').forEach(box=>{const r=rowById(box.dataset.check);box.disabled=!!r&&!batchSelectable(r);box.checked=checked.has(+box.dataset.check);if(box.disabled)box.title='原文为空，无法翻译';else box.removeAttribute('title');box.closest('[data-record]')?.classList.toggle('checked',box.checked);});
    const host=$('#batch-actions'), base=$('.screen-toolbar .toolbar-actions');
    if(!host||!base)return;
    base.hidden=!!batchMode;
    host.hidden=!batchMode;
    const selectAll=$('#select-all');
    if(selectAll){
      selectAll.hidden=!batchMode;
      selectAll.disabled=!!batchMode&&!all.length;
      selectAll.checked=!!all.length&&all.every(r=>checked.has(r.id));
      selectAll.indeterminate=!!all.length&&ids.length>0&&ids.length<all.length;
    }
    if(!batchMode){host.innerHTML='';return;}
    const label=batchMode==='translate'?'批量翻译':'批量删除';
    host.innerHTML=`<span class="batch-count">已选择 ${ids.length} 段</span>${batchMode==='translate'?'<button class="btn small" data-action="batch-select-empty">全选空译文</button>':''}<button class="btn small" data-action="batch-cancel">取消</button><button class="btn small ${batchMode==='delete'?'danger':'primary'}" data-action="batch-confirm" ${ids.length?'':'disabled'}>确认${label}</button>`;
    icons();
  }
  function renderTimeline() {
    $('#track-canvas').style.width=zoom+'%';$('#zoom-label').textContent=zoom+'%';
    $('#ruler').innerHTML=Array.from({length:10},(_,i)=>`<span style="left:${i*10}%">00:${String(i*10).padStart(2,'0')}</span>`).join('');
    const pieces=[[3,7,'这份合约'],[12,6,'三年前'],[22,7,'你签下的名字'],[35,9,'事情不是你想的那样'],[48,8,'告诉我真相'],[65,10,'我一直在找你'],[81,7,'相信我']];
    $('#source-lane').innerHTML=pieces.map(([s,len,t],i)=>`<button class="clip" data-action="seek" data-time="${s}" style="left:${s/92*100}%;width:${len/92*100}%" title="${t}">${i+1} ${t}</button>`).join('');
    $('#target-lane').innerHTML=pieces.map(([s,len,t],i)=>`<button class="clip" data-action="seek" data-time="${s}" style="left:${s/92*100}%;width:${(len+.5)/92*100}%" title="译文字幕 ${i+1}">${i+1} ${stage==='dubbing'?'▂▅▃▇▃▅▂▆▂':'译文'}</button>`).join('');
    $('#ocr-lane').innerHTML=extractLoading?`<div class="ocr-track-loading"><span></span><span></span><span></span><em>画面字正在重新提取…</em></div>`:rows().map(r=>`<button class="clip ${selected===r.id?'active':''}" style="left:${r.start/92*100}%" data-action="locate" data-id="${r.id}" title="${esc(r.source)} · ${time(r.start)}">${esc(r.source)}</button>`).join('');
    renderTrackVisibility();updateClock();
  }
  function setTrackPickerOpen(open,restoreFocus=false){
    $('#track-picker').hidden=!open;$('#track-picker-trigger').setAttribute('aria-expanded',String(open));
    if(restoreFocus)$('#track-picker-trigger').focus();
  }
  function renderTrackVisibility(){
    const available=stage==='extract'?['source','screen']:['source','target','screen'];
    const preferences=state.trackVisibility?.[stage]||{};
    let count=0;
    $$('[data-track-visibility]').forEach(input=>{
      const key=input.dataset.trackVisibility,present=available.includes(key),visible=present&&preferences[key]!==false;
      input.closest('label').hidden=!present;input.checked=preferences[key]!==false;
      $('#'+(key==='screen'?'ocr':key)+'-lane').hidden=!visible;$('#label-'+key).hidden=!visible;
      if(visible)count++;
    });
    $('#track-picker-count').textContent=`${count}/${available.length}`;
    $('#track-picker-trigger').setAttribute('aria-label',`选择显示轨道，当前显示 ${count} 条，共 ${available.length} 条`);
    $('#track-canvas').style.height=(31+count*36+12)+'px';
  }
  function updateClock() {$('#current-time').textContent=time(current);$('#seek').value=current;$('#playhead').style.left=(current/92*100)+'%';$('#playhead-time').textContent=time(current);}
  function renderFrame() {
    const list=rows(),active=previewRows();
    const r=active.find(item=>item.id===selected)||active[0]||list.findLast(item=>item.start<=current)||list[0];
    $('#scene-text').textContent=r?.source||'盛华集团';$('#scene-small').textContent=r?.source==='盛华集团'?'SHENGHUA GROUP':'';
    const textEl=$('#scene-text');textEl.style.top=(r?.box?.y||.195)*100+'%';textEl.style.left=(r?.box?.x||.15)*100+'%';textEl.style.width=(r?.box?.w||.54)*100+'%';textEl.style.fontSize=(r?.source.length>9?'5.2':'7.8')+'cqw';
    $('#scene-subtitle').textContent=videoMode==='source'?'这份合约，你应该很熟悉。':'This contract should look familiar.';
    $('#ocr-overlay').innerHTML=$('#show-box').checked?active.map(item=>`<div class="ocr-box ${item.confidence!==null&&item.confidence<85?'low':''}" data-action="locate" data-id="${item.id}" style="left:${item.box.x*100}%;top:${item.box.y*100}%;width:${item.box.w*100}%;height:${item.box.h*100}%"><span class="box-title">#${item.id} ${esc(item.source)}</span></div>`).join(''):'';
    $('#scene').classList.toggle('capturing',capture);$('#capture-hint').hidden=!capture;$('#capture-button').classList.toggle('active',capture);$('#capture-button').innerHTML=I(capture?'x':'scan-text')+(capture?'取消框选':'框选 OCR');icons();
  }
  function pause(){playing=false;clearInterval(playbackTimer);$('#play-button').innerHTML=I('play');$('#play-button').setAttribute('aria-label','播放');icons();}
  function previewRows(){
    const list=rows(),active=list.filter(item=>current>=item.start&&current<Math.min(item.start+PREVIEW_BOX_SECONDS,92));
    if(!active.length)return [];
    const latest=Math.max(...active.map(item=>item.start));
    return active.filter(item=>item.start===latest&&item.box&&!item.isBlank&&item.source.trim());
  }
  function seek(t){current=Math.max(0,Math.min(92,t));updateClock();renderFrame();}
  function locate(id) {const r=rowById(id);if(!r||r.deleted)return;pause();candidatePanel=null;selected=r.id;if(r.ep!==ep){ep=r.ep;checked.clear();}seek(r.start);render();}
  function beginCapture(id=null) {if(capture){cancelCapture();return;}pause();capture=true;boxEditId=id?Number(id):null;drawStart=null;$('#draw-rect').hidden=true;videoMode='source';$('#video-indicator').style.transform='translateX(0)';$$('[data-video]').forEach(b=>{b.style.color=b.dataset.video==='source'?'#fff':'#ffffff70';b.style.fontWeight=b.dataset.video==='source'?'600':'400';});renderFrame();toast(id?'拖拽框选新区域，将在保存后更新当前画面字':'已暂停视频，请拖拽框选文字区域');}
  function cancelCapture(){capture=false;drawStart=null;boxEditId=null;$('#draw-rect').hidden=true;renderFrame();}
  async function showOcrLoading(item){
    busy=true;
    modal('正在调用 OCR 模型','已完成视觉定位，正在识别框选区域',`<div class="ocr-loading"><div class="ocr-loading-icon">${I('scan-text')}</div><strong>正在识别画面文字…</strong><span id="ocr-progress-text">准备识别当前框选区域</span><div class="progress-track"><span id="ocr-progress" style="width:12%"></span></div><small>系统将只识别当前框选区域，完成后可直接编辑识别原文。</small></div>`,'','scan-text');
    await new Promise(r=>setTimeout(r,320));
    if(!d.open){busy=false;return;}
    $('#ocr-progress').style.width='58%';$('#ocr-progress-text').textContent='OCR 模型正在读取文字…';
    await new Promise(r=>setTimeout(r,520));
    if(!d.open){busy=false;return;}
    $('#ocr-progress').style.width='100%';$('#ocr-progress-text').textContent='识别完成，正在生成结果…';
    await new Promise(r=>setTimeout(r,220));
    busy=false;
    d.close();
    if(item?.id){
      showCandidatePanel(item.id,{type:'ocr',candidate:item.ocrCandidate||ocrCandidateText(item),box:item.box,start:item.start});
      return;
    }
    if(item?.recognitionCase&&item.recognitionCase!=='success'){
      toast(item.recognitionCase==='empty'?'当前区域未检测到文字，可重新框选 OCR 或使用“插入”手动添加':'OCR 识别失败，可重新框选 OCR 或使用“插入”手动添加',true);
      return;
    }
    addOcrRow(item);
  }
  function addOcrRow(item){
    const start=Math.max(0,Math.min(92,Number(item?.start??current)));
    const row={id:state.nextId++,ep:item?.ep??ep,start,end:Math.min(92,start+Math.max(1.5,item?.duration||2)),at:start,source:item?.source||'识别结果',text:'',translatedSource:'',confirmed:false,reviewed:false,confidence:item?.confidence??94,locateConfidence:94,origin:'ocr',box:item?.box||{x:.15,y:.20,w:.55,h:.08},deleted:false,edited:false,history:[{at:'刚刚',text:'框选 OCR 识别成功，已按出现时间加入列表'}]};
    state.rows.push(row);state.rows.sort((a,b)=>a.ep-b.ep||a.start-b.start);selected=row.id;seek(row.start);clearFilters();save();
    flashRowId=row.id;clearTimeout(flashTimer);flashTimer=setTimeout(()=>{flashRowId=null;renderRows();},1000);
    render();requestAnimationFrame(()=>document.querySelector(`[data-record="${row.id}"]`)?.scrollIntoView({block:'center',behavior:'smooth'}));toast('OCR 识别成功，已新增画面字');
  }
  function translationCandidateModal(id){
    const r=rowById(id);if(!r||r.deleted)return;
    if(!r.source.trim()){toast('请先填写画面字原文',true);return;}
    pause();showCandidatePanel(id,{type:'translation',phase:'input',instruction:candidatePanel?.id===id?candidatePanel.instruction||'':''});
  }
  function instructionField(id,value=''){
    return `<label class="translation-instruction-field" for="${id}"><span>自定义翻译指令 <small>选填</small></span><div class="instruction-input-wrap"><textarea id="${id}" maxlength="200" rows="2" placeholder="（选填）请输入修改要求，留空则由模型按默认规则直接重翻" aria-describedby="${id}-count">${esc(value)}</textarea><span id="${id}-count" class="instruction-counter">${value.length}/200</span></div></label>`;
  }
  function translationRequest(list,instruction=''){
    const request={episode:ep,language:'en',items:list.map(r=>({id:r.id,source:r.source,oldText:r.text})),terms:structuredClone(state.terms),termsVersion:state.termsVersion,...(instruction.trim()?{instruction:instruction.trim()}:{}),createdAt:new Date().toISOString()};
    lastTranslationRequest=structuredClone(request);return request;
  }
  function demoTranslation(source,request){
    const short={'顾言 / 盛华集团总裁':'Gu Yan / CEO, Shenghua Group','林念 来电':'Lin Nian calling','欠款金额：300万元':'Due: RMB 3 million','欠款金额：300万兀':'Due: RMB 3 million','今日 14:30 董事会':'Board meeting, 2:30 PM'};
    const formal={'林念 来电':'Incoming call from Lin Nian','欠款金额：300万元':'Outstanding amount: RMB 3 million','欠款金额：300万兀':'Outstanding amount: RMB 3 million'};
    const instruction=request.instruction||'';
    let translated=(/简短|简洁|精简|short|concise/i.test(instruction)?short[source]:/正式|formal/i.test(instruction)?formal[source]:null)||dict[source]||`[Demo] ${source}`;
    // 使用本次请求中最新术语快照；一次替换避免多个映射互相级联改写。
    const replacements=request.terms.filter(term=>source.includes(term.source)).map(term=>({from:defaultTerms().find(base=>base.source===term.source)?.target||term.source,to:term.target})).sort((a,b)=>b.from.length-a.from.length);
    if(replacements.length){const pattern=replacements.map(term=>term.from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');translated=translated.replace(new RegExp(pattern,'g'),match=>replacements.find(term=>term.from===match).to);}
    return translated;
  }
  function termRow(term={source:'',target:''}){
    return `<div class="term-edit-row"><input data-term-source aria-label="术语原文" value="${esc(term.source)}" placeholder="术语原文"><input data-term-target aria-label="术语译文" value="${esc(term.target)}" placeholder="英语译文"><button class="btn text icon" data-action="remove-term" aria-label="删除此术语">${I('trash-2')}</button></div>`;
  }
  function openTerms(){
    modal('AI术语映射','简体中文 → 英语',`<p>保存后的最新映射用于下一次画面字翻译；已有译文不会自动改写。</p><div class="term-edit-head"><span>术语原文</span><span>英语译文</span></div><div id="term-edit-list">${state.terms.map(termRow).join('')}</div>${B('新增术语','add-term','small')}<div class="field-error" id="term-error" role="alert"></div>`,B('取消','close')+B('保存映射','save-terms','primary'),'tags');
  }
  function saveTerms(){
    const terms=$$('#term-edit-list .term-edit-row').map(el=>({source:el.querySelector('[data-term-source]').value.trim(),target:el.querySelector('[data-term-target]').value.trim()}));
    if(terms.some(term=>!term.source||!term.target)){$('#term-error').textContent='请填写每条术语的原文和译文，或删除空行';return;}
    if(new Set(terms.map(term=>term.source)).size!==terms.length){$('#term-error').textContent='同一原文仅保留一条术语映射';return;}
    const changed=JSON.stringify(terms)!==JSON.stringify(state.terms);
    if(changed){state.terms=terms;state.termsVersion++;if(candidatePanel?.type==='translation'){candidatePanel={id:candidatePanel.id,type:'translation',phase:'input',instruction:candidatePanel.instruction||''};}}
    save();close();render();if(candidatePanel)revealCandidate(candidatePanel.id);toast(changed?'术语映射已保存，下次翻译将使用最新结果':'术语映射已保存');
  }
  function confirmScreenTranslation(id){
    const r=rowById(id);if(!r||r.deleted||!r.source.trim())return;
    const instruction=($('#translation-instruction')?.value||'').trim().slice(0,200);
    const request=translationRequest([r],instruction);
    showCandidatePanel(id,{type:'translation',phase:'result',loading:true,instruction,request});
    const token=candidatePanel;
    setTimeout(()=>{
      if(candidatePanel!==token||candidatePanel?.id!==id||candidatePanel?.type!=='translation')return;
      if(r.deleted||r.ep!==ep||r.source!==request.items[0].source||state.termsVersion!==request.termsVersion){candidatePanel=null;render();toast('原文或术语映射已更新，请重新翻译',true);return;}
      candidatePanel={...candidatePanel,loading:false,candidate:demoTranslation(r.source,request)};render();
      revealCandidate(id);
    },650);
  }
  function adoptOcrCandidate(){
    const p=candidatePanel,r=p?.id?rowById(p.id):null;if(!r)return;
    r.source=p.candidate;r.isBlank=false;r.box=p.box||r.box;r.start=Number.isFinite(p.start)?p.start:r.start;r.at=r.start;r.end=Math.min(92,r.start+(r.duration||2));r.edited=true;r.reviewed=false;r.confirmed=true;r.translatedSource=r.translatedSource||'';log(r,'采用重新识别候选结果');candidatePanel=null;save();render();toast('已采用新的 OCR 结果');
  }
  function editOcrDetails(){
    const p=candidatePanel,r=p?.id?rowById(p.id):null;if(!r)return;
    candidatePanel=null;editModal({...structuredClone(r),source:p.candidate,box:p.box||r.box,start:p.start??r.start},'manual');
  }
  function adoptTranslationCandidate(id){
    const p=candidatePanel,r=rowById(id||p?.id),candidate=p?.candidate;if(!r||!candidate)return;
    if(r.deleted||r.ep!==ep||p.request?.items[0].source!==r.source||p.request?.termsVersion!==state.termsVersion){candidatePanel=null;render();toast('原文或术语映射已更新，请重新翻译',true);return;}
    r.text=candidate;r.translatedSource=r.source;r.reviewed=false;candidatePanel=null;save();render();toast('已采用重新翻译候选');
  }
  function editModal(item,kind='manual') {
    const existing=!!item?.id;
    draft=structuredClone(item || {ep,start:current,end:Math.min(current+2,92),source:'',text:'',box:{x:.15,y:.20,w:.55,h:.08},confidence:null,locateConfidence:null,origin:'manual'});
    if(draft.start===92)draft.start=90;
    const isOcr=kind==='ocr';
    const recognition=isOcr?`<div class="modal-note">${I('scan-text')}<span>视觉定位已完成，OCR 模型已返回当前框选区域的识别结果。出现时间只用于下游快速定位，不要求精确起止范围。</span></div><label class="field"><span>识别场景（演示）</span><select id="recognition-case"><option value="success">识别成功</option><option value="empty">区域内无文字</option><option value="failed">识别失败</option></select></label><div id="recognition-message"></div>`:'';
    const target=isOcr?'':stage!=='extract'?`<label class="field"><span>英语译文 <small>可留空，保存后翻译</small></span><textarea id="draft-text" placeholder="填写目标语译文">${esc(draft.text)}</textarea></label>`:'';
    const region=isOcr?'':`<details><summary class="muted">文字区域（占画面比例 %）</summary><div class="cols-2" style="margin-top:10px">${['x','y','w','h'].map((k,i)=>`<label class="field"><span>${['横向位置 X','纵向位置 Y','宽度','高度'][i]}</span><input type="number" id="draft-${k}" min="0" max="100" step="0.1" value="${(draft.box[k]*100).toFixed(1)}"></label>`).join('')}</div></details>`;
    modal(existing?'编辑画面字时间与区域':isOcr?'框选 OCR 结果':'手动新增画面字',`第 ${ep} 集 · ${existing?'支持手动编辑出现时间或重新框选':'保存后自动进入画面字资产'}`,`${recognition}<label class="field"><span>画面字原文 <small>必填</small></span><textarea id="draft-source" placeholder="填写画面中出现的文字">${esc(draft.source)}</textarea></label>${target}<label class="field"><span>出现时间</span><input id="draft-start" value="${time(draft.start)}" aria-label="出现时间"><small>请输入 HH:MM:SS.mmm；也可在编辑器列表直接修改，轨道滑块仅调整出现时间。</small></label>${region}<div class="modal-note soft">${I('check-circle-2')}<span>保存后会自动进入后续翻译流程。低置信度结果保留在数据中，不阻塞编辑。</span></div><div class="field-error" id="draft-error" role="alert"></div>`,B('取消','close')+B(existing?'保存修改':'加入画面字','save-draft','primary'));
  }
  function saveDraft() {
    const err=$('#draft-error'),source=$('#draft-source').value.trim(),text=$('#draft-text')?.value.trim()??draft.text;
    const start=parseTime($('#draft-start').value),end=Math.min(92,start+(draft.duration||2));
    const box=['x','y','w','h'].every(k=>$('#draft-'+k))?Object.fromEntries(['x','y','w','h'].map(k=>[k,+$('#draft-'+k).value/100])):draft.box;
    if($('#recognition-case')&&$('#recognition-case').value!=='success'){err.textContent='请重试识别，或使用段落之间的“插入”手动添加。';return;}
    if(!source){err.textContent='请填写画面字原文。';return;}
     if(!Number.isFinite(start)||start<0||start>92){err.textContent='请填写正确的出现时间（范围 00:00:00.000–00:01:32.000）。';return;}
    if(Object.values(box).some(x=>!Number.isFinite(x)||x<0)||!box.w||!box.h||box.x+box.w>1.001||box.y+box.h>1.001){err.textContent='文字区域需位于画面范围内，宽度和高度须大于 0。';return;}
    let r=draft.id?rowById(draft.id):null;
    if(!r&&state.rows.some(x=>!x.deleted&&x.ep===ep&&x.source===source&&Math.abs(x.start-start)<.2)){err.textContent='相同时间已存在该画面字，请编辑已有记录。';return;}
    const isNew=!r;if(!r){r={id:state.nextId++,ep,history:[],deleted:false,reviewed:false,translatedSource:'',...draft};state.rows.push(r);}
    const sourceChanged=r.source!==source,textChanged=r.text!==text;
    Object.assign(r,{source,text,start,end,at:start,duration:Math.max(1.5,draft.duration||2),box,confirmed:true,edited:true});
    if(textChanged||isNew&&text)r.translatedSource=source;
    if(sourceChanged||textChanged)r.reviewed=false;
    log(r,isNew?`${r.origin==='ocr'?'框选 OCR':'人工'}新增画面字`:'人工修改时间 / 区域 / 文本');
    state.rows.sort((a,b)=>a.ep-b.ep||a.start-b.start);selected=r.id;seek(r.start);save();close();clearFilters();
    if(isNew && r.origin==='ocr'){
      flashRowId=r.id;
      clearTimeout(flashTimer);
      flashTimer=setTimeout(()=>{flashRowId=null;renderRows();},1000);
    }
    render();
    requestAnimationFrame(()=>document.querySelector(`[data-record="${r.id}"]`)?.scrollIntoView({block:'center',behavior:'smooth'}));
    toast(isNew?'画面字已加入列表':'画面字修改已保存');
  }
  function insertBetween(nextId){
    const next=rowById(nextId);if(!next||next.deleted)return;
    const list=rows(),index=list.findIndex(r=>r.id===next.id),prev=list[index-1];
    // 对齐真实 buildInsertedSubtitles：前段 end + 10ms，新段默认 200ms。
    // end/duration 仅用于兼容字幕插入计算，不作为画面字预览框的展示时长。
    const start=prev?Math.round((prev.end+.01)*1000)/1000:0;
    if(start>=92){toast('视频末尾没有可插入时间，请先调整前一条出现时间',true);return;}
    const row={id:state.nextId++,ep,start,end:Math.min(92,Math.round(start*1000+200)/1000),at:start,source:'',text:'',translatedSource:'',confirmed:false,reviewed:false,confidence:null,locateConfidence:null,origin:'manual',duration:.2,box:null,deleted:false,edited:false,isBlank:true,history:[{at:'刚刚',text:'按字幕插入逻辑初始化时间，插入空白画面字'}]};
    candidatePanel=null;state.rows.push(row);state.rows.sort((a,b)=>a.ep-b.ep||a.start-b.start);selected=row.id;seek(start);checked.delete(row.id);save();render();
    flashRowId=row.id;clearTimeout(flashTimer);flashTimer=setTimeout(()=>{flashRowId=null;renderRows();},1000);
    requestAnimationFrame(()=>{const record=document.querySelector(`[data-record="${row.id}"]`);record?.scrollIntoView({block:'center',behavior:'smooth'});record?.querySelector('[data-field="source"]')?.focus();});toast('已插入空白画面字，请填写出现时间、原文和译文');
  }
  function translateModal(ids,launch=false){
    const list=ids.map(rowById).filter(r=>r&&!r.deleted);
    modal(launch?'创建翻译任务':'翻译画面字',`简体中文 → 英语 · 第 ${ep} 集`,`${launch?'<div class="setting-group"><h3>翻译内容</h3><label class="check"><input type="checkbox" checked disabled>对白字幕</label><label class="check"><input type="checkbox" id="include-screen" checked>同时翻译画面字</label></div>':''}<div class="modal-note">${I('languages')}<span>画面字沿用项目目标语种与术语映射。所有已提取结果默认纳入翻译，模型置信度仅作为提示，不阻塞流程。</span></div><div class="review-summary"><div><b>${list.length}</b>画面字</div><div><b>${list.filter(r=>!r.text||stale(r)).length}</b>待生成译文</div></div><label class="check"><input type="checkbox" id="overwrite">重新生成已有译文（覆盖人工修改）</label><div class="modal-note soft">${I('check-circle-2')}<span>所有已提取画面字默认纳入任务，人工修改的译文默认保留。</span></div><div class="modal-note warning">${I('info')}<span>原型使用预置示例翻译，不会调用线上翻译服务。</span></div>`,B('取消','close')+B(launch?'创建并翻译':'开始翻译','run-translation','primary'), 'languages');
    d.dataset.translationIds=JSON.stringify(ids);d.dataset.launch=launch?'1':'';
  }
  async function runTranslation(){
    const launch=d.dataset.launch==='1',include=!launch||$('#include-screen').checked;
    const ids=JSON.parse(d.dataset.translationIds||'[]'),overwrite=$('#overwrite').checked;
    const targets=include?ids.map(rowById).filter(r=>r&&!r.deleted&&(overwrite||!r.text||stale(r))):[];
    if(!launch&&!targets.length){toast('没有可翻译内容，请调整翻译选项',true);return;}
    const request=translationRequest(targets),snapshot=request.items;busy=true;
    modal('正在翻译',`简体中文 → 英语`, `<div class="progress-box"><span>正在生成${launch?'字幕及':''}画面字译文…</span><div class="progress-track"><span style="width:40%"></span></div><small>已有内容在结果返回前继续保留</small></div>`, '', 'languages');
    $$('dialog button').forEach(b=>b.disabled=true);await new Promise(r=>setTimeout(r,850));
    let n=0;for(const item of snapshot){const r=rowById(item.id);if(r&&!r.deleted&&r.ep===request.episode&&r.source===item.source&&r.text===item.oldText&&state.termsVersion===request.termsVersion){r.text=demoTranslation(r.source,request);r.translatedSource=r.source;r.reviewed=false;log(r,'使用最新 AI 术语映射生成英语示例译文');n++;}}
     busy=false;if(launch)stage='translation';save();d.close();render();toast(launch?`翻译任务完成：字幕与 ${n} 条画面字已生成示例译文`:`已生成 ${n} 条示例译文，可继续编辑或直接修改对应行`);
  }
  function deleteModal(ids){const list=ids.map(rowById).filter(r=>r&&!r.deleted);if(!list.length)return;modal(`删除 ${list.length} 条画面字`,'删除后将从当前编辑器移除',`<p>将删除所选画面字及其英语译文。其他集、对白字幕和配音不受影响。</p><div class="result-list">${list.slice(0,5).map(r=>`<div><span>${esc(r.source)}</span><span class="muted">${time(r.start)}</span></div>`).join('')}</div>`,B('取消','close')+B('确认删除','confirm-delete','danger'));d.dataset.deleteIds=JSON.stringify(ids);}
   function extractModal(){modal('重新提取画面字','将重新自动识别并生成画面字结果',`<div class="modal-note warning extract-overwrite-warning">${I('triangle-alert')}<div><strong>将覆盖当前画面字结果及译文</strong><span>系统会重新自动识别当前集的画面文字，并生成新的画面字结果。请确认后继续。</span></div></div>`,B('取消','close')+B('开始提取','run-extract','primary'));}
  async function runExtract(retry=false){
     const failed=retry?JSON.parse(d.dataset.failedEps||'[]'):[],result='success',eps=retry&&failed.length?failed:[ep];
    busy=true;extractLoading=true;d.close();render();
    const progress=$('#screen-loading-progress'),progressText=$('#screen-loading-text');
    await new Promise(r=>setTimeout(r,450));if(progress)progress.style.width='55%';if(progressText)progressText.textContent='已定位候选区域，正在调用 OCR 模型…';await new Promise(r=>setTimeout(r,300));if(progress)progress.style.width='82%';if(progressText)progressText.textContent='正在识别文字并合并连续帧…';await new Promise(r=>setTimeout(r,550));
    let added=0;const candidates={1:{source:'晚宴邀请函',start:65.2,end:67.2},2:{source:'盛华集团',start:41.4,end:43.4},3:{source:'三年前',start:62,end:64}};
    if(result!=='failed')for(const e of eps.filter(e=>!(result==='partial'&&e===3))){const c=candidates[e];if(!state.rows.some(r=>r.ep===e&&r.source===c.source&&r.start===c.start)){state.rows.push({id:state.nextId++,ep:e,...c,text:'',translatedSource:'',confirmed:false,reviewed:false,confidence:91,locateConfidence:93,origin:'auto',box:{x:.15,y:.195,w:.60,h:.07},deleted:false,edited:false,history:[{at:'刚刚',text:'视觉定位模型 → OCR 模型，两阶段自动提取；保留模型置信度标记'}]});added++;}}
    state.rows.sort((a,b)=>a.ep-b.ep||a.start-b.start);busy=false;extractLoading=false;save();render();
    toast(`重新提取完成，已更新 ${added} 条画面字结果及译文`);
  }
  function completeFinish(){state.finished[stage+':'+ep]=true;save();render();toast('本集画面字处理已完成，后续仍可继续修改');}
  function finish(){completeFinish();}
  function clearFilters(){search='';filterStatus='';filterOrigin='';lowOnly=false;const searchEl=$('#search'),statusEl=$('#filter-status'),sourceEl=$('#filter-source'),lowEl=$('#low-only');if(searchEl)searchEl.value='';if(statusEl)statusEl.value='';if(sourceEl)sourceEl.value='';if(lowEl)lowEl.checked=false;}
  function goStage(s){episodePage=false;setTrackPickerOpen(false);candidatePanel=null;pause();cancelCapture();stage=s;checked.clear();batchMode=null;render();}
  function setEpisode(e){candidatePanel=null;ep=Math.max(1,Math.min(3,e));checked.clear();clearFilters();selected=rows()[0]?.id;pause();seek(rows()[0]?.start||0);render();}
  function enterBatch(kind){candidatePanel=null;batchMode=kind;checked.clear();render();toast(kind==='translate'?'请选择需要翻译的画面字段落':'请选择需要删除的画面字段落');}
  function exitBatch(){batchMode=null;checked.clear();render();}
  function confirmBatch(){
    const ids=batchSelectableRows().filter(r=>checked.has(r.id)).map(r=>r.id);
    if(!ids.length)return;
    const label=batchMode==='translate'?'批量翻译':'批量删除';
    const list=ids.map(rowById).filter(Boolean);
    modal(`确认${label}`,`已选择 ${ids.length} 段`,`<p>${batchMode==='translate'?'将为所选画面字生成或更新英语译文，沿用最新已保存的 AI 术语映射。':'将删除所选画面字及其译文，删除后不可在当前编辑器恢复。'}</p>${batchMode==='translate'?instructionField('batch-translation-instruction'):''}<div class="result-list">${list.slice(0,6).map(r=>`<div><span>${esc(r.source)}</span><span class="muted">${time(r.start)}</span></div>`).join('')}</div>`,B('取消','close')+B(`确认${label}`,'batch-final-confirm',batchMode==='delete'?'danger':'primary'),'alert-triangle');
    d.dataset.batchIds=JSON.stringify(ids);
  }
  async function runDirectBatchTranslation(ids,instruction=''){
    const targets=ids.map(rowById).filter(r=>r&&!r.deleted&&r.source.trim());
    if(!targets.length){toast('请先填写需要翻译的画面字原文',true);return;}
    const request=translationRequest(targets,instruction),snapshot=request.items;
    busy=true;modal('正在批量翻译',`已选择 ${snapshot.length} 段`,`<div class="progress-box"><span>正在生成画面字译文…</span><div class="progress-track"><span style="width:42%"></span></div><small>已选择段落将按出现时间写回列表</small></div>`,'','languages');
    $$('dialog button').forEach(b=>b.disabled=true);await new Promise(r=>setTimeout(r,700));
    let n=0;snapshot.forEach(item=>{const r=rowById(item.id);if(r&&!r.deleted&&r.ep===request.episode&&r.source===item.source&&r.text===item.oldText&&state.termsVersion===request.termsVersion){r.text=demoTranslation(r.source,request);r.translatedSource=r.source;log(r,'使用最新 AI 术语映射批量生成英语示例译文');n++;}});
    busy=false;batchMode=null;checked.clear();save();d.close();render();toast(`已完成 ${n} 段画面字翻译`);
  }
  document.addEventListener('click',event=>{
    if(!event.target.closest('.track-picker-anchor'))setTrackPickerOpen(false);
    const b=event.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,id=Number(b.dataset.id),ids=[...checked];
    if(a==='toggle-tracks')setTrackPickerOpen($('#track-picker').hidden);
    else if(a==='stage')goStage(b.dataset.stage);
    else if(a==='tab'){tab=b.dataset.tab;render();}
    else if(a==='prev-episode')setEpisode(ep-1);
    else if(a==='next-episode')setEpisode(ep+1);
    else if(a==='open-episode'){close();setEpisode(+b.dataset.ep);}
    else if(a==='locate')locate(id);
    else if(a==='close')close();
    else if(a==='add')editModal();
    else if(a==='capture')beginCapture();
    else if(a==='recapture'){selected=id;renderFrame();beginCapture(id);}
    else if(a==='edit-time'||a==='edit-region')editModal(rowById(id));
    else if(a==='batch-start-translate')enterBatch('translate');
    else if(a==='batch-start-delete')enterBatch('delete');
    else if(a==='batch-cancel')exitBatch();
    else if(a==='batch-select-empty'){checked.clear();batchSelectableRows().filter(r=>!r.text.trim()).forEach(r=>checked.add(r.id));renderRows();toast(`已选中 ${checked.size} 段原文非空、译文为空的画面字`);}
    else if(a==='batch-confirm')confirmBatch();
    else if(a==='batch-final-confirm'){const selectedIds=JSON.parse(d.dataset.batchIds||'[]');if(batchMode==='translate'){const instruction=($('#batch-translation-instruction')?.value||'').trim();close();runDirectBatchTranslation(selectedIds,instruction);}else{selectedIds.map(rowById).filter(Boolean).forEach(r=>{r.deleted=true;});batchMode=null;checked.clear();save();close();render();toast(`已删除 ${selectedIds.length} 段画面字`);}}
    else if(a==='save-draft')saveDraft();
    else if(a==='insert-between')insertBetween(id);
    else if(a==='adopt-ocr-candidate')adoptOcrCandidate();
    else if(a==='edit-ocr-details')editOcrDetails();
    else if(a==='edit-ocr-candidate')editOcrDetails();
    else if(a==='dismiss-candidate'){candidatePanel=null;render();}
    
    else if(a==='translate-one')translationCandidateModal(id);
    else if(a==='confirm-screen-translation')confirmScreenTranslation(id);
    else if(a==='translate-all')translateModal(rows().map(r=>r.id));
    else if(a==='batch-translate')translateModal(ids);
    else if(a==='launch')translateModal(rows().map(r=>r.id),true);
    else if(a==='run-translation')runTranslation();
    else if(a==='adopt-translation-candidate')adoptTranslationCandidate(id);
    else if(a==='delete')deleteModal([id]);
    else if(a==='batch-delete')deleteModal(ids);
    else if(a==='confirm-delete'){const list=JSON.parse(d.dataset.deleteIds||'[]');for(const i of list){const r=rowById(i);if(r)r.deleted=true;checked.delete(i);}if(list.includes(selected))selected=rows()[0]?.id;save();close();render();toast(`已删除 ${list.length} 条画面字`);}
    else if(a==='clear-selection'){checked.clear();renderRows();}
    else if(a==='clear-filter'){clearFilters();renderRows();}
    else if(a==='filter-attention'||a==='filter-unconfirmed'||a==='go-unconfirmed'){close();tab='screen';render();}
    else if(a==='complete-finish'){close();completeFinish();}
    else if(a==='go-unfinished'){close();clearFilters();tab='screen';render();}
    else if(a==='extract')extractModal();
    else if(a==='run-extract')runExtract();
    else if(a==='retry-extract')runExtract(true);
    else if(a==='view-results'){close();tab='screen';clearFilters();render();}
    else if(a==='finish')finish();
    else if(a==='terms')openTerms();
    else if(a==='save-terms')saveTerms();
    else if(a==='add-term'){$('#term-edit-list').insertAdjacentHTML('beforeend',termRow());icons();}
    else if(a==='remove-term')b.closest('.term-edit-row')?.remove();
    else if(a==='export'){const menu=$('#export-menu'),button=$('.export-dropdown [data-action="export"]');if(menu&&button){const open=button.getAttribute('aria-expanded')==='true';button.setAttribute('aria-expanded',String(!open));menu.classList.toggle('open',!open);}}
    else if(a==='download-subtitles'||a==='download-audio'||a==='download-video'){toast('该原型仅演示画面字导出',true);}
    else if(a==='download-screen-xlsx')downloadScreenXlsx();
    else if(a==='zoom-in'||a==='zoom-out'){zoom=Math.max(100,Math.min(300,zoom+(a==='zoom-in'?25:-25)));renderTimeline();}
    else if(a==='seek')seek(+b.dataset.time);
    else if(a==='copy-current-time'){const value=time(current);navigator.clipboard?.writeText(value)?.catch(()=>{});toast(`已复制当前进度时间 ${value}`);}
    else if(a==='seek-start')seek(0);
    else if(a==='rewind')seek(current-5);
    else if(a==='forward')seek(current+5);
    else if(a==='play'){if(playing)pause();else{cancelCapture();playing=true;$('#play-button').innerHTML=I('pause');$('#play-button').setAttribute('aria-label','暂停');icons();playbackTimer=setInterval(()=>{seek(Math.round((current+.1)*1000)/1000);const r=previewRows()[0];if(r&&r.id!==selected&&!candidatePanel){selected=r.id;renderRows();renderTimeline();}if(current>=92)pause();},100);}}
    else if(a==='video-mode'){videoMode=b.dataset.video;const buttons=$$('[data-video]');buttons.forEach(x=>{const cls=[...x.classList].find(c=>c.includes('_tabItemActive_'));if(cls)x.classList.remove(cls);x.style.color=x===b?'#fff':'#ffffff70';x.style.fontWeight=x===b?'600':'400';});$('#video-indicator').style.transform=`translateX(${videoMode==='source'?0:100}%)`;renderFrame();}
    else if(a==='help')help();
    else if(a==='reset')modal('重置本原型示例','只影响这个原型自己的本地数据',`<p>将清空本原型中的编辑与删除记录，恢复初始示例。其他本地原型不受影响。</p>`,B('取消','close')+B('确认重置','reset-confirm','danger'));
    else if(a==='reset-confirm'){state=seed();persist();checked.clear();clearFilters();stage='translation';ep=1;tab='screen';selected=1;pause();seek(5.2);close();render();toast('已恢复初始示例');}
  });
  document.addEventListener('pointerdown',event=>{const record=event.target.closest('[data-record]');if(record&&!event.target.closest('button,input[type=checkbox]')){const id=+record.dataset.record;if(selected!==id){candidatePanel=null;selected=id;seek(rowById(id).start);render();}}});
  document.addEventListener('focusin',event=>{const t=event.target;if(t.matches('[data-field],[data-time-field]'))inputBaselines.set(t,t.value);});
  document.addEventListener('focusout',event=>{
    const t=event.target;
    if(t.matches('[data-time-field]')){
      const r=rowById(t.dataset.id),value=t.value.trim(),parsed=parseTime(value);
      if(!r)return;
      if(!Number.isFinite(parsed)||parsed<0||parsed>92){t.value=time(r.start);toast('出现时间格式错误，请输入 HH:MM:SS.mmm（范围 00:00:00.000–00:01:32.000）',true);return;}
      if(parsed!==r.start){r.start=parsed;r.at=parsed;r.end=Math.min(92,parsed+(r.duration||2));r.edited=true;log(r,'手动编辑出现时间');save();render();toast('已更新画面字出现时间');}
      else t.value=time(r.start);
      return;
    }
    if(!t.matches('[data-field]'))return;const r=rowById(t.dataset.id),field=t.dataset.field,value=t.value.trim();
    if(!value&&field==='source'){r.source='';t.value='';r.edited=true;save();refreshEditedRow(r);if(batchMode)renderBatch();renderFrame();renderTimeline();return;}
    if(value!==inputBaselines.get(t)){r[field]=value;if(field==='text')r.translatedSource=r.source;t.value=value;log(r,field==='source'?'人工修正原文，已有译文需复核':'人工修正英语译文');save();refreshEditedRow(r);renderFrame();renderTimeline();}
  });
  document.addEventListener('input',event=>{
    const t=event.target;
    if(t.id==='translation-instruction'){if(candidatePanel?.type==='translation')candidatePanel.instruction=t.value;}
    if(t.id==='translation-instruction'||t.id==='batch-translation-instruction'){const counter=document.getElementById(t.id+'-count');if(counter)counter.textContent=`${t.value.length}/200`;}
    if(t.matches('[data-field]')){const r=rowById(t.dataset.id),field=t.dataset.field;r[field]=t.value;r.edited=true;r.reviewed=false;if(field==='source')r.confirmed=false;else r.translatedSource=r.source;save();refreshEditedRow(r);if(batchMode)renderBatch();renderFrame();}
    if(t.id==='search'){search=t.value;renderRows();}if(t.id==='seek'){pause();seek(+t.value);}
  });
  document.addEventListener('change',event=>{const t=event.target;if(t.id==='episode')setEpisode(+t.value);if(t.dataset.check){const r=rowById(t.dataset.check);t.checked&&!t.disabled&&r&&batchSelectable(r)?checked.add(+t.dataset.check):checked.delete(+t.dataset.check);renderRows();}if(t.id==='select-all'){checked.clear();if(t.checked)batchSelectableRows().forEach(r=>checked.add(r.id));renderRows();}if(t.id==='filter-status'){filterStatus=t.value;renderRows();}if(t.id==='filter-source'){filterOrigin=t.value;renderRows();}if(t.id==='low-only'){lowOnly=t.checked;renderRows();}if(t.id==='show-box')renderFrame();if(t.id==='screen-track')renderTimeline();if(t.id==='recognition-case'){const value=t.value;if(value!=='success'){close();toast(value==='empty'?'当前区域未检测到文字，可重新框选 OCR 或使用“插入”手动添加':'OCR 识别失败，可重新框选 OCR 或使用“插入”手动添加',true);return;}$('#recognition-message').innerHTML='';$('#draft-source').disabled=false;$('#modal [data-action="save-draft"]').disabled=false;icons();}});
  document.addEventListener('change',event=>{
    const input=event.target,key=input.dataset.trackVisibility;
    if(!['source','target','screen'].includes(key))return;
    state.trackVisibility ??= {};state.trackVisibility[stage] ??= {};state.trackVisibility[stage][key]=input.checked;
    persist();renderTrackVisibility();
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!$('#track-picker').hidden){setTrackPickerOpen(false,true);event.preventDefault();event.stopImmediatePropagation();}
  });
  const scene=$('#scene');
  scene.addEventListener('pointerdown',event=>{if(!capture)return;event.preventDefault();const rect=scene.getBoundingClientRect();drawStart={x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};scene.setPointerCapture(event.pointerId);$('#draw-rect').hidden=false;paintBox({x:drawStart.x,y:drawStart.y,w:0,h:0});});
  function drawingBox(event){const rect=scene.getBoundingClientRect(),x=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),y=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));return {x:Math.min(drawStart.x,x),y:Math.min(drawStart.y,y),w:Math.abs(drawStart.x-x),h:Math.abs(drawStart.y-y)};}
  function paintBox(b){Object.assign($('#draw-rect').style,{left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'});}
  scene.addEventListener('pointermove',event=>{if(capture&&drawStart)paintBox(drawingBox(event));});
  scene.addEventListener('pointercancel',()=>{drawStart=null;$('#draw-rect').hidden=true;});
  scene.addEventListener('pointerup',event=>{if(!capture||!drawStart)return;const box=drawingBox(event);drawStart=null;$('#draw-rect').hidden=true;if(box.w<.04||box.h<.015){toast('框选区域过小，请重新拖拽',true);return;}const old=boxEditId?rowById(boxEditId):null;const original=rows().find(r=>r.id===selected);const source=old?.source||original?.source||'盛华集团';capture=false;renderFrame();showOcrLoading({...old,ep,start:old?.start??current,end:old?.end??Math.min(92,current+2),box,source,text:old?.text??'',origin:old?.origin||'ocr',confidence:94,ocrCandidate:old?ocrCandidateText(old):undefined,ocrCandidateBox:old?box:undefined});});
  document.addEventListener('pointerdown',event=>{const clip=event.target.closest('#ocr-lane .clip');if(!clip)return;const r=rowById(clip.dataset.id);if(!r)return;dragOcrId=r.id;dragOcrClip=clip;dragOcrLane=clip.closest('#ocr-lane');dragOcrStartX=event.clientX;dragOcrOrigin=r.start;dragOcrMoved=false;clip.classList.add('dragging');clip.setPointerCapture?.(event.pointerId);});
  document.addEventListener('pointermove',event=>{if(!dragOcrClip||!dragOcrLane)return;const rect=dragOcrLane.getBoundingClientRect(),delta=(event.clientX-dragOcrStartX)/rect.width*92;if(Math.abs(delta)>0.02)dragOcrMoved=true;const next=Math.max(0,Math.min(92,dragOcrOrigin+delta));dragOcrClip.style.left=(next/92*100)+'%';dragOcrClip.title=`${dragOcrClip.textContent.trim()} · ${time(next)}`;});
  document.addEventListener('pointerup',event=>{if(!dragOcrClip)return;const clip=dragOcrClip,r=rowById(dragOcrId),rect=dragOcrLane?.getBoundingClientRect();let next=dragOcrOrigin;if(rect&&dragOcrMoved)next=Math.max(0,Math.min(92,dragOcrOrigin+(event.clientX-dragOcrStartX)/rect.width*92));clip.classList.remove('dragging');dragOcrId=null;dragOcrClip=null;dragOcrLane=null;if(!r||!dragOcrMoved)return;next=Math.round(next*1000)/1000;r.start=next;r.at=next;r.end=Math.min(92,next+(r.duration||2));selected=r.id;seek(next);log(r,'轨道拖动：调整画面字出现时间');save();render();toast('已更新画面字出现时间');});
  $('#ruler').addEventListener('click',e=>{const rect=$('#ruler').getBoundingClientRect();seek((e.clientX-rect.left)/rect.width*92);});
  $$('.track-lane').forEach(l=>l.addEventListener('click',e=>{if(e.target.closest('button'))return;const rect=l.getBoundingClientRect();seek((e.clientX-rect.left)/rect.width*92);}));
  d.addEventListener('cancel',event=>{if(busy)event.preventDefault();else{draft=null;boxEditId=null;}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&capture){cancelCapture();event.preventDefault();}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();save();toast('已保存至本地');}if(event.code==='Space'&&!d.open&&!event.target.matches('textarea,input,select,button')){event.preventDefault();$('#play-button').click();}});
  function downloadScreenXlsx(){const safe=v=>{const s=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"';};const cols=['开始时间','画面字原文','画面字译文'];const text='\uFEFF'+[cols.map(safe).join(','),...rows().map(r=>[time(r.start),r.source,r.text].map(safe).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([text],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download=`DramaVerse_第${ep}集_画面字.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);document.querySelector('.export-dropdown [data-action="export"]')?.setAttribute('aria-expanded','false');document.querySelector('#export-menu')?.classList.remove('open');toast(`已导出第 ${ep} 集画面字表格`);}
  function help(){modal('交互演示说明','基于本地 Drama Verse 编辑器真实样式',`<p>① 顶部切换资产提取、翻译、配音三个阶段。<br>② “重新提取”会先由视觉定位模型找出画面字区域与出现时间，再由 OCR 模型识别文本；支持成功、部分失败和重试。所有结果默认进入翻译。<br>③ 视频上方“框选 OCR”支持真实拖拽选区；先展示 OCR Loading，新增结果进入列表，重新框选已有段落时候选显示在对应段落下方。<br>④ 画面字按出现时间排序；出现时间可直接在列表编辑，也可拖动画面字轨道固定长度滑块调整；视频预览当前进度时间可点击复制。<br>⑤ 批量翻译 / 批量删除先进入选择模式，确认后还会显示二次确认提示。刷新页面保留数据。</p><div class="modal-note">${I('info')}<span>这是独立 HTML 交互原型。场景画面、OCR 和翻译使用示例；未连接真实识别、翻译、配音或线上接口。长剧演示只包含 3 集。</span></div><p>界面样式直接引用本地前端构建 CSS；新增画面字功能单独实现。既有字幕编辑只展示上下文。</p>`,B('重置本原型数据','reset','danger')+B('开始体验','close','primary'),'info');}
  /* EPISODES */
  window.__DV_OCR__={snapshot:()=>structuredClone(state),view:()=>({stage,tab,ep,selected,current,capture,playing,page:episodePage?'episodes':'editor',previewBoxSeconds:PREVIEW_BOX_SECONDS}),lastTranslationRequest:()=>structuredClone(lastTranslationRequest),lastEpisodeTranslationRequest:()=>structuredClone(lastEpisodeTranslationRequest),storageKey:KEY};
  render();
})();


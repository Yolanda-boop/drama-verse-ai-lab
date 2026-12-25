  // 提取与翻译任务列表分开管理状态和选择，共用本剧的字幕与画面字资产。
  let episodePage=['#episodes','#extract-episodes'].includes(location.hash),episodeListType=location.hash==='#extract-episodes'?'extract':'translation';
  const episodeSelections={extract:new Set(),translation:new Set()},episodeRunning=new Map();
  let episodeChecks=episodeSelections[episodeListType],pendingEpisodeAction=null,episodeReturnFocus=null,lastEpisodeTranslationRequest=null,lastEpisodeExtractionRequest=null;
  const episodeStatusLabels={extracted:'提取完成',extract_edited:'提取已校对',translated:'翻译完成',translation_edited:'翻译已校对',dubbing_edited:'配音已校对'};
  const defaultSubtitleAssets=()=>[
    ['林念','G1','这份合约，你应该很熟悉。','This contract should look familiar.'],['顾言','G1','你为什么会有这个？','How did you get this?'],['林念','G2','三年前，你亲手签下的名字。','You signed it yourself three years ago.'],['顾言','G2','林念，事情不是你想的那样。',"Lin Nian, it’s not what you think."],['林念','G3','那你告诉我，真相是什么？','Then tell me the truth.']
  ].map(([speaker,group,source,target],i)=>({speaker,group,source,target,start:5.2+i*4.2,end:8.6+i*4.2}));
  function episodeSubtitles(id){return state.episodeSubtitleAssets?.[id]||defaultSubtitleAssets();}
  function renderEpisodeSubtitles(){
    $('#subtitle-rows').innerHTML=episodeSubtitles(ep).map((a,i)=>`<article class="subtitle-grid subtitle-record"><div class="speaker"><b>${esc(a.speaker[0])}</b>${esc(a.speaker)}</div><span class="group">${esc(a.group)}</span><div><small>${time(a.start)} → ${time(a.end)}</small><textarea aria-label="第${i+1}段原文" readonly>${esc(a.source)}</textarea></div><div class="subtitle-target"><small>${time(a.start)} → ${time(a.end)}${stage==='dubbing'?' · TTS 已合成':''}</small><textarea aria-label="第${i+1}段译文" readonly>${esc(state.episodeSubtitleTargets?.[ep]?.[i]??a.target??'')}</textarea></div></article>`).join('');
  }
  function episodeTask(id,type=episodeListType){
    const key=type==='extract'?'episodeExtractTasks':'episodeTasks';state[key] ??= {};
    return state[key][id] ??= {status:type==='extract'?(id===1?'extract_edited':'extracted'):({1:'translation_edited',2:'translated',3:'dubbing_edited'})[id]||'translated'};
  }
  const episodeIds=()=>[1,2,3];
  const episodeScreenRows=ids=>state.rows.filter(r=>!r.deleted&&ids.includes(r.ep)&&r.source.trim());
  function renderEpisodePage(){
    $('.editorApp').hidden=episodePage;$('#episodes-page').hidden=!episodePage;$('#episodes-demo-tab').classList.toggle('active',episodePage);
    $$('.demo-bar [data-stage]').forEach(b=>b.classList.toggle('active',!episodePage&&b.dataset.stage===stage));
    for(const id of episodeRunning.keys())Object.values(episodeSelections).forEach(set=>set.delete(id));
    if(!episodePage)return;
    const extract=episodeListType==='extract',verb=extract?'重新提取':'重新翻译';
    $('#episodes-page').classList.toggle('extract-list',extract);$('#episodes-page').setAttribute('aria-label',extract?'字幕提取任务集列表':'翻译任务集列表');
    $('#episodes-page-heading').textContent=extract?'字幕提取任务':'翻译任务';
    $$('.episode-task-tabs button').forEach(b=>{const active=b.dataset.listType===episodeListType;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));});
    const quick=extract?[['extracted','提取完成'],['extract_edited','提取已校对']]:[['translated','翻译完成'],['translation_edited','翻译已校对']];
    $('#episode-filters').innerHTML=`<span>快捷选择：</span>${quick.map(([status,label])=>B(label,'episode-select-status','small',`data-status="${status}"`)).join('')}${B(extract?'全选可提取':'全选可重翻','episode-select-all','small')}${B('清空选择','episode-clear','text small',`id="episode-clear" ${episodeChecks.size?'':'hidden'}`)}`;
    const columns=['','序号','集 ID','集名称','任务类型',...(extract?['原文来源']:[]),'状态','质检提醒','创建人','创建时间','更新人','更新时间','操作'];
    $('#episode-table-head').innerHTML='<tr>'+columns.map((text,i)=>`<th class="${i===columns.length-1?'episode-fixed-actions':''}">${i===0?'<input type="checkbox" id="episode-select-all" aria-label="全选可'+verb+'的集">':text}</th>`).join('')+'</tr>';
    $('#episode-rows').innerHTML=episodeIds().map(id=>{
      const task=episodeTask(id),job=episodeRunning.get(id),running=!!job,label=running?(job.operation==='extract'?'提取中':'翻译中'):episodeStatusLabels[task.status];
      return `<tr data-episode-row="${id}" class="${episodeChecks.has(id)?'episode-selected':''}"><td><input type="checkbox" data-episode-check="${id}" aria-label="选择第 ${id} 集" ${episodeChecks.has(id)?'checked':''} ${running?'disabled':''}></td><td class="episode-mono">${id}</td><td class="episode-mono">${(extract?91830:92830)+id}</td><td><strong>第 ${id} 集</strong></td><td><span class="episode-type ${extract?'episode-type-extract':''}">${I(extract?'file-search':'audio-lines')}${extract?'字幕提取':'翻译并配音'}</span></td>${extract?'<td class="episode-origin">AI提取</td>':''}<td><span class="episode-status ${running?'episode-progress':''}" aria-live="polite">${I(running?'loader-circle':'circle-check')}${label}</span></td><td class="muted">-</td><td class="muted">Shuyi</td><td class="episode-mono muted">2026-11-27 14:20:18</td><td class="muted">Shuyi</td><td class="episode-mono muted">${task.updatedAt?esc(task.updatedAt.replace('T',' ').slice(0,19)):'2026-11-27 15:08:26'}</td><td class="episode-fixed-actions"><div class="episode-row-actions">${B(I(extract?'refresh-cw':'languages')+verb,extract?'episode-reextract-one':'episode-retranslate-one','small',`data-episode="${id}" ${running?'disabled':''}`)}${B(I('square-pen')+'编辑','episode-edit','small primary',`data-episode="${id}" ${running?'disabled':''}`)}</div></td></tr>`;
    }).join('');
    const eligible=episodeIds().filter(id=>!episodeRunning.has(id)),count=eligible.filter(id=>episodeChecks.has(id)).length,all=$('#episode-select-all');
    all.checked=!!eligible.length&&count===eligible.length;all.indeterminate=count>0&&count<eligible.length;all.disabled=!eligible.length;
    $('#episode-clear').hidden=!count;$('#episode-batch-bar').hidden=!count;$('#episode-batch-count').textContent=`已选 ${count} 集`;
    $('#episode-batch-operation').dataset.action=extract?'episode-reextract-batch':'episode-retranslate-batch';$('#episode-batch-operation').innerHTML=I(extract?'refresh-cw':'languages')+verb;
  }
  function showEpisodePage(type=stage==='extract'?'extract':'translation'){
    pause();cancelCapture();candidatePanel=null;setTrackPickerOpen(false);episodeListType=type;episodeChecks=episodeSelections[type];episodePage=true;render();
  }
  $('#back-button').addEventListener('click',()=>showEpisodePage());
  function openEpisodeEditor(id){
    if(episodeRunning.has(id)){toast('当前集正在处理中，请稍后进入编辑器',true);return;}
    episodePage=false;stage=episodeListType==='extract'?'extract':episodeTask(id).status.startsWith('dubbing')?'dubbing':'translation';tab='screen';setEpisode(id);
  }
  function refreshEpisodeContentScope(){
    if(!pendingEpisodeAction)return;
    const subtitles=$('#episode-include-subtitles').checked,screen=$('#episode-include-screen').checked,extract=pendingEpisodeAction.operation==='extract';
    const emptyScreenOnly=!extract&&screen&&!subtitles&&!episodeScreenRows(pendingEpisodeAction.ids).length;
    $('#episode-content-impact').hidden=!subtitles&&!screen;
    $('#episode-dubbing-impact').hidden=extract||!subtitles||!pendingEpisodeAction.ids.some(id=>episodeTask(id,'translation').status.startsWith('dubbing'));
    $('#episode-scope-error').textContent=!subtitles&&!screen?'请至少选择一项。':emptyScreenOnly?'暂无可翻译的画面字，请选择字幕。':'';
    $('#episode-scope-error').hidden=(subtitles||screen)&&!emptyScreenOnly;
    $('#episode-confirm-operation').disabled=(!subtitles&&!screen)||emptyScreenOnly;
    const scope=extract?(subtitles&&screen?'字幕原文、时间轴及画面字结果与译文':subtitles?'字幕原文及时间轴':'画面字结果及译文'):(subtitles&&screen?'字幕和画面字译文':subtitles?'字幕译文':'画面字译文');
    $('#episode-content-impact-text').textContent=`将覆盖${scope}，含人工修改。`;
  }
  function openEpisodeAction(ids,operation,trigger){
    const targets=[...new Set(ids)].filter(id=>episodeIds().includes(id)&&!episodeRunning.has(id));if(!targets.length)return;
    pendingEpisodeAction={ids:targets,operation,taskType:episodeListType};episodeReturnFocus=trigger;
    const extract=operation==='extract',verb=extract?'重新提取':'重新翻译';
    modal(verb,targets.length===1?'第 '+targets[0]+' 集':'已选择 '+targets.length+' 集',
      `<fieldset class="episode-content-options"><legend>${extract?'提取':'翻译'}内容</legend><label class="episode-screen-option"><input type="checkbox" id="episode-include-subtitles" checked><span><strong>字幕</strong></span></label><label class="episode-screen-option"><input type="checkbox" id="episode-include-screen" checked><span><strong>画面字</strong></span></label></fieldset><div id="episode-content-impact" class="episode-screen-impact" aria-live="polite">${I('triangle-alert')}<span><span id="episode-content-impact-text"></span><span id="episode-dubbing-impact" hidden>重新翻译字幕后将回到翻译阶段。</span></span></div><div id="episode-scope-error" class="field-error" role="alert" hidden></div>`,
      B('取消','close')+B(extract?'确认提取':'确认翻译',extract?'episode-confirm-reextract':'episode-confirm-retranslate','primary','id="episode-confirm-operation"'),extract?'refresh-cw':'languages');
    refreshEpisodeContentScope();
  }
  function runEpisodeAction(){
    if(!pendingEpisodeAction)return;
    refreshEpisodeContentScope();if($('#episode-confirm-operation').disabled)return;
    const {operation,taskType}=pendingEpisodeAction,ids=pendingEpisodeAction.ids.filter(id=>!episodeRunning.has(id));if(!ids.length)return;
    const includeSubtitles=$('#episode-include-subtitles').checked,includeScreenText=$('#episode-include-screen').checked;
    const request={operation,taskType,episodeIds:ids,includeSubtitles,includeScreenText,contentTypes:[...(includeSubtitles?['subtitles']:[]),...(includeScreenText?['screenText']:[])],language:'en',items:includeScreenText&&operation==='translate'?episodeScreenRows(ids).map(r=>({id:r.id,episode:r.ep,source:r.source,oldText:r.text})):[],subtitleItems:includeSubtitles?ids.map(id=>({episode:id,assets:structuredClone(episodeSubtitles(id)),oldTargets:structuredClone(state.episodeSubtitleTargets?.[id]??null)})):[],terms:structuredClone(state.terms),termsVersion:state.termsVersion,createdAt:new Date().toISOString()};
    if(operation==='extract')lastEpisodeExtractionRequest=structuredClone(request);else lastEpisodeTranslationRequest=structuredClone(request);
    ids.forEach(id=>{episodeRunning.set(id,{operation,taskType});episodeChecks.delete(id);});pendingEpisodeAction=null;d.close();render();icons();
    const verb=operation==='extract'?'重新提取':'重新翻译',scope=includeSubtitles&&includeScreenText?'字幕及画面字':includeSubtitles?'字幕':'画面字';toast(`已发起 ${ids.length} 集${scope}${verb}`);
    setTimeout(()=>{
      let translated=0;
      if(operation==='extract'){
        if(includeSubtitles){state.episodeSubtitleAssets ??= {};for(const id of ids)state.episodeSubtitleAssets[id]=defaultSubtitleAssets().map(a=>({...a,target:''}));}
        if(includeScreenText){
          state.rows=state.rows.filter(r=>!ids.includes(r.ep));
          for(const r of seed().rows.filter(r=>ids.includes(r.ep))){state.rows.push({...r,id:state.nextId++,at:r.start,duration:r.end-r.start,source:r.source.replace('300万兀','300万元'),text:'',translatedSource:'',reviewed:false,edited:false,history:[{at:'刚刚',text:'集列表重新提取：视觉定位 → OCR 识别'}]});}
          state.rows.sort((a,b)=>a.ep-b.ep||a.start-b.start);if(ids.includes(ep)&&!rowById(selected))selected=rows()[0]?.id;
        }
      }else{
        for(const item of request.items){const r=rowById(item.id);if(!r||r.deleted||r.source!==item.source||r.text!==item.oldText||state.termsVersion!==request.termsVersion)continue;r.text=demoTranslation(r.source,request);r.translatedSource=r.source;r.reviewed=false;log(r,'集列表重新翻译：采用最新 AI 术语映射');translated++;}
        if(includeSubtitles){
          state.episodeSubtitleTargets ??= {};
          for(const item of request.subtitleItems){
            if(JSON.stringify(episodeSubtitles(item.episode))!==JSON.stringify(item.assets)||JSON.stringify(state.episodeSubtitleTargets[item.episode]??null)!==JSON.stringify(item.oldTargets))continue;
            state.episodeSubtitleTargets[item.episode]=item.assets.map(a=>defaultSubtitleAssets().find(sample=>sample.source===a.source)?.target||`[Demo] ${a.source}`);
          }
        }
      }
      for(const id of ids){
        episodeRunning.delete(id);const task=episodeTask(id,taskType);task.updatedAt=new Date().toISOString();
        task[operation==='extract'?'lastExtraction':'lastRetranslation']={includeSubtitles,includeScreenText,completedAt:task.updatedAt};
        if(operation==='extract'){task.status='extracted';delete state.finished['extract:'+id];}
        else if(includeSubtitles){task.status='translated';delete state.finished['translation:'+id];delete state.finished['dubbing:'+id];}
      }
      save();render();icons();toast(`${ids.length} 集${scope}${verb}完成${operation==='translate'&&includeScreenText?'，已更新 '+translated+' 条画面字译文':''}`);
    },1100);
  }
  document.addEventListener('change',event=>{
    const input=event.target;
    if(input.dataset.episodeCheck){const id=+input.dataset.episodeCheck;if(episodeRunning.has(id))return;input.checked?episodeChecks.add(id):episodeChecks.delete(id);renderEpisodePage();icons();}
    if(input.id==='episode-select-all'){episodeChecks.clear();if(input.checked)episodeIds().filter(id=>!episodeRunning.has(id)).forEach(id=>episodeChecks.add(id));renderEpisodePage();icons();}
    if(['episode-include-subtitles','episode-include-screen'].includes(input.id))refreshEpisodeContentScope();
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');if(!button||button.disabled)return;const action=button.dataset.action;
    if(action==='view-episodes')showEpisodePage();
    else if(action==='episode-list-type')showEpisodePage(button.dataset.listType);
    else if(action==='episode-edit')openEpisodeEditor(+button.dataset.episode);
    else if(['episode-reextract-one','episode-retranslate-one','episode-reextract-batch','episode-retranslate-batch'].includes(action))openEpisodeAction(action.endsWith('-one')?[+button.dataset.episode]:[...episodeChecks],action.includes('reextract')?'extract':'translate',button);
    else if(['episode-confirm-reextract','episode-confirm-retranslate'].includes(action))runEpisodeAction();
    else if(action==='episode-clear'){episodeChecks.clear();renderEpisodePage();icons();}
    else if(action==='episode-select-all'||action==='episode-select-status'){
      episodeChecks.clear();episodeIds().filter(id=>!episodeRunning.has(id)&&(action==='episode-select-all'||episodeTask(id).status===button.dataset.status)).forEach(id=>episodeChecks.add(id));renderEpisodePage();icons();
    }
  });
  d.addEventListener('close',()=>{if(pendingEpisodeAction){pendingEpisodeAction=null;if(episodeReturnFocus?.isConnected)episodeReturnFocus.focus();}});

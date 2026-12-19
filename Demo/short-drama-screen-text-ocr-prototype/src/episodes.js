  // 集列表与编辑器共用画面字、术语映射和本地存储；仅模拟任务提交和完成。
  let episodePage=location.hash==='#episodes',episodeChecks=new Set(),episodeRunning=new Set(),pendingEpisodeIds=[],episodeReturnFocus=null,lastEpisodeTranslationRequest=null;
  const episodeStatusLabels={translated:'翻译完成',translation_edited:'翻译已校对',dubbing_edited:'配音已校对'};
  function episodeTask(id){
    state.episodeTasks ??= {};
    return state.episodeTasks[id] ??= {status:({1:'translation_edited',2:'translated',3:'dubbing_edited'})[id]||'translated'};
  }
  function episodeIds(){return [1,2,3];}
  function episodeScreenRows(ids){return state.rows.filter(r=>!r.deleted&&ids.includes(r.ep)&&r.source.trim());}
  function renderEpisodePage(){
    $('.editorApp').hidden=episodePage;$('#episodes-page').hidden=!episodePage;
    $('#episodes-demo-tab').classList.toggle('active',episodePage);
    $$('.demo-bar [data-stage]').forEach(b=>b.classList.toggle('active',!episodePage&&b.dataset.stage===stage));
    episodeRunning.forEach(id=>episodeChecks.delete(id));
    if(!episodePage)return;
    $('#episode-rows').innerHTML=episodeIds().map(id=>{
      const task=episodeTask(id),running=episodeRunning.has(id),label=running?'翻译中':episodeStatusLabels[task.status]||'翻译完成';
      return `<tr data-episode-row="${id}" class="${episodeChecks.has(id)?'episode-selected':''}"><td><input type="checkbox" data-episode-check="${id}" aria-label="选择第 ${id} 集" ${episodeChecks.has(id)?'checked':''} ${running?'disabled':''}></td><td class="episode-mono">${id}</td><td class="episode-mono">${92830+id}</td><td><strong>第 ${id} 集</strong></td><td><span class="episode-type">${I('audio-lines')}翻译并配音</span></td><td><span class="episode-status ${running?'episode-progress':''}" aria-live="polite">${I(running?'loader-circle':'circle-check')}${label}</span></td><td>简体中文</td><td>英语</td><td class="muted">Shuyi</td><td class="episode-fixed-actions"><div class="episode-row-actions">${B('重新翻译','episode-retranslate-one','small',`data-episode="${id}" ${running?'disabled':''}`)}${B(I('square-pen')+'编辑','episode-edit','small primary',`data-episode="${id}" ${running?'disabled':''}`)}</div></td></tr>`;
    }).join('');
    const eligible=episodeIds().filter(id=>!episodeRunning.has(id)),count=eligible.filter(id=>episodeChecks.has(id)).length;
    const all=$('#episode-select-all');all.checked=!!eligible.length&&count===eligible.length;all.indeterminate=count>0&&count<eligible.length;all.disabled=!eligible.length;
    $('#episode-clear').hidden=!count;$('#episode-batch-bar').hidden=!count;$('#episode-batch-count').textContent=`已选 ${count} 集`;
  }
  function showEpisodePage(){
    pause();cancelCapture();candidatePanel=null;setTrackPickerOpen(false);episodePage=true;render();
  }
  $('#back-button').addEventListener('click',showEpisodePage);
  function openEpisodeEditor(id){
    if(episodeRunning.has(id)){toast('当前集正在重新翻译，请稍后进入编辑器',true);return;}
    episodePage=false;stage=episodeTask(id).status.startsWith('dubbing')?'dubbing':'translation';tab='screen';setEpisode(id);
  }
  function refreshEpisodeTranslationScope(){
    const checked=$('#episode-include-screen')?.checked;
    const warning=$('#episode-screen-impact');if(!warning)return;
    warning.hidden=!checked;
    $('#episode-translation-scope').textContent=checked?'将重新翻译对白字幕和画面字，并覆盖现有译文。':'仅重新翻译对白字幕；当前画面字结果及译文保留。';
  }
  function openEpisodeRetranslate(ids,trigger){
    const targets=[...new Set(ids)].filter(id=>episodeIds().includes(id)&&!episodeRunning.has(id));if(!targets.length)return;
    pendingEpisodeIds=targets;episodeReturnFocus=trigger;
    const screenRows=episodeScreenRows(targets),dubbingCount=targets.filter(id=>episodeTask(id).status.startsWith('dubbing')).length;
    modal('确认重新翻译',`简体中文 → 英语 · ${targets.length===1?'第 '+targets[0]+' 集':'已选择 '+targets.length+' 集'}`,
      `<div class="episode-confirm-targets">${targets.map(id=>`<span>第 ${id} 集</span>`).join('')}</div><p>将基于当前校对后的原文重新翻译对白字幕，并覆盖现有字幕译文。</p><label class="episode-screen-option ${screenRows.length?'':'episode-option-disabled'}"><input type="checkbox" id="episode-include-screen" ${screenRows.length?'checked':'disabled'}><span><strong>同时重新翻译画面字</strong><small>${screenRows.length?'所选集共 '+screenRows.length+' 条可翻译画面字':'所选集暂无可翻译的画面字'}</small></span></label><div id="episode-screen-impact" class="episode-screen-impact">${I('triangle-alert')}<span>将覆盖所选集现有的画面字译文，包含人工修改内容。</span></div><p id="episode-translation-scope" class="episode-scope" aria-live="polite"></p>${dubbingCount?`<div class="modal-note warning">${I('info')}<span>其中 ${dubbingCount} 集处于配音阶段，重新翻译后将回到翻译阶段。</span></div>`:''}`,
      B('取消','close')+B('确认重新翻译','episode-confirm-retranslate','primary'),'languages');
    refreshEpisodeTranslationScope();
  }
  function runEpisodeRetranslate(){
    const ids=[...pendingEpisodeIds].filter(id=>!episodeRunning.has(id));if(!ids.length)return;
    const includeScreenText=!!$('#episode-include-screen')?.checked;
    const items=includeScreenText?episodeScreenRows(ids).map(r=>({id:r.id,episode:r.ep,source:r.source,oldText:r.text})):[];
    const request={episodeIds:ids,includeScreenText,language:'en',terms:structuredClone(state.terms),termsVersion:state.termsVersion,items,createdAt:new Date().toISOString()};
    lastEpisodeTranslationRequest=structuredClone(request);
    ids.forEach(id=>{episodeRunning.add(id);episodeChecks.delete(id);});pendingEpisodeIds=[];d.close();render();icons();
    toast(`已发起 ${ids.length} 集${includeScreenText?'字幕及画面字':'字幕'}重新翻译`);
    setTimeout(()=>{
      let translated=0;
      for(const item of items){
        const r=rowById(item.id);
        if(!r||r.deleted||r.ep!==item.episode||r.source!==item.source||r.text!==item.oldText||state.termsVersion!==request.termsVersion)continue;
        r.text=demoTranslation(r.source,request);r.translatedSource=r.source;r.reviewed=false;log(r,'集列表重新翻译：采用最新 AI 术语映射');translated++;
      }
      ids.forEach(id=>{
        episodeRunning.delete(id);const task=episodeTask(id);task.status='translated';task.lastRetranslation={includeScreenText,completedAt:new Date().toISOString()};
        // 本原型字幕使用预置译文；重翻时恢复对应集的示例译文。
        state.episodeSubtitleTargets ??= {};state.episodeSubtitleTargets[id]=['This contract should look familiar.','How did you get this?','You signed it yourself three years ago.',"Lin Nian, it’s not what you think.",'Then tell me the truth.'];
        delete state.finished['translation:'+id];delete state.finished['dubbing:'+id];
      });
      save();render();icons();
      toast(`${ids.length} 集重新翻译完成${includeScreenText?'，已更新 '+translated+' 条画面字译文':'，画面字译文已保留'}`);
    },1100);
  }
  document.addEventListener('change',event=>{
    const input=event.target;
    if(input.dataset.episodeCheck){const id=+input.dataset.episodeCheck;if(episodeRunning.has(id))return;input.checked?episodeChecks.add(id):episodeChecks.delete(id);renderEpisodePage();icons();}
    if(input.id==='episode-select-all'){episodeChecks.clear();if(input.checked)episodeIds().filter(id=>!episodeRunning.has(id)).forEach(id=>episodeChecks.add(id));renderEpisodePage();icons();}
    if(input.id==='episode-include-screen')refreshEpisodeTranslationScope();
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');if(!button||button.disabled)return;
    const action=button.dataset.action;
    if(action==='view-episodes')showEpisodePage();
    else if(action==='episode-edit')openEpisodeEditor(+button.dataset.episode);
    else if(action==='episode-retranslate-one')openEpisodeRetranslate([+button.dataset.episode],button);
    else if(action==='episode-retranslate-batch')openEpisodeRetranslate([...episodeChecks],button);
    else if(action==='episode-confirm-retranslate')runEpisodeRetranslate();
    else if(action==='episode-clear'){episodeChecks.clear();renderEpisodePage();icons();}
    else if(action==='episode-select-all'||action==='episode-select-status'){
      episodeChecks=new Set(episodeIds().filter(id=>!episodeRunning.has(id)&&(action==='episode-select-all'||episodeTask(id).status===button.dataset.status)));renderEpisodePage();icons();
    }
  });
  d.addEventListener('close',()=>{
    if(pendingEpisodeIds.length){pendingEpisodeIds=[];if(episodeReturnFocus?.isConnected)episodeReturnFocus.focus();}
  });

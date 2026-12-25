const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DV_PLAYWRIGHT||'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1221-1159-0_26.1221.1159.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const page=await context.newPage();page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(path.join(__dirname,'index.html')).href;
    const shots=path.join(__dirname,'screenshots');fs.mkdirSync(shots,{recursive:true});
    const snap=()=>page.evaluate(()=>window.__DV_OCR__.snapshot());
    const view=()=>page.evaluate(()=>window.__DV_OCR__.view());
    const tab=type=>page.locator(`.episode-task-tabs [data-list-type="${type}"]`).click();
    const select=id=>page.locator(`[data-episode-check="${id}"]`).check();
    const open=async(type,ids,batch=false)=>{
      if(batch){for(const id of ids)await select(id);await page.locator('#episode-batch-operation').click();}
      else await page.locator(`[data-episode-row="${ids[0]}"] [data-action="episode-${type==='extract'?'reextract':'retranslate'}-one"]`).click();
    };
    const cancel=()=>page.locator('#modal [data-action="close"]').last().click();
    const fixture=async(type)=>{
      await page.goto(url);await page.evaluate(()=>localStorage.removeItem(window.__DV_OCR__.storageKey));await page.reload();
      await page.evaluate(()=>{
        const s=window.__DV_OCR__.snapshot();s.episodeSubtitleAssets={};s.episodeSubtitleTargets={};
        for(const id of [1,2,3]){
          s.episodeSubtitleAssets[id]=[0,1].map(i=>({speaker:'林念',group:'G1',source:`人工字幕 ${id}-${i}`,target:`旧内嵌译文 ${id}-${i}`,start:1+id+i*4,end:3+id+i*4}));
          s.episodeSubtitleTargets[id]=[0,1].map(i=>`人工字幕译文 ${id}-${i}`);
        }
        s.rows.forEach(r=>r.text=`人工画面字译文 ${r.id}`);
        s.rows.find(r=>r.id===4).source='  ';
        s.terms[0].target='Latest Holdings';s.termsVersion++;
        localStorage.setItem(window.__DV_OCR__.storageKey,JSON.stringify(s));
      });
      await page.reload();await page.locator('[data-stage="'+(type==='extract'?'extract':'translation')+'"]').click();await page.locator('#back-button').click();
    };

    // 提取编辑器返回正确任务列表，列表切换独立保留勾选。
    await fixture('extract');assert.equal((await view()).episodeListType,'extract');
    assert.equal(await page.locator('#episodes-page-heading').innerText(),'字幕提取任务');
    assert.match(await page.locator('#episode-table-head').innerText(),/原文来源/);
    assert.equal(await page.locator('[data-action="episode-reextract-one"]').count(),3);
    await select(1);await tab('translation');assert.equal(await page.locator('[data-episode-check="1"]').isChecked(),false);
    await select(2);await tab('extract');assert.equal(await page.locator('[data-episode-check="1"]').isChecked(),true);assert.equal(await page.locator('[data-episode-check="2"]').isChecked(),false);
    await page.locator('[data-episode-row="1"] [data-action="episode-edit"]').click();assert.equal((await view()).stage,'extract');await page.locator('#back-button').click();
    await page.evaluate(()=>document.querySelector('#toasts').replaceChildren());await page.screenshot({path:path.join(shots,'episode-extract-list.png')});

    // 四个入口都默认双选，空选不可提交，取消 / Esc 不改变资产或发出请求。
    const initial=await snap();
    for(const type of ['extract','translation']){
      await tab(type);
      for(const batch of [false,true]){
        await open(type,batch?[1,2]:[3],batch);
        assert.equal(await page.locator('#episode-include-subtitles').isChecked(),true);
        assert.equal(await page.locator('#episode-include-screen').isChecked(),true);
        assert.equal(await page.locator('#episode-confirm-operation').isEnabled(),true);
        await page.locator('#episode-include-subtitles').uncheck();await page.locator('#episode-include-screen').uncheck();
        assert.equal(await page.locator('#episode-confirm-operation').isDisabled(),true);assert.match(await page.locator('#episode-scope-error').innerText(),/至少选择一项/);
        await page.locator('#episode-include-screen').check();assert.equal(await page.locator('#episode-confirm-operation').isEnabled(),true);
        if(batch)await page.keyboard.press('Escape');else await cancel();
      }
    }
    const cancelled=await snap();for(const key of ['rows','episodeSubtitleAssets','episodeSubtitleTargets'])assert.deepEqual(cancelled[key],initial[key]);
    assert.equal(await page.evaluate(()=>window.__DV_OCR__.lastEpisodeExtractionRequest()),null);assert.equal(await page.evaluate(()=>window.__DV_OCR__.lastEpisodeTranslationRequest()),null);

    // 共享处理逻辑的六种实际分流，交错从单集和批量入口提交。
    const cases=[];
    for(const operation of ['extract','translate'])for(const scope of ['subtitles','screenText','both']){
      const type=operation==='extract'?'extract':'translation',includeSubtitles=scope!=='screenText',includeScreenText=scope!=='subtitles';
      const batch=scope==='both',ids=batch?[1,2]:[3];
      await fixture(type);const before=await snap();await open(type,ids,batch);
      if(!includeSubtitles)await page.locator('#episode-include-subtitles').uncheck();
      if(!includeScreenText)await page.locator('#episode-include-screen').uncheck();
      const impact=await page.locator('#episode-content-impact-text').innerText();
      assert.equal(impact.includes('字幕'),includeSubtitles);assert.equal(impact.includes('画面字'),includeScreenText);
      if(operation==='translate'&&!includeSubtitles){assert.equal(await page.locator('#episode-dubbing-impact').isVisible(),false);await page.screenshot({path:path.join(shots,'episode-retranslate-screen-only.png')});}
      if(operation==='extract'&&scope==='both')await page.screenshot({path:path.join(shots,'episode-reextract-both.png')});
      await page.locator('#episode-confirm-operation').click();assert.equal(await page.locator('#modal').isVisible(),false);
      const request=await page.evaluate(op=>window.__DV_OCR__[op==='extract'?'lastEpisodeExtractionRequest':'lastEpisodeTranslationRequest'](),operation);
      assert.deepEqual(request.episodeIds,ids);assert.equal(request.includeSubtitles,includeSubtitles);assert.equal(request.includeScreenText,includeScreenText);
      assert.deepEqual(request.contentTypes,[...(includeSubtitles?['subtitles']:[]),...(includeScreenText?['screenText']:[])]);
      assert.equal(request.terms[0].target,'Latest Holdings');
      for(const id of ids){assert.equal(await page.locator(`[data-episode-check="${id}"]`).isDisabled(),true);assert.equal(await page.locator(`[data-episode-row="${id}"] [data-action="episode-edit"]`).isDisabled(),true);}
      if(operation==='extract'&&scope==='both'){
        // 切到另一任务列表仍阻止对同一集重复提交。
        await tab('translation');assert.equal(await page.locator('[data-episode-row="1"] [data-action="episode-retranslate-one"]').isDisabled(),true);
      }
      await page.waitForFunction(()=>!document.querySelector('.episode-progress'));const after=await snap();
      for(const id of [1,2,3]){
        const chosen=ids.includes(id),oldRows=before.rows.filter(r=>r.ep===id),newRows=after.rows.filter(r=>r.ep===id);
        if(!chosen||!includeScreenText)assert.deepEqual(newRows,oldRows);
        else if(operation==='extract'){
          assert.ok(newRows.length>0);assert.ok(newRows.every(r=>!r.text));assert.ok(newRows.every(r=>!oldRows.some(old=>old.id===r.id)));
        }else{
          assert.ok(newRows.some((r,i)=>r.text!==oldRows[i].text));
          for(const old of oldRows)if(!old.source.trim())assert.equal(newRows.find(r=>r.id===old.id).text,old.text);
          if(id===1)assert.equal(newRows.find(r=>r.id===1).text,'Latest Holdings');
          for(const old of oldRows){const current=newRows.find(r=>r.id===old.id);for(const key of ['source','start','end','box'])assert.deepEqual(current[key],old[key]);}
        }
        if(chosen&&includeSubtitles&&operation==='extract'){
          assert.notDeepEqual(after.episodeSubtitleAssets[id],before.episodeSubtitleAssets[id]);assert.ok(after.episodeSubtitleAssets[id].every(a=>!a.target));
        }else assert.deepEqual(after.episodeSubtitleAssets[id],before.episodeSubtitleAssets[id]);
        if(chosen&&includeSubtitles&&operation==='translate')assert.notDeepEqual(after.episodeSubtitleTargets[id],before.episodeSubtitleTargets[id]);
        else assert.deepEqual(after.episodeSubtitleTargets[id],before.episodeSubtitleTargets[id]);
      }
      if(operation==='translate'&&ids.includes(3))assert.equal(after.episodeTasks[3].status,includeSubtitles?'translated':'dubbing_edited');
      if(operation==='extract'&&includeSubtitles){
        await tab('extract');await page.locator(`[data-episode-row="${ids[0]}"] [data-action="episode-edit"]`).click();await page.locator('#subtitle-tab').click();
        assert.equal(await page.locator('#subtitle-rows .subtitle-record').count(),5);assert.equal(await page.locator('#subtitle-rows textarea').first().inputValue(),'这份合约，你应该很熟悉。');assert.equal(await page.locator('.subtitle-target').first().isVisible(),false);
      }
      cases.push({operation,scope,entry:batch?'batch':'single',episodeIds:ids});
    }

    // 提取确认在桌面与窄窗口内保持可见，列表仅内部横向滚动。
    await fixture('extract');await open('extract',[1,2],true);
    for(const size of [{width:1440,height:900},{width:1000,height:800},{width:390,height:844}]){
      await page.setViewportSize(size);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const r=await page.locator('#modal').boundingBox();assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=size.width+1&&r.y+r.height<=size.height+1);
      await page.locator('#episode-confirm-operation').scrollIntoViewIfNeeded();assert.equal(await page.locator('#episode-confirm-operation').isVisible(),true);
      if(size.width===390)await page.screenshot({path:path.join(shots,'episode-reextract-mobile.png')});
    }
    assert.deepEqual(errors,[]);
    const checks=['提取编辑器返回字幕提取任务集列表，编辑入口返回提取阶段','提取与翻译列表状态、选择分别管理','四个重新提取 / 翻译入口默认双选、至少一项、取消 / Esc 无提交','六种内容分支实际执行，未选内容与未选集保持不变','仅重翻画面字保留字幕及配音阶段','提交读取最新术语、跳过空画面字原文','提取完成后字幕资产与时间轴更新，提取编辑器隐藏译文','切换任务列表仍阻止运行中重复提交','1440 / 1000 / 390 宽度列表和弹窗无页面横向溢出'];
    const report={ok:true,checks,cases,errors};fs.writeFileSync(path.join(__dirname,'verification-episode-content-scope.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await context.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

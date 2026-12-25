const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DV_PLAYWRIGHT||'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1218-836-0_26.1218.836.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  try{
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const page=await context.newPage();page.setDefaultTimeout(8000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(path.join(__dirname,'index.html')).href;
    const snap=()=>page.evaluate(()=>window.__DV_OCR__.snapshot());
    const request=()=>page.evaluate(()=>window.__DV_OCR__.lastEpisodeTranslationRequest());
    const enter=()=>page.locator('[data-action="view-episodes"]').click();
    const select=id=>page.locator(`[data-episode-check="${id}"]`).check();
    const single=id=>page.locator(`[data-episode-row="${id}"] [data-action="episode-retranslate-one"]`).click();
    const openBatch=()=>page.locator('[data-action="episode-retranslate-batch"]').click();
    const submit=()=>page.locator('[data-action="episode-confirm-retranslate"]').click();
    const waitDone=()=>page.waitForFunction(()=>!document.querySelector('.episode-progress'));
    const fresh=async()=>{await page.goto(url);await page.evaluate(()=>localStorage.removeItem(window.__DV_OCR__.storageKey));await page.reload();};
    await fresh();await enter();
    assert.equal(await page.locator('[data-episode-row]').count(),3);assert.equal(await page.locator('.editorApp').isVisible(),false);assert.equal(await page.locator('#episode-batch-bar').isVisible(),false);
    await select(1);await select(2);assert.equal(await page.locator('#episode-batch-count').innerText(),'已选 2 集');
    const initial=await snap();await openBatch();assert.equal(await page.locator('#episode-include-screen').isChecked(),true);assert.match(await page.locator('#episode-content-impact').innerText(),/覆盖字幕和画面字译文，含人工修改/);
    await page.locator('#episode-include-screen').uncheck();assert.match(await page.locator('#episode-content-impact').innerText(),/覆盖字幕译文，含人工修改/);assert.doesNotMatch(await page.locator('#episode-content-impact').innerText(),/画面字/);
    await page.locator('#modal [data-action="close"]').last().click();assert.deepEqual((await snap()).rows,initial.rows);assert.equal(await request(),null);
    await openBatch();assert.equal(await page.locator('#episode-include-screen').isChecked(),true);await page.keyboard.press('Escape');

    // 单集入口只处理点选的第三集，不复用底部勾选的第一、二集。
    await single(3);assert.match(await page.locator('#modal').innerText(),/第 3 集/);assert.doesNotMatch(await page.locator('#modal').innerText(),/第 1 集|第 2 集/);assert.match(await page.locator('#modal').innerText(),/回到翻译阶段/);
    await page.locator('#episode-include-screen').uncheck();await submit();assert.equal(await page.locator('#modal').isVisible(),false);assert.equal(await page.locator('[data-episode-check="3"]').isDisabled(),true);
    assert.deepEqual((await request()).episodeIds,[3]);assert.equal((await request()).includeScreenText,false);assert.deepEqual((await request()).items,[]);await waitDone();
    assert.deepEqual((await snap()).rows,initial.rows);assert.equal((await snap()).episodeTasks[3].status,'translated');assert.equal(await page.locator('[data-episode-check="1"]').isChecked(),true);assert.equal(await page.locator('[data-episode-check="2"]').isChecked(),true);

    // 人工译文、空原文和最新术语夹具只写入隔离测试浏览器存储。
    await page.evaluate(()=>{const key=window.__DV_OCR__.storageKey,s=window.__DV_OCR__.snapshot();s.rows.find(r=>r.id===1).text='manual first episode';s.rows.find(r=>r.id===9).text='manual second episode';s.rows.find(r=>r.id===4).source='  ';s.rows.find(r=>r.id===4).text='keep empty source';s.terms[0].target='Shenghua Holdings';s.termsVersion++;localStorage.setItem(key,JSON.stringify(s));});await page.reload();await enter();
    const before=await snap();await single(1);await submit();const req=await request();assert.equal(req.includeScreenText,true);assert.deepEqual(req.episodeIds,[1]);assert.equal(req.items.length,7);assert.equal(req.terms[0].target,'Shenghua Holdings');await waitDone();
    const after=await snap();assert.equal(after.rows.find(r=>r.id===1).text,'Shenghua Holdings');assert.equal(after.rows.find(r=>r.id===4).text,'keep empty source');assert.equal(after.rows.find(r=>r.id===9).text,'manual second episode');assert.deepEqual(after.rows.filter(r=>r.ep!==1),before.rows.filter(r=>r.ep!==1));
    await page.locator('[data-episode-row="1"] [data-action="episode-edit"]').click();assert.equal((await page.evaluate(()=>window.__DV_OCR__.view())).ep,1);assert.equal(await page.locator('[data-record="1"] [data-field="text"]').inputValue(),'Shenghua Holdings');await enter();

    // 批量取消画面字分支保留所有行；勾选后仅更新选中集。
    await select(1);await select(2);await openBatch();await page.locator('#episode-include-screen').uncheck();await submit();await waitDone();assert.deepEqual((await snap()).rows,after.rows);
    await select(1);await select(2);await openBatch();await submit();await waitDone();assert.equal((await snap()).rows.find(r=>r.id===9).text,'Confidentiality Agreement');assert.deepEqual((await snap()).rows.filter(r=>r.ep===3),after.rows.filter(r=>r.ep===3));

    const shots=path.join(__dirname,'screenshots');fs.mkdirSync(shots,{recursive:true});
    await select(1);await select(2);await page.evaluate(()=>document.querySelector('#toasts').replaceChildren());await page.screenshot({path:path.join(shots,'episode-list-retranslate.png')});await openBatch();await page.screenshot({path:path.join(shots,'episode-retranslate-with-screen.png')});await page.locator('#episode-include-screen').uncheck();await page.screenshot({path:path.join(shots,'episode-retranslate-subtitles-only.png')});await page.keyboard.press('Escape');
    for(const size of [{width:1000,height:800},{width:390,height:844}]){await page.setViewportSize(size);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await openBatch();const rect=await page.locator('#modal').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=size.width+1);await page.keyboard.press('Escape');}
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>{const s=window.__DV_OCR__.snapshot();s.rows.filter(r=>r.ep===3).forEach(r=>r.source=' ');localStorage.setItem(window.__DV_OCR__.storageKey,JSON.stringify(s));});await page.goto(url+'#episodes');await page.reload();await single(3);assert.equal(await page.locator('#episode-include-screen').isChecked(),true);await page.locator('#episode-include-subtitles').uncheck();assert.equal(await page.locator('#episode-confirm-operation').isDisabled(),true);assert.match(await page.locator('#modal').innerText(),/暂无可翻译的画面字/);await page.keyboard.press('Escape');
    await page.locator('[data-stage="translation"]').click();assert.equal(await page.locator('.editorApp').isVisible(),true);assert.equal(await page.locator('#episodes-page').isVisible(),false);
    for(const stage of ['extract','translation','dubbing']){
      await page.locator(`[data-stage="${stage}"]`).click();
      await page.locator(stage==='extract'?'#capture-button':'#play-button').click();
      await page.locator('#back-button').click();assert.equal(await page.locator('#episodes-page').isVisible(),true);assert.equal(await page.locator('.editorApp').isVisible(),false);
      const view=await page.evaluate(()=>window.__DV_OCR__.view());assert.equal(view.page,'episodes');assert.equal(view.playing,false);assert.equal(view.capture,false);
    }
    await select(1);await page.locator('[data-episode-row="1"] [data-action="episode-edit"]').click();await page.locator('[data-record="1"] [data-field="source"]').fill('返回后保留的原文');await page.locator('#back-button').click();
    assert.equal(await page.locator('[data-episode-check="1"]').isChecked(),true);await page.locator('[data-episode-row="1"] [data-action="episode-edit"]').click();assert.equal(await page.locator('[data-record="1"] [data-field="source"]').inputValue(),'返回后保留的原文');await page.locator('#back-button').click();
    assert.deepEqual(errors,[]);
    const checks=['集列表与编辑器互通、独立选择和全选','批量 / 单集入口共用字幕和画面字重翻确认','默认双选、取消 / Esc 无修改、再次打开重置选项','未勾选保持所有画面字译文不变','勾选覆盖目标集画面字译文、未选集不变、空原文跳过','提交采用最新 AI 术语映射','配音集重新翻译字幕回退翻译阶段、任务中禁止重复操作','无有效画面字时仅画面字分支不可提交','1440 / 1000 / 390 窗口无整页溢出','三类编辑器返回对应集列表，停止播放和框选，保留编辑及集选择'];
    fs.writeFileSync(path.join(__dirname,'verification-episode-retranslation.json'),JSON.stringify({ok:true,checks,errors},null,2));console.log(JSON.stringify({ok:true,checks,errors}));await context.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});

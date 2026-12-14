const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.DV_PLAYWRIGHT || 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1213-634-0_26.1213.634.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const store='dv.screen_text_ocr.20261127.v1';await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href);await page.evaluate(k=>localStorage.removeItem(k),store);await page.reload();
  assert.equal(await page.locator('[data-record]').count(),8);
  assert.equal(await page.locator('#filter-status').count(),0);assert.equal(await page.locator('[data-action="trash"]').count(),0);assert.equal(await page.locator('[data-action="translate-all"]').count(),0);
  assert.doesNotMatch(await page.locator('#screen-rows').innerText(),/定位\s*\d+%|OCR\s*\d+%/);assert.ok(await page.locator('[data-action="insert-between"]').count()>0);
  assert.match(await page.locator('#capture-button').getAttribute('title'),/拖拽框选/);
  assert.doesNotMatch((await page.locator('.record-meta').allInnerTexts()).join(' '),/#|自动提取|框选 OCR|人工新增|待填写|人工已修改|当前定位/);
  assert.match(await page.locator('.record-meta').first().innerText(),/^001/);assert.equal(await page.locator('[data-record="4"] .empty-content-badge').isVisible(),true);
  assert.equal(await page.locator('#stage-notice').isVisible(),false);assert.equal(await page.locator('.video-foot,#list-count').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/画面字已自动纳入翻译流程|点击画面字，定位对应时间与区域|按出现时间排序/);
  const picker=page.locator('#track-picker'),trigger=page.locator('#track-picker-trigger');
  await trigger.click();assert.equal(await picker.isVisible(),true);assert.equal(await page.locator('#track-picker-count').innerText(),'3/3');
  const triggerRect=await trigger.boundingBox(),pickerRect=await picker.boundingBox();assert.ok(pickerRect.y+pickerRect.height<triggerRect.y);
  const screenshotDir=path.join(__dirname,'screenshots');fs.mkdirSync(screenshotDir,{recursive:true});await page.screenshot({path:path.join(screenshotDir,'OCR_track_picker.png')});
  for(const [key,lane] of [['source','source'],['target','target'],['screen','ocr']]){
    await picker.locator(`[data-track-visibility="${key}"]`).uncheck();assert.equal(await page.locator(`#${lane}-lane`).isVisible(),false);assert.equal(await page.locator(`#label-${key}`).isVisible(),false);assert.equal(await picker.isVisible(),true);
  }
  assert.equal(await page.locator('#track-picker-count').innerText(),'0/3');assert.equal(await page.locator('#show-box').isChecked(),true);
  await page.keyboard.press('Escape');assert.equal(await picker.isVisible(),false);assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
  await page.reload();assert.equal(await page.locator('#track-picker-count').innerText(),'0/3');await trigger.click();
  for(const key of ['source','target','screen'])await picker.locator(`[data-track-visibility="${key}"]`).check();
  await page.locator('#screen-tab').click();assert.equal(await picker.isVisible(),false);
  await page.locator('[data-stage="extract"]').click();await trigger.click();assert.equal(await page.locator('#track-picker-count').innerText(),'2/2');assert.equal(await picker.locator('[data-track-visibility="target"]').isVisible(),false);assert.equal(await page.locator('#target-lane').isVisible(),false);
  await picker.locator('[data-track-visibility="screen"]').uncheck();await page.locator('[data-stage="dubbing"]').click();assert.equal(await page.locator('#track-picker-count').innerText(),'3/3');
  await page.locator('[data-stage="extract"]').click();assert.equal(await page.locator('#track-picker-count').innerText(),'1/2');await trigger.click();await picker.locator('[data-track-visibility="screen"]').check();await trigger.click();
  await page.locator('[data-stage="translation"]').click();assert.equal(await page.locator('#track-picker-count').innerText(),'3/3');
  assert.equal(await page.locator('#back-button').getAttribute('data-action'),null);await page.locator('.export-dropdown').hover();assert.equal(await page.locator('#export-menu').isVisible(),true);assert.match(await page.locator('#export-menu').innerText(),/画面字（\.xlsx）/);assert.doesNotMatch(await page.locator('#export-menu').innerText(),/JSON/);const exportDownload=page.waitForEvent('download');await page.locator('[data-action="download-screen-xlsx"]').click();assert.match((await exportDownload).suggestedFilename(),/画面字\.xlsx$/);

  await page.locator('[data-action="stage"][data-stage="extract"]').click();await page.locator('[data-action="extract"]').click();
  const extractText=await page.locator('#modal').innerText();assert.match(extractText,/重新自动识别并生成画面字结果/);assert.match(extractText,/覆盖当前画面字结果及译文/);assert.doesNotMatch(extractText,/提取范围|视觉定位模型|OCR 模型/);await page.locator('[data-action="run-extract"]').click();assert.equal(await page.locator('#modal').isVisible(),false);assert.equal(await page.locator('#screen-loading').isVisible(),true);assert.ok(await page.locator('#ocr-lane .ocr-track-loading').count());await page.locator('[data-action="tab"][data-tab="subtitles"]').click();assert.equal(await page.locator('#subtitle-pane').isVisible(),true);await page.locator('.content-tabs [data-action="tab"][data-tab="screen"]').click();await page.waitForFunction(()=>document.querySelector('#screen-loading')?.hidden===true);assert.match(await page.locator('#toasts').innerText(),/重新提取完成/);
  await page.locator('[data-action="stage"][data-stage="translation"]').click();

  const before=(await page.evaluate(()=>window.__DV_OCR__.snapshot())).rows.find(r=>r.id===1).start;const clip=page.locator('#ocr-lane [data-id="1"]');const cb=await clip.boundingBox();await page.mouse.move(cb.x+20,cb.y+10);await page.mouse.down();await page.mouse.move(cb.x+60,cb.y+10);await page.mouse.up();const after=(await page.evaluate(()=>window.__DV_OCR__.snapshot())).rows.find(r=>r.id===1).start;assert.ok(after>before);assert.equal(await clip.evaluate(el=>getComputedStyle(el).width),'76px');
  await page.locator('[data-record="1"] .time-input').fill('00:00:18.400');await page.locator('[data-record="1"] .record-meta').click();assert.equal((await page.evaluate(()=>window.__DV_OCR__.snapshot())).rows.find(r=>r.id===1).start,18.4);await page.locator('#current-time').click();assert.match(await page.locator('#toasts').innerText(),/已复制当前进度时间/);

  await page.locator('[data-record="1"] .record-meta').click();await page.locator('[data-record="1"] [data-action="recapture"]').click();const scene=page.locator('#scene');const sb=await scene.boundingBox();await page.mouse.move(sb.x+60,sb.y+80);await page.mouse.down();await page.mouse.move(sb.x+180,sb.y+120);await page.mouse.up();await page.waitForFunction(()=>document.querySelector('.ocr-panel'));const ocrText=await page.locator('.ocr-panel').innerText();assert.match(ocrText,/重新识别候选/);assert.doesNotMatch(ocrText,/继续编辑|当前|出现时间|新 OCR 结果|↓/);assert.equal(await page.locator('#modal').isVisible(),false);await page.locator('.ocr-panel [data-action="adopt-ocr-candidate"]').click();

  const countBefore=await page.locator('[data-record]').count();await page.locator('[data-action="capture"]').click();const sb2=await scene.boundingBox();await page.mouse.move(sb2.x+45,sb2.y+90);await page.mouse.down();await page.mouse.move(sb2.x+190,sb2.y+130);await page.mouse.up();assert.match(await page.locator('#modal').innerText(),/正在调用 OCR 模型|正在识别画面文字/);await page.waitForFunction(c=>document.querySelectorAll('[data-record]').length===c+1,countBefore);assert.equal(await page.locator('#modal').isVisible(),false);const snap=await page.evaluate(()=>window.__DV_OCR__.snapshot());const added=snap.rows.filter(r=>r.ep===1&&!r.deleted).sort((a,b)=>b.id-a.id)[0];assert.ok(added);assert.equal(await page.locator(`[data-record="${added.id}"].newly-added`).count(),1);assert.equal((await page.evaluate(()=>window.__DV_OCR__.view())).selected,added.id);

  const firstInsert=page.locator('[data-action="insert-between"]').first();await firstInsert.click();assert.equal(await page.locator('#modal').isVisible(),false);const blank=page.locator('.inline-empty-row').last();assert.ok(await blank.count());assert.equal(await blank.locator('[data-field="source"]').inputValue(),'');await blank.locator('[data-field="source"]').fill('手动插入画面字');await blank.locator('[data-field="source"]').blur();assert.ok((await page.evaluate(()=>window.__DV_OCR__.snapshot())).rows.some(r=>r.source==='手动插入画面字'));

  await page.locator('[data-record="1"] .record-meta').click();await page.locator('[data-record="1"] [data-action="translate-one"]').click();await page.locator('[data-action="confirm-screen-translation"]').click();assert.match(await page.locator('[data-candidate-panel="1"]').innerText(),/正在生成候选译文|重新翻译候选/);await page.waitForFunction(()=>document.querySelector('[data-candidate-panel="1"] .candidate-loading')===null);assert.ok(await page.locator('[data-candidate-panel="1"] [data-action="adopt-translation-candidate"]').count());assert.equal(await page.locator('#modal').isVisible(),false);

  await page.locator('[data-action="batch-start-translate"]').click();assert.ok(await page.locator('[data-action="batch-select-empty"]').count());const emptyCount=await page.evaluate(()=>window.__DV_OCR__.snapshot().rows.filter(r=>r.ep===1&&!r.deleted&&!r.text).length);await page.locator('[data-action="batch-select-empty"]').click();assert.equal(await page.locator('[data-check]:checked').count(),emptyCount);assert.equal(await page.locator('#select-all').isVisible(),true);await page.locator('[data-action="batch-cancel"]').click();

  const shots=path.join(__dirname,'screenshots');fs.mkdirSync(shots,{recursive:true});const layouts=[];for(const [width,height] of [[1920,1080],[1440,900],[1280,800],[1000,800],[390,844]]){await page.setViewportSize({width,height});await page.waitForTimeout(50);const l=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,scene:document.querySelector('#scene').getBoundingClientRect().height}));assert.ok(l.scroll<=l.width+1,JSON.stringify(l));assert.ok(l.scene>100,JSON.stringify(l));layouts.push(l);await page.screenshot({path:path.join(shots,`OCR_${width}.png`),fullPage:true});}
  assert.equal(errors.length,0,errors.join('\n'));const checks=['重新识别候选面板精简','重新翻译骨架 Loading','批量翻译全选空译文','插入空白画面字行内编辑','顶部框选 OCR 成功直接新增并定位','框选 OCR Hover 提示','重新提取确认信息简化','时间点轨道拖动与手动编辑','候选不使用弹窗','导出菜单末尾提供画面字（.xlsx）','不提供 JSON 导出','返回按钮无原有集列表交互'];fs.writeFileSync(path.join(__dirname,'verification.json'),JSON.stringify({ok:true,errors,layouts,checks},null,2));await context.close();await browser.close();console.log(JSON.stringify({ok:true,errors,layouts}));
})().catch(e=>{console.error(e);process.exit(1)});


import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {component,createPreset} from '../dist/models.js';
import {serializeExperiment} from '../dist/files.js';
import {CircuitSimulation} from '../dist/simulation.js';

const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch({channel:process.env.CIRCUIT_LAB_BROWSER||'msedge',headless:true}),reports=[],errors=[];
let page;
const settle=()=>page.waitForTimeout(350);
async function setScale(percent){
  await page.locator('#uiScaleSetting').evaluate((input,percent)=>{
    input.value=String(percent);
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  },percent);
}
async function settings(tab='preferences'){
  if(await page.locator('#settingsButton').evaluate(el=>!!el.closest('#headerActionsMenu')?.hidden))await page.locator('#headerMoreButton').click();
  await page.locator('#settingsButton').click();
  if(tab)await chooseSettingsTab(tab);
}
async function chooseSettingsTab(tab){
  const button=page.locator(`[data-settings-tab="${tab}"]`);
  if(!await button.isVisible())await page.locator('#settingsBack').click();
  await button.click();
}
async function checkMeterToggleKeepsSettingsInPlace(){
  const pane=page.locator('#settingsContent'),control=page.locator('#experimentalMeterEditorSetting');
  const toggle=pane.locator('label').filter({has:control});
  await pane.evaluate(element=>{element.scrollTop=element.scrollHeight;});
  const geometry=()=>page.evaluate(()=>{
    const dialog=document.getElementById('settingsDialog'),content=document.getElementById('settingsContent');
    const header=dialog.querySelector('.settings-header'),close=header.querySelector('[data-close]');
    return {
      frameTop:dialog.getBoundingClientRect().top,
      titleTop:header.getBoundingClientRect().top,
      closeTop:close.getBoundingClientRect().top,
      outerScroll:dialog.scrollTop,
      paneScroll:content.scrollTop,
      paneRange:content.scrollHeight-content.clientHeight
    };
  });
  assert.equal(await control.evaluate(input=>input.offsetParent===input.parentElement),true);
  const before=await geometry();
  assert.equal(before.outerScroll,0);
  assert.ok(Math.abs(before.paneScroll-before.paneRange)<1&&before.titleTop>=before.frameTop,JSON.stringify(before));
  for(const enabled of [true,false]){
    await toggle.click();
    assert.equal(await control.isChecked(),enabled);
    assert.deepEqual(await geometry(),before);
  }
}
async function checkSettingsLayout(viewport,mobile=viewport.width<=720){
  const dialog=page.locator('#settingsDialog'),title=page.locator('#settingsTitle'),nav=page.locator('#settingsCategories');
  const body=page.locator('#settingsContent'),detailTitle=page.locator('#settingsSectionTitle'),back=page.locator('#settingsBack');
  if(mobile)await page.evaluate(()=>window.circuitLabSetSafeArea([28,14,24,8]));
  await settings(null);await settle();
  assert.equal(await title.textContent(),'设置');
  assert.equal(await nav.isVisible(),true);
  assert.equal(await body.isVisible(),!mobile);
  assert.equal(await dialog.getByText('YOUR LAB, YOUR WAY').count(),0);
  const dimensions=await dialog.boundingBox();
  if(mobile){
    assert.deepEqual(dimensions,{x:0,y:0,...viewport});
    assert.ok((await title.boundingBox()).y>=28);
    if(viewport.width===420)await page.screenshot({path:'artifacts/ui-preferences/settings-mobile-categories.png'});
  }else{
    assert.ok(dimensions.width>dimensions.height&&dimensions.width<=990&&dimensions.height<=680);
    if(viewport.width===1600)assert.deepEqual({width:dimensions.width,height:dimensions.height},{width:990,height:680});
    assert.ok(dimensions.x>=12&&dimensions.y>=10&&dimensions.x+dimensions.width<=viewport.width&&dimensions.y+dimensions.height<=viewport.height);
    assert.ok((await nav.boundingBox()).x<(await body.boundingBox()).x);
  }
  await chooseSettingsTab('preferences');
  assert.equal(await body.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
  const flow=await page.locator('#preferencesPanel .select-setting-row').evaluate(row=>getComputedStyle(row).flexDirection);
  assert.equal(flow,viewport.width<=420?'column':'row');
  await checkMeterToggleKeepsSettingsInPlace();
  await chooseSettingsTab('componentPresets');
  assert.equal(await title.textContent(),mobile?'元件参数预设值':'设置');
  assert.equal(await nav.isVisible(),!mobile);
  assert.equal(await back.isVisible(),mobile);
  const fixed=()=>Promise.all([dialog,title,nav,detailTitle].map(part=>part.isVisible().then(visible=>visible?part.boundingBox():null)));
  const before=await fixed();
  assert.equal(await body.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
  const scroll=await body.boundingBox();await page.mouse.move(scroll.x+scroll.width/2,scroll.y+scroll.height/2);await page.mouse.wheel(0,480);
  await page.waitForFunction(()=>document.getElementById('settingsContent').scrollTop>0);
  assert.deepEqual(await fixed(),before);
  assert.equal(await nav.evaluate(node=>node.scrollTop),0);
  assert.equal(await dialog.evaluate(node=>node.scrollTop),0);
  await chooseSettingsTab('archived');
  assert.equal(await page.locator('#archivedPanel').isVisible(),true);
  assert.equal(await body.evaluate(node=>node.scrollTop),0);
  assert.deepEqual(await dialog.boundingBox(),dimensions);
  await page.screenshot({path:`artifacts/ui-preferences/settings-layout-${viewport.width}.png`});
  if(mobile){
    await page.evaluate(()=>window.dispatchEvent(new Event('circuitlab:back',{cancelable:true})));
    assert.equal(await nav.isVisible(),true);
    assert.equal(await body.isVisible(),false);
    assert.equal(await title.textContent(),'设置');
    await page.locator('[data-settings-tab="preferences"]').click();
    await back.click();
    assert.equal(await nav.isVisible(),true);
  }
  await page.locator('[data-close="settingsDialog"]').click();
  if(mobile)await page.evaluate(()=>window.circuitLabSetSafeArea([0,0,0,0]));
}
async function load(state,name){await page.locator('#experimentFile').setInputFiles({name:'preferences.json',mimeType:'application/json',buffer:Buffer.from(serializeExperiment(state,name))});await page.waitForFunction(name=>document.getElementById('activeExperimentName').textContent===name,name);await settle();}
const select=async id=>{await page.locator(`[data-component="${id}"]`).focus();await page.keyboard.press('Enter');};
async function checkRheostatAndExperimentalMeter(){
  const state={...createPreset('free'),viewMode:'schematic',components:[component('t1','rheostat',353,240),component('a1','ammeter',525,340)]};
  await load(state,'精确调整与电表开关');
  const meter=page.locator('#meterEditorButton'),feature=page.locator('#experimentalMeterEditorSetting');
  const featureToggle=page.locator('label').filter({has:feature});
  const close=()=>page.locator('[data-close="settingsDialog"]').click();
  await select('a1');
  assert.equal(await meter.isVisible(),false);
  assert.equal(await page.locator('#editPlacedMeter').count(),0);
  await settings();await featureToggle.click();assert.equal(await feature.isChecked(),true);await close();
  assert.equal(await meter.isVisible(),true);
  assert.equal(await page.locator('#editPlacedMeter').isVisible(),true);
  await page.reload();await page.waitForSelector('[data-component="t1"]');
  await meter.click();assert.equal(await meter.getAttribute('aria-selected'),'true');
  await settings();assert.equal(await feature.isChecked(),true);await featureToggle.click();await close();
  assert.equal(await meter.isVisible(),false);
  await select('t1');
  const property=id=>page.locator('#'+id);
  const values=()=>Promise.all(['rheostatPosition','rheostatResistanceA','rheostatResistanceB'].map(id=>property(id).inputValue()));
  const type=async(id,value)=>{const input=property(id);await input.fill(value);await input.press('Enter');};
  await type('rheostatResistanceA','3.75');assert.deepEqual(await values(),['18.75','3.75','16.25']);
  await type('rheostatResistanceB','13.5');assert.deepEqual(await values(),['32.5','6.5','13.5']);
  await type('rheostatPosition','37.5');assert.deepEqual(await values(),['37.5','7.5','12.5']);
  await property('propertyNumber').fill('40');await property('propertyNumber').press('Tab');
  assert.deepEqual(await values(),['37.5','15','25']);
  await type('rheostatResistanceA','41');assert.deepEqual(await values(),['37.5','15','25']);
  await type('rheostatPosition','40');await property('sliderPosition').press('ArrowRight');
  assert.deepEqual(await values(),['41','16.4','23.6']);
  const rheostat=page.locator('[data-component="t1"]');
  assert.deepEqual(await rheostat.locator('.rheostat-port-label').allTextContents(),['A','B','P']);
  assert.equal(await rheostat.locator('.rheostat-slider').evaluate(path=>getComputedStyle(path).fill),'none');
  await property('rotateComponent').click();await page.locator('[data-tool="junction"]').click();
  const ports=page.locator('[data-owner-component="t1"] .terminal');
  assert.equal(await ports.count(),3);
  assert.equal(await ports.evaluateAll(nodes=>nodes.every(node=>['cx','cy'].every(axis=>Number(node.getAttribute(axis))%10===0))),true);
}
try{
  await mkdir('artifacts/ui-preferences',{recursive:true});
  for(const [viewport,touch] of [[{width:760,height:550},false],[{width:1024,height:420},false],[{width:844,height:390},true]]){
    const context=await browser.newContext({viewport,hasTouch:touch,isMobile:touch});
    page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack));
    await page.goto(`http://127.0.0.1:${port}`);await page.waitForSelector('[data-add]',{state:'attached'});
    await checkSettingsLayout(viewport,touch);
    await context.close();
  }
  for(const viewport of [{width:1600,height:1000},{width:420,height:900}]){
    const deviceScaleFactor=viewport.width>900?1.25:1.5;
    const context=await browser.newContext({viewport,deviceScaleFactor,colorScheme:'dark',hasTouch:true});page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack));
    await page.goto(`http://127.0.0.1:${port}`);await page.waitForSelector('[data-add]',{state:'attached'});
    await checkSettingsLayout(viewport);
    const tiny=createPreset('free');tiny.components=[component('e1','battery',180,350,3),component('r1','resistor',180,150,100),{...component('c1','capacitor',450,150,100000),chargeVoltage:2.99997},component('a1','ammeter',450,350),component('v1','voltmeter',315,230)];
    tiny.wires=[['e1:0','r1:0'],['r1:1','c1:0'],['c1:1','a1:0'],['a1:1','e1:1'],['r1:0','v1:0'],['r1:1','v1:1']].map(([a,b],i)=>({id:`w${i}`,a,b}));
    const raw=new CircuitSimulation().read(tiny.components,tiny.wires);assert.ok(Math.abs(raw.components.a1.current)>1e-9&&Math.abs(raw.components.a1.current)<1e-6);
    for(const mode of ['schematic','physical']){
      tiny.viewMode=mode;await load(tiny,`微小读数 ${mode}`);
      const paths=await page.locator('.wire-base').evaluateAll(values=>values.map(path=>({
        curve:/[CQ]/.test(path.getAttribute('d')),
        hint:getComputedStyle(path).shapeRendering,
        shared:[...path.parentNode.querySelectorAll('path')].every(layer=>layer.getAttribute('d')===path.getAttribute('d'))
      })));
      assert.ok(paths.length&&paths.every(path=>path.hint.toLowerCase()==='geometricprecision'&&path.shared),JSON.stringify(paths));
      if(mode==='schematic')assert.ok(paths.every(path=>!path.curve));
      assert.equal(await page.locator('[data-component="a1"] .component-value').textContent(),'0.00 A');assert.equal(await page.locator('[data-component="v1"] .component-value').textContent(),'0.00 V');assert.equal(await page.locator('.wire-flow').count(),0);
      await select('a1');assert.equal(await page.locator('#selectedCurrent').textContent(),'0.00 A');await select('v1');assert.equal(await page.locator('#selectedVoltage').textContent(),'0.00 V');
    }
    await load(createPreset('ohm'),'界面缩放');
    const header=await page.locator('.site-header').boundingBox();await settings();
    await page.locator('#uiScaleSetting').press('ArrowRight');
    assert.equal(await page.locator('#uiScaleValue').textContent(),'125%');
    assert.equal(await page.locator('#titleBarSettingRow').isVisible(),false);
    for(const scale of [.25,.75,1.25,2,2.5,1]){
      await setScale(scale*100);await settle();
      const layout=await page.evaluate(()=>{const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};return {header:box('.site-header'),body:box('body'),dialog:box('#settingsDialog'),setting:box('#uiScaleSetting'),root:document.documentElement.clientWidth};});
      assert.ok(Math.abs(layout.header.height-header.height*scale)<2,JSON.stringify(layout));assert.ok(Math.abs(layout.body.height-viewport.height)<2,JSON.stringify(layout));
      assert.ok(layout.dialog.x>=-1&&layout.dialog.right<=viewport.width+1&&layout.dialog.y>=-1&&layout.dialog.bottom<=viewport.height+1,JSON.stringify(layout));
      assert.ok(layout.setting.x>=layout.dialog.x&&layout.setting.right<=layout.dialog.right+1,JSON.stringify(layout));
      if(scale===2)await page.screenshot({path:`artifacts/ui-preferences/settings-${viewport.width}-200.png`});
    }
    await setScale(125);await settle();
    await chooseSettingsTab('componentPresets');
    const preset=page.locator('[data-preset-type="resistor"][data-preset-property="value"]');
    await preset.fill('330.1234');await preset.press('Tab');
    await page.reload();await page.waitForSelector('[data-component="e1"]');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).zoom),'1.25');await settings();assert.equal(await page.locator('#uiScaleSetting').inputValue(),'125');
    await chooseSettingsTab('componentPresets');
    assert.equal(await preset.inputValue(),'330.1234');await page.locator('[data-close="settingsDialog"]').click();await settle();
    const card=page.locator('[data-add="resistor"]');await card.scrollIntoViewIfNeeded();const from=await card.boundingBox(),board=await page.locator('#board').boundingBox(),to={x:board.x+board.width*.2,y:board.y+board.height*.3};
    const expected=await page.locator('#board').evaluate((el,point)=>{const p=el.createSVGPoint();p.x=point.x;p.y=point.y;const q=p.matrixTransform(el.getScreenCTM().inverse());return {x:Math.round(q.x/10)*10,y:Math.round(q.y/10)*10};},to);
    await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:6});
    const preview=await page.locator('.library-drag-preview').boundingBox();assert.ok(Math.abs(preview.x+preview.width/2-to.x)<2&&Math.abs(preview.y+preview.height/2-to.y)<2,'Scaled drag preview must stay under the pointer');
    await page.mouse.up();await settle();const placed=await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));return d.experiments.find(e=>e.id===d.activeId).state.components.find(c=>c.id==='r2');});
    // Saved JSON canonicalizes negative zero from grid rounding.
    assert.equal(placed.x,expected.x||0);assert.equal(placed.y,expected.y||0);
    assert.equal(placed.value,330.1234);
    await select('r1');assert.equal(await page.locator('#propertyNumber').inputValue(),'20');
    const input=page.locator('#propertyNumber');
    await input.fill('1200.56789');await input.press('Tab');await settle();
    await page.reload();await page.waitForSelector('[data-component="r1"]');await select('r1');
    assert.equal(await input.inputValue(),'1200.56789');
    if(await page.locator('#headerMoreButton').isVisible()){
      await page.locator('#headerMoreButton').click();const menu=await page.locator('#headerActionsMenu').boundingBox(),button=await page.locator('#headerMoreButton').boundingBox();assert.ok(menu.y>=button.y+button.height&&menu.y-button.y-button.height<20,'Scaled overflow menu must be anchored below its button');await page.keyboard.press('Escape');
    }
    await page.evaluate(()=>window.circuitLabSetSafeArea([28,14,24,8]));
    await settle();
    const safe=await page.evaluate(()=>{
      const header=document.querySelector('.site-header').getBoundingClientRect();
      const board=document.querySelector('#board').getBoundingClientRect();
      const toggle=document.querySelector('#layoutControls').getBoundingClientRect();
      return {top:header.top,right:innerWidth-header.right,bottom:innerHeight-board.bottom,left:toggle.left};
    });
    assert.ok(safe.top>=27&&safe.right>=13&&safe.bottom>=23&&safe.left>=7,JSON.stringify(safe));
    const toolbox=page.locator('#componentPanel'),battery=page.locator('[data-add="battery"]');
    const twoColumns=await toolbox.boundingBox(),cardWidth=(await battery.boundingBox()).width;
    const sideDock=await page.locator('#workspace').evaluate(el=>!el.classList.contains('tools-above'));
    await settings();
    await chooseSettingsTab('componentLibrary');
    const columns=page.locator('#libraryColumnSetting'),presetChoice=page.locator('#libraryPresetSetting');
    assert.equal(await columns.locator('input:checked').inputValue(),'2');
    assert.equal(await presetChoice.inputValue(),'all');
    await columns.getByText('三栏').click();await settle();
    if(sideDock){
      const threeColumns=await toolbox.boundingBox();
      assert.ok(Math.abs(threeColumns.width-twoColumns.width-cardWidth-7*1.25)<1);
    }
    assert.equal((await battery.boundingBox()).width,cardWidth);
    await presetChoice.selectOption('household');
    const socketVisibility=page.locator('[data-library-visibility="socket"]');
    assert.equal(await battery.count(),0);
    assert.equal(await page.locator('[data-add="socket"]').count(),1);
    await socketVisibility.uncheck();
    assert.equal(await presetChoice.inputValue(),'custom');
    assert.equal(await page.locator('[data-add="socket"]').count(),0);
    assert.equal(await page.locator('[data-component="e1"]').count(),1);
    await presetChoice.selectOption('all');
    assert.equal(await page.locator('[data-add="socket"]').count(),1);
    await presetChoice.selectOption('custom');
    await page.reload();await page.waitForSelector('[data-component="e1"]');await settings();
    await chooseSettingsTab('componentLibrary');
    assert.equal(await columns.locator('input:checked').inputValue(),'3');
    assert.equal(await presetChoice.inputValue(),'custom');
    assert.equal(await socketVisibility.isChecked(),false);
    assert.equal(await page.locator('[data-add="socket"]').count(),0);
    await page.locator('[data-close="settingsDialog"]').click();
    await page.screenshot({path:`artifacts/ui-preferences/scale-${viewport.width}.png`});
    if(viewport.width>900)await checkRheostatAndExperimentalMeter();
    reports.push({viewport,thresholds:true,scaleRange:true,persistence:true,dragPlacement:true,componentPresets:true,componentLibrary:true,safeInsets:true});await context.close();
  }
  assert.deepEqual(errors,[]);await writeFile('artifacts/ui-preferences/report.json',JSON.stringify(reports,null,2));console.log(JSON.stringify(reports));
}catch(error){if(page&&!page.isClosed()){await mkdir('artifacts/ui-preferences',{recursive:true});await page.screenshot({path:'artifacts/ui-preferences/failed.png'}).catch(()=>{});}throw error;}
finally{await browser.close();server.kill();}

import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {component,createPreset} from '../dist/models.js';
import {serializeExperiment} from '../dist/files.js';

const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','pipe']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch({channel:process.env.CIRCUIT_LAB_BROWSER||'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],results=[];
page.on('pageerror',error=>errors.push(error.stack));
if(process.argv.includes('--baseline'))await page.route('**/workbench.js*',route=>route.fulfill({contentType:'text/javascript',body:execFileSync('git',['show','v2.10.0-beta.2:dist/workbench.js'],{encoding:'utf8',windowsHide:true})}));
const load=async(state,name)=>{await page.locator('#experimentFile').setInputFiles({name:'flow.json',mimeType:'application/json',buffer:Buffer.from(serializeExperiment(state,name))});await page.waitForFunction(name=>document.getElementById('activeExperimentName').textContent===name,name);await page.waitForTimeout(350);};
const select=async id=>{await page.locator(`[data-component="${id}"]`).focus();await page.keyboard.press('Enter');};
async function track(){
  await page.waitForFunction(()=>{const animation=document.querySelector('.wire-flow')?.getAnimations()[0];return animation&&animation.startTime!==null;});
  await page.evaluate(()=>{window.flowReferences=[...document.querySelectorAll('.wire-flow')].map(node=>{const animation=node.getAnimations()[0];return {node,animation,start:animation.startTime,time:animation.currentTime,wire:node.parentElement.dataset.wire};});});
}
async function varyParameter(start,count,step){
  await page.evaluate(async({start,count,step})=>{
    const began=performance.now();
    for(let frame=0;frame<60||performance.now()-began<600;frame++){
      const range=document.getElementById('propertyRange');
      range.value=String(start+(frame%count)*step);
      range.dispatchEvent(new Event('input',{bubbles:true}));
      await new Promise(requestAnimationFrame);
    }
  },{start,count,step});
}
async function check(label){
  const report=await page.evaluate(()=>window.flowReferences.map(({node,animation,start,time,wire})=>({wire,connected:node.isConnected,sameNode:node===document.querySelector(`[data-wire="${wire}"] .wire-flow`),sameAnimation:node.getAnimations()[0]===animation,startPreserved:animation.startTime===start,elapsed:animation.currentTime-time})));
  assert.ok(report.length>0,label);
  for(const flow of report){assert.ok(flow.connected&&flow.sameNode&&flow.sameAnimation&&flow.startPreserved,`${label}: animation restarted: ${JSON.stringify(flow)}`);assert.ok(flow.elapsed>400,`${label}: animation must keep progressing`);}
  results.push({label,wires:report.length,continuous:true});
}
async function connectPairs(workbench,pairs){
  await workbench.locator('button[data-tool="junction"]').click();
  for(const pair of pairs)for(const key of pair){
    await workbench.locator(`[data-terminal="${key}"]`).focus();
    await workbench.keyboard.press('Enter');
  }
  await workbench.locator('button[data-tool="select"]').click();
}
async function choosePart(workbench,id){
  await workbench.locator(`[data-component="${id}"]`).focus();
  await workbench.keyboard.press('Enter');
}
async function buildHouseholdCircuit(){
  const workbench=await browser.newPage({viewport:{width:1440,height:1000}});
  workbench.on('pageerror',error=>errors.push(error.stack));
  try{
    await workbench.goto(`http://127.0.0.1:${port}`);
    await workbench.locator('#experimentExamplesButton').click();
    await workbench.locator('[data-guide="household"]').click();
    assert.match(await workbench.locator('#guideContent').textContent(),/从空白画布开始/);
    assert.match(await workbench.locator('#startGuideExperiment').textContent(),/回到实验室/);
    await workbench.locator('#startGuideExperiment').click();
    await workbench.locator('#emptyCreateButton').click();
    await workbench.locator('#experimentNameInput').fill('手动搭建家庭电路');
    await workbench.locator('#nameSubmit').click();
    assert.equal(await workbench.locator('#board [data-component]').count(),0);
    assert.equal(await workbench.locator('#board').getAttribute('data-view-mode'),'physical');

    for(const type of ['mains','breaker','switch','householdLamp','switch','householdKettle']){
      await workbench.locator(`[data-add="${type}"]`).click();
    }
    assert.match(await workbench.locator('[data-terminal="y1:0"]').getAttribute('aria-label'),/火线 L/);
    assert.match(await workbench.locator('[data-terminal="y1:1"]').getAttribute('aria-label'),/零线 N/);
    await connectPairs(workbench,[
      ['y1:0','k1:0'],['k1:1','s1:0'],['s1:1','h1:0'],['h1:1','y1:1'],
      ['k1:1','s2:0'],['s2:1','j1:0'],['j1:1','y1:1']
    ]);
    assert.equal(await workbench.locator('#board [data-wire]').count(),7);
    const choose=id=>choosePart(workbench,id);
    await choose('j1');await workbench.locator('#kettleToggle').click();
    const seePower=watts=>workbench.waitForFunction(watts=>{
      const power=document.getElementById('componentPhysics')?.textContent.match(/输出有功功率 (\d+\.\d+) W/);
      return power&&Math.abs(Number(power[1])-watts)<.25;
    },watts);
    await choose('y1');await seePower(1060);
    await choose('s2');await workbench.locator('#switchToggle').click();
    await choose('y1');await seePower(60);
    await choose('s2');await workbench.locator('#switchToggle').click();
    await choose('k1');await workbench.locator('#propertyNumber').fill('4.7');await workbench.locator('#propertyNumber').press('Tab');
    await workbench.waitForFunction(()=>document.getElementById('breakerStatus')?.textContent==='已跳闸');
    await workbench.waitForFunction(()=>{
      const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));
      return data.experiments.find(e=>e.id===data.activeId)?.state.components.find(c=>c.id==='k1')?.tripped===true;
    });
    await workbench.reload();
    await choose('k1');
    assert.equal(await workbench.locator('#breakerStatus').textContent(),'已跳闸');
    await choose('s2');await workbench.locator('#switchToggle').click();
    await choose('k1');await workbench.locator('#breakerToggle').click();
    assert.equal(await workbench.locator('#breakerStatus').textContent(),'已合闸');
    await choose('y1');await seePower(60);
    await workbench.locator('button[data-view-mode="schematic"]').click();
    await workbench.waitForFunction(()=>document.getElementById('board').dataset.viewMode==='schematic');
    assert.equal(await workbench.locator('#board [data-wire]').count(),7);
    await seePower(60);
    results.push({label:'household: placement, wiring, branch switches, overload, reset and view conversion'});
  }finally{await workbench.close();}
}
async function buildMeteredSocketCircuit(){
  const workbench=await browser.newPage({viewport:{width:1440,height:1000}});
  workbench.on('pageerror',error=>errors.push(error.stack));
  try{
    await workbench.goto(`http://127.0.0.1:${port}`);
    await workbench.locator('#emptyCreateButton').click();
    await workbench.locator('#experimentNameInput').fill('电能表和五孔插座');
    await workbench.locator('#nameSubmit').click();
    for(const type of ['mains','energyMeter','breaker','socket','householdKettle','ground','householdLamp','householdHeater']){
      await workbench.locator(`[data-add="${type}"]`).click();
    }
    assert.match(await workbench.locator('[data-add="breaker"]').getAttribute('aria-label'),/空气开关/);
    assert.equal(await workbench.locator('[data-owner-component="b1"]').count(),4);
    assert.equal(await workbench.locator('[data-owner-component="x1"]').count(),3);
    await connectPairs(workbench,[['y1:0','b1:0'],['y1:1','b1:2'],['b1:1','k1:0'],['k1:1','x1:0'],['b1:3','x1:1']]);
    const choose=id=>choosePart(workbench,id);
    await choose('y1');
    for(const [selector,value] of [['#propertyNumber','125'],['#sourceFrequency','60'],['#internalResistance','2']]){
      await workbench.locator(selector).fill(value);await workbench.locator(selector).press('Tab');
    }
    assert.match(await workbench.locator('[data-component="y1"]').textContent(),/125 V.*60 Hz/s);
    for(const [selector,value] of [['#propertyNumber','220'],['#sourceFrequency','50'],['#internalResistance','0']]){
      await workbench.locator(selector).fill(value);await workbench.locator(selector).press('Tab');
    }
    assert.equal(await workbench.locator('[data-owner-component="h1"]').count(),2);
    await choose('x1');
    const socketLabel=workbench.locator('[data-component="x1"] .component-value');
    assert.equal(await socketLabel.textContent(),'空 / 空');
    assert.deepEqual(await workbench.locator('#socketPlug2 option').evaluateAll(options=>options.map(option=>option.value)),['','h1','i1']);
    assert.deepEqual(await workbench.locator('#socketPlug3 input').evaluateAll(options=>options.map(option=>option.value)),['','j1']);
    for(const [appliance,watts] of [['h1',60],['i1',1200]]){
      await choose('x1');await workbench.locator('#socketPlug2').selectOption(appliance);
      await choose('b1');await workbench.waitForFunction(watts=>{
        const power=document.getElementById('componentPhysics')?.textContent.match(/有功功率 (\d+(?:\.\d+)?) W/);
        return power&&Math.abs(Number(power[1])-watts)<.25;
      },watts);
    }
    await choose('k1');await workbench.locator('#propertyNumber').fill('16');await workbench.locator('#propertyNumber').press('Tab');
    await choose('x1');
    await workbench.locator('#socketPlug2').selectOption('h1');
    await workbench.locator('#socketPlug3').getByText(/电热水壶/).click();
    assert.equal(await socketLabel.textContent(),'EL1 / EK1');
    assert.equal(await workbench.locator('[data-plug="x1"][data-plug-pins="2"]').count(),1);
    assert.equal(await workbench.locator('[data-plug="x1"][data-plug-pins="3"]').count(),1);
    await workbench.locator('#socketPlug2').selectOption('');
    assert.equal(await socketLabel.textContent(),'空 / EK1');
    assert.equal(await workbench.locator('[data-plug="x1"]').count(),1);
    assert.equal(await workbench.locator('[data-owner-component="j1"]').count(),0);
    const kettle=workbench.locator('[data-component="j1"]');
    await choose('j1');
    assert.equal(await workbench.locator('#kettleHeatStatus').textContent(),'关闭');
    const offColor=await kettle.locator('.kettle-indicator').getAttribute('fill');
    await workbench.locator('#waterLiters').fill('0.1');await workbench.locator('#waterLiters').press('Tab');
    await workbench.locator('#propertyNumber').fill('2400');await workbench.locator('#propertyNumber').press('Tab');
    await workbench.locator('#kettleToggle').click();
    await kettle.locator('[data-kettle-state="heating"]').waitFor();
    assert.notEqual(await kettle.locator('.kettle-indicator').getAttribute('fill'),offColor);
    await workbench.waitForFunction(()=>parseFloat(document.getElementById('kettleTemperature')?.textContent)>20.2);
    const stopped=await workbench.evaluate(()=>{
      const toggle=document.getElementById('kettleToggle');
      toggle.focus();
      toggle.click();
      const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));
      const kettle=data.experiments.find(exp=>exp.id===data.activeId).state.components.find(part=>part.id==='j1');
      return {heaterOn:kettle.heaterOn,focused:document.activeElement===toggle};
    });
    assert.deepEqual(stopped,{heaterOn:false,focused:true});
    assert.equal(await kettle.locator('.kettle-indicator').getAttribute('fill'),offColor);
    await workbench.locator('#kettleToggle').click();
    await workbench.waitForFunction(()=>document.getElementById('kettleHeatStatus')?.textContent==='沸腾断电',null,{timeout:60000});
    await kettle.locator('.kettle-steam').waitFor();
    assert.equal(await kettle.locator('.kettle-indicator').getAttribute('fill'),offColor);
    await choose('b1');
    await workbench.waitForFunction(()=>parseFloat(document.getElementById('energyKWh')?.textContent)>.00001);
    await choose('j1');await workbench.locator('#caseFault').click();
    await workbench.waitForFunction(()=>{
      const voltage=document.getElementById('caseStatus')?.textContent.match(/对地电压有效值 (\d+\.\d+) V/);
      return voltage&&Math.abs(Number(voltage[1])-220)<.25;
    });
    await choose('k1');assert.equal(await workbench.locator('#breakerStatus').textContent(),'已合闸');
    await connectPairs(workbench,[['x1:2','p1:0']]);
    await choose('k1');await workbench.waitForFunction(()=>document.getElementById('breakerStatus')?.textContent==='已跳闸');
    await choose('j1');assert.match(await workbench.locator('#caseStatus').textContent(),/外壳已接地/);
    await choose('b1');await workbench.locator('#resetEnergy').click();
    assert.equal(await workbench.locator('#energyKWh').textContent(),'0.000000 kWh');
    await choose('x1');await workbench.locator('#socketPlug3').getByText('空置').click();
    assert.equal(await socketLabel.textContent(),'空 / 空');
    assert.equal(await workbench.locator('[data-plug="x1"]').count(),0);
    assert.equal(await workbench.locator('[data-owner-component="j1"]').count(),3);
    results.push({label:'household: outlet appliance selection, heating indication, boiling cutoff, energy and grounding'});
  }finally{await workbench.close();}
}
try{
  await page.goto(`http://127.0.0.1:${port}`);await page.waitForSelector('[data-add]',{state:'attached'});
  for(const mode of ['schematic','physical']){
    const circuit=createPreset('ohm');circuit.viewMode=mode;await load(circuit,`持续调节 ${mode}`);await select('e1');await track();
    await varyParameter(2,20,.5);
    await check(`${mode}: changing voltage every frame`);
    await select('r1');await track();
    await varyParameter(5,25,1);
    await check(`${mode}: changing resistance/current every frame`);
    const dynamic=createPreset('free');dynamic.viewMode=mode;dynamic.simulationRate=.01;
    dynamic.components=[component('e1','battery',180,350,6),component('r1','resistor',180,150,100),component('c1','capacitor',460,150,100000),component('m1','motor',460,350,12)];
    dynamic.wires=[['e1:0','r1:0'],['r1:1','c1:0'],['c1:1','e1:1'],['e1:0','m1:0'],['m1:1','e1:1']].map(([a,b],i)=>({id:`w${i+1}`,a,b}));
    await load(dynamic,`动态电流 ${mode}`);await track();await page.waitForTimeout(800);await check(`${mode}: capacitor/motor simulation updates`);
    await page.locator('#currentToggle').evaluate(input=>{input.checked=false;input.dispatchEvent(new Event('change'));});assert.equal(await page.locator('.wire-flow').count(),0);
    await page.locator('#currentToggle').evaluate(input=>{input.checked=true;input.dispatchEvent(new Event('change'));});assert.ok(await page.locator('.wire-flow').count()>0);
    await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.wire-flow').first().evaluate(el=>getComputedStyle(el).animationName),'none');await page.emulateMedia({reducedMotion:'no-preference'});
    await select('r1');await page.keyboard.press('Delete');assert.equal(await page.locator('[data-component="r1"]').count(),0);assert.equal(await page.locator('[data-wire="w1"]').count(),0);
    await page.locator('#undoButton').click();assert.equal(await page.locator('[data-wire="w1"]').count(),1);
  }
  if(!process.argv.includes('--baseline')){
    const circuit=createPreset('free');
    circuit.components=[component('u1','acSource',200,350),component('r1','resistor',460,150,10),component('a1','ammeter',460,350)];
    circuit.wires=[['u1:0','r1:0'],['r1:1','a1:0'],['a1:1','u1:1']].map(([a,b],i)=>({id:`w${i+1}`,a,b}));
    await load(circuit,'交流换向');await select('u1');
    assert.equal(await page.locator('#sourceFrequency').inputValue(),'50');
    await page.locator('#sourceFrequency').fill('1');await page.locator('#sourceFrequency').press('Tab');
    await page.waitForFunction(()=>{const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));return data.experiments.find(e=>e.id===data.activeId).state.components.find(c=>c.id==='u1')?.frequency===1;});
    for(const mode of ['physical','schematic']){
      if(mode==='schematic'){
        await page.locator('button[data-view-mode="schematic"]').click();
        await page.waitForFunction(()=>document.getElementById('board').dataset.viewMode==='schematic'&&!document.querySelector('#board[aria-busy]'));
      }
      await select('a1');
      assert.match(await page.locator('#meterReadingKind').textContent(),/交流瞬时读数/);
      for(const sign of [1,-1]){
        await page.waitForFunction(sign=>{
          const value=parseFloat(document.getElementById('selectedCurrent')?.textContent);
          const flow=document.querySelector('[data-wire] .wire-flow');
          return sign*value>.2&&flow&&flow.classList.contains('reverse')===(sign<0);
        },sign);
        assert.doesNotMatch(await page.locator('#meterWarning').textContent(),/反接/);
      }
      results.push({label:`${mode}: alternating current and signed meter readings`});
    }
    await buildHouseholdCircuit();
    await buildMeteredSocketCircuit();
  }
  assert.deepEqual(errors,[]);await mkdir('artifacts/current-flow',{recursive:true});await writeFile('artifacts/current-flow/report.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();server.kill();}

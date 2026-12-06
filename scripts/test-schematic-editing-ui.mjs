import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {voltmeterTapCircuit,bypassCircuit} from '../tests/fixtures/schematic-editing.mjs';
import {serializeExperiment} from '../dist/files.js';
import {component} from '../dist/models.js';
import {solveCircuit} from '../dist/solver.js';
import {countWireCrossings,pointIn,routeIsClear} from '../dist/layout.js';
import {circuitNets} from '../dist/topology.js';
import {electricalSignature} from '../dist/connections.js';
import {wirePoints} from '../dist/wiring.js';
import {insulatedCrossing,movableObstacle,nonPlanarCircuit} from '../tests/fixtures/conversion-circuits.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),artifacts=new URL('../artifacts/editing/',import.meta.url);
await mkdir(artifacts,{recursive:true});
const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','pipe']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error(`Server exited: ${code}`)));});
const browser=await chromium.launch({channel:process.env.CIRCUIT_LAB_BROWSER||'chrome',headless:true}),errors=[];
const context=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'dark'});
let page=await context.newPage();page.on('pageerror',error=>errors.push(error.stack));
const stored=()=>page.evaluate(()=>{const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));return data.experiments.find(e=>e.id===data.activeId).state;});
const waitWires=count=>page.waitForFunction(count=>{const data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));return data.experiments.find(e=>e.id===data.activeId).state.wires.length===count;},count);
const stable=(before,after)=>{assert.deepEqual(after.components,before.components);assert.deepEqual(after.wires.filter(w=>before.wires.some(old=>old.id===w.id)),before.wires);};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
async function load(state,name){
  await page.locator('#experimentFile').setInputFiles({name:`${name}.json`,mimeType:'application/json',buffer:Buffer.from(serializeExperiment(state,name))});
  await page.waitForFunction(name=>document.getElementById('activeExperimentName').textContent===name,name);await page.locator('#fitButton').click();await page.waitForTimeout(350);
}
async function connect(a,b,count){await page.locator('button[data-tool="junction"]').click();await page.locator(`[data-terminal="${a}"]`).click();await page.locator(`[data-terminal="${b}"]`).click();await waitWires(count);}
async function shot(name){await page.locator('button[data-tool="select"]').click();await page.waitForFunction(()=>!document.getElementById('toast').classList.contains('visible'));await page.waitForTimeout(240);await page.screenshot({path:fileURLToPath(new URL(`${name}.png`,artifacts))});await page.locator('#boardWrap').screenshot({path:fileURLToPath(new URL(`${name}-canvas.png`,artifacts))});}
const clientPoint=({x,y})=>page.locator('#board').evaluate((board,p)=>{const q=new DOMPoint(p.x,p.y).matrixTransform(board.getScreenCTM());return {x:q.x,y:q.y};},{x,y});
const mode=async next=>{
  await page.locator(`button[data-view-mode="${next}"]`).click();
  await page.waitForFunction(next=>{
    const board=document.getElementById('board'),data=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));
    return board.dataset.viewMode===next&&!board.hasAttribute('aria-busy')&&data.experiments.find(e=>e.id===data.activeId).state.viewMode===next;
  },next,{timeout:15000});
  await page.waitForTimeout(360);
  return stored();
};
const equivalent=(state,original)=>{
  assert.equal(electricalSignature(state),electricalSignature(original));
  const actual=solveCircuit(state.components,state.wires,state.junctions),expected=solveCircuit(original.components,original.wires,original.junctions);
  assert.equal(actual.status,expected.status);
  for(const id of Object.keys(expected.components))for(const field of ['voltage','current','power'])close(actual.components[id][field],expected.components[id][field]);
};
async function undoReload(original,edited){
  await page.locator('#undoButton').click();await waitWires(original.wires.length);assert.deepEqual((await stored()).wires,original.wires);
  await page.locator('#redoButton').click();await waitWires(edited.wires.length);assert.deepEqual((await stored()).wires,edited.wires);
  await page.reload();await page.waitForSelector('[data-component="e1"]');await page.waitForTimeout(300);assert.deepEqual((await stored()).wires,edited.wires);
}
try{
  await page.goto(`http://127.0.0.1:${port}`);await page.waitForFunction(()=>document.querySelector('[data-add="acSource"]') !== null);
  const crossing=insulatedCrossing();
  await load(crossing,'绝缘交叉线回归');
  assert.equal(await page.locator('[data-wire="w1"] .wire-base').getAttribute('mask'),'url(#crossing-w1)');
  await page.locator('button[data-tool="junction"]').click();
  await page.locator('[data-terminal="n5:0"]').click();
  const intersection=await clientPoint({x:410,y:280});
  await page.mouse.click(intersection.x,intersection.y);
  await page.waitForTimeout(400);
  assert.deepEqual((await stored()).wires,crossing.wires,'tapping the crossing must leave both networks unchanged');
  const branchTarget=await clientPoint({x:380,y:284});
  await page.mouse.move(branchTarget.x,branchTarget.y);
  await page.waitForFunction(()=>document.getElementById('wirePreview').dataset.snap==='wire');
  const preview=await page.locator('#wirePreview').getAttribute('d');
  await page.mouse.click(branchTarget.x,branchTarget.y);await waitWires(4);
  const branched=await stored(),nets=circuitNets(branched);
  assert.equal(nets.find('n1:0'),nets.find('n5:0'));
  assert.notEqual(nets.find('n1:0'),nets.find('n3:0'));
  assert.deepEqual(branched.wires.find(w=>w.id==='w2'),crossing.wires[1]);
  const newLead=branched.wires.find(w=>w.a==='n5:0'||w.b==='n5:0');
  assert.equal(await page.locator(`[data-wire="${newLead.id}"] .wire-base`).getAttribute('d'),preview);
  assert.ok(await page.locator('.connection-dot').count());
  await shot('insulated-crossing');

  await load(voltmeterTapCircuit(),'电压表端子接线');const measurement=await stored();
  await connect('v1:1','l1:1',measurement.wires.length+1);const measured=await stored();stable(measurement,measured);assert.deepEqual(measured.junctions,measurement.junctions);assert.equal(countWireCrossings(measured),0);close(solveCircuit(measured.components,measured.wires,measured.junctions).components.v1.voltage,0);
  await undoReload(measurement,measured);await shot('voltmeter-tap');

  await load(bypassCircuit(),'直接跨接两只灯泡');const original=await stored();await connect('l1:0','l2:1',original.wires.length+1);const bypass=await stored();stable(original,bypass);assert.deepEqual(bypass.junctions,original.junctions);assert.equal(countWireCrossings(bypass),0);
  const solved=solveCircuit(bypass.components,bypass.wires,bypass.junctions);close(solved.components.l1.current,0);close(solved.components.l2.current,0);close(Math.abs(solved.components.l3.current),.6);
  await undoReload(original,bypass);await shot('direct-bypass');

  await load(bypassCircuit(),'经过手动节点跨接');await page.locator('#zoomOut').click();await page.waitForTimeout(300);const manual=await stored();await page.locator('button[data-tool="junction"]').click();await page.locator('[data-terminal="l1:0"]').click();
  const target=await page.locator('#board').evaluate(board=>{const p=board.createSVGPoint();p.x=340;p.y=70;const q=p.matrixTransform(board.getScreenCTM());return {x:q.x,y:q.y};});await page.mouse.click(target.x,target.y);await waitWires(manual.wires.length+1);
  const halfway=await stored(),node=halfway.junctions.find(n=>!manual.junctions.some(old=>old.id===n.id));assert.ok(node);assert.equal(node.x,340);assert.equal(node.y,70);stable(manual,halfway);
  await connect(`${node.id}:0`,'l2:1',manual.wires.length+2);const completed=await stored();stable(halfway,completed);assert.deepEqual(completed.junctions,halfway.junctions);assert.equal(countWireCrossings(completed),0);
  await undoReload(halfway,completed);await shot('manual-node-bypass');

  const switched=bypassCircuit();switched.components.push(component('s2','switch',380,70));await load(switched,'开关跨接对照');const baseline=await stored();await connect('l1:0','s2:0',baseline.wires.length+1);await connect('s2:1','l2:1',baseline.wires.length+2);const closed=await stored();stable(baseline,closed);assert.equal(countWireCrossings(closed),0);close(Math.abs(solveCircuit(closed.components,closed.wires,closed.junctions).components.l3.current),.6);await shot('switch-bypass');

  const obstacle=movableObstacle();await load(obstacle,'拖动元件避让');
  const from=await clientPoint({x:340,y:100}),to=await clientPoint({x:340,y:230});
  const lead=page.locator('[data-wire="w2"] .wire-base'),beforeDrag=await lead.getAttribute('d');
  await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:12});
  const previewPath=await lead.getAttribute('d');assert.notEqual(previewPath,beforeDrag);
  await page.mouse.up();assert.equal(await lead.getAttribute('d'),previewPath);
  await page.waitForFunction(()=>{const d=JSON.parse(localStorage.getItem('circuit-lab-experiments-v2'));return d.experiments.find(e=>e.id===d.activeId).state.components.find(c=>c.id==='r1').y===230;});
  const moved=await stored(),rerouted=moved.wires.find(w=>w.id==='w2');
  equivalent(moved,obstacle);
  assert.ok(routeIsClear(wirePoints(rerouted,key=>pointIn(moved,key)),moved,rerouted));
  await shot('drag-obstacle');

  const complex=nonPlanarCircuit();await load(complex,'复杂多支路转换');
  const physical=await mode('physical');equivalent(physical,complex);
  assert.ok(countWireCrossings(physical,'physical',{sharedRadius:8})>0);await shot('complex-physical');
  delete physical.layouts.schematic;
  await load(physical,'实物生成复杂电路图');
  const schematic=await mode('schematic');equivalent(schematic,complex);await shot('complex-schematic');
  equivalent(await mode('physical'),complex);

  const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark'});
  page=await mobile.newPage();page.on('pageerror',error=>errors.push(error.stack));
  await page.goto(`http://127.0.0.1:${port}`);await page.waitForFunction(()=>document.querySelector('[data-add="acSource"]') !== null);
  await load(crossing,'窄屏触控绝缘交叉');
  await page.locator('button[data-tool="junction"]').tap();
  await page.locator('[data-terminal="n5:0"]').tap();
  const touchCross=await clientPoint({x:410,y:280});
  await page.touchscreen.tap(touchCross.x,touchCross.y);
  await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('未相连'));
  assert.deepEqual((await stored()).wires,crossing.wires);
  const touchTap=await clientPoint({x:360,y:286});
  await page.touchscreen.tap(touchTap.x,touchTap.y);await waitWires(4);
  const narrow=await stored(),narrowNets=circuitNets(narrow);
  assert.equal(narrowNets.find('n1:0'),narrowNets.find('n5:0'));
  assert.notEqual(narrowNets.find('n1:0'),narrowNets.find('n3:0'));
  await shot('narrow-crossing');
  const mobileDrag=await mobile.newCDPSession(page);
  const start=await clientPoint({x:250,y:130}),end=await clientPoint({x:290,y:110});
  await mobileDrag.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
  await mobileDrag.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]});
  await mobileDrag.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('[data-junction="n5"] .junction-hit')?.getAttribute('cx')==='290');
  await page.waitForTimeout(300);
  equivalent(await stored(),narrow);
  await shot('narrow-drag');
  await load(schematic,'窄屏复杂多支路');
  equivalent(await mode('physical'),complex);await shot('narrow-physical');
  equivalent(await mode('schematic'),complex);await shot('narrow-schematic');
  assert.deepEqual(errors,[]);console.log('桌面接线预览、绝缘交叉、表计、开关、拖动和撤销通过；复杂电路双向转换及 390 px 窄屏触控接线通过。');
}catch(error){await page.screenshot({path:fileURLToPath(new URL('failed.png',artifacts))}).catch(()=>{});await writeFile(new URL('error.txt',artifacts),`${error.stack}\n${errors.join('\n')}`);throw error;}
finally{await browser.close();server.kill();}

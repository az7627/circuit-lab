import assert from 'node:assert/strict';
import {test} from 'node:test';
import {analyzeMeterDesign,blankMeterDesign,dualRangeMeterDesign,meterPosts,meterRanges,normalizeMeterRuntime,stockMeterDesign} from '../dist/meter-design.js';
import {blueprintToBoard,boardToBlueprint} from '../dist/meter-editor.js';
import {defaultMeterFace,newSurfaceItem} from '../dist/meter-face.js';
import {componentTerminal} from '../dist/visuals.js';
import {physicalSymbol} from '../dist/physical.js';
import {component,createPreset,definitions} from '../dist/models.js';
import {CircuitSimulation} from '../dist/simulation.js';
import {meterControlOptions} from '../dist/meter-controls.js';
import {meterConnection,meterValue,visibleTerminals} from '../dist/meters.js';
import {convertView} from '../dist/layout.js';
import {normalizeState} from '../dist/data.js';
import {parseExperiment,serializeExperiment} from '../dist/files.js';
import {ExperimentStore} from '../dist/experiments.js';
import {solveCircuit} from '../dist/solver.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
const wire=(a,b)=>({a,b});
const template=(type,range)=>({id:`meter_${type}`,name:'改装电表',...stockMeterDesign(type,range)});
function memoryStorage(){let value=null;return {getItem:()=>value,setItem:(_key,next)=>{value=next;}};}

test('blank designs start with no posts, and independent heads drive their own dials',()=>{
  const blank=blankMeterDesign();
  assert.deepEqual(meterPosts(blank),[]);assert.deepEqual(blueprintToBoard(blank).components,[]);
  const model={...blank,id:'meter_twin',name:'双表头',parts:[
    {id:'g1',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000},
    {id:'g2',type:'movement',x:0,y:0,resistance:200,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',x:0,y:0,settings:{value:.05}},
    {id:'z2',type:'battery',x:0,y:0,settings:{value:.15}}
  ],wires:[wire('z1:0','g1:0'),wire('g1:1','z1:1'),wire('z2:0','g2:0'),wire('g2:1','z2:1')]};
  model.face=defaultMeterFace(model.posts,null,model.parts);
  const c={...component('v1','voltmeter',250,180),meterDesign:model},reading=solveCircuit([c],[]).components.v1;
  assert.deepEqual(visibleTerminals(c,[],'physical'),[]);
  near(reading.coils.g1.current,.0005);near(reading.coils.g2.current,.00075);
  const art=physicalSymbol(c,{range:1000,meterReading:500,uncalibrated:true,coils:reading.coils});
  const angles=[...art.matchAll(/data-angle="([^"]+)"/g)].map(match=>Number(match[1]));
  near(angles[0],0);near(angles[1],32.5);
});

test('expanded meter networks use the main capacitor dynamics and retain mapped parameters',()=>{
  const model={...blankMeterDesign(),id:'meter_dynamic',name:'内部充电',parts:[
    {id:'g1',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',x:0,y:0,settings:{value:.1}},
    {id:'z2',type:'capacitor',x:0,y:0,settings:{value:1000}}
  ],wires:[wire('z1:0','g1:0'),wire('g1:1','z2:0'),wire('z2:1','z1:1')]};
  model.face=defaultMeterFace([],null,model.parts);
  model.face.items.push({...newSurfaceItem('control','f3',420,310),target:'z2',field:'discharge'},
    {...newSurfaceItem('control','f4',490,310),target:'z1',field:'value'});
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  c.meterRuntime=normalizeMeterRuntime(c,{z1:{value:.2}});
  assert.deepEqual(c.meterRuntime,{z1:{value:.2}});
  const sim=new CircuitSimulation(),initial=sim.read([c],[]).components.v1.coils.g1.current;
  const charged=sim.advance([c],[],[],.09).components.v1.coils.g1.current;
  assert.ok(initial>charged&&charged>0);
  assert.ok(c.meterRuntime.z2.chargeVoltage>0);
  const saved=parseExperiment(serializeExperiment({...createPreset('free'),components:[c]},'充电保存')).state.components[0];
  assert.deepEqual(saved.meterRuntime,c.meterRuntime);
});

test('panel options include each built-in component parameter and its operating actions',()=>{
  for(const [type,definition] of Object.entries(definitions)){
    if(definition.unit)assert.ok(meterControlOptions({type}).some(action=>action.key==='value'),type);
  }
  for(const [type,keys] of Object.entries({switch:['closed'],spdt:['position'],rheostat:['slider'],motor:['stalled'],capacitor:['discharge'],
    fuse:['replaceFuse'],breaker:['closed'],energyMeter:['resetEnergy'],socket:['pluggedTwo','pluggedThree'],
    householdKettle:['heaterOn','caseFault','waterLiters','refill'],acSource:['frequency','internalResistance']})){
    for(const key of keys)assert.ok(meterControlOptions({type}).some(action=>action.key===key),`${type}:${key}`);
  }
});

test('stock movement, series resistor and shunt calibrate all four ranges',()=>{
  for(const type of ['ammeter','voltmeter'])for(const range of meterRanges(type)){
    const result=analyzeMeterDesign(stockMeterDesign(type,range));
    near(result.range,range);
    near(result.resistance,type==='ammeter'?.1/range:range/.001);
  }
});

test('three-post presets calibrate both ranges while the unused post floats',()=>{
  for(const type of ['ammeter','voltmeter']){
    const [low,high]=meterRanges(type),result=analyzeMeterDesign(dualRangeMeterDesign(type));
    near(result.ranges[0].range,high);
    near(result.ranges[2].range,low);
    assert.equal(result.ranges[0].type,type);
    assert.equal(result.ranges[2].type,type);
  }
});

test('multiple wired posts participate in the outer circuit and survive both view conversions',()=>{
  const meterDesign={id:'meter_dual',name:'两量程',...dualRangeMeterDesign('voltmeter')};
  meterDesign.posts[2].mode='ammeter';
  meterDesign.appearance={color:'#32687a',divisions:20,label:'实验'};
  const c={...component('v1','voltmeter',350,300),meterDesign},state=createPreset('free');
  state.components=[component('e1','battery',150,180,5),component('e2','battery',550,180,2),c];
  state.wires=[wire('e1:0','v1:0'),wire('e1:1','v1:1'),wire('e2:0','v1:2'),wire('e2:1','v1:1')].map((w,i)=>({...w,id:`w${i+1}`}));
  for(const mode of ['physical','schematic','physical']){
    if(mode!==state.viewMode)convertView(state,mode);
    const loaded=parseExperiment(serializeExperiment(state,'双量程')).state;
    const meter=loaded.components.find(item=>item.id===c.id);
    assert.deepEqual(meter.meterDesign,meterDesign);
    assert.deepEqual(visibleTerminals(meter,loaded.wires,mode),[1,0,2]);
    const reading=solveCircuit(loaded.components,loaded.wires,loaded.junctions);
    assert.equal(reading.status,'ok');
    near(reading.components.v1.coilCurrent,2/3000);
    near(reading.components.e1.current,-3/12000);
    near(reading.components.e2.current,-2/3000+3/12000);
    assert.equal(meterConnection(meter,loaded.wires).conflict,true);
  }
  const wires=state.wires.filter(w=>w.a!=='e1:0');
  const input=meterConnection(c,wires),reading=solveCircuit(state.components,wires,state.junctions);
  assert.equal(input.positive,2);assert.equal(input.type,'ammeter');
  near(input.range,.001);near(meterValue(c,reading.components.v1,input),2/3000);
});

test('potentiometer taps, isolation switches and selectors change calibration',()=>{
  const design=stockMeterDesign('voltmeter',3);
  design.parts=design.parts.filter(p=>p.type==='movement');
  design.parts.push({id:'t1',type:'rheostat',x:300,y:100,resistance:1000,slider:.25},
    {id:'s1',type:'switch',x:200,y:160,closed:true},{id:'d1',type:'selector',x:270,y:220,position:1});
  design.posts=[...meterPosts(design),{id:'p1',label:'第二量程',x:38,y:65}];
  design.wires=[wire('+','s1:0'),wire('s1:1','d1:0'),wire('d1:1','t1:0'),wire('d1:2','t1:1'),
    wire('t1:1','g1:0'),wire('t1:2','p1'),wire('g1:1','-')];
  const result=analyzeMeterDesign(design);
  near(result.ranges[0].range,.35);near(result.ranges[2].range,.85);
  design.parts.find(p=>p.id==='d1').position=2;
  near(analyzeMeterDesign(design).ranges[0].range,.1);
  design.parts.find(p=>p.id==='s1').closed=false;
  assert.match(analyzeMeterDesign(design).ranges[0].error,/接通/);
  near(analyzeMeterDesign(design).ranges[2].range,.85);
});

test('the physical editor adapter retains distant parts, displaced terminals and freehand wire routes',()=>{
  const design=dualRangeMeterDesign('voltmeter');
  design.parts[0].x=-26000;design.parts[0].y=35000;
  design.posts[0].x=59000;design.posts[0].angle=90;
  design.wires[0].physicalVia=[{x:-24000,y:-12000},{x:52000,y:29000}];
  const reconstructed=boardToBlueprint(blueprintToBoard(design),{type:design.type});
  assert.deepEqual(reconstructed.wires,design.wires);
  assert.deepEqual(analyzeMeterDesign(reconstructed).design,design);
});

test('a mapped face switch changes the solved circuit and survives experimental file round-trips',()=>{
  const meterDesign={id:'meter_surface',name:'面板表',...stockMeterDesign('voltmeter',3)};
  meterDesign.parts.push({id:'s1',type:'switch',x:80,y:-200,closed:true});
  meterDesign.wires.splice(0,1,wire('+','s1:0'),wire('s1:1','r1:0'));
  meterDesign.face=defaultMeterFace(meterPosts(meterDesign));
  meterDesign.face.items.push({...newSurfaceItem('control','f5',485,280),target:'s1',label:'启用'},
    {...newSurfaceItem('text','f6',415,320),text:'测量区'});
  const dial=meterDesign.face.items.find(item=>item.kind==='dial');
  Object.assign(dial,{start:-100,end:80,divisions:10,major:5,marks:'零|中|满'});
  const c={...component('v1','voltmeter',430,160),meterDesign};
  const before=componentTerminal(c,0,'physical');
  meterDesign.face.items.find(item=>item.target==='+').y-=40;
  const modified={...c,meterDesign:structuredClone(meterDesign)};
  assert.ok(componentTerminal(modified,0,'physical').y<before.y);
  const state=createPreset('free');state.components=[component('e1','battery',100,100,1.5),modified];
  state.wires=[{id:'w1',a:'e1:0',b:'v1:0'},{id:'w2',a:'e1:1',b:'v1:1'}];
  const on=solveCircuit(state.components,state.wires);
  near(meterValue(modified,on.components.v1,meterConnection(modified,state.wires)),1.5);
  const art=physicalSymbol(modified,{range:3,meterReading:1.5});
  assert.match(art,/data-meter-control="s1"/);assert.match(art,/data-angle="-10"/);assert.match(art,/>中</);
  modified.meterRuntime=normalizeMeterRuntime(modified,{s1:false});
  assert.deepEqual(modified.meterRuntime,{s1:false});
  const loaded=parseExperiment(serializeExperiment(state,'操作控件')).state;
  assert.deepEqual(loaded.components[1].meterRuntime,{s1:false});
  const off=solveCircuit(loaded.components,loaded.wires);
  assert.equal(off.status,'open');near(off.components.v1.coilCurrent,0);
  assert.ok(meterConnection(loaded.components[1],loaded.wires).error);
});

test('mapped potentiometers and selectors recalibrate the active range',()=>{
  const meterDesign={id:'meter_knobs',name:'调节面板',...stockMeterDesign('voltmeter',3)};
  meterDesign.parts=meterDesign.parts.filter(part=>part.type==='movement');
  meterDesign.parts.push({id:'t1',type:'rheostat',x:60,y:90,resistance:1000,slider:.25},
    {id:'d1',type:'selector',x:150,y:220,position:1});
  meterDesign.wires=[wire('+','d1:0'),wire('d1:1','t1:0'),wire('d1:2','t1:1'),wire('t1:1','g1:0'),wire('g1:1','-')];
  meterDesign.face=defaultMeterFace(meterPosts(meterDesign));
  meterDesign.face.items.push({...newSurfaceItem('control','f5',380,290),target:'t1'},
    {...newSurfaceItem('control','f6',425,290),target:'d1'});
  const meter={...component('v1','voltmeter',250,180),meterDesign};
  const wires=[{id:'w1',a:'e1:0',b:'v1:0'},{id:'w2',a:'e1:1',b:'v1:1'}];
  for(const [settings,resistance] of [[{t1:.25,d1:1},350],[{t1:.5,d1:1},600],[{t1:.5,d1:2},100]]){
    meter.meterRuntime=normalizeMeterRuntime(meter,settings);
    assert.deepEqual(meter.meterRuntime,settings);
    const input=meterConnection(meter,wires),circuit=solveCircuit([component('e1','battery',0,0,.05),meter],wires);
    near(input.resistance,resistance);near(input.range,resistance*.001);
    near(circuit.components.v1.coilCurrent,.05/resistance);
  }
});

test('the editor rejects shorted binding posts, a bypassed movement and reversed movement polarity',()=>{
  const design=stockMeterDesign('voltmeter',3);
  assert.match(analyzeMeterDesign({...design,wires:[...design.wires,wire('+','-')]}).error,/短接/);
  assert.match(analyzeMeterDesign({...design,wires:[...design.wires,wire('g1:0','g1:1')]}).error,/旁路/);
  assert.match(analyzeMeterDesign({...design,wires:[]}).error,/接通/);
  assert.match(analyzeMeterDesign({...design,wires:[wire('+','r1:0'),wire('r1:1','g1:1'),wire('g1:0','-')]}).error,/极性/);
});

test('modified meters load the outer circuit and produce signed calibrated readings',()=>{
  for(const type of ['ammeter','voltmeter']){
    const range=type==='ammeter'?.6:15,c={...component('a1',type,300,100),meterDesign:template(type,range)};
    const state=createPreset('free');state.components=[component('e1','battery',100,250,6),component('r1','resistor',500,100,10),c];
    const loop=type==='ammeter'?[wire('e1:0','a1:0'),wire('a1:1','r1:0'),wire('r1:1','e1:1')]:
      [wire('e1:0','a1:0'),wire('a1:1','e1:1'),wire('e1:0','r1:0'),wire('r1:1','e1:1')];
    state.wires=loop.map((w,i)=>({...w,id:`w${i+1}`}));
    near(meterConnection(c,state.wires).range,range);
    for(const mode of ['schematic','physical','schematic']){
      convertView(state,mode);
      const reopened=parseExperiment(serializeExperiment(state,'卡片')).state;
      const meter=reopened.components.find(item=>item.id===c.id);
      assert.deepEqual(visibleTerminals(meter,reopened.wires,mode),[1,0]);
      const result=solveCircuit(reopened.components,reopened.wires,reopened.junctions);
      assert.equal(result.status,'ok');
      near(result.current,type==='ammeter'?6/(10+1/6):.6+6/15000);
      near(meterValue(meter,result.components.a1),type==='ammeter'?result.current:6);
      const reversed=reopened.wires.map(w=>({...w,a:reverse(w.a),b:reverse(w.b)}));
      near(meterValue(meter,solveCircuit(reopened.components,reversed,reopened.junctions).components.a1),type==='ammeter'?-result.current:-6);
      assert.equal(solveCircuit(reopened.components,[...reopened.wires,{id:'w999',...wire('a1:2','e1:0')}],reopened.junctions).status,'invalid');
    }
  }
});

const reverse=port=>port==='a1:0'?'a1:1':port==='a1:1'?'a1:0':port;

test('local libraries survive exports and stale autosaves, and global libraries survive backup import',()=>{
  const storage=memoryStorage(),store=new ExperimentStore(storage),state=createPreset('free');
  const id=store.save(state,'原实验'),meter=template('voltmeter',3),other=store.save(state,'另一实验');
  store.activate(id);
  store.saveMeter(id,meter);
  const old=new ExperimentStore(storage),snapshot=old.data.experiments.find(e=>e.id===id).state;
  assert.deepEqual(parseExperiment(serializeExperiment(snapshot,'原实验')).state.meterLibrary,[meter]);
  state.components=[{...component('v1','voltmeter',0,0),meterDesign:meter}];
  store.manageMeter(id,'local',meter.id,{move:true});
  old.recover({...snapshot,components:state.components});
  const current=new ExperimentStore(storage);
  assert.deepEqual(current.data.experiments.find(e=>e.id===id).state.meterLibrary,[]);
  assert.equal(current.data.experiments.find(e=>e.id===other).state.meterLibrary,undefined);
  assert.deepEqual(current.data.settings.globalMeters,[meter]);
  const imported=new ExperimentStore(memoryStorage());imported.import(current.data);
  assert.deepEqual(imported.data.settings.globalMeters,[meter]);
  current.manageMeter(other,'global',meter.id);
  assert.deepEqual(current.data.settings.globalMeters,[]);
  assert.deepEqual(current.data.experiments.find(e=>e.id===id).state.components[0].meterDesign,meter);
  assert.equal(normalizeState({...state,meterLibrary:[{...meter,wires:[]}]}),null);
});

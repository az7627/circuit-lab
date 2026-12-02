import assert from 'node:assert/strict';
import {test} from 'node:test';
import {analyzeMeterDesign,meterRanges,stockMeterDesign} from '../dist/meter-design.js';
import {component,createPreset} from '../dist/models.js';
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

test('stock movement, series resistor and shunt calibrate all four ranges',()=>{
  for(const type of ['ammeter','voltmeter'])for(const range of meterRanges(type)){
    const result=analyzeMeterDesign(stockMeterDesign(type,range));
    near(result.range,range);
    near(result.resistance,type==='ammeter'?.1/range:range/.001);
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

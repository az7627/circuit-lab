import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeState} from '../dist/data.js';
import {electricalSignature} from '../dist/connections.js';
import {parseExperiment,serializeExperiment} from '../dist/files.js';
import {convertView} from '../dist/layout.js';
import {meterScale} from '../dist/meters.js';
import {component,createPreset,normalizeComponentPreset} from '../dist/models.js';
import {CircuitSimulation} from '../dist/simulation.js';
import {solveCircuit} from '../dist/solver.js';

const ac = (frequency = 50) => ({...component('u1','acSource',200,300,6),frequency});
const wires = pairs => pairs.map(([a,b],i) => ({id:`w${i+1}`,a,b}));
const loop = parts => wires(parts.map((part,i) => [`${part.id}:${i===0?0:1}`,`${parts[(i+1)%parts.length].id}:${i===parts.length-1?1:0}`]));
const near = (value,expected,tolerance=1e-8) => assert.ok(Math.abs(value-expected)<tolerance,`${value} != ${expected}`);

test('the RMS setting produces sinusoidal voltage and signed component, meter and wire readings',()=>{
  const source={...ac(),internalResistance:2};
  const resistor=component('r1','resistor',380,120,10);
  const ammeter=component('a1','ammeter',100,100);
  const voltmeter=component('v1','voltmeter',430,230);
  const parts=[source,resistor,ammeter,voltmeter];
  const leads=[...loop(parts.slice(0,3)),{id:'w4',a:'v1:0',b:'r1:0'},{id:'w5',a:'v1:1',b:'r1:1'}];
  const simulation=new CircuitSimulation();
  near(simulation.read(parts,leads).components.r1.current,0);
  const peak=6*Math.SQRT2/12;
  for(const [step,sign] of [[.005,1],[.01,-1]]){
    const result=simulation.advance(parts,leads,[],step);
    near(result.components.r1.current,sign*peak);
    near(result.components.a1.current,sign*peak);
    near(result.components.v1.voltage,sign*peak*10);
    near(result.components.u1.internalPower,peak**2*2);
    near(result.wires.w1,sign*peak);
    assert.equal(result.components.a1.alternating,true);
    assert.equal(meterScale(result.components.a1.current,3,true).reversed,false);
  }
  simulation.reset();
  near(simulation.read(parts,leads).components.v1.voltage,0);
});

test('series RC and RL circuits develop the expected opposite phase shifts',()=>{
  for(const [type,id,value] of [['capacitor','c1',1000],['inductor','q1',100]]){
    const source=ac(10),resistor=component('r1','resistor',100,100,10),reactive=component(id,type,300,100,value);
    const parts=[source,resistor,reactive],leads=loop(parts),simulation=new CircuitSimulation();
    for(let cycle=0;cycle<8;cycle++)simulation.advance(parts,leads,[],.1);
    const zero=simulation.read(parts,leads).components.r1.current;
    const peak=simulation.advance(parts,leads,[],.025).components.r1.current;
    const x=type==='capacitor'?-1/(2*Math.PI*10*.001):2*Math.PI*10*.1;
    const r=type==='capacitor'?10.05:10;
    near(zero,6*Math.SQRT2*(-x)/(r*r+x*x),.025);
    near(peak,6*Math.SQRT2*r/(r*r+x*x),.025);
  }
});

test('an LED rectifies AC, and fuse peak sampling catches current between display updates',()=>{
  const source=ac(),led=component('g1','led',100,100,2.4);
  const ledLoop=loop([source,led]);
  assert.ok(solveCircuit([source,led],ledLoop,[],{time:.005}).components.g1.current>0);
  near(solveCircuit([source,led],ledLoop,[],{time:.015}).components.g1.current,0);
  const fuse=component('f1','fuse',100,100,1);
  const parts=[source,fuse],result=new CircuitSimulation().advance(parts,loop(parts),[],.02);
  near(result.components.f1.current,0);
  near(result.peakCurrents.f1,6*Math.SQRT2/.2);
});

test('AC shorts and incompatible ideal sources are detected at the zero crossing',()=>{
  const source=ac(),short=wires([['u1:0','u1:1']]);
  const crossing=solveCircuit([source],short);
  assert.equal(crossing.status,'short');
  assert.equal(crossing.current,0);
  const positive=solveCircuit([source],short,[],{time:.005});
  assert.equal(positive.current,Infinity);
  assert.equal(positive.components.u1.current,-Infinity);
  assert.equal(solveCircuit([source],short,[],{time:.015}).components.u1.current,Infinity);
  const parallel=wires([['u1:0','u2:0'],['u1:1','u2:1']]);
  const second={...ac(60),id:'u2'};
  assert.equal(solveCircuit([source,second],parallel).status,'invalid');
  second.frequency=50;
  assert.equal(solveCircuit([source,second],parallel,[],{time:.005}).status,'open');
  assert.equal(solveCircuit([source,{...second,type:'battery'}],parallel).status,'invalid');
});

test('new experiments use physical view and store AC parameters through conversion, export and import',()=>{
  const state=createPreset('free');
  assert.equal(state.viewMode,'physical');
  state.components=[{...ac(60),internalResistance:1},component('r1','resistor',400,120,10)];
  state.wires=loop(state.components);
  const signature=electricalSignature(state);
  convertView(state,'schematic');
  const loaded=parseExperiment(serializeExperiment(state,'交流实验')).state;
  assert.equal(loaded.viewMode,'schematic');
  convertView(loaded,'physical');
  assert.equal(electricalSignature(loaded),signature);
  assert.equal(loaded.components[0].frequency,60);
  assert.equal(loaded.components[0].internalResistance,1);
  loaded.components[0].frequency=0;
  assert.equal(normalizeState(loaded),null);
  assert.deepEqual(normalizeComponentPreset('acSource',{value:0,frequency:60,internalResistance:2}),{value:0,frequency:60,internalResistance:2});
});

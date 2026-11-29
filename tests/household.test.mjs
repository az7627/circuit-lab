import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeState} from '../dist/data.js';
import {electricalSignature} from '../dist/connections.js';
import {parseExperiment,serializeExperiment} from '../dist/files.js';
import {convertView} from '../dist/layout.js';
import {terminalLabel} from '../dist/meters.js';
import {component,createPreset} from '../dist/models.js';
import {CircuitSimulation} from '../dist/simulation.js';

const wires = pairs => pairs.map(([a,b],i)=>({id:`w${i+1}`,a,b}));
const near = (actual,expected,tolerance=1e-3) => assert.ok(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`);

function parallelCircuit(){
  const state=createPreset('free');
  state.components=[
    component('y1','mains',420,420),
    component('k1','breaker',170,420,6),
    component('s1','switch',170,120),
    component('s2','switch',170,270),
    component('h1','householdLamp',560,120),
    component('j1','householdKettle',560,270)
  ];
  state.wires=wires([
    ['y1:0','k1:0'],['k1:1','s1:0'],['s1:1','h1:0'],['h1:1','y1:1'],
    ['k1:1','s2:0'],['s2:1','j1:0'],['j1:1','y1:1']
  ]);
  return state;
}

test('a manually connected household circuit measures parallel currents and independent branch switching',()=>{
  const {components,wires:leads}=parallelCircuit(),simulation=new CircuitSimulation();
  const [,breaker,lampSwitch]=components;
  const measure=()=>simulation.advance(components,leads,[],.02).measurements;
  const together=measure();
  near(together.y1.voltage,220);
  near(together.y1.current,(60+1000)/220);
  near(together.y1.power,-1060);
  near(together.h1.power,60);
  near(together.j1.power,1000);
  assert.equal(breaker.tripped,false);
  lampSwitch.closed=false;
  assert.equal(simulation.read(components,leads).measurements,undefined);
  const kettleOnly=measure();
  near(kettleOnly.h1.current,0);
  near(kettleOnly.j1.voltage,220);
  near(kettleOnly.y1.current,1000/220);
  assert.equal(terminalLabel(components[0],0),'火线 L');
  assert.equal(terminalLabel(components[0],1),'零线 N');
});

test('a breaker uses cycle RMS, latches overload and can be reset after opening a branch',()=>{
  const {components,wires:leads}=parallelCircuit(),simulation=new CircuitSimulation();
  const [,breaker,,kettleSwitch]=components;
  breaker.value=5;
  simulation.advance(components,leads,[],.02);
  assert.equal(breaker.closed,true,'A peak above 5 A with RMS below 5 A must not trip');
  breaker.value=4.7;
  const trip=simulation.advance(components,leads,[],.02);
  assert.deepEqual(trip.trippedBreakers,['k1']);
  assert.equal(breaker.closed,false);
  assert.equal(breaker.tripped,true);
  near(trip.components.h1.current,0);
  near(trip.components.j1.current,0);
  kettleSwitch.closed=false;
  assert.deepEqual(simulation.advance(components,leads,[],.02).trippedBreakers,[]);
  assert.equal(breaker.closed,false);
  Object.assign(breaker,{closed:true,tripped:false});
  const reset=simulation.advance(components,leads,[],.02);
  near(reset.measurements.h1.power,60);
  near(reset.measurements.j1.current,0);
  assert.equal(breaker.closed,true);
});

test('a short through a breaker trips, and the resulting open state survives save and view conversion',()=>{
  const state=createPreset('free');
  const source=component('y1','mains',400,300),breaker=component('k1','breaker',100,100);
  state.components=[source,breaker];
  state.wires=wires([['y1:0','k1:0'],['k1:1','y1:1']]);
  const simulation=new CircuitSimulation();
  assert.equal(simulation.read(state.components,state.wires).status,'short');
  assert.deepEqual(simulation.advance(state.components,state.wires,[],.02).trippedBreakers,['k1']);
  const loaded=parseExperiment(serializeExperiment(state,'短路保护')).state;
  const signature=electricalSignature(loaded);
  for(const mode of ['schematic','physical']){
    convertView(loaded,mode);
    assert.equal(electricalSignature(loaded),signature);
    assert.equal(loaded.components[1].tripped,true);
    assert.equal(simulation.read(loaded.components,loaded.wires).status,'open');
  }
  loaded.components[1].closed=true;
  assert.equal(normalizeState(loaded),null);
});

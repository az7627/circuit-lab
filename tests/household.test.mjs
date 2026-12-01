import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizeState} from '../dist/data.js';
import {electricalSignature} from '../dist/connections.js';
import {parseExperiment,serializeExperiment} from '../dist/files.js';
import {convertView,routeApplianceCord,routeIsClear} from '../dist/layout.js';
import {terminalLabel} from '../dist/meters.js';
import {component,createPreset} from '../dist/models.js';
import {CircuitSimulation} from '../dist/simulation.js';
import {solveCircuit} from '../dist/solver.js';
import {advanceKettle,KETTLE_MODEL,refillKettle,storedWaterHeat} from '../dist/thermal.js';
import {applianceCordPorts,componentPoint,socketCordPorts} from '../dist/visuals.js';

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
    {...component('j1','householdKettle',560,270),heaterOn:true}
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

function meteredSocket(){
  const state=createPreset('free');
  state.components=[
    component('y1','mains',180,380),
    component('b1','energyMeter',390,380),
    component('k1','breaker',570,275),
    {...component('x1','socket',750,380),pluggedThree:'j1'},
    {...component('j1','householdKettle',930,380),heaterOn:true},
    component('p1','ground',750,190)
  ];
  state.wires=wires([
    ['y1:0','b1:0'],['y1:1','b1:2'],['b1:1','k1:0'],['k1:1','x1:0'],['b1:3','x1:1'],['x1:2','p1:0']
  ]);
  return state;
}

test('the energy meter measures real power drawn through the socket and saves accumulated kWh',()=>{
  const state=meteredSocket(),simulation=new CircuitSimulation();
  const {components,wires:leads}=state;
  const [,meter,,socket,kettle]=components;
  const {measurements}=simulation.advance(components,leads,[],.1);
  near(measurements.b1.power,1000);
  near(measurements.x1.voltage,220);
  near(measurements.j1.power,1000);
  near(meter.energyKWh,1000*.1/3_600_000,1e-9);
  assert.equal(simulation.read(components,leads).components.j1.grounded,true);
  const loaded=parseExperiment(serializeExperiment(state,'电能表与五孔插座')).state;
  assert.equal(loaded.components[1].energyKWh,meter.energyKWh);
  const signature=electricalSignature(loaded);
  convertView(loaded,'schematic');convertView(loaded,'physical');
  assert.equal(electricalSignature(loaded),signature);
  assert.equal(loaded.components[3].pluggedThree,kettle.id);
  socket.pluggedThree=null;
  const unplugged=simulation.advance(components,leads,[],.02);
  near(unplugged.measurements.x1.voltage,220);
  near(unplugged.measurements.j1.power,0);
  near(unplugged.measurements.b1.power,0);
  assert.equal(kettle.caseFault,false);
});

test('a line-to-case fault raises floating case voltage and trips the breaker through PE',()=>{
  const state=meteredSocket(),simulation=new CircuitSimulation();
  const {components,wires:leads}=state;
  const [,,breaker,,kettle]=components;
  kettle.caseFault=true;
  const withoutPE=leads.slice(0,-1);
  const floating=simulation.advance(components,withoutPE,[],.02);
  assert.equal(floating.components.j1.grounded,false);
  near(floating.measurements.j1.caseVoltage,220);
  assert.equal(breaker.closed,true);
  assert.equal(solveCircuit(components,leads,[],{time:.005}).status,'short');
  const trip=simulation.advance(components,leads,[],.02);
  assert.deepEqual(trip.trippedBreakers,['k1']);
  assert.equal(trip.components.j1.grounded,true);
  near(trip.components.j1.caseVoltage,0);
  near(trip.components.j1.current,0);
});

test('a socket cannot share an appliance or add manual conductors to a plugged appliance',()=>{
  const state=meteredSocket();
  state.components.push({...component('x2','socket',700,180),pluggedThree:'j1'});
  assert.equal(normalizeState(state),null);
  assert.equal(solveCircuit(state.components,state.wires).status,'invalid');
  state.components.at(-1).pluggedThree=null;
  state.wires.push({id:'w7',a:'j1:1',b:'y1:1'});
  assert.equal(normalizeState(state),null);
  assert.equal(solveCircuit(state.components,state.wires).status,'invalid');
});

test('electric heating raises the temperature according to water mass and loses heat to the room',()=>{
  const small={...component('j1','householdKettle',100,100),heaterOn:true,waterLiters:.2};
  const large={...small,id:'j2',waterLiters:.8};
  for(const kettle of [small,large]){
    advanceKettle(kettle,1000,10);
    near(kettle.heatingJoules,10000);
    assert.ok(storedWaterHeat(kettle)<kettle.heatingJoules);
  }
  assert.ok(small.temperature-KETTLE_MODEL.roomTemperature>3.9*(large.temperature-KETTLE_MODEL.roomTemperature));
  const hot=small.temperature,stored=storedWaterHeat(small);
  small.heaterOn=false;
  advanceKettle(small,1000,10);
  assert.ok(small.temperature<hot);
  assert.ok(storedWaterHeat(small)<stored);
  near(small.heatingJoules,10000);
  refillKettle(small);
  near(small.temperature,KETTLE_MODEL.roomTemperature);
  near(small.heatingJoules,0);
  assert.equal(small.heaterOn,false);
});

test('the kettle switch stops electrical draw and the boiling thermostat opens the branch',()=>{
  const {components,wires:leads}=meteredSocket(),kettle=components[4],simulation=new CircuitSimulation();
  kettle.heaterOn=false;
  near(simulation.advance(components,leads,[],.02).measurements.j1.power,0);
  near(kettle.temperature,20);
  kettle.heaterOn=true;
  near(simulation.advance(components,leads,[],.1).measurements.j1.power,1000);
  near(kettle.heatingJoules,100);
  assert.ok(kettle.temperature>20);
  kettle.temperature=99.99;
  kettle.waterLiters=.1;
  const result=simulation.advance(components,leads,[],.1);
  assert.deepEqual(result.boiledKettles,['j1']);
  assert.equal(kettle.boiled,true);
  assert.equal(kettle.heaterOn,false);
  near(kettle.temperature,100,.1);
  near(result.components.j1.current,0);
  const loaded=parseExperiment(serializeExperiment({...meteredSocket(),components,wires:leads},'烧水')).state;
  assert.equal(loaded.components[4].temperature,kettle.temperature);
  assert.equal(loaded.components[4].boiled,true);
});

test('a socket powers two-pin lighting and heaters while preserving legacy kettle plugs',()=>{
  const state=meteredSocket(),simulation=new CircuitSimulation();
  const socket=state.components[3],kettle=state.components[4];
  delete socket.pluggedThree;
  delete socket.pluggedTwo;
  socket.pluggedKettle='j1';
  delete kettle.heaterOn;
  const restored=normalizeState(state);
  assert.equal(restored.components[3].pluggedThree,'j1');
  assert.equal(restored.components[3].pluggedKettle,undefined);
  assert.equal(restored.components[4].heaterOn,true);
  const lamp=component('h1','householdLamp',500,100),heater=component('i1','householdHeater',700,100);
  restored.components.push(lamp,heater);
  restored.components[3].pluggedThree=null;
  for(const appliance of [lamp,heater]){
    restored.components[3].pluggedTwo=appliance.id;
    const {measurements}=simulation.advance(restored.components,restored.wires,[],.02);
    near(measurements[appliance.id].power,appliance.value);
    near(measurements.j1.power,0);
    near(measurements.b1.power,appliance.value);
  }
  delete socket.pluggedKettle;
  state.components.push(lamp);
  socket.pluggedAppliance=lamp.id;
  const migrated=normalizeState(state).components[3];
  assert.equal(migrated.pluggedTwo,lamp.id);
  assert.equal(migrated.pluggedThree,null);
  assert.equal(migrated.pluggedAppliance,undefined);
});

test('the five-hole socket powers both plugs and only the three-pin plug exposes PE',()=>{
  const state=meteredSocket(),socket=state.components[3],lamp=component('h1','householdLamp',750,570);
  state.components.push(lamp);
  socket.pluggedTwo=lamp.id;
  const simulation=new CircuitSimulation(),result=simulation.advance(state.components,state.wires,[],.02);
  near(result.measurements.h1.power,60);
  near(result.measurements.j1.power,1000);
  near(result.measurements.x1.power,1060);
  near(result.measurements.b1.power,1060);
  assert.equal(result.components.j1.grounded,true);
  assert.equal(result.components.h1.grounded,undefined);
  const loaded=parseExperiment(serializeExperiment(state,'双插头')).state;
  assert.equal(loaded.components[3].pluggedTwo,'h1');
  assert.equal(loaded.components[3].pluggedThree,'j1');
  [socket.pluggedTwo,socket.pluggedThree]=[socket.pluggedThree,socket.pluggedTwo];
  assert.equal(normalizeState(state),null);
  assert.equal(solveCircuit(state.components,state.wires).status,'invalid');
});

test('appliance cords meet rotated and flipped plugs and route around intervening cases',()=>{
  const state=createPreset('free'),socket=component('x1','socket',180,300),kettle=component('j1','householdKettle',540,300);
  const lamp=component('h1','householdLamp',540,130),breaker=component('k1','breaker',352,317);
  state.components=[socket,kettle,lamp,breaker];
  for(const [angle,flip] of [[0,false],[90,false],[180,true],[270,true]]){
    socket.angle=angle;socket.physicalFlip=flip;kettle.physicalFlip=!flip;
    for(const [pins,appliance] of [[2,lamp],[3,kettle]]){
      const points=routeApplianceCord(state,socket,appliance,pins);
      for(const [part,port,point] of [[socket,socketCordPorts[pins],points[0]],[appliance,applianceCordPorts.physical[appliance.type],points.at(-1)]]){
        assert.ok([-1,1].some(side=>{
          const anchor=componentPoint(part,{x:port.x*side,y:port.y},'physical');
          return Math.hypot(point.x-anchor.x,point.y-anchor.y)<1e-6;
        }));
      }
      assert.equal(routeIsClear(points.slice(1,-1),state,{a:'unused:0',b:'unused:1'},'physical'),true,`angle ${angle}, ${pins} pins`);
    }
  }
});

test('moving an appliance to the opposite side picks the facing exits in both views',()=>{
  const state=createPreset('free'),socket=component('x1','socket',400,300);
  for(const mode of ['physical','schematic']){
    state.viewMode=mode;
    for(const [type,pins] of [['householdLamp',2],['householdKettle',3]]){
      const appliance=component('load',type,0,300);
      state.components=[socket,appliance];
      for(const side of [-1,1]){
        appliance.x=socket.x+side*220;
        const points=routeApplianceCord(state,socket,appliance,pins);
        assert.equal(points[0].x,socket.x+side*socketCordPorts[pins].x);
        assert.equal(points.at(-1).x,appliance.x-side*applianceCordPorts[mode][type].x);
        assert.ok(points.every(point=>point.x>=Math.min(socket.x,appliance.x)&&point.x<=Math.max(socket.x,appliance.x)));
      }
    }
  }
});

test('mains voltage, frequency and series resistance affect the delivered waveform',()=>{
  const state=createPreset('free'),mains=component('y1','mains',100,100,120),load=component('r1','resistor',300,100,110);
  mains.frequency=60;mains.internalResistance=10;
  state.components=[mains,load];state.wires=wires([['y1:0','r1:0'],['r1:1','y1:1']]);
  const loaded=parseExperiment(serializeExperiment(state,'可调交流电')).state,source=loaded.components[0];
  assert.deepEqual([source.value,source.frequency,source.internalResistance],[120,60,10]);
  const peak=solveCircuit(loaded.components,loaded.wires,[],{time:1/240});
  near(Math.abs(peak.components.r1.voltage),110*Math.SQRT2);
  near(Math.abs(peak.components.r1.current),Math.SQRT2);
  near(solveCircuit(loaded.components,loaded.wires,[],{time:1/120}).components.r1.current,0);
  const rms=new CircuitSimulation().advance(loaded.components,loaded.wires,[],.1);
  near(rms.measurements.r1.voltage,110);
  near(rms.measurements.r1.power,110);
  delete mains.frequency;
  delete mains.internalResistance;
  const legacy=normalizeState(state).components[0];
  assert.deepEqual([legacy.frequency,legacy.internalResistance],[50,0]);
});

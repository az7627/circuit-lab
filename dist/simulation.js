import {solveCircuit,solvePrimitiveCircuit,motorBackEmf} from './solver.js?v=2.12.1-beta.1';
import {expandMeterNetwork,foldMeterNetwork,saveMeterDynamics} from './meter-network.js?v=2.12.1-beta.1';
import {isAlternatingSource,isHouseholdLoad,sourceFrequency,validAcFrequency} from './models.js?v=2.12.1-beta.1';
import {advanceKettle} from './thermal.js?v=2.12.1-beta.1';

const isClosedBreaker = component => component.type==='breaker'&&component.closed&&!component.tripped;

function measurementKey(components,wires,junctions){
  return JSON.stringify([
    components.map(c=>[c.id,c.type,c.value,c.frequency,c.internalResistance,c.slider,c.closed,c.blown,c.tripped,c.position,c.throws,c.stalled,c.pluggedTwo,c.pluggedThree,c.pluggedAppliance,c.pluggedKettle,c.caseFault,c.heaterOn]),
    wires.map(w=>[w.id,w.a,w.b]),
    junctions.map(n=>n.id)
  ]);
}

class CycleMeasurements {
  constructor(){this.reset(null);}
  reset(key){
    this.key=key;
    this.values=null;
    this.previous=null;
    this.clearWindow();
  }
  clearWindow(){
    this.elapsed=0;
    this.sums=Object.create(null);
  }
  add(readings,dt,period){
    const halfStep=dt/2;
    for(const [id,reading] of Object.entries(readings)){
      const sum=this.sums[id]??={voltage:0,current:0,power:0};
      const previous=this.previous[id];
      sum.voltage+=(previous.voltage**2+reading.voltage**2)*halfStep;
      sum.current+=(previous.current**2+reading.current**2)*halfStep;
      sum.power+=(previous.power+reading.power)*halfStep;
      if(reading.caseVoltage!=null)sum.caseVoltage=(sum.caseVoltage??0)+(previous.caseVoltage**2+reading.caseVoltage**2)*halfStep;
    }
    this.previous=readings;
    this.elapsed+=dt;
    if(this.elapsed+1e-10<period)return null;
    this.values=Object.fromEntries(Object.entries(this.sums).map(([id,sum])=>[id,{
      voltage:Math.sqrt(sum.voltage/this.elapsed),
      current:Math.sqrt(sum.current/this.elapsed),
      power:sum.power/this.elapsed,
      ...(sum.caseVoltage!==undefined?{caseVoltage:Math.sqrt(sum.caseVoltage/this.elapsed)}:{})
    }]));
    this.clearWindow();
    return this.values;
  }
}

/** Runtime memory is separate from drawing history. Merely selecting or moving
 * a part never advances time, recharges a capacitor or restarts a motor. */
export class CircuitSimulation {
  constructor(){this.capacitors=new Map();this.motors=new Map();this.inductors=new Map();this.time=0;this.measurements=new CycleMeasurements();}
  reset(){this.capacitors.clear();this.motors.clear();this.inductors.clear();this.time=0;this.measurements.reset(null);}
  context(components,dt){
    const ids=new Set(components.map(c=>c.id));
    for(const map of [this.capacitors,this.motors,this.inductors])for(const id of map.keys())if(!ids.has(id))map.delete(id);
    for(const c of components){
      if(c.type==='capacitor'){
        let memory=this.capacitors.get(c.id);
        if(!memory){memory={voltage:c.chargeVoltage??0,capacity:c.value};this.capacitors.set(c.id,memory);}
        if(memory.capacity!==c.value){memory.voltage*=memory.capacity/c.value;memory.capacity=c.value;c.chargeVoltage=memory.voltage;}
      }
      if(c.type==='motor'&&!this.motors.has(c.id))this.motors.set(c.id,0);
      if(c.type==='motor'&&c.stalled)this.motors.set(c.id,0);
    }
    return {dt,time:this.time,capacitors:Object.fromEntries([...this.capacitors].map(([id,m])=>[id,m.voltage])),motors:Object.fromEntries(this.motors),inductors:Object.fromEntries(this.inductors)};
  }
  syncMeasurements(components,wires,junctions){
    const enabled=components.some(c=>c.type==='mains'||c.type==='energyMeter'||isClosedBreaker(c)||isHouseholdLoad(c.type))&&components.some(c=>isAlternatingSource(c.type));
    const key=enabled?measurementKey(components,wires,junctions):null;
    if(this.measurements.key!==key)this.measurements.reset(key);
    return enabled;
  }
  read(components,wires,junctions=[]){
    const network=expandMeterNetwork(components,wires,junctions);
    if(!network)return solveCircuit(components,wires,junctions);
    return foldMeterNetwork(this.readNetwork(network.components,network.wires,network.junctions),network);
  }
  readNetwork(components,wires,junctions){
    this.syncMeasurements(components,wires,junctions);
    const result=solvePrimitiveCircuit(components,wires,junctions,this.context(components,.00001));
    return this.measurements.values&&result.status!=='invalid'?{...result,measurements:this.measurements.values}:result;
  }
  advance(components,wires,junctions=[],elapsed=.04){
    const network=expandMeterNetwork(components,wires,junctions);
    if(!network)return solveCircuit(components,wires,junctions);
    const {components:parts,wires:connections,junctions:nodes}=network;
    let result=this.advanceNetwork(parts,connections,nodes,elapsed),blown=false;
    if(result.status==='invalid')return foldMeterNetwork(result,network);
    for(const {owned} of network.meters)for(const fuse of owned.values()){
      if(fuse.type==='fuse'&&!fuse.blown&&(result.peakCurrents?.[fuse.id]??Math.abs(result.components[fuse.id]?.current??0))>fuse.value+1e-9){
        fuse.blown=true;blown=true;
      }
    }
    if(blown)result={...result,...this.readNetwork(parts,connections,nodes)};
    saveMeterDynamics(network);
    return foldMeterNetwork(result,network);
  }
  advanceNetwork(components,wires,junctions,elapsed){
    const duration=Math.min(.1,Math.max(.000001,elapsed));
    const frequencies=components.filter(c=>isAlternatingSource(c.type)).map(sourceFrequency);
    if(frequencies.some(frequency=>!validAcFrequency(frequency)))return this.readNetwork(components,wires,junctions);
    const alternating=frequencies.length>0;
    const fuses=alternating?components.filter(c=>c.type==='fuse'&&!c.blown):[];
    const breakers=components.filter(isClosedBreaker);
    const energyMeters=components.filter(c=>c.type==='energyMeter');
    const kettles=components.filter(c=>c.type==='householdKettle');
    let measure=this.syncMeasurements(components,wires,junctions);
    const period=measure?1/Math.min(...frequencies):null;
    const energyStores=components.filter(c=>c.type==='capacitor'||c.type==='motor'||(alternating&&c.type==='inductor'));
    // Resolve transients, fuse peaks and cycle measurements at the fastest AC frequency.
    const maxStep=alternating?1/(64*Math.max(...frequencies)):.01;
    const step=alternating&&!energyStores.length&&!fuses.length&&!measure?duration:duration/Math.ceil(duration/maxStep);
    const peakCurrents=Object.create(null),trippedBreakers=[],boiledKettles=[];
    if(!alternating)this.inductors.clear();
    let result;
    for(let remaining=duration;remaining>1e-10;){
      const dt=Math.min(remaining,step,measure?period-this.measurements.elapsed:Infinity);
      remaining-=dt;
      const context=this.context(components,dt);
      if(measure&&!this.measurements.previous){
        const initial=solvePrimitiveCircuit(components,wires,junctions,context);
        if(initial.status==='invalid')return initial;
        this.measurements.previous=initial.components;
      }
      context.time+=dt;
      result=solvePrimitiveCircuit(components,wires,junctions,context);if(result.status==='invalid')return result;
      this.time=context.time;
      for(const meter of energyMeters){
        const power=result.components[meter.id].power;
        const previous=measure?this.measurements.previous[meter.id].power:power;
        if(Number.isFinite(previous+power))meter.energyKWh=(meter.energyKWh??0)+(previous+power)/2*dt/3_600_000;
      }
      let thermostatOpened=false;
      for(const kettle of kettles){
        const power=result.components[kettle.id].power;
        const previous=measure?this.measurements.previous[kettle.id].power:power;
        if(advanceKettle(kettle,(previous+power)/2,dt)){
          thermostatOpened=true;
          boiledKettles.push(kettle.id);
        }
      }
      for(const fuse of fuses)peakCurrents[fuse.id]=Math.max(peakCurrents[fuse.id]??0,Math.abs(result.components[fuse.id].current));
      const observed=measure?this.measurements.add(result.components,dt,period):!alternating?result.components:null;
      const overloaded=observed?breakers.filter(c=>c.closed&&Math.abs(observed[c.id].current)>c.value+1e-9):[];
      for(const breaker of overloaded){
        breaker.closed=false;
        breaker.tripped=true;
        trippedBreakers.push(breaker.id);
      }
      if(thermostatOpened||overloaded.length){
        measure=this.syncMeasurements(components,wires,junctions);
        result=solvePrimitiveCircuit(components,wires,junctions,context);
        if(result.status==='invalid')return result;
        if(measure)this.measurements.previous=result.components;
      }
      for(const c of energyStores){
        const r=result.components[c.id];
        if(c.type==='capacitor'){const memory=this.capacitors.get(c.id);memory.voltage=r.voltage-r.current*.05;c.chargeVoltage=memory.voltage;}
        if(c.type==='inductor')this.inductors.set(c.id,r.current);
        if(c.type==='motor'){
          const old=this.motors.get(c.id),rate=40/c.value+.72,target=motorBackEmf(r.voltage,c.value);
          const next=c.stalled?0:old+(target-old)*(1-Math.exp(-rate*dt));this.motors.set(c.id,Math.abs(next)<.001?0:next);
        }
      }
    }
    if(!alternating)result=this.readNetwork(components,wires,junctions);
    return {...result,peakCurrents,trippedBreakers,boiledKettles,...(this.measurements.values?{measurements:this.measurements.values}:{})};
  }
  discharge(id,components){const c=components.find(c=>c.id===id&&c.type==='capacitor');if(c){c.chargeVoltage=0;this.capacitors.set(id,{voltage:0,capacity:c.value});}}
  dischargeMeterPart(meter,part){this.capacitors.delete(`${meter}~meter~${part}`);}
}

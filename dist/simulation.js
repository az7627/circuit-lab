import {solveCircuit,motorBackEmf} from './solver.js?v=2.11.0-beta.1';
import {acFrequency,validAcFrequency} from './models.js?v=2.11.0-beta.1';

/** Runtime memory is separate from drawing history. Merely selecting or moving
 * a part never advances time, recharges a capacitor or restarts a motor. */
export class CircuitSimulation {
  constructor(){this.capacitors=new Map();this.motors=new Map();this.inductors=new Map();this.time=0;}
  reset(){this.capacitors.clear();this.motors.clear();this.inductors.clear();this.time=0;}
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
  read(components,wires,junctions=[]){return solveCircuit(components,wires,junctions,this.context(components,.00001));}
  advance(components,wires,junctions=[],elapsed=.04){
    const duration=Math.min(.1,Math.max(.000001,elapsed));
    const frequencies=components.filter(c=>c.type==='acSource').map(c=>c.frequency??acFrequency.default);
    if(frequencies.some(frequency=>!validAcFrequency(frequency)))return this.read(components,wires,junctions);
    const alternating=frequencies.length>0;
    const fuses=alternating?components.filter(c=>c.type==='fuse'&&!c.blown):[];
    const energyStores=components.filter(c=>c.type==='capacitor'||c.type==='motor'||(alternating&&c.type==='inductor'));
    // Resolve reactive components and fuse peaks across each AC cycle. A
    // purely resistive AC circuit only needs its endpoint sample.
    const maxStep=alternating?1/(64*Math.max(...frequencies)):.01;
    const steps=alternating&&!energyStores.length&&!fuses.length?1:Math.max(1,Math.ceil(duration/maxStep));
    const dt=duration/steps,peakCurrents=Object.create(null);
    if(!alternating)this.inductors.clear();
    let result;
    for(let i=0;i<steps;i++){
      const context=this.context(components,dt);
      context.time+=dt;
      result=solveCircuit(components,wires,junctions,context);if(result.status==='invalid')return result;
      this.time=context.time;
      for(const fuse of fuses)peakCurrents[fuse.id]=Math.max(peakCurrents[fuse.id]??0,Math.abs(result.components[fuse.id].current));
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
    return alternating?{...result,peakCurrents}:this.read(components,wires,junctions);
  }
  discharge(id,components){const c=components.find(c=>c.id===id&&c.type==='capacitor');if(c){c.chargeVoltage=0;this.capacitors.set(id,{voltage:0,capacity:c.value});}}
}

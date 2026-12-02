import {solveGraph,UnionFind} from './circuit-graph.js?v=2.12.0-beta.1';

export const meterKinds = {ammeter:'电流表',voltmeter:'电压表'};
export const isMeter = type => Object.hasOwn(meterKinds,type);
export const meterUnit = type => type==='ammeter'?'A':'V';
export const meterRanges = type => type==='ammeter'?[.6,3]:[3,15];
export const meterBoard = {width:640,height:320};
export const meterPorts = {'+':{x:38,y:160},'-':{x:602,y:160}};
export const meterDesignLimits = {parts:16,wires:48,library:100,minResistance:.000001,maxResistance:1e9,minCurrent:1,maxCurrent:1e6};
export const blankMeterDesign = () => ({type:'voltmeter',parts:[],wires:[]});

export function stockMeterDesign(type,range){
  const ammeter=type==='ammeter';
  const movement={id:'g1',type:'movement',x:ammeter?320:440,y:ammeter?100:160,resistance:100,fullScaleMicroamps:1000};
  const resistor={id:'r1',type:'resistor',x:ammeter?320:200,y:ammeter?230:160,resistance:ammeter?100/(range/.001-1):range/.001-100};
  const links=ammeter?[
    ['+','g1:0'],['g1:1','-'],['+','r1:0'],['r1:1','-']
  ]:[['+','r1:0'],['r1:1','g1:0'],['g1:1','-']];
  return {type,parts:[movement,resistor],wires:links.map(([a,b])=>({a,b}))};
}

export const meterPartPorts = part => part.type==='junction'?[`${part.id}:0`]:[`${part.id}:0`,`${part.id}:1`];
const inRange = (value,min,max) => Number.isFinite(value)&&value>=min&&value<=max;

function normalizeBlueprint(input){
  const limits=meterDesignLimits;
  if(!input||!isMeter(input.type)||!Array.isArray(input.parts)||input.parts.length>limits.parts||
    !Array.isArray(input.wires)||input.wires.length>limits.wires)return null;
  const ids=new Set(),ports=new Set(Object.keys(meterPorts)),parts=[],wires=[];
  for(const part of input.parts){
    if(!part||typeof part.id!=='string'||!/^([grn])\d{1,6}$/.test(part.id)||ids.has(part.id)||
      !['movement','resistor','junction'].includes(part.type)||
      !inRange(part.x,0,meterBoard.width)||!inRange(part.y,0,meterBoard.height))return null;
    const {id,type,x,y,resistance,fullScaleMicroamps}=part;
    if(type!=='junction'&&!inRange(resistance,limits.minResistance,limits.maxResistance))return null;
    if(type==='movement'&&!inRange(fullScaleMicroamps,limits.minCurrent,limits.maxCurrent))return null;
    parts.push({id,type,x,y,...(type==='junction'?{}:{resistance}),...(type==='movement'?{fullScaleMicroamps}:{})});
    ids.add(id);
    for(const port of meterPartPorts(part))ports.add(port);
  }
  const pairs=new Set();
  for(const wire of input.wires){
    if(!wire||!ports.has(wire.a)||!ports.has(wire.b)||wire.a===wire.b)return null;
    const {a,b}=wire,pair=[a,b].sort().join('/');
    if(pairs.has(pair))return null;
    pairs.add(pair);
    wires.push({a,b});
  }
  return {type:input.type,parts,wires};
}

export function analyzeMeterDesign(input){
  const design=normalizeBlueprint(input);
  if(!design)return {error:'请检查表头、电阻与导线参数。'};
  const movements=design.parts.filter(part=>part.type==='movement');
  if(movements.length!==1)return {error:'请添加一个表头 G。'};
  const ports=new Map([...Object.keys(meterPorts),...design.parts.flatMap(meterPartPorts)].map((port,i)=>[port,i]));
  const nets=new UnionFind(ports.size);
  for(const {a,b} of design.wires)nets.join(ports.get(a),ports.get(b));
  const net=port=>nets.find(ports.get(port));
  const positive=net('+'),negative=net('-');
  if(positive===negative)return {error:'正负接线柱被导线短接，请检查接线。'};
  const edges=design.parts.filter(part=>part.type!=='junction').map(part=>{
    const [a,b]=meterPartPorts(part).map(net);
    return {a,b,weight:1/part.resistance};
  });
  const movement=movements[0],[a,b]=meterPartPorts(movement).map(net);
  const injection=new Array(ports.size).fill(0);
  injection[positive]=1;
  injection[negative]=-1;
  // A 1 A test current gives both the input resistance and the fraction through G.
  try{
    const {potential,connected}=solveGraph(ports.size,edges,injection);
    if(connected.find(positive)!==connected.find(negative))return {error:'请在正负接线柱之间接通内部电路。'};
    const resistance=potential[positive]-potential[negative];
    const fraction=(potential[a]-potential[b])/movement.resistance;
    if(fraction< -1e-12)return {error:'表头极性接反，请交换 G 的正负端接线。'};
    if(fraction<=1e-12)return {error:'表头无可测电流，请检查 G 是否断开或被旁路。'};
    const fullScaleAmps=movement.fullScaleMicroamps*1e-6;
    const range=(fullScaleAmps/fraction)*(design.type==='ammeter'?1:resistance);
    if(!(Number.isFinite(range)&&range>0&&Number.isFinite(resistance)&&resistance>0))throw new Error('invalid meter');
    return {design,resistance,range,coilAmpsPerVolt:fraction/resistance};
  }catch{return {error:'电阻组合无法稳定求解，请调整阻值。'};}
}

// Placed meters own their blueprint. Cache only these immutable saved designs.
const specifications=new WeakMap();
export function meterSpecification(template){
  if(!template||typeof template!=='object')return null;
  if(!specifications.has(template)){
    const result=analyzeMeterDesign(template);
    specifications.set(template,result.error?null:result);
  }
  return specifications.get(template);
}

export function normalizeMeterTemplate(input){
  if(typeof input?.id!=='string'||!/^meter_[a-z0-9_-]{1,64}$/i.test(input.id)||typeof input.name!=='string')return null;
  const name=input.name.trim(),spec=meterSpecification(input);
  if(!name||name.length>60||!spec)return null;
  const template={id:input.id,name,...spec.design};
  specifications.set(template,spec);
  return template;
}

export function normalizeMeterLibrary(input=[]){
  if(!Array.isArray(input)||input.length>meterDesignLimits.library)return null;
  const ids=new Set(),library=[];
  for(const item of input){
    const template=normalizeMeterTemplate(item);
    if(!template||ids.has(template.id))return null;
    ids.add(template.id);
    library.push(template);
  }
  return library;
}

export function formatMeterNumber(value){return String(Number(value.toPrecision(5)));}

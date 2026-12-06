import {solveGraph,UnionFind} from './circuit-graph.js?v=2.12.1-beta.1';
import {normalizeMeterFace} from './meter-face.js?v=2.12.1-beta.1';
import {component,definitions,validSwitchThrows,validSwitchPosition} from './models.js?v=2.12.1-beta.1';
import {componentTerminalIndices,socketConnections,usesPluggedTerminal} from './terminals.js?v=2.12.1-beta.1';
import {KETTLE_MODEL} from './thermal.js?v=2.12.1-beta.1';
import {dynamicMeterFields,meterControlOption,meterControlOptions,meterScaleParameterValue,physicalPartType} from './meter-controls.js?v=2.12.1-beta.1';
import {normalizeMeterSymbol} from './meter-symbol.js?v=2.12.1-beta.1';

export const meterKinds = {ammeter:'电流表',voltmeter:'电压表'};
export const isMeter = type => Object.hasOwn(meterKinds,type);
export const meterUnit = type => type==='ammeter'?'A':'V';
export const meterRanges = type => type==='ammeter'?[.6,3]:[3,15];
const basePosts=[{id:'+',label:'+',x:38,y:160},{id:'-',label:'−',x:602,y:160}];
export const meterPosts = design => design?.posts??basePosts;
export const meterPartTypes={movement:'表头 G',...Object.fromEntries(Object.entries(definitions).map(([key,value])=>[key,value.name])),selector:'双掷开关',junction:'接线点'};
export const meterPartPrefixes={movement:'g',resistor:'r',rheostat:'t',switch:'s',selector:'d',rangeSwitch:'o',junction:'n'};
export const meterPartLabel=({type,id,name})=>name||`${type==='movement'?'G':definitions[physicalPartType(type)]?.prefix??'N'}${id.slice(1)}`;
export const meterDesignLimits = {parts:60,wires:240,posts:16,library:100,minResistance:.000001,maxResistance:1e9,minCurrent:1,maxCurrent:1e6};
export const blankMeterDesign = () => ({type:'voltmeter',parts:[],wires:[],posts:[]});
export const basicMeterPart=type=>Object.hasOwn(meterPartPrefixes,type);
export const commonMeterPost=design=>meterPosts(design).findIndex(post=>post.common??(post.id==='-'));

export function meterPartComponent(part){
  const type=physicalPartType(part.type);
  return {...component(part.id,type,part.x,part.y,part.resistance,part.angle??0),
    ...(part.type==='movement'?{fullScaleMicroamps:part.fullScaleMicroamps}:{}),
    ...(part.type==='switch'?{closed:part.closed}:{}),...(part.type==='selector'?{position:part.position}:{}),
    ...(part.type==='rangeSwitch'?{throws:part.throws,position:part.position}:{}),
    ...(part.type==='rheostat'?{slider:part.slider}:{}),...part.settings};
}
export function partSettings(part,c){
  const keys=new Set(['closed',...meterControlOptions(part).filter(control=>control.kind!=='action').map(control=>control.key),...(dynamicMeterFields[physicalPartType(part.type)]??[])]);
  return Object.fromEntries([...keys].filter(key=>c[key]!==undefined).map(key=>[key,c[key]]));
}
function settingsAreValid(part,values){
  if(!values||typeof values!=='object'||Array.isArray(values))return false;
  const defaults=meterPartComponent(part),keys=partSettings(part,defaults);
  for(const [key,value] of Object.entries(values)){
    if(!Object.hasOwn(keys,key))return false;
    const option=meterControlOption(part,key);
    if(option?.valid){if(!option.valid(value))return false;}
    else if(option?.kind==='choice'){if(value!==null&&(typeof value!=='string'||!/^[a-z]\d{1,6}$/.test(value)))return false;}
    else if(['closed','tripped','blown','boiled'].includes(key)){if(typeof value!=='boolean')return false;}
    else if(!Number.isFinite(value)||key==='temperature'&&(value<KETTLE_MODEL.roomTemperature||value>KETTLE_MODEL.boilingTemperature)||key==='heatingJoules'&&value<0)return false;
  }
  const c={...defaults,...values};
  return !(c.type==='breaker'&&c.closed&&c.tripped)&&!(c.type==='householdKettle'&&c.heaterOn&&c.boiled);
}

export function stockMeterDesign(type,range){
  const ammeter=type==='ammeter';
  const movement={id:'g1',type:'movement',x:ammeter?320:440,y:ammeter?100:160,resistance:100,fullScaleMicroamps:1000};
  const resistor={id:'r1',type:'resistor',x:ammeter?320:200,y:ammeter?230:160,resistance:ammeter?100/(range/.001-1):range/.001-100};
  const links=ammeter?[
    ['+','g1:0'],['g1:1','-'],['+','r1:0'],['r1:1','-']
  ]:[['+','r1:0'],['r1:1','g1:0'],['g1:1','-']];
  return {type,parts:[movement,resistor],wires:links.map(([a,b])=>({a,b}))};
}

export function dualRangeMeterDesign(type){
  const [low,high]=meterRanges(type),design=stockMeterDesign(type,low),[movement,resistor]=design.parts;
  design.posts=meterPosts(design).map(post=>({...post,label:post.id==='+'?String(high):post.label}));
  design.posts.push({id:'p2',label:String(low),x:38,y:68});
  if(type==='voltmeter'){
    Object.assign(movement,{x:470,y:160});Object.assign(resistor,{x:325,y:160});
    design.parts.push({id:'r2',type:'resistor',x:170,y:160,resistance:(high-low)/.001});
    design.wires=[['+','r2:0'],['r2:1','r1:0'],['p2','r1:0'],['r1:1','g1:0'],['g1:1','-']];
  }else{
    const near=(movement.resistance+resistor.resistance)*.001/high;
    Object.assign(resistor,{x:240,resistance:resistor.resistance-near});
    design.parts.push({id:'r2',type:'resistor',x:420,y:230,resistance:near});
    design.wires=[['p2','g1:0'],['g1:1','-'],['p2','r1:0'],['r1:1','r2:0'],['+','r2:0'],['r2:1','-']];
  }
  design.wires=design.wires.map(([a,b])=>({a,b}));
  return design;
}

export function meterPartPorts(part){
  return (part.type==='junction'?[0]:componentTerminalIndices(meterPartComponent(part))).map(i=>`${part.id}:${i}`);
}
const inRange = (value,min,max) => Number.isFinite(value)&&value>=min&&value<=max;
const atCanvas = ({x,y}) => Number.isFinite(x)&&Number.isFinite(y);
function normalizedPose(pose){
  if(!pose||!atCanvas(pose)||(pose.angle!==undefined&&![0,90,180,270].includes(pose.angle)))return null;
  const {x,y,angle}=pose;
  return {x,y,...(angle?{angle}:{})};
}
const validTrace=points=>Array.isArray(points)&&points.length<=2048&&points.every(point=>point&&atCanvas(point));

function normalizeBlueprint(input){
  const limits=meterDesignLimits;
  if(!input||!isMeter(input.type)||!Array.isArray(input.parts)||input.parts.length>limits.parts||
    !Array.isArray(input.wires)||input.wires.length>limits.wires)return null;
  const ids=new Set(),ports=new Set(),parts=[],wires=[],posts=[];
  if(input.posts!==undefined){
    if(!Array.isArray(input.posts)||input.posts.length>limits.posts)return null;
    for(const post of input.posts){
      if(!post||typeof post.id!=='string'||!/^([+-]|p\d{1,4})$/.test(post.id)||ports.has(post.id)||
        typeof post.label!=='string'||!post.label.trim()||post.label.length>16||!atCanvas(post)||
        (post.mode!==undefined&&!isMeter(post.mode))||(post.common!==undefined&&typeof post.common!=='boolean'))return null;
      const {id,label,x,y,mode,angle,common}=post;
      if(angle!==undefined&&![0,90,180,270].includes(angle))return null;
      const schematic=post.schematic===undefined?undefined:normalizedPose(post.schematic);
      if(schematic===null)return null;
      posts.push({id,label:label.trim(),x,y,...(mode?{mode}:{}),...(angle?{angle}:{}),...(common!==undefined?{common}:{}),...(schematic?{schematic}:{})});ports.add(id);
    }
    if(posts.filter(post=>post.common??(post.id==='-')).length>1)return null;
  }else for(const {id} of basePosts)ports.add(id);
  for(const part of input.parts){
    if(!part||typeof part.id!=='string'||!/^[a-z]\d{1,6}$/.test(part.id)||ids.has(part.id)||
      !Object.hasOwn(meterPartTypes,part.type)||!atCanvas(part))return null;
    const {id,type,x,y,resistance,fullScaleMicroamps,angle,name,closed,slider,position,throws}=part;
    const resistive=['resistor','movement','rheostat'].includes(type);
    if(resistive&&!inRange(resistance,limits.minResistance,limits.maxResistance))return null;
    if(type==='movement'&&!inRange(fullScaleMicroamps,limits.minCurrent,limits.maxCurrent))return null;
    if((angle!==undefined&&![0,90,180,270].includes(angle))||
      (name!==undefined&&(typeof name!=='string'||name.length>16))||
      (type==='switch'&&typeof closed!=='boolean')||(type==='selector'&&![1,2].includes(position))||
      (type==='rangeSwitch'&&(!validSwitchThrows(throws)||!validSwitchPosition(position,throws)))||
      (type==='rheostat'&&!inRange(slider,0,1)))return null;
    const schematic=part.schematic===undefined?undefined:normalizedPose(part.schematic);
    if(schematic===null)return null;
    const normalized={id,type,x,y,...(angle?{angle}:{}),...(schematic?{schematic}:{}),...(name?.trim()?{name:name.trim()}:{}),...(resistive?{resistance}:{}),
      ...(type==='movement'?{fullScaleMicroamps}:{}),...(type==='switch'?{closed}:{}),
      ...(type==='selector'?{position}:{}),...(type==='rangeSwitch'?{position,throws}:{}),...(type==='rheostat'?{slider}:{})};
    if(!basicMeterPart(type)){
      if(!settingsAreValid(normalized,part.settings??{}))return null;
      normalized.settings=partSettings(normalized,{...meterPartComponent(normalized),...part.settings});
    }
    parts.push(normalized);
    ids.add(id);
    for(const port of meterPartPorts(normalized))ports.add(port);
  }
  const pairs=new Set();
  for(const wire of input.wires){
    if(!wire||!ports.has(wire.a)||!ports.has(wire.b)||wire.a===wire.b)return null;
    const {a,b,physicalVia,via}=wire,pair=[a,b].sort().join('/');
    if(pairs.has(pair))return null;
    if(physicalVia!==undefined&&!validTrace(physicalVia)||via!==undefined&&!validTrace(via))return null;
    pairs.add(pair);
    wires.push({a,b,...(physicalVia?{physicalVia:physicalVia.map(({x,y})=>({x,y}))}:{}),...(via?{via:via.map(({x,y})=>({x,y}))}:{})});
  }
  const appearance=input.appearance;
  if(appearance!==undefined&&(!appearance||typeof appearance.color!=='string'||!/^#[\da-f]{6}$/i.test(appearance.color)||
    ![10,20,30,50].includes(appearance.divisions)||typeof appearance.label!=='string'||appearance.label.length>8))return null;
  const plugs=socketConnections(parts.filter(part=>part.type!=='junction').map(meterPartComponent));
  if(!plugs||wires.some(wire=>usesPluggedTerminal(wire,plugs.plugged)))return null;
  const face=input.face===undefined?undefined:normalizeMeterFace(input.face,input.posts?posts:basePosts,parts);
  if(face===null)return null;
  const symbol=input.symbol===undefined?undefined:normalizeMeterSymbol(input.symbol,input.posts?posts:basePosts,parts);
  if(symbol===null)return null;
  return {type:input.type,parts,wires,...(input.posts?{posts}:{}),...(appearance?{appearance:{color:appearance.color,divisions:appearance.divisions,label:appearance.label.trim()}}:{}),...(face?{face}:{}),...(symbol?{symbol}:{})};
}

export function analyzeMeterDesign(input,{allowInactive=false}={}){
  const design=normalizeBlueprint(input);
  if(!design)return {error:'请检查表头、电阻与导线参数。'};
  const movements=design.parts.filter(part=>part.type==='movement');
  if(!movements.length)return {error:'请添加至少一个表头 G。'};
  const posts=meterPosts(design),common=commonMeterPost(design),linear=design.parts.every(part=>basicMeterPart(part.type));
  const general=movements.length!==1||!linear||posts.length<2||common<0||posts[0]?.id!=='+'||posts[1]?.id!=='-';
  const uncalibrated=()=>({design,type:design.type,range:movements[0].fullScaleMicroamps*1e-6,ranges:posts.map((_,i)=>i===common?null:{error:'表头按满偏电流显示'}),uncalibrated:true});
  if(common<0||posts.length<2||!linear)return uncalibrated();
  const ports=new Map([...posts.map(post=>post.id),...design.parts.flatMap(meterPartPorts)].map((port,i)=>[port,i]));
  const nets=new UnionFind(ports.size);
  for(const {a,b} of design.wires)nets.join(ports.get(a),ports.get(b));
  for(const part of design.parts){
    const [a,b,c]=meterPartPorts(part).map(key=>ports.get(key));
    if(part.type==='switch'&&part.closed)nets.join(a,b);
    if(['selector','rangeSwitch'].includes(part.type))nets.join(a,ports.get(`${part.id}:${part.position}`));
    if(part.type==='rheostat'&&part.slider===0)nets.join(a,b);
    if(part.type==='rheostat'&&part.slider===1)nets.join(b,c);
  }
  const net=port=>nets.find(ports.get(port));
  const boundary=posts.map(post=>net(post.id));
  if(new Set(boundary).size!==boundary.length)return (general||allowInactive)?uncalibrated():{error:'有接线柱被直接短接，请检查内部接线。'};
  const edges=design.parts.flatMap(part=>{
    const [a,b,c]=meterPartPorts(part).map(net);
    if(['resistor','movement'].includes(part.type))return [{a,b,weight:1/part.resistance}];
    if(part.type==='rheostat')return [[a,b,part.slider],[b,c,1-part.slider]].filter(([a,b,fraction])=>a!==b&&fraction>0)
      .map(([a,b,fraction])=>({a,b,weight:1/(part.resistance*fraction)}));
    return [];
  });
  const movement=movements[0],[a,b]=meterPartPorts(movement).map(net);
  try{
    // Reduce the internal resistor network to conductances between the external posts.
    const indices=new Map(boundary.map((node,i)=>[node,i]));
    const grounded=node=>indices.has(node)?0:node+1;
    const graph=edges.map(({a,b,weight})=>({a:grounded(a),b:grounded(b),weight}));
    const tests=boundary.map(source=>{
      const injection=new Array(ports.size+1).fill(0);
      for(const {a,b,weight} of edges){
        if(a===source)injection[grounded(b)]+=weight;
        if(b===source)injection[grounded(a)]+=weight;
      }
      const {potential}=solveGraph(ports.size+1,graph,injection);
      const v=node=>indices.has(node)?Number(node===source):potential[node+1];
      const currents=new Array(posts.length).fill(0);
      for(const {a,b,weight} of edges){
        const current=(v(a)-v(b))*weight;
        if(indices.has(a))currents[indices.get(a)]+=current;
        if(indices.has(b))currents[indices.get(b)]-=current;
      }
      return {currents,coil:(v(a)-v(b))/movement.resistance};
    });
    const conductances=[];
    for(let i=0;i<posts.length;i++)for(let j=i+1;j<posts.length;j++){
      const weight=-(tests[i].currents[j]+tests[j].currents[i])/2;
      if(weight>0)conductances.push({a:i,b:j,weight});
    }
    const transfer=tests.map(test=>test.coil);
    const ranges=posts.map((post,index)=>{
      if(index===common)return null;
      const injection=new Array(posts.length).fill(0);
      injection[index]=1;injection[common]=-1;
      const {potential,connected}=solveGraph(posts.length,conductances,injection);
      if(connected.find(index)!==connected.find(common))return {error:'请在量程接线柱和公共端之间接通内部电路。'};
      const resistance=potential[index]-potential[common];
      const fraction=potential.reduce((sum,value,i)=>connected.find(i)===connected.find(common)?sum+(value-potential[common])*transfer[i]:sum,0);
      if(fraction< -1e-12)return {error:'表头极性接反，请交换 G 的正负端接线。'};
      if(fraction<=1e-12)return {error:'表头无可测电流，请检查 G 是否断开或被旁路。'};
      const type=post.mode??design.type,fullScaleAmps=movement.fullScaleMicroamps*1e-6;
      const range=(fullScaleAmps/fraction)*(type==='ammeter'?1:resistance);
      if(!(Number.isFinite(range)&&range>0&&Number.isFinite(resistance)&&resistance>0))throw new Error('invalid meter');
      return {type,range,resistance,coilAmpsPerVolt:fraction/resistance};
    });
    const primary=ranges.find(range=>range&&!range.error);
    if(!primary)return general||allowInactive?{...uncalibrated(),ranges}:{error:ranges.find(range=>range?.error)?.error,ranges};
    return {design,ranges,...primary};
  }catch{return general||allowInactive?uncalibrated():{error:'电阻组合无法稳定求解，请调整阻值。'};}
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

export function meterRuntimeFields(c,part){
  const value=c.meterRuntime?.[part.id];
  if(value===undefined)return {};
  if(value&&typeof value==='object')return value;
  return {[meterControlOption(part)?.key]:value};
}

export function meterParameterValue(c,target,field){
  const part=c.meterDesign.parts.find(item=>item.id===target);
  return part?meterScaleParameterValue({...meterPartComponent(part),...meterRuntimeFields(c,part)},field):NaN;
}

export function meterScaleValues(c,variables=[]){
  return Object.fromEntries(variables.map(({name,target,field})=>[name,meterParameterValue(c,target,field)]));
}

export function meterControlPart(c,id,field){
  const part=c.meterDesign?.parts.find(part=>part.id===id),control=meterControlOption(part,field);
  if(!control)return null;
  const projected={...meterPartComponent(part),...meterRuntimeFields(c,part)};
  return {...projected,part,control,name:meterPartLabel(part)};
}

function runtimeDesign(c){
  return {...c.meterDesign,parts:c.meterDesign.parts.map(part=>{
    const values=meterRuntimeFields(c,part);
    if(part.type==='junction'||!Object.keys(values).length)return part;
    if(!basicMeterPart(part.type))return {...part,settings:{...part.settings,...values}};
    const {value, ...fields}=values;
    return {...part,...fields,...(value!==undefined?{resistance:value}:{})};
  })};
}
const runtimeSpecifications=new WeakMap();
export function placedMeterSpecification(c){
  const base=meterSpecification(c.meterDesign);
  if(!c.meterRuntime||!base)return base;
  if(!runtimeSpecifications.has(c.meterRuntime))runtimeSpecifications.set(c.meterRuntime,analyzeMeterDesign(runtimeDesign(c),{allowInactive:true}));
  const result=runtimeSpecifications.get(c.meterRuntime);
  return result.error?null:result;
}

export function normalizeMeterRuntime(c,values){
  if(!values||typeof values!=='object'||Array.isArray(values)||!c.meterDesign)return null;
  const {face,symbol}=c.meterDesign;
  const controls=[...(face?.items??[]),...(symbol?.items??[])].filter(item=>item.kind==='control');
  const result={};
  for(const [id,value] of Object.entries(values)){
    const part=c.meterDesign.parts.find(item=>item.id===id&&item.type!=='junction');
    if(!part)return null;
    const patch=meterRuntimeFields({...c,meterRuntime:values},part);
    if(!settingsAreValid(part,patch))return null;
    for(const key of Object.keys(patch)){
      const base=meterControlOption(part,key),dynamic=dynamicMeterFields[physicalPartType(part.type)]?.includes(key);
      const sourceAction=key==='energyKWh'?'resetEnergy':key==='chargeVoltage'?'discharge':key==='blown'?'replaceFuse':key==='temperature'||key==='heatingJoules'||key==='boiled'?'refill':key==='tripped'?'closed':null;
      if(!dynamic&&(!base||!controls.some(item=>item.target===id&&meterControlOption(part,item.field)?.key===(sourceAction??key))))return null;
    }
    result[id]=value;
  }
  return placedMeterSpecification({...c,meterRuntime:result})?result:null;
}

export function customMeterInput(c,wires){
  const base=meterSpecification(c.meterDesign),spec=placedMeterSpecification(c)??base,connected=new Set(),indices=componentTerminalIndices(c);
  const shared=commonMeterPost(c.meterDesign),common=indices.includes(shared)?shared:-1;
  const prefix=`${c.id}:`;
  for(const {a,b} of wires){
    if(a.startsWith(prefix))connected.add(Number(a.slice(prefix.length)));
    if(b.startsWith(prefix))connected.add(Number(b.slice(prefix.length)));
  }
  const used=indices.filter(i=>i!==common&&connected.has(i));
  const available=common<0?-1:spec.ranges.findIndex((range,i)=>indices.includes(i)&&range?.range);
  const fallback=common<0?-1:base.ranges.findIndex((range,i)=>indices.includes(i)&&range?.range);
  const positive=used[0]??(available<0?fallback:available),calibration=spec.ranges[positive];
  const measured=common<0?null:calibration?.range?calibration:base.ranges[positive]?.range?base.ranges[positive]:base.ranges[fallback];
  const movement=c.meterDesign.parts.find(part=>part.type==='movement');
  return {...(measured??{type:'ammeter',range:meterRuntimeFields(c,movement).fullScaleMicroamps??movement.fullScaleMicroamps}),positive,common,
    uncalibrated:!measured,conflict:used.length>1&&fallback>=0&&c.meterDesign.parts.filter(part=>part.type==='movement').length===1,
    error:calibration?.error,connected:used.length>0&&connected.has(common),
    wiredPosts:new Set(indices.filter(i=>connected.has(i)).map(i=>meterPosts(c.meterDesign)[i].id))};
}

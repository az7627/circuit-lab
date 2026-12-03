import {customMeterInput,meterPartComponent,meterPosts,meterRuntimeFields,meterSpecification} from './meter-design.js?v=2.12.0-beta.6';
import {dynamicMeterFields} from './meter-controls.js?v=2.12.0-beta.6';
import {componentTerminalIndices,socketFields} from './terminals.js?v=2.12.0-beta.6';

export function expandMeterNetwork(components,wires,junctions){
  if(!Array.isArray(components)||!Array.isArray(wires)||!Array.isArray(junctions))return null;
  if(!components.some(c=>c?.meterDesign!==undefined))return {components,wires,junctions,meters:[]};
  const meters=[],parts=[],nodes=[...junctions],internalWires=[],postEndpoints=new Map();
  if(new Set(components.map(c=>c?.id)).size!==components.length)return null;
  for(const c of components){
    if(c?.meterDesign===undefined){parts.push(c);continue;}
    const model=meterSpecification(c.meterDesign);
    if(!c.id||!model||model.design.type!==c.type)return null;
    const prefix=`${c.id}~meter~`,terminalNames=new Map(),owned=new Map();
    const exposed=new Set(componentTerminalIndices(c));
    const posts=meterPosts(model.design).map((post,index)=>{
      const external=`${prefix}external${index}`,internal=`${prefix}post${index}`,link=`${prefix}current${index}`;
      nodes.push({id:internal});
      terminalNames.set(post.id,`${internal}:0`);
      if(!exposed.has(index))return null;
      nodes.push({id:external});
      postEndpoints.set(`${c.id}:${index}`,`${external}:0`);
      internalWires.push({id:link,a:`${external}:0`,b:`${internal}:0`});
      return {terminal:`${external}:0`,link};
    });
    for(const part of model.design.parts){
      const id=prefix+part.id;
      if(part.type==='junction'){nodes.push({id});continue;}
      const projected={...meterPartComponent(part),...meterRuntimeFields(c,part),id};
      if(projected.type==='socket')for(const key of Object.values(socketFields))if(projected[key])projected[key]=prefix+projected[key];
      parts.push(projected);owned.set(part.id,projected);
    }
    const endpoint=key=>terminalNames.get(key)??prefix+key;
    internalWires.push(...model.design.wires.map(({a,b},i)=>({id:`${prefix}w${i}`,a:endpoint(a),b:endpoint(b)})));
    meters.push({c,posts,owned,model});
  }
  const externalWires=wires.map(wire=>wire&&({...wire,a:postEndpoints.get(wire.a)??wire.a,b:postEndpoints.get(wire.b)??wire.b}));
  return {components:parts,wires:[...externalWires,...internalWires],junctions:nodes,meters,original:{components,wires,junctions}};
}

export function saveMeterDynamics(network){
  for(const {c,owned,model} of network.meters){
    for(const part of model.design.parts){
      const projected=owned.get(part.id),keys=dynamicMeterFields[projected?.type];
      if(!keys)continue;
      const base=meterPartComponent(part),fields=meterRuntimeFields(c,part),next={...fields};
      let changed=false;
      for(const key of keys){
        const value=projected[key];
        if(value===(fields[key]??base[key]))continue;
        changed=true;
        if(value===base[key])delete next[key];
        else next[key]=value;
      }
      if(changed){
        const runtime={...c.meterRuntime};
        if(Object.keys(next).length)runtime[part.id]=next;else delete runtime[part.id];
        if(Object.keys(runtime).length)c.meterRuntime=runtime;else delete c.meterRuntime;
      }
    }
  }
}

export function foldMeterNetwork(result,network){
  if(!network.meters.length)return result;
  const original=network.original,components=Object.create(null),nodes=Object.create(null),wires=Object.create(null);
  const publicIds=new Set(original.components.map(c=>c?.id));
  for(const [id,reading] of Object.entries(result.components))if(publicIds.has(id))components[id]=reading;
  for(const wire of original.wires)if(wire?.id)wires[wire.id]=result.wires[wire.id]??0;
  const hiddenTerminals=new Set(Object.keys(result.nodes).filter(key=>network.meters.some(({c})=>key.startsWith(`${c.id}~meter~`))));
  for(const [key,value] of Object.entries(result.nodes))if(!hiddenTerminals.has(key))nodes[key]=value;
  for(const {c,posts,owned,model} of network.meters){
    const {positive,common}=customMeterInput(c,original.wires.filter(Boolean));
    const currents=posts.map(post=>post?(result.wires[post.link]??0):0),potentials=posts.map(post=>post?(result.nodes[post.terminal]??0):0);
    posts.forEach((post,i)=>{if(post)nodes[`${c.id}:${i}`]=potentials[i];});
    const coils=Object.create(null),internal=Object.create(null);
    for(const part of model.design.parts){
      const projected=owned.get(part.id),reading=projected&&result.components[projected.id];
      if(!reading)continue;
      internal[part.id]=reading;
      if(part.type==='movement')coils[part.id]={current:reading.current,fullScaleMicroamps:projected.fullScaleMicroamps,alternating:reading.alternating};
    }
    const first=coils[model.design.parts.find(part=>part.type==='movement')?.id];
    const power=potentials.reduce((sum,value,i)=>value===0?sum:sum+value*currents[i],0);
    components[c.id]={voltage:(potentials[positive]??0)-(potentials[common]??0),current:currents[positive]??0,
      power:Number.isNaN(power)?null:power,coilCurrent:first?.current??0,coils,internal,
      ...(Object.values(coils).some(coil=>coil.alternating)?{alternating:true}:{})};
  }
  return {...result,components,nodes,wires,
    ...(result.trippedBreakers?{trippedBreakers:result.trippedBreakers.filter(id=>publicIds.has(id))}:{}),
    ...(result.boiledKettles?{boiledKettles:result.boiledKettles.filter(id=>publicIds.has(id))}:{})};
}

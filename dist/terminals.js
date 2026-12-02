import {isHouseholdLoad} from './models.js?v=2.12.0-beta.3';

export const terminalIndices=type=>type==='ground'?[0]:type==='energyMeter'?[0,1,2,3]:
  ['spdt','ammeter','voltmeter','rheostat','socket','householdKettle'].includes(type)?[0,1,2]:[0,1];
export function componentTerminalIndices(c){
  if(c.surfaceItem)return [];
  if(!c.meterDesign)return terminalIndices(c.type);
  const posts=c.meterDesign.posts??[{id:'+'},{id:'-'}],mapped=c.meterDesign.face?.items.filter(item=>item.kind==='jack').map(item=>item.target);
  return posts.flatMap((post,i)=>!mapped||mapped.includes(post.id)?[i]:[]);
}
export const contactIndex=component=>component.type==='spdt'?component.position:1;

export const appliancePlugPins=type=>isHouseholdLoad(type)?terminalIndices(type).length:0;
export const socketFields={2:'pluggedTwo',3:'pluggedThree'};
export const socketPins=[2,3];
export const socketCurrentId=(id,pins)=>`${id}~plug${pins}`;

export function socketConnections(components){
  const appliances=new Map(components.filter(c=>isHouseholdLoad(c.type)).map(c=>[c.id,c]));
  const connections=[],plugged=new Set();
  for(const socket of components){
    if(socket.type!=='socket')continue;
    const legacy=socket.pluggedAppliance===undefined?socket.pluggedKettle:socket.pluggedAppliance;
    const useLegacy=socket.pluggedTwo===undefined&&socket.pluggedThree===undefined&&legacy!=null;
    const legacyPins=useLegacy?appliancePlugPins(appliances.get(legacy)?.type):0;
    if(useLegacy&&!legacyPins)return null;
    for(const pins of socketPins){
      const id=useLegacy?(pins===legacyPins?legacy:null):socket[socketFields[pins]];
      if(id==null)continue;
      const appliance=appliances.get(id);
      if(!appliance||appliancePlugPins(appliance.type)!==pins||plugged.has(id))return null;
      connections.push({socket,appliance,pins});
      plugged.add(id);
    }
  }
  return {connections,plugged};
}

export function usesPluggedTerminal(wire,plugged){
  return plugged.size>0&&(plugged.has(wire.a.split(':')[0])||plugged.has(wire.b.split(':')[0]));
}

import {isHouseholdLoad} from './models.js?v=2.11.0-beta.4';

export const terminalIndices=type=>type==='ground'?[0]:type==='energyMeter'?[0,1,2,3]:
  ['spdt','ammeter','voltmeter','rheostat','socket','householdKettle'].includes(type)?[0,1,2]:[0,1];
export const contactIndex=component=>component.type==='spdt'?component.position:1;

export const socketAppliance=socket=>socket.pluggedAppliance===undefined?socket.pluggedKettle??null:socket.pluggedAppliance;

export function socketConnections(components){
  const appliances=new Map(components.filter(c=>isHouseholdLoad(c.type)).map(c=>[c.id,c]));
  const sockets=new Map(),plugged=new Set();
  for(const socket of components){
    if(socket.type!=='socket')continue;
    const id=socketAppliance(socket);
    if(id==null)continue;
    if(!appliances.has(id)||plugged.has(id))return null;
    sockets.set(socket.id,appliances.get(id));
    plugged.add(id);
  }
  return {sockets,plugged};
}

export function usesPluggedTerminal(wire,plugged){
  return plugged.size>0&&(plugged.has(wire.a.split(':')[0])||plugged.has(wire.b.split(':')[0]));
}

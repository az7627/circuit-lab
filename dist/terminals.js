export const terminalIndices=type=>type==='ground'?[0]:type==='energyMeter'?[0,1,2,3]:
  ['spdt','ammeter','voltmeter','rheostat','socket','householdKettle'].includes(type)?[0,1,2]:[0,1];
export const contactIndex=component=>component.type==='spdt'?component.position:1;

export function socketConnections(components){
  const kettles=new Set(components.filter(c=>c.type==='householdKettle').map(c=>c.id));
  const sockets=new Map(),plugged=new Set();
  for(const {id,type,pluggedKettle} of components){
    if(type!=='socket'||pluggedKettle==null)continue;
    if(!kettles.has(pluggedKettle)||plugged.has(pluggedKettle))return null;
    sockets.set(id,pluggedKettle);
    plugged.add(pluggedKettle);
  }
  return {sockets,plugged};
}

export function usesPluggedTerminal(wire,plugged){
  return plugged.size>0&&(plugged.has(wire.a.split(':')[0])||plugged.has(wire.b.split(':')[0]));
}

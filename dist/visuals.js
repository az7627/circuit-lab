/** Symbol geometry and bounded display helpers, independent of selection state. */
import {isVoltageSource,rangeSwitchThrows} from './models.js?v=2.12.1-beta.1';
import {componentTerminalIndices} from './terminals.js?v=2.12.1-beta.1';
import {commonMeterPost,meterPosts} from './meter-design.js?v=2.12.1-beta.1';
import {faceGeometry} from './meter-face.js?v=2.12.1-beta.1';
import {meterSymbolGeometry,symbolItemExtents} from './meter-symbol.js?v=2.12.1-beta.1';
export const schematicGrid=10;
const gridCoordinate=value=>Math.round(value/schematicGrid)*schematicGrid||0;
export const schematicPoint=({x,y})=>({x:gridCoordinate(x),y:gridCoordinate(y)});
export const schematicPose=c=>c.symbolItem?c:{...c,...schematicPoint(c)};
export function terminalOffset(type,index,mode='schematic') {
  const physical=mode==='physical';
  if(type==='energyMeter')return {x:index%2===0?-54:54,y:(index<2?-1:1)*(physical?22:20)};
  if(type==='socket')return index===2?{x:0,y:-54}:{x:index===0?54:-54,y:physical?13:10};
  if(type==='ground')return {x:0,y:-38};
  if(type==='householdKettle'&&index===2)return {x:0,y:-50};
  if(isVoltageSource(type))return {x:index===0?54:-54,y:0};
  if(type==='ammeter'||type==='voltmeter')return mode==='physical'?{x:index===1?-32:index===2?0:32,y:34}:{x:index===1?-54:54,y:0};
  if(type==='spdt')return index===0?{x:-54,y:0}:{x:54,y:(index===1?-1:1)*(physical?24:20)};
  if(type==='rangeSwitch')return rangeSwitchTerminal(rangeSwitchThrows.default,index,mode);
  if(type==='rheostat')return index===1?{x:0,y:-54}:{x:index===0?-54:54,y:physical?18:20};
  if(type==='bell')return {x:(index===0?-1:1)*(physical?14:10),y:54};
  return {x:index===0?-54:54,y:0};
}
export function terminalDrawingOffset(c,index,mode='schematic'){
  return c.meterPost&&mode==='schematic'?{x:0,y:0}:c.meterDesign?customMeterOffset(c,index,mode):c.type==='rangeSwitch'?rangeSwitchTerminal(c.throws,index,mode):terminalOffset(c.type,index,mode);
}
function gridTerminal({x,y,dx,dy}){
  const horizontal=dx??(Math.abs(x)>=Math.abs(y)?Math.sign(x):0);
  const vertical=dy??(!horizontal?Math.sign(y):0);
  const outward=(value,direction)=>direction?direction*Math.ceil(value*direction/schematicGrid)*schematicGrid:gridCoordinate(value);
  return {x:outward(x,horizontal)||0,y:outward(y,vertical)||0};
}
export function schematicTerminalOffset(c,index){
  if(!c.meterDesign?.symbol?.items)return gridTerminal(terminalDrawingOffset(c,index));
  const geometry=meterSymbolLayout(c),occupied=new Set();
  const key=({x,y})=>`${x},${y}`;
  for(const port of componentTerminalIndices(c)){
    const raw=geometry.pins.get(port)??additionalMeterPost(c,port,'schematic',geometry.extents);
    const snapped=gridTerminal(raw),axis=raw.dx?'y':'x',origin=snapped[axis];
    // Keep closely drawn posts independently selectable after snapping.
    for(let step=1;occupied.has(key(snapped));step++){
      snapped[axis]=origin+Math.ceil(step/2)*schematicGrid*(step%2?1:-1);
    }
    if(port===index)return snapped;
    occupied.add(key(snapped));
  }
  return gridTerminal(terminalDrawingOffset(c,index));
}
export function componentTerminal(c,index,mode='schematic') {
  if(mode==='physical')return componentPoint(c,terminalDrawingOffset(c,index,mode),mode);
  return schematicPoint(componentPoint(schematicPose(c),schematicTerminalOffset(c,index),mode));
}
export const rangeSwitchTerminal=(count,index,mode='physical')=>index===0?{x:-54,y:0}:{x:54,y:mode==='schematic'?gridCoordinate((index-(count+1)/2)*22):(index-(count+1)/2)*22};
export const rangeSwitchHalfHeight=count=>rangeSwitchTerminal(count,count).y+14;
export function meterSymbolLayout(c){
  return meterSymbolGeometry(c.meterDesign.symbol,meterPosts(c.meterDesign),componentTerminalIndices(c,'schematic'),commonMeterPost(c.meterDesign));
}
function additionalMeterPost(c,index,mode,[,top,right,bottom]){
  const mapped=componentTerminalIndices(c,mode);
  const extra=componentTerminalIndices(c).filter(i=>!mapped.includes(i));
  const slot=extra.indexOf(index);
  return {x:right+20,y:(top+bottom)/2+(slot-(extra.length-1)/2)*18,dx:1,dy:0};
}
export function customMeterOffset(c,index,mode){
  const posts=meterPosts(c.meterDesign),count=posts.length,common=commonMeterPost(c.meterDesign);
  if(!posts[index])return {x:0,y:0};
  if(mode==='physical'){
    if(c.meterDesign.face){
      const geometry=faceGeometry(c.meterDesign.face);
      return geometry.posts.get(posts[index].id)??additionalMeterPost(c,index,mode,geometry.extents);
    }
    const order=[...(common>=0?[common]:[]),...posts.map((_,i)=>i).filter(i=>i!==common&&i!==0),...(common===0?[]:[0])];
    const half=count>=5?37:32,slot=order.indexOf(index);
    return {x:count>1?-half+2*half*slot/(count-1):0,y:34};
  }
  if(c.meterDesign.symbol){
    const geometry=meterSymbolLayout(c);
    return geometry.pins.get(index)??additionalMeterPost(c,index,mode,geometry.extents);
  }
  const available=componentTerminalIndices(c,'schematic');
  if(!available.includes(index))return {x:0,y:0};
  if(index===common)return {x:-54,y:0};
  const inputs=available.filter(i=>i!==common),slot=inputs.indexOf(index);
  return {x:54,y:(slot-(inputs.length-1)/2)*Math.min(18,72/Math.max(1,inputs.length-1))};
}
export function componentPoint(c,{x,y},mode='schematic') {
  const r=c.angle*Math.PI/180;
  if(mode==='physical'&&c.physicalFlip)x=-x;
  return {x:c.x+x*Math.cos(r)-y*Math.sin(r),y:c.y+x*Math.sin(r)+y*Math.cos(r)};
}
export const socketCordPorts={2:{x:20,y:-23},3:{x:19,y:29}};
export const applianceCordPorts={
  physical:{
    householdLamp:{x:38,y:12,clearanceX:43},
    householdKettle:{x:32,y:24,clearanceX:53},
    householdHeater:{x:43,y:24,clearanceX:49}
  },
  schematic:{
    householdLamp:{x:21,y:14,clearanceX:62},
    householdKettle:{x:27,y:15,clearanceX:62},
    householdHeater:{x:33,y:0,clearanceX:62}
  }
};
export function labelOffset(c) {
  if(c.meterDesign?.symbol){const box=componentHitBounds(c);return {x:0,y:box.y+box.height-c.y+17};}
  if(c.meterPost)return {x:0,y:25};
  if(c.type==='spdt')return c.angle%180===90?{x:-72,y:4}:{x:0,y:61};
  if(c.type==='rangeSwitch')return c.angle%180===90?{x:-72,y:4}:{x:0,y:rangeSwitchHalfHeight(c.throws)+17};
  if(c.type==='bell') return c.angle%180===0?{x:65,y:4}:{x:0,y:48};
  if(c.type==='rheostat'&&c.angle===0)return {x:0,y:52};
  if(c.type==='rheostat'&&c.angle===180)return {x:0,y:76};
  if(c.type==='rheostat'&&c.angle===270)return {x:-98,y:4};
  if(['energyMeter','socket','householdKettle'].includes(c.type))return c.angle%180===90?{x:-76,y:4}:{x:0,y:53};
  return c.angle%180===90?{x:-64,y:4}:{x:0,y:47};
}
/** Pointer target follows the symbol, with a small margin and no name/value labels. */
export function componentHitBounds(c) {
  c=schematicPose(c);
  const half=c.type==='rangeSwitch'?rangeSwitchHalfHeight(c.throws):0;
  const extents=c.symbolItem?symbolItemExtents(c.symbolItem):c.meterPost?[-10,-10,10,10]:c.meterDesign?.symbol?meterSymbolLayout(c).extents:half?[-54,-half,54,half]:{
    battery:[-54,-24,54,24],acSource:[-54,-26,54,26],resistor:[-54,-13,54,13],
    breaker:[-54,-27,54,4],householdKettle:[-54,-50,54,20],
    energyMeter:[-54,-37,54,37],socket:[-54,-54,54,38],ground:[-24,-38,24,20],
    switch:[-54,c.closed?-3:-27,54,3],spdt:[-54,-27,54,27],
    rheostat:[-54,-54,54,30],bell:[-25,-25,25,54],led:[-54,-32,54,16],
    heater:[-54,-35,54,15],householdHeater:[-54,-35,54,15],capacitor:[-54,-23,54,23],
    inductor:[-54,-19,54,0],fuse:[-54,-12,54,12]
  }[c.type]??[-54,-26,54,26];
  const [left,top,right,bottom]=extents,r=c.angle*Math.PI/180,points=[];
  for(const x of [left,right])for(const y of [top,bottom])points.push({x:c.x+x*Math.cos(r)-y*Math.sin(r),y:c.y+x*Math.sin(r)+y*Math.cos(r)});
  for(const index of componentTerminalIndices(c))points.push(componentTerminal(c,index));
  const x=Math.min(...points.map(p=>p.x))-4,y=Math.min(...points.map(p=>p.y))-4;
  return {x,y,width:Math.max(...points.map(p=>p.x))+4-x,height:Math.max(...points.map(p=>p.y))+4-y};
}
/** Complete display bounds for camera fitting, including the name and value. */
export function componentBounds(c) {
  c=schematicPose(c);
  if(c.symbolItem)return componentHitBounds(c);
  const corners=c.type==='bell'?[[-28,-28],[28,0]]:c.type==='spdt'?[[-55,-44],[55,44]]:[[-55,-31],[55,31]];
  const r=c.angle*Math.PI/180,points=[];
  for(const x of [corners[0][0],corners[1][0]]) for(const y of [corners[0][1],corners[1][1]])points.push({x:c.x+x*Math.cos(r)-y*Math.sin(r),y:c.y+x*Math.sin(r)+y*Math.cos(r)});
  const hit=componentHitBounds(c);
  points.push({x:hit.x,y:hit.y},{x:hit.x+hit.width,y:hit.y+hit.height});
  for(const index of componentTerminalIndices(c))points.push(componentTerminal(c,index));
  const l=labelOffset(c);
  points.push({x:c.x+l.x-42,y:c.y+l.y-16},{x:c.x+l.x+42,y:c.y+l.y+23});
  const left=Math.min(...points.map(p=>p.x))-10,top=Math.min(...points.map(p=>p.y))-10;
  return {x:left,y:top,width:Math.max(...points.map(p=>p.x))+10-left,height:Math.max(...points.map(p=>p.y))+10-top};
}
const mix=(a,b,t)=>'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('');
export function lampAppearance(power) {
  const p=Math.max(0,Number.isFinite(power)?power:0),level=1-Math.exp(-p/1.8);
  return {level,radius:31+15*level,opacity:.70*level,
    fill:mix([253,252,255],[255,224,157],level),
    ring:mix([140,120,172],[183,139,65],level),
    filament:mix([140,120,172],[165,114,49],level)};
}
export function feedbackLevel(power,scale=3){return 1-Math.exp(-Math.max(0,Number.isFinite(power)?power:0)/scale);}
export function heaterAppearance(power){const level=feedbackLevel(power,5);return {level,color:mix([140,120,172],[239,67,38],level),opacity:.45*level,width:2.5+1.5*level};}
export function viewportGeometry(camera,zoom,viewport){const scale=Math.max(.00001,Math.min(viewport.width/840,viewport.height/510)*zoom);return {scale,x:camera.x-viewport.width/(2*scale),y:camera.y-viewport.height/(2*scale),width:viewport.width/scale,height:viewport.height/scale};}
export function panCamera(start,dx,dy,scale){return {x:start.x-dx/scale,y:start.y-dy/scale};}
export function fitCamera(bounds,viewport,padding=36) {
  if(!bounds||!(viewport.width>0)||!(viewport.height>0))return {x:420,y:255,zoom:1};
  const base=Math.min(viewport.width/840,viewport.height/510);
  const scale=Math.min(viewport.width/(bounds.width+padding*2),viewport.height/(bounds.height+padding*2));
  return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2,zoom:Math.min(2.5,scale/base)};
}
/** Preserve old terminals and records while upgrading buzzer and symbol geometry. */
export function upgradeStoredState(saved) {
  if(!saved||!Array.isArray(saved.components))return saved;
  function upgradeCircuit(circuit) {
    if(!circuit||!Array.isArray(circuit.components))return;
    const changed=new Set();
    for(const c of circuit.components) {
      if(c?.type==='buzzer'){c.type='bell';changed.add(c.id);}
      if(c?.type==='rheostat'&&saved.viewModelVersion!==2)changed.add(c.id);
    }
    for(const w of Array.isArray(circuit.wires)?circuit.wires:[])if(changed.has(w?.a?.split(':')[0])||changed.has(w?.b?.split(':')[0]))delete w.via;
  }
  upgradeCircuit(saved);
  for(const r of Array.isArray(saved.records)?saved.records:[])upgradeCircuit(r?.circuit);
  saved.viewModelVersion=2;
  return saved;
}

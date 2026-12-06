import assert from 'node:assert/strict';
import {test} from 'node:test';
import {componentTerminal,componentBounds,lampAppearance,fitCamera,schematicGrid,upgradeStoredState} from '../dist/visuals.js';
import {component,createPreset,definitions} from '../dist/models.js';
import {convertView,schematicSnap} from '../dist/layout.js';
import {componentTerminalIndices} from '../dist/terminals.js';
import {visibleTerminals} from '../dist/meters.js';
import {canvasPoint,drawnSymbolShape,hitSymbolItem,symbolHandles,transformSymbol,worldPoint} from '../dist/symbol-canvas.js';
import {newSymbolItem} from '../dist/meter-symbol.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('rheostat terminals connect the lower fixed end and upper slider, including rotations',()=>{
  const c={type:'rheostat',x:300,y:250,angle:0};
  assert.deepEqual(componentTerminal(c,0),{x:240,y:270});
  assert.deepEqual(componentTerminal(c,1),{x:300,y:190});
  const rotated={...c,angle:90};
  close(componentTerminal(rotated,0).x,280);close(componentTerminal(rotated,0).y,190);
  close(componentTerminal(rotated,1).x,360);close(componentTerminal(rotated,1).y,250);
});
test('schematic snapping aligns a rheostat by the wired fixed terminal, with the spare wiper hidden only in select mode',()=>{
  const state=createPreset('free'),battery=component('e1','battery',100,220);
  const load=component('t1','rheostat',340,210);
  state.components=[battery,load];
  state.wires=[{id:'w1',a:'e1:0',b:'t1:0'}];
  assert.deepEqual(schematicSnap(state,load,{x:347,y:207}),{x:350,y:200});
  assert.deepEqual(visibleTerminals(load,state.wires,'schematic',{includeUnused:false}),[0]);
  assert.deepEqual(visibleTerminals(load,state.wires,'schematic'),[0,1,2]);
  assert.deepEqual(visibleTerminals(load,state.wires,'physical',{includeUnused:false}),[0,1,2]);
});
test('schematic terminals of every stock component lie on the grid after rotation and for legacy poses',()=>{
  for(const type of Object.keys(definitions))for(const angle of [0,90,180,270]){
    const part=component('x1',type,-103.75,207.4,undefined,angle);
    for(const index of componentTerminalIndices(part)){
      const terminal=componentTerminal(part,index);
      assert.ok(terminal.x%schematicGrid===0&&terminal.y%schematicGrid===0,`${type} ${angle}° 端子 ${index}`);
    }
  }
});
test('fresh schematic layouts use the same rail for series resistors and rheostat fixed contacts',()=>{
  const state=createPreset('free');
  state.components=[component('e1','battery',80,340),component('r1','resistor',220,130),component('t1','rheostat',450,140)];
  state.wires=[{id:'w1',a:'e1:0',b:'r1:0'},{id:'w2',a:'r1:1',b:'t1:0'},{id:'w3',a:'t1:2',b:'e1:1'}];
  convertView(state,'schematic');
  const [,rheostatResistor,rheostat]=state.components;
  close(componentTerminal(rheostatResistor,1).y,componentTerminal(rheostat,0).y);
});
test('drawing tools snap freely, constrain to square and 45° and can draw from the center',()=>{
  assert.deepEqual(canvasPoint({x:-13.4,y:13.7},true),{x:-10,y:10});
  assert.deepEqual(canvasPoint({x:-13.4,y:13.7},false),{x:-13.5,y:13.5});
  assert.deepEqual(drawnSymbolShape('rect',{x:20,y:50},{x:-10,y:60},{shift:true}),{x:5,y:65,width:30,height:30,angle:0});
  assert.deepEqual(drawnSymbolShape('ellipse',{x:20,y:50},{x:-10,y:60},{alt:true}),{x:20,y:50,width:60,height:20,angle:0});
  assert.equal(drawnSymbolShape('line',{x:20,y:50},{x:53,y:79},{shift:true}).angle,45);
});
test('resizing a rotated symbol preserves the opposite corner and rotating preserves its center',()=>{
  const original={x:120,y:80,angle:90,symbolItem:newSymbolItem('rect','s1',120,80)};
  const oldHandles=symbolHandles(original.symbolItem).corners;
  const start=worldPoint(original,oldHandles.se);
  const resized=transformSymbol(original,'se',start,{x:start.x-10,y:start.y+20});
  assert.deepEqual([resized.symbolItem.width,resized.symbolItem.height],[80,50]);
  const anchor=worldPoint(resized,symbolHandles(resized.symbolItem).corners.nw);
  const expected=worldPoint(original,oldHandles.nw);
  close(anchor.x,expected.x);close(anchor.y,expected.y);
  const rotated=transformSymbol(resized,'rotate',{x:resized.x,y:resized.y-40},{x:resized.x+40,y:resized.y},{shift:true});
  assert.equal(rotated.angle,-180);
  close(rotated.x,resized.x);close(rotated.y,resized.y);
});
test('dragging a line endpoint can constrain its angle while leaving the other end fixed',()=>{
  const original={x:50,y:70,angle:0,symbolItem:newSymbolItem('line','s1',50,70)};
  const handles=symbolHandles(original.symbolItem).corners,start=worldPoint(original,handles.west);
  const edited=transformSymbol(original,'west',start,{x:start.x+24,y:start.y+45},{shift:true});
  assert.equal(edited.angle,315);
  const fixed=worldPoint(edited,symbolHandles(edited.symbolItem).corners.east),expected=worldPoint(original,handles.east);
  close(fixed.x,expected.x);close(fixed.y,expected.y);
});
const artwork=(kind,id,x,y,fields={})=>({
  id,x,y,angle:fields.angle??0,
  symbolItem:{...newSymbolItem(kind,id,x,y),...fields}
});
test('closed outlines accept internal and nearby clicks and prefer the closest contour in a stack',()=>{
  const inner=artwork('ellipse','s1',0,0,{width:50,height:40});
  const upper=artwork('rect','s2',0,0,{width:160,height:85,angle:90});
  assert.equal(hitSymbolItem([inner,upper],{x:0,y:0},9),inner);
  assert.equal(hitSymbolItem([inner,upper],{x:40,y:10},9),upper);
  assert.equal(hitSymbolItem([upper],{x:49,y:22},9),upper);
  assert.equal(hitSymbolItem([upper],{x:59,y:22},9),null);
  const duplicate={...inner,id:'s3'};
  assert.equal(hitSymbolItem([inner,duplicate],{x:0,y:0},9),duplicate);
});
test('rounded outlines and strokes use geometric distance and ignore empty bounding-box corners',()=>{
  const ellipse=artwork('ellipse','s1',0,0,{width:220,height:18});
  assert.equal(hitSymbolItem([ellipse],{x:95,y:10},9),ellipse);
  assert.equal(hitSymbolItem([ellipse],{x:110,y:18},9),null);
  const path=artwork('path','s2',0,0,{closed:false,points:[{x:0,y:45},{x:0,y:0},{x:60,y:0}]});
  const nearer=artwork('line','s3',20,7,{width:24});
  assert.equal(hitSymbolItem([nearer,path],{x:20,y:5},9),nearer);
  assert.equal(hitSymbolItem([path],{x:20,y:21},9),null);
  assert.equal(hitSymbolItem([{...path,symbolItem:{...path.symbolItem,closed:true}}],{x:12,y:20},9)?.id,path.id);
});
test('bell terminals meet the two downward leads and stay inside its selection box',()=>{
  for(const angle of [0,90,180,270]){
    const c={type:'bell',x:300,y:250,angle},box=componentBounds(c);
    for(const index of [0,1]){const t=componentTerminal(c,index);assert.ok(t.x>=box.x&&t.x<=box.x+box.width&&t.y>=box.y&&t.y<=box.y+box.height);}
  }
  assert.deepEqual(componentTerminal({type:'bell',x:0,y:0,angle:0},0),{x:-10,y:60});
});
test('lamp brightness increases with power while radius and opacity remain modest',()=>{
  const values=[0,.05,.3,.9,3.6,14.4,10000].map(lampAppearance);
  assert.equal(values[0].opacity,0);
  for(let i=1;i<values.length;i++){
    assert.ok(values[i].level>values[i-1].level);assert.ok(values[i].opacity<=.70);assert.ok(values[i].radius<=46);
  }
  assert.notEqual(values[2].fill,values[4].fill);
  assert.deepEqual(lampAppearance(NaN),lampAppearance(0));
});
test('fit camera centers all circuit content and keeps it within wide and tall viewports',()=>{
  const bounds={x:83,y:60,width:710,height:420};
  for(const viewport of [{width:900,height:450},{width:350,height:700}]){
    const c=fitCamera(bounds,viewport),scale=Math.min(viewport.width/840,viewport.height/510)*c.zoom;
    close(c.x,438);close(c.y,270);
    assert.ok(bounds.width*scale<=viewport.width);assert.ok(bounds.height*scale<=viewport.height);
  }
});
test('upgrading old buzzer circuits retains IDs, electrical connections and records',()=>{
  const old={components:[{id:'z1',type:'buzzer'},{id:'t1',type:'rheostat'},{id:'l1',type:'lamp'}],wires:[{id:'w1',a:'z1:0',b:'t1:1',via:[{x:50,y:50}]},{id:'w2',a:'l1:0',b:'l1:1',via:[{x:20,y:20}]}],records:[{current:.2,circuit:{components:[{id:'z1',type:'buzzer'}],wires:[{id:'old',a:'z1:0',b:'z1:1'}]}}]};
  const upgraded=upgradeStoredState(old);
  assert.equal(upgraded.components[0].type,'bell');assert.equal(upgraded.components[0].id,'z1');
  assert.equal(upgraded.wires[0].b,'t1:1');assert.equal(upgraded.wires[0].via,undefined);assert.equal(upgraded.wires[1].via.length,1);
  assert.equal(upgraded.records[0].current,.2);assert.equal(upgraded.records[0].circuit.components[0].type,'bell');
  assert.deepEqual(upgradeStoredState(upgraded),upgraded);
});

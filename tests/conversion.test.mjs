import assert from 'node:assert/strict';
import {test} from 'node:test';
import {screenshotCircuit} from './fixtures/screenshot-circuit.mjs';
import {convertView,pointIn,routeCircuit,routeIsClear} from '../dist/layout.js';
import {electricalSignature,schematicCrossingGaps,schematicJunctionDots} from '../dist/connections.js';
import {wirePoints,nearestConnection} from '../dist/wiring.js';
import {solveCircuit} from '../dist/solver.js';
import {serializeExperiment,parseExperiment} from '../dist/files.js';
import {normalizeState} from '../dist/data.js';
import {directTerminalCircuit} from './fixtures/direct-terminal-circuit.mjs';
import {seriesReturnCircuit} from './fixtures/series-return-circuit.mjs';
import {countWireCrossings} from '../dist/layout.js';
import {component,createPreset} from '../dist/models.js';
import {componentTerminalIndices} from '../dist/terminals.js';
import {insulatedCrossing,nonPlanarCircuit} from './fixtures/conversion-circuits.mjs';

const electrical=state=>solveCircuit(state.components,state.wires,state.junctions);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
// The same fixture has taken up to 1.9 s on these shared GitHub runners.
const slowerRunner=process.env.GITHUB_ACTIONS==='true'&&
  (process.platform==='win32'||(process.platform==='darwin'&&process.arch==='x64'));
const conversionTimeBudget=slowerRunner?2500:1000;

test('the three-lamp screenshot converts into nine post-to-post wires without helper dots',()=>{
  const state=screenshotCircuit();routeCircuit(state,'schematic',{preserveSchematic:true});
  const signature=electricalSignature(state),before=electrical(state),original=structuredClone(state),start=performance.now();
  convertView(state,'physical');const elapsed=performance.now()-start;
  assert.ok(elapsed<conversionTimeBudget,`conversion blocked for ${elapsed} ms (budget ${conversionTimeBudget} ms)`);assert.equal(state.junctions.length,0);assert.equal(state.wires.length,9);assert.ok(state.components.every(c=>c.angle===0));assert.equal(electricalSignature(state),signature);
  const after=electrical(state);close(after.components.a2.current,1.2);close(after.components.a1.current,-.6);close(after.current,before.current);
  for(const w of state.wires){assert.ok(routeIsClear(wirePoints(w,k=>pointIn(state,k),'physical'),state,w),w.id);assert.ok(w.physicalVia.length<50);}
  const physical=structuredClone(state.components),restored=parseExperiment(serializeExperiment(state,'截图回归')).state;
  convertView(restored,'schematic');assert.deepEqual(restored.wires,original.wires);assert.deepEqual(restored.junctions,original.junctions);assert.deepEqual(restored.components,original.components);
  for(let i=0;i<3;i++){convertView(restored,'physical');assert.equal(restored.junctions.length,0);assert.deepEqual(restored.components,physical);convertView(restored,'schematic');assert.deepEqual(restored.wires,original.wires);}
});

test('legacy physical layouts are upgraded once and corrupt inactive wiring is rejected',()=>{
  const state=screenshotCircuit();state.layouts={physical:{version:2,poses:Object.fromEntries(state.components.map(c=>[c.id,{x:c.x,y:c.y,angle:c.angle}]))}};
  assert.equal(convertView(state,'physical').newLayout,true);assert.equal(state.layouts.physical.version,6);assert.equal(state.junctions.length,0);assert.ok(state.components.every(c=>c.angle===0));
  convertView(state,'schematic');assert.equal(convertView(state,'physical').newLayout,false);
  state.layouts.schematic.wires[0].a='missing:0';assert.equal(normalizeState(state),null);
});

test('a physical wiring change invalidates the cached schematic and keeps all new nets',()=>{
  const state=screenshotCircuit();convertView(state,'physical');state.wires=state.wires.filter(w=>!w.a.startsWith('l2:')&&!w.b.startsWith('l2:'));const signature=electricalSignature(state);
  assert.equal(convertView(state,'schematic').newLayout,true);assert.equal(electricalSignature(state),signature);close(electrical(state).components.l2.current,0);
  convertView(state,'physical');assert.equal(electricalSignature(state),signature);
});

test('a stale cache signature cannot replace the active electrical connections',()=>{
  const state=screenshotCircuit();convertView(state,'physical');const signature=electricalSignature(state);
  state.layouts.schematic.wires[0].a='e1:1';assert.equal(convertView(state,'schematic').newLayout,true);assert.equal(electricalSignature(state),signature);
});

test('changing only the positive meter range post invalidates the other view wiring',()=>{
  const state=directTerminalCircuit();convertView(state,'physical');convertView(state,'schematic');const original=electricalSignature(state);
  for(const w of state.wires)for(const end of ['a','b'])if(w[end]==='a1:0')w[end]='a1:2';
  assert.notEqual(electricalSignature(state),original);const changed=electricalSignature(state);
  for(const mode of ['physical','schematic','physical']){
    convertView(state,mode);assert.equal(electricalSignature(state),changed);assert.ok(state.wires.some(w=>w.a==='a1:2'||w.b==='a1:2'));assert.ok(state.wires.every(w=>w.a!=='a1:0'&&w.b!=='a1:0'));close(electrical(state).components.a1.current,-.6);
  }
});

test('restoring a hand-wired physical view preserves its intentional junctions and traces',()=>{
  const state=screenshotCircuit();state.viewMode='physical';state.wires.forEach(w=>w.physicalVia=structuredClone(w.via??[]));const original=structuredClone(state);
  convertView(state,'schematic');convertView(state,'physical');assert.deepEqual(state.wires,original.wires);assert.deepEqual(state.junctions,original.junctions);assert.deepEqual(state.components,original.components);
});

test('a crossed automatic or legacy physical cache is replanned rather than restored',()=>{
  for(const legacy of [false,true]){
    const state=seriesReturnCircuit(),signature=electricalSignature(state);convertView(state,'physical');const physical=structuredClone(state);convertView(state,'schematic');
    const cache=state.layouts.physical;cache.version=5;if(legacy)delete cache.automatic;cache.wires.forEach(w=>w.physicalVia=[{x:1000,y:1000}]);
    assert.ok(countWireCrossings({...physical,wires:cache.wires},'physical')>0);
    assert.equal(convertView(state,'physical').newLayout,true);assert.equal(electricalSignature(state),signature);assert.equal(countWireCrossings(state,'physical',{sharedRadius:8}),0);assert.equal(state.layouts.physical.automatic,true);
  }
});

// Inspect explicit wire connectivity independently of the router and the solver.
function terminalNetworks(state){
  const adjacent=new Map();
  for(const {a,b} of state.wires){
    for(const [from,to] of [[a,b],[b,a]]){
      if(!adjacent.has(from))adjacent.set(from,[]);
      adjacent.get(from).push(to);
    }
  }
  const terminals=state.components.flatMap(c=>componentTerminalIndices(c).map(i=>`${c.id}:${i}`)).sort();
  const remaining=new Set(terminals),groups=[];
  for(const start of terminals){
    if(!remaining.has(start))continue;
    const seen=new Set([start]);
    for(const key of seen)for(const other of adjacent.get(key)??[])seen.add(other);
    const group=terminals.filter(key=>seen.has(key));
    for(const key of group)remaining.delete(key);
    groups.push(group);
  }
  return groups;
}

function assertEquivalent(actual,expected){
  assert.deepEqual(terminalNetworks(actual),terminalNetworks(expected));
  const parts=state=>state.components.map(({x,y,angle,physicalFlip,...c})=>c).sort((a,b)=>a.id.localeCompare(b.id));
  assert.deepEqual(parts(actual),parts(expected));
  const a=electrical(actual),b=electrical(expected);
  assert.equal(a.status,b.status);close(a.current,b.current);
  for(const id of Object.keys(b.components))for(const field of ['voltage','current','power'])close(a.components[id][field],b.components[id][field]);
}

test('a non-planar multi-branch circuit converts with insulated crossings and survives a saved round trip',()=>{
  const state=nonPlanarCircuit(),original=structuredClone(state);
  convertView(state,'physical');
  assert.ok(countWireCrossings(state,'physical',{sharedRadius:8})>0);
  assertEquivalent(state,original);
  const restored=parseExperiment(serializeExperiment(state,'复杂多支路')).state;
  delete restored.layouts.schematic;
  convertView(restored,'schematic');assertEquivalent(restored,original);
  assertNoSharedTrack(restored);
  convertView(restored,'physical');assertEquivalent(restored,original);
  assert.deepEqual(restored.wires,state.wires);
});

function assertNoSharedTrack(state){
  const networks=terminalNetworks(state);
  const network=new Map(networks.flatMap((keys,index)=>keys.map(key=>[key,index])));
  const lines=state.wires.flatMap(w=>{
    const points=wirePoints(w,key=>pointIn(state,key));
    return points.slice(1).map((b,i)=>{
      const a=points[i],axis=a.x===b.x?'y':'x',lane=axis==='x'?a.y:a.x;
      return {id:w.id,net:network.get(w.a)??network.get(w.b),axis,lane,low:Math.min(a[axis],b[axis]),high:Math.max(a[axis],b[axis])};
    });
  });
  for(const [i,a] of lines.entries())for(const b of lines.slice(i+1)){
    if(a.net===b.net||a.axis!==b.axis||Math.abs(a.lane-b.lane)>.001)continue;
    assert.ok(Math.min(a.high,b.high)-Math.max(a.low,b.low)<.001,`${a.id} and ${b.id} share ink on independent nets`);
  }
}

test('rerouting from either view preserves terminal groups, polarity and simulation for teaching circuits',()=>{
  for(const make of [()=>createPreset('series'),()=>createPreset('parallel'),directTerminalCircuit,voltmeterAndSwitch]){
    const original=make();
    for(const source of ['schematic','physical']){
      const state=structuredClone(original);state.viewMode=source;delete state.layouts;
      for(const mode of source==='schematic'?['physical','schematic','physical']:['schematic','physical','schematic']){
        if(state.layouts)delete state.layouts[mode];
        convertView(state,mode);assertEquivalent(state,original);
        for(const wire of state.wires)assert.ok(routeIsClear(wirePoints(wire,k=>pointIn(state,k),mode),state,wire,mode),`${source} → ${mode} ${wire.id}`);
      }
    }
  }
});

function voltmeterAndSwitch(){
  const state=seriesReturnCircuit();
  state.components.push(component('v1','voltmeter',500,200));
  state.components.find(c=>c.id==='s1').closed=false;
  state.wires.push({id:'w90',a:'v1:2',b:'e1:0'},{id:'w91',a:'v1:1',b:'e1:1'});
  return state;
}

test('extra physical cable segments do not create helper elbows in a generated schematic',()=>{
  const state=directTerminalCircuit(),original=structuredClone(state);state.viewMode='physical';
  const first=state.wires[0],end=first.b;
  state.junctions.push({id:'n88',x:75,y:-500},{id:'n89',x:90,y:700});
  first.b='n88:0';
  state.wires.push({id:'w88',a:'n88:0',b:'n89:0'},{id:'w89',a:'n89:0',b:end});
  convertView(state,'schematic');assertEquivalent(state,original);
  assert.equal(state.junctions.length,0);
  assert.equal(state.wires.length,original.wires.length);
  assert.equal(countWireCrossings(state),0);
});

test('a generated schematic gives independent loose conductors separate rows',()=>{
  const state=insulatedCrossing(),signature=electricalSignature(state);
  convertView(state,'physical');
  delete state.layouts.schematic;
  convertView(state,'schematic');
  assert.equal(electricalSignature(state),signature);
  assert.equal(countWireCrossings(state),0);
  const lineY=state.wires.map(w=>wirePoints(w,key=>pointIn(state,key)));
  assert.ok(lineY.every(points=>points.length===2&&points[0].y===points[1].y));
  assert.equal(new Set(lineY.map(points=>points[0].y)).size,2);
});

test('converting a meter with both ranges wired does not join the separate posts or discard a local lead',()=>{
  const state=directTerminalCircuit();
  state.junctions.push({id:'n88',x:600,y:100},{id:'n89',x:600,y:180});
  state.wires.push({id:'w88',a:'a1:2',b:'n88:0'},{id:'w89',a:'n88:0',b:'n89:0'},{id:'w90',a:'n89:0',b:'a1:2'});
  const original=structuredClone(state);
  assert.equal(electrical(original).status,'invalid');
  convertView(state,'physical');assertEquivalent(state,original);
  delete state.layouts.schematic;
  convertView(state,'schematic');assertEquivalent(state,original);
});

test('schematic dots mark connected T branches, but omit elbows and insulated crossings',()=>{
  const locations={a:{x:0,y:0},b:{x:100,y:0},c:{x:50,y:0},d:{x:50,y:80},e:{x:75,y:-30},f:{x:75,y:30}};
  const state={components:[],junctions:Object.entries(locations).map(([id,p])=>({id,...p})),wires:[{id:'w1',a:'a:0',b:'b:0',via:[]},{id:'w2',a:'b:0',b:'c:0',via:[]},{id:'w3',a:'c:0',b:'d:0',via:[]},{id:'w4',a:'e:0',b:'f:0',via:[]}]};
  const dots=schematicJunctionDots(state,key=>locations[key.split(':')[0]]);assert.deepEqual(dots,[{x:50,y:0}]);
  state.wires=[{id:'w1',a:'a:0',b:'d:0',via:[{x:50,y:0}]}];assert.deepEqual(schematicJunctionDots(state,key=>locations[key.split(':')[0]]),[]);
});

test('a separate wire ending against a conductor leaves a visible gap in the through line',()=>{
  const state=insulatedCrossing(),point=key=>pointIn(state,key);
  state.junctions.find(n=>n.id==='n1').x=410;
  const gaps=schematicCrossingGaps(state,point);
  assert.equal(gaps.has('w1'),false);
  assert.deepEqual([...gaps.get('w2').values()],[{x:410,y:280,r:7}]);
  assert.deepEqual(schematicJunctionDots(state,point),[]);
});

test('ending near a wire snaps to its segment and ending near a post prefers that post',()=>{
  const points={a:{x:0,y:0},b:{x:100,y:0}},wires=[{id:'w1',a:'a',b:'b',via:[]}],point=key=>points[key];
  assert.equal(nearestConnection(wires,['a','b'],{x:50,y:7},point).wire,'w1');assert.deepEqual(nearestConnection(wires,['a','b'],{x:50,y:7},point).point,{x:50,y:0});
  assert.equal(nearestConnection(wires,['a','b'],{x:97,y:5},point).terminal,'b');assert.equal(nearestConnection(wires,['a','b'],{x:50,y:20},point),null);
});

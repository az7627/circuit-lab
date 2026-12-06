import assert from 'node:assert/strict';
import {test} from 'node:test';
import {analyzeMeterDesign,blankMeterDesign,dualRangeMeterDesign,meterPosts,meterRanges,meterScaleValues,normalizeMeterRuntime,stockMeterDesign} from '../dist/meter-design.js';
import {blueprintToBoard,boardToBlueprint,designPartLabel,switchMeterWiringView} from '../dist/meter-editor.js';
import {defaultMeterFace,dialProfile,newSurfaceItem,surfaceItemArt} from '../dist/meter-face.js';
import {componentTerminal,meterSymbolLayout} from '../dist/visuals.js';
import {componentTerminalIndices} from '../dist/terminals.js';
import {physicalSymbol} from '../dist/physical.js';
import {component,createPreset,definitions} from '../dist/models.js';
import {CircuitSimulation} from '../dist/simulation.js';
import {meterControlOptions} from '../dist/meter-controls.js';
import {meterConnection,meterDialState,meterFaceReadouts,meterValue,visibleTerminals} from '../dist/meters.js';
import {convertView} from '../dist/layout.js';
import {normalizeState} from '../dist/data.js';
import {parseExperiment,serializeExperiment} from '../dist/files.js';
import {ExperimentStore} from '../dist/experiments.js';
import {solveCircuit} from '../dist/solver.js';
import {symbol} from '../dist/symbols.js';
import {defaultMeterSymbol,newSymbolItem,normalizeMeterSymbol} from '../dist/meter-symbol.js';
import {compileScale,defaultScale,formatScaleValue,makeDialScale} from '../dist/meter-scale.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
const wire=(a,b)=>({a,b});
const template=(type,range)=>({id:`meter_${type}`,name:'改装电表',...stockMeterDesign(type,range)});
function memoryStorage(){let value=null;return {getItem:()=>value,setItem:(_key,next)=>{value=next;}};}

test('meter wiring keeps separate physical and schematic geometry on the same electrical connections',()=>{
  const design=stockMeterDesign('voltmeter',15);
  const board=blueprintToBoard(design),part=board.components.find(c=>c.id==='r1'),physical={x:part.x,y:part.y};
  const wiring=()=>board.wires.map(({a,b})=>[a,b]);
  const ports=wiring();
  switchMeterWiringView(board,'schematic');
  part.x=792;part.y=526;
  switchMeterWiringView(board,'physical');
  assert.deepEqual({x:part.x,y:part.y},physical);
  assert.deepEqual(wiring(),ports);
  const saved=analyzeMeterDesign(boardToBlueprint(board,{type:'voltmeter'})).design;
  const reopened=blueprintToBoard(saved);
  switchMeterWiringView(reopened,'schematic');
  const resistor=reopened.components.find(c=>c.id==='r1');
  assert.deepEqual({x:resistor.x,y:resistor.y},{x:792,y:526});
  assert.deepEqual(reopened.wires.map(({a,b})=>[a,b]),ports);
});

test('a configurable meter symbol survives export and rotates its schematic contacts only',()=>{
  const design=template('voltmeter',15);
  const plain={...component('v1','voltmeter',100,100,0,90),meterDesign:design};
  design.symbol={...defaultMeterSymbol('voltmeter'),shape:'rectangle',label:'<VΩ>',width:100,height:60,sides:{'+':'bottom','-':'top'}};
  const state=createPreset('free');
  state.components=[plain];
  const saved=parseExperiment(serializeExperiment(state,'自定义符号')).state.components[0];
  assert.deepEqual(saved.meterDesign.symbol,design.symbol);
  near(componentTerminal(saved,0,'schematic').x,50);
  near(componentTerminal(saved,1,'schematic').x,150);
  assert.deepEqual(componentTerminal(saved,0,'physical'),componentTerminal({...saved,meterDesign:{...design,symbol:undefined}},0,'physical'));
  assert.match(symbol(saved),/&lt;VΩ&gt;/);
  assert.doesNotMatch(symbol(saved),/<VΩ>/);
});

test('closely spaced custom terminals snap to distinct schematic grid points',()=>{
  const design=template('voltmeter',15),part={...component('v1','voltmeter',97,104,0,90),meterDesign:design};
  design.symbol={...defaultMeterSymbol('voltmeter'),items:[
    {...newSymbolItem('jack','s1',-72,1),target:'-',direction:'left'},
    {...newSymbolItem('jack','s2',-71,2),target:'+',direction:'left'},
    newSymbolItem('rect','s3',5,0)
  ]};
  const posts=componentTerminalIndices(part).map(index=>componentTerminal(part,index));
  assert.equal(posts.length,2);
  assert.notDeepEqual(posts[0],posts[1]);
  assert.ok(posts.every(({x,y})=>x%10===0&&y%10===0));
});

test('drawn symbols preserve a schematic-only post and a schematic-only control through storage and view conversion',()=>{
  const design={...dualRangeMeterDesign('voltmeter'),id:'meter_drawn',name:'自绘电表'};
  design.parts.push({type:'rangeSwitch',id:'o1',x:180,y:270,throws:4,position:1});
  design.face=defaultMeterFace(meterPosts(design),undefined,design.parts);
  design.face.items=design.face.items.filter(item=>item.kind!=='jack'||item.target!=='p2');
  const items=[
    {...newSymbolItem('jack','s1',-80,20),target:'-',direction:'left'},
    {...newSymbolItem('jack','s2',36,65),target:'p2',direction:'bottom',radius:7},
    {...newSymbolItem('control','s3',20,-28),target:'o1',field:'position',style:'region'},
    {...newSymbolItem('path','s4',0,0),closed:false,points:[{x:0,y:0},{x:30,y:-15},{x:85,y:8}]}
  ];
  design.symbol={items};
  const meter={...component('v1','voltmeter',370,200),meterDesign:design};
  const state={...createPreset('free'),viewMode:'schematic',components:[meter,component('e1','battery',100,210,1.5)],wires:[
    {id:'w1',a:'e1:0',b:'v1:2'},{id:'w2',a:'v1:1',b:'e1:1'}
  ]};
  assert.deepEqual(componentTerminalIndices(meter,'schematic'),[1,2]);
  assert.deepEqual(componentTerminalIndices(meter,'physical'),[0,1]);
  assert.deepEqual(visibleTerminals(meter,state.wires,'physical'),[1,0,2]);
  const pins=meterSymbolLayout(meter).pins,a=pins.get(1),b=pins.get(2);
  assert.deepEqual([b.x-a.x,b.y-a.y,b.dx,b.dy,b.radius],[116,45,0,1,7]);
  meter.meterRuntime=normalizeMeterRuntime(meter,{o1:{position:4}});
  assert.deepEqual(meter.meterRuntime,{o1:{position:4}});
  assert.equal(normalizeMeterRuntime(meter,{o1:{position:5}}),null);
  assert.equal(normalizeMeterSymbol({items:[...items,{...items[0],id:'s5'}]},meterPosts(design),design.parts),null);
  assert.equal(normalizeMeterSymbol({items:[{...items[2],field:'bad'}]},meterPosts(design),design.parts),null);
  const imported=parseExperiment(serializeExperiment(state,'符号画板')).state;
  for(const mode of ['schematic','physical','schematic']){
    convertView(imported,mode);
    const placed=imported.components.find(c=>c.id==='v1');
    assert.deepEqual(placed.meterDesign.symbol,{items:normalizeMeterSymbol({items},meterPosts(design),design.parts).items});
    assert.deepEqual(placed.meterRuntime,{o1:{position:4}});
    assert.ok(imported.wires.some(w=>[w.a,w.b].includes('v1:2')));
    near(solveCircuit(imported.components,imported.wires,imported.junctions).components.v1.voltage,1.5);
  }
});

test('formula parsing supports implicit multiplication without treating expressions as JavaScript',()=>{
  const ohms=compileScale('6000000/(1001x) - 6000/1001');
  near(ohms(500),6000/1001);
  assert.equal(ohms(0),Infinity);
  near(compileScale('2(x + 1) + 3sin(pi/2) + (x-1)(x+1)')(2),12);
  near(compileScale('-2^2 + max(2, sqrt(16)) + log(100)')(0),2);
  near(compileScale('1/2x − 2×x ÷ 2')(2),-1.75);
  assert.throws(()=>compileScale('x; globalThis.alert(1)'));
  assert.throws(()=>compileScale('1 2'));
});

test('function scales support equal angles, equal values and multiple angles for the same value',()=>{
  const scale={...defaultScale(),expression:'x^2 + R',variables:[{name:'R'}]};
  const angles=makeDialScale(scale,{R:10},100,50,4);
  near(angles.reading,2510);
  near(angles.ticks[2].value,2510);
  near(angles.ticks[2].fraction,.5);
  const values=makeDialScale({...scale,spacing:'value'},{R:10},100,50,4);
  near(values.ticks[2].value,5010);
  near(values.ticks[2].fraction,Math.SQRT1_2);
  near(values.fraction,.5);
  const reciprocal={...defaultScale(),expression:'12/x',spacing:'value',minX:1,maxX:3,showExtrema:false};
  const decreasing=makeDialScale(reciprocal,{},100,1,2);
  near(decreasing.ticks[1].value,8);
  near(decreasing.ticks[1].fraction,.015);
  const turning=makeDialScale({...reciprocal,expression:'(x-2)^2'}, {},4,2,2);
  assert.equal(turning.error,undefined);
  assert.deepEqual(turning.ticks.map(tick=>tick.value),[1,.5,0,.5,1]);
  near(turning.ticks[1].fraction,(2-Math.SQRT1_2)/4);
  near(turning.ticks[3].fraction,(2+Math.SQRT1_2)/4);
});

test('a dial function domain leaves the full needle travel and can label exterior ohmmeter extremes',()=>{
  const ohms={...defaultScale(),expression:'6000000/(1001x) - 6000/1001',spacing:'value',minX:50,maxX:900};
  const scale=makeDialScale(ohms,{},1000,0,4),regular=scale.ticks.filter(tick=>!tick.extreme);
  assert.equal(scale.error,undefined);
  assert.deepEqual(scale.ticks.filter(tick=>tick.extreme).map(tick=>[tick.fraction,formatScaleValue(tick.value)]),[[0,'∞'],[1,'0']]);
  near(regular[0].fraction,.05);
  near(regular.at(-1).fraction,.9);
  near(regular[1].value-regular[0].value,regular[4].value-regular[3].value);
  near(scale.fraction,0);
  assert.equal(scale.reading,Infinity);
  const outside=makeDialScale(ohms,{},1000,950,4);
  near(outside.fraction,.95);
  assert.ok(Number.isNaN(outside.reading));
  const hidden=makeDialScale({...ohms,showExtrema:false},{},1000,0,4);
  assert.deepEqual(hidden.ticks,regular);
  assert.ok(Number.isNaN(hidden.reading));
  const noBounds=makeDialScale({...ohms,minX:null,maxX:null},{},1000,0,4);
  assert.equal(noBounds.error,undefined);
  const finite=noBounds.ticks.filter(tick=>!tick.extreme);
  near(finite[1].value-finite[0].value,finite[4].value-finite[3].value);
  assert.notEqual(finite[1].fraction-finite[0].fraction,finite[4].fraction-finite[3].fraction);
  const empty=makeDialScale({...ohms,minX:1100,maxX:1200},{},1000,50,4);
  assert.deepEqual(empty.ticks,[]);
  assert.match(empty.error,/量程/);
});

test('domain exterior extremum can occur at an interior pointer position',()=>{
  const settings={...defaultScale(),expression:'10-(x-200)^2',minX:350,maxX:800};
  const {ticks,reading,fraction}=makeDialScale(settings,{},1000,200,4);
  const [peak,low]=ticks.filter(tick=>tick.extreme);
  near(peak.value,10);
  assert.ok(Math.abs(peak.fraction-.2)<1e-8);
  near(low.fraction,1);
  near(reading,10);
  near(fraction,.2);
});

test('both dial modes find the nearest ticks to equally spaced label positions',()=>{
  const scale={...defaultScale(),expression:'6000/x-6',minX:100};
  const item={...newSurfaceItem('dial','f1',0,0),start:-80,end:80,labelCount:4,scale};
  const markupLabels=art=>[...art.matchAll(/data-tick-angle="([^"]+)"[^>]+><title>([^<]+)<\/title>/g)]
    .map(([,angle,label])=>({angle:Number(angle),label}));
  for(const spacing of ['angle','value']){
    const design={...item,scale:{...scale,spacing}};
    const ticks=makeDialScale(design.scale,{},1000,0,30).ticks.filter(tick=>!tick.extreme);
    const closest=point=>ticks.reduce((best,tick)=>
      Math.abs(tick.fraction-point)+1e-12<Math.abs(best.fraction-point)?tick:best);
    const expected=[.1,.4,.7,1].map(point=>closest(point)).map(tick=>
      ({angle:-80+160*tick.fraction,label:formatScaleValue(tick.value)}));
    assert.deepEqual(markupLabels(surfaceItemArt(design)),[{angle:-80,label:'∞'},...expected]);
    assert.equal(markupLabels(surfaceItemArt({...design,labelCount:0})).length,1);
    const middle=closest(.55);
    assert.deepEqual(markupLabels(surfaceItemArt({...design,labelCount:1})).at(-1),
      {angle:-80+160*middle.fraction,label:formatScaleValue(middle.value)});
    assert.equal(markupLabels(surfaceItemArt({...design,labelCount:undefined})).length,5);
  }
  const precision={...item,scale:{...scale,expression:'1.234567x',minX:null}};
  assert.match(surfaceItemArt(precision,{coilCurrent:1}),/class="meter-formula-reading">1\.23</);
  assert.match(surfaceItemArt({...precision,significantDigits:5},{coilCurrent:1}),/class="meter-formula-reading">1\.2346</);
  assert.doesNotMatch(surfaceItemArt({...precision,showReading:false}),/meter-formula-reading/);
});

test('an ohmmeter draws all 100 divisions in both modes and uses thinner strokes on the crowded arc',()=>{
  const item={...newSurfaceItem('dial','f1',0,0),radius:75,start:-90,end:90,divisions:100,labelCount:6};
  for(const spacing of ['angle','value']){
    const scale={...defaultScale(),expression:'3000000/1001x-3000/1001',minX:40,spacing};
    const art=surfaceItemArt({...item,scale});
    assert.equal([...art.matchAll(/class="meter-tick"/g)].length,101);
    assert.equal([...art.matchAll(/class="meter-tick meter-extreme-tick"/g)].length,1);
    assert.equal([...art.matchAll(/class="meter-scale-label"/g)].length,6);
    if(spacing==='value'){
      const widths=[...art.matchAll(/<path class="meter-tick"[^>]+stroke-width="([^"]+)"/g)].map(([,width])=>Number(width));
      assert.ok(widths.every(width=>width>0));
      assert.ok(Math.min(...widths)<item.radius*.011/4);
    }
  }
});

test('legacy internal IDs render type-specific labels while their wiring and custom names survive',()=>{
  const parts=[{id:'z1',type:'battery'},{id:'z2',type:'bell'},{id:'z3',type:'heater'},
    {id:'z4',type:'lamp'},{id:'z5',type:'led'},{id:'g1',type:'movement',name:'表头甲',resistance:100,fullScaleMicroamps:1000}]
    .map((part,i)=>({...part,x:100*i,y:0}));
  const design={...blankMeterDesign(),parts,wires:[wire('z1:0','z4:0'),wire('z4:1','z1:1')]};
  const board=blueprintToBoard(design);
  assert.deepEqual(board.components.map(designPartLabel),['E1','B2','H3','L4','LED5','表头甲']);
  const roundTrip=boardToBlueprint(board,{type:design.type});
  assert.deepEqual(roundTrip.parts.map(part=>part.id),parts.map(part=>part.id));
  assert.deepEqual(roundTrip.wires,design.wires);
});

test('a placed ohmmeter exposes screen readings from its face formula and unit',()=>{
  const parts=[
    {id:'g1',type:'movement',resistance:100,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',settings:{value:3}},
    {id:'r1',type:'resistor',resistance:.1},
    {id:'r2',type:'resistor',resistance:2.8971}
  ].map(part=>({...part,x:0,y:0}));
  const posts=[{id:'+',label:'+',x:0,y:0},{id:'-',label:'−',x:100,y:0}];
  const model={...blankMeterDesign(),id:'meter_ohms',name:'欧姆表',posts,parts,wires:[
    wire('z1:0','g1:0'),wire('g1:0','r1:0'),wire('g1:1','r1:1'),wire('g1:1','r2:0'),wire('r2:1','+'),wire('z1:1','-')
  ]};
  model.face=defaultMeterFace(posts,null,parts);
  const first=model.face.items.find(item=>item.kind==='dial');
  Object.assign(first,{label:'Ω',scale:{...defaultScale(),expression:'3000000/(1001x) - 3000/1001',minX:40}});
  const meter={...component('v1','voltmeter',260,160),meterDesign:model},resistor=component('r1','resistor',260,350,10);
  const wires=[{id:'w1',...wire('v1:0','r1:0')},{id:'w2',...wire('r1:1','v1:1')}];
  const reading=solveCircuit([meter,resistor],wires).components.v1,input=meterConnection(meter,wires);
  assert.ok(Math.abs(reading.coils.g1.current*1e6-230.59)<.01);
  assert.equal(meterFaceReadouts(meter,reading,input),'10 Ω');
  assert.match(physicalSymbol(meter,{coils:reading.coils}),/class="meter-formula-reading">10<\/text>/);
  first.showReading=false;
  assert.equal(meterFaceReadouts(meter,reading,input),'10 Ω');
  assert.doesNotMatch(physicalSymbol(meter,{coils:reading.coils}),/meter-formula-reading/);
  model.face.items.push({...first,id:'f8',label:'单位',scale:{...first.scale,expression:'x'}});
  assert.equal(meterFaceReadouts(meter,reading,input),'10 Ω / 231 单位');
});

test('a four-way range switch changes real current and selects only matching scale profiles',()=>{
  const resistances=[1,100,1000,10000];
  const parts=[
    {id:'g1',type:'movement',resistance:100,fullScaleMicroamps:1000},
    {id:'e1',type:'battery',settings:{value:.1}},
    {id:'o1',type:'rangeSwitch',throws:4,position:1},
    ...resistances.map((resistance,i)=>({id:`r${i+1}`,type:'resistor',resistance}))
  ].map(part=>({...part,x:0,y:0}));
  const posts=[{id:'+',label:'红',x:0,y:0},{id:'-',label:'黑',x:100,y:0}];
  const model={...blankMeterDesign(),id:'meter_four_ranges',name:'四档欧姆表',parts,posts,wires:[
    wire('e1:0','g1:0'),wire('g1:1','o1:0'),wire('e1:1','-'),
    ...resistances.flatMap((_,i)=>[wire(`o1:${i+1}`,`r${i+1}:0`),wire(`r${i+1}:1`,'+')])
  ]};
  model.face=defaultMeterFace(posts,null,parts);
  const dial=model.face.items.find(item=>item.kind==='dial');
  dial.label='Ω';dial.visibleProfiles=2;
  dial.profiles=resistances.map((r,i)=>({...dialProfile(dial,`s${i+1}`,`×${10**i}`),
    scale:{...defaultScale(),expression:`100000/x - ${100+r}`},rules:[
      {source:'part',target:'o1',field:'position',operator:'eq',value:i+1},
      {source:'post',target:'+',field:'connected',operator:'eq',value:1}
    ]}));
  dial.profiles.push({...dialProfile(dial,'s5','表头'),unit:'μA',scale:{...defaultScale(),expression:'x'}},
    dialProfile(dial,'s6','其他参考'));
  model.face.items.push({...newSurfaceItem('control','f5',510,255),target:'o1',field:'position',detentLabels:'×1 | ×10 | ×100 | ×1000'});
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  const partsPlaced=[c,component('r1','resistor',250,370,10)];
  const wires=[{id:'w1',...wire('v1:0','r1:0')},{id:'w2',...wire('r1:1','v1:1')}];
  const ids=(reading,input)=>meterDialState(c,dial,{...input,ratio:0,coils:reading.coils}).dialTracks.map(track=>track.style.id);
  for(const [i,resistance] of resistances.entries()){
    c.meterRuntime=normalizeMeterRuntime(c,{o1:{position:i+1}});
    assert.deepEqual(c.meterRuntime,{o1:{position:i+1}});
    const result=solveCircuit(partsPlaced,wires),reading=result.components.v1,input=meterConnection(c,wires);
    assert.equal(result.status,'ok');
    near(reading.coils.g1.current,.1/(110+resistance));
    assert.deepEqual(ids(reading,input),[`s${i+1}`,'s5']);
    assert.match(meterFaceReadouts(c,reading,input),/^10 Ω \/ /);
    const art=physicalSymbol(c,{coils:reading.coils,wiredPosts:input.wiredPosts});
    assert.equal([...art.matchAll(/class="meter-scale-ring"/g)].length,2);
  }
  assert.deepEqual(ids(solveCircuit(partsPlaced,[]).components.v1,meterConnection(c,[])),['s5','s6']);
  assert.equal(normalizeMeterRuntime(c,{o1:{position:5}}),null);
  const state={...createPreset('free'),components:partsPlaced,wires};
  const restored=parseExperiment(serializeExperiment(state,'四档')).state.components[0];
  assert.deepEqual(restored.meterRuntime,c.meterRuntime);
  assert.deepEqual(restored.meterDesign.face,model.face);
  assert.equal(restored.meterDesign.parts[2].throws,4);
});

test('each physical dial reads its own coil and the live resistance of a mapped rheostat',()=>{
  const model={...blankMeterDesign(),id:'meter_scale',name:'函数电表',parts:[
    {id:'g1',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000},
    {id:'g2',type:'movement',x:0,y:0,resistance:200,fullScaleMicroamps:1000},
    {id:'t1',type:'rheostat',x:0,y:0,resistance:100,slider:.3},
    {id:'z1',type:'battery',x:0,y:0,settings:{value:.05}}
  ],wires:[wire('z1:0','g1:0'),wire('g1:1','z1:1'),wire('z1:0','g2:0'),wire('g2:1','z1:1')]};
  model.face=defaultMeterFace([],null,model.parts);
  const variables=[{name:'R',target:'t1',field:'leftResistance'}];
  for(const dial of model.face.items.filter(item=>item.kind==='dial'))dial.scale={...defaultScale(),expression:'x/100 + R',variables,showExtrema:false};
  model.face.items.push({...newSurfaceItem('control','f4',400,300),target:'t1',field:'slider'});
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  const read=()=>{
    const {coils}=solveCircuit([c],[]).components.v1;
    return [...physicalSymbol(c,{coils}).matchAll(/class="meter-formula-reading">([^<]+)/g)].map(match=>Number(match[1]));
  };
  assert.deepEqual(read(),[35,32.5]);
  c.meterRuntime=normalizeMeterRuntime(c,{t1:{slider:.8}});
  assert.deepEqual(meterScaleValues(c,variables),{R:80});
  assert.deepEqual(read(),[85,82.5]);
  const saved=parseExperiment(serializeExperiment({...createPreset('free'),components:[c]},'函数刻度')).state.components[0];
  assert.deepEqual(saved.meterDesign.face,model.face);
});

test('an internal ideal short uses the same infinite-current model as the outer circuit',()=>{
  const battery={id:'e1',type:'battery',x:0,y:0,settings:{value:6}};
  const head={id:'g1',type:'movement',x:100,y:0,resistance:100,fullScaleMicroamps:1000};
  const meterDesign={...blankMeterDesign(),id:'meter_short',name:'内部短路',parts:[battery,head],
    wires:[wire('e1:0','e1:1'),wire('g1:0','e1:0'),wire('g1:1','e1:1')]};
  const meter={...component('v1','voltmeter',200,200),meterDesign};
  const result=solveCircuit([meter],[]),reading=result.components.v1;
  assert.equal(result.status,'short');
  assert.equal(result.current,Infinity);
  assert.equal(reading.internal.e1.current,-Infinity);
  assert.equal(reading.internal.e1.internalPower,0);
  assert.equal(reading.coils.g1.current,0);
  assert.equal(reading.power,0);
});

test('a deleted face jack hides just its external contact and keeps the internal circuit',()=>{
  const model=template('voltmeter',3),state=createPreset('free');
  model.face=defaultMeterFace(meterPosts(model),null,model.parts);
  model.face.items=model.face.items.filter(item=>item.target!=='-');
  model.face.items.push(newSurfaceItem('jack','f5',485,306));
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  state.components=[component('e1','battery',100,100,3),c];
  state.wires=[{id:'w1',...wire('e1:0','v1:0')}];
  const loaded=normalizeState(state);
  assert.ok(loaded);
  assert.deepEqual(loaded.components[1].meterDesign.wires,model.wires);
  assert.equal(meterPosts(loaded.components[1].meterDesign).length,2);
  for(const mode of ['physical','schematic'])assert.deepEqual(visibleTerminals(c,state.wires,mode),[0]);
  const reading=solveCircuit(state.components,state.wires);
  assert.equal(reading.status,'open');
  assert.equal(reading.components.v1.coilCurrent,0);
  assert.equal(Object.hasOwn(reading.nodes,'v1:1'),false);
  state.wires.push({id:'w2',...wire('e1:1','v1:1')});
  assert.equal(normalizeState(state),null);
});

test('mounted loads display the simulated lamp, LED, bell and motor feedback',()=>{
  const parts=[
    {id:'g1',type:'movement',resistance:100,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',settings:{value:24}},
    {id:'z2',type:'lamp'},
    {id:'z3',type:'led'},
    {id:'z4',type:'bell'},
    {id:'z5',type:'motor'},
    {id:'z6',type:'householdLamp',settings:{value:150}},
    {id:'r1',type:'resistor',resistance:100},
    {id:'s1',type:'switch',closed:true}
  ].map(part=>({...part,x:0,y:0}));
  const model={...blankMeterDesign(),id:'meter_loads',name:'表面指示元件',parts,wires:[
    wire('z1:0','s1:0'),wire('s1:1','r1:0'),wire('r1:1','z3:0'),wire('z3:1','z1:1'),
    ...['z2','z4','z5','z6'].flatMap(id=>[wire('s1:1',`${id}:0`),wire(`${id}:1`,'z1:1')])
  ]};
  model.face={items:[...['z2','z3','z4','z5','z6'].map((target,i)=>({...newSurfaceItem('indicator',`f${i+1}`,i*70,0),target})),
    {...newSurfaceItem('control','f6',150,100),target:'s1',field:'closed'}]};
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  const draw=()=>{
    const {internal}=solveCircuit([c],[]).components.v1;
    return physicalSymbol(c,{internal,renderRotor:(id,reading)=>reading.backEmf>0?`<g data-running="${id}"/>`:''});
  };
  const closed=draw();
  assert.equal([...closed.matchAll(/class="lamp-glow"/g)].length,2);
  assert.match(closed,/class="led-glow"/);
  assert.match(closed,/bell-vibrating/);
  assert.match(closed,/data-running="v1~face~f4"/);
  c.meterRuntime=normalizeMeterRuntime(c,{s1:{closed:false}});
  assert.doesNotMatch(draw(),/class="lamp-glow"|class="led-glow"|bell-vibrating|data-running/);
});

test('blank designs start with no posts, and independent heads drive their own dials',()=>{
  const blank=blankMeterDesign();
  assert.deepEqual(meterPosts(blank),[]);assert.deepEqual(blueprintToBoard(blank).components,[]);
  const model={...blank,id:'meter_twin',name:'双表头',parts:[
    {id:'g1',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000},
    {id:'g2',type:'movement',x:0,y:0,resistance:200,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',x:0,y:0,settings:{value:.05}},
    {id:'z2',type:'battery',x:0,y:0,settings:{value:.15}}
  ],wires:[wire('z1:0','g1:0'),wire('g1:1','z1:1'),wire('z2:0','g2:0'),wire('g2:1','z2:1')]};
  model.face=defaultMeterFace(model.posts,null,model.parts);
  const c={...component('v1','voltmeter',250,180),meterDesign:model},reading=solveCircuit([c],[]).components.v1;
  assert.deepEqual(visibleTerminals(c,[],'physical'),[]);
  near(reading.coils.g1.current,.0005);near(reading.coils.g2.current,.00075);
  const art=physicalSymbol(c,{range:1000,meterReading:500,uncalibrated:true,coils:reading.coils});
  const angles=[...art.matchAll(/data-angle="([^"]+)"/g)].map(match=>Number(match[1]));
  near(angles[0],0);near(angles[1],32.5);
});

test('expanded meter networks use the main capacitor dynamics and retain mapped parameters',()=>{
  const model={...blankMeterDesign(),id:'meter_dynamic',name:'内部充电',parts:[
    {id:'g1',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000},
    {id:'z1',type:'battery',x:0,y:0,settings:{value:.1}},
    {id:'z2',type:'capacitor',x:0,y:0,settings:{value:1000}}
  ],wires:[wire('z1:0','g1:0'),wire('g1:1','z2:0'),wire('z2:1','z1:1')]};
  model.face=defaultMeterFace([],null,model.parts);
  model.face.items.push({...newSurfaceItem('control','f3',420,310),target:'z2',field:'discharge'},
    {...newSurfaceItem('control','f4',490,310),target:'z1',field:'value'});
  const c={...component('v1','voltmeter',250,180),meterDesign:model};
  c.meterRuntime=normalizeMeterRuntime(c,{z1:{value:.2}});
  assert.deepEqual(c.meterRuntime,{z1:{value:.2}});
  const sim=new CircuitSimulation(),initial=sim.read([c],[]).components.v1.coils.g1.current;
  const charged=sim.advance([c],[],[],.09).components.v1.coils.g1.current;
  assert.ok(initial>charged&&charged>0);
  assert.ok(c.meterRuntime.z2.chargeVoltage>0);
  const saved=parseExperiment(serializeExperiment({...createPreset('free'),components:[c]},'充电保存')).state.components[0];
  assert.deepEqual(saved.meterRuntime,c.meterRuntime);
});

test('panel options include each built-in component parameter and its operating actions',()=>{
  for(const [type,definition] of Object.entries(definitions)){
    if(definition.unit)assert.ok(meterControlOptions({type}).some(action=>action.key==='value'),type);
  }
  for(const [type,keys] of Object.entries({switch:['closed'],spdt:['position'],rheostat:['slider'],motor:['stalled'],capacitor:['discharge'],
    fuse:['replaceFuse'],breaker:['closed'],energyMeter:['resetEnergy'],socket:['pluggedTwo','pluggedThree'],
    householdKettle:['heaterOn','caseFault','waterLiters','refill'],acSource:['frequency','internalResistance']})){
    for(const key of keys)assert.ok(meterControlOptions({type}).some(action=>action.key===key),`${type}:${key}`);
  }
});

test('stock movement, series resistor and shunt calibrate all four ranges',()=>{
  for(const type of ['ammeter','voltmeter'])for(const range of meterRanges(type)){
    const result=analyzeMeterDesign(stockMeterDesign(type,range));
    near(result.range,range);
    near(result.resistance,type==='ammeter'?.1/range:range/.001);
  }
});

test('three-post presets calibrate both ranges while the unused post floats',()=>{
  for(const type of ['ammeter','voltmeter']){
    const [low,high]=meterRanges(type),result=analyzeMeterDesign(dualRangeMeterDesign(type));
    near(result.ranges[0].range,high);
    near(result.ranges[2].range,low);
    assert.equal(result.ranges[0].type,type);
    assert.equal(result.ranges[2].type,type);
  }
});

test('multiple wired posts participate in the outer circuit and survive both view conversions',()=>{
  const meterDesign={id:'meter_dual',name:'两量程',...dualRangeMeterDesign('voltmeter')};
  meterDesign.posts[2].mode='ammeter';
  meterDesign.appearance={color:'#32687a',divisions:20,label:'实验'};
  const c={...component('v1','voltmeter',350,300),meterDesign},state=createPreset('free');
  state.components=[component('e1','battery',150,180,5),component('e2','battery',550,180,2),c];
  state.wires=[wire('e1:0','v1:0'),wire('e1:1','v1:1'),wire('e2:0','v1:2'),wire('e2:1','v1:1')].map((w,i)=>({...w,id:`w${i+1}`}));
  for(const mode of ['physical','schematic','physical']){
    if(mode!==state.viewMode)convertView(state,mode);
    const loaded=parseExperiment(serializeExperiment(state,'双量程')).state;
    const meter=loaded.components.find(item=>item.id===c.id);
    assert.deepEqual(meter.meterDesign,meterDesign);
    assert.deepEqual(visibleTerminals(meter,loaded.wires,mode),[1,0,2]);
    const reading=solveCircuit(loaded.components,loaded.wires,loaded.junctions);
    assert.equal(reading.status,'ok');
    near(reading.components.v1.coilCurrent,2/3000);
    near(reading.components.e1.current,-3/12000);
    near(reading.components.e2.current,-2/3000+3/12000);
    assert.equal(meterConnection(meter,loaded.wires).conflict,true);
  }
  const wires=state.wires.filter(w=>w.a!=='e1:0');
  const input=meterConnection(c,wires),reading=solveCircuit(state.components,wires,state.junctions);
  assert.equal(input.positive,2);assert.equal(input.type,'ammeter');
  near(input.range,.001);near(meterValue(c,reading.components.v1,input),2/3000);
});

test('potentiometer taps, isolation switches and selectors change calibration',()=>{
  const design=stockMeterDesign('voltmeter',3);
  design.parts=design.parts.filter(p=>p.type==='movement');
  design.parts.push({id:'t1',type:'rheostat',x:300,y:100,resistance:1000,slider:.25},
    {id:'s1',type:'switch',x:200,y:160,closed:true},{id:'d1',type:'selector',x:270,y:220,position:1});
  design.posts=[...meterPosts(design),{id:'p1',label:'第二量程',x:38,y:65}];
  design.wires=[wire('+','s1:0'),wire('s1:1','d1:0'),wire('d1:1','t1:0'),wire('d1:2','t1:1'),
    wire('t1:1','g1:0'),wire('t1:2','p1'),wire('g1:1','-')];
  const result=analyzeMeterDesign(design);
  near(result.ranges[0].range,.35);near(result.ranges[2].range,.85);
  design.parts.find(p=>p.id==='d1').position=2;
  near(analyzeMeterDesign(design).ranges[0].range,.1);
  design.parts.find(p=>p.id==='s1').closed=false;
  assert.match(analyzeMeterDesign(design).ranges[0].error,/接通/);
  near(analyzeMeterDesign(design).ranges[2].range,.85);
});

test('the physical editor adapter retains distant parts, displaced terminals and freehand wire routes',()=>{
  const design=dualRangeMeterDesign('voltmeter');
  design.parts[0].x=-26000;design.parts[0].y=35000;
  design.posts[0].x=59000;design.posts[0].angle=90;
  design.wires[0].physicalVia=[{x:-24000,y:-12000},{x:52000,y:29000}];
  const reconstructed=boardToBlueprint(blueprintToBoard(design),{type:design.type});
  assert.deepEqual(reconstructed.wires,design.wires);
  assert.deepEqual(analyzeMeterDesign(reconstructed).design,design);
});

test('a mapped face switch changes the solved circuit and survives experimental file round-trips',()=>{
  const meterDesign={id:'meter_surface',name:'面板表',...stockMeterDesign('voltmeter',3)};
  meterDesign.parts.push({id:'s1',type:'switch',x:80,y:-200,closed:true});
  meterDesign.wires.splice(0,1,wire('+','s1:0'),wire('s1:1','r1:0'));
  meterDesign.face=defaultMeterFace(meterPosts(meterDesign));
  meterDesign.face.items.push({...newSurfaceItem('control','f5',485,280),target:'s1',label:'启用'},
    {...newSurfaceItem('text','f6',415,320),text:'测量区'});
  const dial=meterDesign.face.items.find(item=>item.kind==='dial');
  Object.assign(dial,{start:-100,end:80,divisions:10,major:5,marks:'零|中|满'});
  const c={...component('v1','voltmeter',430,160),meterDesign};
  const before=componentTerminal(c,0,'physical');
  meterDesign.face.items.find(item=>item.target==='+').y-=40;
  const modified={...c,meterDesign:structuredClone(meterDesign)};
  assert.ok(componentTerminal(modified,0,'physical').y<before.y);
  const state=createPreset('free');state.components=[component('e1','battery',100,100,1.5),modified];
  state.wires=[{id:'w1',a:'e1:0',b:'v1:0'},{id:'w2',a:'e1:1',b:'v1:1'}];
  const on=solveCircuit(state.components,state.wires);
  near(meterValue(modified,on.components.v1,meterConnection(modified,state.wires)),1.5);
  const art=physicalSymbol(modified,{range:3,meterReading:1.5});
  assert.match(art,/data-meter-control="s1"/);assert.match(art,/data-angle="-10"/);assert.match(art,/>中</);
  modified.meterRuntime=normalizeMeterRuntime(modified,{s1:false});
  assert.deepEqual(modified.meterRuntime,{s1:false});
  const loaded=parseExperiment(serializeExperiment(state,'操作控件')).state;
  assert.deepEqual(loaded.components[1].meterRuntime,{s1:false});
  const off=solveCircuit(loaded.components,loaded.wires);
  assert.equal(off.status,'open');near(off.components.v1.coilCurrent,0);
  assert.ok(meterConnection(loaded.components[1],loaded.wires).error);
});

test('mapped potentiometers and selectors recalibrate the active range',()=>{
  const meterDesign={id:'meter_knobs',name:'调节面板',...stockMeterDesign('voltmeter',3)};
  meterDesign.parts=meterDesign.parts.filter(part=>part.type==='movement');
  meterDesign.parts.push({id:'t1',type:'rheostat',x:60,y:90,resistance:1000,slider:.25},
    {id:'d1',type:'selector',x:150,y:220,position:1});
  meterDesign.wires=[wire('+','d1:0'),wire('d1:1','t1:0'),wire('d1:2','t1:1'),wire('t1:1','g1:0'),wire('g1:1','-')];
  meterDesign.face=defaultMeterFace(meterPosts(meterDesign));
  meterDesign.face.items.push({...newSurfaceItem('control','f5',380,290),target:'t1'},
    {...newSurfaceItem('control','f6',425,290),target:'d1'});
  const meter={...component('v1','voltmeter',250,180),meterDesign};
  const wires=[{id:'w1',a:'e1:0',b:'v1:0'},{id:'w2',a:'e1:1',b:'v1:1'}];
  for(const [settings,resistance] of [[{t1:.25,d1:1},350],[{t1:.5,d1:1},600],[{t1:.5,d1:2},100]]){
    meter.meterRuntime=normalizeMeterRuntime(meter,settings);
    assert.deepEqual(meter.meterRuntime,settings);
    const input=meterConnection(meter,wires),circuit=solveCircuit([component('e1','battery',0,0,.05),meter],wires);
    near(input.resistance,resistance);near(input.range,resistance*.001);
    near(circuit.components.v1.coilCurrent,.05/resistance);
  }
});

test('the editor rejects shorted binding posts, a bypassed movement and reversed movement polarity',()=>{
  const design=stockMeterDesign('voltmeter',3);
  assert.match(analyzeMeterDesign({...design,wires:[...design.wires,wire('+','-')]}).error,/短接/);
  assert.match(analyzeMeterDesign({...design,wires:[...design.wires,wire('g1:0','g1:1')]}).error,/旁路/);
  assert.match(analyzeMeterDesign({...design,wires:[]}).error,/接通/);
  assert.match(analyzeMeterDesign({...design,wires:[wire('+','r1:0'),wire('r1:1','g1:1'),wire('g1:0','-')]}).error,/极性/);
});

test('modified meters load the outer circuit and produce signed calibrated readings',()=>{
  for(const type of ['ammeter','voltmeter']){
    const range=type==='ammeter'?.6:15,c={...component('a1',type,300,100),meterDesign:template(type,range)};
    const state=createPreset('free');state.components=[component('e1','battery',100,250,6),component('r1','resistor',500,100,10),c];
    const loop=type==='ammeter'?[wire('e1:0','a1:0'),wire('a1:1','r1:0'),wire('r1:1','e1:1')]:
      [wire('e1:0','a1:0'),wire('a1:1','e1:1'),wire('e1:0','r1:0'),wire('r1:1','e1:1')];
    state.wires=loop.map((w,i)=>({...w,id:`w${i+1}`}));
    near(meterConnection(c,state.wires).range,range);
    for(const mode of ['schematic','physical','schematic']){
      convertView(state,mode);
      const reopened=parseExperiment(serializeExperiment(state,'卡片')).state;
      const meter=reopened.components.find(item=>item.id===c.id);
      assert.deepEqual(visibleTerminals(meter,reopened.wires,mode),[1,0]);
      const result=solveCircuit(reopened.components,reopened.wires,reopened.junctions);
      assert.equal(result.status,'ok');
      near(result.current,type==='ammeter'?6/(10+1/6):.6+6/15000);
      near(meterValue(meter,result.components.a1),type==='ammeter'?result.current:6);
      const reversed=reopened.wires.map(w=>({...w,a:reverse(w.a),b:reverse(w.b)}));
      near(meterValue(meter,solveCircuit(reopened.components,reversed,reopened.junctions).components.a1),type==='ammeter'?-result.current:-6);
      assert.equal(solveCircuit(reopened.components,[...reopened.wires,{id:'w999',...wire('a1:2','e1:0')}],reopened.junctions).status,'invalid');
    }
  }
});

const reverse=port=>port==='a1:0'?'a1:1':port==='a1:1'?'a1:0':port;

test('local libraries survive exports and stale autosaves, and global libraries survive backup import',()=>{
  const storage=memoryStorage(),store=new ExperimentStore(storage),state=createPreset('free');
  const id=store.save(state,'原实验'),meter=template('voltmeter',3),other=store.save(state,'另一实验');
  store.activate(id);
  store.saveMeter(id,meter);
  const old=new ExperimentStore(storage),snapshot=old.data.experiments.find(e=>e.id===id).state;
  assert.deepEqual(parseExperiment(serializeExperiment(snapshot,'原实验')).state.meterLibrary,[meter]);
  state.components=[{...component('v1','voltmeter',0,0),meterDesign:meter}];
  store.manageMeter(id,'local',meter.id,{move:true});
  old.recover({...snapshot,components:state.components});
  const current=new ExperimentStore(storage);
  assert.deepEqual(current.data.experiments.find(e=>e.id===id).state.meterLibrary,[]);
  assert.equal(current.data.experiments.find(e=>e.id===other).state.meterLibrary,undefined);
  assert.deepEqual(current.data.settings.globalMeters,[meter]);
  const imported=new ExperimentStore(memoryStorage());imported.import(current.data);
  assert.deepEqual(imported.data.settings.globalMeters,[meter]);
  current.manageMeter(other,'global',meter.id);
  assert.deepEqual(current.data.settings.globalMeters,[]);
  assert.deepEqual(current.data.experiments.find(e=>e.id===id).state.components[0].meterDesign,meter);
  assert.equal(normalizeState({...state,meterLibrary:[{...meter,wires:[]}]}),null);
});

import {isSelectorSwitch,isVoltageSource} from './models.js?v=2.12.1-beta.3';
import {socketConnections,componentTerminalIndices} from './terminals.js?v=2.12.1-beta.3';
import {componentTerminal,componentHitBounds,schematicPoint} from './visuals.js?v=2.12.1-beta.3';
import {meterConnection} from './meters.js?v=2.12.1-beta.3';

const meter=c=>c.type==='ammeter'||c.type==='voltmeter';
const ordered=(a,b)=>a.localeCompare(b,undefined,{numeric:true});
const median=values=>{const a=[...values].sort((a,b)=>a-b);return a.length?a[Math.floor(a.length/2)]:0;};

/** Wires, including chains of loose junctions, form one electrical node. */
export function circuitNets(state,{aliasMeterPosts=true}={}) {
  const parent=new Map(),find=key=>{if(!parent.has(key))parent.set(key,key);if(parent.get(key)!==key)parent.set(key,find(parent.get(key)));return parent.get(key);};
  const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(ordered(a,b)<0?b:a,ordered(a,b)<0?a:b);};
  for(const c of state.components){for(const i of componentTerminalIndices(c))find(`${c.id}:${i}`);if(aliasMeterPosts&&meter(c)&&!c.meterDesign)join(`${c.id}:0`,`${c.id}:2`);}
  for(const n of state.junctions)find(`${n.id}:0`);
  for(const w of state.wires)join(w.a,w.b);
  const groups=new Map();for(const key of parent.keys()){const net=find(key);if(!groups.has(net))groups.set(net,[]);groups.get(net).push(key);}
  return {find,groups};
}

export function topologySignature(state) {
  return JSON.stringify([state.components.map(c=>[c.id,c.type]).sort((a,b)=>ordered(a[0],b[0])),state.junctions.map(n=>n.id).sort(ordered),state.wires.map(w=>[w.id,...[w.a,w.b].sort(ordered)]).sort((a,b)=>ordered(a[0],b[0]))]);
}

function reverse(tree) {
  if(tree.kind==='leaf')return {...tree,a:tree.b,b:tree.a,ports:[...tree.ports].reverse()};
  return {...tree,a:tree.b,b:tree.a,children:(tree.kind==='series'?[...tree.children].reverse():tree.children).map(reverse)};
}
const orient=(tree,a)=>tree.a===a?tree:reverse(tree);
function combine(kind,a,b,children) {
  return {kind,a,b,children:children.flatMap(c=>c.kind===kind?c.children:[c]),key:children.map(c=>c.key).sort(ordered).join(',')};
}

/** Series / parallel reduction is structural: an open switch is still a branch. */
function reduceBranches(leaves,start,end) {
  let edges=[...leaves];
  for(let pass=0;pass<leaves.length*2+2;pass++){
    let changed=false;const parallel=new Map();
    for(const edge of edges){const key=[edge.a,edge.b].sort(ordered).join('|');if(!parallel.has(key))parallel.set(key,[]);parallel.get(key).push(edge);}
    edges=[];
    for(const group of parallel.values()){
      if(group.length===1){edges.push(group[0]);continue;}
      const [a,b]=[group[0].a,group[0].b].sort(ordered);edges.push(combine('parallel',a,b,group.map(e=>orient(e,a))));changed=true;
    }
    const incident=new Map();for(const edge of edges)for(const node of [edge.a,edge.b]){if(!incident.has(node))incident.set(node,[]);incident.get(node).push(edge);}
    const node=[...incident.keys()].sort(ordered).find(n=>n!==start&&n!==end&&incident.get(n).length===2&&incident.get(n)[0]!==incident.get(n)[1]);
    if(node){
      const [one,two]=incident.get(node),a=one.a===node?one.b:one.a,b=two.a===node?two.b:two.a;
      if(a!==b){edges=edges.filter(e=>e!==one&&e!==two);edges.push(combine('series',a,b,[orient(one,a),orient(two,node)]));changed=true;}
    }
    if(edges.length===1&&edges[0].a!==edges[0].b&&[edges[0].a,edges[0].b].includes(start)&&[edges[0].a,edges[0].b].includes(end))return orient(edges[0],start);
    if(!changed)break;
  }
  return null;
}

const isMeasurement=tree=>tree.kind==='leaf'?tree.component.type==='voltmeter':tree.children.every(isMeasurement);
const branchSize=tree=>tree.kind==='leaf'?1:tree.children.reduce((sum,child)=>sum+branchSize(child),0);
export const branchOrder=(a,b)=>branchSize(a)-branchSize(b)||ordered(a.key,b.key);
function loadStructure(tree){
  if(!tree)return null;
  if(tree.kind==='leaf')return tree.component.type==='voltmeter'?null:['ammeter','switch','breaker'].includes(tree.component.type)?{kind:'connection',key:tree.key}:tree;
  let children=tree.children.map(loadStructure).filter(Boolean);
  if(tree.kind==='series')children=children.filter(c=>c.kind!=='connection');
  if(!children.length)return {kind:'connection'};
  if(children.length===1)return children[0];
  children=children.flatMap(c=>c.kind===tree.kind?c.children:[c]);
  return {...tree,children};
}
function measure(tree) {
  if(tree.kind==='leaf')return Object.assign(tree,{width:220,above:48,below:82});
  tree.children.forEach(measure);
  if(tree.kind==='series')return Object.assign(tree,{width:tree.children.reduce((n,c)=>n+c.width,0),above:Math.max(...tree.children.map(c=>c.above)),below:Math.max(...tree.children.map(c=>c.below))});
  const main=tree.children.filter(c=>!isMeasurement(c)).sort(branchOrder),meters=tree.children.filter(isMeasurement).sort(branchOrder);
  tree.children=[...main,...meters];tree.offsets=new Map();let above=main[0]?.above??48,below=main[0]?.below??82;
  if(main[0])tree.offsets.set(main[0],0);
  for(const child of main.slice(1)){const y=below+child.above+40;tree.offsets.set(child,y);below=y+child.below;}
  for(const child of meters){const y=-above-child.below-40;tree.offsets.set(child,y);above=-y+child.above;}
  return Object.assign(tree,{width:Math.max(...tree.children.map(c=>c.width))+40,above,below});
}

function angleFor(c,port) {
  // Every leaf is drawn from its first node on the left to its second on the right.
  if(isVoltageSource(c.type)||meter(c)||c.type==='socket')return port===1?0:180;
  return port===0?0:180;
}
function placeOnRail(edge,x,y,first=0){
  const c=edge.component,angle=angleFor(c,edge.ports[first]);
  const rail=schematicPoint({x,y});
  Object.assign(c,rail,{angle});
  const [a,b]=edge.ports.map(index=>componentTerminal(c,index));
  if(a.y===b.y)c.y+=rail.y-a.y;
  else if(c.type==='rheostat'){
    const fixed=edge.ports.find(index=>index!==1);
    if(fixed!==undefined)c.y+=rail.y-componentTerminal(c,fixed).y;
  }
}
function place(tree,x,y,width,anchors) {
  for(const [net,p] of [[tree.a,{x,y}],[tree.b,{x:x+width,y}]]){if(!anchors.has(net))anchors.set(net,[]);anchors.get(net).push(p);}
  if(tree.kind==='leaf'){placeOnRail(tree,x+width/2,y);return;}
  if(tree.kind==='series'){
    let cursor=x;for(const child of tree.children){const span=child.width*width/tree.width;place(child,cursor,y,span,anchors);cursor+=span;}
  }else for(const child of tree.children)place(child,x,y+tree.offsets.get(child),width,anchors);
}

function bridgeTree(branches,start,end) {
  const degree=new Map();for(const e of branches)for(const n of [e.a,e.b])degree.set(n,(degree.get(n)??0)+1);
  for(const edge of [...branches].filter(e=>e.a!==start&&e.a!==end&&e.b!==start&&e.b!==end&&(degree.get(e.a)??0)>2&&(degree.get(e.b)??0)>2).sort((a,b)=>ordered(a.key,b.key))){
    const tree=reduceBranches(branches.filter(e=>e!==edge),start,end);if(tree)return {tree,edge};
  }
  return null;
}
function placeBridge(edge,anchors) {
  const pairs=[];for(const a of anchors.get(edge.a)??[])for(const b of anchors.get(edge.b)??[])pairs.push({a,b,d:Math.hypot(a.x-b.x,a.y-b.y)});pairs.sort((a,b)=>a.d-b.d);
  const pair=pairs[0];if(!pair)return;const c=edge.component;c.x=(pair.a.x+pair.b.x)/2;c.y=(pair.a.y+pair.b.y)/2;
  const scores=[0,90,180,270].map(angle=>{c.angle=angle;const a=componentTerminal(c,edge.ports[0]),b=componentTerminal(c,edge.ports[1]);return {angle,d:Math.hypot(a.x-pair.a.x,a.y-pair.a.y)+Math.hypot(b.x-pair.b.x,b.y-pair.b.y)};});c.angle=scores.sort((a,b)=>a.d-b.d)[0].angle;
}

function distances(edges,start){const found=new Map([[start,0]]),queue=[start];for(const n of queue)for(const e of edges){const next=e.a===n?e.b:e.b===n?e.a:null;if(next!==null&&!found.has(next)){found.set(next,found.get(n)+1);queue.push(next);}}return found;}

/** Layered fallback for bridge circuits, multiple supplies and three-terminal parts. */
function placeGeneral(edges,start,x,y,anchors,nets) {
  const d=distances(edges,start),columns=new Map();
  for(const e of edges){const rank=Math.min(d.get(e.a)??0,d.get(e.b)??0);if(!columns.has(rank))columns.set(rank,[]);columns.get(rank).push(e);}
  let bottom=y,width=220;const rows=new Map();
  for(const [rank,group] of [...columns].sort((a,b)=>a[0]-b[0])){
    group.sort((a,b)=>Number(isMeasurement(a))-Number(isMeasurement(b))||ordered(a.key,b.key));
    group.forEach((e,i)=>{rows.set(e.key,i);e.column=rank;});width=Math.max(width,(rank+1)*220);
  }
  // Barycentric sweeps keep related branches near each other before routing.
  for(let pass=0;pass<6;pass++)for(const group of [...columns.values()].slice().sort((a,b)=>(pass%2?-1:1)*(a[0].column-b[0].column))){
    const center=e=>{const neighbors=edges.filter(other=>other!==e&&(other.a===e.a||other.a===e.b||other.b===e.a||other.b===e.b));return neighbors.length?neighbors.reduce((sum,n)=>sum+rows.get(n.key),0)/neighbors.length:rows.get(e.key);};
    group.sort((a,b)=>center(a)-center(b)||ordered(a.key,b.key));group.forEach((e,i)=>rows.set(e.key,i));
  }
  for(const e of edges){const forward=(d.get(e.a)??0)<=(d.get(e.b)??0),row=rows.get(e.key);placeOnRail(e,x+110+e.column*220,y+row*180,forward?0:1);bottom=Math.max(bottom,y+row*180+82);}
  for(const edge of edges.filter(e=>e.component.type==='spdt')){
    const c=edge.component,neighbors=[1,2].map(index=>edges.filter(e=>e!==edge&&(e.a===nets.find(`${c.id}:${index}`)||e.b===nets.find(`${c.id}:${index}`))).sort((a,b)=>Math.abs(a.component.x-c.x)-Math.abs(b.component.x-c.x))[0]?.component);
    const [one,two]=neighbors;if(!one||!two||one===two||Math.abs(one.x-two.x)>1)continue;
    const p=componentTerminal(c,1),q=componentTerminal(c,2);if((one.y-two.y)*(p.y-q.y)<0)[one.y,two.y]=[two.y,one.y];c.y=(one.y+two.y)/2;
  }
  for(const e of edges)for(const index of meter(e.component)&&!e.component.meterDesign?e.ports:componentTerminalIndices(e.component)){
    const net=nets.find(`${e.key}:${index}`);
    if(!anchors.has(net))anchors.set(net,[]);
    anchors.get(net).push(componentTerminal(e.component,index));
  }
  return {width,bottom};
}

/** Trace the whole circuit before arranging parts: preserve every series chain,
 * parallel branch, measurement branch and independent powered island. */
export function analyzeCircuit(state) {
  const nets=circuitNets(state),edges=state.components.map(c=>{
    const input=meter(c)?meterConnection(c,state.wires):null;
    const indices=componentTerminalIndices(c);
    const positive=input?.positive>=0?input.positive:indices[0]??0;
    const used=indices.filter(index=>state.wires.some(w=>w.a===`${c.id}:${index}`||w.b===`${c.id}:${index}`));
    const common=c.meterDesign?(input.common>=0?input.common:used.find(i=>i!==positive)??positive):1;
    const ports=c.type==='ground'?[0,0]:c.type==='rheostat'&&used.length===2?used.includes(1)?[used.find(i=>i!==1),1]:[0,2]:[positive,common];
    const multiport=['energyMeter','socket','rangeSwitch'].includes(c.type)||((c.meterDesign||['spdt','rheostat','householdKettle'].includes(c.type))&&used.length>2);
    return {kind:'leaf',component:c,key:c.id,a:nets.find(`${c.id}:${ports[0]}`),b:nets.find(`${c.id}:${ports[1]}`),ports,multiport};
  }).sort((a,b)=>ordered(a.key,b.key));
  // Additional posts and plug cords connect layout groups without adding user wires.
  const connectivity=[...edges];
  for(const edge of edges){
    const {component:c,key,ports}=edge;
    if(!meter(c)||c.meterDesign)for(const index of componentTerminalIndices(c).filter(i=>!ports.includes(i))){
      connectivity.push({a:edge.a,b:nets.find(`${key}:${index}`)});
    }
  }
  for(const {socket,appliance} of socketConnections(state.components)?.connections??[]){
    connectivity.push({a:nets.find(`${socket.id}:0`),b:nets.find(`${appliance.id}:0`)});
  }
  const pending=new Set(edges),clusters=[];
  while(pending.size){
    const first=[...pending].find(e=>isVoltageSource(e.component.type))??[...pending][0],connected=distances(connectivity,first.a),cluster=[...pending].filter(e=>connected.has(e.a)||connected.has(e.b));cluster.forEach(e=>pending.delete(e));
    const source=cluster.find(e=>isVoltageSource(e.component.type)&&e.a!==e.b),branches=cluster.filter(e=>e!==source),start=source?.b??first.a,end=source?.a??[...distances(branches,start)].sort((a,b)=>b[1]-a[1]||ordered(a[0],b[0]))[0]?.[0]??first.b;
    const reducible=branches.length&&cluster.every(e=>!e.multiport&&!isSelectorSwitch(e.component.type))&&branches.every(e=>e.a!==e.b),simple=reducible?reduceBranches(branches,start,end):null,bridge=reducible&&!simple?bridgeTree(branches,start,end):null,tree=simple??bridge?.tree;
    const loadTree=loadStructure(tree),kinds=new Set(),visit=t=>{if(!t)return;kinds.add(t.kind);t.children?.forEach(visit);};visit(loadTree);
    // For the textbook classification, ammeters are wires and voltmeters are
    // open measurement branches. Keep the full tree as well: an ammeter may
    // measure the shared feeder of only a subset of the parallel loads.
    const kind=!tree?'general':bridge?'bridge':kinds.has('parallel')?(kinds.has('connection')?'bypassed':kinds.has('series')?'mixed':'parallel'):'series';
    clusters.push({source,branches,edges:cluster,start,end,tree,bridge,kind,loadTree});
  }
  return {nets,clusters};
}

/** Trace nodes first, then place series chains and parallel branches independently of cable shape. */
export function layoutSchematic(state) {
  const {nets,clusters}=analyzeCircuit(state),anchors=new Map();let top=80;
  for(const {source,branches,edges:cluster,start,end,tree,bridge} of clusters){
    let width,bottom;
    if(tree){measure(tree);const y=top+tree.above;place(tree,100,y,tree.width,anchors);if(bridge)placeBridge(bridge.edge,anchors);width=tree.width;bottom=y+tree.below;}
    else {const result=placeGeneral(branches.length?branches:source?[]:cluster,start,100,top+48,anchors,nets);width=result.width;bottom=result.bottom;}
    if(source){const c=source.component;Object.assign(c,{x:100+width/2,y:bottom+100,angle:0});for(const [net,x] of [[start,100],[end,100+width]]){if(!anchors.has(net))anchors.set(net,[]);anchors.get(net).push({x,y:c.y});}bottom=c.y+82;}
    top=bottom+140;
  }
  const adjacent=new Map();for(const w of state.wires)for(const [a,b] of [[w.a,w.b],[w.b,w.a]]){if(!adjacent.has(a))adjacent.set(a,[]);adjacent.get(a).push(b);}
  const byId=new Map(state.components.map(c=>[c.id,c])),used=new Map();
  const floating=new Map();
  let bottom=top;
  for(const keys of nets.groups.values()){
    if(keys.some(key=>byId.has(key.split(':')[0])))continue;
    const orderedKeys=[...keys].sort(ordered);
    for(const [i,key] of orderedKeys.entries())floating.set(key,{x:100+(i%6)*90,y:bottom+Math.floor(i/6)*80});
    bottom+=Math.ceil(orderedKeys.length/6)*80;
  }
  for(const n of [...state.junctions].sort((a,b)=>ordered(a.id,b.id))){
    const key=`${n.id}:0`,loose=floating.get(key);
    if(loose){Object.assign(n,loose);continue;}
    const net=nets.find(key),ports=[],queue=[[key,0]],seen=new Set();let nearest=Infinity;
    for(const [key,depth] of queue){if(seen.has(key)||depth>nearest)continue;seen.add(key);const [id,index]=key.split(':'),c=byId.get(id);if(c){nearest=depth;ports.push(componentTerminal(c,Number(index)));continue;}for(const key2 of adjacent.get(key)??[])queue.push([key2,depth+1]);}
    const locations=anchors.get(net)??ports,x=median(locations.map(p=>p.x)),y=median(ports.length?ports.map(p=>p.y):locations.map(p=>p.y));
    Object.assign(n,{x:Math.round(x/10)*10,y:ports.length?y:Math.round(y/10)*10});
    const position=`${n.x}:${n.y}`,count=used.get(position)??0;used.set(position,count+1);if(count)n.y+=count*24;
    for(let attempt=0;attempt<20;attempt++){const box=state.components.map(componentHitBounds).find(b=>n.x>b.x-10&&n.x<b.x+b.width+10&&n.y>b.y-10&&n.y<b.y+b.height+10);if(!box)break;const candidates=[{x:box.x-20,y:n.y},{x:box.x+box.width+20,y:n.y},{x:n.x,y:box.y-20},{x:n.x,y:box.y+box.height+20}];candidates.sort((a,b)=>Math.hypot(a.x-n.x,a.y-n.y)-Math.hypot(b.x-n.x,b.y-n.y));Object.assign(n,candidates[0]);}
  }
  return nets;
}

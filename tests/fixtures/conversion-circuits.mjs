import {component,createPreset} from '../../dist/models.js';
import {bypassCircuit} from './schematic-editing.mjs';

export function nonPlanarCircuit(){
  const state=createPreset('free');
  state.viewMode='schematic';
  state.components=[component('e1','battery',0,0,6)];
  state.junctions=Array.from({length:6},(_,i)=>({id:`n${i+1}`,x:(i%3)*200,y:Math.floor(i/3)*300}));
  let resistor=0;
  const add=(a,b)=>state.wires.push({id:`w${state.wires.length+1}`,a,b});
  for(let a=1;a<=3;a++)for(let b=4;b<=6;b++){
    const id=`r${++resistor}`;
    state.components.push(component(id,'resistor',0,0,20+resistor));
    add(`${id}:0`,`n${a}:0`);
    add(`${id}:1`,`n${b}:0`);
  }
  add('e1:1','n1:0');
  add('e1:0','n4:0');
  state.nextId=30;
  return state;
}

export function insulatedCrossing(){
  const state=createPreset('free');
  state.viewMode='schematic';
  state.junctions=[
    {id:'n1',x:250,y:280},{id:'n2',x:570,y:280},
    {id:'n3',x:410,y:130},{id:'n4',x:410,y:430},{id:'n5',x:250,y:130},
  ];
  state.wires=[
    {id:'w1',a:'n1:0',b:'n2:0',via:[]},
    {id:'w2',a:'n3:0',b:'n4:0',via:[{x:410,y:280}]},
  ];
  state.nextId=30;
  return state;
}

export function movableObstacle(){
  const state=bypassCircuit();
  state.components.find(c=>c.id==='l1').x=180;
  state.junctions[0].x=100;
  state.components.push(component('r1','resistor',335,100));
  return state;
}

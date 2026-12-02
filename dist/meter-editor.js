import {analyzeMeterDesign,blankMeterDesign,formatMeterNumber,meterBoard,meterDesignLimits,meterKinds,meterPartPorts,meterPorts,meterRanges,meterSpecification,meterUnit,stockMeterDesign} from './meter-design.js?v=2.12.0-beta.1';

const $ = id => document.getElementById(id);
const partNames = {movement:'表头',resistor:'电阻',junction:'接线点'};
const partName = part => part.type==='movement'?'表头 G':`${partNames[part.type]} ${part.id.toUpperCase()}`;
const rangeText = (type,range) => `0–${formatMeterNumber(range)} ${meterUnit(type)}`;
const endNames = {'+':'正接线柱','-':'负接线柱'};
const stockSources = Object.keys(meterKinds).flatMap(type=>meterRanges(type).map((range,index)=>({
  key:`stock:${type}:${index}`,label:`${meterKinds[type]} · ${rangeText(type,range)}`,design:stockMeterDesign(type,range)
})));

export function bindMeterEditor({library,placed,openDialog,confirmAction,save,manage}){
  const dialog=$('meterEditorDialog'),canvas=$('meterCanvas'),source=$('meterSource'),kind=$('meterKind'),name=$('meterName');
  const saveButton=$('saveMeterDesign'),remove=$('removeMeterItem'),properties=$('meterPartProperties'),error=$('meterEditorError');
  const addButtons=[...dialog.querySelectorAll('[data-meter-add]')];
  let design=blankMeterDesign(),sources=[],selection=null,pending=null,drag=null,dirty=false;

  function drawCanvas(){
    const focused=canvas.contains(document.activeElement)?document.activeElement.dataset.meterFocus:null;
    const ends=Object.entries(meterPorts).map(([id,point])=>[id,{...point,label:endNames[id],mark:id==='+'?'+':'−'}]);
    const symbols=design.parts.map(part=>{
      const {id,type,x,y}=part,isNode=type==='junction';
      for(const [index,key] of meterPartPorts(part).entries()){
        const polarity=index===0?'+':'−';
        const terminal=type==='movement'?polarity:index===0?'左':'右';
        ends.push([key,{x:x+(isNode?18:index===0?-49:49),y,label:isNode?partName(part):`${partName(part)} ${terminal}端`,mark:type==='movement'?polarity:''}]);
      }
      const symbol=type==='movement'?'<path d="M-49 0h28m42 0h28"/><circle r="21"/><text y="6">G</text>':
        type==='resistor'?`<path d="M-49 0h24m50 0h24"/><rect x="-25" y="-11" width="50" height="22"/><text y="5">${id.toUpperCase()}</text>`:
          '<path d="M0 0h18"/><circle r="5" fill="currentColor"/>';
      const value=type==='movement'?`${formatMeterNumber(part.resistance)} Ω · ${formatMeterNumber(part.fullScaleMicroamps)} μA`:type==='resistor'?`${formatMeterNumber(part.resistance)} Ω`:'';
      return `<g class="meter-diagram-symbol ${selection?.part===id?'is-selected':''}" data-meter-part="${id}" data-meter-focus="part-${id}" role="button" tabindex="0" aria-label="${partName(part)}" transform="translate(${x} ${y})"><rect class="meter-grab-target" x="${isNode?-12:-35}" y="${isNode?-12:-23}" width="${isNode?24:70}" height="${isNode?24:46}" rx="5"/>${symbol}${value?`<text class="meter-diagram-value" y="39">${value}</text>`:''}</g>`;
    }).join('');
    const points=new Map(ends);
    const wires=design.wires.map(({a,b},index)=>{
      const from=points.get(a),to=points.get(b),path=`M${from.x} ${from.y}L${to.x} ${to.y}`;
      return `<g class="${selection?.wire===index?'is-selected':''}" data-meter-wire="${index}" data-meter-focus="wire-${index}" role="button" tabindex="0" aria-label="导线 ${index+1}，${from.label}至${to.label}"><path class="meter-wire-hit" d="${path}"/><path class="meter-diagram-wire" d="${path}"/></g>`;
    }).join('');
    const ports=ends.map(([id,{x,y,label,mark}])=>`<g class="meter-diagram-end ${pending===id?'is-pending':''}" data-meter-port="${id}" data-meter-focus="port-${id}" role="button" tabindex="0" aria-label="${label}" aria-pressed="${pending===id}" transform="translate(${x} ${y})"><circle class="meter-port-hit" r="15"/><circle class="meter-port-dot" r="5"/>${mark?`<text y="-13">${mark}</text>`:''}</g>`).join('');
    canvas.innerHTML=wires+symbols+ports;
    if(focused)canvas.querySelector(`[data-meter-focus="${focused}"]`)?.focus({preventScroll:true});
  }

  function renderResult(){
    const result=analyzeMeterDesign(design),target=$('meterEditorResult');
    const text=result.error??`量程 ${rangeText(design.type,result.range)} · 内阻 ${formatMeterNumber(result.resistance)} Ω`;
    if(target.textContent!==text)target.textContent=text;
    saveButton.disabled=!!result.error||!name.value.trim();
    return result;
  }

  function renderSelection(){
    const part=design.parts.find(item=>item.id===selection?.part),fields=[];
    remove.disabled=!selection;
    properties.replaceChildren();
    if(part&&part.type!=='junction'){
      const limits=meterDesignLimits;
      fields.push(['resistance',part.type==='movement'?'表头内阻（Ω）':'阻值（Ω）',limits.minResistance,limits.maxResistance]);
      if(part.type==='movement')fields.push(['fullScaleMicroamps','满偏电流（μA）',limits.minCurrent,limits.maxCurrent]);
    }
    for(const [key,label,min,max] of fields){
      const row=document.createElement('label'),input=document.createElement('input');
      row.textContent=label;
      Object.assign(input,{type:'number',step:'any',min,max,value:part[key],required:true});
      input.onchange=()=>{
        if(!input.validity.valid){input.reportValidity();input.value=part[key];return;}
        part[key]=input.valueAsNumber;
        dirty=true;
        drawCanvas();
        renderResult();
      };
      row.append(input);
      properties.append(row);
    }
  }

  function renderDesign(){
    drawCanvas();
    renderSelection();
    renderResult();
    for(const button of addButtons)button.disabled=design.parts.length>=meterDesignLimits.parts||
      (button.dataset.meterAdd==='movement'&&design.parts.some(part=>part.type==='movement'));
  }

  function refreshLibrary(){
    const entries=library(),previous=source.value;
    sources=[{key:'blank',label:'空白画布',design:blankMeterDesign()},...stockSources,...placed(),
      ...entries.map(({key,scope,template})=>({key,label:`${template.name} · ${scope==='global'?'全局':'本实验'}`,design:template}))];
    source.replaceChildren(...sources.map(({key,label})=>new Option(label,key)));
    source.value=sources.some(item=>item.key===previous)?previous:'blank';
    const target=$('meterLibraryItems');
    if(!entries.length){target.textContent='保存后可从元件库添加到画布。';return;}
    const focused=target.contains(document.activeElement)?document.activeElement.dataset.meterAction:null;
    target.replaceChildren(...entries.map(entry=>{
      const {key,scope,template}=entry,{name,type}=template,global=scope==='global';
      const card=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span'),actions=document.createElement('div');
      card.className='meter-library-card';
      title.textContent=name;
      detail.textContent=`${global?'全局':'本实验'} · ${rangeText(type,meterSpecification(template).range)}`;
      actions.className='meter-library-actions';
      for(const [action,label,callback] of [
        ['move',global?'移到本实验':'设为全局',()=>manage(entry,true)],
        ['delete','删除',()=>manage(entry,false)]
      ]){
        const button=document.createElement('button');
        button.type='button';
        button.textContent=label;
        button.dataset.meterAction=`${action}:${key}`;
        button.setAttribute('aria-label',`${label} ${name}`);
        if(action==='delete')button.className='danger-action';
        button.onclick=callback;
        actions.append(button);
      }
      card.append(title,detail,actions);
      return card;
    }));
    if(focused)(target.querySelector(`[data-meter-action="${focused}"]`)??source).focus({preventScroll:true});
  }

  function load(key){
    const starting=sources.find(item=>item.key===key);
    if(!starting)return;
    design={type:starting.design.type,parts:structuredClone(starting.design.parts),wires:structuredClone(starting.design.wires)};
    source.value=key;kind.value=design.type;name.value='';error.textContent='';
    selection=null;pending=null;dirty=false;
    renderDesign();
  }

  function discardThen(callback){
    if(dirty)confirmAction('舍弃当前改装？','此画布上尚未保存的修改将被清除。',callback,'舍弃');
    else callback();
  }
  $('loadMeterSource').onclick=()=>{const key=source.value;discardThen(()=>load(key));};
  $('meterEditorClose').onclick=()=>discardThen(()=>dialog.close());
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(pending){pending=null;drawCanvas();}else discardThen(()=>dialog.close());});
  kind.onchange=()=>{design.type=kind.value;dirty=true;renderResult();};
  name.oninput=()=>{dirty=true;renderResult();};
  $('meterEditorForm').onsubmit=event=>{
    event.preventDefault();
    const result=renderResult();
    if(result.error||saveButton.disabled)return;
    const id=`meter_${globalThis.crypto?.randomUUID?.()??Date.now()+'_'+Math.random().toString(36).slice(2)}`;
    if(save({id,name:name.value.trim(),...result.design}))dialog.close();
  };

  for(const button of addButtons)button.onclick=()=>{
    const type=button.dataset.meterAdd,stem={movement:'g',resistor:'r',junction:'n'}[type];
    let index=1;
    while(design.parts.some(part=>part.id===stem+index))index++;
    const id=stem+index;
    const locations=Array.from({length:16},(_,i)=>({x:140+(i%4)*115,y:55+Math.floor(i/4)*68}));
    const point=locations.find(({x,y})=>design.parts.every(part=>Math.abs(part.x-x)>95||Math.abs(part.y-y)>55))??locations[design.parts.length];
    design.parts.push({id,type,...point,...(type==='junction'?{}:{resistance:100}),...(type==='movement'?{fullScaleMicroamps:1000}:{})});
    selection={part:id};pending=null;dirty=true;renderDesign();
  };
  remove.onclick=()=>{
    if(!selection)return;
    if(selection.part){
      const part=design.parts.find(item=>item.id===selection.part),ports=new Set(meterPartPorts(part));
      design.parts=design.parts.filter(item=>item!==part);
      design.wires=design.wires.filter(({a,b})=>!ports.has(a)&&!ports.has(b));
    }else design.wires.splice(selection.wire,1);
    selection=null;pending=null;dirty=true;renderDesign();
  };

  function activate(target){
    const port=target.closest('[data-meter-port]')?.dataset.meterPort;
    if(port){
      const a=pending,b=port;
      pending=a?null:b;selection=null;
      if(a&&a!==b&&!design.wires.some(w=>(w.a===a&&w.b===b)||(w.a===b&&w.b===a))){
        if(design.wires.length>=meterDesignLimits.wires){$('meterEditorResult').textContent='导线数量已达上限，请先删除一条导线。';drawCanvas();renderSelection();return;}
        design.wires.push({a,b});dirty=true;
      }
    }else{
      const part=target.closest('[data-meter-part]')?.dataset.meterPart,wire=target.closest('[data-meter-wire]')?.dataset.meterWire;
      selection=part?{part}:wire!==undefined?{wire:Number(wire)}:null;
      pending=null;
    }
    renderDesign();
  }
  canvas.addEventListener('click',event=>activate(event.target));
  canvas.addEventListener('keydown',event=>{
    if(['Enter',' '].includes(event.key)&&event.target.dataset.meterFocus){event.preventDefault();activate(event.target);}
    if(['Delete','Backspace'].includes(event.key)&&selection){event.preventDefault();remove.click();}
  });

  function canvasPoint(event){
    const point=canvas.createSVGPoint();point.x=event.clientX;point.y=event.clientY;
    return point.matrixTransform(canvas.getScreenCTM().inverse());
  }
  canvas.addEventListener('pointerdown',event=>{
    const part=design.parts.find(item=>item.id===event.target.closest('[data-meter-part]')?.dataset.meterPart);
    if(!part||!event.isPrimary||event.button!==0)return;
    drag={part,from:canvasPoint(event),x:part.x,y:part.y,pointer:event.pointerId,moved:false};
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.pointer!==event.pointerId)return;
    const point=canvasPoint(event),dx=point.x-drag.from.x,dy=point.y-drag.from.y;
    if(!drag.moved){
      if(Math.hypot(dx,dy)<4)return;
      canvas.setPointerCapture(event.pointerId);drag.moved=true;selection={part:drag.part.id};pending=null;
      renderSelection();
    }
    drag.part.x=Math.max(66,Math.min(meterBoard.width-66,Math.round(drag.x+dx)));
    drag.part.y=Math.max(30,Math.min(meterBoard.height-44,Math.round(drag.y+dy)));
    dirty=true;
    drawCanvas();
  });
  canvas.addEventListener('click',event=>{if(drag?.moved){event.stopImmediatePropagation();drag=null;}},true);
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,event=>{
    if(drag?.pointer!==event.pointerId)return;
    if(type==='pointercancel'||!drag.moved)drag=null;
    else setTimeout(()=>{if(drag?.pointer===event.pointerId)drag=null;},0);
  });

  return {
    open(key='blank'){refreshLibrary();load(sources.some(item=>item.key===key)?key:'blank');openDialog('meterEditorDialog');},
    refresh(){if(dialog.open)refreshLibrary();},
    showError(message){error.textContent=message;},
    close(){dialog.close();}
  };
}

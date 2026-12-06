import {component,createPreset,definitions,rangeSwitchThrows} from './models.js?v=2.12.1-beta.2';
import {analyzeMeterDesign,basicMeterPart,blankMeterDesign,commonMeterPost,dualRangeMeterDesign,formatMeterNumber,meterControlPart,meterDesignLimits,meterKinds,meterPartComponent,meterPartLabel,meterPartPrefixes,meterPartTypes,meterPosts,meterRanges,meterSpecification,meterUnit,partSettings,stockMeterDesign} from './meter-design.js?v=2.12.1-beta.2';
import {defaultMeterFace,faceLimit,isControl,newSurfaceItem,surfaceIndicators,surfaceKinds} from './meter-face.js?v=2.12.1-beta.2';
import {mountedIndicatorArt,physicalSymbol,physicalThumbnail} from './physical.js?v=2.12.1-beta.2';
import {applyMeterControl,meterControlOption,meterControlOptions,meterScaleParameters,physicalPartType} from './meter-controls.js?v=2.12.1-beta.2';
import {dialIssue,openDialEditor} from './meter-dial-editor.js?v=2.12.1-beta.2';
import {meterDialState} from './meters.js?v=2.12.1-beta.2';
import {appliancePlugPins,componentTerminalIndices,minimumSwitchThrows,socketFields} from './terminals.js?v=2.12.1-beta.2';
import {routeCircuit} from './layout.js?v=2.12.1-beta.2';
import {layoutSchematic} from './topology.js?v=2.12.1-beta.2';
import {symbol,thumbnail} from './symbols.js?v=2.12.1-beta.2';
import {defaultMeterSymbol,editableMeterSymbol,meterSymbolSides,newSymbolItem,symbolItemArt,symbolItemExtents,symbolItemKinds,symbolItemLimit} from './meter-symbol.js?v=2.12.1-beta.2';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rangeText=({type,range})=>`0–${formatMeterNumber(range)} ${meterUnit(type)}`;
const modes=Object.entries(meterKinds);
const sources=modes.flatMap(([type,name])=>[
  {key:`stock:${type}:dual`,label:`${name} · 双量程`,design:dualRangeMeterDesign(type)},
  ...meterRanges(type).map((range,i)=>({key:`stock:${type}:${i}`,label:`${name} · ${rangeText({type,range})}`,design:stockMeterDesign(type,range)}))
]);
const identity=(prefix,items)=>{let n=1;while(items.some(item=>item.id===prefix+n))n++;return prefix+n;};
const spatial=({x,y,angle})=>({x,y,...(angle?{angle}:{})});
const freeBoard=()=>createPreset('free');
const partChoice=part=>[part.id,`${meterPartTypes[part.type]} ${meterPartLabel(part)}`];
const unbound=['','未绑定'];

function internalPart(part){
  return {...meterPartComponent(part),meterPart:part.type,meterName:part.name};
}
function postPart(post,id){return {...component(id,'ground',post.x,post.y,undefined,post.angle??0),meterPost:{id:post.id,label:post.label,mode:post.mode,common:post.common}};}
function surfacePart(item){return {...component(item.id,'ground',item.x,item.y,undefined,item.angle),surfaceItem:item};}
export function blueprintToBoard(design){
  const board=freeBoard(),posts=meterPosts(design);
  board.components=[...design.parts.filter(part=>part.type!=='junction').map(internalPart),...posts.map((post,i)=>postPart(post,`k${i+1}`))];
  board.junctions=design.parts.filter(part=>part.type==='junction').map(({id,x,y})=>({id,x,y}));
  const endpoint=key=>key.includes(':')?key:`k${posts.findIndex(post=>post.id===key)+1}:0`;
  board.wires=design.wires.map(({a,b,physicalVia,via},i)=>({id:`w${i+1}`,a:endpoint(a),b:endpoint(b),...(physicalVia?{physicalVia}: {}),...(via?{via}:{})}));
  const poses=[...design.parts.map(part=>[part.id,part.schematic]),...posts.map((post,index)=>[`k${index+1}`,post.schematic])].filter(([,pose])=>pose);
  board.meterLayouts=poses.length?{schematic:Object.fromEntries(poses)}:{};
  board.nextId=Math.max(20,...board.junctions.map(node=>Number(node.id.slice(1))+1));
  return board;
}
export function boardToBlueprint(board,fields){
  const viewPose=item=>{
    const pose=mode=>board.viewMode===mode?spatial(item):board.meterLayouts?.[mode]?.[item.id];
    const schematic=pose('schematic');
    return {...(pose('physical')??spatial(item)),...(schematic?{schematic:spatial(schematic)}:{})};
  };
  const posts=board.components.filter(c=>c.meterPost).map(c=>({...c.meterPost,...viewPose(c)}));
  const parts=[...board.components.filter(c=>c.meterPart).map(c=>{
    const {id,meterPart:type,meterName:name,value:resistance,fullScaleMicroamps,closed,slider,position,throws}=c;
    return {id,type,...viewPose(c),...(name?{name}:{}),...(!basicMeterPart(type)?{settings:partSettings({type},c)}:{}),...(['resistor','movement','rheostat'].includes(type)?{resistance}:{}),
      ...(type==='movement'?{fullScaleMicroamps}:{}),...(type==='switch'?{closed}:{}),...(type==='rheostat'?{slider}:{}),
      ...(type==='selector'?{position}:{}),...(type==='rangeSwitch'?{position,throws}:{})};
  }),...board.junctions.map(j=>({id:j.id,...viewPose(j),type:'junction'}))];
  const keys=new Map(board.components.filter(c=>c.meterPost).map(c=>[`${c.id}:0`,c.meterPost.id]));
  const wires=board.wires.map(({a,b,physicalVia,via})=>({a:keys.get(a)??a,b:keys.get(b)??b,...(physicalVia?{physicalVia}:{}),...(via?{via}:{})}));
  return {...fields,parts,posts,wires};
}
export function switchMeterWiringView(board,mode){
  if(mode===board.viewMode)return;
  const items=[...board.components,...board.junctions],layouts=board.meterLayouts??={};
  layouts[board.viewMode]=Object.fromEntries(items.map(item=>[item.id,spatial(item)]));
  const saved=layouts[mode];
  for(const item of items){
    const pose=saved?.[item.id];
    if(pose)Object.assign(item,pose,'angle' in item?{angle:pose.angle??0}:{});
  }
  board.viewMode=mode;
  if(mode==='schematic'&&!saved&&board.wires.length)layoutSchematic(board);
  const route=mode==='schematic'?'via':'physicalVia';
  for(const wire of board.wires)if(![wire.a,wire.b].every(key=>saved?.[key.split(':')[0]]))delete wire[route];
  routeCircuit(board,mode,{force:mode==='schematic'&&!saved,preserveSchematic:!!saved,preservePhysical:!!saved});
}
function symbolPart(item){return {...component(item.id,'ground',item.x,item.y,undefined,item.angle),symbolItem:item};}
function symbolToBoard(artwork){return {...freeBoard(),viewMode:'schematic',components:artwork.items.map(symbolPart)};}
function faceToBoard(face){return {...freeBoard(),components:face.items.map(surfacePart)};}
function boardToFace(board){return {items:board.components.map(c=>({...c.surfaceItem,x:c.x,y:c.y,angle:c.angle}))};}

export const designPartName=c=>c.symbolItem?(symbolItemKinds[c.symbolItem.kind]??'手绘线条'):c.surfaceItem?surfaceKinds[c.surfaceItem.kind]:c.meterPost?`接线柱 ${c.meterPost.label}`:meterPartTypes[c.meterPart];
export const designPartLabel=c=>c.meterPost?c.meterPost.label:c.surfaceItem?'':meterPartLabel({type:c.meterPart,id:c.id,name:c.meterName});
export function designPartDetail(c){
  if(c.meterPart==='movement')return `${formatMeterNumber(c.value)} Ω · ${formatMeterNumber(c.fullScaleMicroamps)} μA`;
  if(c.meterPart==='rheostat'||c.meterPart==='resistor')return `${formatMeterNumber(c.value)} Ω`;
  if(c.meterPart==='switch')return c.closed?'闭合':'断开';
  if(['selector','rangeSwitch'].includes(c.meterPart))return `C → ${c.position}`;
  return '';
}

export function bindMeterEditor({library,placed,confirmAction,save,manage,capture,enter,change,openDialog,toast}){
  const sessions=new Map();
  let session=null,libraryPage=false;
  const refresh=()=>{if($('meterSettingsDialog').open)overviewPanel($('meterSettingsContent'));};
  const available=()=>[{key:'blank',label:'空白画布',design:blankMeterDesign()},...sources,...placed(),...library().map(entry=>({key:entry.key,label:`${entry.template.name} · ${entry.scope==='global'?'全局':'本实验'}`,name:entry.template.name,design:entry.template}))];
  function blueprint(){
    const {type,appearance,symbolSpec}=session;
    const design=boardToBlueprint(session.inside.state,{type,...(appearance?{appearance}:{})});
    if(!session.symbol){if(symbolSpec)design.symbol=symbolSpec;return design;}
    const posts=meterPosts(design);
    design.symbol={items:session.symbol.state.components.map(c=>{
      const item={...c.symbolItem,x:c.x,y:c.y,angle:c.angle};
      if(item.kind==='jack'&&!posts.some(post=>post.id===item.target))item.target=null;
      if(item.kind==='control'&&!meterControlOption(design.parts.find(part=>part.id===item.target),item.field)){item.target=null;delete item.field;}
      return item;
    })};
    return design;
  }
  function initialFace(design){
    return session.source==='blank'?{items:[]}:defaultMeterFace(meterPosts(design),session.appearance,design.parts);
  }
  function surface(){
    const design=blueprint(),posts=meterPosts(design),face=boardToFace(session.face.state);
    for(const item of face.items){
      if(item.kind==='jack'&&!posts.some(post=>post.id===item.target))item.target=null;
      if(item.kind==='indicator'&&!design.parts.some(part=>part.id===item.target&&surfaceIndicators.has(part.type)))item.target=null;
      if(item.kind==='control'&&!meterControlOption(design.parts.find(part=>part.id===item.target),item.field)){item.target=null;delete item.field;}
      if(item.kind==='dial'&&item.target&&!design.parts.some(part=>part.id===item.target&&part.type==='movement'))item.target=null;
      if(item.kind==='dial'&&!item.scale?.expression?.trim())delete item.scale;
    }
    return face;
  }
  function park(){if(session)session[session.layer]=capture();}
  function show(layer,{fit=false}={}){
    if(layer==='face'){
      const design=blueprint();
      session.face??={state:faceToBoard(initialFace(design))};
      session.facePreview=null;
    }
    if(layer==='symbol'&&!session.symbol){
      const design=blueprint();
      if(!design.symbol&&session.source==='blank')session.symbol={state:symbolToBoard({items:[]}),camera:{x:0,y:0}};
      else{
        design.face=session.face?surface():initialFace(design);
        const indices=componentTerminalIndices({type:design.type,meterDesign:design},'schematic');
        const artwork=editableMeterSymbol(design.symbol??defaultMeterSymbol(design.type),meterPosts(design),indices,commonMeterPost(design));
        session.symbol={state:symbolToBoard(artwork),camera:{x:0,y:0}};
      }
    }
    if(layer!=='inside')session.facePreview=null;
    session.layer=layer;enter(session[layer],{fit});park();
  }
  function load(entry){
    session.name=entry.name??'';session.type=entry.design.type;session.source=entry.key;
    session.appearance=entry.design.appearance;
    session.symbolSpec=entry.design.symbol;
    session.symbol=null;
    session.inside={state:blueprintToBoard(entry.design)};
    session.insideViews={};
    session.face=entry.design.face?{state:faceToBoard(structuredClone(entry.design.face))}:null;
    session.dirty=false;libraryPage=false;
    show('inside',{fit:true});
    refresh();
  }
  function requestLoad(entry){
    if(!entry)return;
    if(session.dirty)confirmAction('载入其他电表？','当前有尚未保存的改装。',()=>load(entry),'载入');
    else load(entry);
  }
  function commit(update){
    park();
    const design=blueprint();
    design.face=session.face?surface():initialFace(design);
    const issue=design.face.items.map(item=>dialIssue(item,design)).find(Boolean);
    if(issue){toast(issue);return;}
    const result=analyzeMeterDesign(design),name=session.name.trim();
    if(!name||result.error){toast(result.error??'请输入电表名称');return;}
    const origin=update?library().find(entry=>entry.key===session.source):null;
    if(update&&!origin)return;
    const id=origin?.template.id??`meter_${globalThis.crypto?.randomUUID?.()??Date.now()+'_'+Math.random().toString(36).slice(2)}`;
    if(!save({id,name,...result.design},origin))return;
    Object.assign(session,{name,source:origin?.key??`local:${id}`,dirty:false});refresh();
  }
  function artworkPreview(c){
    if((!c.surfaceItem&&!c.symbolItem)||!session)return undefined;
    if(!session.facePreview){const design=blueprint();session.facePreview={design,spec:analyzeMeterDesign(design)};}
    const {design,spec}=session.facePreview,item=c.surfaceItem??c.symbolItem,meter={id:`preview-${c.id}`,meterDesign:design};
    const part=meterControlPart(meter,item.target,item.field);
    const post=design.posts.find(post=>post.id===item.target);
    if(c.symbolItem)return {part,post};
    const options={type:spec.type??session.type,range:spec.range??1,ratio:0,uncalibrated:spec.uncalibrated,
      previewProfiles:item.profiles?.slice(0,item.visibleProfiles??1)};
    const dial=item.kind==='dial'?meterDialState(meter,item,options):null;
    return {...dial,part,post,indicatorMarkup:mountedIndicatorArt(meter,item)};
  }
  function add(key,point,board,shape){
    if(session.layer==='symbol'){
      if(!Object.hasOwn(symbolItemKinds,key)||board.components.length>=symbolItemLimit)return null;
      const item=newSymbolItem(key,identity('s',board.components),point.x,point.y);
      if(shape?.width!==undefined)Object.assign(item,{width:shape.width,angle:shape.angle,...(shape.height!==undefined?{height:shape.height}:{})});
      const design=blueprint();
      if(key==='jack')item.target=meterPosts(design).find(post=>!board.components.some(c=>c.symbolItem.target===post.id&&c.symbolItem.kind==='jack'))?.id??null;
      if(key==='control')item.target=design.parts.find(isControl)?.id??null;
      return symbolPart(item);
    }
    if(session.layer==='face'){
      if(!Object.hasOwn(surfaceKinds,key)||board.components.length>=faceLimit)return null;
      const item=newSurfaceItem(key,identity('f',board.components),point.x,point.y);
      const design=blueprint();
      if(key==='dial'){
        const heads=design.parts.filter(part=>part.type==='movement');
        item.target=heads.find(part=>!board.components.some(c=>c.surfaceItem.kind==='dial'&&c.surfaceItem.target===part.id))?.id??heads[0]?.id??null;
      }
      if(key==='jack')item.target=design.posts.find(post=>!board.components.some(c=>c.surfaceItem.kind==='jack'&&c.surfaceItem.target===post.id))?.id??null;
      if(key==='indicator')item.target=design.parts.find(part=>surfaceIndicators.has(part.type)&&!board.components.some(c=>c.surfaceItem.kind==='indicator'&&c.surfaceItem.target===part.id))?.id??null;
      return surfacePart(item);
    }
    const items=board.components.filter(c=>c.meterPart);
    if(key==='post'){
      const posts=board.components.filter(c=>c.meterPost);
      if(posts.length>=meterDesignLimits.posts)return null;
      const id=identity('p',posts.map(c=>c.meterPost));
      return postPart({id,label:`P${id.slice(1)}`,x:point.x,y:point.y},identity('k',board.components));
    }
    if(!Object.hasOwn(meterPartTypes,key)||key==='junction'||items.length+board.junctions.length>=meterDesignLimits.parts)return null;
    const type=key==='spdt'?'selector':key,definition=definitions[key];
    const prefix=meterPartPrefixes[type]??definition.idPrefix??definition.prefix[0].toLowerCase();
    // k-prefixed IDs are reserved for the canvas proxies of the separate binding-post list.
    const base=prefix==='k'?'z':prefix,labels=new Set(items.map(designPartLabel));
    let number=1;
    while(board.components.some(c=>c.id===base+number)||labels.has(meterPartLabel({type,id:base+number})))number++;
    const id=base+number;
    return internalPart({id,type,...point,...(['movement','resistor','rheostat'].includes(type)?{resistance:100}:{}),fullScaleMicroamps:1000,closed:true,position:1,throws:rangeSwitchThrows.default,slider:.5});
  }
  function cards(){
    if(session.layer==='symbol')return Object.entries(symbolItemKinds).map(([key,name])=>{
      const item=newSymbolItem(key,'s0',0,0);
      if(key==='text')item.text='Aa';
      if(key==='jack')item.showLabel=false;
      const [left,top,right,bottom]=symbolItemExtents(item);
      const view=[left-8,top-8,right-left+16,bottom-top+16].join(' ');
      return {key:`meter:${key}`,name,thumb:`<svg class="component-symbol" viewBox="${view}" aria-hidden="true">${symbolItemArt(item,{editor:true})}</svg>`};
    });
    const face=session.layer==='face';
    const schematic=!face&&session.inside.state.viewMode==='schematic';
    const entries=face?Object.entries(surfaceKinds):[['post','接线柱'],...Object.entries(meterPartTypes).filter(([key])=>!['junction','selector'].includes(key))];
    return entries.map(([key,name])=>{
      const item=face?newSurfaceItem(key,'f0',0,0):null;
      const special=face||key==='post'||key==='movement';
      let thumb;
      if(special){
        const model=item?surfacePart(item):key==='post'?postPart({id:'+',label:'+',x:0,y:0},'k0'):internalPart({id:'g0',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000});
        const art=schematic?`<g class="component-symbol">${symbol(model,{thumbnail:true})}</g>`:physicalSymbol(model,{thumbnail:true});
        thumb=`<svg viewBox="${item?.kind==='case'?'-128 -88 256 176':'-61 -58 122 116'}" aria-hidden="true">${art}</svg>`;
      }else thumb=schematic?thumbnail(physicalPartType(key)):physicalThumbnail(physicalPartType(key),`meter-${key}`);
      return {key:`meter:${key}`,name,thumb};
    });
  }
  let choiceId=0;
  function makeField(container,label,item,key,options,assign){
    if(options.choices?.length===2){
      const row=document.createElement('div'),caption=document.createElement('span'),group=document.createElement('div');
      const name=`meter-choice-${++choiceId}`;
      row.className=options.wide?'meter-choice-field meter-field-wide':'meter-choice-field';
      caption.textContent=label;
      group.className='segmented-options';
      group.setAttribute('role','radiogroup');
      group.setAttribute('aria-label',label);
      for(const [value,text] of options.choices){
        const choice=document.createElement('label'),radio=document.createElement('input'),contents=document.createElement('span');
        Object.assign(radio,{type:'radio',name,value:String(value),checked:String(item[key]??'')===String(value)});
        contents.textContent=text;
        choice.append(radio,contents);group.append(choice);
      }
      group.onchange=event=>assign(event.target.value);
      row.append(caption,group);container.append(row);
      return group;
    }
    const row=document.createElement('label'),control=document.createElement(options.choices?'select':'input');
    row.textContent=label;control.setAttribute('aria-label',label);
    if(options.wide)row.classList.add('meter-field-wide');
    if(options.choices)control.replaceChildren(...options.choices.map(([value,name])=>new Option(name,value)));
    else if(options.min!==undefined){
      Object.assign(control,{type:'number',step:options.integer?1:'any',required:!options.optional});
      if(!options.valid)Object.assign(control,{min:options.min,max:options.max});
    }
    else if(options.color)control.type='color';
    else control.maxLength=options.maxLength??60;
    control.value=item[key]??'';
    if(options.placeholder)control.placeholder=options.placeholder;
    control.onchange=()=>{
      if(!control.checkValidity()||(options.valid&&!options.valid(control.valueAsNumber))){control.reportValidity();control.value=item[key]??'';return;}
      assign(options.min===undefined?control.value:options.optional&&control.value===''?null:control.valueAsNumber);
    };
    row.append(control);container.append(row);return control;
  }
  function overviewPanel(panel){
    const entries=library(),active=entries.find(entry=>entry.key===session.source),design=blueprint(),result=analyzeMeterDesign(design);
    const face=session.face?surface():initialFace(design);
    const issue=face.items.map(item=>dialIssue(item,design)).find(Boolean);
    panel.innerHTML=`<div class="meter-design-nav"><button type="button" id="meterDesignTab" aria-pressed="${!libraryPage}">当前设计</button><button type="button" id="meterLibraryTab" aria-pressed="${libraryPage}">已保存电表</button></div><div id="meterSettingsBody"></div>`;
    $('meterDesignTab').onclick=()=>{libraryPage=false;refresh();};$('meterLibraryTab').onclick=()=>{libraryPage=true;refresh();};
    const body=$('meterSettingsBody');
    if(libraryPage){
      body.innerHTML=entries.length?entries.map(({key,scope,template})=>`<div class="meter-entry"><strong>${esc(template.name)}</strong><small>${scope==='global'?'全局':'本实验'} · ${meterSpecification(template).ranges.filter(range=>range?.range).map(rangeText).join(' / ')}</small><div class="property-actions"><button data-entry="${key}" data-action="load">编辑</button><button data-entry="${key}" data-action="move">${scope==='global'?'移到本实验':'设为全局'}</button><button data-entry="${key}" data-action="delete">删除</button></div></div>`).join(''):'<p class="node-instructions">已保存的电表会出现在这里。</p>';
      body.onclick=event=>{
        const button=event.target.closest('[data-entry]'),entry=entries.find(item=>item.key===button?.dataset.entry);
        if(!entry)return;
        if(button.dataset.action==='load')requestLoad(available().find(item=>item.key===entry.key));
        else if(manage(entry,button.dataset.action==='move')&&session.source===entry.key){session.source=`${entry.scope==='local'?'global':'local'}:${entry.template.id}`;refresh();}
      };
      return;
    }
    body.innerHTML='<div class="meter-settings-grid"><section class="meter-dialog-section"><h3>改装起点</h3><div class="meter-fields" id="meterSourceFields"></div><button id="loadMeterSource" class="button secondary" type="button">载入设计</button><h3 class="meter-symbol-section-title">电路图符号</h3><button id="openMeterSymbolSettings" class="button secondary" type="button">编辑符号</button></section><section class="meter-dialog-section"><h3>保存到元件库</h3><div class="meter-fields" id="meterSaveFields"></div><h4>设计检查</h4><div class="meter-calibration" id="meterEditorResult" role="status"></div><div class="confirm-actions meter-save-actions"></div></section></div>';
    $('openMeterSymbolSettings').onclick=()=>{
      $('meterSettingsDialog').close();park();show('symbol',{fit:!session.symbol});
    };
    const choices=available();
    const source=makeField($('meterSourceFields'),'选择设计',session,'source',{choices:choices.map(entry=>[entry.key,entry.label]),wide:true},()=>{});
    source.id='meterSource';
    const input=makeField($('meterSaveFields'),'电表名称',session,'name',{maxLength:60,wide:true},()=>{});input.id='meterName';
    $('loadMeterSource').onclick=()=>requestLoad(choices.find(entry=>entry.key===source.value));
    const target=$('meterEditorResult');
    const conditional=face.items.some(item=>item.profiles?.some(profile=>profile.rules.length));
    target.innerHTML=issue||result.error?esc(issue||result.error):conditional?'已配置刻度显示条件，投入实验后随接线和元件状态更新。':
      result.ranges?.some(range=>range?.range)?result.ranges.map((range,i)=>i===commonMeterPost(design)?'':`<div><strong>${esc(design.posts[i].label)}</strong><span>${range?.range?`${rangeText(range)} · ${formatMeterNumber(range.resistance)} Ω`:esc(range?.error??'未校准')}</span></div>`).join(''):'设计可保存。';
    const actions=body.querySelector('.meter-save-actions');
    actions.innerHTML=`${active?'<button class="button primary" id="updateMeterDesign" type="button">保存修改</button>':''}<button class="button ${active?'secondary':'primary'}" id="saveMeterDesign" type="button">${active?'另存为新电表':'保存到本实验'}</button>`;
    const buttons=()=>{$('saveMeterDesign').disabled=!session.name.trim()||!!(issue||result.error);if(active)$('updateMeterDesign').disabled=$('saveMeterDesign').disabled||!session.dirty;};
    input.oninput=()=>{session.name=input.value;session.dirty=true;buttons();};
    $('saveMeterDesign').onclick=()=>commit(false);if(active)$('updateMeterDesign').onclick=()=>commit(true);
    buttons();
  }
  function controlMapping(fields,item,design){
    const controls=design.parts.filter(isControl);
    makeField(fields,'绑定内部元件',item,'target',{choices:[unbound,...controls.map(partChoice)]},value=>change(()=>{
      item.target=value||null;delete item.field;
    }));
    const part=controls.find(part=>part.id===item.target),options=meterControlOptions(part);
    if(options.length)makeField(fields,'映射操作',{field:meterControlOption(part,item.field)?.key},'field',
      {choices:options.map(option=>[option.key,option.label])},value=>change(()=>{item.field=value;}));
    return part;
  }
  function symbolProperties(fields,c,f,n,color){
    const item=c.symbolItem,board=capture().state,design=blueprint();
    for(const [key,label,min,max] of [['x','横坐标',-1e7,1e7],['y','纵坐标',-1e7,1e7],['angle','旋转角度（°）',-360,360]]){
      makeField(fields,label,c,key,{min,max},value=>change(()=>{c[key]=value;}));
    }
    const paint=(label,key,allowNone=false)=>{
      const modes=[['auto','跟随主题'],...(allowNone?[['none','透明']]:[]),['custom','自定义']];
      const mode=item[key].startsWith('#')?'custom':item[key];
      makeField(fields,label,{mode},'mode',{choices:modes},value=>change(()=>{
        item[key]=value==='custom'?(key==='fill'?'#fdfcff':'#8c78ac'):value;
      }));
      if(mode==='custom')color(`${label}颜色`,key);
    };
    const toggle=(label,key)=>makeField(fields,label,{value:String(item[key])},'value',
      {choices:[['true','是'],['false','否']]},value=>change(()=>{item[key]=value==='true';}));
    if(item.kind==='control'){
      const part=controlMapping(fields,item,design);
      f('控件外观','style',{choices:[['widget','显示控件'],['region','透明操作区域']]});
      f('控件标注','label',{maxLength:32});
      n('控件宽度','width',18,480);
      if(item.style==='widget')color('控件颜色','color');
      else n('操作区域高度','height',10,480);
      if(part?.type==='rangeSwitch')f('档位名称（用 | 分隔）','detentLabels',{maxLength:180,wide:true,placeholder:'×1 | ×10 | ×100'});
    }else if(item.kind==='jack'){
      const used=new Set(board.components.filter(other=>other!==c&&other.symbolItem.kind==='jack').map(other=>other.symbolItem.target));
      f('绑定内部接线柱','target',{choices:[unbound,...meterPosts(design).filter(post=>!used.has(post.id)).map(post=>[post.id,post.label])]},value=>value||null);
      f('导线离开方向','direction',{choices:Object.entries(meterSymbolSides)});
      n('接线柱半径','radius',2,40);
      toggle('显示接线柱标记','showLabel');
      if(item.showLabel)f('自定义标记','label',{maxLength:32,placeholder:'默认使用内部接线柱标记'});
      paint('接线柱描边','stroke');
    }else if(item.kind==='text'){
      f('文字','text',{maxLength:100,wide:true});n('字号','size',5,180);
      f('字重','weight',{choices:[['normal','常规'],['bold','粗体']]});
      f('文字对齐','align',{choices:[['start','左对齐'],['middle','居中'],['end','右对齐']]});
      paint('文字用色','stroke');
    }else{
      if(item.kind!=='path')n('宽度','width',2,4000);
      if(item.kind==='rect'||item.kind==='ellipse')n('高度','height',2,4000);
      if(item.kind==='path')toggle('闭合线条','closed');
      n('线宽','strokeWidth',.5,32);
      f('线型','dash',{choices:[['solid','实线'],['dashed','虚线'],['dotted','点线']]});
      paint('描边','stroke');
      if(item.kind!=='line'&&(item.kind!=='path'||item.closed))paint('填充','fill',true);
    }
    const order=document.createElement('div'),index=board.components.indexOf(c);
    order.className='property-actions meter-field-wide';
    for(const [step,label] of [[1,'上移一层'],[-1,'下移一层']]){
      const button=document.createElement('button');button.type='button';button.textContent=label;
      const next=index+step;
      button.disabled=next<0||next>=board.components.length;
      button.onclick=()=>change(()=>{[board.components[index],board.components[next]]=[board.components[next],c];});
      order.append(button);
    }
    fields.append(order);
  }
  function itemProperties(panel,c,actions){
    panel.innerHTML=`<div class="selected-info"><div><strong>${esc(designPartName(c))}</strong></div></div><div class="meter-fields"></div><div class="property-actions"><button type="button" id="rotateComponent">旋转 90°</button><button type="button" id="deleteSelected">删除</button></div>`;
    const fields=panel.querySelector('.meter-fields'),item=c.symbolItem??c.surfaceItem??c.meterPost??c;
    const f=(label,key,options,convert=value=>value)=>makeField(fields,label,item,key,options,value=>change(()=>{item[key]=convert(value);}));
    const n=(label,key,min,max,integer=false)=>f(label,key,{min,max,integer});
    const color=(label,key)=>f(label,key,{color:true});
    if(c.symbolItem){
      symbolProperties(fields,c,f,n,color);
      const copy=document.createElement('button');
      copy.type='button';copy.textContent='复制';copy.title='复制图形 (Ctrl+D)';copy.onclick=actions.duplicate;
      panel.querySelector('#deleteSelected').before(copy);
    }else if(c.meterPost){
      f('接线柱标记','label',{maxLength:16},value=>value.trim()||item.label);
    }else if(c.surfaceItem){
      const design=blueprint();
      if(item.kind!=='indicator'||!item.target)color(item.kind==='dial'?'盘面颜色':'颜色','color');
      if(item.kind==='case'){n('宽度','width',30,1200);n('高度','height',30,1200);n('圆角','corner',0,100);}
      if(item.kind==='dial'){
        n('表盘半径','radius',12,400);
        f('表盘字样','label',{maxLength:28});
        color('默认刻度颜色','ink');color('指针颜色','needle');
        const advanced=document.createElement('button');advanced.type='button';advanced.className='button secondary meter-field-wide';
        advanced.id='dialAdvancedButton';advanced.textContent='高级设置';
        advanced.onclick=()=>openDialEditor({item,design,makeField,openDialog,apply:next=>change(()=>{c.surfaceItem=next;})});
        fields.append(advanced);
      }
      if(item.kind==='text'){f('文字','text',{maxLength:60});n('字号','size',5,100);}
      if(item.kind==='control'){
        const part=controlMapping(fields,item,design);
        f('控件标注','label',{maxLength:20});n('控件宽度','width',30,300);
        if(part?.type==='rangeSwitch')f('档位名称（用 | 分隔）','detentLabels',{maxLength:180,wide:true,placeholder:'×1 | ×10 | ×100'});
      }
      if(item.kind==='indicator'){
        f('绑定内部实物元件','target',{choices:[unbound,...design.parts.filter(part=>surfaceIndicators.has(part.type)).map(partChoice)]},value=>value||null);
        n('实物大小','size',12,400);
      }
      if(item.kind==='jack'){
        const used=new Set(capture().state.components.filter(other=>other.id!==c.id&&other.surfaceItem?.kind==='jack').map(other=>other.surfaceItem.target));
        f('绑定内部接线柱','target',{choices:[unbound,...design.posts.filter(post=>!used.has(post.id)).map(post=>[post.id,post.label])]},value=>value||null);
        n('接线柱半径','radius',4,40);
      }
    }else{
      f('元件标记','meterName',{maxLength:16,placeholder:designPartLabel(c)});
      if(c.meterPart==='rangeSwitch'){
        const min=minimumSwitchThrows(c.id,capture().state.wires);
        makeField(fields,'档位数',c,'throws',{min,max:rangeSwitchThrows.max,integer:true},value=>change(()=>{
          c.throws=value;c.position=Math.min(c.position,value);
        }));
      }
      for(const option of meterControlOptions({type:c.meterPart,throws:c.throws})){
        const {key,label,kind}=option;
        if(kind==='action'){
          const button=document.createElement('button');button.type='button';button.textContent=label;button.className='button secondary';
          button.onclick=()=>change(()=>applyMeterControl(c,option));fields.append(button);continue;
        }
        const assign=value=>change(()=>applyMeterControl(c,option,value));
        if(kind==='toggle')makeField(fields,label,c,key,{choices:[['false','关闭'],['true','开启']]},value=>assign(value==='true'));
        if(kind==='selector'&&c.meterPart==='rangeSwitch'){
          const buttons=document.createElement('div');buttons.className='spdt-options multi-throw-options meter-field-wide';
          buttons.setAttribute('role','group');buttons.setAttribute('aria-label','直达档位');
          for(let position=1;position<=option.count;position++){
            const button=document.createElement('button');
            button.type='button';button.className=`switch-action${c.position===position?' active':''}`;button.textContent=`公共端 → ${position}`;
            button.setAttribute('aria-pressed',String(c.position===position));button.onclick=()=>{if(c.position!==position)assign(position);};
            buttons.append(button);
          }
          fields.append(buttons);
        }else if(kind==='selector')makeField(fields,label,c,key,{choices:[[1,'C → 1'],[2,'C → 2']]},value=>assign(Number(value)));
        if(kind==='slider')makeField(fields,label,c,key,{min:option.min,max:option.max,valid:option.valid},assign);
        if(kind==='choice'){
          const board=capture().state,n=key===socketFields[2]?2:3,used=new Set(board.wires.flatMap(wire=>[wire.a.split(':')[0],wire.b.split(':')[0]]));
          for(const socket of board.components.filter(part=>part.type==='socket'&&part!==c))for(const field of Object.values(socketFields))used.add(socket[field]);
          const appliances=board.components.filter(part=>appliancePlugPins(part.type)===n&&!used.has(part.id));
          makeField(fields,label,c,key,{choices:[['','空置'],...appliances.map(part=>[part.id,`${designPartName(part)} ${designPartLabel(part)}`])]},value=>assign(value||null));
        }
      }
    }
    $('rotateComponent').onclick=actions.rotate;$('deleteSelected').onclick=actions.delete;
  }
  return {
    open(experiment,{key,suggestion}={}){
      if(sessions.has(experiment)){
        session=sessions.get(experiment);show(session.layer);
        if(key&&key!==session.source)requestLoad(available().find(entry=>entry.key===key));
      }else{
        session={dirty:false};sessions.set(experiment,session);
        const entries=available();load(entries.find(entry=>entry.key===(key??suggestion))??entries[0]);
      }
    },park,
    get layer(){return session?.layer??'inside';},
    markDirty(){if(session)session.dirty=true;},
    setLayer(layer){if(layer===session.layer)return;park();show(layer,{fit:!session[layer]});},
    addStroke(points,board){
      if(board.components.length>=symbolItemLimit)return null;
      const [start]=points,item=newSymbolItem('path',identity('s',board.components),start.x,start.y);
      item.closed=false;item.points=points.map(point=>({x:point.x-start.x,y:point.y-start.y}));
      return symbolPart(item);
    },
    duplicateSymbol(c,board){
      if(board.components.length>=symbolItemLimit)return null;
      const item={...structuredClone(c.symbolItem),id:identity('s',board.components),x:c.x+10,y:c.y+10,angle:c.angle};
      if(item.kind==='jack')item.target=null;
      return symbolPart(item);
    },
    setViewMode(mode){
      park();
      if(session.layer!=='inside')show('inside');
      const context=session.inside;
      if(context.state.viewMode===mode)return;
      session.insideViews[context.state.viewMode]={camera:context.camera,zoom:context.zoom};
      const saved=session.insideViews[mode];
      switchMeterWiringView(context.state,mode);
      enter({...context,...saved},{fit:!saved,reset:false});
      park();
    },
    settings(){libraryPage=false;overviewPanel($('meterSettingsContent'));openDialog('meterSettingsDialog');},
    save(){commit(library().some(entry=>entry.key===session.source));},
    refresh,
    clear(board){
      board.wires=[];board.junctions=[];
      board.components=[];
      board.meterLayouts={};
    },
    cards,add,artworkPreview,itemProperties
  };
}

import {component,createPreset,definitions} from './models.js?v=2.12.0-beta.5';
import {analyzeMeterDesign,basicMeterPart,blankMeterDesign,commonMeterPost,dualRangeMeterDesign,formatMeterNumber,meterControlPart,meterDesignLimits,meterKinds,meterPartComponent,meterPartLabel,meterPartPrefixes,meterPartTypes,meterPosts,meterRanges,meterScaleValues,meterSpecification,meterUnit,partSettings,stockMeterDesign} from './meter-design.js?v=2.12.0-beta.5';
import {defaultMeterFace,dialLabelCount,faceLimit,isControl,newSurfaceItem,surfaceIndicators,surfaceKinds} from './meter-face.js?v=2.12.0-beta.5';
import {mountedIndicatorArt,physicalSymbol,physicalThumbnail} from './physical.js?v=2.12.0-beta.5';
import {applyMeterControl,meterControlOption,meterControlOptions,meterScaleParameters,physicalPartType} from './meter-controls.js?v=2.12.0-beta.5';
import {compileScale,defaultScale,makeDialScale,validScaleVariable} from './meter-scale.js?v=2.12.0-beta.5';
import {appliancePlugPins,socketFields} from './terminals.js?v=2.12.0-beta.5';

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

function scaleIssue(scale,design){
  if(!scale?.expression?.trim())return '';
  const names=[];
  for(const {name,target,field} of scale.variables){
    if(!validScaleVariable(name)||names.includes(name))return `变量名无效或重复：${name}`;
    if(!meterScaleParameters(design.parts.find(part=>part.id===target)).some(option=>option.key===field))return `变量 ${name} 需要绑定内部元件参数`;
    names.push(name);
  }
  if(scale.minX!==null&&scale.maxX!==null&&scale.maxX<=scale.minX)return '函数定义域的上限须大于下限';
  try{compileScale(scale.expression,names);}catch(error){return error.message;}
  return '';
}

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
  board.wires=design.wires.map(({a,b,physicalVia},i)=>({id:`w${i+1}`,a:endpoint(a),b:endpoint(b),...(physicalVia?{physicalVia}: {})}));
  board.nextId=Math.max(20,...board.junctions.map(node=>Number(node.id.slice(1))+1));
  return board;
}
export function boardToBlueprint(board,fields){
  const posts=board.components.filter(c=>c.meterPost).map(c=>({...c.meterPost,...spatial(c)}));
  const parts=[...board.components.filter(c=>c.meterPart).map(c=>{
    const {id,meterPart:type,meterName:name,value:resistance,fullScaleMicroamps,closed,slider,position}=c;
    return {id,type,...spatial(c),...(name?{name}:{}),...(!basicMeterPart(type)?{settings:partSettings({type},c)}:{}),...(['resistor','movement','rheostat'].includes(type)?{resistance}:{}),
      ...(type==='movement'?{fullScaleMicroamps}:{}),...(type==='switch'?{closed}:{}),...(type==='rheostat'?{slider}:{}),...(type==='selector'?{position}:{})};
  }),...board.junctions.map(j=>({...j,type:'junction'}))];
  const keys=new Map(board.components.filter(c=>c.meterPost).map(c=>[`${c.id}:0`,c.meterPost.id]));
  const wires=board.wires.map(({a,b,physicalVia})=>({a:keys.get(a)??a,b:keys.get(b)??b,...(physicalVia?{physicalVia}:{})}));
  return {...fields,parts,posts,wires};
}
function faceToBoard(face){return {...freeBoard(),components:face.items.map(surfacePart)};}
function boardToFace(board){return {items:board.components.map(c=>({...c.surfaceItem,x:c.x,y:c.y,angle:c.angle}))};}

export const designPartName=c=>c.surfaceItem?surfaceKinds[c.surfaceItem.kind]:c.meterPost?`接线柱 ${c.meterPost.label}`:meterPartTypes[c.meterPart];
export const designPartLabel=c=>c.meterPost?c.meterPost.label:c.surfaceItem?'':meterPartLabel({type:c.meterPart,id:c.id,name:c.meterName});
export function designPartDetail(c){
  if(c.meterPart==='movement')return `${formatMeterNumber(c.value)} Ω · ${formatMeterNumber(c.fullScaleMicroamps)} μA`;
  if(c.meterPart==='rheostat'||c.meterPart==='resistor')return `${formatMeterNumber(c.value)} Ω`;
  if(c.meterPart==='switch')return c.closed?'闭合':'断开';
  if(c.meterPart==='selector')return `C → ${c.position}`;
  return '';
}

export function bindMeterEditor({library,placed,confirmAction,save,manage,capture,enter,change,refresh,toast}){
  const sessions=new Map();
  let session=null,overview=false,libraryPage=false;
  const available=()=>[{key:'blank',label:'空白画布',design:blankMeterDesign()},...sources,...placed(),...library().map(entry=>({key:entry.key,label:`${entry.template.name} · ${entry.scope==='global'?'全局':'本实验'}`,name:entry.template.name,design:entry.template}))];
  function blueprint(){return boardToBlueprint(session.inside.state,{type:session.type,...(session.appearance?{appearance:session.appearance}:{})});}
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
    session.layer=layer;enter(session[layer],{fit});park();
  }
  function load(entry){
    session.name=entry.name??'';session.type=entry.design.type;session.source=entry.key;
    session.appearance=entry.design.appearance;
    session.inside={state:blueprintToBoard(entry.design)};
    session.face=entry.design.face?{state:faceToBoard(structuredClone(entry.design.face))}:null;
    session.dirty=false;overview=true;libraryPage=false;
    show('inside',{fit:true});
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
    const issue=design.face.items.map(item=>scaleIssue(item.scale,design)).find(Boolean);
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
    if(!c.surfaceItem||!session)return undefined;
    if(!session.facePreview){const design=blueprint();session.facePreview={design,spec:analyzeMeterDesign(design)};}
    const {design,spec}=session.facePreview,first=design.parts.find(part=>part.type==='movement'),item=c.surfaceItem;
    const part=meterControlPart({meterDesign:design},item.target,item.field);
    const post=design.posts.find(post=>post.id===c.surfaceItem.target);
    const head=design.parts.find(part=>part.id===item.target&&part.type==='movement')??first;
    const coilFullScale=head?.fullScaleMicroamps??1000,useCoil=item.kind==='dial'&&(head!==first||spec.uncalibrated);
    const meter={id:`preview-${c.id}`,meterDesign:design};
    return {type:useCoil?'coil':spec.type??session.type,range:useCoil?coilFullScale:spec.range??1,part,post,
      coilFullScale,scaleValues:item.scale?.expression?meterScaleValues(meter,item.scale.variables):undefined,
      indicatorMarkup:mountedIndicatorArt(meter,item)};
  }
  function add(key,point,board){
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
    return internalPart({id,type,...point,...(['movement','resistor','rheostat'].includes(type)?{resistance:100}:{}),fullScaleMicroamps:1000,closed:true,position:1,slider:.5});
  }
  function cards(){
    const face=session.layer==='face';
    const entries=face?Object.entries(surfaceKinds):[['post','接线柱'],...Object.entries(meterPartTypes).filter(([key])=>!['junction','selector'].includes(key))];
    return entries.map(([key,name])=>{
      const item=face?newSurfaceItem(key,'f0',0,0):null;
      const thumb=face||['post','movement'].includes(key)?`<svg viewBox="${item?.kind==='case'?'-128 -88 256 176':'-61 -58 122 116'}" aria-hidden="true">${physicalSymbol(item?surfacePart(item):key==='post'?postPart({id:'+',label:'+',x:0,y:0},'k0'):internalPart({id:'g0',type:'movement',x:0,y:0,resistance:100,fullScaleMicroamps:1000}),{thumbnail:true})}</svg>`:physicalThumbnail(physicalPartType(key),`meter-${key}`);
      return {key:`meter:${key}`,name,thumb};
    });
  }
  function makeField(container,label,item,key,options,assign){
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
    const issue=session.face?surface().items.map(item=>scaleIssue(item.scale,design)).find(Boolean):null;
    panel.innerHTML=`<div class="meter-design-nav"><button type="button" id="meterDesignTab" aria-pressed="${!libraryPage}">设计</button><button type="button" id="meterLibraryTab" aria-pressed="${libraryPage}">已保存电表</button><button type="button" id="meterCloseSettings" aria-label="关闭电表设置">×</button></div><div id="meterSettingsBody"></div>`;
    $('meterCloseSettings').onclick=()=>{overview=false;refresh();};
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
    body.innerHTML='<div class="meter-fields" id="meterFields"></div><button id="loadMeterSource" class="button secondary" type="button">载入</button><div class="meter-calibration" id="meterEditorResult" role="status"></div><div class="property-actions meter-save-actions"></div>';
    const fields=$('meterFields'),choices=available();
    const source=makeField(fields,'改装起点',session,'source',{choices:choices.map(entry=>[entry.key,entry.label])},()=>{});
    source.id='meterSource';
    const input=makeField(fields,'电表名称',session,'name',{maxLength:60},()=>{});input.id='meterName';
    $('loadMeterSource').onclick=()=>requestLoad(choices.find(entry=>entry.key===source.value));
    const target=$('meterEditorResult');
    target.innerHTML=issue||result.error?esc(issue||result.error):result.ranges?.some(range=>range?.range)?result.ranges.map((range,i)=>i===commonMeterPost(design)?'':`<div><strong>${esc(design.posts[i].label)}</strong><span>${range?.range?`${rangeText(range)} · ${formatMeterNumber(range.resistance)} Ω`:esc(range?.error??'未校准')}</span></div>`).join(''):'表盘按绑定表头的满偏电流显示。';
    const actions=body.querySelector('.meter-save-actions');
    actions.innerHTML=`${active?'<button id="updateMeterDesign" type="button">保存修改</button>':''}<button id="saveMeterDesign" type="button">${active?'另存为新电表':'保存到本实验'}</button>`;
    const buttons=()=>{$('saveMeterDesign').disabled=!session.name.trim()||!!(issue||result.error);if(active)$('updateMeterDesign').disabled=$('saveMeterDesign').disabled||!session.dirty;};
    input.oninput=()=>{session.name=input.value;session.dirty=true;buttons();};
    $('saveMeterDesign').onclick=()=>commit(false);if(active)$('updateMeterDesign').onclick=()=>commit(true);
    buttons();
  }
  function scaleProperties(fields,item,design){
    const scale=item.scale??defaultScale();
    const box=document.createElement('fieldset');box.className='meter-fields meter-scale-fields';
    box.innerHTML='<legend>函数刻度</legend><p>x 是表头电流（μA），y 是显示示数。乘号可省略，例如 1001x。</p>';
    fields.append(box);
    const update=patch=>change(()=>{item.scale={...scale,...patch};});
    const assign=(label,key,options)=>makeField(box,label,scale,key,options,value=>update({[key]:value}));
    assign('显示函数 y =','expression',{maxLength:240,placeholder:'例如 x^2 / 1000',wide:true});
    if(!scale.expression.trim())return;
    assign('刻度分布','spacing',{choices:[['angle','角度等分'],['value','数值等分']],wide:true});
    const reading=document.createElement('label'),readingToggle=document.createElement('input');
    reading.className='meter-field-wide meter-scale-toggle';
    readingToggle.type='checkbox';readingToggle.checked=item.showReading!==false;
    readingToggle.onchange=()=>change(()=>{item.showReading=readingToggle.checked;});
    reading.append(readingToggle,'显示中央实时示数');
    box.append(reading);
    const head=design.parts.find(part=>part.id===item.target&&part.type==='movement')??design.parts.find(part=>part.type==='movement');
    const coilFullScale=head?.fullScaleMicroamps??1000;
    const domain=document.createElement('p');
    domain.textContent=`函数定义域决定哪段电流绘制常规刻度。留空用 0 和 ${coilFullScale} μA，指针始终按完整量程偏转。`;
    box.append(domain);
    const lower=assign('定义域下限（μA）','minX',{min:-1e12,max:1e12,optional:true,placeholder:'0'});
    const upper=assign('定义域上限（μA）','maxX',{min:-1e12,max:1e12,optional:true,placeholder:String(coilFullScale)});
    domain.id='meterScaleDomainHelp';
    for(const input of [lower,upper])input.setAttribute('aria-describedby',domain.id);
    const extremes=document.createElement('label'),toggle=document.createElement('input');
    extremes.className='meter-field-wide meter-scale-toggle';
    toggle.type='checkbox';toggle.checked=scale.showExtrema!==false;
    toggle.onchange=()=>update({showExtrema:toggle.checked});
    extremes.append(toggle,'标注量程内的域外极值（含 ∞）');
    box.append(extremes);
    const targets=design.parts.filter(part=>meterScaleParameters(part).length);
    const changeBinding=(index,binding)=>update({variables:scale.variables.map((old,i)=>i===index?binding:old)});
    const button=(label,action)=>{
      const element=document.createElement('button');element.type='button';element.className='button secondary';
      element.textContent=label;element.onclick=action;box.append(element);return element;
    };
    for(const [i,binding] of scale.variables.entries()){
      makeField(box,`变量名 ${i+1}`,binding,'name',{maxLength:16,placeholder:'例如 R'},name=>changeBinding(i,{...binding,name:name.trim()}));
      makeField(box,`变量 ${i+1} 的元件`,binding,'target',{choices:[unbound,...targets.map(partChoice)]},target=>{
        const [parameter]=meterScaleParameters(targets.find(part=>part.id===target));
        changeBinding(i,{...binding,target,field:parameter?.key??''});
      });
      const parameters=meterScaleParameters(targets.find(part=>part.id===binding.target));
      makeField(box,`变量 ${i+1} 的参数`,binding,'field',{choices:parameters.length?parameters.map(({key,label})=>[key,label]):[unbound]},field=>changeBinding(i,{...binding,field}));
      button(`移除变量 ${i+1}`,()=>update({variables:scale.variables.filter((_,index)=>index!==i)}));
    }
    if(targets.length&&scale.variables.length<12)button('添加元件参数',()=>{
      let index=1;while(scale.variables.some(binding=>binding.name===`p${index}`))index++;
      const part=targets.find(part=>part.type==='rheostat')??targets[0];
      const [parameter]=meterScaleParameters(part);
      update({variables:[...scale.variables,{name:`p${index}`,target:part.id,field:parameter.key}]});
    }).classList.add('meter-field-wide');
    const values=meterScaleValues({meterDesign:design},scale.variables);
    const issue=scaleIssue(scale,design)||makeDialScale(scale,values,coilFullScale,0,item.divisions).error;
    if(issue){const notice=document.createElement('p');notice.className='meter-scale-warning';notice.role='status';notice.textContent=issue;box.append(notice);}
  }
  function itemProperties(panel,c,actions){
    panel.innerHTML=`<div class="selected-info"><div><strong>${esc(designPartName(c))}</strong></div></div><div class="meter-fields"></div><div class="property-actions"><button type="button" id="rotateComponent">旋转 90°</button><button type="button" id="deleteSelected">删除</button></div>`;
    const fields=panel.querySelector('.meter-fields'),item=c.surfaceItem??c.meterPost??c;
    const f=(label,key,options,convert=value=>value)=>makeField(fields,label,item,key,options,value=>change(()=>{item[key]=convert(value);}));
    const n=(label,key,min,max,integer=false)=>f(label,key,{min,max,integer});
    const color=(label,key)=>f(label,key,{color:true});
    if(c.meterPost){
      f('接线柱标记','label',{maxLength:16},value=>value.trim()||item.label);
    }else if(c.surfaceItem){
      const design=blueprint();
      if(item.kind!=='indicator'||!item.target)color(item.kind==='dial'?'盘面颜色':'颜色','color');
      if(item.kind==='case'){n('宽度','width',30,1200);n('高度','height',30,1200);n('圆角','corner',0,100);}
      if(item.kind==='dial'){
        const heads=design.parts.filter(part=>part.type==='movement').map(partChoice);
        f('绑定表头','target',{choices:[['','默认表头'],...heads]},value=>value||null);
        n('表盘半径','radius',12,400);n('起始角度','start',-170,item.end-10);n('结束角度','end',item.start+10,170);
        makeField(fields,'刻度分格',item,'divisions',{min:2,max:100,integer:true},value=>change(()=>{
          item.labelCount??=dialLabelCount(item);
          item.divisions=value;
        }));
        const labelCount=makeField(fields,'标注数值个数',{labelCount:dialLabelCount(item)},'labelCount',{min:0,max:101,integer:true},
          value=>change(()=>{item.labelCount=value;}));
        const help=document.createElement('small');help.id='dialLabelCountHelp';help.className='meter-field-wide';
        help.textContent='沿常规刻度弧等距取点，标在最近的刻度线上。同一刻度只标一次。';
        labelCount.setAttribute('aria-describedby',help.id);
        makeField(fields,'有效数字位数',{significantDigits:item.significantDigits??3},'significantDigits',{min:1,max:12,integer:true},
          value=>change(()=>{item.significantDigits=value;}));
        fields.append(help);
        f('表盘字样','label',{maxLength:28});
        if(!item.scale?.expression?.trim())f('刻度标注（用 | 分隔）','marks',{maxLength:280});
        color('刻度颜色','ink');color('指针颜色','needle');
        scaleProperties(fields,item,design);
      }
      if(item.kind==='text'){f('文字','text',{maxLength:60});n('字号','size',5,100);}
      if(item.kind==='control'){
        const controls=design.parts.filter(isControl),choices=controls.map(partChoice);
        makeField(fields,'绑定内部元件',item,'target',{choices:[['','未绑定'],...choices]},value=>change(()=>{item.target=value||null;delete item.field;}));
        const part=controls.find(part=>part.id===item.target),options=meterControlOptions(part);
        if(options.length)makeField(fields,'映射操作',{field:meterControlOption(part,item.field)?.key},'field',{choices:options.map(option=>[option.key,option.label])},value=>change(()=>{item.field=value;}));
        f('控件标注','label',{maxLength:20});n('控件宽度','width',30,300);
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
      for(const option of meterControlOptions({type:c.meterPart})){
        const {key,label,kind}=option;
        if(kind==='action'){
          const button=document.createElement('button');button.type='button';button.textContent=label;button.className='button secondary';
          button.onclick=()=>change(()=>applyMeterControl(c,option));fields.append(button);continue;
        }
        const assign=value=>change(()=>applyMeterControl(c,option,value));
        if(kind==='toggle')makeField(fields,label,c,key,{choices:[['false','关闭'],['true','开启']]},value=>assign(value==='true'));
        if(kind==='selector')makeField(fields,label,c,key,{choices:[['1','C → 1'],['2','C → 2']]},value=>assign(Number(value)));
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
    get overview(){return overview;},
    markDirty(){if(session)session.dirty=true;},
    setLayer(layer){if(layer===session.layer)return;park();overview=false;show(layer,{fit:!session[layer]});},
    settings(){overview=!overview;libraryPage=false;refresh();},
    hideSettings(){overview=false;},
    save(){commit(library().some(entry=>entry.key===session.source));},
    refresh(){if(overview)refresh();},
    clear(board){
      board.wires=[];board.junctions=[];
      board.components=[];
    },
    cards,add,artworkPreview,overviewPanel,itemProperties
  };
}

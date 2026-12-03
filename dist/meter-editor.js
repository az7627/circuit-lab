import {component,createPreset,definitions,rangeSwitchThrows} from './models.js?v=2.12.0-beta.6';
import {analyzeMeterDesign,basicMeterPart,blankMeterDesign,commonMeterPost,dualRangeMeterDesign,formatMeterNumber,meterControlPart,meterDesignLimits,meterKinds,meterPartComponent,meterPartLabel,meterPartPrefixes,meterPartTypes,meterPosts,meterRanges,meterSpecification,meterUnit,partSettings,stockMeterDesign} from './meter-design.js?v=2.12.0-beta.6';
import {defaultMeterFace,faceLimit,isControl,newSurfaceItem,surfaceIndicators,surfaceKinds} from './meter-face.js?v=2.12.0-beta.6';
import {mountedIndicatorArt,physicalSymbol,physicalThumbnail} from './physical.js?v=2.12.0-beta.6';
import {applyMeterControl,meterControlOption,meterControlOptions,meterScaleParameters,physicalPartType} from './meter-controls.js?v=2.12.0-beta.6';
import {dialIssue,openDialEditor} from './meter-dial-editor.js?v=2.12.0-beta.6';
import {meterDialState} from './meters.js?v=2.12.0-beta.6';
import {appliancePlugPins,minimumSwitchThrows,socketFields} from './terminals.js?v=2.12.0-beta.6';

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
  board.wires=design.wires.map(({a,b,physicalVia},i)=>({id:`w${i+1}`,a:endpoint(a),b:endpoint(b),...(physicalVia?{physicalVia}: {})}));
  board.nextId=Math.max(20,...board.junctions.map(node=>Number(node.id.slice(1))+1));
  return board;
}
export function boardToBlueprint(board,fields){
  const posts=board.components.filter(c=>c.meterPost).map(c=>({...c.meterPost,...spatial(c)}));
  const parts=[...board.components.filter(c=>c.meterPart).map(c=>{
    const {id,meterPart:type,meterName:name,value:resistance,fullScaleMicroamps,closed,slider,position,throws}=c;
    return {id,type,...spatial(c),...(name?{name}:{}),...(!basicMeterPart(type)?{settings:partSettings({type},c)}:{}),...(['resistor','movement','rheostat'].includes(type)?{resistance}:{}),
      ...(type==='movement'?{fullScaleMicroamps}:{}),...(type==='switch'?{closed}:{}),...(type==='rheostat'?{slider}:{}),
      ...(type==='selector'?{position}:{}),...(type==='rangeSwitch'?{position,throws}:{})};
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
  if(['selector','rangeSwitch'].includes(c.meterPart))return `C → ${c.position}`;
  return '';
}

export function bindMeterEditor({library,placed,confirmAction,save,manage,capture,enter,change,openDialog,toast}){
  const sessions=new Map();
  let session=null,libraryPage=false;
  const refresh=()=>{if($('meterSettingsDialog').open)overviewPanel($('meterSettingsContent'));};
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
    if(!c.surfaceItem||!session)return undefined;
    if(!session.facePreview){const design=blueprint();session.facePreview={design,spec:analyzeMeterDesign(design)};}
    const {design,spec}=session.facePreview,item=c.surfaceItem,meter={id:`preview-${c.id}`,meterDesign:design};
    const part=meterControlPart(meter,item.target,item.field);
    const post=design.posts.find(post=>post.id===item.target);
    const options={type:spec.type??session.type,range:spec.range??1,ratio:0,uncalibrated:spec.uncalibrated,
      previewProfiles:item.profiles?.slice(0,item.visibleProfiles??1)};
    const dial=item.kind==='dial'?meterDialState(meter,item,options):null;
    return {...dial,part,post,indicatorMarkup:mountedIndicatorArt(meter,item)};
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
    return internalPart({id,type,...point,...(['movement','resistor','rheostat'].includes(type)?{resistance:100}:{}),fullScaleMicroamps:1000,closed:true,position:1,throws:rangeSwitchThrows.default,slider:.5});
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
    body.innerHTML='<div class="meter-settings-grid"><section class="meter-dialog-section"><h3>改装起点</h3><div class="meter-fields" id="meterSourceFields"></div><button id="loadMeterSource" class="button secondary" type="button">载入设计</button></section><section class="meter-dialog-section"><h3>保存到元件库</h3><div class="meter-fields" id="meterSaveFields"></div><h4>设计检查</h4><div class="meter-calibration" id="meterEditorResult" role="status"></div><div class="confirm-actions meter-save-actions"></div></section></div>';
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
        const controls=design.parts.filter(isControl),choices=controls.map(partChoice);
        makeField(fields,'绑定内部元件',item,'target',{choices:[['','未绑定'],...choices]},value=>change(()=>{item.target=value||null;delete item.field;}));
        const part=controls.find(part=>part.id===item.target),options=meterControlOptions(part);
        if(options.length)makeField(fields,'映射操作',{field:meterControlOption(part,item.field)?.key},'field',{choices:options.map(option=>[option.key,option.label])},value=>change(()=>{item.field=value;}));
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
    settings(){libraryPage=false;overviewPanel($('meterSettingsContent'));openDialog('meterSettingsDialog');},
    save(){commit(library().some(entry=>entry.key===session.source));},
    refresh,
    clear(board){
      board.wires=[];board.junctions=[];
      board.components=[];
    },
    cards,add,artworkPreview,itemProperties
  };
}

import {convertView,routeCircuit,moveItem,schematicSnap,physicalRouteCost,routeApplianceCord} from './layout.js?v=2.12.1-beta.1';
import {isMeter,meterConnection,meterFaceReadouts,meterScale,meterValue,visibleTerminals,terminalLabel} from './meters.js?v=2.12.1-beta.1';
import {commonMeterPost,dualRangeMeterDesign,meterRuntimeFields,meterPartComponent,partSettings,formatMeterNumber,meterControlPart,meterDesignLimits,meterPosts,meterUnit,normalizeMeterRuntime} from './meter-design.js?v=2.12.1-beta.1';
import {applyMeterControl,meterControlValue,physicalPartType} from './meter-controls.js?v=2.12.1-beta.1';
import {rangeDetentLabel} from './meter-face.js?v=2.12.1-beta.1';
import {newSymbolItem,symbolItemArt,symbolStrokeLimit} from './meter-symbol.js?v=2.12.1-beta.1';
import {canvasPoint,drawnSymbolShape,hitSymbolItem,symbolHandles,symbolHints,symbolPlaceTools,symbolShapeTools,symbolShortcuts,symbolTools,transformSymbol,worldPoint} from './symbol-canvas.js?v=2.12.1-beta.1';
import {bindMeterEditor,designPartDetail,designPartLabel,designPartName,switchMeterWiringView} from './meter-editor.js?v=2.12.1-beta.1';
import {acFrequency,DEFAULT_VIEW_MODE,definitions,component,createPreset,householdResistance,isAlternatingSource,isHouseholdLoad,isManualSwitch,isSelectorSwitch,isVoltageSource,rangeSwitchThrows,switchThrowCount,validAcFrequency,validComponentValue,validInternalResistance,validSwitchPosition,validSwitchThrows} from './models.js?v=2.12.1-beta.1';
import {symbol,schematicMeterControls,schematicTerminalLeads,thumbnail} from './symbols.js?v=2.12.1-beta.1';
import {physicalSymbol,physicalMeterControls,physicalThumbnail,physicalHitBounds,physicalLabelOffset,physicalBounds} from './physical.js?v=2.12.1-beta.1';
import {icons,icon} from './icons.js?v=2.10.0-beta.5';
import {componentTerminal,componentBounds,componentHitBounds,customMeterOffset,labelOffset,fitCamera,viewportGeometry,panCamera,schematicGrid,schematicPoint,schematicPose} from './visuals.js?v=2.12.1-beta.1';
import {wirePoints,projectOnWire,splitWire,simplifyTrace,tracedRoute,nearestConnection} from './wiring.js?v=wire-curve-1';
import {clone,normalizeState,pruneLayoutCaches} from './data.js?v=2.12.1-beta.1';
import {ExperimentStore,normalizeCollection,saveErrorMessage} from './experiments.js?v=2.12.1-beta.1';
import {libraryPresets,visibleComponentTypes} from './library-settings.js?v=2.12.1-beta.1';
import {BellAudio} from './audio.js?v=2.6';
import {RotorMotion} from './motion.js?v=2.6';
import {serializeExperiment,parseExperiment,experimentFilename,importedExperimentName} from './files.js?v=2.12.1-beta.1';
import {saveFile,androidSystemBars,systemDesktop} from './platform.js?v=2.9.1';
import {zoomView,startPinch,movePinch} from './camera.js';
import {schematicJunctionDots} from './connections.js?v=2.12.1-beta.1';
import {CircuitSimulation} from './simulation.js?v=2.12.1-beta.1';
import {bindLibraryDrag} from './library-drag.js?v=2.10.0-beta.4';
import {renderBoardLayer} from './wire-renderer.js?v=2.12.1-beta.1';
import {physicalWireCurve,physicalWirePolyline,straightWire} from './cable-curve.js?v=wire-display-3';
import {bindWindowGestures} from './window-gestures.js?v=2.10.0';
import {displayReadings} from './readings.js';
import {uiScale,normalizeUiScale} from './ui-scale.js?v=2.10.0-beta.5';
import {appliancePlugPins,componentTerminalIndices,minimumSwitchThrows,socketConnections,socketFields,socketPins} from './terminals.js?v=2.12.1-beta.1';
import {KETTLE_MODEL,kettleAppearance,kettleSwitchOn,refillKettle,storedWaterHeat,validWaterVolume} from './thermal.js?v=2.12.1-beta.1';

if(location.protocol==='circuit:'||globalThis.Capacitor?.getPlatform?.()==='android'){
  document.querySelector('.settings-backup p').textContent='实验保存在当前设备。导出备份可保留全部实验与归档内容。';
}

Object.assign(icons,{move:'<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',redo:'<path d="M21 7H10a7 7 0 0 0 0 14h3m8-14-5-5m5 5-5 5"/>',settings:'<path d="m9 5-1 3-3 1 1 3-1 3 3 1 1 3h6l1-3 3-1-1-3 1-3-3-1-1-3H9Z"/><circle cx="12" cy="12" r="3"/>',pencil:'<path d="m16 3 5 5-12 12-6 1 1-6L16 3Zm-3 3 5 5"/>',save:'<path d="M4 3h13l4 4v14H3V3h1Zm3 0v6h9V3M7 21v-8h10v8"/>',archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8m-10 4h6"/>',restore:'<path d="M3 9a9 9 0 1 1 2 9M3 3v6h6M12 8v8m-3-3 3 3 3-3"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>'});
const $=id=>document.getElementById(id),svgNS='http://www.w3.org/2000/svg';
const valueParameters={battery:['电源电动势','E'],acSource:['电压有效值','Uᵣₘₛ'],mains:['电压有效值','Uᵣₘₛ'],capacitor:['电容量','C'],inductor:['电感量','L'],fuse:['额定电流','I'],breaker:['额定电流','I'],householdLamp:['额定功率','P'],householdKettle:['额定功率','P'],householdHeater:['额定功率','P'],rheostat:['最大阻值','R'],motor:['线圈电阻','r'],led:['正向压降','U']};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fixed=(n,d=2)=>n===Infinity?'∞':n===-Infinity?'−∞':Number.isFinite(n)?(n!==0&&Math.abs(n)<.01?n.toPrecision(2):n.toFixed(d)):'—';
const componentReadingsMarkup='<div class="component-readings"><span><span id="voltageLabel">U</span><b id="selectedVoltage">—</b></span><span><span id="currentLabel">I</span><b id="selectedCurrent">—</b></span></div><div class="component-power"><span id="powerLabel">电功率</span> <b id="selectedPower">—</b></div>';
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let storage;try{storage=localStorage;}catch(error){storage={getItem:()=>null,setItem:()=>{throw error;}};}
const store=new ExperimentStore(storage);
const simulation=new CircuitSimulation(),meterSimulation=new CircuitSimulation();
let legacy=null;try{legacy=normalizeState(JSON.parse(storage.getItem('circuit-lab-v1')));}catch{}
let activeId=store.data.activeId,draftName=store.data.draftName;
let editingMeter=false,circuitContext=null;
let state=clone(store.data.experiments.find(e=>e.id===activeId)?.state??store.data.draft??legacy??createPreset('free'));
state=normalizeState(state);prepareRoutes();let camera={x:state.view.x,y:state.view.y},zoom=state.view.zoom;
let selected=null,tool='select',pendingTerminal=null,pendingTrace=[],lastPointer=null,solution,history=[],redo=[],gesture=null;
let saveTimer,toastTimer,confirmCallback,nameCallback,menuId=null,fullscreenFocus=null,activeGuide='help';
let lastSaveError=null,audioStatus='closed';
let cameraAnimation=null,pinch=null,pendingTouch=null;
let nativeFullscreen=false,fullscreenBusy=false;
const desktop=systemDesktop();
let desktopTitleBarHidden=false,desktopChromeBusy=false,desktopStatePending=false;
let nativeSystemDark=globalThis.circuitLabNativeDark??null;
const touchPoints=new Map(),reducedMotion=matchMedia('(prefers-reduced-motion: reduce)'),systemTheme=matchMedia('(prefers-color-scheme: dark)'),compactProperties=matchMedia('(max-width:1180px), (max-height:650px)');
const rotors=new Map();let fanFrame=null;
let lastSwitchClick=null;
let surfaceGesture=null;
let lastRangeSurfaceTap=null;
let symbolGrid=true,symbolSpace=false,symbolTextEdit=null;
const coarsePointer=matchMedia('(pointer: coarse)');
function renderAudioState(){const el=$('audioState');el.dataset.audioState=audioStatus;el.textContent=!store.data.settings.sound?'电铃声音已关闭。':{running:'声音已就绪；响度与敲击频率随供电变化。',suspended:'点击工作台即可启用电铃声音。',closed:'点击工作台即可启用电铃声音。',unavailable:'此浏览器暂不支持声音反馈。',blocked:'点击工作台后重新启用声音。'}[audioStatus]??'点击工作台后，通电的电铃会响。';}
const audio=new BellAudio(status=>{audioStatus=status;renderAudioState();});
function unlockAudio(event){if(event.target.closest('#soundSetting')&&store.data.settings.sound)return;audio.unlock();}
document.addEventListener('pointerdown',unlockAudio,{capture:true});document.addEventListener('keydown',unlockAudio,{capture:true});
function getComponent(id){return state.components.find(c=>c.id===id);}function getJunction(id){return state.junctions.find(n=>n.id===id);}function getItem(id){return getComponent(id)??getJunction(id);}function getWire(id){return state.wires.find(w=>w.id===id);}
function label(c){if(c.symbolItem)return '';if(c.meterPart||c.meterPost||c.surfaceItem)return designPartLabel(c);return definitions[c.type].prefix+(c.id.match(/\d+/)?.[0]??'');}
function componentName(c){return designPartName(c)??c.meterDesign?.name??definitions[c.type].name;}
function title(){return store.data.experiments.find(e=>e.id===activeId)?.name??draftName;}
function localMeters(data=store.data){return data.experiments.find(e=>e.id===activeId)?.state.meterLibrary??[];}
function meterLibrary(){
  if(!activeId)return [];
  return [['local',localMeters()],['global',store.data.settings.globalMeters]].flatMap(([scope,templates])=>
    templates.map(template=>({key:`${scope}:${template.id}`,scope,template})));
}
function snapshot(){const circuit=circuitContext??captureEditor();return {...pruneLayoutCaches(clone(circuit.state)),meterLibrary:activeId?localMeters():circuit.state.meterLibrary,view:{...circuit.camera,zoom:circuit.zoom}};}
function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200);}
function animateSurface(el){if(!reducedMotion.matches)el.animate([{opacity:.55},{opacity:1}],{duration:180,easing:'ease-out'});}
function persist(){clearTimeout(saveTimer);if(!activeId)return true;try{store.data.activeId=activeId;store.recover(snapshot(),draftName);lastSaveError=null;return true;}catch(error){const message=saveErrorMessage(error);if(message!==lastSaveError){toast(message);lastSaveError=message;}return false;}}
function saveSoon(){if(editingMeter)return;clearTimeout(saveTimer);if(activeId)saveTimer=setTimeout(persist,180);}
function openDialog(id){const el=$(id),parent=document.fullscreenElement??document.body;if(el.parentElement!==parent)parent.append(el);if(!el.open)el.showModal();}
function confirmAction(name,description,callback,button='确认删除'){ $('confirmTitle').textContent=name;$('confirmDescription').textContent=description;$('confirmAction').textContent=button;confirmCallback=callback;openDialog('confirmDialog');}
function askName(name,value,callback,button='确定'){ $('nameTitle').textContent=name;$('experimentNameInput').value=value;$('nameSubmit').textContent=button;nameCallback=callback;openDialog('nameDialog');$('experimentNameInput').focus();$('experimentNameInput').select();}
function tryStore(action){try{if(!persist())return false;action();renderSidebar();renderTitle();renderArchives();return true;}catch(error){toast(saveErrorMessage(error));return false;}}
function renderTitle(){$('activeExperimentName').textContent=activeId?title():'未选择实验';renderAvailability();}
function renderAvailability(){const active=!!activeId;$('workspace').hidden=!active;$('emptyWorkspace').hidden=active;document.body.classList.toggle('no-experiment',!active);if(!active){audio.silence();stopFanFrames();setHeaderExpanded(true,{persist:false});}syncLayoutControls();requestAnimationFrame(()=>{updateDock();fitHeader();});}
const editingArtwork=()=>editingMeter&&meterEditor.layer!=='inside';
const editingSymbol=()=>editingMeter&&meterEditor.layer==='symbol';
function captureEditor(){return {state,selected,tool,history,redo,camera,zoom};}
function installEditor(context){
  stopCameraAnimation();resetGestures();cancelWire();lastSwitchClick=null;lastRangeSurfaceTap=null;
  ({state,selected=null,tool='select',history=[],redo=[],camera={x:420,y:255},zoom=1}=context);
  if(!getItem(selected)&&!getWire(selected))selected=null;
  symbolSpace=false;
  if((editingArtwork()&&tool==='junction')||(!editingSymbol()&&symbolTools.includes(tool)))tool='select';
  setTool(tool);
}
function enterMeterBoard(context,{fit=false,reset=true}={}){
  if(reset)meterSimulation.reset();
  installEditor(context);
  if(fit)prepareRoutes();
  renderLibrary();update({route:false});
  if(fit)fitAll();
}
function leaveMeterEditor(refresh=true){
  if(!editingMeter)return;
  for(const id of ['meterSettingsDialog','dialSettingsDialog'])if($(id).open)$(id).close();
  finishSymbolText();meterEditor.park();
  const previous=circuitContext;editingMeter=false;circuitContext=null;
  installEditor(previous);simulation.reset();
  if(refresh){renderLibrary();update({route:false});}
}
function showMeterEditor(key=null){
  if(!activeId||converting||!store.data.settings.experimentalMeterEditor)return;
  if(!editingMeter){circuitContext=captureEditor();editingMeter=true;audio.silence();}
  meterEditor.open(activeId,{key,suggestion:`placed:${circuitContext.selected}`});
}
function renderSidebar(){
  const items=store.data.experiments.filter(e=>!e.archived);
  $('experimentList').innerHTML=items.length?items.map(e=>`<div class="saved-experiment ${e.id===activeId?'active':''}"><button class="open-experiment" data-open-experiment="${e.id}" title="${esc(e.name)}">${icon('flask')}<span>${esc(e.name)}</span></button><button class="experiment-more" data-doc-menu="${e.id}" aria-label="管理实验 ${esc(e.name)}">${icon('more')}</button></div>`).join(''):`<div class="experiment-empty">${icon('notebook')}<strong>你的实验，从这里开始</strong><p>点击上方 + 创建新实验，<br>或导入已有实验。</p></div>`;
}
function newExperiment(){askName('新增实验',`新实验 ${store.data.experiments.length+1}`,name=>{if(!tryStore(()=>{activeId=store.save({...createPreset('free'),view:{x:420,y:255,zoom:1}},name,null,{preserveDraft:true});}))return;restoreState(store.data.experiments.find(e=>e.id===activeId).state);closeSidebarOnNarrowScreens();toast('新的实验空间已准备好');},'创建');}
function renameExperiment(id=activeId){const name=id?store.data.experiments.find(e=>e.id===id)?.name:draftName;askName('重命名实验',name,newName=>{if(id)tryStore(()=>store.rename(id,newName));else{draftName=newName;renderTitle();saveSoon();}toast('实验已重命名');},'确定');}
function openExperiment(id){if(!tryStore(()=>{store.activate(id);activeId=id;}))return;restoreState(store.data.experiments.find(e=>e.id===id).state);closeSidebarOnNarrowScreens();}
function archiveExperiment(id){const wasActive=activeId===id;if(!tryStore(()=>store.archive(id)))return;if(wasActive){activeId=store.data.activeId;if(!activeId)draftName=store.data.draft?store.data.draftName:'未保存的实验';restoreState(store.data.experiments.find(e=>e.id===activeId)?.state??store.data.draft??createPreset('free'));}toast('实验已归档，可在设置中恢复');}
function deleteExperiment(id){const e=store.data.experiments.find(e=>e.id===id);if(!e)return;confirmAction(`删除「${e.name}」？`,'这将删除该实验的电路、测量记录与归档内容。请确认已保留需要的备份。',()=>{const wasActive=activeId===id;if(!tryStore(()=>store.remove(id)))return;if(wasActive){activeId=store.data.activeId;if(!activeId)draftName=store.data.draft?store.data.draftName:'未保存的实验';restoreState(store.data.experiments.find(e=>e.id===activeId)?.state??store.data.draft??createPreset('free'));}toast('实验已删除');});}
function resetGestures(){libraryDrag.cancel();gesture=null;surfaceGesture=null;pinch=null;pendingTouch=null;touchPoints.clear();$('boardWrap').classList.remove('is-panning');}
function restoreState(value){leaveMeterEditor(false);simulation.reset();stopCameraAnimation();resetGestures();state=normalizeState(value)??normalizeState(createPreset('free'));prepareRoutes();camera={x:state.view.x,y:state.view.y};zoom=state.view.zoom;history=[];redo=[];selected=null;pendingTerminal=null;setTool('select');update();renderLibrary();renderSidebar();renderTitle();animateSurface($('workspace'));saveSoon();}
function renderArchives(){const items=store.data.experiments.filter(e=>e.archived);$('archiveCount').textContent=items.length;$('archivedList').innerHTML=items.length?items.map(e=>`<div class="archived-experiment"><div>${icon('archive')}<strong>${esc(e.name)}</strong></div><button class="button secondary" data-restore-experiment="${e.id}">${icon('restore')}恢复</button><button class="tool-button danger-action" data-delete-experiment="${e.id}" aria-label="删除归档实验 ${esc(e.name)}">${icon('trash')}</button></div>`).join(''):'<div class="archive-empty">还没有归档实验。归档后的实验会保留电路和数据，随时可以恢复。</div>';}
function setSettingsTab(tab){
  const panels={preferences:'preferencesPanel',componentLibrary:'componentLibraryPanel',componentPresets:'componentPresetsPanel',archived:'archivedPanel'};
  document.querySelectorAll('[data-settings-tab]').forEach(el=>el.classList.toggle('active',el.dataset.settingsTab===tab));
  for(const [name,id] of Object.entries(panels))$(id).hidden=name!==tab;
  if(tab==='archived')renderArchives();
  if(tab==='componentLibrary')renderLibrarySettings();
  if(tab==='componentPresets')renderComponentPresets();
  animateSurface($(panels[tab]));
}
function renderComponentPresets(){
  const fields=$('componentPresetFields');
  fields.replaceChildren();
  for(const [type,d] of Object.entries(definitions)){
    const defaults=component('',type,0,0),preset=store.data.settings.componentPresets[type]??{};
    const group=document.createElement('fieldset');
    const legend=document.createElement('legend');
    legend.textContent=d.name;
    group.append(legend);
    const addField=(property,label,unit,parse,validate,options)=>{
      const current=()=>store.data.settings.componentPresets[type]?.[property]??defaults[property];
      function save(value){
        const values=property==='throws'?{throws:value,position:Math.min(store.data.settings.componentPresets[type]?.position??defaults.position,value)}:{[property]:value};
        tryStore(()=>store.componentPreset(type,values));
        if(property==='throws')renderComponentPresets();
      }
      if(options?.length===2){
        const id=`preset-${type}-${property}`;
        group.insertAdjacentHTML('beforeend',`<div class="preset-choice-row"><span id="${id}-label">${label}</span>${segmentedOptions(id,`${id}-label`,options,current())}</div>`);
        const choices=group.querySelector(`#${id}`);
        choices.onchange=event=>{
          save(parse(event.target.value));
          syncSegmentedOptions(choices,current());
        };
        return;
      }
      const row=document.createElement('label'),caption=document.createElement('span');
      caption.textContent=unit?`${label} · ${unit}`:label;
      const input=document.createElement(options?'select':'input');
      if(options)input.replaceChildren(...options.map(([value,text])=>new Option(text,value)));
      else{input.type='number';input.step='any';input.required=true;}
      input.dataset.presetType=type;
      input.dataset.presetProperty=property;
      const show=value=>{input.value=String(property==='slider'?value*100:value);};
      show(preset[property]??defaults[property]);
      input.onchange=()=>{
        const value=parse(input.value);
        if(input.value===''||!validate(value)){show(current());toast('请输入合法的元件参数');return;}
        save(value);
        if(property!=='throws')show(current());
      };
      row.append(caption,input);
      group.append(row);
    };
    if(d.unit)addField('value',valueParameters[type]?.[0]??'电阻值',d.unit,Number,value=>validComponentValue(type,value));
    if(isVoltageSource(type))addField('internalResistance',type==='battery'?'电池内阻':'电源内阻','Ω',Number,validInternalResistance);
    if(isAlternatingSource(type))addField('frequency','频率','Hz',Number,validAcFrequency);
    if(type==='rheostat')addField('slider','滑片位置','%',value=>Number(value)/100,value=>value>=0&&value<=1);
    if(type==='switch'||type==='breaker')addField('closed','初始状态','',value=>value==='true',()=>true,[[true,'闭合'],[false,'断开']]);
    if(type==='rangeSwitch')addField('throws','档位数','',Number,validSwitchThrows);
    if(isSelectorSwitch(type))addField('position','初始档位','',Number,()=>true,selectorPositions({...defaults,...preset}).map(value=>[value,`支路 ${value}`]));
    if(group.childElementCount>1)fields.append(group);
  }
}
function segmentedOptions(id,label,options,current){
  const radios=options.map(([value,text])=>`<label><input type="radio" name="${id}" value="${esc(value)}"${value===current?' checked':''}><span>${esc(text)}</span></label>`).join('');
  return `<div class="segmented-options" id="${id}" role="radiogroup" aria-labelledby="${label}">${radios}</div>`;
}
function syncSegmentedOptions(group,value){
  for(const radio of group.querySelectorAll('input'))radio.checked=radio.value===String(value);
}
function pushHistory(before=state){if(editingMeter)meterEditor.markDirty();history.push(clone(before));if(history.length>80)history.shift();redo=[];updateHistoryButtons();}
function updateHistoryButtons(){$('undoButton').disabled=!history.length;$('redoButton').disabled=!redo.length;}
function restoreHistory(next){simulation.reset();const records=state.records,showCurrent=state.showCurrent,viewMode=state.viewMode;state=clone(next);state.records=records;state.showCurrent=showCurrent;if(state.viewMode!==viewMode){if(editingMeter)switchMeterWiringView(state,viewMode);else convertView(state,viewMode);}cancelWire();gesture=null;if(!getItem(selected)&&!getWire(selected))selected=null;update({route:false});}
function undoAction(){if(!history.length)return;redo.push(clone(state));restoreHistory(history.pop());toast('已撤销');}
function redoAction(){if(!redo.length)return;history.push(clone(state));restoreHistory(redo.pop());toast('已重做');}
function terminalPoint(key){const [id,index]=key.split(':');const c=getComponent(id);return c?componentTerminal(c,Number(index),state.viewMode):getJunction(id)??{x:0,y:0};}
function pointFromEvent(event){const p=$('board').createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform($('board').getScreenCTM().inverse());}
function updateViewport(){
  const rect=$('boardWrap').getBoundingClientRect();if(!rect.width||!rect.height)return;const v=viewportGeometry(camera,zoom,rect);
  $('board').setAttribute('viewBox',`${v.x} ${v.y} ${v.width} ${v.height}`);$('board').dataset.cameraX=camera.x;$('board').dataset.cameraY=camera.y;$('board').dataset.zoom=zoom;$('zoomLabel').textContent=`${Math.round(zoom*100)}%`;
  let step=(state.viewMode==='physical'&&!editingSymbol()?20:schematicGrid)*v.scale;while(step<10)step*=2;while(step>48)step/=2;
  const s=uiScale();$('boardWrap').style.backgroundSize=`${step/s}px ${step/s}px`;$('boardWrap').style.backgroundPosition=`${((rect.width/2-camera.x*v.scale-step/2)%step)/s}px ${((rect.height/2-camera.y*v.scale-step/2)%step)/s}px`;
  if(editingSymbol()){renderSymbolSelection(v.scale);positionSymbolText();}
}
function stopCameraAnimation(){if(cameraAnimation)cancelAnimationFrame(cameraAnimation.frame);cameraAnimation=null;}
function applyView(view){camera={x:view.x,y:view.y};zoom=view.zoom;updateViewport();}
function animateView(next,at=null){
  stopCameraAnimation();if(reducedMotion.matches){applyView(next);saveSoon();return;}
  const from={...camera,zoom},started=performance.now(),viewport=$('boardWrap').getBoundingClientRect();
  const animation={next,frame:null};cameraAnimation=animation;
  const frame=now=>{if(cameraAnimation!==animation)return;const progress=Math.min(1,(now-started)/210),t=1-(1-progress)**3,z=Math.exp(Math.log(from.zoom)+(Math.log(next.zoom)-Math.log(from.zoom))*t);applyView(at?zoomView(from,z,viewport,at):{x:from.x+(next.x-from.x)*t,y:from.y+(next.y-from.y)*t,zoom:z});if(progress<1)animation.frame=requestAnimationFrame(frame);else{cameraAnimation=null;applyView(next);saveSoon();}};
  animation.frame=requestAnimationFrame(frame);
}
function setZoom(value,at=null){if(!activeId||pinch)return;const point=at?{x:at.clientX,y:at.clientY}:null;animateView(zoomView({...camera,zoom},value,$('boardWrap').getBoundingClientRect(),point),point);}
function fitAll(){if(!activeId)return;const points=[];for(const c of state.components){const b=state.viewMode==='physical'?physicalBounds(c):componentBounds(c);points.push({x:b.x,y:b.y},{x:b.x+b.width,y:b.y+b.height});}for(const n of state.junctions)points.push({x:n.x-12,y:n.y-12},{x:n.x+12,y:n.y+12});for(const w of state.wires)points.push(...wirePoints(w,terminalPoint,state.viewMode));for(const cord of applianceCords(socketConnections(state.components).connections))points.push(...cord.points);let bounds=null;if(points.length){let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;for(const p of points){x=Math.min(x,p.x);y=Math.min(y,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);}bounds={x,y,width:right-x,height:bottom-y};}const rect=$('boardWrap').getBoundingClientRect(),next=fitCamera(bounds,rect);animateView(next);}
function recompute(elapsed=0){
  if(editingMeter){
    if(editingArtwork()){solution={components:{},wires:{},nodes:{}};return false;}
    const parts=[],nodes=[...state.junctions];
    for(const part of state.components){
      if(part.meterPost)nodes.push({id:part.id});
      else parts.push({...part});
    }
    solution=displayReadings(elapsed?meterSimulation.advance(parts,state.wires,nodes,elapsed):meterSimulation.read(parts,state.wires,nodes));
    return false;
  }
  solution=elapsed?simulation.advance(state.components,state.wires,state.junctions,elapsed*(state.simulationRate??1)):simulation.read(state.components,state.wires,state.junctions);
  const tripped=solution.trippedBreakers??[];
  const boiled=solution.boiledKettles??[];
  const blown=state.components.filter(c=>c.type==='fuse'&&!c.blown&&(solution.peakCurrents?.[c.id]??Math.abs(solution.components[c.id]?.current??0))>c.value+1e-9);
  if(blown.length){
    blown.forEach(c=>c.blown=true);
    solution=simulation.read(state.components,state.wires,state.junctions);
  }
  const notices=[];
  if(blown.length)notices.push(`${blown.map(label).join('、')} 已熔断，请检查电路后更换。`);
  if(tripped.length)notices.push(`${tripped.map(id=>label(getComponent(id))).join('、')} 已跳闸，请调整负载后复位。`);
  if(boiled.length)notices.push(`${boiled.map(id=>label(getComponent(id))).join('、')} 已烧开，自动断电。`);
  if(notices.length){toast(notices.join(' '));saveSoon();}
  solution=displayReadings(solution);
  return blown.length>0;
}
function fan(c,reading){const level=Math.min(1,Math.abs(reading?.backEmf??0)/6),active=level>1e-9&&store.data.settings.motion,duration=2.3-1.7*level,now=performance.now();let rotor=rotors.get(c.id);if(!rotor){rotor=new RotorMotion(now);rotors.set(c.id,rotor);}rotor.setSpeed(active?((reading?.backEmf??0)<0?-1:1)*360/duration:0,now);const blade='<path d="M0-2C-5-14 0-24 9-21C17-17 11-5 2-1Z"/>';return `<g class="fan-position" transform="translate(${c.x} ${c.y})"><g class="motor-fan ${active?'active':''}" data-motor-id="${c.id}" transform="rotate(${rotor.angle})" style="opacity:${.16+.43*level}">${blade}${blade.replace('<path ','<path transform="rotate(120)" ')}${blade.replace('<path ','<path transform="rotate(240)" ')}<circle r="3"/></g></g>`;}
function animateFans(time){fanFrame=null;let moving=false;for(const el of $('board').querySelectorAll('.motor-fan.active')){const rotor=rotors.get(el.dataset.motorId);if(rotor){el.setAttribute('transform',`rotate(${rotor.advance(time)})`);moving=true;}}if(moving&&!document.hidden)fanFrame=requestAnimationFrame(animateFans);}
function startFanFrames(){if(activeId&&fanFrame===null&&!document.hidden&&$('board').querySelector('.motor-fan.active'))fanFrame=requestAnimationFrame(animateFans);}
function stopFanFrames(){if(fanFrame!==null)cancelAnimationFrame(fanFrame);fanFrame=null;}
const cableDisplay=new Map();
let cableObstacleKey='',cableObstacleCost;

function prepareCableDisplay(){
  const key=JSON.stringify(state.components.map(c=>[c.id,c.type,c.x,c.y,c.angle,c.physicalFlip,c.throws]));
  if(key!==cableObstacleKey){
    cableObstacleKey=key;
    cableObstacleCost=physicalRouteCost(state);
  }
  const wires=new Set(state.wires.map(w=>w.id));
  for(const id of cableDisplay.keys())if(!wires.has(id))cableDisplay.delete(id);
}

function displayedCable(wire,source){
  const useCurve=store.data.settings.fitPhysicalWires;
  let cached=cableDisplay.get(wire.id);
  if(!cached||source.length!==cached.source.length||
    source.some((point,i)=>point.x!==cached.source[i].x||point.y!==cached.source[i].y)){
    const points=source.map(({x,y})=>({x,y}));
    cached={source:points,polyline:physicalWirePolyline(points)};
    cableDisplay.set(wire.id,cached);
  }
  if(cached.useCurve!==useCurve||cached.obstacles!==cableObstacleKey||cached.a!==wire.a||cached.b!==wire.b){
    const allowed=display=>{
      if(display.points===cached.source)return true;
      const cost=cableObstacleCost(display.points,wire);
      return cost<=1e-6||cost<=cableObstacleCost(cached.source,wire);
    };
    const curve=useCurve?(cached.curve??=physicalWireCurve(cached.source)):null;
    if(curve&&allowed(curve))cached.display=curve;
    else if(allowed(cached.polyline))cached.display=cached.polyline;
    else cached.display={points:cached.source,path:straightWire(cached.source)};
    Object.assign(cached,{useCurve,obstacles:cableObstacleKey,a:wire.a,b:wire.b});
  }
  return cached.display;
}

function displayedWirePoints(wire,terminal,mode){
  return (mode==='physical'&&cableDisplay.get(wire.id)?.display.points)||wirePoints(wire,terminal,mode);
}

function componentPower(c,reading){
  return (isHouseholdLoad(c.type)?solution.measurements?.[c.id]?.power:undefined)??reading?.power??0;
}
const kettleStatusText={heating:'加热中',waiting:'等待供电',boiled:'沸腾断电',cooling:'冷却中',off:'关闭'};

function componentDetail(c,reading,input){
  if(c.meterPart||c.meterPost||c.surfaceItem||c.symbolItem)return designPartDetail(c);
  const {unit}=definitions[c.type];
  if(c.type==='fuse'&&c.blown)return '已熔断';
  if(c.type==='breaker'&&c.tripped)return '已跳闸';
  if(c.type==='mains')return `${c.value} V~`;
  if(c.type==='energyMeter')return 'kWh';
  if(c.type==='socket')return socketPins.map(pins=>{
    const appliance=getComponent(c[socketFields[pins]]);
    return appliance?label(appliance):'空';
  }).join(' / ');
  if(c.type==='ground')return 'PE';
  if(c.type==='householdKettle')return kettleStatusText[kettleAppearance(c,componentPower(c,reading)).state];
  if(unit)return `${c.value} ${unit}`;
  if(c.type==='switch')return c.closed?'闭合':'断开';
  if(isSelectorSwitch(c.type))return `接通支路 ${c.position}`;
  const faceReading=meterFaceReadouts(c,reading,input);
  if(faceReading)return faceReading;
  if(c.meterDesign&&((input.error&&!input.uncalibrated)||input.conflict))return '—';
  return `${fixed(meterValue(c,reading,input))} ${input?.uncalibrated?'μA':meterUnit(input?.type??c.type)}`;
}

let cordRouteKey='',cordRoutes=[];
function applianceCords(connections){
  if(!connections.length)return [];
  const key=JSON.stringify([state.viewMode,
    state.components.map(c=>[c.id,c.type,c.x,c.y,c.angle,c.physicalFlip]),
    connections.map(({socket,appliance,pins})=>[socket.id,appliance.id,pins])]);
  if(key!==cordRouteKey){
    cordRouteKey=key;
    cordRoutes=connections.map(({socket,appliance,pins})=>({id:socket.id,pins,points:routeApplianceCord(state,socket,appliance,pins)}));
  }
  return cordRoutes;
}

function socketChoices(socket,pins){
  const plugged=socketConnections(state.components).plugged;
  const wired=new Set(state.wires.flatMap(wire=>[wire.a.split(':')[0],wire.b.split(':')[0]]));
  return state.components.filter(c=>appliancePlugPins(c.type)===pins&&
    (c.id===socket[socketFields[pins]]||(!plugged.has(c.id)&&!wired.has(c.id))));
}

function mountedBells(){
  const bells=new Map();
  for(const c of state.components){
    const design=c.meterDesign;if(!design?.face)continue;
    const internal=solution.components[c.id]?.internal;
    for(const item of design.face.items){
      if(item.kind!=='indicator'||!design.parts.some(part=>part.id===item.target&&part.type==='bell'))continue;
      const reading=internal?.[item.target];
      if(Math.abs(reading?.power??0)>1e-9)bells.set(`${c.id}~sound~${item.target}`,reading);
    }
  }
  return bells;
}
function syncAudio(){
  const settings=store.data.settings;
  if(!activeId||editingMeter){audio.sync([],{},settings);return;}
  const bells=mountedBells();
  if(!bells.size){audio.sync(state.components,solution.components,settings);return;}
  const components=[...state.components,...Array.from(bells.keys(),id=>({id,type:'bell'}))];
  audio.sync(components,{...solution.components,...Object.fromEntries(bells)},settings);
}
function boardComponentLabels(c,physical,offset,detail){
  if(c.symbolItem)return '';
  const split=physical&&c.meterPart==='movement',x=c.x+offset.x,y=c.y+offset.y;
  if(physical&&c.meterDesign?.face)return `<text class="component-name" style="text-anchor:end" x="${x-7}" y="${y}">${esc(label(c))}</text><text class="component-value" style="text-anchor:start" x="${x+7}" y="${y}">${esc(detail)}</text>`;
  const nameX=physical&&!split?x-24:x,valueX=physical&&!split?x+15:x;
  return `<text class="component-name" x="${nameX}" y="${y}">${esc(label(c))}</text><text class="component-value" x="${valueX}" y="${y+(physical&&!split?0:18)}">${esc(detail)}</text>`;
}
function boardTerminalMarkup(c,index,connectedPorts,physical){
  const key=`${c.id}:${index}`,p=terminalPoint(key),pending=pendingTerminal===key;
  const {radius=4.5,stroke}=!physical&&c.meterDesign?.symbol?.items?customMeterOffset(c,index,'schematic'):{};
  let caption='';
  if(!physical&&isMeter(c.type)&&!c.meterDesign?.symbol){
    const named=c.meterDesign?meterPosts(c.meterDesign)[index].label:index===1?'−':'+';
    const stacked=c.meterDesign&&c.angle%180===0&&componentTerminalIndices(c,'schematic').length>2;
    const t=stacked?{x:p.x+(p.x>=c.x?13:-13),y:p.y+3,anchor:p.x>=c.x?'start':'end'}:
      {x:p.x+(c.angle%180===90?10:0),y:p.y-10,anchor:'middle'};
    caption=`<text class="battery-polarity" x="${t.x}" y="${t.y}" text-anchor="${t.anchor}">${esc(named)}</text>`;
  }
  return `<g class="terminal-group ${connectedPorts.has(key)?'connected':''} ${selected===c.id?'owner-selected':''}" data-terminal="${key}" data-owner-component="${c.id}" role="button" tabindex="0" aria-label="${esc(label(c))} ${esc(terminalLabel(c,index,state.wires,state.viewMode))}"><circle class="terminal-hit" cx="${p.x}" cy="${p.y}" r="${Math.max(12,radius+4)}"/><circle class="terminal ${pending?'pending':''}" cx="${p.x}" cy="${p.y}" r="${radius}"${stroke&&!pending?`style="stroke:${stroke}"`:''}/>${caption}</g>`;
}
function renderSymbolSelection(scale){
  const layer=$('board').querySelector('[data-layer="symbol-selection"]');
  if(!layer)return;
  const c=tool==='select'&&!symbolTextEdit?getComponent(selected):null;
  if(!c?.symbolItem){layer.innerHTML='';return;}
  const {bounds:[left,top,right,bottom],corners}=symbolHandles(c.symbolItem),size=(coarsePointer.matches?15:9)/scale,mid=(left+right)/2,rotateY=top-23/scale;
  const outline=top===bottom?`<path class="symbol-selection" d="M${left} ${top}H${right}"/>`:
    `<rect class="symbol-selection" x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/>`;
  const handles=Object.entries(corners).map(([name,{x,y}])=>
    `<rect class="symbol-handle" data-art-handle="${name}" x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" rx="${size*.12}"><title>缩放</title></rect>`).join('');
  layer.innerHTML=`<g transform="translate(${c.x} ${c.y}) rotate(${c.angle})">${outline}<path class="symbol-selection" d="M${mid} ${top}V${rotateY}"/>${handles}<circle class="symbol-handle" data-art-handle="rotate" cx="${mid}" cy="${rotateY}" r="${size*.55}"><title>旋转</title></circle></g>`;
}
function updateSymbolTools(){
  const active=editingSymbol(),symbolBar=$('symbolCanvasBar');
  symbolBar.hidden=!active;
  $('symbolLayers').hidden=!active;
  $('workspace').classList.toggle('symbol-workspace',active);
  $('board').dataset.symbolDrawing=String(active&&(tool==='pen'||symbolShapeTools.includes(tool)||symbolPlaceTools.includes(tool)));
  $('board').dataset.symbolPan=String(active&&symbolSpace);
  if(!active)return;
  $('symbolCanvasHint').textContent=symbolSpace?symbolHints.hand:symbolHints[tool]??symbolHints.select;
  $('symbolGridButton').setAttribute('aria-pressed',String(symbolGrid));
  for(const button of $('componentLibrary').querySelectorAll('[data-add]'))button.setAttribute('aria-pressed',String(button.dataset.add===`meter:${tool}`));
}
function renderSymbolLayers(){
  if(!editingSymbol())return;
  const list=$('symbolLayerList'),focused=document.activeElement?.dataset.symbolLayer;
  const data=[...state.components].reverse().map(c=>{
    const item=c.symbolItem,text=item.text||item.label;
    const title=componentName(c)+(text?` · ${text}`:'');
    return `<button type="button" data-symbol-layer="${c.id}" aria-pressed="${c.id===selected}" title="${esc(title)}">${esc(title)}</button>`;
  }).join('');
  if(list.innerHTML!==data)list.innerHTML=data;
  if(focused)list.querySelector(`[data-symbol-layer="${focused}"]`)?.focus({preventScroll:true});
}
function positionSymbolText(){
  const c=symbolTextEdit&&getComponent(symbolTextEdit.id);
  if(!c)return;
  const board=$('board'),matrix=board.getScreenCTM(),bounds=$('boardWrap').getBoundingClientRect(),input=$('symbolInlineText');
  const p=board.createSVGPoint();p.x=c.x;p.y=c.y;
  const screen=p.matrixTransform(matrix),scale=uiScale();
  input.style.left=`${(screen.x-bounds.x)/scale}px`;
  input.style.top=`${(screen.y-bounds.y)/scale}px`;
  input.style.fontSize=`${Math.max(13,Math.min(34,c.symbolItem.size*Math.hypot(matrix.a,matrix.b)/scale))}px`;
}
function beginSymbolText(c,initial=false){
  finishSymbolText();
  symbolTextEdit={id:c.id,initial};
  const input=$('symbolInlineText');
  input.value=initial?'':c.symbolItem.text;input.placeholder='输入文字';input.hidden=false;
  positionSymbolText();renderBoard();input.focus();input.select();
}
function finishSymbolText(cancel=false){
  if(!symbolTextEdit)return false;
  const edit=symbolTextEdit,input=$('symbolInlineText'),c=getComponent(edit.id);
  symbolTextEdit=null;input.hidden=true;
  if(c&&!cancel&&input.value.trim()&&input.value!==c.symbolItem.text){
    if(!edit.initial)pushHistory();
    c.symbolItem.text=input.value;update({route:false});
  }else renderBoard();
  return true;
}
function duplicateSelectedSymbol(){
  const c=getComponent(selected);
  if(!editingSymbol()||!c?.symbolItem)return;
  const next=meterEditor.duplicateSymbol(c,state);
  if(!next){toast('符号图形已达数量上限');return;}
  pushHistory();state.components.push(next);selected=next.id;update({route:false});
}
function renderBoard(){
  const physical=state.viewMode==='physical';
  const plugs=socketConnections(state.components),surfaceControls=!editingMeter&&tool==='select';
  if(physical)prepareCableDisplay();
  const focused=document.activeElement,owner=focused?.closest('[data-surface-owner]')?.dataset.surfaceOwner,selector=owner&&focused.dataset.meterControl?`[data-surface-owner="${owner}"] [data-meter-control="${focused.dataset.meterControl}"][data-meter-field="${focused.dataset.meterField}"]`:focused?.dataset.terminal?`[data-terminal="${focused.dataset.terminal}"]`:focused?.dataset.component?`[data-component="${focused.dataset.component}"]`:focused?.dataset.wire?`[data-wire="${focused.dataset.wire}"]`:null;
  const defs='<defs><radialGradient id="lampGlow"><stop offset="0" stop-color="#ffd477" stop-opacity=".9"/><stop offset=".55" stop-color="#ffde9b" stop-opacity=".3"/><stop offset="1" stop-color="#ffe69b" stop-opacity="0"/></radialGradient></defs>';
  const parts=!physical?state.components.map(schematicPose):editingMeter&&meterEditor.layer==='face'?[...state.components].sort((a,b)=>Number(b.surfaceItem.kind==='case')-Number(a.surfaceItem.kind==='case')):state.components;
  const components=parts.map(c=>{const reading=solution.components[c.id],meter=isMeter(c.type),input=meter?meterConnection(c,state.wires):null,box=physical?physicalHitBounds(c):componentHitBounds(c),l=physical?physicalLabelOffset(c):labelOffset(c),detail=componentDetail(c,reading,input),appearance={plugged:plugs.plugged.has(c.id),ports:visibleTerminals(c,state.wires,state.viewMode,{includeUnused:tool!=='select'}),power:Math.abs(componentPower(c,reading)),current:reading?.current??0,voltage:reading?.voltage??0,meterReading:c.meterDesign?meterValue(c,reading,input):null,meterType:input?.type,uncalibrated:input?.uncalibrated,coils:reading?.coils,internal:reading?.internal,wiredPosts:input?.wiredPosts,renderRotor:(id,reading)=>fan({id,x:0,y:0},reading),alternating:!c.meterDesign&&reading?.alternating,motion:store.data.settings.motion,time:performance.now()/1000,range:input?.range,detachControls:surfaceControls,interactiveControls:false,symbolPreview:c.symbolItem?meterEditor.artworkPreview(c):undefined,surfacePreview:c.surfaceItem?meterEditor.artworkPreview(c):undefined};return `<g class="component-group ${c.symbolItem?'symbol-art-edit ':''}${selected===c.id?'selected':''}"${c.symbolItem?` data-symbol-kind="${c.symbolItem.kind}"${symbolTextEdit?.id===c.id?' data-inline-edit="true"':''}`:''} data-component="${c.id}" role="button" tabindex="0" aria-label="${esc(componentName(c))} ${esc(label(c))}，${esc(detail)}"><rect class="component-hit" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="transparent"/>${c.meterDesign?`<title>${esc(componentName(c))}</title>`:''}<rect class="component-outline" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="8"/><g class="${physical?'physical-symbol':'component-symbol'}" transform="translate(${c.x} ${c.y}) rotate(${c.angle})${physical&&c.physicalFlip?' scale(-1 1)':''}">${physical?physicalSymbol(c,appearance):symbol(c,appearance)+(appearance.plugged?'':schematicTerminalLeads(c,appearance.ports))}</g>${c.type==='motor'?fan(c,reading)+(physical?'':`<text class="motor-letter" x="${c.x}" y="${c.y+8}">M</text>`):''}${!physical&&meter&&!c.meterDesign?.symbol?`<text class="meter-letter" x="${c.x}" y="${c.y+8}">${input.uncalibrated?'G':meterUnit(input.type)}</text>`:''}${boardComponentLabels(c,physical,l,detail)}</g>`;}).join('');
  const wires=state.wires.map((w,index)=>{const points=wirePoints(w,terminalPoint,state.viewMode),path=physical?displayedCable(w,points).path:straightWire(points),current=solution.wires[w.id]??0,hits=physical?'':points.slice(1).map((p,i)=>{const a=points[i];return `<rect class="wire-segment-hit" width="${Math.hypot(p.x-a.x,p.y-a.y)}" height="14" y="-7" transform="translate(${a.x} ${a.y}) rotate(${Math.atan2(p.y-a.y,p.x-a.x)*180/Math.PI})"/>`;}).join(''),color=['#ce6b59','#597da9','#659185','#b68b51'][index%4];return `<g data-wire="${w.id}" role="button" tabindex="0" aria-label="导线 ${w.id}" style="--wire-color:${color}">${hits}${physical?`<path class="physical-wire-shadow" d="${path}"/>`:''}<path class="wire-base ${selected===w.id?'selected':''}" d="${path}"/>${physical?`<path class="physical-wire-highlight" d="${path}"/>`:''}<path class="wire-hit" d="${path}"/>${state.showCurrent&&Math.abs(current)>1e-8?`<path class="wire-flow ${current<0?'reverse':''}" d="${path}"/>`:''}</g>`;}).join('');
  const connectedPorts=new Set(state.wires.flatMap(w=>[w.a,w.b]));
  const terminals=state.components.filter(c=>!plugs.plugged.has(c.id)).map(c=>
    visibleTerminals(c,state.wires,state.viewMode,{includeUnused:tool!=='select'}).map(i=>boardTerminalMarkup(c,i,connectedPorts,physical)).join('')).join('');
  const dots=physical?'':schematicJunctionDots(state,terminalPoint).map(p=>`<circle class="connection-dot" cx="${p.x}" cy="${p.y}" r="3.5"/>`).join('');
  const nodes=state.junctions.map(n=>`<g class="junction-group ${selected===n.id?'selected':''}" data-junction="${n.id}" data-terminal="${n.id}:0" role="button" tabindex="0" aria-label="接线节点 ${n.id.toUpperCase()}"><circle class="junction-hit" cx="${n.x}" cy="${n.y}" r="14"/><circle class="junction-ring" cx="${n.x}" cy="${n.y}" r="11"/><circle class="${physical?'junction-dot':'junction-anchor'} ${pendingTerminal===`${n.id}:0`?'pending':''}" cx="${n.x}" cy="${n.y}" r="5"/></g>`).join('');
  const empty=!state.components.length&&!state.junctions.length?`<g class="empty-board"><text class="canvas-empty" x="${camera.x}" y="${camera.y-15}">一个想法，一次新的实验。</text><text class="canvas-empty" x="${camera.x}" y="${camera.y+15}" style="font-size:11px">${editingSymbol()?'添加图形、接线柱或用画笔绘制':'添加元件开始搭建 · 拖动空白处自由探索'}</text></g>`:'';
  const board=$('board');
  if(!board.querySelector('[data-layer="wires"]'))board.innerHTML=defs+'<g data-layer="components"/><g data-layer="cords"/><g data-layer="wires"/><g data-layer="meter-controls"/><g data-layer="terminals"/><path id="wirePreview" class="wire-preview"/><g data-layer="symbol-preview"/><g data-layer="symbol-selection"/><g data-layer="empty"/>';
  const cords=applianceCords(plugs.connections).map(({id,pins,points})=>`<path class="appliance-cord" data-plug="${id}" data-plug-pins="${pins}" d="${straightWire(points)}"/>`).join('');
  renderBoardLayer(board.querySelector('[data-layer="cords"]'),cords);
  renderBoardLayer(board.querySelector('[data-layer="components"]'),components);
  renderBoardLayer(board.querySelector('[data-layer="wires"]'),wires);
  const controls=surfaceControls?parts.filter(c=>physical?c.meterDesign?.face:c.meterDesign?.symbol?.items).map(c=>`<g data-surface-owner="${c.id}" transform="translate(${c.x} ${c.y}) rotate(${c.angle})${physical&&c.physicalFlip?' scale(-1 1)':''}">${physical?physicalMeterControls(c):schematicMeterControls(c)}</g>`).join(''):'';
  renderBoardLayer(board.querySelector('[data-layer="meter-controls"]'),controls);
  board.querySelector('[data-layer="terminals"]').innerHTML=terminals+nodes+dots;
  board.querySelector('[data-layer="empty"]').innerHTML=empty;
  const selectionLayer=board.querySelector('[data-layer="symbol-selection"]');
  if(!editingSymbol()){selectionLayer.innerHTML='';board.querySelector('[data-layer="symbol-preview"]').innerHTML='';}
  board.dataset.tool=tool;board.dataset.viewMode=state.viewMode;
  board.dataset.activeBells=mountedBells().size+state.components.filter(c=>c.type==='bell'&&Math.abs(solution.components[c.id]?.power??0)>1e-9).length;
  const renderedRotors=new Set(Array.from(board.querySelectorAll('.motor-fan'),el=>el.dataset.motorId));
  for(const id of rotors.keys())if(!renderedRotors.has(id))rotors.delete(id);
  startFanFrames();
  updateViewport();renderPreview();if(selector)$('board').querySelector(selector)?.focus({preventScroll:true});
}
function renderPreview(){const el=$('wirePreview');if(!el)return;
  const preview=$('board').querySelector('[data-layer="symbol-preview"]');
  const drawing=gesture?.kind==='symbolDraw'&&gesture.shape;
  preview.innerHTML=drawing?`<g class="component-symbol symbol-draft" transform="translate(${drawing.x} ${drawing.y}) rotate(${drawing.angle})">${symbolItemArt(drawing)}</g>`:'';
  el.classList.toggle('symbol-stroke-preview',gesture?.kind==='symbolStroke');
  if(gesture?.kind==='symbolStroke'){el.setAttribute('d',straightWire(gesture.points));return;}
if(pendingTerminal&&lastPointer){const p=terminalPoint(pendingTerminal);el.setAttribute('d',state.viewMode==='physical'?straightWire([p,...pendingTrace,lastPointer]):`M${p.x} ${p.y}H${lastPointer.x}V${lastPointer.y}`);}else el.setAttribute('d','');}
function renderReadings(){
  renderPhysics();
  const reading=solution.components[selected],alternating=reading?.alternating||isAlternatingSource(getComponent(selected)?.type);
  if($('voltageLabel'))$('voltageLabel').textContent=alternating?'U(t)':'U';
  if($('currentLabel'))$('currentLabel').textContent=alternating?'I(t)':'I';
  if($('powerLabel'))$('powerLabel').textContent=alternating?'瞬时功率':'电功率';
  if($('selectedVoltage'))$('selectedVoltage').textContent=fixed(getJunction(selected)?solution.nodes[`${selected}:0`]:reading?.voltage??0)+' V';
  if($('selectedCurrent'))$('selectedCurrent').textContent=fixed(getWire(selected)?solution.wires[selected]:reading?.current??0)+' A';
  if($('selectedPower'))$('selectedPower').textContent=fixed(alternating?reading?.power??0:Math.abs(reading?.power??0))+' W';
}
function updatePropertiesTitle(){
  const c=getComponent(selected),n=getJunction(selected),w=getWire(selected);
  $('propertiesTitle').textContent=compactProperties.matches?(c?componentName(c)+label(c):n?'接线节点 '+n.id.toUpperCase():w?'导线 '+w.id.toUpperCase():'元件属性'):(c?'元件属性':n?'节点属性':'导线属性');
}
compactProperties.addEventListener('change',updatePropertiesTitle);
function renderProperties(){
  renderSymbolLayers();
  const panel=$('componentProperties'),c=getComponent(selected),n=getJunction(selected),w=getWire(selected);
  const hasSelection=!!(c||n||w);$('propertiesSection').hidden=!hasSelection;$('inspector').hidden=!hasSelection;updatePropertiesTitle();
  if(panel.dataset.selection!==String(selected)){panel.dataset.selection=String(selected);if((c||n||w)&&!reducedMotion.matches)panel.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});}
  if(editingMeter&&c){
    meterEditor.itemProperties(panel,c,{
      delete:()=>deleteSelected(),duplicate:duplicateSelectedSymbol,
      rotate:()=>{const before=clone(state);pushHistory();moveItem(state,c.id,{angle:(c.angle+90)%360},before);update({route:false});}
    });
    if(c.meterPart){
      panel.querySelector('.property-actions').insertAdjacentHTML('beforebegin',componentReadingsMarkup);
      renderReadings();
    }
    return;
  }
  if(n){const count=state.wires.filter(w=>w.a===`${n.id}:0`||w.b===`${n.id}:0`).length;panel.innerHTML=`<div class="selected-info"><span class="selected-icon">${icon('junction')}</span><div><strong>接线节点 ${n.id.toUpperCase()}</strong></div></div><div class="junction-property">已连接 <b>${count}</b> 条导线<br>X ${fixed(n.x,0)} · Y ${fixed(n.y,0)}<br>相对参考端电位 <b id="selectedVoltage">—</b></div><p class="node-instructions">选择模式可拖动节点。导线工具下，点击或拖动此节点开始连接。</p><div class="property-actions"><button id="startNodeWire">${icon('junction')}从此节点连接</button><button id="deleteSelected">${icon('trash')}删除</button></div>`;$('startNodeWire').onclick=()=>{setTool('junction');beginWire(`${n.id}:0`);};$('deleteSelected').onclick=()=>deleteSelected();renderReadings();return;}
  if(w){panel.innerHTML=`<div class="selected-info"><span class="selected-icon">${icon('wire')}</span><div><strong>导线</strong></div></div><p class="node-instructions">使用接线节点工具点击导线，可以插入分支节点。普通导线交叉不会自动接通。</p><div class="component-physics">导线电流 <b id="selectedCurrent">—</b></div><div class="property-actions"><button id="insertNodeTool">${icon('junction')}接线节点</button><button id="deleteSelected">${icon('trash')}删除导线</button></div>`;$('insertNodeTool').onclick=()=>setTool('junction');$('deleteSelected').onclick=()=>deleteSelected();renderReadings();return;}
  if(!c){panel.replaceChildren();return;}
  const d=definitions[c.type],parameter=valueParameters[c.type]??['电阻值','R'];
  panel.innerHTML=`<div class="selected-info"><span class="selected-icon">${partThumbnail(c.type,'inspector',c.meterDesign)}</span><div><strong>${esc(componentName(c))} ${label(c)}</strong></div></div>`+(d.unit?`<div class="property-label"><span>${parameter[0]}</span><b>${parameter[1]}</b></div><label class="value-input"><input id="propertyNumber" type="number" step="any" required value="${c.value}" aria-label="${d.name} ${label(c)} ${parameter[0]}"><span>${d.unit}</span></label><input id="propertyRange" type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${c.value}" aria-label="滑动调整${d.name}"><div class="range-labels"><span>${d.min} ${d.unit}</span><span>${d.max} ${d.unit}</span></div>`:c.type==='switch'?`<button id="switchToggle" class="switch-action">${c.closed?'断开开关':'闭合开关'}</button>`:isSelectorSwitch(c.type)?selectorProperties(c):'')+(c.type==='fuse'&&c.blown?'<button id="replaceFuse" class="switch-action">更换保险丝</button>':'')+`${componentReadingsMarkup}<div class="property-actions"><button id="rotateComponent">${icon('rotate')}旋转 90°</button><button id="deleteSelected">${icon('trash')}删除</button></div>`;
  $('rotateComponent').onclick=()=>{const before=clone(state);pushHistory();moveItem(state,c.id,{angle:(c.angle+90)%360},before);update({route:false});};$('deleteSelected').onclick=()=>deleteSelected();
  panel.querySelectorAll('[data-spdt-position]').forEach(button=>button.onclick=()=>toggleSwitch(c.id,Number(button.dataset.spdtPosition)));
  if($('switchThrowCount'))$('switchThrowCount').onchange=event=>editSwitchThrowCount(c,event.currentTarget);
  if($('switchToggle'))$('switchToggle').onclick=()=>toggleSwitch(c.id);if($('replaceFuse'))$('replaceFuse').onclick=()=>{pushHistory();c.blown=false;update();};
  if(d.unit)bindComponentParameter(c,'value',{number:$('propertyNumber'),range:$('propertyRange'),valid:value=>validComponentValue(c.type,value),refresh:c.type==='rheostat'?()=>syncRheostatInputs(c):undefined});
  if(isMeter(c.type)){
    const input=meterConnection(c,state.wires),unit=input.uncalibrated?'μA':meterUnit(input.type);
    const hasDial=c.meterDesign?.face?.items.some(item=>item.kind==='dial');
    const description=c.meterDesign?`${visibleTerminals(c,state.wires,state.viewMode).length} 个外部接线柱${hasDial&&input.uncalibrated?'':` · ${input.uncalibrated?'按表头电流显示':input.error?'所接量程未校准':`内阻 ${formatMeterNumber(input.resistance)} Ω`}`}`:
      '左柱为公共负端，中柱为小量程正端，右柱为大量程正端。更换正接线柱即可更改量程。';
    const summary=hasDial?'表盘示数 <span id="meterFaceReading"></span>':
      input.error&&!input.uncalibrated?'当前量程未校准':`当前量程：0–${formatMeterNumber(input.range)} ${unit}`;
    panel.querySelector('.property-actions').insertAdjacentHTML('beforebegin',`<div class="meter-range-info"><strong><span id="meterReadingKind"></span>${summary}</strong><p>${description}</p><b id="meterWarning" class="meter-warning" role="status" hidden></b></div>`);
    renderRangeControls(panel,c);
    if(store.data.settings.experimentalMeterEditor){
      panel.querySelector('.property-actions').insertAdjacentHTML('afterbegin',`<button id="editPlacedMeter">${icon('pencil')}改装此表</button>`);
      $('editPlacedMeter').onclick=()=>showMeterEditor(`placed:${c.id}`);
    }
  }
  renderComponentControls(c);renderReadings();
}
const selectorPositions=c=>Array.from({length:switchThrowCount(c)},(_,index)=>index+1);
function selectorProperties(c){
  const variable=c.type==='rangeSwitch',min=minimumSwitchThrows(c.id,state.wires);
  const countField=variable?`<label class="property-label" for="switchThrowCount">档位数</label><label class="value-input"><input id="switchThrowCount" type="number" min="${min}" max="${rangeSwitchThrows.max}" step="1" required value="${c.throws}"></label>`:'';
  const buttons=selectorPositions(c).map(position=>`<button class="switch-action${c.position===position?' active':''}" data-spdt-position="${position}" aria-pressed="${c.position===position}">公共端 → ${position}</button>`).join('');
  return `${countField}<div class="property-label"><span>接通支路</span><b>C → ${c.position}</b></div><div class="spdt-options${variable?' multi-throw-options':''}" role="group" aria-label="${definitions[c.type].name}接通支路">${buttons}</div>`;
}
function editSwitchThrowCount(c,input){
  const count=input.valueAsNumber,min=minimumSwitchThrows(c.id,state.wires);
  if(!validSwitchThrows(count)||count<min){
    input.value=c.throws;
    toast(`档位数须在 ${min}–${rangeSwitchThrows.max} 之间。`);
    return;
  }
  if(count===c.throws)return;
  const before=clone(state);
  pushHistory(before);
  moveItem(state,c.id,{throws:count,position:Math.min(c.position,count)},before);
  update({route:false});
}
function bindComponentParameter(c,property,{number,range,scale=1,valid,parse=value=>value,refresh}){
  let before;
  function applyValue(value){
    c[property]=value;
    recompute();
    renderBoard();
    renderReadings();
    refresh?.();
    syncAudio();
    saveSoon();
  }
  if(number){
    number.onchange=()=>{
      const value=parse(number.valueAsNumber);
      if(!valid(value)){
        if(refresh)refresh();else number.value=c[property];
        toast('请输入合法的元件参数');
        return;
      }
      if(value===c[property]){refresh?.();return;}
      pushHistory();
      applyValue(value);
      if(range)range.value=value*scale;
      if(c.type==='fuse'&&c.blown)renderProperties();
    };
  }
  if(range){
    range.oninput=()=>{
      before??=clone(state);
      applyValue(range.valueAsNumber/scale);
      if(number)number.value=c[property];
    };
    range.onchange=()=>{
      if(before&&before.components.find(item=>item.id===c.id)?.[property]!==c[property])pushHistory(before);
      before=null;
      if(c.type==='fuse'&&c.blown)renderProperties();
    };
  }
}
function renderKettleControls(c){
  const {minLiters,maxLiters}=KETTLE_MODEL;
  const heading=$('componentProperties').querySelector('.selected-info');
  heading.insertAdjacentHTML('afterend',`<div class="kettle-heat-status"><strong id="kettleTemperature"></strong><span id="kettleHeatStatus" role="status"></span></div>
    <button id="kettleToggle" type="button" class="switch-action"></button>
    <label class="property-label" for="waterLiters">水量<span>${minLiters}–${maxLiters} L</span></label>
    <label class="value-input"><input id="waterLiters" type="number" min="${minLiters}" max="${maxLiters}" step=".1" value="${c.waterLiters}"><span>L</span></label>
    <div id="kettleThermal" class="component-physics"></div>
    <p class="component-model-note">电热功率 P = I²R，水的储热 Q = cmΔT。改变水量或功率，比较升温速度。</p>
    <button id="refillKettle" class="switch-action">换水至室温</button>`);
  $('kettleToggle').onclick=()=>{
    pushHistory();
    c.heaterOn=!kettleSwitchOn(c);
    c.boiled=false;
    persist();
    recompute();
    renderBoard();
    renderReadings();
    syncAudio();
  };
  $('waterLiters').onchange=event=>{
    const input=event.target,liters=input.valueAsNumber;
    if(!validWaterVolume(liters)){input.value=c.waterLiters;toast('请输入范围内的水量');return;}
    if(liters===c.waterLiters)return;
    pushHistory();
    c.waterLiters=liters;
    refillKettle(c);
    update({route:false});
  };
  $('refillKettle').onclick=()=>{pushHistory();refillKettle(c);update({route:false});};
}
function renderComponentControls(c){
  const actions=$('componentProperties').querySelector('.property-actions');
  let html=`<p class="component-model-note">${definitions[c.type].note??''}</p>`;
  if(isVoltageSource(c.type)){
    const name=c.type==='battery'?'电池内阻':'电源内阻';
    html+=`<label class="property-label" for="internalResistance">${name} r<span>Ω</span></label><label class="value-input"><input id="internalResistance" type="number" step="any" required value="${c.internalResistance??0}" aria-label="${name}"><span>Ω</span></label><div id="componentPhysics" class="component-physics"></div>`;
  }
  if(isAlternatingSource(c.type))html+=`<label class="property-label" for="sourceFrequency">频率 f<span>${acFrequency.min}–${acFrequency.max} Hz</span></label><label class="value-input"><input id="sourceFrequency" type="number" min="${acFrequency.min}" max="${acFrequency.max}" step="any" required value="${c.frequency}"><span>Hz</span></label>`;
  if(c.type==='breaker')html+='<button id="breakerToggle" class="switch-action"></button><p id="breakerStatus" class="component-physics" role="status"></p>';
  if(c.type==='energyMeter')html+='<div class="component-power">累计净电能 <b id="energyKWh">—</b></div><button id="resetEnergy" class="switch-action">清零电能读数</button>';
  if(c.type==='socket')for(const pins of socketPins){
    const id=`socketPlug${pins}`,current=c[socketFields[pins]]??'';
    const options=[['','空置'],...socketChoices(c,pins).map(appliance=>[appliance.id,`${definitions[appliance.type].name} ${label(appliance)}`])];
    const caption=pins===2?'两孔 · 两脚插头':'三孔 · 带地线插头';
    if(options.length===2)html+=`<span class="property-label" id="${id}-label">${caption}</span>${segmentedOptions(id,`${id}-label`,options,current)}`;
    else html+=`<label class="property-label" for="${id}">${caption}</label><select id="${id}"${options.length===1?' disabled':''}>${options.map(([value,text])=>`<option value="${value}"${value===current?' selected':''}>${text}</option>`).join('')}</select>`;
  }
  if(c.type==='householdKettle')html+=`<button id="caseFault" class="switch-action" aria-pressed="${c.caseFault}">${c.caseFault?'移除外壳故障':'模拟火线碰外壳'}</button><p id="caseStatus" class="component-physics" role="status"></p>`;
  if(c.type==='householdKettle')renderKettleControls(c);
  if(['breaker','energyMeter','socket','ground'].includes(c.type)||isHouseholdLoad(c.type))html+='<div id="componentPhysics" class="component-physics"></div>';
  if(c.type==='rheostat')html+=`<label class="property-label" for="sliderPosition">滑片位置 P</label>
    <input id="sliderPosition" type="range" min="0" max="100" step="1"><div class="range-labels"><span>A 端 · 0%</span><span>B 端 · 100%</span></div>
    <div class="rheostat-values">
      <label for="rheostatPosition">滑片位置<span class="value-input"><input id="rheostatPosition" type="number" min="0" max="100" step="any" required><span>%</span></span></label>
      <label for="rheostatResistanceA">A–P<span class="value-input"><input id="rheostatResistanceA" type="number" min="0" step="any" required><span>Ω</span></span></label>
      <label for="rheostatResistanceB">B–P<span class="value-input"><input id="rheostatResistanceB" type="number" min="0" step="any" required><span>Ω</span></span></label>
    </div><p id="rheostatTotal" class="component-physics"></p>`;
  if(c.type==='motor')html+=`<button id="motorStall" class="switch-action" aria-pressed="${c.stalled}">${c.stalled?'释放转子':'按住转子（堵转）'}</button><div id="componentPhysics" class="component-physics"></div>`;
  if(c.type==='capacitor'||isAlternatingSource(c.type))html+=`<label class="property-label" for="simulationRate">观察速度</label><select id="simulationRate"><option value="1">正常速度</option><option value="0.1">慢放 10 倍</option><option value="0.01">慢放 100 倍</option></select>`;
  if(c.type==='capacitor')html+='<button id="dischargeCapacitor" class="switch-action">清空电荷，重新观察</button><div id="componentPhysics" class="component-physics"></div>';
  if(c.type==='led')html+='<div id="componentPhysics" class="component-physics" role="status"></div>';
  actions.insertAdjacentHTML('beforebegin',`<div class="component-controls">${html}</div>`);
  if($('internalResistance'))bindComponentParameter(c,'internalResistance',{number:$('internalResistance'),valid:validInternalResistance});
  if($('sourceFrequency'))bindComponentParameter(c,'frequency',{number:$('sourceFrequency'),valid:validAcFrequency});
  if($('breakerToggle'))$('breakerToggle').onclick=()=>toggleSwitch(c.id);
  if($('resetEnergy'))$('resetEnergy').onclick=()=>{pushHistory();c.energyKWh=0;update({route:false});};
  if(c.type==='socket')for(const pins of socketPins)$('socketPlug'+pins).onchange=event=>{
    const next=event.target.value||null;
    if(next&&!socketChoices(c,pins).some(appliance=>appliance.id===next))return;
    pushHistory();
    c[socketFields[pins]]=next;
    cancelWire();update({route:false});
  };
  if($('caseFault'))$('caseFault').onclick=()=>{pushHistory();c.caseFault=!c.caseFault;update({route:false});};
  if(c.type==='rheostat')bindRheostatControls(c);
  if($('motorStall'))$('motorStall').onclick=()=>{pushHistory();c.stalled=!c.stalled;update({route:false});};
  if($('simulationRate')){$('simulationRate').value=String(state.simulationRate??1);$('simulationRate').onchange=()=>{state.simulationRate=Number($('simulationRate').value);saveSoon();};}
  if($('dischargeCapacitor'))$('dischargeCapacitor').onclick=()=>{pushHistory();simulation.discharge(c.id,state.components);update({route:false});};
}
function syncRheostatInputs(c){
  const values={rheostatPosition:100*c.slider,rheostatResistanceA:c.value*c.slider,rheostatResistanceB:c.value*(1-c.slider)};
  $('sliderPosition').value=values.rheostatPosition;
  for(const [id,value] of Object.entries(values))$(id).value=Number(value.toPrecision(12));
  $('rheostatResistanceA').max=$('rheostatResistanceB').max=c.value;
  $('rheostatTotal').textContent=`A–B：${c.value} Ω`;
}
function bindRheostatControls(c){
  c.slider??=1;
  const refresh=()=>syncRheostatInputs(c),valid=value=>value>=0&&value<=1;
  bindComponentParameter(c,'slider',{range:$('sliderPosition'),scale:100,valid,refresh});
  for(const [id,parse] of [['rheostatPosition',value=>value/100],['rheostatResistanceA',value=>value/c.value],['rheostatResistanceB',value=>1-value/c.value]]){
    const number=$(id);
    bindComponentParameter(c,'slider',{number,valid,parse,refresh});
    number.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();number.blur();}};
  }
  refresh();
}
function renderPhysics(){
  const meter=getComponent(selected),warning=$('meterWarning');
  if(isMeter(meter?.type)&&warning){
    const connection=meterConnection(meter,state.wires),reading=solution.components[meter.id];
    const scale=meterScale(meterValue(meter,reading,connection),connection.range,!meter.meterDesign&&reading?.alternating);
    if($('meterFaceReading'))$('meterFaceReading').textContent=meterFaceReadouts(meter,reading,connection);
    $('meterReadingKind').textContent=reading?.alternating?'交流瞬时读数 · ':'';
    warning.textContent=connection.conflict?(meter.meterDesign?'已连接多个量程柱。读取量程时请选择一个。':'两个正接线柱同时接线，请保留一个。'):(connection.uncalibrated?undefined:connection.error)??(scale.overload?
      (meter.meterDesign?'已超量程，请减小被测值。':'已超量程，请改接大量程或减小被测值。'):
      scale.reversed?'电表反接，请检查正负接线柱。':'');
    warning.hidden=!warning.textContent;
  }
  const target=$('componentPhysics'),c=getComponent(selected);if(!target||!c||$('componentProperties').dataset.selection!==String(selected))return;const r=solution.components[c.id];
  if(c.type==='battery')target.textContent=Math.abs(r.current)===Infinity?solution.message:`路端电压 ${fixed(r.voltage)} V · 内阻发热 ${fixed(r.internalPower)} W`;
  if(c.type==='acSource'){
    target.textContent=solution.status==='invalid'?solution.message:solution.status==='short'?'电源短路，请检查接线。':`峰值 ${fixed(c.value*Math.SQRT2)} V · 内阻发热 ${fixed(r.internalPower)} W`;
  }
  if(c.type==='mains'||c.type==='breaker'||isHouseholdLoad(c.type)){
    const measured=solution.measurements?.[c.id];
    if(c.type==='breaker'){
      const status=$('breakerStatus'),message=c.tripped?'已跳闸':c.closed?'已合闸':'已断开';
      if(status.textContent!==message)status.textContent=message;
      $('breakerToggle').textContent=c.tripped?'复位并合闸':c.closed?'断开空气开关':'合闸';
      $('breakerToggle').setAttribute('aria-pressed',String(c.closed));
      target.textContent=measured?`电流有效值 ${fixed(measured.current)} A`:'';
    }else if(c.type==='mains'){
      target.textContent=solution.status==='invalid'?solution.message:solution.status==='short'?'电源短路，请检查接线。':
        `路端电压有效值 ${fixed(measured?.voltage)} V · 总电流有效值 ${fixed(measured?.current)} A · 输出有功功率 ${fixed(measured?-measured.power:null)} W`;
    }else{
      target.textContent=`等效电阻 ${fixed(householdResistance(c.value))} Ω`+
        (measured?` · 电压有效值 ${fixed(measured.voltage)} V · 电流有效值 ${fixed(measured.current)} A · 有功功率 ${fixed(measured.power)} W`:'');
    }
  }
  if(c.type==='energyMeter'){
    $('energyKWh').textContent=`${(c.energyKWh??0).toFixed(6)} kWh`;
    const measured=solution.measurements?.[c.id]??(!r.alternating?r:null);
    target.textContent=measured?`电压有效值 ${fixed(measured.voltage)} V · 有功功率 ${fixed(measured.power)} W`:'正在测量有功功率…';
  }
  if(c.type==='socket'){
    const measured=solution.measurements?.[c.id];
    target.textContent=(r.grounded?'PE 已接地':'PE 未接地')+(measured?` · 插座电压有效值 ${fixed(measured.voltage)} V`:'');
  }
  if(c.type==='ground')target.textContent='参考电位 0 V';
  if(c.type==='householdKettle'){
    const thermal=kettleAppearance(c,componentPower(c,r));
    $('kettleTemperature').textContent=`${fixed(thermal.temperature,1)} °C`;
    const heatStatus=$('kettleHeatStatus'),heatMessage=kettleStatusText[thermal.state];
    if(heatStatus.textContent!==heatMessage)heatStatus.textContent=heatMessage;
    const button=$('kettleToggle');
    const action=kettleSwitchOn(c)?'停止加热':'开始加热';
    if(button.textContent!==action)button.textContent=action;
    button.setAttribute('aria-pressed',String(kettleSwitchOn(c)));
    const stored=storedWaterHeat(c),input=c.heatingJoules??0;
    $('kettleThermal').textContent=`已输入 ${fixed(input,1)} J · 水储热 ${fixed(stored,1)} J · 已散失 ${fixed(Math.max(0,input-stored),1)} J`;
    const rms=solution.measurements?.[c.id]?.caseVoltage;
    const stateText=r.grounded?'外壳已接地':c.caseFault?'外壳故障 · PE 未接地':'外壳未接地';
    const value=rms!=null?` · 对地电压有效值 ${fixed(rms)} V`:'';
    const status=$('caseStatus'),content=stateText+value;
    if(status.textContent!==content)status.textContent=content;
    status.classList.toggle('meter-warning',c.caseFault&&!r.grounded);
  }
  if(c.type==='motor')target.innerHTML=`反电动势 ${fixed(r.backEmf)} V<br>发热 ${fixed(r.heatPower)} W · 机械功率 ${fixed(r.mechanicalPower)} W<br>U = E反 + Ir`;
  if(c.type==='capacitor')target.textContent=`电荷 ${fixed(c.value*(c.chargeVoltage??0)*.001)} mC · 储能 ${fixed(c.value*(c.chargeVoltage??0)**2*.0005)} mJ`;
  if(c.type==='led'){target.classList.toggle('meter-warning',r.current>.02000001);target.textContent=r.voltage<-.01?'反向截止':r.current>.02000001?`电流 ${fixed(r.current*1000,1)} mA，超过 20 mA；请增大串联限流电阻。`:r.current>1e-8?`正向发光 · ${fixed(r.current*1000,1)} mA`:'未达到正向导通电压';}
}
function prepareRoutes(){routeCircuit(state,state.viewMode,{preservePhysical:state.routingVersion===1,preserveSchematic:true});state.routingVersion=1;}
function update({route=true}={}){if(editingMeter)meterEditor.park();pruneLayoutCaches(state);if(route)routeCircuit(state,state.viewMode,{preservePhysical:true,preserveSchematic:true});recompute();renderModeControls();$('currentToggle').checked=state.showCurrent;renderBoard();renderProperties();updateHistoryButtons();syncAudio();saveSoon();}
function partThumbnail(type,scope='library',template){return state.viewMode==='physical'?physicalThumbnail(type,scope,template):thumbnail(type,template);}
function renderLibrary(){
  libraryDrag.cancel();
  $('workspace').dataset.libraryColumns=store.data.settings.libraryColumns;
  const library=$('componentLibrary');
  library.dataset.viewMode=state.viewMode;
  library.setAttribute('aria-label',editingSymbol()?'绘图工具':'元件库');
  const items=editingMeter?meterEditor.cards():[...visibleComponentTypes(store.data.settings).map(type=>({key:type,type,name:definitions[type].name})),
    ...meterLibrary().map(({key,template})=>({key,type:template.type,name:template.name,template}))];
  library.innerHTML=items.map(({key,type,name,template,thumb})=>{
    return `<button class="component-card" data-add="${key}" draggable="false" aria-label="${editingSymbol()?esc(name):'添加'+esc(name)}" title="${esc(name)}"${editingSymbol()?` aria-pressed="${key==='meter:'+tool}"`:''}><span class="component-thumb">${thumb??partThumbnail(type,'library',template)}</span><span><strong>${esc(name)}</strong></span></button>`;
  }).join('')||'<p class="library-empty">没有显示的元件</p>';
}
function renderLibrarySettings(){
  const settings=store.data.settings,visible=new Set(visibleComponentTypes(settings));
  syncSegmentedOptions($('libraryColumnSetting'),settings.libraryColumns);
  $('libraryPresetSetting').value=settings.libraryPreset;
  for(const control of $('libraryVisibilityFields').querySelectorAll('input')){
    control.checked=visible.has(control.dataset.libraryVisibility);
  }
}
function saveLibrarySettings(values){
  try{
    store.settings(values);
    renderLibrary();
    requestAnimationFrame(()=>{updateDock();updateViewport();});
  }catch(error){toast(saveErrorMessage(error));}
  renderLibrarySettings();
}
function renderModeControls(){
  const physical=state.viewMode==='physical',drawingTab=physical?'physicalTab':'schematicTab',workspaceTab=editingMeter?'meterEditorButton':'mainExperimentButton';
  for(const el of document.querySelectorAll('.view-mode-switch [role="tab"]')){
    const selected=el.id===drawingTab||el.id===workspaceTab;
    el.classList.toggle('active',selected);el.setAttribute('aria-pressed',String(selected));el.setAttribute('aria-selected',String(selected));el.tabIndex=selected?0:-1;
  }
  const experimental=store.data.settings.experimentalMeterEditor;
  $('meterEditorButton').parentElement.hidden=!experimental;
  $('workspace').setAttribute('aria-labelledby',experimental?workspaceTab+' '+drawingTab:drawingTab);
  $('meterSymbolButton').setAttribute('aria-pressed',String(editingSymbol()));
  for(const id of ['pen','hand'])document.querySelector(`[data-tool="${id}"]`).hidden=!editingSymbol();
  updateSymbolTools();
  $('meterWorkspaceTools').hidden=!editingMeter;
  $('meterInsideButton').setAttribute('aria-pressed',String(editingMeter&&meterEditor.layer==='inside'));
  $('meterFaceButton').setAttribute('aria-pressed',String(editingMeter&&meterEditor.layer==='face'));
  document.querySelector('[data-tool="junction"]').hidden=editingArtwork();
  $('boardWrap').classList.toggle('physical-board',physical);$('board').setAttribute('aria-label',editingSymbol()?'电路图符号画板':physical?'交互实物连接图':'交互电路图');
  if($('componentLibrary').dataset.viewMode!==state.viewMode)renderLibrary();
}
function cancelWire(){pendingTerminal=null;pendingTrace=[];renderPreview();}
function beginWire(key){pendingTerminal=key;pendingTrace=[];lastPointer=terminalPoint(key);renderBoard();}
let converting=false;
async function setViewMode(mode){
  if(converting||!activeId||!['schematic','physical'].includes(mode))return;
  if(mode===state.viewMode)return;
  if(editingMeter){finishSymbolText();meterEditor.setViewMode(mode);return;}
  converting=true;stopCameraAnimation();resetGestures();cancelWire();const buttons=[...document.querySelectorAll('.drawing-mode-switch [role="tab"]')];buttons.forEach(el=>{el.disabled=true;el.classList.toggle('active',el.dataset.viewMode===mode);});$('board').setAttribute('aria-busy','true');
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  try{const converted=convertView(state,mode,{...camera,zoom});if(converted.view){camera={x:converted.view.x,y:converted.view.y};zoom=converted.view.zoom;}if(!getItem(selected)&&!getWire(selected))selected=null;update({route:false});animateSurface($('board'));animateSurface($('componentLibrary'));if(converted.newLayout)fitAll();}
  catch(error){renderModeControls();toast(error.message||'视图转换失败，请重试。');}
  finally{converting=false;buttons.forEach(el=>el.disabled=false);$('board').removeAttribute('aria-busy');}
}
function setTool(next){
  if((editingArtwork()&&next==='junction')||(symbolTools.includes(next)&&!editingSymbol()))return;
  if(next!==tool)finishSymbolText();
  tool=next;cancelWire();document.querySelectorAll('button[data-tool]').forEach(el=>{el.classList.toggle('active',el.dataset.tool===tool);el.setAttribute('aria-pressed',String(el.dataset.tool===tool));});
  $('board').dataset.tool=tool;updateSymbolTools();if(solution)renderBoard();
}
function select(id){selected=id;renderBoard();renderProperties();}
function toggleSwitch(id,position){
  const c=getComponent(id);
  if(!isManualSwitch(c?.type))return;
  const selector=isSelectorSwitch(c.type);
  if(selector){
    const count=switchThrowCount(c);
    position??=c.position%count+1;
    if(!validSwitchPosition(position,count)||position===c.position)return;
  }
  lastSwitchClick=null;pushHistory();selected=c.id;pendingTerminal=null;
  if(selector)c.position=position;
  else {c.closed=!c.closed;if(c.type==='breaker')c.tripped=false;}
  update();
}
function addComponent(key,point,shape){if(!activeId)return;
  if(editingMeter){
    const p=point??{x:camera.x+(state.nextId%3-1)*105,y:camera.y+(Math.floor(state.nextId/3)%2?55:-55)};
    const origin=shape?{x:shape.x,y:shape.y}:canvasPoint(p,editingSymbol()&&symbolGrid);
    const c=meterEditor.add(key.slice(6),origin,state,shape);
    if(!c){toast('该类元件已达到数量上限');return;}
    pushHistory();if(state.viewMode==='schematic'&&!editingSymbol())Object.assign(c,schematicSnap(state,c,p));state.components.push(c);state.nextId++;selected=c.id;cancelWire();if(editingSymbol())setTool('select');update();return c;
  }
  const template=meterLibrary().find(meter=>meter.key===key)?.template,type=template?.type??key;if(!Object.hasOwn(definitions,type))return;if(state.components.length>=200){toast('元件较多，请先保存当前实验后继续其他实验。');return;}pushHistory();const num=state.components.filter(c=>c.type===type).reduce((m,c)=>Math.max(m,Number(c.id.slice(1))),0)+1,prefix=definitions[type].idPrefix??({battery:'e',lamp:'l',resistor:'r',switch:'s',ammeter:'a',voltmeter:'v'}[type]??type[0]);const p=point??{x:camera.x+((state.nextId%3)-1)*110,y:camera.y+((Math.floor(state.nextId/3)%2)?45:-45)};const c=component(`${prefix}${num}`,type,Math.round(p.x/10)*10,Math.round(p.y/10)*10,undefined,0);if(template)c.meterDesign=clone(template);else Object.assign(c,store.data.settings.componentPresets[type]);if(state.viewMode==='schematic')Object.assign(c,schematicSnap(state,c,p));state.components.push(c);state.nextId++;state.preset='free';selected=c.id;cancelWire();update();}
function deleteSelected(id=selected){if(!id)return;pushHistory();if(getWire(id))state.wires=state.wires.filter(w=>w.id!==id);else{state.components=state.components.filter(c=>c.id!==id);for(const layout of Object.values(state.meterLayouts??{}))delete layout[id];for(const c of state.components)if(c.type==='socket')for(const pins of socketPins)if(c[socketFields[pins]]===id)c[socketFields[pins]]=null;state.junctions=state.junctions.filter(n=>n.id!==id);state.wires=state.wires.filter(w=>!w.a.startsWith(id+':')&&!w.b.startsWith(id+':'));}selected=null;pendingTerminal=null;state.preset='free';update();}
function nextWire(){return `w${Date.now()}${state.nextId++}`;}
function makeWire(source,target){const wire={id:nextWire(),a:source,b:target};if(state.viewMode==='physical'){const scale=viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale;wire.physicalVia=tracedRoute(pendingTrace,terminalPoint(source),terminalPoint(target),.75/scale);}return wire;}
function connectTerminal(key){if(!pendingTerminal){beginWire(key);return;}if(pendingTerminal===key){cancelWire();renderBoard();return;}if(state.wires.some(w=>(w.a===pendingTerminal&&w.b===key)||(w.b===pendingTerminal&&w.a===key))){cancelWire();renderBoard();toast('这两个接线端已经连接');return;}if(state.wires.length>=(editingMeter?meterDesignLimits.wires:1000)){toast('已达到导线数量上限。');return;}pushHistory();alignNewSchematicConnection(pendingTerminal,key);state.wires.push(makeWire(pendingTerminal,key));cancelWire();state.preset='free';update();}
function alignNewSchematicConnection(source,target){
  if(state.viewMode!=='schematic')return;
  const used=new Set(state.wires.flatMap(w=>[w.a.split(':')[0],w.b.split(':')[0]]));
  for(const [from,to] of [[target,source],[source,target]]){
    const [id,index]=from.split(':'),item=getComponent(id);
    if(!item||used.has(id)||to.startsWith(id+':'))continue;
    const pose=schematicSnap(state,item,item,{connection:[Number(index),to]});
    if(item.x!==pose.x||item.y!==pose.y){Object.assign(item,pose);return;}
  }
}
function placeJunction(point,wireId=null){
  const scale=viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale;
  if(!wireId){const {plugged}=socketConnections(state.components),keys=[...state.components.filter(c=>!plugged.has(c.id)).flatMap(c=>visibleTerminals(c,state.wires,state.viewMode).map(i=>`${c.id}:${i}`)),...state.junctions.map(n=>`${n.id}:0`)],snap=nearestConnection(state.wires,keys,point,terminalPoint,state.viewMode,9/scale,displayedWirePoints);if(snap?.terminal){connectTerminal(snap.terminal);return;}if(snap?.wire)wireId=snap.wire;}
  if(editingMeter){
    const parts=state.components.filter(c=>c.meterPart).length+state.junctions.length;
    const added=wireId?(pendingTerminal?2:1):pendingTerminal?1:0;
    if(parts>=meterDesignLimits.parts||state.wires.length+added>meterDesignLimits.wires){toast('内部元件或导线已达到数量上限');return;}
  }
  const source=pendingTerminal,target=getWire(wireId),hit=target&&projectOnWire(target,point,terminalPoint,state.viewMode,displayedWirePoints);if(target&&!hit)return;const p=hit?.point??(state.viewMode==='physical'?{x:point.x,y:point.y}:schematicPoint(point));
  if(target){const key=[target.a,target.b].find(k=>{const t=terminalPoint(k);return Math.hypot(t.x-p.x,t.y-p.y)<1;});if(key){connectTerminal(key);return;}}
  const existing=state.junctions.find(n=>Math.hypot(n.x-p.x,n.y-p.y)<(target?.1:6)),crossing=target?state.wires.filter(w=>{const h=projectOnWire(w,p,terminalPoint,state.viewMode,displayedWirePoints);return h&&h.distance<.1&&splitWire(w,p,terminalPoint,'candidate:0','candidate',state.viewMode,displayedWirePoints);}):[];
  if((!existing&&state.junctions.length>=500)||state.wires.length+crossing.length+(source?1:0)>1000){toast('节点或导线较多，请先保存当前实验。');return;}
  if(existing&&!source&&!target){select(existing.id);return;}
  pushHistory();const n=existing??{id:`n${state.nextId++}`,x:p.x,y:p.y};if(!existing)state.junctions.push(n);const terminal=`${n.id}:0`,ids=new Set(crossing.map(w=>w.id));state.wires=state.wires.flatMap(w=>{if(!ids.has(w.id))return [w];const split=splitWire(w,p,terminalPoint,terminal,nextWire(),state.viewMode,displayedWirePoints);if(!split)return [w];for(const part of split.wires)delete part[state.viewMode==='physical'?'via':'physicalVia'];return split.wires;});
  if(source&&source!==terminal&&!state.wires.some(w=>(w.a===source&&w.b===terminal)||(w.b===source&&w.a===terminal)))state.wires.push(makeWire(source,terminal));
  selected=n.id;cancelWire();state.preset='free';update();
}

const doubleClickItem=c=>isManualSwitch(c?.type)||(editingSymbol()&&c?.symbolItem?.kind==='text');
function startBoardGesture(event){
  if(!activeId||(event.button!==0&&event.button!==1))return;
  stopCameraAnimation();
  const board=$('board'),symbol=editingSymbol(),scale=viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale;
  if(event.button===1||(symbol&&(tool==='hand'||symbolSpace))){
    event.preventDefault();lastSwitchClick=null;
    gesture={kind:'pan',startX:event.clientX,startY:event.clientY,camera:{...camera},scale,moved:false};
    board.setPointerCapture(event.pointerId);return;
  }
  if(symbol&&startSymbolGesture(event)){lastSwitchClick=null;return;}
  const terminal=event.target.closest('[data-terminal]'),node=event.target.closest('[data-junction]');
  const comp=event.target.closest('[data-component]'),wire=event.target.closest('[data-wire]');
  const point=symbol?pointFromEvent(event):null;
  const picked=symbol?hitSymbolItem(state.components,point,(event.pointerType==='touch'?16:9)/scale,c=>{
    const text=board.querySelector(`[data-component="${c.id}"] .component-symbol text`);
    if(!text)return undefined;
    const {x,y,width,height}=text.getBBox();
    return width&&height?[x,y,x+width,y+height]:undefined;
  }):null;
  const id=symbol?picked?.id:node?.dataset.junction??comp?.dataset.component??wire?.dataset.wire??terminal?.dataset.ownerComponent;
  if((!(picked||comp))||!doubleClickItem(getComponent(id)))lastSwitchClick=null;
  if(tool==='erase'&&id){deleteSelected(id);return;}
  if(tool==='junction'&&terminal){if(state.viewMode==='physical'&&!pendingTerminal){beginWire(terminal.dataset.terminal);gesture={kind:'wire',startX:event.clientX,startY:event.clientY,moved:false};$('board').setPointerCapture(event.pointerId);event.preventDefault();}else connectTerminal(terminal.dataset.terminal);return;}
  if(tool==='junction'&&wire){placeJunction(pointFromEvent(event),wire.dataset.wire);return;}
  if(id){
    cancelWire();selected=id;renderProperties();renderBoard();
    if(picked||comp||node){
      const p=point??pointFromEvent(event),item=getItem(id);
      gesture={kind:'item',id,pointer:event.pointerId,offsetX:p.x-item.x,offsetY:p.y-item.y,startX:event.clientX,startY:event.clientY,scale,before:clone(state),routing:{},moved:false};
      board.setPointerCapture(event.pointerId);
    }
    return;
  }
  if(tool==='junction'&&pendingTerminal&&state.viewMode==='physical'){placeJunction(pointFromEvent(event));return;}
  gesture={kind:'blank',startX:event.clientX,startY:event.clientY,camera:{...camera},scale,moved:false};board.setPointerCapture(event.pointerId);
}
function startSymbolGesture(event){
  finishSymbolText();
  const board=$('board'),point=pointFromEvent(event),pos={x:point.x,y:point.y},pointer=event.pointerId;
  const handle=event.target.closest('[data-art-handle]')?.dataset.artHandle,c=getComponent(selected);
  if(handle&&tool==='select'&&c?.symbolItem){
    const before=clone(state),original=before.components.find(item=>item.id===c.id);
    gesture={kind:'symbolTransform',handle,original,before,id:c.id,start:pos,startX:event.clientX,startY:event.clientY,pointer};
  }else if(tool==='pen'){
    gesture={kind:'symbolStroke',pointer,points:[pos],scale:viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale};
    select(null);
  }else if(symbolShapeTools.includes(tool)){
    gesture={kind:'symbolDraw',tool,start:canvasPoint(pos,symbolGrid&&!event.ctrlKey&&!event.metaKey),pointer,startX:event.clientX,startY:event.clientY};
    select(null);
  }else if(symbolPlaceTools.includes(tool))gesture={kind:'symbolPlace',tool,pointer,startX:event.clientX,startY:event.clientY};
  else return false;
  board.setPointerCapture(pointer);event.preventDefault();
  return true;
}
function moveSymbolGesture(current,event){
  if(current.pointer!==event.pointerId)return;
  const point=pointFromEvent(event),snap=symbolGrid&&!event.ctrlKey&&!event.metaKey;
  if(current.kind==='symbolDraw'){
    if(!current.shape&&Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<4)return;
    const shape=drawnSymbolShape(current.tool,current.start,canvasPoint(point,snap),{shift:event.shiftKey,alt:event.altKey});
    current.shape={...newSymbolItem(current.tool,'s0',shape.x,shape.y),...shape};
    renderPreview();return;
  }
  const c=getComponent(current.id),original=current.original;
  if(!c)return;
  if(Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<3&&!current.moved)return;
  const change=canvasPoint({x:point.x-current.start.x,y:point.y-current.start.y},snap);
  const target=current.handle==='rotate'?point:{x:current.start.x+change.x,y:current.start.y+change.y};
  Object.assign(c,transformSymbol(original,current.handle,current.start,target,{shift:event.shiftKey}));
  current.moved=true;renderBoard();
}
function cancelSymbolGesture(){
  if(!gesture)return false;
  const current=gesture;
  if(!['symbolDraw','symbolPlace','symbolStroke','symbolTransform','item'].includes(current.kind))return false;
  gesture=null;
  if(current.before)state=current.before;
  const board=$('board'),pointer=current.pointer;
  if(pointer!==undefined&&board.hasPointerCapture(pointer))board.releasePointerCapture(pointer);
  if(current.before)update({route:false});else renderBoard();
  return true;
}
function beginPinch(){
  pendingTouch=null;lastSwitchClick=null;stopCameraAnimation();
  if(gesture?.kind==='item'&&gesture.moved){pushHistory(gesture.before);update({route:false});}
  gesture=null;cancelWire();$('boardWrap').classList.remove('is-panning');
  pinch=startPinch({...camera,zoom},[...touchPoints.values()].slice(0,2),$('boardWrap').getBoundingClientRect());
}
function meterSurfaceControl(target){
  if(editingMeter||tool!=='select')return null;
  const element=target.closest('[data-meter-control]');
  if(!element)return null;
  const c=getComponent(element.closest('[data-surface-owner]')?.dataset.surfaceOwner),id=element.dataset.meterControl,field=element.dataset.meterField;
  const part=c&&meterControlPart(c,id,field);
  return part?{element,c,id,field,part}:null;
}
function surfaceChoices({c,id,field}){
  const design=c.meterDesign,pins=field===socketFields[2]?2:3;
  const used=new Set(design.wires.flatMap(wire=>[wire.a.split(':')[0],wire.b.split(':')[0]]));
  for(const socket of design.parts.filter(part=>part.type==='socket')){
    const state={...meterPartComponent(socket),...meterRuntimeFields(c,socket)};
    for(const key of Object.values(socketFields))if(socket.id!==id||key!==field)used.add(state[key]);
  }
  return design.parts.filter(part=>appliancePlugPins(physicalPartType(part.type))===pins&&!used.has(part.id)).map(part=>part.id);
}
function operateSurface(control,fraction=null,record=true){
  const {c,id,field,part}=control,option=part.control;
  const value=option.kind==='selector'&&fraction!==null?fraction:meterControlValue(part,option,option.kind==='choice'?surfaceChoices(control):[],fraction);
  const projected={...part},base=partSettings(part.part,meterPartComponent(part.part));
  applyMeterControl(projected,option,value);
  const previous=partSettings(part.part,part),next=partSettings(part.part,projected),patch={};
  if(Object.keys(next).every(key=>next[key]===previous[key])&&option.key!=='discharge')return false;
  for(const [key,current] of Object.entries(next))if(current!==base[key])patch[key]=current;
  const nextRuntime={...c.meterRuntime};
  if(Object.keys(patch).length)nextRuntime[id]=patch;else delete nextRuntime[id];
  const runtime=normalizeMeterRuntime(c,nextRuntime);
  if(!runtime){control.invalid=true;return false;}
  if(record)pushHistory();
  if(Object.keys(runtime).length)c.meterRuntime=runtime;else delete c.meterRuntime;
  if(field==='discharge')simulation.dischargeMeterPart(c.id,id);
  control.part=meterControlPart(c,id,field);update({route:false});return true;
}
function renderRangeControls(panel,c){
  const seen=new Set(),design=c.meterDesign;
  const artwork=state.viewMode==='schematic'&&design?.symbol?.items?design.symbol:design?.face;
  for(const item of artwork?.items??[]){
    if(item.kind!=='control'||seen.has(item.target))continue;
    const part=meterControlPart(c,item.target,item.field);
    if(!part?.throws)continue;
    seen.add(item.target);
    const group=document.createElement('div'),heading=document.createElement('div'),buttons=document.createElement('div');
    group.className='meter-detent-controls';heading.className='property-label';
    heading.textContent=item.label||part.name;
    buttons.className='spdt-options';buttons.role='group';buttons.setAttribute('aria-label',heading.textContent);
    group.append(heading,buttons);
    for(let position=1;position<=part.throws;position++){
      const button=document.createElement('button');button.type='button';button.className='switch-action';
      button.classList.toggle('active',part.position===position);
      button.setAttribute('aria-pressed',String(part.position===position));
      button.textContent=rangeDetentLabel(item,position);
      button.dataset.rangePart=item.target;button.dataset.rangePosition=position;
      button.onclick=()=>{
        lastRangeSurfaceTap=null;
        const current=meterControlPart(c,item.target,item.field);
        const control={c,id:item.target,field:'position',part:current};
        operateSurface(control,position);
        if(control.invalid)toast('无法切换档位，请检查内部接线。');
        panel.querySelector(`[data-range-part="${item.target}"][data-range-position="${position}"]`)?.focus({preventScroll:true});
      };
      buttons.append(button);
    }
    panel.querySelector('.property-actions').before(group);
  }
}
function tapRangeSurface(control,event){
  const previous=lastRangeSurfaceTap,key=`${control.c.id}:${control.element.dataset.meterControlItem}`;
  if(previous?.key===key&&event.timeStamp-previous.time<=500&&Math.hypot(event.clientX-previous.x,event.clientY-previous.y)<=16){
    lastRangeSurfaceTap=null;
    operateSurface(control);
    return;
  }
  lastRangeSurfaceTap={key,time:event.timeStamp,x:event.clientX,y:event.clientY};
  select(control.c.id);
}
function setSurfaceSlider(control,event){
  const point=$('board').createSVGPoint();point.x=event.clientX;point.y=event.clientY;
  const local=point.matrixTransform(control.inverse);
  const value=Math.round(Math.max(0,Math.min(1,local.x/control.width/.66+.5))*1000)/1000;
  if(operateSurface(control,value,!control.changed))control.changed=true;
}
$('board').addEventListener('pointerdown',event=>{
  const control=event.button===0&&meterSurfaceControl(event.target);
  if(control){
    event.preventDefault();
    surfaceGesture={...control,pointer:event.pointerId,inverse:control.element.getScreenCTM().inverse(),width:Number(control.element.dataset.controlWidth),changed:false,x:event.clientX,y:event.clientY};
    $('board').setPointerCapture(event.pointerId);
    if(control.part.control.kind==='slider')setSurfaceSlider(surfaceGesture,event);
    return;
  }
  lastRangeSurfaceTap=null;
  if(event.pointerType!=='touch'){if(!touchPoints.size)startBoardGesture(event);return;}
  event.preventDefault();stopCameraAnimation();touchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});$('board').setPointerCapture(event.pointerId);
  if(touchPoints.size===1)pendingTouch=event;else if(touchPoints.size===2)beginPinch();
});
function sampleWire(event){if(!pendingTerminal||state.viewMode!=='physical')return;const scale=viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale,samples=event.getCoalescedEvents?.()??[];for(const sample of samples.length?samples:[event]){const p=pointFromEvent(sample),previous=pendingTrace.at(-1)??terminalPoint(pendingTerminal);if(Math.hypot(p.x-previous.x,p.y-previous.y)*scale>=1.5)pendingTrace.push({x:p.x,y:p.y});}if(pendingTrace.length>4096)pendingTrace=simplifyTrace(pendingTrace,.75/scale);}
$('board').addEventListener('pointermove',event=>{
  if(surfaceGesture?.pointer===event.pointerId){if(surfaceGesture.part.control.kind==='slider')setSurfaceSlider(surfaceGesture,event);return;}
  if(event.pointerType==='touch'){
    if(!touchPoints.has(event.pointerId))return;
    touchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pinch){applyView(movePinch(pinch,[...touchPoints.values()].slice(0,2),$('boardWrap').getBoundingClientRect()));return;}
    if(pendingTouch){
      if(Math.hypot(event.clientX-pendingTouch.clientX,event.clientY-pendingTouch.clientY)<4)return;
      const down=pendingTouch;pendingTouch=null;
      const terminal=down.target.closest('[data-terminal]'),wire=down.target.closest('[data-wire]');
      // Touch erase and schematic connection taps commit on release. A second
      // finger can therefore take over without deleting a part or adding a wire.
      if(tool==='erase'||(tool==='junction'&&(wire||(terminal&&(state.viewMode!=='physical'||pendingTerminal))))){gesture={kind:'pan',startX:down.clientX,startY:down.clientY,camera:{...camera},scale:viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale,moved:false};}
      else startBoardGesture(down);
    }
  }
  if(gesture?.kind==='symbolStroke'){sampleSymbolStroke(gesture,event);renderPreview();return;}
  if(gesture?.kind==='symbolDraw'||gesture?.kind==='symbolTransform'){moveSymbolGesture(gesture,event);return;}
  if(gesture?.kind==='symbolPlace')return;
  lastPointer=pointFromEvent(event);if(!gesture){sampleWire(event);renderPreview();return;}const dx=event.clientX-gesture.startX,dy=event.clientY-gesture.startY;if(!gesture.moved&&Math.hypot(dx,dy)<4)return;gesture.moved=true;if(gesture.kind==='wire'){sampleWire(event);renderPreview();}else if(gesture.kind==='item'){const item=getItem(gesture.id),point={x:lastPointer.x-gesture.offsetX,y:lastPointer.y-gesture.offsetY};const pose=editingSymbol()?canvasPoint(point,symbolGrid&&!event.ctrlKey&&!event.metaKey):state.viewMode==='physical'?canvasPoint(point,false):schematicSnap(state,item,point,{tolerance:Math.min(18,12/gesture.scale)});moveItem(state,item.id,pose,gesture.before,{preview:state.viewMode==='physical',session:gesture.routing});renderBoard();}else{camera=panCamera(gesture.camera,dx,dy,gesture.scale);$('boardWrap').classList.add('is-panning');updateViewport();}
});
function sampleSymbolStroke(stroke,event){
  if(stroke.pointer!==event.pointerId)return;
  const samples=event.getCoalescedEvents?.()??[];
  for(const sample of samples.length?samples:[event]){
    const p=pointFromEvent(sample),previous=stroke.points.at(-1);
    if(Math.hypot(p.x-previous.x,p.y-previous.y)*stroke.scale<1.5)continue;
    if(stroke.points.length>=symbolStrokeLimit)stroke.points=simplifyTrace(stroke.points,1.5/stroke.scale);
    if(stroke.points.length>=symbolStrokeLimit)stroke.points=stroke.points.filter((_,index)=>index%2===0);
    stroke.points.push({x:p.x,y:p.y});
  }
}
function finishGesture(event,cancelled=false){
  if(!gesture)return;const current=gesture;gesture=null;if($('board').hasPointerCapture(event.pointerId))$('board').releasePointerCapture(event.pointerId);$('boardWrap').classList.remove('is-panning');if(cancelled||current.moved)lastSwitchClick=null;
  if(current.kind==='symbolDraw'){
    if(!cancelled){
      moveSymbolGesture(current,event);
      if(current.shape){addComponent('meter:'+current.tool,current.shape,current.shape);return;}
    }
    renderPreview();return;
  }
  if(current.kind==='symbolPlace'){
    if(!cancelled&&Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<8){
      const point=canvasPoint(pointFromEvent(event),symbolGrid&&!event.ctrlKey&&!event.metaKey);
      const c=addComponent('meter:'+current.tool,point,{x:point.x,y:point.y});
      if(c?.symbolItem.kind==='text')beginSymbolText(c,true);
    }
    return;
  }
  if(current.kind==='symbolTransform'){
    if(cancelled){state=current.before;update({route:false});return;}
    moveSymbolGesture(current,event);
    if(current.moved){pushHistory(current.before);update({route:false});}
    return;
  }
  if(current.kind==='symbolStroke'){
    if(!cancelled){
      sampleSymbolStroke(current,event);
      if(current.points.length>=2){
        const points=simplifyTrace(current.points,.65/current.scale),item=meterEditor.addStroke(points,state);
        if(item){pushHistory();state.components.push(item);selected=item.id;update({route:false});return;}
        toast('符号图形已达数量上限');
      }
    }
    renderPreview();return;
  }
  if(current.kind==='wire'){
    if(cancelled){cancelWire();renderBoard();return;}
    if(!current.moved)return;
    if(!pendingTerminal)return;
    lastPointer=pointFromEvent(event);sampleWire(event);const target=document.elementFromPoint(event.clientX,event.clientY),terminal=target?.closest('[data-terminal]'),wire=target?.closest('[data-wire]');
    if(terminal)connectTerminal(terminal.dataset.terminal);else if(wire)placeJunction(lastPointer,wire.dataset.wire);else if(target?.closest('#board')&&!target.closest('[data-component]'))placeJunction(lastPointer);else{cancelWire();renderBoard();}return;
  }
  if(current.kind==='item'&&current.moved){pushHistory(current.before);update({route:false});}else if(current.moved){saveSoon();}else if(!cancelled&&current.kind==='item')finishItemClick(current.id,event);else if(!cancelled&&current.kind==='blank'){if(tool==='junction')placeJunction(pointFromEvent(event));else if(tool==='select'){select(null);}}
}
function finishItemClick(id,event){
  const item=getComponent(id);
  if(!doubleClickItem(item))return;
  const previous=lastSwitchClick,{timeStamp:time,clientX:x,clientY:y}=event;
  if(previous?.id===id&&previous.tool===tool&&time-previous.time<=500&&Math.hypot(x-previous.x,y-previous.y)<=6){
    lastSwitchClick=null;
    if(item.symbolItem)beginSymbolText(item);else toggleSwitch(id);
  }else lastSwitchClick={id,time,x,y,tool};
}
function endPointer(event,cancelled=false){
  if(surfaceGesture?.pointer===event.pointerId){
    const control=surfaceGesture;surfaceGesture=null;
    if(control.element.dataset.rangeSurface){
      if(!cancelled&&Math.hypot(event.clientX-control.x,event.clientY-control.y)<=12)tapRangeSurface(control,event);
      else lastRangeSurfaceTap=null;
    }else if(!cancelled&&control.part.control.kind!=='slider')operateSurface(control);
    if(control.invalid)toast('无法应用此控件设置，请检查内部接线。');
    if($('board').hasPointerCapture(event.pointerId))$('board').releasePointerCapture(event.pointerId);
    return;
  }
  requestAnimationFrame(updateDock);
  if(event.pointerType==='touch'){
    touchPoints.delete(event.pointerId);
    if(pinch){
      if($('board').hasPointerCapture(event.pointerId))$('board').releasePointerCapture(event.pointerId);
      if(touchPoints.size>=2){beginPinch();return;}
      pinch=null;pendingTouch=null;saveSoon();
      const remaining=[...touchPoints.values()][0];gesture=remaining?{kind:'pan',startX:remaining.x,startY:remaining.y,camera:{...camera},scale:viewportGeometry(camera,zoom,$('boardWrap').getBoundingClientRect()).scale,moved:true}:null;
      return;
    }
    if(pendingTouch){const down=pendingTouch;pendingTouch=null;if(!cancelled)startBoardGesture(down);}
  }
  finishGesture(event,cancelled);
  if($('board').hasPointerCapture(event.pointerId))$('board').releasePointerCapture(event.pointerId);
}
$('board').addEventListener('pointerup',e=>endPointer(e));$('board').addEventListener('pointercancel',e=>endPointer(e,true));
$('symbolInlineText').onblur=()=>finishSymbolText();
$('symbolInlineText').onkeydown=event=>{
  if(!['Escape','Enter'].includes(event.key)||event.isComposing)return;
  event.preventDefault();event.stopPropagation();
  const id=symbolTextEdit?.id;
  finishSymbolText(event.key==='Escape');
  $('board').querySelector(`[data-component="${id}"]`)?.focus({preventScroll:true});
};
$('symbolGridButton').onclick=()=>{symbolGrid=!symbolGrid;updateSymbolTools();};
$('symbolLayerList').onclick=event=>{
  const row=event.target.closest('[data-symbol-layer]');
  if(row){setTool('select');select(row.dataset.symbolLayer);}
};
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||!editingSymbol()||!$('headerActionsMenu').hidden||document.querySelector('dialog[open]')||event.target.closest?.('input,select,textarea'))return;
  const mod=event.ctrlKey||event.metaKey,key=event.key.toLowerCase();
  if(mod&&key==='d')duplicateSelectedSymbol();
  else if(event.key==='Escape'){
    if(!cancelSymbolGesture()){
      if(tool!=='select')setTool('select');else if(selected)select(null);else return;
    }
  }else if(event.code==='Space'&&!event.target.closest?.('button')){
    symbolSpace=true;updateSymbolTools();
  }else if(!mod&&Object.hasOwn(symbolShortcuts,key))setTool(symbolShortcuts[key]);
  else if(event.key.startsWith('Arrow')&&getComponent(selected)?.symbolItem&&!mod){
    const c=getComponent(selected),step=event.shiftKey?10:1;
    const [dx,dy]={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    pushHistory();c.x+=dx*step;c.y+=dy*step;update({route:false});
  }else return;
  event.preventDefault();event.stopImmediatePropagation();
});
const stopSymbolPan=()=>{if(symbolSpace){symbolSpace=false;updateSymbolTools();}};
document.addEventListener('keyup',event=>{if(event.code==='Space')stopSymbolPan();});
window.addEventListener('blur',stopSymbolPan);
$('board').addEventListener('wheel',e=>{e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?$('boardWrap').clientHeight:1);setZoom((cameraAnimation?.next.zoom??zoom)*Math.exp(-delta*.0012),e);},{passive:false});
$('board').addEventListener('keydown',event=>{
  if(editingSymbol()&&(event.code==='Space'||event.key.startsWith('Arrow')))return;
  const control=meterSurfaceControl(event.target);
  if(control){
    let handled=false;
    if(control.part.control.kind==='slider'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      const {min,max,key}=control.part.control,position=(control.part[key]-min)/(max-min);
      const value=event.key==='Home'?0:event.key==='End'?1:Math.max(0,Math.min(1,position+(['ArrowUp','ArrowRight'].includes(event.key)?.05:-.05)));
      operateSurface(control,value);handled=true;
    }else if(control.part.control.kind!=='slider'&&['Enter',' '].includes(event.key)){operateSurface(control);handled=true;}
    if(handled){
      event.preventDefault();event.stopPropagation();
      if(control.invalid)toast('无法应用此控件设置，请检查内部接线。');
      $('board').querySelector(`[data-surface-owner="${control.c.id}"] [data-meter-control="${control.id}"][data-meter-field="${control.field}"]`)?.focus({preventScroll:true});return;
    }
  }
  const terminal=event.target.closest('[data-terminal]'),node=event.target.closest('[data-junction]'),comp=event.target.closest('[data-component]'),wire=event.target.closest('[data-wire]'),id=node?.dataset.junction??comp?.dataset.component??wire?.dataset.wire??terminal?.dataset.ownerComponent;if(['Enter',' '].includes(event.key)){event.preventDefault();if(tool==='erase')deleteSelected(id);else if(tool==='junction'&&terminal)connectTerminal(terminal.dataset.terminal);else if(tool==='junction'&&wire){const p=displayedWirePoints(getWire(wire.dataset.wire),terminalPoint,state.viewMode);if(p.length>1)placeJunction({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2},wire.dataset.wire);}else select(id);}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)&&id&&getItem(id)&&tool!=='erase'){event.preventDefault();pushHistory();const item=getItem(id),before=clone(state);moveItem(state,id,{x:item.x+(event.key==='ArrowRight'?10:event.key==='ArrowLeft'?-10:0),y:item.y+(event.key==='ArrowDown'?10:event.key==='ArrowUp'?-10:0)},before);selected=id;update({route:false});$('board').querySelector(`[${node?'data-junction':'data-component'}="${id}"]`)?.focus({preventScroll:true});}});

function isFullscreen(){return nativeFullscreen||!!document.fullscreenElement;}
function renderFullscreen(){
  const active=isFullscreen(),button=$('fullscreenButton'),label=active?'退出全屏':'全屏';
  button.setAttribute('aria-pressed',String(active));button.setAttribute('aria-label',label);
  button.title=label+(active?' (Esc)':' (F)');button.innerHTML=icon(active?'collapse':'expand')+'<span>'+label+'</span>';
  if(desktop)renderDesktopChrome();
  requestAnimationFrame(fitHeader);
}
let desktopState={left:[],right:[],macos:false,windows:false,maximized:false};
let windowGesturesBound=false;
function renderDesktopChrome(){
  const merged=desktopTitleBarHidden&&!isFullscreen();
  document.body.classList.toggle('desktop-frameless',desktopTitleBarHidden);
  const caption=$('headerPanel').firstElementChild,handles=$('windowResizeHandles');
  document.body.classList.toggle('windows-frameless',merged&&desktopState.windows);
  handles.hidden=!merged||!desktopState.windows||desktopState.maximized;
  if(merged&&desktopState.windows&&!windowGesturesBound){
    bindWindowGestures(caption,handles,(command,args)=>desktop.invoke(command,args));
    windowGesturesBound=true;
  }
  if(merged)caption.setAttribute('data-tauri-drag-region','deep');
  else caption.removeAttribute('data-tauri-drag-region');
  for(const [id,side] of [['windowControlsLeft','left'],['windowControlsRight','right']]){
    const group=$(id),actions=desktopState[side];
    group.hidden=!merged||!actions.length;
    group.classList.toggle('macos',desktopState.macos);
    if(group.dataset.actions!==actions.join(',')){
      group.dataset.actions=actions.join(',');
      group.replaceChildren(...actions.map(action=>{
        const button=document.createElement('button');
        button.type='button';
        button.dataset.windowAction=action;
        button.onclick=async()=>{
          if(action==='close')persist();
          try{await desktop.invoke('desktop_window_action',{action});}
          catch{toast('无法执行窗口操作');}
          if(action==='maximize')void refreshDesktopState();
        };
        return button;
      }));
    }
    for(const button of group.children){
      const action=button.dataset.windowAction;
      const text={close:'关闭窗口',minimize:'最小化窗口',maximize:desktopState.maximized?'还原窗口':'最大化窗口'}[action];
      if(button.title===text)continue;
      button.title=text;
      button.setAttribute('aria-label',text);
      button.innerHTML=icon({close:'close',minimize:'minus',maximize:desktopState.maximized?'restoreWindow':'maximize'}[action]);
    }
  }
  $('headerToggle').disabled=merged;
  if(merged&&document.body.classList.contains('header-collapsed'))setHeaderExpanded(true,{persist:false});
  syncLayoutControls();
}
async function refreshDesktopState(){
  if(desktopStatePending||fullscreenBusy)return;
  desktopStatePending=true;
  try{
    const next=await desktop.invoke('desktop_window_state');
    if(fullscreenBusy)return;
    const changed=next.fullscreen!==nativeFullscreen||JSON.stringify(next)!==JSON.stringify(desktopState);
    desktopState=next;
    nativeFullscreen=next.fullscreen;
    if(changed)renderFullscreen();
  }catch{}finally{desktopStatePending=false;}
}
async function syncDesktopTitleBar(){
  if(!desktop||desktopChromeBusy)return;
  const setting=$('titleBarSetting'),hidden=store.data.settings.hideTitleBar;
  setting.checked=hidden;
  if(hidden===desktopTitleBarHidden)return;
  desktopChromeBusy=true;setting.disabled=true;
  try{
    if(hidden){
      desktopState=await desktop.invoke('desktop_window_state');
      nativeFullscreen=desktopState.fullscreen;
    }
    await desktop.invoke('set_title_bar_hidden',{hidden});
    desktopTitleBarHidden=hidden;
    renderDesktopChrome();
    restoreChrome();
    requestAnimationFrame(fitHeader);
  }catch{
    setting.checked=desktopTitleBarHidden;
    tryStore(()=>store.settings({hideTitleBar:desktopTitleBarHidden}));
    toast('无法切换窗口标题栏');
  }finally{desktopChromeBusy=false;setting.disabled=false;}
}
async function toggleFullscreen(){
  if(fullscreenBusy)return;fullscreenBusy=true;
  try{
    const bars=androidSystemBars();
    if(desktop){const entering=!nativeFullscreen;await desktop.invoke('set_fullscreen',{fullscreen:entering});nativeFullscreen=entering;renderFullscreen();if(entering)fullscreenFocus=document.activeElement;else fullscreenFocus?.focus?.({preventScroll:true});return;}
    if(bars){const entering=!nativeFullscreen;await (entering?bars.hide():bars.show());nativeFullscreen=entering;renderFullscreen();if(!entering)fullscreenFocus?.focus?.({preventScroll:true});else fullscreenFocus=document.activeElement;return;}
    if(document.fullscreenElement){await document.exitFullscreen();return;}
    fullscreenFocus=document.activeElement;
    if(!document.documentElement.requestFullscreen){toast(matchMedia('(pointer: coarse)').matches?'当前浏览器不支持隐藏系统栏，请使用 Android 版全屏。':'此浏览器请按 F11 进入全屏。');return;}
    await document.documentElement.requestFullscreen({navigationUI:'hide'});
  }catch(error){toast(globalThis.Capacitor?.getPlatform?.()==='android'?(error.message||'无法切换全屏，请重试。'):'浏览器未允许全屏，请重试。');}
  finally{fullscreenBusy=false;}
}
document.addEventListener('fullscreenchange',()=>{renderFullscreen();if(!document.fullscreenElement)fullscreenFocus?.focus?.({preventScroll:true});});
const sidebarBreakpoint=matchMedia('(max-width:900px)');
function syncLayoutControls(){
  const controls=$('layoutControls'),tools=$('componentPanel').querySelector('.tools-section');
  const inToolbar=!!activeId&&document.body.matches('.header-collapsed:not(.sidebar-open):not(.toolbar-collapsed)');
  const inHeader=desktopTitleBarHidden&&!document.body.classList.contains('header-collapsed');
  const parent=inToolbar?tools:inHeader?$('headerPanel').firstElementChild:document.body,focused=controls.contains(document.activeElement)?document.activeElement:null;
  controls.classList.toggle('in-header',inHeader);
  controls.classList.toggle('in-toolbar',inToolbar);
  document.querySelectorAll('.tools-section').forEach(section=>section.classList.toggle('with-layout-controls',section===tools&&inToolbar));
  if(controls.parentElement!==parent){parent.prepend(controls);focused?.focus({preventScroll:true});}
}
function setSidebarExpanded(expanded,{persist=true}={}){document.body.classList.toggle('sidebar-open',expanded);syncLayoutControls();$('experimentSidebar').inert=!expanded;$('sidebarScrim').hidden=!expanded;const button=$('sidebarToggle'),label=expanded?'收起实验侧边栏':'展开实验侧边栏';button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',label);button.title=label;if(persist)try{storage.setItem('circuit-lab-sidebar-expanded',String(expanded));}catch{}closeMenu();}
function closeSidebarOnNarrowScreens(){if(sidebarBreakpoint.matches)setSidebarExpanded(false,{persist:false});}
function restoreSidebar(){let saved;try{saved=storage.getItem('circuit-lab-sidebar-expanded');}catch{}setSidebarExpanded(saved===null||saved===undefined?!sidebarBreakpoint.matches:saved==='true',{persist:false});}
sidebarBreakpoint.addEventListener('change',restoreSidebar);
function setHeaderExpanded(expanded,{persist=true}={}){
  if(desktopTitleBarHidden&&!isFullscreen()){expanded=true;persist=false;}
  document.body.classList.toggle('header-collapsed',!expanded);$('headerPanel').inert=!expanded;
  if(!expanded)closeHeaderMenu();
  syncLayoutControls();
  const button=$('headerToggle'),label=expanded?'收起顶栏':'展开顶栏';button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',label);button.title=label;button.innerHTML=icon(expanded?'chevron-up':'chevron-down');
  if(persist)try{storage.setItem('circuit-lab-header-expanded',String(expanded));}catch{}
}
function setToolbarExpanded(expanded,{persist=true}={}){
  document.body.classList.toggle('toolbar-collapsed',!expanded);
  if(expanded)$('componentPanel').inert=false;
  syncLayoutControls();$('componentPanel').inert=!expanded;
  const button=$('toolbarToggle'),label=expanded?'收起工具栏':'展开工具栏';button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-label',label);button.title=label;
  if(persist)try{storage.setItem('circuit-lab-toolbar-expanded',String(expanded));}catch{}
}
function restoreChrome(){let header=true,toolbar=true;try{header=storage.getItem('circuit-lab-header-expanded')!=='false';toolbar=storage.getItem('circuit-lab-toolbar-expanded')!=='false';}catch{}setHeaderExpanded(!activeId||header,{persist:false});setToolbarExpanded(toolbar,{persist:false});}
function fitHeader(){
  const header=document.querySelector('.site-header');
  if(!header.clientWidth)return;
  const secondary=$('headerSecondary'),more=$('headerMoreButton');
  const focused=$('headerActionsMenu').contains(document.activeElement)?document.activeElement:null;
  closeHeaderMenu();
  if(secondary.parentElement!==more.parentElement)more.before(secondary);
  secondary.querySelectorAll('button').forEach(button=>button.removeAttribute('role'));
  const stages=['header-compact-brand','header-icons-only','header-short-modes','header-no-logo','header-hide-experiment','header-mode-icons','header-overflow'];
  for(const name of stages)header.classList.remove(name);
  let level=0;
  while(header.scrollWidth>header.clientWidth+1&&level<stages.length){
    const name=stages[level++];header.classList.add(name);
    if(name==='header-overflow'){$('headerActionsMenu').prepend(secondary);secondary.querySelectorAll('button').forEach(button=>button.setAttribute('role','menuitem'));}
  }
  header.dataset.compact=level;
  if(header.scrollWidth<=header.clientWidth+1)header.scrollLeft=0;
  if(focused){const target=$('headerActionsMenu').contains(focused)?(level===stages.length?more:$('sidebarToggle')):focused;target.focus({preventScroll:true});}
}
function closeHeaderMenu({restoreFocus=false}={}){$('headerActionsMenu').hidden=true;$('headerMoreButton').setAttribute('aria-expanded','false');if(restoreFocus)$('headerMoreButton').focus({preventScroll:true});}
function headerMenuButtons(){return [...$('headerActionsMenu').querySelectorAll('button')].filter(button=>!button.disabled&&button.getClientRects().length);}
function openHeaderMenu({last=false}={}){
  if(!document.querySelector('.site-header').classList.contains('header-overflow'))return;
  closeMenu();const menu=$('headerActionsMenu'),top=$('headerMoreButton').getBoundingClientRect().bottom+8;
  const s=uiScale();menu.style.top=top/s+'px';menu.style.maxHeight=Math.max(48,(innerHeight-top-8)/s)+'px';menu.hidden=false;
  $('headerMoreButton').setAttribute('aria-expanded','true');const buttons=headerMenuButtons();(last?buttons.at(-1):buttons[0])?.focus({preventScroll:true});
}
function updateDock(){
  if(!activeId||gesture||pinch)return;const workspace=$('workspace'),rect=workspace.getBoundingClientRect(),toolWidth=parseFloat(getComputedStyle(workspace).getPropertyValue('--tool-base-width'))*uiScale();
  const above=rect.width-toolWidth<rect.height;workspace.classList.toggle('tools-above',above);$('toolbarToggle').innerHTML=icon(above?'panel-top':'panel-left');
}
function applyTheme(){
  const preference=store.data.settings.theme,dark=preference==='dark'||preference==='system'&&(nativeSystemDark??systemTheme.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';document.documentElement.dataset.themePreference=preference;
  $('themeSetting').value=preference;document.querySelector('meta[name="theme-color"]').content=dark?'#171b26':'#7357ec';
  try{const bars=androidSystemBars();if(bars?.setStyle)bars.setStyle({style:dark?'DARK':'LIGHT'}).catch(()=>{});}catch{}
}
function applyUiScale(value=normalizeUiScale(store.data.settings.uiScale)){
  document.documentElement.style.setProperty('--ui-scale',value);
  $('uiScaleSetting').value=String(value*100);
  $('uiScaleValue').textContent=value*100+'%';
  libraryDrag.cancel();stopCameraAnimation();
  updateScaleLayout();
  requestAnimationFrame(()=>{updateDock();fitHeader();updateViewport();updatePropertiesTitle();});
}
function updateScaleLayout(){document.documentElement.classList.toggle('ui-compact-settings',innerWidth/uiScale()<360);}
window.addEventListener('resize',updateScaleLayout);
systemTheme.addEventListener('change',()=>applyTheme());
const nativeAppearance=globalThis.Capacitor?.getPlatform?.()==='android'?globalThis.Capacitor.Plugins?.CircuitAppearance:null;
if(nativeAppearance){nativeAppearance.addListener('themeChanged',appearance=>{nativeSystemDark=!!appearance.dark;applyTheme();});nativeAppearance.getSystemTheme().then(appearance=>{nativeSystemDark=!!appearance.dark;applyTheme();}).catch(()=>{});}
new ResizeObserver(entries=>document.documentElement.style.setProperty('--header-height',entries[0].target.getBoundingClientRect().height/uiScale()+'px')).observe($('headerPanel'));
new ResizeObserver(updateDock).observe($('workspace'));
new ResizeObserver(fitHeader).observe(document.querySelector('.site-header'));
document.fonts?.ready.then(fitHeader);
new ResizeObserver(()=>updateViewport()).observe($('boardWrap'));
document.addEventListener('keydown',event=>{const key=event.key.toLowerCase(),mod=event.ctrlKey||event.metaKey;if(event.key==='Escape'&&!$('headerActionsMenu').hidden){event.preventDefault();closeHeaderMenu({restoreFocus:true});return;}if(mod&&key==='s'){event.preventDefault();if(!document.querySelector('dialog[open]')){if(editingMeter){finishSymbolText();meterEditor.save();}else persist();}return;}if(event.key==='Escape'&&!document.querySelector('dialog[open]')){if(pendingTerminal){cancelWire();gesture=null;renderBoard();return;}if(isFullscreen()){event.preventDefault();toggleFullscreen();return;}closeMenu();closeSidebarOnNarrowScreens();}const typing=['TEXTAREA','SELECT'].includes(event.target.tagName)||(event.target.tagName==='INPUT'&&!['range','checkbox'].includes(event.target.type));if(typing||document.querySelector('dialog[open]'))return;if(!activeId){if(key==='f'&&!mod&&!event.repeat){event.preventDefault();toggleFullscreen();}return;}if(mod&&key==='z'){event.preventDefault();event.shiftKey?redoAction():undoAction();return;}if(mod&&key==='y'){event.preventDefault();redoAction();return;}if(!mod){if(key==='v')setTool('select');if(key==='j'||key==='w')setTool('junction');if(key==='e')setTool('erase');if(key==='f'){event.preventDefault();if(!event.repeat)toggleFullscreen();}if(key==='0')fitAll();if(['Delete','Backspace'].includes(event.key)&&selected){event.preventDefault();deleteSelected();}}});

const guideText={household:{title:'自己搭建家庭电路',reference:true,intro:'从空白画布开始。家庭元件包括交流电源、电能表、空气开关、五孔插座、保护接地、照明灯、电热水壶和电暖器。',steps:['辨认电能表的 L、N 进线和出线端。在仿真中接通电源与负载，观察累计净电能随用电时间变化。','选中五孔插座，在两孔组插接照明灯或电暖器，在三孔组插接电热水壶。两组插孔可同时使用，保护地线经三脚插头接到水壶外壳。','在电热水壶属性中切换「模拟火线碰外壳」，比较插座 PE 接地前后的外壳对地电压与空气开关状态。','给水壶供电并点「开始加热」。用相同功率加热不同水量，比较水温、输入电能与水储热。'],formula:'电能 = 有功功率对时间的累积 · 1 kWh = 3 600 000 J',model:'家庭电路使用教学模型。电源侧零线连接公共参考地；外壳故障模拟火线直接接触金属外壳，空气开关按过流动作。'},help:{reference:true,title:'你的电路实验工具箱',intro:'从一个元件开始，也可以载入指南中的示例。创建或导入实验后，修改会自动保存。',steps:['新建实验从实物图开始，使用顶栏的「电路图 / 实物图」可切换显示，同一电路的连接、参数和读数保持一致。实物图中，选择导线工具后，点击接线端、移动鼠标、再点击终点，导线会沿鼠标轨迹绘制；也可以按住接线端拖到终点，落在空白处会自动新建节点。按 Esc 取消接线。模式之间会分别保存元件布局，电路图自动避开元件布线，拖动实物时导线会平滑跟随。','在工具栏选择、接线或删除；下方可撤销和重做。工具栏与元件库会根据画布空间自动放在左侧或上方，并一起滚动。选择模式可选择和移动元件、节点与导线；删除模式只删除目标。拖动空白处平移画布，滚轮平滑缩放；触屏可用双指缩放和平移。左上角三个按钮可分别展开或收起实验侧边栏、工具栏与顶栏。窄屏顶栏会依次精简品牌文字、按钮文字、视图名称与标志，再隐藏实验名称和重命名按钮、改用视图图标；仍放不下时，放大、缩小、比例和适应画布保留在一起，其他操作收进三点菜单。','接线节点模式：点击空白处放节点，点击节点或元件接线端开始连线，再点击另一个接线端完成。连接途中点击空白处创建终点节点并完成本次连线，继续接线时重新点击起点。点击导线可插入分支节点。导线工具下拖动元件主体，与选择工具一样可以移动元件。','选中元件后，可在悬浮属性面板中调整参数；面板不会改变画布大小。电流表串联，电压表并联；双击开关快速通断，双击双掷开关切换支路 1 / 2，也可以在属性里切换。实物电表左侧接线柱为公共负端，中间和右侧为小、大量程正端；更换正接线柱即可切换 0.6 / 3 A 或 3 / 15 V 量程。电铃、风扇与电热丝会按通电功率反馈。可以添加多节电池，串联时电压相加，反接时相减；同电压电池可并联。','电流方向显示可在「设置」中切换。点击左上角菜单按钮展开或收起实验侧边栏。创建或导入实验后，每次修改都会自动保存；可以新建、重命名、归档与删除。「导出实验」保存当前实验文件，「加载实验」打开实验文件。归档内容在设置中恢复，删除需要再次确认。'],formula:''},series:{title:'探索串联电路',intro:'电流沿一条路径依次流过元件。',steps:['载入示例后，比较灯泡、电阻的电流与电压。','改变电阻值，观察灯泡亮度与总电流。','选中开关，在右侧断开，再观察读数。'],formula:'I = I₁ = I₂ · U = U₁ + U₂ · R = R₁ + R₂'},parallel:{title:'探索并联电路',intro:'电流在分支节点处分配。',steps:['比较两盏灯泡的端电压和支路电流。','将一个灯泡的电阻改为 50 Ω，比较明暗差异。','在节点处增加一条支路，观察干路电流变化。'],formula:'U = U₁ = U₂ · I = I₁ + I₂'},ohm:{title:'探究欧姆定律',intro:'保持电阻不变，电流随电压成比例变化。',steps:['保持电阻 20 Ω，依次调整电压到 2 V、4 V、6 V。','比较不同电压下的电流读数，观察两者的比例。','保持电压不变，改变电阻，观察电流变化。'],formula:'I = U / R'}};
function showGuide(name='help'){activeGuide=name;const g=guideText[name];document.querySelectorAll('[data-guide]').forEach(el=>el.classList.toggle('active',el.dataset.guide===name));$('guideContent').innerHTML=`<div class="guide-content"><h3>${g.title}</h3><p>${g.intro}</p><ol>${g.steps.map(s=>`<li>${s}</li>`).join('')}</ol>${g.formula?`<div class="guide-formula">${g.formula}</div>`:'<div class="guide-shortcuts"><span><kbd>V / J / W / E</kbd>选择、接线、删除</span><span><kbd>Ctrl+Z</kbd>撤销</span><span><kbd>Ctrl+Shift+Z</kbd>重做</span><span><kbd>双指 / 滚轮</kbd>缩放画布</span><span><kbd>F / Esc</kbd>全屏、退出全屏</span><span><kbd>0</kbd>适应画布</span></div>'}<div class="guide-model">${g.model??'电动机包含线圈电阻与反电动势，电功率分为发热和机械功率；可观察启动与堵转。电容模拟充放电、储能，可慢放观察。LED 正向导通、反向截止，需串联限流电阻。交流电源可调有效值和频率。慢放时可观察电流换向，交流电表显示带方向的瞬时读数。线圈在交流中产生感抗，稳态直流时视为理想短路。电铃敲击频率和响度随供电变化。普通导线交叉不会接通，实心节点处的支路互相接通。'}</div></div>`;$('startGuideExperiment').innerHTML=(g.reference?'回到实验室':'载入示例')+icon('arrow-right');openDialog('guideDialog');animateSurface($('guideContent'));}

function closeMenu(){$('experimentMenu').hidden=true;menuId=null;}
$('experimentList').addEventListener('click',event=>{const open=event.target.closest('[data-open-experiment]'),more=event.target.closest('[data-doc-menu]');if(open)openExperiment(open.dataset.openExperiment);if(more){menuId=more.dataset.docMenu;const r=more.getBoundingClientRect(),s=uiScale();$('experimentMenu').style.left=`${Math.max(8,Math.min(window.innerWidth-180*s,r.left)/s)}px`;$('experimentMenu').style.top=`${Math.max(8,Math.min(window.innerHeight-130*s,r.bottom+5*s)/s)}px`;$('experimentMenu').hidden=false;}});
$('experimentMenu').onclick=event=>{const button=event.target.closest('[data-doc-action]');if(!button)return;const id=menuId;closeMenu();if(button.dataset.docAction==='rename')renameExperiment(id);if(button.dataset.docAction==='archive')archiveExperiment(id);if(button.dataset.docAction==='delete')deleteExperiment(id);};
document.addEventListener('click',event=>{if(!event.target.closest('#experimentMenu,[data-doc-menu]'))closeMenu();if(!event.target.closest('#headerActionsMenu,#headerMoreButton'))closeHeaderMenu();});
$('headerMoreButton').onclick=()=>{$('headerActionsMenu').hidden?openHeaderMenu():closeHeaderMenu({restoreFocus:true});};
$('headerMoreButton').onkeydown=event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();openHeaderMenu({last:event.key==='ArrowUp'});}};
$('headerActionsMenu').addEventListener('click',event=>{if(event.target.closest('button'))closeHeaderMenu({restoreFocus:true});},{capture:true});
$('headerActionsMenu').onkeydown=event=>{
  if(event.key==='Tab'){closeHeaderMenu({restoreFocus:true});return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=headerMenuButtons(),index=buttons.indexOf(document.activeElement);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;buttons[next]?.focus();
};
$('newExperimentButton').onclick=newExperiment;$('emptyCreateButton').onclick=newExperiment;$('emptyImportButton').onclick=()=>$('experimentFile').click();$('renameActiveButton').onclick=()=>renameExperiment();
$('experimentExportButton').onclick=async()=>{try{const content=serializeExperiment(snapshot(),title());persist();if(await saveFile(content,experimentFilename(title())))toast('当前实验已导出为文件');}catch(error){toast(error.message||'实验导出失败');}};
$('experimentImportButton').onclick=()=>$('experimentFile').click();
$('experimentFile').onchange=async()=>{const file=$('experimentFile').files[0];if(!file)return;try{if(file.size>20*1024*1024)throw new Error('实验文件过大，请选择小于 20 MB 的文件。');const imported=parseExperiment(await file.text());let name;if(!tryStore(()=>{name=importedExperimentName(imported.name,store.data.experiments);activeId=store.save(imported.state,name,null,{preserveDraft:true});draftName=name;}))return;restoreState(imported.state);closeSidebarOnNarrowScreens();toast(`已加载「${name}」`);}catch(error){toast(error.message||'实验文件加载失败');}finally{$('experimentFile').value='';}};
$('nameForm').onsubmit=event=>{event.preventDefault();const name=$('experimentNameInput').value.trim();if(!name){$('experimentNameInput').focus();return;}$('nameDialog').close();nameCallback?.(name);};
$('confirmAction').onclick=()=>{$('confirmDialog').close();const action=confirmCallback;confirmCallback=null;action?.();};
document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>$(el.dataset.close).close());
document.querySelectorAll('button[data-view-mode]').forEach(el=>el.onclick=()=>setViewMode(el.dataset.viewMode));
document.querySelectorAll('.view-mode-switch').forEach(group=>group.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const tabs=[...event.currentTarget.querySelectorAll('[role="tab"]')],index=tabs.indexOf(event.target);
  if(index<0)return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
  tabs[next].focus();
}));
document.querySelectorAll('button[data-tool]').forEach(el=>el.onclick=()=>setTool(el.dataset.tool));$('undoButton').onclick=undoAction;$('redoButton').onclick=redoAction;
$('zoomIn').onclick=()=>setZoom((cameraAnimation?.next.zoom??zoom)*1.15);
$('zoomOut').onclick=()=>setZoom((cameraAnimation?.next.zoom??zoom)/1.15);
$('fitButton').onclick=fitAll;$('fullscreenButton').onclick=toggleFullscreen;
$('currentToggle').checked=state.showCurrent;$('currentToggle').onchange=()=>{state.showCurrent=$('currentToggle').checked;renderBoard();saveSoon();};
const libraryDrag=bindLibraryDrag({library:$('componentLibrary'),board:$('board'),scroller:$('componentPanel'),previewContent:key=>{
  if(editingMeter){const item=meterEditor.cards().find(item=>item.key===key);return `<span class="component-thumb">${item.thumb}</span><strong>${esc(item.name)}</strong>`;}
  const template=meterLibrary().find(meter=>meter.key===key)?.template,type=template?.type??key;
  return `<span class="component-thumb">${partThumbnail(type,'drag',template)}</span><strong>${esc(template?.name??definitions[type].name)}</strong>`;
},toWorld:pointFromEvent,add:(key,point)=>{
  if(editingSymbol()&&!point)setTool(key.slice(6));else addComponent(key,point);
},enabled:()=>!!activeId&&!converting&&!document.querySelector('dialog[open]')});
function changeMeterLibrary(action){
  try{
    action();
    renderLibrary();
    meterEditor.refresh();
    return true;
  }catch(error){toast(saveErrorMessage(error));return false;}
}
const meterEditor=bindMeterEditor({
  library:meterLibrary,confirmAction,toast,capture:captureEditor,enter:enterMeterBoard,openDialog,
  change:action=>{pushHistory();action();update();},
  placed:()=>(circuitContext?.state??state).components.filter(c=>isMeter(c.type)).map(c=>({
    key:`placed:${c.id}`,label:`画布 · ${componentName(c)} ${label(c)}`,
    design:c.meterDesign??dualRangeMeterDesign(c.type)
  })),
  save:(template,origin)=>{
    if(!changeMeterLibrary(()=>origin?store.replaceMeter(activeId,origin.scope,template):store.saveMeter(activeId,template)))return false;
    toast(origin?`已更新「${template.name}」`:`「${template.name}」已加入本实验的元件库`);return true;
  },
  manage:({scope,template},move)=>{
    const apply=()=>{
      if(!changeMeterLibrary(()=>store.manageMeter(activeId,scope,template.id,{move})))return false;
      if(move)toast(scope==='global'?'已移到本实验':'已加入全局元件库');
      else toast('已从元件库删除');
      return true;
    };
    if(move)return apply();
    else confirmAction(`删除「${template.name}」？`,'已放入画布的电表仍可继续使用。',apply);
  }
});
$('mainExperimentButton').onclick=()=>{if(!converting)leaveMeterEditor();};
$('meterEditorButton').onclick=()=>{if(!editingMeter)showMeterEditor();};
$('meterInsideButton').onclick=()=>{finishSymbolText();meterEditor.setLayer('inside');};
$('meterFaceButton').onclick=()=>{finishSymbolText();meterEditor.setLayer('face');};
$('meterSettingsButton').onclick=()=>{finishSymbolText();meterEditor.settings();};
$('meterSymbolButton').onclick=()=>meterEditor.setLayer('symbol');
$('clearButton').onclick=()=>{
  if(editingMeter)confirmAction('清空电表改装画布？',editingSymbol()?'符号画板上的图形和映射将被移除。可通过撤销恢复。':meterEditor.layer==='face'?'所有表面元件将被移除。可通过撤销恢复。':'内部元件、导线和接线柱将被移除。可通过撤销恢复。',()=>{pushHistory();meterEditor.clear(state);selected=null;cancelWire();update();},'清空画布');
  else confirmAction('清空当前实验画布？','元件、节点与导线将被移除。可以通过撤销恢复。',()=>{pushHistory();state={...createPreset('free',state.records),viewMode:state.viewMode};selected=null;cancelWire();update();},'清空画布');
};
$('headerToggle').onclick=()=>setHeaderExpanded(document.body.classList.contains('header-collapsed'));$('toolbarToggle').onclick=()=>setToolbarExpanded(document.body.classList.contains('toolbar-collapsed'));
$('sidebarToggle').onclick=()=>setSidebarExpanded(!document.body.classList.contains('sidebar-open'));$('sidebarScrim').onclick=()=>setSidebarExpanded(false);
$('settingsButton').onclick=()=>{setSettingsTab('preferences');applyTheme();$('experimentalMeterEditorSetting').checked=store.data.settings.experimentalMeterEditor;$('fitPhysicalWiresSetting').checked=store.data.settings.fitPhysicalWires;$('soundSetting').checked=store.data.settings.sound;$('motionSetting').checked=store.data.settings.motion;$('volumeSetting').value=Math.round(store.data.settings.volume*100);$('volumeValue').textContent=$('volumeSetting').value+'%';$('recoverDraftButton').hidden=!(store.data.draft??legacy);openDialog('settingsDialog');};
$('experimentalMeterEditorSetting').onchange=event=>{
  tryStore(()=>store.settings({experimentalMeterEditor:event.target.checked}));
  syncExperimentalMeterEditor();
};
function syncExperimentalMeterEditor(){
  const enabled=store.data.settings.experimentalMeterEditor;
  $('experimentalMeterEditorSetting').checked=enabled;
  if(!enabled&&editingMeter)leaveMeterEditor();
  else{renderModeControls();renderProperties();}
  fitHeader();
}
$('libraryPresetSetting').innerHTML=Object.entries(libraryPresets).map(([preset,{name}])=>`<option value="${preset}">${name}</option>`).join('');
$('libraryVisibilityFields').innerHTML=Object.entries(definitions).map(([type,{name}])=>`<label><input type="checkbox" data-library-visibility="${type}"><span>${name}</span></label>`).join('');
$('libraryColumnSetting').onchange=event=>saveLibrarySettings({libraryColumns:Number(event.target.value)});
$('libraryPresetSetting').onchange=event=>saveLibrarySettings({libraryPreset:event.target.value});
$('libraryVisibilityFields').onchange=event=>{
  const visible=new Set(visibleComponentTypes(store.data.settings)),type=event.target.dataset.libraryVisibility;
  if(event.target.checked)visible.add(type);
  else visible.delete(type);
  saveLibrarySettings({libraryPreset:'custom',hiddenComponents:Object.keys(definitions).filter(type=>!visible.has(type))});
};
$('themeSetting').onchange=()=>{const theme=$('themeSetting').value;try{store.settings({theme});}catch{store.data.settings.theme=theme;toast('外观设置暂未保存');}applyTheme();};
if(desktop){
  $('titleBarSettingRow').hidden=false;
  $('titleBarSetting').onchange=()=>{
    tryStore(()=>store.settings({hideTitleBar:$('titleBarSetting').checked}));
    void syncDesktopTitleBar();
  };
  let resizeTimer;
  window.addEventListener('resize',()=>{
    if(!desktopTitleBarHidden)return;
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(refreshDesktopState,120);
  });
  window.addEventListener('focus',()=>void refreshDesktopState());
  setInterval(()=>{if(desktopTitleBarHidden&&!document.hidden)void refreshDesktopState();},1500);
}
$('uiScaleSetting').oninput=()=>{$('uiScaleValue').textContent=$('uiScaleSetting').value+'%';};
$('uiScaleSetting').onchange=()=>{const value=Number($('uiScaleSetting').value)/100;try{store.settings({uiScale:value});}catch{store.data.settings.uiScale=value;toast('界面缩放暂未保存');}applyUiScale();};
$('fitPhysicalWiresSetting').onchange=()=>{
  const control=$('fitPhysicalWiresSetting');
  try{store.settings({fitPhysicalWires:control.checked});}
  catch(error){toast(saveErrorMessage(error));}
  control.checked=store.data.settings.fitPhysicalWires;
  renderBoard();
};
document.querySelectorAll('[data-settings-tab]').forEach(el=>el.onclick=()=>setSettingsTab(el.dataset.settingsTab));
for(const id of ['soundSetting','motionSetting','volumeSetting'])$(id).oninput=()=>{const next={sound:$('soundSetting').checked,motion:$('motionSetting').checked,volume:Number($('volumeSetting').value)/100};try{store.settings(next);}catch{Object.assign(store.data.settings,next);toast('设置暂未保存');}$('volumeValue').textContent=$('volumeSetting').value+'%';renderAudioState();renderBoard();syncAudio();};
$('archivedList').onclick=event=>{const restore=event.target.closest('[data-restore-experiment]'),del=event.target.closest('[data-delete-experiment]');if(restore){if(tryStore(()=>store.restore(restore.dataset.restoreExperiment)))toast('实验已恢复到列表');}if(del)deleteExperiment(del.dataset.deleteExperiment);};
$('backupExportButton').onclick=async()=>{try{persist();const backup=clone(store.data);const current=backup.experiments.find(e=>e.id===activeId);if(current)current.state=snapshot();else if(!backup.draft&&legacy){backup.draft=legacy;backup.draftName=draftName;}if(await saveFile(JSON.stringify(backup,null,2),`电路实验备份-${new Date().toLocaleDateString('sv-SE')}.json`))toast('实验备份已导出');}catch(error){toast(error.message||'备份导出失败');}};
$('backupImportButton').onclick=()=>$('backupFile').click();$('backupFile').onchange=async()=>{const file=$('backupFile').files[0];if(!file)return;try{if(file.size>20*1024*1024)throw new Error('备份文件过大');const backup=JSON.parse(await file.text());if(!normalizeCollection(backup))throw new Error('备份格式不正确');if(tryStore(()=>store.import(backup))){activeId=store.data.activeId;restoreState(store.data.experiments.find(e=>e.id===activeId)?.state??store.data.draft??createPreset('free'));renderLibrary();renderLibrarySettings();toast('实验备份已导入');}}catch(error){toast(error.message);}$('backupFile').value='';};
$('experimentExamplesButton').onclick=()=>showGuide('series');document.querySelectorAll('[data-guide]').forEach(el=>el.onclick=()=>showGuide(el.dataset.guide));$('startGuideExperiment').onclick=()=>{$('guideDialog').close();if(guideText[activeGuide].reference)return;leaveMeterEditor();const preset=createPreset(activeGuide,state.records),mode=activeId?state.viewMode:DEFAULT_VIEW_MODE;if(mode!==preset.viewMode)convertView(preset,mode);if(!activeId){askName('从示例创建实验',guideText[activeGuide].title,name=>{if(!tryStore(()=>{activeId=store.save(preset,name,null,{preserveDraft:true});}))return;restoreState(preset);fitAll();closeSidebarOnNarrowScreens();},'创建');return;}stopCameraAnimation();resetGestures();pushHistory();simulation.reset();state=preset;selected=null;cancelWire();camera={x:420,y:255};zoom=1;update();fitAll();};
document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();audio.silence();stopFanFrames();}else{syncAudio();startFanFrames();if(nativeFullscreen)androidSystemBars()?.hide().catch(()=>{});}});
window.addEventListener('circuitlab:back',event=>{const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);if(dialog){dialog.close();event.preventDefault();return;}if(pendingTerminal){cancelWire();gesture=null;renderBoard();event.preventDefault();return;}if(isFullscreen()){toggleFullscreen();event.preventDefault();return;}if(document.body.classList.contains('sidebar-open')){setSidebarExpanded(false);event.preventDefault();return;}persist();});
window.addEventListener('pagehide',()=>{persist();audio.dispose();stopFanFrames();});
window.addEventListener('pageshow',()=>{syncAudio();startFanFrames();});
window.addEventListener('storage',event=>{
  if(event.key!=='circuit-lab-experiments-v2')return;
  try{
    const next=normalizeCollection(JSON.parse(event.newValue));if(!next)return;
    const wireDisplayChanged=next.settings.fitPhysicalWires!==store.data.settings.fitPhysicalWires;
    const experimentalChanged=next.settings.experimentalMeterEditor!==store.data.settings.experimentalMeterEditor;
    const libraryChanged=next.settings.libraryColumns!==store.data.settings.libraryColumns||
      next.settings.libraryPreset!==store.data.settings.libraryPreset||
      next.settings.hiddenComponents.join()!==store.data.settings.hiddenComponents.join();
    const metersChanged=JSON.stringify([localMeters(next),next.settings.globalMeters])!==JSON.stringify([localMeters(),store.data.settings.globalMeters]);
    const removed=activeId&&!next.experiments.some(e=>e.id===activeId&&!e.archived),draft=removed?snapshot():null,name=title();
    if(removed){next.draft=draft;next.draftName=name;leaveMeterEditor(false);activeId=null;stopCameraAnimation();resetGestures();}
    next.activeId=activeId;store.data=next;
    if(removed){try{store.recover(draft,name);toast('当前实验已在其他页面归档或删除，编辑内容可在设置中恢复。');}catch{toast('当前实验已在其他页面移除，请在设置中导出备份以保留编辑内容。');}}
    applyTheme();applyUiScale();renderSidebar();renderTitle();renderArchives();void syncDesktopTitleBar();
    if(experimentalChanged)syncExperimentalMeterEditor();
    if(libraryChanged){renderLibrary();renderLibrarySettings();}
    if(metersChanged){if(!libraryChanged)renderLibrary();if(editingMeter)meterEditor.refresh();}
    if(wireDisplayChanged){
      $('fitPhysicalWiresSetting').checked=next.settings.fitPhysicalWires;
      renderBoard();
    }
  }catch{}
});
const advances=(type,closed)=>['capacitor','motor','energyMeter','householdKettle'].includes(type)||isAlternatingSource(type)||(type==='breaker'&&closed);
let simulationTime=performance.now(),simulationSaved=simulationTime;
setInterval(()=>{
  const now=performance.now(),elapsed=Math.min(.1,(now-simulationTime)/1000);simulationTime=now;
  if(!activeId||editingArtwork()||document.hidden||converting||!state.components.some(c=>advances(c.type,c.closed)||c.meterDesign?.parts.some(part=>advances(part.type,true)||part.type==='fuse')))return;
  const blown=recompute(elapsed);
  if(!gesture&&!pendingTerminal){renderBoard();if(blown&&getComponent(selected)?.type==='fuse')renderProperties();else renderReadings();}
  syncAudio();
  if(now-simulationSaved>2000){simulationSaved=now;saveSoon();}
},50);
renderLibrary();renderSidebar();renderTitle();setTool('select');update();renderArchives();renderAudioState();restoreSidebar();restoreChrome();renderFullscreen();applyTheme();applyUiScale();fitHeader();
void syncDesktopTitleBar();

$('recoverDraftButton').onclick=()=>{const draft=store.data.draft??legacy;if(!draft)return;askName('恢复为新实验',store.data.draftName==='未保存的实验'?'恢复的实验':store.data.draftName,name=>{if(!tryStore(()=>{activeId=store.save(draft,name);draftName=name;}))return;restoreState(draft);$('settingsDialog').close();closeSidebarOnNarrowScreens();toast('草稿已恢复为实验，后续修改自动保存');},'创建');};

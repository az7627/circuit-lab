import {clone,normalizeState} from './data.js?v=2.12.1-beta.2';
import {definitions,normalizeComponentPreset} from './models.js?v=2.12.1-beta.2';
import {normalizeUiScale} from './ui-scale.js?v=2.10.0-beta.5';
import {normalizeLibrarySettings} from './library-settings.js?v=2.12.1-beta.2';
import {meterDesignLimits,normalizeMeterLibrary,normalizeMeterTemplate} from './meter-design.js?v=2.12.1-beta.2';
export const EXPERIMENTS_KEY='circuit-lab-experiments-v2';
const defaultSettings={sound:true,volume:.35,motion:true,theme:'system',uiScale:1,fitPhysicalWires:false,experimentalMeterEditor:false};
export function saveErrorMessage(error){
  if(['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name))return '浏览器为此应用分配的存储空间不足，本次修改尚未保存。请导出备份后清理不需要的实验。';
  if(['SecurityError','NotAllowedError'].includes(error?.name))return '浏览器阻止了此应用使用本地存储，本次修改尚未保存。请检查此网站的存储权限或导出备份。';
  if(error?.name==='ExperimentDataError')return error.message;
  return `保存失败：${error?.message||'未知错误'}。本次修改尚未保存。`;
}
export function emptyCollection(){return {version:2,experiments:[],activeId:null,draft:null,draftName:'未保存的实验',settings:{...defaultSettings,...normalizeLibrarySettings(),hideTitleBar:false,componentPresets:{},globalMeters:[]}};}
export function normalizeCollection(input){
  if(!input||input.version!==2||!Array.isArray(input.experiments)||input.experiments.length>500)return null;
  const output=emptyCollection(),ids=new Set();
  for(const e of input.experiments){const state=normalizeState(e?.state);if(!e||typeof e.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(e.id)||ids.has(e.id)||typeof e.name!=='string'||!e.name.trim()||e.name.length>60||!state||typeof e.archived!=='boolean')return null;ids.add(e.id);output.experiments.push({...e,state});}
  output.activeId=output.experiments.some(e=>e.id===input.activeId&&!e.archived)?input.activeId:null;
  output.draft=normalizeState(input.draft);output.draftName=typeof input.draftName==='string'&&input.draftName.length<=60?input.draftName:'未保存的实验';
  output.settings={sound:input.settings?.sound!==false,volume:Number.isFinite(input.settings?.volume)?Math.max(0,Math.min(1,input.settings.volume)):.35,motion:input.settings?.motion!==false,theme:['system','light','dark'].includes(input.settings?.theme)?input.settings.theme:'system',uiScale:normalizeUiScale(input.settings?.uiScale)};
  output.settings.hideTitleBar=input.settings?.hideTitleBar===true;
  output.settings.fitPhysicalWires=input.settings?.fitPhysicalWires===true;
  output.settings.experimentalMeterEditor=input.settings?.experimentalMeterEditor===true;
  output.settings.globalMeters=normalizeMeterLibrary(input.settings?.globalMeters);
  if(!output.settings.globalMeters)return null;
  Object.assign(output.settings,normalizeLibrarySettings(input.settings));
  output.settings.componentPresets={};
  for(const type of Object.keys(definitions)){
    const preset=normalizeComponentPreset(type,input.settings?.componentPresets?.[type]);
    if(Object.keys(preset).length)output.settings.componentPresets[type]=preset;
  }
  return output;
}
/** All writes are transactional: a quota failure does not claim a successful save. */
export class ExperimentStore{
  constructor(storage){this.storage=storage;this.data=emptyCollection();try{this.data=normalizeCollection(JSON.parse(storage.getItem(EXPERIMENTS_KEY)))??this.data;}catch{}}
  transact(action){let latest=null;try{latest=normalizeCollection(JSON.parse(this.storage.getItem(EXPERIMENTS_KEY)));}catch{}const next=clone(latest??this.data);next.activeId=this.data.activeId&&next.experiments.some(e=>e.id===this.data.activeId&&!e.archived)?this.data.activeId:null;action(next);const valid=normalizeCollection(next);if(!valid)throw Object.assign(new Error('实验数据校验未通过，本次修改尚未保存。请撤销最近一次操作后重试。'),{name:'ExperimentDataError'});this.storage.setItem(EXPERIMENTS_KEY,JSON.stringify(valid));this.data=valid;return valid;}
  recover(state,name='未保存的实验'){this.transact(d=>{if(d.activeId){const e=d.experiments.find(e=>e.id===d.activeId);e.state={...clone(state),meterLibrary:e.state.meterLibrary};e.updatedAt=new Date().toISOString();}else{d.draft=clone(state);d.draftName=name;}});}
  save(state,name,id=null,{preserveDraft=false}={}){name=String(name).trim().slice(0,60);if(!name)throw new Error('请输入实验名称');const create=id===null;id??=`exp_${globalThis.crypto?.randomUUID?.()??Date.now()+'_'+Math.random().toString(36).slice(2)}`;this.transact(d=>{let e=d.experiments.find(e=>e.id===id);if(!e){if(!create)throw new Error('实验已删除，请另存为新实验');e={id,name,archived:false,createdAt:new Date().toISOString()};d.experiments.unshift(e);}e.name=name;e.state=clone(state);e.updatedAt=new Date().toISOString();d.activeId=id;if(create&&!preserveDraft)d.draft=null;});return id;}
  activate(id){this.transact(d=>{if(!d.experiments.some(e=>e.id===id&&!e.archived))throw new Error('实验不存在');d.activeId=id;});}
  rename(id,name){name=String(name).trim().slice(0,60);if(!name)throw new Error('请输入实验名称');this.transact(d=>{const e=d.experiments.find(e=>e.id===id);if(e)e.name=name;});}
  archive(id){this.transact(d=>{const e=d.experiments.find(e=>e.id===id);if(e)e.archived=true;if(d.activeId===id)d.activeId=d.experiments.find(e=>!e.archived)?.id??null;});}
  restore(id){this.transact(d=>{const e=d.experiments.find(e=>e.id===id);if(e)e.archived=false;});}
  remove(id){this.transact(d=>{d.experiments=d.experiments.filter(e=>e.id!==id);if(d.activeId===id)d.activeId=d.experiments.find(e=>!e.archived)?.id??null;});}
  settings(values){this.transact(d=>Object.assign(d.settings,values));}
  componentPreset(type, values){
    this.transact(d=>{
      d.settings.componentPresets[type]={...d.settings.componentPresets[type],...values};
    });
  }
  saveMeter(experimentId,design){
    const template=normalizeMeterTemplate(design);
    if(!template)throw new Error('改装电表的名称或内部电路无效');
    this.transact(d=>{
      const experiment=d.experiments.find(e=>e.id===experimentId&&!e.archived);
      if(!experiment)throw new Error('当前实验不可用');
      const library=experiment.state.meterLibrary??=[];
      addMeterToLibrary(library,template);
      experiment.updatedAt=new Date().toISOString();
    });
  }
  replaceMeter(experimentId,scope,design){
    const template=normalizeMeterTemplate(design);
    if(!template)throw new Error('改装电表的名称或内部电路无效');
    this.transact(d=>{
      const experiment=d.experiments.find(e=>e.id===experimentId&&!e.archived);
      if(!experiment)throw new Error('当前实验不可用');
      const library=scope==='global'?d.settings.globalMeters:experiment.state.meterLibrary;
      const index=library?.findIndex(item=>item.id===template.id)??-1;
      if(index<0)throw new Error('该电表已移除或更换了元件库');
      library[index]=template;
      experiment.updatedAt=new Date().toISOString();
    });
  }
  manageMeter(experimentId,scope,id,{move=false}={}){
    this.transact(d=>{
      const experiment=d.experiments.find(e=>e.id===experimentId&&!e.archived);
      if(!experiment)throw new Error('当前实验不可用');
      const local=experiment.state.meterLibrary??=[],global=d.settings.globalMeters;
      const [source,target]=scope==='global'?[global,local]:[local,global];
      const index=source.findIndex(meter=>meter.id===id);
      if(index===-1)throw new Error('该电表已移除或更换了元件库');
      if(move)addMeterToLibrary(target,source[index]);
      source.splice(index,1);
      experiment.updatedAt=new Date().toISOString();
    });
  }
  import(input){const valid=normalizeCollection(input);if(!valid)throw new Error('备份文件格式不正确');this.transact(d=>{const ids=new Set(d.experiments.map(e=>e.id));let first=null;for(const e of valid.experiments){if(ids.has(e.id))e.id=`exp_${globalThis.crypto?.randomUUID?.()??Date.now()+'_'+Math.random().toString(36).slice(2)}`;ids.add(e.id);d.experiments.push(e);if(!first&&!e.archived)first=e.id;}if(first)d.activeId=first;else if(valid.draft&&!d.activeId){d.draft=valid.draft;d.draftName=valid.draftName;}if(input.settings?.componentPresets)d.settings.componentPresets=valid.settings.componentPresets;if(input.settings&&Object.hasOwn(input.settings,'libraryPreset'))Object.assign(d.settings,normalizeLibrarySettings(valid.settings));for(const template of valid.settings.globalMeters)addMeterToLibrary(d.settings.globalMeters,template);});}
}

function addMeterToLibrary(library,template){
  const existing=library.find(meter=>meter.id===template.id);
  if(existing){
    if(JSON.stringify(existing)===JSON.stringify(template))return;
    throw new Error('元件库中已有相同编号的电表');
  }
  if(library.length>=meterDesignLimits.library)throw new Error('电表元件库已满');
  library.push(template);
}

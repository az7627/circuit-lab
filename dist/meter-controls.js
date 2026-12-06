import {acFrequency,definitions,isAlternatingSource,isSelectorSwitch,isVoltageSource,switchThrowCount,validSwitchPosition,validAcFrequency,validComponentValue,validInternalResistance} from './models.js?v=2.12.1-beta.1';
import {KETTLE_MODEL,refillKettle,validWaterVolume} from './thermal.js?v=2.12.1-beta.1';

const number=(key,label,min,max,valid=value=>Number.isFinite(value)&&value>=min&&value<=max)=>({key,label,kind:'slider',min,max,valid});
const toggle=(key,label)=>({key,label,kind:'toggle',valid:value=>typeof value==='boolean'});
const reset=(key,label)=>({key,label,kind:'action'});
const choice=(key,label)=>({key,label,kind:'choice'});
export function physicalPartType(type){return type==='selector'?'spdt':type==='movement'?'resistor':type;}

// Keep the fields on the shared workbench and the fields available for front-panel mapping in sync.
export function meterControlOptions(part){
  if(!part||part.type==='junction')return [];
  const type=physicalPartType(part.type),d=definitions[type];
  if(!d)return [];
  if(part.type==='movement')return [number('value','表头内阻',.000001,1e9),number('fullScaleMicroamps','满偏电流（μA）',1,1e6)];
  const controls=d.unit?[number('value',`${d.name}参数（${d.unit}）`,d.min,d.max,value=>validComponentValue(type,value))]:[];
  if(isVoltageSource(type))controls.push(number('internalResistance','电源内阻（Ω）',0,100,validInternalResistance));
  if(isAlternatingSource(type))controls.push(number('frequency','频率（Hz）',acFrequency.min,acFrequency.max,validAcFrequency));
  if(['switch','breaker'].includes(type))controls.push(toggle('closed','通断'));
  if(isSelectorSwitch(type)){
    const count=switchThrowCount({...part,type});
    controls.push({key:'position',label:part.type==='rangeSwitch'?'当前档位':'切换支路',kind:'selector',count,
      valid:value=>validSwitchPosition(value,count)});
  }
  if(type==='rheostat')controls.push(number('slider','滑片位置',0,1));
  if(type==='motor')controls.push(toggle('stalled','堵转／释放'));
  if(type==='capacitor')controls.push(reset('discharge','放电'));
  if(type==='fuse')controls.push(reset('replaceFuse','更换保险丝'));
  if(type==='energyMeter')controls.push(reset('resetEnergy','电能清零'));
  if(type==='socket')controls.push(choice('pluggedTwo','两孔插座'),choice('pluggedThree','三孔插座'));
  if(type==='householdKettle')controls.push(toggle('heaterOn','加热开关'),toggle('caseFault','外壳故障'),number('waterLiters','水量（L）',KETTLE_MODEL.minLiters,KETTLE_MODEL.maxLiters,validWaterVolume),reset('refill','换水'));
  return controls;
}
const legacy={switch:'closed',selector:'position',spdt:'position',rheostat:'slider'};
export function meterControlOption(part,key){
  const controls=meterControlOptions(part);
  return controls.find(control=>control.key===(key??legacy[part?.type]??controls[0]?.key));
}
export function meterScaleParameters(part){
  const options=meterControlOptions(part).flatMap(control=>{
    if(control.kind==='toggle')return [{...control,label:`${control.label}（0 或 1）`}];
    return ['slider','selector'].includes(control.kind)?[control]:[];
  });
  if(part?.type==='rheostat')options.push({key:'leftResistance',label:'A–P 段阻值（Ω）'},{key:'rightResistance',label:'P–B 段阻值（Ω）'});
  return options;
}
export function meterScaleParameterValue(c,field){
  if(field==='leftResistance')return c.value*c.slider;
  if(field==='rightResistance')return c.value*(1-c.slider);
  const value=c[field];
  return typeof value==='boolean'?Number(value):value;
}
export function meterControlValue(c,control,candidates=[],fraction=null){
  const {key,kind}=control;
  if(kind==='slider')return control.min+(control.max-control.min)*fraction;
  if(kind==='toggle')return !c[key];
  if(kind==='selector')return c.position%control.count+1;
  if(kind==='choice'){
    const values=[null,...candidates];
    return values[(values.indexOf(c[key])+1)%values.length];
  }
  return null;
}
export function applyMeterControl(c,{key,kind},value){
  if(kind!=='action'){
    c[key]=value;
    if(key==='closed'&&c.type==='breaker')c.tripped=false;
    if(key==='heaterOn')c.boiled=false;
    if(key==='waterLiters')refillKettle(c);
  }else if(key==='discharge')c.chargeVoltage=0;
  else if(key==='replaceFuse')c.blown=false;
  else if(key==='resetEnergy')c.energyKWh=0;
  else if(key==='refill')refillKettle(c);
}

export const dynamicMeterFields={capacitor:['chargeVoltage'],fuse:['blown'],breaker:['closed','tripped'],energyMeter:['energyKWh'],
  householdKettle:['heaterOn','boiled','waterLiters','temperature','heatingJoules']};

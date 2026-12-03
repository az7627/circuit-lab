import {componentTerminalIndices} from './terminals.js?v=2.12.0-beta.5';
import {commonMeterPost,customMeterInput,formatMeterNumber,isMeter,meterPosts,meterRanges,meterScaleValues,meterUnit} from './meter-design.js?v=2.12.0-beta.5';
import {formatScaleValue,makeDialScale} from './meter-scale.js?v=2.12.0-beta.5';

export {isMeter,meterRanges};
export function meterConnection(c,wires=[]) {
  const connected=index=>wires.some(w=>w.a===`${c.id}:${index}`||w.b===`${c.id}:${index}`);
  if(c.meterDesign)return customMeterInput(c,wires);
  const low=connected(2),high=connected(0),ranges=meterRanges(c.type);
  return {type:c.type,range:low?ranges[0]:ranges[1],positive:low?2:0,conflict:low&&high,connected:connected(1)&&(low||high)};
}
export function meterScale(value,range,alternating=false) {
  const ratio=(alternating?Math.abs(value):value)/range||0;
  return {angle:-60+120*Math.max(-.08,Math.min(1.06,ratio)),overload:ratio>1+1e-8,reversed:ratio< -1e-8,ratio};
}
export function visibleTerminals(c,wires,mode) {
  if(c.meterDesign){const common=commonMeterPost(c.meterDesign),indices=componentTerminalIndices(c);return indices.includes(common)?[common,...indices.filter(i=>i!==common)]:indices;}
  return isMeter(c.type)?(mode==='physical'?[1,2,0]:[1,meterConnection(c,wires).positive]):componentTerminalIndices(c);
}
export function terminalLabel(c,index,wires=[],mode='physical') {
  if(c.meterPost)return `接线柱 ${c.meterPost.label}`;
  if(c.meterPart==='movement')return index===0?'表头正端 +':'表头负端 −';
  if(c.meterDesign)return `接线柱 ${meterPosts(c.meterDesign)[index].label}`;
  if(isMeter(c.type)){if(index===1)return '负接线柱 −';const range=mode==='schematic'?meterConnection(c,wires).range:meterRanges(c.type)[index===2?0:1];return `正接线柱 + ${formatMeterNumber(range)} ${meterUnit(c.type)}`;}
  if(c.type==='battery')return index===0?'正极 +':'负极 −';
  if(c.type==='acSource')return index===0?'交流输出端 A':'交流参考端 B';
  if(c.type==='mains')return index===0?'火线 L':'零线 N';
  if(c.type==='energyMeter')return ['火线进线 L IN','火线出线 L OUT','零线进线 N IN','零线出线 N OUT'][index];
  if(c.type==='socket')return ['火线 L','零线 N','保护地线 PE'][index];
  if(c.type==='ground')return '保护接地 PE';
  if(c.type==='householdKettle')return ['火线 L','零线 N','外壳保护端 PE'][index];
  return c.type==='spdt'?(index===0?'公共端 C':`支路 ${index} 接线端`):c.type==='rheostat'?(index===1?'上端滑片 P':index===0?'左下固定端 A':'右下固定端 B'):c.type==='led'?(index===0?'阳极 +':'阴极 −'):`接线端 ${index}`;
}

export function meterValue(c,reading,input=meterConnection(c)){
  if(c.meterDesign){
    if(input.uncalibrated)return (reading?.coilCurrent??0)*1e6;
    const {coilAmpsPerVolt,resistance,type}=input;
    return (reading?.coilCurrent??0)/coilAmpsPerVolt/(type==='ammeter'?resistance:1);
  }
  return reading?.[c.type==='ammeter'?'current':'voltage']??0;
}

export function meterDialState(c,item,{coils,type,range,ratio,uncalibrated}){
  const parts=c.meterDesign.parts,first=parts.find(part=>part.type==='movement'),target=item.target??first?.id;
  const coil=coils?.[target],movement=parts.find(part=>part.id===target&&part.type==='movement');
  const coilCurrent=(coil?.current??0)*1e6,coilFullScale=coil?.fullScaleMicroamps??movement?.fullScaleMicroamps??1000;
  const useCoil=uncalibrated||target!==first?.id;
  const dialScale=item.scale?.expression?makeDialScale(item.scale,meterScaleValues(c,item.scale.variables),coilFullScale,coilCurrent,item.divisions):null;
  return {type:useCoil?'coil':type,range:useCoil?coilFullScale:range,ratio:useCoil?coilCurrent/coilFullScale:ratio,
    dialScale,value:dialScale?dialScale.reading:useCoil?coilCurrent:range*ratio};
}

export function meterFaceReadouts(c,reading,input){
  const dials=c.meterDesign?.face?.items.filter(item=>item.kind==='dial');
  if(!dials?.length)return '';
  const {type,range,uncalibrated}=input,ratio=meterValue(c,reading,input)/range;
  return dials.map(item=>{
    const state=meterDialState(c,item,{coils:reading?.coils,type,range,ratio,uncalibrated});
    if(!state.dialScale&&(input.conflict||(input.error&&!uncalibrated)))return '—';
    const value=formatScaleValue(state.value,item.significantDigits);
    const label=item.label.trim()||(state.dialScale?'':state.type==='coil'?'μA':meterUnit(state.type));
    return label&&value!=='—'?`${value} ${label}`:value;
  }).join(' / ');
}

import {isSelectorSwitch} from './models.js?v=2.12.1-beta.2';
import {componentTerminalIndices} from './terminals.js?v=2.12.1-beta.2';
import {commonMeterPost,customMeterInput,formatMeterNumber,isMeter,meterParameterValue,meterPosts,meterRanges,meterScaleValues,meterUnit} from './meter-design.js?v=2.12.1-beta.2';
import {formatScaleValue,makeDialScale} from './meter-scale.js?v=2.12.1-beta.2';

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
export function visibleTerminals(c,wires,mode,{includeUnused=true}={}) {
  if(c.meterDesign){
    const common=commonMeterPost(c.meterDesign),mapped=componentTerminalIndices(c,mode);
    const indices=componentTerminalIndices(c).filter(index=>mapped.includes(index)||wires.some(wire=>[wire.a,wire.b].includes(c.id+':'+index)));
    return indices.includes(common)?[common,...indices.filter(i=>i!==common)]:indices;
  }
  if(c.type==='rheostat'&&mode==='schematic'&&!includeUnused){
    return componentTerminalIndices(c).filter(index=>wires.some(wire=>wire.a===`${c.id}:${index}`||wire.b===`${c.id}:${index}`));
  }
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
  return isSelectorSwitch(c.type)?(index===0?'公共端 C':`支路 ${index} 接线端`):c.type==='rheostat'?(index===1?'上端滑片 P':index===0?'左下固定端 A':'右下固定端 B'):c.type==='led'?(index===0?'阳极 +':'阴极 −'):`接线端 ${index}`;
}

export function meterValue(c,reading,input=meterConnection(c)){
  if(c.meterDesign){
    if(input.uncalibrated)return (reading?.coilCurrent??0)*1e6;
    const {coilAmpsPerVolt,resistance,type}=input;
    return (reading?.coilCurrent??0)/coilAmpsPerVolt/(type==='ammeter'?resistance:1);
  }
  return reading?.[c.type==='ammeter'?'current':'voltage']??0;
}

const comparisons={eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gt:(a,b)=>a>b,gte:(a,b)=>a>=b,lt:(a,b)=>a<b,lte:(a,b)=>a<=b};
function profileMatches(c,profile,wiredPosts){
  const matches=({source,target,field,operator,value})=>{
    const input=source==='post'?Number(wiredPosts.has(target)):meterParameterValue(c,target,field);
    return !Number.isNaN(input)&&comparisons[operator]?.(input,value);
  };
  return profile.match==='any'?profile.rules.some(matches):profile.rules.every(matches);
}

export function meterDialState(c,item,{coils,type,range,ratio,uncalibrated,wiredPosts=new Set(),previewProfiles}){
  const parts=c.meterDesign.parts,first=parts.find(part=>part.type==='movement'),target=item.target??first?.id;
  const coil=coils?.[target],movement=parts.find(part=>part.id===target&&part.type==='movement');
  const coilCurrent=(coil?.current??0)*1e6,coilFullScale=coil?.fullScaleMicroamps??movement?.fullScaleMicroamps??1000;
  const useCoil=uncalibrated||target!==first?.id;
  const dialRange=useCoil?coilFullScale:range,coilRatio=coilCurrent/coilFullScale,dialRatio=useCoil?coilRatio:ratio,dialType=useCoil?'coil':type;
  const track=profile=>{
    const style=profile?{...item,...profile,ink:profile.ink||item.ink,scale:profile.scale}:item;
    const dialScale=style.scale?.expression?makeDialScale(style.scale,meterScaleValues(c,style.scale.variables),coilFullScale,coilCurrent,style.divisions):null;
    const unit=profile?.unit||item.label.trim()||(dialScale?'':dialType==='coil'?'μA':meterUnit(dialType));
    return {style,range:dialRange,dialScale,value:dialScale?dialScale.reading:useCoil?coilCurrent:range*ratio,unit};
  };
  const profiles=item.profiles;
  if(!profiles)return {type:dialType,range:dialRange,ratio:dialRatio,dialTracks:[track(null)]};
  const matching=profiles.filter(profile=>profile.rules.length&&profileMatches(c,profile,wiredPosts));
  const shown=previewProfiles??[...matching,...profiles.filter(profile=>!profile.rules.length)].slice(0,item.visibleProfiles??1);
  return {type:dialType,range:dialRange,ratio:coilRatio,dialTracks:shown.map(track)};
}

export function meterFaceReadouts(c,reading,input){
  const dials=c.meterDesign?.face?.items.filter(item=>item.kind==='dial');
  if(!dials?.length)return '';
  const {type,range,uncalibrated,wiredPosts}=input,ratio=meterValue(c,reading,input)/range;
  const values=dials.flatMap(item=>{
    const {dialTracks}=meterDialState(c,item,{coils:reading?.coils,type,range,ratio,uncalibrated,wiredPosts});
    return dialTracks.map(({style,dialScale,value,unit})=>{
      if(!dialScale&&(input.conflict||(input.error&&!uncalibrated)))return '—';
      const reading=formatScaleValue(value,style.significantDigits);
      return unit&&reading!=='—'?`${reading} ${unit}`:reading;
    });
  });
  return values.join(' / ')||'—';
}

import {definitions} from './models.js?v=2.12.1-beta.2';

export const libraryPresets={
  all:{name:'全部元件'},
  basic:{name:'基础电路',types:['battery','lamp','resistor','switch','spdt','rangeSwitch','ammeter','voltmeter','rheostat','fuse']},
  ac:{name:'交流与动态电路',types:['battery','acSource','lamp','resistor','switch','spdt','rangeSwitch','ammeter','voltmeter','rheostat','motor','bell','heater','capacitor','led','inductor','fuse']},
  household:{name:'家庭电路',types:['switch','spdt','rangeSwitch','ammeter','voltmeter','fuse','mains','breaker','energyMeter','socket','ground','householdLamp','householdKettle','householdHeater']},
  custom:{name:'自定义'}
};

const componentTypes=Object.keys(definitions);

export function normalizeLibrarySettings(settings){
  return {
    libraryColumns:settings?.libraryColumns===3?3:2,
    libraryPreset:Object.hasOwn(libraryPresets,settings?.libraryPreset)?settings.libraryPreset:'all',
    hiddenComponents:Array.isArray(settings?.hiddenComponents)?componentTypes.filter(type=>settings.hiddenComponents.includes(type)):[]
  };
}

export function visibleComponentTypes({libraryPreset,hiddenComponents}){
  if(libraryPreset==='custom')return componentTypes.filter(type=>!hiddenComponents.includes(type));
  const types=libraryPresets[libraryPreset].types;
  return types?componentTypes.filter(type=>types.includes(type)):componentTypes;
}

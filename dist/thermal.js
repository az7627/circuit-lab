const WATER_SPECIFIC_HEAT = 4186; // J/(kg · °C)

export const KETTLE_MODEL = {
  roomTemperature: 20,
  boilingTemperature: 100,
  defaultLiters: .5,
  minLiters: .1,
  maxLiters: 1.7,
  heatLoss: 2 // W/°C above room temperature
};

export const validWaterVolume = liters => Number.isFinite(liters) && liters>=KETTLE_MODEL.minLiters && liters<=KETTLE_MODEL.maxLiters;
export const kettleSwitchOn = kettle => kettle.heaterOn!==false;

export function refillKettle(kettle){
  kettle.temperature=KETTLE_MODEL.roomTemperature;
  kettle.heatingJoules=0;
  kettle.heaterOn=false;
  kettle.boiled=false;
}

const heatCapacity = kettle => WATER_SPECIFIC_HEAT * (kettle.waterLiters??KETTLE_MODEL.defaultLiters);

export function storedWaterHeat(kettle){
  return heatCapacity(kettle) * ((kettle.temperature??KETTLE_MODEL.roomTemperature)-KETTLE_MODEL.roomTemperature);
}

/** The heater adds electrical power, and the water loses heat to the room. */
export function advanceKettle(kettle,power,seconds){
  const {roomTemperature,boilingTemperature,heatLoss}=KETTLE_MODEL;
  const initial=kettle.temperature??roomTemperature;
  const watts=kettleSwitchOn(kettle)?Math.max(0,power):0;
  if(watts===0&&initial===roomTemperature)return false;
  const timeConstant=heatCapacity(kettle)/heatLoss;
  const equilibrium=roomTemperature+watts/heatLoss;
  const next=initial+(equilibrium-initial)*(-Math.expm1(-seconds/timeConstant));
  if(watts>0&&next>=boilingTemperature){
    const heatingTime=initial>=boilingTemperature?0:Math.min(seconds,
      -timeConstant*Math.log1p(-(boilingTemperature-initial)/(equilibrium-initial)));
    kettle.temperature=roomTemperature+(boilingTemperature-roomTemperature)*Math.exp(-(seconds-heatingTime)/timeConstant);
    kettle.heatingJoules=(kettle.heatingJoules??0)+watts*heatingTime;
    kettle.heaterOn=false;
    kettle.boiled=true;
    return true;
  }
  kettle.temperature=Math.max(roomTemperature,next);
  kettle.heatingJoules=(kettle.heatingJoules??0)+watts*seconds;
  return false;
}

export function kettleAppearance(kettle,power,thumbnail=false){
  const temperature=thumbnail?KETTLE_MODEL.roomTemperature:kettle.temperature??KETTLE_MODEL.roomTemperature;
  const range=KETTLE_MODEL.boilingTemperature-KETTLE_MODEL.roomTemperature;
  const warmth=Math.min(1,Math.max(0,(temperature-KETTLE_MODEL.roomTemperature)/range));
  const steam=Math.min(1,Math.max(0,(temperature-78)/22));
  const heating=!thumbnail&&kettleSwitchOn(kettle)&&power>.01;
  const state=heating?'heating':kettle.boiled?'boiled':!thumbnail&&kettleSwitchOn(kettle)?'waiting':warmth>.01?'cooling':'off';
  return {temperature,warmth,steam,state,heating};
}

const functions=Object.freeze({
  abs:[1,Math.abs],sqrt:[1,Math.sqrt],exp:[1,Math.exp],ln:[1,Math.log],log:[1,Math.log10],
  sin:[1,Math.sin],cos:[1,Math.cos],tan:[1,Math.tan],min:[2,Math.min],max:[2,Math.max]
});
const constants=Object.freeze({pi:Math.PI,e:Math.E});
const identifier=/^[A-Za-z_][A-Za-z_0-9]{0,15}$/;
export const validScaleVariable=name=>typeof name==='string'&&identifier.test(name)&&name!=='x'&&name!=='__proto__'&&!Object.hasOwn(constants,name)&&!Object.hasOwn(functions,name);
export const defaultScale=()=>({expression:'',spacing:'angle',minX:null,maxX:null,showExtrema:true,variables:[]});

// Compile arithmetic into an interpreter tree. Formula text never becomes JavaScript.
export function compileScale(source,names=[]){
  if(typeof source!=='string'||source.length>240)throw new Error('函数最多 240 个字符');
  const expression=source.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');
  const tokens=expression.match(/\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|[+\-*/^(),]|./gu)?.filter(token=>!/^\s+$/u.test(token))??[];
  if(tokens.length>140)throw new Error('函数过于复杂');
  const variables=new Set(['x',...names]);
  let index=0;
  const take=token=>tokens[index]===token&&(index++,true);
  const expect=token=>{if(!take(token))throw new Error(`缺少 ${token}`);};
  function atom(){
    if(take('(')){const value=sum();expect(')');return value;}
    const token=tokens[index++];
    if(token===undefined)throw new Error('函数不完整');
    if(/^(?:\d|\.)/.test(token)&&Number.isFinite(Number(token)))return {kind:'number',value:Number(token)};
    if(Object.hasOwn(constants,token))return {kind:'number',value:constants[token]};
    if(Object.hasOwn(functions,token)){
      expect('(');const [arity,apply]=functions[token],args=[sum()];
      if(arity===2){expect(',');args.push(sum());}
      expect(')');return {kind:'function',apply,args};
    }
    if(variables.has(token))return {kind:'variable',name:token};
    throw new Error(`无法识别 ${token}`);
  }
  function power(){const base=atom();return take('^')?{kind:'^',left:base,right:unary()}:base;}
  function unary(){return take('-')?{kind:'negate',value:unary()}:take('+')?unary():power();}
  function implicitProduct(){
    let value=unary();
    while(tokens[index]==='('||/^[A-Za-z_]/.test(tokens[index]??'')){
      value={kind:'*',left:value,right:unary()};
    }
    return value;
  }
  function product(){
    let value=implicitProduct();
    while(tokens[index]==='*'||tokens[index]==='/')value={kind:tokens[index++],left:value,right:implicitProduct()};
    return value;
  }
  function sum(){
    let value=product();
    while(tokens[index]==='+'||tokens[index]==='-')value={kind:tokens[index++],left:value,right:product()};
    return value;
  }
  const tree=sum();
  if(index!==tokens.length)throw new Error(`缺少运算符或存在多余字符 ${tokens[index]}`);
  function evaluate(node,x,values){
    if(node.kind==='number')return node.value;
    if(node.kind==='variable')return node.name==='x'?x:values[node.name];
    if(node.kind==='negate')return -evaluate(node.value,x,values);
    if(node.kind==='function')return node.apply(...node.args.map(arg=>evaluate(arg,x,values)));
    const left=evaluate(node.left,x,values),right=evaluate(node.right,x,values);
    switch(node.kind){case '+':return left+right;case '-':return left-right;case '*':return left*right;case '/':return left/right;case '^':return left**right;}
  }
  return (x,values={})=>evaluate(tree,x,values);
}

export function formatScaleValue(value,digits=3){
  if(value===Infinity)return '∞';
  if(value===-Infinity)return '−∞';
  if(!Number.isFinite(value))return '—';
  return String(Number(value.toPrecision(digits)));
}

const layouts=new WeakMap();
export function makeDialScale(settings,values,fullScale,x,divisions){
  const key=JSON.stringify([settings.expression,settings.spacing,settings.minX,settings.maxX,settings.showExtrema,fullScale,divisions,
    settings.variables.map(({name})=>[name,values[name]])]);
  let layout=layouts.get(settings);
  if(!layout||layout.key!==key){
    layout={key,...layoutScale(settings,values,fullScale,divisions)};
    layouts.set(settings,layout);
  }
  const within=x>=layout.min&&x<=layout.max,reading=within?layout.at(x):NaN;
  const atExtreme=layout.extremes?.some(point=>point.x===x||
    (Number.isFinite(point.value)&&Math.abs(point.x-x)<=fullScale*1e-9));
  return {ticks:layout.ticks??[],reading:atExtreme?layout.at(x):Number.isFinite(reading)?reading:NaN,fraction:x/fullScale,error:layout.error};
}

function layoutScale(settings,values,fullScale,divisions){
  const min=Math.max(0,settings.minX??0),max=Math.min(fullScale,settings.maxX??fullScale);
  if(!(max>min))return {error:'函数定义域须与表头量程有一段重叠'};
  let evaluate;
  try{evaluate=compileScale(settings.expression,settings.variables.map(variable=>variable.name));}
  catch(error){return {error:error.message};}
  const at=x=>evaluate(x,values);
  const points=settings.spacing==='value'?sampleCurve(at,min,max):null;
  const regular=settings.spacing==='value'?valueTicks(at,points,min,max,divisions):
    Array.from({length:divisions+1},(_,index)=>{
      const x=index===divisions?max:min+(max-min)*index/divisions;
      return {x,value:at(x),index};
    }).filter(point=>Number.isFinite(point.value));
  const extremes=settings.showExtrema===false?[]:outsideExtremes(at,min,max,fullScale,points);
  const ticks=[...regular,...extremes].sort((a,b)=>a.x-b.x).map(tick=>({...tick,fraction:tick.x/fullScale}));
  return {ticks,extremes,min,max,at,error:regular.length?undefined:'定义域内没有可绘制的有限刻度'};
}

function sampleCurve(at,min,max){
  const count=512;
  const samples=Array.from({length:count+1},(_,i)=>{
    const x=i===count?max:min+(max-min)*i/count;
    return {x,value:at(x)};
  });
  const points=[samples[0]];
  for(let i=1;i<count;i++){
    const [left,point,right]=[samples[i-1],samples[i],samples[i+1]];
    if([left,point,right].every(p=>Number.isFinite(p.value))){
      const low=point.value<=left.value&&point.value<=right.value;
      const high=point.value>=left.value&&point.value>=right.value;
      if(low!==high)points.push(refineExtreme(at,left,point,right,high));
      else points.push(point);
    }else points.push(point);
  }
  points.push(samples[count]);
  return points.sort((a,b)=>a.x-b.x);
}

function refineExtreme(at,left,point,right,high){
  let min=left.x,max=right.x,best=point;
  for(let step=0;step<56;step++){
    const a=min+(max-min)/3,b=max-(max-min)/3,ya=at(a),yb=at(b);
    const candidate=high?Math.max(ya,yb):Math.min(ya,yb);
    if(high?candidate>best.value:candidate<best.value)best={x:candidate===ya?a:b,value:candidate};
    if((ya<yb)===high)min=a;
    else max=b;
  }
  return best;
}

function bounds(points){
  let low,high;
  for(const point of points){
    if(Number.isNaN(point.value))continue;
    if(!low||point.value<low.value)low=point;
    if(!high||point.value>high.value)high=point;
  }
  return [low,high];
}

function outsideExtremes(at,min,max,fullScale,points){
  // Search the whole movement range. A singularity can mark an extreme, but never a regular tick.
  const curve=(min===0&&max===fullScale&&points)?points:sampleCurve(at,0,fullScale);
  const [low,high]=bounds([{x:min,value:at(min)},{x:max,value:at(max)},...curve]);
  if(!low||low.value===high.value)return [];
  const tolerance=fullScale*1e-9;
  return [[low,'min'],[high,'max']].filter(([point])=>point.x<min-tolerance||point.x>max+tolerance||!Number.isFinite(point.value))
    .map(([point,extreme])=>({...point,extreme}));
}

function valueTicks(at,points,min,max,divisions){
  const finite=points.filter(point=>Number.isFinite(point.value));
  if(!finite.length)return [];
  // Keep an unbounded endpoint separate from the finite values used for equal steps.
  const interior=(max-min)/20;
  const unbounded=points.filter(point=>Math.abs(point.value)===Infinity);
  const core=unbounded.length?finite.filter(point=>!unbounded.some(gap=>Math.abs(point.x-gap.x)<interior)):finite;
  const [low,high]=bounds(core.length?core:finite);
  if(low.value===high.value)return [{...low,index:0}];
  const result=[];
  for(let index=0;index<=divisions;index++){
    const amount=index/divisions,value=low.value*(1-amount)+high.value*amount;
    for(const [i,left] of points.entries()){
      if(left.value===value&&left.value!==points[i-1]?.value){
        result.push({x:left.x,value,index});
        continue;
      }
      const right=points[i+1];
      if(!right||Number.isNaN(left.value)||Number.isNaN(right.value))continue;
      if(value>Math.min(left.value,right.value)&&value<Math.max(left.value,right.value)){
        const x=invert(at,left,right,value,Math.max(Math.abs(low.value),Math.abs(high.value)));
        if(x!==null)result.push({x,value,index});
      }
    }
  }
  return result;
}

function invert(at,left,right,value,scale){
  const increasing=left.value<right.value;
  let a=left.x,b=right.x;
  for(let step=0;step<48;step++){
    const middle=(a+b)/2,current=at(middle);
    if(Number.isNaN(current))return null;
    if((current<value)===increasing)a=middle;
    else b=middle;
  }
  const x=(a+b)/2;
  return Math.abs(at(x)-value)<=scale*1e-8?x:null;
}

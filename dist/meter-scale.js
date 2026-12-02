const functions=Object.freeze({
  abs:[1,Math.abs],sqrt:[1,Math.sqrt],exp:[1,Math.exp],ln:[1,Math.log],log:[1,Math.log10],
  sin:[1,Math.sin],cos:[1,Math.cos],tan:[1,Math.tan],min:[2,Math.min],max:[2,Math.max]
});
const constants=Object.freeze({pi:Math.PI,e:Math.E});
const identifier=/^[A-Za-z_][A-Za-z_0-9]{0,15}$/;
export const validScaleVariable=name=>typeof name==='string'&&identifier.test(name)&&name!=='x'&&name!=='__proto__'&&!Object.hasOwn(constants,name)&&!Object.hasOwn(functions,name);
export const defaultScale=()=>({expression:'',spacing:'angle',minX:null,maxX:null,variables:[]});

// Compile arithmetic into an interpreter tree. Formula text never becomes JavaScript.
export function compileScale(source,names=[]){
  if(typeof source!=='string'||source.length>240)throw new Error('函数最多 240 个字符');
  const tokens=source.match(/\s+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|[+\-*/^(),]|./gu)?.filter(token=>!/^\s+$/u.test(token))??[];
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
  function product(){
    let value=unary();
    while(tokens[index]==='*'||tokens[index]==='/')value={kind:tokens[index++],left:value,right:unary()};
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

export function formatScaleValue(value){
  if(value===Infinity)return '∞';
  if(value===-Infinity)return '−∞';
  if(!Number.isFinite(value))return '—';
  return String(Number(value.toPrecision(5)));
}

const layouts=new WeakMap();
export function makeDialScale(settings,values,fullScale,x,divisions){
  const key=JSON.stringify([settings.expression,settings.spacing,settings.minX,settings.maxX,fullScale,divisions,settings.variables.map(({name})=>[name,values[name]])]);
  let layout=layouts.get(settings);
  if(!layout||layout.key!==key){
    layout={key,...layoutScale(settings,values,fullScale,divisions)};
    layouts.set(settings,layout);
  }
  if(!layout.ticks)return {error:layout.error};
  return {ticks:layout.ticks,reading:layout.evaluate(x,values),fraction:(x-layout.min)/layout.span,error:layout.error};
}

function layoutScale(settings,values,fullScale,divisions){
  const min=settings.minX??0,max=settings.maxX??fullScale;
  if(!Number.isFinite(min)||!Number.isFinite(max)||!Number.isFinite(max-min)||max<=min)return {error:'最大表头电流须大于最小表头电流'};
  let evaluate;
  try{evaluate=compileScale(settings.expression,settings.variables.map(variable=>variable.name));}
  catch(error){return {error:error.message};}
  const at=input=>evaluate(input,values),span=max-min;
  const ticks=Array.from({length:divisions+1},(_,i)=>({fraction:i/divisions,value:at(min+span*i/divisions)}));
  let error;
  if(settings.spacing==='value'){
    const first=at(min),last=at(max),increasing=last>first;
    let previous=first,monotone=Number.isFinite(first)&&Number.isFinite(last)&&first!==last;
    for(let i=1;i<=128&&monotone;i++){
      const sample=at(min+span*i/128);
      monotone=Number.isFinite(sample)&&(increasing?sample>previous:sample<previous);
      previous=sample;
    }
    if(monotone){
      for(const [i,tick] of ticks.entries()){
        const fraction=i/divisions;
        tick.value=first*(1-fraction)+last*fraction;
        if(i===0||i===divisions)continue;
        let left=0,right=1;
        for(let pass=0;pass<36;pass++){
          const middle=(left+right)/2;
          if((at(min+span*middle)<tick.value)===increasing)left=middle;
          else right=middle;
        }
        tick.fraction=(left+right)/2;
      }
    }else error='数值等分要求函数在刻度范围内有限且单调，当前显示角度等分';
  }else if(ticks.some(tick=>Number.isNaN(tick.value)))error='部分刻度输入超出函数定义域';
  return {ticks,min,span,evaluate,error};
}

/* Planning arithmetic shared by browser and server. No forecast or entitlement guarantee. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SuryaVayuEnergy=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const SPECIAL_STATES=new Set(['uttarakhand','himachal pradesh','jammu and kashmir','ladakh','arunachal pradesh','assam','manipur','meghalaya','mizoram','nagaland','tripura','sikkim','andaman and nicobar islands','lakshadweep']);
 const CATEGORIES=new Set(['home','residential','shop','retail','office','commercial','factory','industrial','farm','agricultural','government']);
 function number(value,name,min=0,max=Infinity){if(value===null||value===''||typeof value==='boolean'||!['number','string'].includes(typeof value))throw new RangeError(name+' must be a finite number');const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new RangeError(name+' is outside the supported range');return n;}
 function subsidyEstimate({capacityKw,category='residential',state='Gujarat'}){
  const kw=number(capacityKw,'Capacity',0.001,10000),c=String(category).trim().toLowerCase();
  if(!CATEGORIES.has(c))throw new RangeError('Unsupported consumer category');
  if(c!=='home'&&c!=='residential')return 0;
  const special=SPECIAL_STATES.has(String(state).trim().toLowerCase());
  return Math.round((Math.min(kw,2)*(special?33000:30000)+Math.min(Math.max(kw-2,0),1)*(special?19800:18000))*100)/100;
 }
 function emi({principal,annualRate,months}){const p=number(principal,'Principal',0,1e10),rate=number(annualRate,'Annual rate',0,100),n=number(months,'Months',1,1200);if(!Number.isInteger(n))throw new RangeError('Months must be a whole number');const r=rate/1200;const payment=r===0?p/n:p*r/(1-Math.pow(1+r,-n));return {payment,total:payment*n,interest:payment*n-p};}
 function solarEstimate({monthlyUnits,roofSqft,importRate,exportRate=0,category='residential',state='Gujarat',panelWatts=550,performanceRatio=.8,sunHours=4.8,selfUseRatio=.75,pricePerKw=62000,batteryCost=0,co2KgPerKwh=null}){
  const units=number(monthlyUnits,'Monthly consumption',0,1e6),roof=number(roofSqft,'Usable roof',0,1e7),tariff=number(importRate,'Import rate',0,1000),exportTariff=number(exportRate,'Export rate',0,1000),watts=number(panelWatts,'Panel watts',1,2000),pr=number(performanceRatio,'Performance ratio',.01,1),sun=number(sunHours,'Sun hours',.01,12),ratio=number(selfUseRatio,'Self-use ratio',0,1),price=number(pricePerKw,'Price',0,1e8),battery=number(batteryCost,'Battery cost',0,1e9);
  const panelKw=watts/1000,yieldPerKw=sun*30*pr,maxPanels=Math.floor((roof/90+1e-10)/panelKw),neededPanels=Math.ceil(units/yieldPerKw/panelKw);
  const panels=Math.min(maxPanels,neededPanels,Math.floor(15/panelKw));const capacityKw=panels*panelKw;
  const generation=capacityKw*yieldPerKw,selfUsed=Math.min(units,generation*ratio),exported=Math.max(0,generation-selfUsed),savings=selfUsed*tariff+exported*exportTariff,grossCost=capacityKw*price+battery;
  const subsidy=capacityKw?subsidyEstimate({capacityKw,category,state}):0,netCost=Math.max(0,grossCost-subsidy);
  const co2Tonnes=co2KgPerKwh===null?null:generation*12*number(co2KgPerKwh,'CO2 factor',0,2)/1000;
  return {panels,capacityKw,generation,annualGeneration:generation*12,selfUsed,exported,savings,grossCost,subsidy,netCost,paybackYears:savings>0?netCost/(savings*12):null,co2Tonnes,roofLimited:maxPanels<neededPanels};
 }
 return {subsidyEstimate,emi,solarEstimate,SPECIAL_STATES};
});

'use strict';
importScripts('match.js?v=center-build1','round.js?v=round8');
self.addEventListener('message',({data})=>{
 try{
  const {token,index,fixture}=data;
  const result=NewIceRound.validate(NewIceRound.simulate(fixture),fixture);
  self.postMessage({token,index,result});
 }catch(error){self.postMessage({token:data?.token,index:data?.index,error:error.message});}
});

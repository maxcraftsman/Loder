'use strict';

const GROUND='GROUND',STAIRS='STAIRS',BASEMENT='BASEMENT',UPPER='UPPER',ATTIC='ATTIC';
const GROUND_ENTRY=Object.freeze({x:29,z:7}),BASEMENT_ENTRY=Object.freeze({x:109,z:7});
const STAIR_LENGTH=5,STAIR_HALF_WIDTH=.92;
const STAIR_LINKS=Object.freeze({
 basement:Object.freeze({id:'basement',from:GROUND,to:BASEMENT,entryFrom:GROUND_ENTRY,entryTo:BASEMENT_ENTRY,heightFrom:0,heightTo:-2.6,centerZ:7}),
 upper:Object.freeze({id:'upper',from:GROUND,to:UPPER,entryFrom:Object.freeze({x:29,z:22}),entryTo:Object.freeze({x:224,z:22}),heightFrom:0,heightTo:3.2,centerZ:22}),
 attic:Object.freeze({id:'attic',from:UPPER,to:ATTIC,entryFrom:Object.freeze({x:229,z:12.8}),entryTo:Object.freeze({x:324,z:12.8}),heightFrom:3.2,heightTo:6.4,centerZ:12.8})
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function floorForX(x){if(x>=300&&x<400)return ATTIC;if(x>=200&&x<300)return UPPER;if(x>=100&&x<200)return BASEMENT;return GROUND}
function locationFor(entity){if(entity.location===STAIRS)return STAIRS;return floorForX(entity.x)}
function stairZ(entity,z=entity.stairsZ??entity.z,link=STAIR_LINKS[entity.stairsLinkId]||STAIR_LINKS.basement){
 const radius=Number.isFinite(entity.colliderRadius)?entity.colliderRadius:.32;
 const span=Math.max(0,STAIR_HALF_WIDTH-radius);
 return clamp(Number.isFinite(z)?z:link.centerZ,link.centerZ-span,link.centerZ+span);
}
function beginTransition(entity,direction=1,linkId='basement'){
 if(locationFor(entity)===STAIRS)return false;
 const link=STAIR_LINKS[linkId]||STAIR_LINKS.basement,from=locationFor(entity),forward=from===link.from;
 if(!forward&&from!==link.to)return false;
 const entry=forward?link.entryFrom:link.entryTo;
 entity.location=STAIRS;entity.stairsFrom=from;entity.stairsTo=forward?link.to:link.from;entity.stairsLinkId=link.id;
 entity.stairsProgress=forward?0:1;entity.stairsZ=stairZ(entity,entity.z,link);entity.x=entry.x;entity.z=entity.stairsZ;
 entity.stairsStartX=link.entryFrom.x;entity.stairsEndX=link.entryTo.x;entity.stairsStartY=link.heightFrom;entity.stairsEndY=link.heightTo;
 return true;
}
function advanceTransition(entity,direction,speed,dt,lateral=0){
 if(locationFor(entity)!==STAIRS)return false;
 const link=STAIR_LINKS[entity.stairsLinkId]||STAIR_LINKS.basement,travel=Math.max(0,speed*dt),along=clamp(direction,-1,1);
 entity.stairsZ=stairZ(entity,(entity.stairsZ??entity.z)+clamp(lateral,-1,1)*travel,link);entity.z=entity.stairsZ;
 if(!along)return false;
 entity.stairsProgress=clamp(entity.stairsProgress+along*travel/STAIR_LENGTH,0,1);
 if(entity.stairsProgress===0||entity.stairsProgress===1){
  const upper=entity.stairsProgress===1,destination=upper?link.to:link.from,entry=upper?link.entryTo:link.entryFrom;
  entity.location=destination;entity.x=entry.x;entity.z=entity.stairsZ;
  entity.stairsProgress=null;entity.stairsZ=null;entity.stairsFrom=null;entity.stairsTo=null;entity.stairsLinkId=null;
  entity.stairsStartX=null;entity.stairsEndX=null;entity.stairsStartY=null;entity.stairsEndY=null;entity.transitionCooldown=.25;
  return true;
 }
 return false;
}
function publicLocation(entity){
 const location=locationFor(entity);
 if(location!==STAIRS)return {location};
 const link=STAIR_LINKS[entity.stairsLinkId]||STAIR_LINKS.basement;
 return {location,stairsProgress:entity.stairsProgress,stairsZ:entity.stairsZ,stairsFrom:entity.stairsFrom,stairsTo:entity.stairsTo,stairsLinkId:link.id,stairsStartX:link.entryFrom.x,stairsEndX:link.entryTo.x,stairsStartY:link.heightFrom,stairsEndY:link.heightTo};
}
function nextStairLink(from,to){
 const order=[BASEMENT,GROUND,UPPER,ATTIC],a=order.indexOf(from),b=order.indexOf(to);
 if(a<0||b<0||a===b)return null;
 const next=order[a+Math.sign(b-a)];
 return Object.values(STAIR_LINKS).find(link=>link.from===from&&link.to===next||link.to===from&&link.from===next)||null;
}
module.exports={GROUND,STAIRS,BASEMENT,UPPER,ATTIC,GROUND_ENTRY,BASEMENT_ENTRY,STAIR_LENGTH,STAIR_HALF_WIDTH,STAIR_LINKS,floorForX,locationFor,beginTransition,advanceTransition,publicLocation,nextStairLink};

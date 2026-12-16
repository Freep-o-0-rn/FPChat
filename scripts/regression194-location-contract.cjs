'use strict';
const c=require('../public/location-contract194.js');
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a);}
function reject(fn,code){try{fn()}catch(e){if(e.code===code)return;throw e}throw Error("expected "+code)}
const point={iv:'A'.repeat(16),ciphertext:'A'.repeat(24)},point2={iv:'B'.repeat(16),ciphertext:'B'.repeat(24)};
function live(){return c.create({type:"live_location",minutes:1,authorId:1,point},1000)}
const tests=[
["duration limits",()=>{for(const n of [1,15,30,60,360,1440])if(c.duration(n)!==n)throw Error("duration");for(const n of [0,1441,1.5,"60",NaN])reject(()=>c.duration(n),"LOCATION_DURATION_INVALID")}],
["coordinates and boundaries",()=>{c.position({latitude:-90,longitude:180,accuracy:0});for(const p of [{latitude:91,longitude:0,accuracy:1},{latitude:0,longitude:-181,accuracy:1},{latitude:0,longitude:0,accuracy:-1},{latitude:"0",longitude:0,accuracy:1}])reject(()=>c.position(p),"LOCATION_POSITION_INVALID")}],
["encrypted payload only",()=>{reject(()=>c.encryptedPoint({latitude:0,longitude:0}),"LOCATION_ENVELOPE_INVALID");reject(()=>c.encryptedPoint({iv:"x",ciphertext:"A".repeat(24)}),"LOCATION_ENVELOPE_INVALID");const p=c.encryptedPoint({...point,latitude:1});eq(Object.keys(p).sort().join(","),"ciphertext,iv")}],
["static is immutable",()=>{const s=c.create({type:"location",authorId:1,point},1000);eq(c.status(s,99999),"static");eq(s.expiresAt,null);reject(()=>c.mutate(s,{op:"stop",revision:0},1,1001),"LOCATION_STATIC")}],
["live expiration boundary",()=>{const s=live();eq(s.expiresAt,61000);eq(c.status(s,60999),"active");eq(c.status(s,61000),"expired");reject(()=>c.mutate(s,{op:"update",revision:0,point:point2},1,61000),"LOCATION_INACTIVE")}],
["author only",()=>{for(const op of ["stop","update","extend"])reject(()=>c.mutate(live(),{op,revision:0,point:point2,minutes:2},2,2000),"LOCATION_FORBIDDEN")}],
["revision and fresh IV",()=>{const s=live();reject(()=>c.mutate(s,{op:"update",revision:1,point:point2},1,2000),"LOCATION_REVISION_CONFLICT");reject(()=>c.mutate(s,{op:"update",revision:0,point},1,2000),"LOCATION_IV_REUSE");const n=c.mutate(s,{op:"update",revision:0,point:point2},1,2000);eq(n.revision,1);eq(n.updatedAt,2000);eq(n.point.iv,point2.iv);eq(s.point.iv,point.iv);reject(()=>c.mutate(n,{op:"update",revision:1,point},1,1500),"LOCATION_TIME_INVALID")}],
["stop and idempotency",()=>{const n=c.mutate(live(),{op:"stop",revision:0},1,2000);eq(c.status(n,2001),"stopped");eq(c.mutate(n,{op:"stop",revision:0},1,2001),n);reject(()=>c.mutate(n,{op:"update",revision:1,point:point2},1,2001),"LOCATION_INACTIVE")}],
["extension never revives or shortens",()=>{const s=live();const n=c.mutate(s,{op:"extend",revision:0,minutes:2},1,2000);eq(n.expiresAt,122000);reject(()=>c.mutate(n,{op:"extend",revision:1,minutes:1},1,3000),"LOCATION_EXTENSION_INVALID");reject(()=>c.mutate(s,{op:"extend",revision:0,minutes:2},1,61000),"LOCATION_INACTIVE")}]
];
for(const [name,test] of tests){test();console.log('PASS '+name);}

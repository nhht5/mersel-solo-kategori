/* Firebase-compatible local adapter for MERSEL LAN testing. */
(function(){
 const listeners=new Map(); let socket=null, uid=null, revision=0;
 function connect(){ if(!socket) socket=io(); return socket; }
 function emitAck(event,payload){return new Promise((resolve,reject)=>{connect().timeout(8000).emit(event,payload,(err,result)=>err?reject(new Error('Server LAN tidak merespons.')):resolve(result));});}
 function pathJoin(a,b){return [a,b].filter(Boolean).join('/').replace(/^\/+|\/+$/g,'');}
 function snap(value){return {val:()=>value==null?null:JSON.parse(JSON.stringify(value)),exists:()=>value!=null};}
 function Ref(path){this.path=path||'';}
 Ref.prototype.child=function(p){return new Ref(pathJoin(this.path,p));};
 Ref.prototype.once=async function(){const r=await emitAck('db:read',this.path);revision=r.revision;return snap(r.value);};
 Ref.prototype.set=function(v){return emitAck('db:write',{path:this.path,value:v});};
 Ref.prototype.update=function(v){return emitAck('db:update',{path:this.path,values:v});};
 Ref.prototype.remove=function(){return this.set(null);};
 Ref.prototype.on=function(event,fn){if(event!=='value')return;const key=this.path;const wrapped=async()=>{try{const s=await this.once();fn(s);}catch(e){console.error(e);}};if(!listeners.has(key))listeners.set(key,new Set());listeners.get(key).add(fn);wrapped();};
 Ref.prototype.off=function(event,fn){const set=listeners.get(this.path);if(set){if(fn)set.delete(fn);else set.clear();}};
 Ref.prototype.transaction=async function(updateFn){for(let i=0;i<12;i++){const current=await this.once();const next=updateFn(current.val());if(next===undefined)return {committed:false,snapshot:current};const r=await emitAck('db:tx',{path:this.path,value:next,expected:revision});revision=r.revision;if(r.committed)return {committed:true,snapshot:snap(r.value)};}throw new Error('Server sedang sibuk. Silakan coba lagi.');};
 connect().on('db:change',async info=>{revision=info.revision;for(const [p,set] of listeners){if(info.path===p||info.path.startsWith(p+'/')||p.startsWith(info.path+'/')){const s=await emitAck('db:read',p);for(const fn of [...set])fn(snap(s.value));}}});
 window.firebase={apps:[],initializeApp:function(){this.apps.push({});},auth:function(){const a={signInAnonymously:async function(){uid='LAN-'+Math.random().toString(36).slice(2)+Date.now().toString(36);return {user:{uid}};}};Object.defineProperty(a,'currentUser',{get:()=>uid?{uid}:null});return a;},database:function(){return {ref:function(p){return new Ref(p);}};}};
})();

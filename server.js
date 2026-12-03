const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const app = express();
app.use(express.json({limit:'2mb'}));
const SOLO_LB_FILE=path.join(__dirname,'solo-leaderboard.json');
function readSoloLb(){try{return JSON.parse(fs.readFileSync(SOLO_LB_FILE,'utf8'));}catch(e){return {players:{},questions:[]};}}
function writeSoloLb(data){fs.writeFileSync(SOLO_LB_FILE,JSON.stringify(data,null,2));}
const server = http.createServer(app);
const io = new Server(server);
const db = {};
let revision = 0;
function parts(p){ return String(p||'').split('/').filter(Boolean); }
function get(p){ return parts(p).reduce((v,k)=>v==null?undefined:v[k],db); }
function set(p,val){ const a=parts(p); if(!a.length) return; let o=db; for(let i=0;i<a.length-1;i++) o=o[a[i]]||(o[a[i]]={}); if(val===null) delete o[a[a.length-1]]; else o[a[a.length-1]]=val; }
function emitChange(p){ revision++; io.emit('db:change',{path:p,revision}); }
io.on('connection', socket=>{
 socket.on('db:read',(p,cb)=>cb({value:get(p)??null,revision}));
 socket.on('db:write',({path:p,value},cb)=>{set(p,value);emitChange(p);cb&&cb({ok:true,revision});});
 socket.on('db:update',({path:p,values},cb)=>{const base=get(p)||{};Object.assign(base,values);set(p,base);emitChange(p);cb&&cb({ok:true,revision});});
 socket.on('db:tx',({path:p,value,expected},cb)=>{if(expected!==revision){cb({committed:false,value:get(p)??null,revision});return;}set(p,value);emitChange(p);cb({committed:true,value:get(p)??null,revision});});
});
app.use(express.static(__dirname));
app.get('/api/solo-leaderboard',(req,res)=>res.json(readSoloLb()));
app.post('/api/solo-leaderboard',(req,res)=>{const incoming=req.body;if(!incoming||typeof incoming!=='object'||!incoming.players){return res.status(400).json({ok:false});}const current=readSoloLb(),players=current.players||{};Object.keys(incoming.players).forEach(k=>{const n=incoming.players[k],o=players[k];if(!o)players[k]=n;else{ o.name=n.name||o.name;o.plays=Math.max(o.plays||0,n.plays||0);o.xp=Math.max(o.xp||0,n.xp||0);if(n.bestFullMs!=null&&(o.bestFullMs==null||n.bestFullMs<o.bestFullMs))o.bestFullMs=n.bestFullMs;}});const qs=current.questions||[];(incoming.questions||[]).forEach((q,i)=>{if(q&&q.ms!=null&&(!qs[i]||q.ms<qs[i].ms))qs[i]=q;});writeSoloLb({players,questions:qs});res.json({ok:true});});
app.get('/health',(req,res)=>res.json({ok:true,mode:'MERSEL LAN'}));
const PORT=Number(process.env.PORT)||8080;
server.listen(PORT,'0.0.0.0',()=>console.log(`MERSEL LAN aktif: http://localhost:${PORT}`));

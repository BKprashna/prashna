'use strict';
// Audio/video calls and screen sharing: direct encrypted WebRTC between up to 6 people.
window.Calls=(()=>{
let C=null,H;const MAX=6,peers=()=>[...C.peers.values()];
const sig=(to,p)=>H.rpc('signal',{c:C.chat,p_to:to,p:{call:C.id,...p}}).catch(()=>{});
const gone=new Set();const waiting=()=>C.people.filter(x=>!C.known.has(x.id)&&!C.no.has(x.id)&&!C.peers.has(x.id)),unring=()=>{if(C?.mine&&C.again){clearInterval(C.again);C.again=0;waiting().forEach(x=>sig(x.id,{k:'cancel'}))}};
const all=p=>Promise.all(C.people.map(x=>sig(x.id,p)));
const state=()=>({k:'state',video:!!C.cam,screen:!!C.scr});
const view=back=>({facingMode:back?'environment':'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}});
// clear voice first, then as sharp a picture as the internet allows (less per person in group calls)
const hd=d=>({type:d.type,sdp:d.sdp.replace(/a=rtpmap:(\d+) opus\/48000[^\r\n]*/i,(l,n)=>{hd.n=n;return l}).replace(/a=fmtp:(\d+) ([^\r\n]*)/g,(l,n,v)=>n===hd.n?`a=fmtp:${n} ${v.split(';').filter(x=>!/maxaveragebitrate|useinbandfec/.test(x)).join(';')};useinbandfec=1;maxaveragebitrate=48000`:l)});
// VP8 first: with other formats some phones show green blocks when the network loses data
const vp8=t=>{try{const l=RTCRtpReceiver.getCapabilities('video').codecs,f=c=>/vp8/i.test(c.mimeType);t.setCodecPreferences([...l.filter(f),...l.filter(c=>!f(c))])}catch{}};
function tune(){if(!C)return;const n=C.peers.size;peers().forEach(async p=>{for(const s of p.pc.getSenders()){if(!s.track)continue;const v=s.track.kind==='video';if(v)try{s.track.contentHint=C.scr?'detail':'motion'}catch{}
 try{const q=s.getParameters();if(!q.encodings?.length)continue;q.encodings[0].maxBitrate=v?(n<2?2500000:n<3?900000:500000):48000;q.encodings[0].networkPriority=q.encodings[0].priority=v?'low':'high';await s.setParameters(q)}catch{}}})}
// how good the line is (path, delay, loss): no call content, only to find out why a call is poor
async function line(p){try{const s=await p.pc.getStats(),o={k:'net'};for(const v of s.values()){if(v.type==='candidate-pair'&&v.nominated&&v.state==='succeeded'){o.path=s.get(v.localCandidateId)?.candidateType+'-'+s.get(v.remoteCandidateId)?.candidateType;o.ms=Math.round((v.currentRoundTripTime||0)*1000);o.kbps=Math.round((v.availableOutgoingBitrate||0)/1000)}
 if(v.type==='inbound-rtp'){o[v.kind]=[v.packetsReceived,v.packetsLost,v.frameHeight||0,Math.round(v.framesPerSecond||0)]}}if(C)sig(p.id,o)}catch{}}
// someone who opens another app may lose the line (iPhone stops web apps there): hold the call, tell the other side, and reconnect on return
addEventListener('visibilitychange',async()=>{const me=C;if(!me?.joined||!me.mic)return;const out=document.visibilityState==='hidden';peers().forEach(p=>sig(p.id,{k:'away',v:out}));if(out)return;
 for(const k of['mic','cam'])if(me[k]?.readyState==='ended')try{const s=await navigator.mediaDevices.getUserMedia(k==='mic'?{audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}}:{video:view(me.back)});if(C!==me)return s.getTracks().forEach(t=>t.stop());const o=me[k],t=s.getTracks()[0];t.enabled=o.enabled;me[k]=t;if(k==='cam')me.camS=s;for(const p of peers())for(const x of p.pc.getSenders())if(x.track===o)x.replaceTrack(t).catch(()=>{})}catch{}
 for(const p of peers())if(p.pc.connectionState!=='connected'&&me.t0){if(H.me<p.id)offer(p,true);else sig(p.id,{k:'again'})}H.draw()});
async function media(video){
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Calls need a secure (https) address and a modern browser.');
 try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:video?view():false})}
 catch(e){throw Error(e.name==='NotAllowedError'?'Allow the microphone'+(video?' and camera':'')+' in your browser, then try again.':'No microphone'+(video?' or camera':'')+' was found.')}}
const base=(id,chat,people,video)=>({id,chat,people,video,peers:new Map(),known:new Set(),no:new Set(),cand:{},t0:0});
function setLocal(s){C.mic=s.getAudioTracks()[0];C.cam=s.getVideoTracks()[0]||null;C.camS=C.cam?new MediaStream([C.cam]):null}
const vtrack=()=>C.scr||C.cam||null;
function peer(id){
 let p=C.peers.get(id);if(p)return p;const pc=new RTCPeerConnection({iceServers:H.ice});
 p={id,pc,stream:new MediaStream(),video:false,screen:false,q:[]};C.peers.set(id,p);
 pc.onicecandidate=e=>e.candidate&&C&&sig(id,{k:'ice',c:e.candidate.toJSON()});
 pc.ontrack=e=>{p.stream.addTrack(e.track);H.draw()};
 pc.onconnectionstatechange=()=>{if(!C)return;const s=pc.connectionState;if(s==='connected'){clearTimeout(p.dead);C.t0||=Date.now();sig(id,state());tune();[8000,45000].forEach(t=>setTimeout(()=>C?.peers.get(id)===p&&line(p),t))}
  if(s==='disconnected'||s==='failed'){clearTimeout(p.dead);p.dead=setTimeout(()=>drop(id),C.t0?60000:s==='failed'?4000:15000);if(s==='failed'&&H.me<id)offer(p,true)}H.draw()};
 return p}
async function offer(p,restart){try{await p.pc.setLocalDescription(await p.pc.createOffer({iceRestart:!!restart}));sig(p.id,{k:'sdp',d:p.pc.localDescription.toJSON()})}catch{}}
// whoever has the smaller id makes the offer, so two people never offer at once
function meet(id){if(C.peers.size>=MAX-1&&!C.peers.has(id))return;C.known.add(id);clearTimeout(C.ring);if(C.peers.has(id)||H.me>id)return;
 const p=peer(id);p.pc.addTransceiver(C.mic,{direction:'sendrecv'});const v=p.pc.addTransceiver('video',{direction:'sendrecv'});vp8(v);if(vtrack())v.sender.replaceTrack(vtrack());offer(p)}
function drop(id){if(!C)return;const p=C.peers.get(id);if(p){clearTimeout(p.dead);p.pc.close();C.peers.delete(id)}C.known.delete(id);if(!C.peers.size&&!C.known.size&&C.joined)finish(C.t0?'ended':'noconn');else H.draw()}
function finish(why,quiet){if(!C)return;const c=C;gone.add(c.id);clearTimeout(c.ring);clearInterval(c.again);clearInterval(c.tone);peers().forEach(p=>{clearTimeout(p.dead);p.pc.close()});[c.mic,c.cam,c.scr].forEach(t=>t?.stop());C=null;
 if(c.mine)H.log(c.chat,{video:c.video,secs:c.t0?Math.max(1,Math.round((Date.now()-c.t0)/1000)):0});H.draw();if(!quiet&&why)H.toast({declined:'Call declined',busy:'No answer. Try again.',missed:'No answer',noconn:'The call could not connect. Check the internet on both phones.',ended:'Call ended',missedIn:'Missed call'}[why]||why)}
return{
 init(h){H=h},get cur(){return C},
 async start(chat,people,video){if(C)return H.toast('You are already on a call.');if(!people.length)return;if(people.length>MAX-1)return H.toast('Group calls work with up to 6 people.');
  C=base(crypto.randomUUID(),chat,people,video);C.mine=C.joined=true;H.draw();const me=C;let s;
  try{s=await media(video)}catch(e){if(C===me&&!me.mine)all({k:'decline'});C=null;H.draw();return H.toast(e.message)}
  if(C!==me)return s.getTracks().forEach(t=>t.stop());setLocal(s);H.draw();
  if(!me.mine){all({k:'join'});return}all({k:'ring',video});C.ring=setTimeout(()=>{if(C===me){unring();finish('missed')}},40000);
  // keep ringing, so someone who opens Prashna from the alert still gets the call
  let n=0;C.again=setInterval(()=>{if(C!==me)return clearInterval(me.again);if(++n>9)return unring();waiting().forEach(x=>sig(x.id,{k:'ring',video,again:1}))},4000)},
 async accept(){const me=C;if(!me||me.joined)return;me.joined=true;clearTimeout(me.ring);H.draw();let s;try{s=await media(me.video)}catch(e){H.toast(e.message);all({k:'decline'});return finish('',1)}
  if(C!==me)return s.getTracks().forEach(t=>t.stop());setLocal(s);H.draw();all({k:'join'});me.ring=setTimeout(()=>{if(C===me&&!me.peers.size&&!me.known.size)finish('ended')},15000)},
 hang(){if(!C)return;const w=C.mine&&C.again;unring();if(!w||C.known.size)all({k:C.joined?(C.mine&&!C.known.size?'cancel':'leave'):'decline'});finish('',1)},
 mute(){if(C?.mic){C.mic.enabled=!C.mic.enabled;H.draw()}},
 async camera(){const me=C;if(!me)return;if(me.cam){me.cam.stop();me.cam=me.camS=null}else{try{const s=await navigator.mediaDevices.getUserMedia({video:view(C.back=false)});if(C!==me)return s.getTracks().forEach(t=>t.stop());me.cam=s.getVideoTracks()[0];me.camS=s}catch{return H.toast('Allow the camera in your browser, then try again.')}}this.sync()},
 async flip(){const me=C;if(!me?.cam)return;me.back=!me.back;me.cam.stop();try{const s=await navigator.mediaDevices.getUserMedia({video:view(me.back)});if(C!==me)return s.getTracks().forEach(t=>t.stop());me.cam=s.getVideoTracks()[0];me.camS=s}catch{me.cam=me.camS=null}this.sync()},
 get mirror(){if(!C?.cam||C.scr)return false;const f=C.cam.getSettings?.().facingMode;return f?f!=='environment':!C.back},
 canShare:()=>!!navigator.mediaDevices?.getDisplayMedia,
 async share(){const me=C;if(!me)return;if(me.scr){me.scr.stop();me.scr=null}else{try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});if(C!==me)return s.getTracks().forEach(t=>t.stop());me.scr=s.getVideoTracks()[0];me.scr.onended=()=>{if(C===me&&me.scr){me.scr=null;this.sync()}}}catch{return}}this.sync()},
 sync(){peers().forEach(p=>{const t=p.pc.getTransceivers().find(t=>t.receiver.track.kind==='video');t?.sender.replaceTrack(vtrack()).then(tune).catch(()=>{});sig(p.id,state())});H.draw()},
 async on(e){const p=e.p,from=e.from;if(!p||typeof p.call!=='string')return;
  if(p.k==='ring'){if(gone.has(p.call))return;if(C){if(C.id===p.call||p.again)return;
   // both called each other at once: join them in one call (the one from the smaller id). Otherwise the caller just hears ringing and is never told about this call.
   if(C.mine&&!C.known.size&&C.chat===e.chat&&C.people.length===1){if(H.me<from)return;const me=C;clearTimeout(me.ring);clearInterval(me.again);me.again=0;gone.add(me.id);me.id=p.call;me.mine=false;me.by=from;me.from=e.name;me.no.clear();me.ring=setTimeout(()=>{if(C===me&&!me.peers.size&&!me.known.size)finish('ended')},20000);if(me.mic)all({k:'join'});return H.draw()}else H.toast((e.name||'Someone')+' is calling you');return}
   const people=await H.people(e.chat);if(C||!people.length||gone.has(p.call))return;C=base(p.call,e.chat,people,!!p.video);C.from=e.name;C.by=from;const me=C;C.ring=setTimeout(()=>{if(C===me)finish('missedIn')},42000);H.ring(e);return H.draw()}
  if(p.k==='cancel'&&C?.id!==p.call)gone.add(p.call);
  if(!C||C.id!==p.call||C.chat!==e.chat)return;
  if(p.k==='decline'||p.k==='busy')C.no.add(from);
  if(p.k==='join'&&C.joined&&C.mic){sig(from,{k:'here'});meet(from)}
  else if(p.k==='here'&&C.joined&&C.mic)meet(from);
  else if(p.k==='leave'){if(!C.joined&&from===C.by)finish('missedIn');else drop(from)}
  else if(p.k==='cancel'&&!C.joined)finish('missedIn');
  else if((p.k==='decline'||p.k==='busy')&&C.mine&&C.people.length===1&&!C.known.size)finish(p.k==='busy'?'busy':'declined');
  else if(p.k==='away'){const x=C.peers.get(from);if(x){x.away=!!p.v;H.draw()}}
  else if(p.k==='again'){const x=C.peers.get(from);if(x&&H.me<from)offer(x,true)}
  else if(p.k==='state'){const x=C.peers.get(from);if(x){x.video=!!p.video;x.screen=!!p.screen;H.draw()}}
  else if(p.k==='sdp'&&C.joined&&C.mic){if(p.d.type==='offer'&&H.me<from)return;const x=peer(from),me=C;C.known.add(from);clearTimeout(C.ring);
   try{await x.pc.setRemoteDescription(hd(p.d));if(p.d.type==='offer'){for(const t of x.pc.getTransceivers()){t.direction='sendrecv';if(t.receiver.track.kind==='video')vp8(t);await t.sender.replaceTrack(t.receiver.track.kind==='audio'?me.mic:vtrack())}
     await x.pc.setLocalDescription(await x.pc.createAnswer());sig(from,{k:'sdp',d:x.pc.localDescription.toJSON()})}
    for(const c of x.q.splice(0).concat(me.cand[from]||[]))await x.pc.addIceCandidate(c).catch(()=>{});delete me.cand[from]}catch(err){console.warn('call',err)}}
  else if(p.k==='ice'){const x=C.peers.get(from);if(!x)(C.cand[from]||=[]).push(p.c);else if(!x.pc.remoteDescription)x.q.push(p.c);else x.pc.addIceCandidate(p.c).catch(()=>{})}}
}})();

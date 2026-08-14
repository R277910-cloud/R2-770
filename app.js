/* R2 ULTIMATE APP ENGINE */
const $ = (s,root=document) => root.querySelector(s);
const $$ = (s,root=document) => [...root.querySelectorAll(s)];
const DATA = window.R2_DATA;
const POSITIONS = ["GK","LB","CB1","CB2","RB","CM1","CM2","CAM","RW","LW","ST"];
const FIVE_POSITIONS = ["GK","DEF","CM","WING","ST"];
const POS_LABEL = {GK:"حارس",LB:"ظهير أيسر",CB1:"قلب دفاع 1",CB2:"قلب دفاع 2",RB:"ظهير أيمن",CM1:"وسط 1",CM2:"وسط 2",CAM:"وسط مهاجم",RW:"جناح أيمن",LW:"جناح أيسر",ST:"مهاجم"};
const DIFFICULTIES = ["مبتدئ","هاوي","نصف محترف","محترف","عالمي","أسطوري"];
let state = {
  mode:null, p1:"اللاعب 1", p2:"اللاعب 2", budget:2000,
  teamA:[],teamB:[],used:new Set(),round:0, auctionCandidates:[],
  deal:null,captains:{A:null,B:null},result:null,
  sound:true,difficulty:"محترف",online:null
};

const store = {
  get(k,f){try{return JSON.parse(localStorage.getItem(k)) ?? f}catch{return f}},
  set(k,v){localStorage.setItem(k,JSON.stringify(v))}
};

function esc(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(msg,type="info"){if(window.R2Sound){type==="success"?R2Sound.success():type==="error"?R2Sound.error():R2Sound.message()}const el=document.createElement("div");el.className="toast "+type;el.textContent=msg;$("#toastLayer").appendChild(el);setTimeout(()=>el.remove(),2800)}
function scrollToId(id){document.getElementById(id)?.scrollIntoView({behavior:"smooth"})}
function openModal(html){if(window.R2Sound)R2Sound.open();$("#modalBody").innerHTML=html;$("#modal").classList.add("open")}
function closeModal(){if(window.R2Sound)R2Sound.close();$("#modal").classList.remove("open")}
function modalBackdrop(e){if(e.target.id==="modal")closeModal()}
function names(){return [$("#player1Name")?.value?.trim()||"اللاعب 1",$("#player2Name")?.value?.trim()||"اللاعب 2"]}

function allPlayers(){
  return Object.entries(DATA.players).flatMap(([pos,list])=>list.map(([name,ov])=>({name,ov,pos})));
}
function candidatesFor(pos,used=state.used){
  const key=pos.replace(/[12]$/,"");
  return (DATA.players[key]||[]).filter(p=>!used.has(p[0])).map(p=>({name:p[0],ov:p[1],pos:key}));
}
function pickUnique(list,count){
  const copy=[...list]; const out=[];
  while(copy.length && out.length<count)out.push(copy.splice(Math.floor(Math.random()*copy.length),1)[0]);
  return out;
}
function resetGame(mode){
  const [a,b]=names();
  state={...state,mode,p1:a,p2:b,teamA:[],teamB:[],used:new Set(),round:0,auctionCandidates:[],deal:null,captains:{A:null,B:null},result:null};
}
function startGame(mode){
  resetGame(mode);
  if(mode==="same"||mode==="bot") return openGameChooser(mode);
  if(mode==="pro") return startProAuction();
  if(mode==="five") return startFiveAuction();
  if(mode==="deal") return startDeal();
}
function openGameChooser(mode){
  const title=mode==="bot"?"🤖 مباراة ضد الروبوت":"🎮 لاعبين على جهاز واحد";
  openModal(`<h2 class="modal-title">${title}</h2><p class="modal-sub">اختار اللعبة التي تريدون لعبها بهذه الطريقة.</p>
  <div class="game-grid" style="margin-top:20px">
    <button class="game-card game-auction" onclick="closeModal();startGame('pro')"><div class="game-icon">🔨</div><h3>المزاد برو ماكس</h3><p>11 لاعب كاملين.</p></button>
    <button class="game-card game-five" onclick="closeModal();startGame('five')"><div class="game-icon">🏟️</div><h3>الملعب الخماسي</h3><p>5 لاعبين.</p></button>
    <button class="game-card game-deal" onclick="closeModal();startGame('deal')"><div class="game-icon">📦</div><h3>DEAL OR NO DEAL</h3><p>4 بوكسات لكل مركز ولكل لاعب.</p></button>
  </div>`);
}

/* ===== PRO MAX AUCTION — 11 PLAYERS ===== */
function startProAuction(){
  state.budget=2000;
  state.round=0;
  state.teamA=[];
  state.teamB=[];
  state.used=new Set();
  bids={A:0,B:0,confirmed:{A:false,B:false}};
  renderAuctionRound();
}
function renderAuctionRound(){
  const pos=POSITIONS[state.round];
  const key=pos.replace(/[12]$/,"");
  const pool=candidatesFor(pos);
  if(pool.length<1){toast("لا يوجد لاعب متاح لهذا المركز","error");return}
  state.auctionCandidates=pickUnique(pool,Math.min(3,pool.length));
  const main=state.auctionCandidates[0];
  const n1=state.p1,n2=state.p2;
  const dots=POSITIONS.map((_,i)=>`<span class="round-dot ${i<state.round?"done":i===state.round?"current":""}"></span>`).join("");
  openModal(`<div class="game-head"><div><div class="section-kicker">PRO MAX AUCTION</div><h2 class="modal-title">الجولة ${state.round+1} من 11 — ${POS_LABEL[pos]}</h2><p class="modal-sub">كل لاعب يزايد على نفس الكارت. الفائز يحصل عليه، واللاعب لا يمكن أن يتكرر.</p></div><div class="budget-box">ميزانية كل لاعب: ${state.budget} مليون</div></div>
  <div class="round-progress">${dots}</div>
  <div class="auction-round">
    ${bidPanel(n1,"A")}
    ${playerCard(main)}
    ${bidPanel(n2,"B")}
  </div>
  <div style="margin-top:16px;text-align:center">
    <button class="action-btn" onclick="showCandidates('${pos}')">تغيير اللاعب المعروض</button>
  </div>`);
}
function bidPanel(name,team){
  const step=state.budget>=1000?100:50;
  return `<div class="bid-panel"><h4>${esc(name)}</h4><div class="money" id="bid${team}">0 مليون</div><div class="bid-controls">
    <button onclick="setBid('${team}',0)">تمرير</button><button onclick="setBid('${team}',${step})">+${step}م</button><button onclick="setBid('${team}',${step*2})">+${step*2}م</button>
  </div><button class="card-btn ${team==="A"?"gold-btn":"blue-btn"}" style="margin-top:9px" onclick="confirmBid('${team}')">تأكيد المزايدة</button></div>`;
}
let bids={A:0,B:0,confirmed:{A:false,B:false}};
function setBid(team,amount){bids[team]=(bids[team]||0)+amount;if(bids[team]>state.budget)bids[team]=state.budget;$("#bid"+team).textContent=bids[team]+" مليون"}
function confirmBid(team){
  bids.confirmed[team]=true;
  toast(`تم تثبيت مزايدة ${team==="A"?state.p1:state.p2}`);
  if(bids.confirmed.A&&bids.confirmed.B)resolveAuction();
}
function showCandidates(pos){
  openModal(`<h2 class="modal-title">اختار الكارت المعروض</h2><p class="modal-sub">${POS_LABEL[pos]}</p><div class="five-board">${state.auctionCandidates.map((p,i)=>`<button class="slot-card" onclick="chooseAuctionCandidate(${i},'${pos}')"><div class="slot-pos">${p.pos}</div><div class="slot-player">🃏<br>${esc(p.name)}</div><div class="ov">${p.ov}</div></button>`).join("")}</div>`);
}
function chooseAuctionCandidate(i,pos){state.auctionCandidates=[state.auctionCandidates[i]];bids={A:0,B:0,confirmed:{A:false,B:false}};renderAuctionRound()}
function playerCard(p){
  return `<div class="auction-player"><div class="player-card-big"><div class="rating">${p.ov}</div><div class="photo">⚽</div><div class="pc-name">${esc(p.name)}</div><div class="pc-pos">${p.pos}</div></div><h3 style="margin-bottom:2px">${esc(p.name)}</h3><span style="color:#8f9bad">${POS_LABEL[POSITIONS[state.round]]}</span></div>`;
}
function resolveAuction(){
  const p=state.auctionCandidates[0], a=bids.A,b=bids.B;
  if(a===b){
    const winner=Math.random()<.5?"A":"B";finishAuctionRound(winner,p,a,true);return;
  }
  finishAuctionRound(a>b?"A":"B",p,Math.max(a,b),false);
}
function finishAuctionRound(winner,p,price,tie){
  const loser=winner==="A"?"B":"A";
  state.used.add(p.name);
  const obj={...p,slot:POSITIONS[state.round],price};
  state[ winner==="A"?"teamA":"teamB"].push(obj);
  if(window.R2Sound)R2Sound.auction();toast(`${winner==="A"?state.p1:state.p2} فاز بـ ${p.name} مقابل ${price} مليون`,"success");
  bids={A:0,B:0,confirmed:{A:false,B:false}};
  state.round++;
  if(state.round<POSITIONS.length)setTimeout(renderAuctionRound,550);
  else setTimeout(()=>captainPhase("pro"),650);
}

/* ===== FIVE PLAYER AUCTION ===== */
function startFiveAuction(){
  state.budget=2000;state.round=0;state.teamA=[];state.teamB=[];state.used=new Set();
  renderFiveRound();
}
function renderFiveRound(){
  const pos=FIVE_POSITIONS[state.round];
  const source=pos==="DEF"?"CB":pos==="WING"?"RW":pos==="ST"?"ST":pos==="CM"?"CM":"GK";
  let pool=candidatesFor(source); if(pos==="DEF")pool=pool.concat(candidatesFor("LB")).concat(candidatesFor("RB"));
  if(pos==="WING")pool=pool.concat(candidatesFor("LW"));
  pool=pool.filter(p=>!state.used.has(p.name));
  const p=pickUnique(pool,1)[0];
  state.auctionCandidates=[p];
  bids={A:0,B:0,confirmed:{A:false,B:false}};
  const dots=FIVE_POSITIONS.map((_,i)=>`<span class="round-dot ${i<state.round?"done":i===state.round?"current":""}"></span>`).join("");
  openModal(`<div class="game-head"><div><div class="section-kicker">الملعب الخماسي</div><h2 class="modal-title">جولة ${state.round+1} من 5 — ${pos}</h2><p class="modal-sub">هذا هو المزاد الخماسي، وليس المزاد برو ماكس.</p></div><div class="budget-box">5 لاعبين</div></div><div class="round-progress">${dots}</div><div class="auction-round">${bidPanel(state.p1,"A")}${playerCard(p)}${bidPanel(state.p2,"B")}</div>`);
}

/* ===== DEAL OR NO DEAL ===== */
function startDeal(){
  state.teamA=[];
  state.teamB=[];
  state.used=new Set();

  const boxes={A:{},B:{}};
  const globalPoolUsed=new Set();

  for(const pos of ["GK","DEF","CM","CAM","ATT"]){
    const source=pos==="DEF"?"CB":pos==="ATT"?"ST":pos;

    let pool=candidatesFor(source)
      .filter(p=>!globalPoolUsed.has(p.name));

    if(pos==="DEF"){
      pool=pool
        .concat(candidatesFor("LB"),candidatesFor("RB"))
        .filter(p=>!globalPoolUsed.has(p.name));
    }

    if(pos==="ATT"){
      pool=pool
        .concat(candidatesFor("RW"),candidatesFor("LW"))
        .filter(p=>!globalPoolUsed.has(p.name));
    }

    const picked=pickUnique(pool,Math.min(8,pool.length));

    picked.forEach(p=>globalPoolUsed.add(p.name));

    boxes.A[pos]=picked.slice(0,4);
    boxes.B[pos]=picked.slice(4,8);
  }

  state.deal={
    boxes,
    opened:{A:{},B:{}},
    step:0
  };

  renderDeal();
}
function renderDeal(){
  const labels={GK:"🧤 الحراسة",DEF:"🛡️ الدفاع",CM:"⚙️ الوسط",CAM:"🎯 الوسط المهاجم",ATT:"⚡ الهجوم"};
  const pos=Object.keys(labels)[state.deal.step];
  const A=state.deal.boxes.A[pos],B=state.deal.boxes.B[pos];
  const makeTeam=(team,list)=>`<div class="deal-team"><h3>${team==="A"?state.p1:state.p2} — ${labels[pos]}</h3><p class="modal-sub">افتح بوكسين من أصل أربعة.</p><div class="box-grid">${list.map((p,i)=>{const opened=state.deal.opened[team][pos]?.includes(i);return `<button class="deal-box ${opened?"opened":""}" onclick="openDealBox('${team}','${pos}',${i})">${opened?`<strong>${p.ov}</strong><span class="box-player">${esc(p.name)}</span>`:`<strong>?</strong><span class="box-player">BOX ${i+1}</span>`}</button>`}).join("")}</div></div>`;
  const complete=state.deal.step>=5;
  if(complete)return captainPhase("deal");
  openModal(`<div class="game-head"><div><div class="section-kicker">DEAL OR NO DEAL</div><h2 class="modal-title">${labels[pos]}</h2><p class="modal-sub">أربع بوكسات فوق للاعب الأول وأربع تحت للاعب الثاني. كل واحد يفتح اثنين.</p></div><div class="budget-box">${state.deal.step+1} / 5</div></div><div class="deal-board">${makeTeam("A",A)}${makeTeam("B",B)}</div><div style="margin-top:18px;text-align:center"><button class="action-btn primary" onclick="nextDealPosition()" ${canNextDeal(pos)?"":"disabled"}>تأكيد المركز والانتقال للي بعده</button></div>`);
}
function canNextDeal(pos){return (state.deal.opened.A[pos]?.length||0)>=2&&(state.deal.opened.B[pos]?.length||0)>=2}
function openDealBox(team,pos,i){
  state.deal.opened[team][pos]??=[];
  if(state.deal.opened[team][pos].includes(i))return;
  if(state.deal.opened[team][pos].length>=2){toast("مسموح فتح بوكسين فقط","error");return}
  state.deal.opened[team][pos].push(i);renderDeal();
}
function nextDealPosition(){
  const labels={GK:"GK",DEF:"DEF",CM:"CM",CAM:"CAM",ATT:"ATT"};
  const pos=Object.keys(labels)[state.deal.step];
  if(!canNextDeal(pos))return;
  state.deal.step++;
  if(state.deal.step>=5){buildDealTeams();captainPhase("deal");}else renderDeal();
}
function buildDealTeams(){
  state.teamA=[];state.teamB=[];
  const order=["GK","DEF","CM","CAM","ATT"];
  const slot=["GK","CB1","CM1","CAM","ST"];
  order.forEach((pos,i)=>{
    const ai=state.deal.opened.A[pos],bi=state.deal.opened.B[pos];
    ai.forEach((idx,j)=>state.teamA.push({...state.deal.boxes.A[pos][idx],slot:slot[i],price:0}));
    bi.forEach((idx,j)=>state.teamB.push({...state.deal.boxes.B[pos][idx],slot:slot[i],price:0}));
  });
}

/* ===== CAPTAIN ===== */
function captainPhase(game){
  state.captains={A:null,B:null};
  const render=()=>openModal(`<div class="game-head"><div><div class="section-kicker">CAPTAIN SELECT</div><h2 class="modal-title">اختيار الكابتن</h2><p class="modal-sub">قبل النتيجة والإحصائيات، كل تشكيلة تختار كابتنها.</p></div></div><div class="captain-grid">${captainTeam("A")}${captainTeam("B")}</div><div style="margin-top:18px"><button class="action-btn primary" onclick="finishCaptains('${game}')">تأكيد الكباتن والذهاب للمباراة</button></div>`);
  render();
}
function captainTeam(team){
  const arr=team==="A"?state.teamA:state.teamB;
  const unique=[...new Map(arr.map(p=>[p.name,p])).values()];
  return `<div class="captain-team"><h3>${team==="A"?state.p1:state.p2}</h3><div class="captain-list">${unique.map(p=>`<button class="captain-choice ${state.captains[team]===p.name?"selected":""}" onclick="selectCaptain('${team}','${p.name.replace(/'/g,"\\'")}')">${esc(p.name)}<br><small>${p.ov} ${p.pos}</small></button>`).join("")}</div></div>`;
}
function selectCaptain(team,name){state.captains[team]=name;captainPhase(state.mode)}
function finishCaptains(game){
  if(!state.captains.A||!state.captains.B){toast("اختار كابتن للفريقين","error");return}
  generateResult(game);
}

/* ===== FAIR RESULT ENGINE ===== */
function teamStrength(team){
  if(!team.length)return 0;
  const avg=team.reduce((s,p)=>s+Number(p.ov),0)/team.length;
  const captain=team.find(p=>p.name===state.captains[team===state.teamA?"A":"B"]);
  return avg+(captain?4:0);
}
function difficultyFactor(){
  const i=DIFFICULTIES.indexOf(state.difficulty);
  return [0.35,0.55,0.75,1,1.2,1.35][i]||1;
}
function generateScore(sa,sb){
  const diff=sa-sb;
  const baseA=1.2+diff*.018;
  const baseB=1.2-diff*.018;
  const botBoost=state.mode==="bot"?difficultyFactor()*.25:0;
  let a=Math.max(0,Math.min(8,Math.round(baseA+botBoost+(Math.random()-.5)*2)));
  let b=Math.max(0,Math.min(8,Math.round(baseB+(Math.random()-.5)*2)));
  if(Math.random()<.07){a++;b++}
  if(a===0&&b===0){if(Math.random()<.5)a=1;else b=1}
  if(Math.abs(a-b)>6){if(a>b)b=a-2;else a=b-2}
  return [a,b];
}
function generateResult(game){
  const sa=teamStrength(state.teamA),sb=teamStrength(state.teamB);
  const [ga,gb]=generateScore(sa,sb);
  const all=allPlayers();
  const scorers=[...state.teamA,...state.teamB].filter(Boolean);
  const events=[];
  let needed=ga+gb;
  for(let i=0;i<needed;i++){
    const side=i<ga?"A":"B";
    const team=side==="A"?state.teamA:state.teamB;
    const scorer=team[Math.floor(Math.random()*team.length)]||{name:side==="A"?state.p1:state.p2,ov:90};
    const assists=team.filter(p=>p.name!==scorer.name);
    const assist=assists.length?assists[Math.floor(Math.random()*assists.length)]:null;
    events.push({minute:Math.floor(2+Math.random()*88),side,scorer:scorer.name,assist:assist?.name||"—"});
  }
  events.sort((a,b)=>a.minute-b.minute);
  const mvpA=state.teamA.reduce((x,p)=>Number(p.ov)>Number(x.ov)?p:x,state.teamA[0]||{name:state.p1,ov:80});
  const mvpB=state.teamB.reduce((x,p)=>Number(p.ov)>Number(x.ov)?p:x,state.teamB[0]||{name:state.p2,ov:80});
  const mvp=Number(mvpA.ov)>=Number(mvpB.ov)?mvpA:mvpB;
  const possession=Math.round(50+(sa-sb)*.18+(Math.random()*8-4));
  if(window.R2Sound && (ga+gb)>0)R2Sound.goal(); saveLastMatch(); state.result={ga,gb,sa,sb,events,mvp,possA:Math.max(35,Math.min(65,possession)),possB:100-Math.max(35,Math.min(65,possession)),game};
  showResult();
}
function showResult(){
  const r=state.result;
  const rows=r.events.length?r.events.map(e=>`<div class="event-row"><span>${e.minute}'</span><b>${e.side==="A"?state.p1:state.p2}</b><span>⚽ ${esc(e.scorer)} <small>صنع: ${esc(e.assist)}</small></span></div>`).join(""):`<div class="empty">مباراة بدون أهداف.</div>`;
  openModal(`<div class="result-hero"><div class="section-kicker">MATCH RESULT</div><h2>${esc(state.p1)} <span style="color:#6e7a8a">VS</span> ${esc(state.p2)}</h2><div class="score">${r.ga} <small>—</small> ${r.gb}</div><p>قوة الفريقين: ${r.sa.toFixed(1)} — ${r.sb.toFixed(1)}</p></div>
  <div class="result-grid"><div class="stat-panel"><h4>⚽ أحداث المباراة</h4>${rows}</div><div class="stat-panel"><h4>📊 إحصائيات المباراة</h4><p>الاستحواذ: ${state.p1} <b>${r.possA}%</b> — <b>${r.possB}%</b> ${state.p2}</p><p>قوة الفريق: ${r.sa.toFixed(1)} مقابل ${r.sb.toFixed(1)}</p><p>⭐ رجل المباراة: <b>${esc(r.mvp.name)}</b> (${r.mvp.ov})</p><p>🧢 كابتن ${state.p1}: ${esc(state.captains.A)}</p><p>🧢 كابتن ${state.p2}: ${esc(state.captains.B)}</p></div></div>
  <div class="result-actions"><button class="action-btn primary" onclick="shareResult()">📤 إرسال النتيجة</button><button class="action-btn" onclick="closeModal();scrollToId('home')">🏠 الذهاب إلى الصفحة الرئيسية</button></div>`);
}
async function shareResult(){
  const text=`R2 ⚽ ${state.p1} ${state.result.ga} - ${state.result.gb} ${state.p2}\nرجل المباراة: ${state.result.mvp.name}\nكابتن: ${state.captains.A} / ${state.captains.B}`;
  if(navigator.share){try{await navigator.share({title:"نتيجة R2",text})}catch{}}
  else{await navigator.clipboard?.writeText(text);toast("تم نسخ النتيجة","success")}
}

/* ===== FRIENDS + INBOX ===== */
function myId(){
  let id=store.get("r2_my_id",null);
  if(!id){id=Array.from({length:16},()=>Math.floor(Math.random()*10)).join("");store.set("r2_my_id",id)}
  return id;
}
function openFriends(){
  const friends=store.get("r2_friends",[]);
  openModal(`<div class="section-kicker">SOCIAL</div><h2 class="modal-title">الأصدقاء</h2><p class="modal-sub">المعرف الخاص بك — 16 رقمًا عشوائيًا.</p><div class="friend-id">${myId()}</div><div class="row"><input id="friendInput" class="field" maxlength="16" inputmode="numeric" placeholder="اكتب ID صاحبك"><button class="action-btn primary" onclick="sendFriendRequest()">إرسال طلب صداقة</button></div><div class="list">${friends.length?friends.map(f=>`<div class="list-item"><span>👤 ${esc(f)}</span><small>صديق</small></div>`).join(""):"<div class='empty'>لسه مفيش أصدقاء.</div>"}</div>`);
}
function sendFriendRequest(){
  const id=$("#friendInput").value.trim();
  if(!/^\d{16}$/.test(id)){toast("اكتب معرفًا من 16 رقمًا","error");return}
  if(id===myId()){toast("مينفعش تبعت لنفسك 😄","error");return}
  const inbox=store.get("r2_inbox",[]);
  inbox.push({id:crypto.randomUUID?.()||String(Date.now()),from:myId(),to:id,type:"friend",status:"pending"});
  store.set("r2_inbox",inbox);toast("تم إنشاء طلب الصداقة. في النسخة المحلية سيظهر في صندوق هذا الجهاز.","success");updateInboxBadge();
}
function openInbox(){
  const inbox=store.get("r2_inbox",[]);
  const pending=inbox.filter(x=>x.status==="pending");
  openModal(`<div class="section-kicker">INBOX</div><h2 class="modal-title">البريد الوارد</h2><p class="modal-sub">طلبات الصداقة والإشعارات.</p><div class="list">${pending.length?pending.map(x=>`<div class="list-item"><span>👥 طلب صداقة من <b>${x.from}</b></span><span><button class="mini-btn accept" onclick="friendDecision('${x.id}',true)">قبول</button><button class="mini-btn reject" onclick="friendDecision('${x.id}',false)">رفض</button></span></div>`).join(""):"<div class='empty'>مفيش طلبات جديدة.</div>"}</div>`);
}
function friendDecision(id,accept){
  const inbox=store.get("r2_inbox",[]);const item=inbox.find(x=>x.id===id);if(!item)return;
  item.status=accept?"accepted":"rejected";store.set("r2_inbox",inbox);
  if(accept){const f=store.get("r2_friends",[]);if(!f.includes(item.from))f.push(item.from);store.set("r2_friends",f)}
  toast(accept?"تم قبول الطلب":"تم رفض الطلب",accept?"success":"error");openInbox();updateInboxBadge();
}
function updateInboxBadge(){
  const n=store.get("r2_inbox",[]).filter(x=>x.status==="pending").length;
  const b=$("#inboxBadge");b.textContent=n;b.style.display=n?"flex":"none";
}

/* ===== ONLINE ROOM — PEERJS ===== */
let peer=null,connection=null;
function openRoom(){
  openModal(`<div class="section-kicker">REALTIME ROOM</div><h2 class="modal-title">غرفة أونلاين</h2><p class="modal-sub">Host ينشئ كودًا من 6 رموز، والخصم يدخل نفس الكود من موبايله.</p><div class="room-wrap"><div class="room-card"><h3>إنشاء غرفة</h3><button class="action-btn primary" onclick="createRoom()">إنشاء كود</button><div id="hostRoom"></div></div><div class="room-card"><h3>الانضمام لغرفة</h3><input id="joinCode" class="field" maxlength="6" placeholder="مثال: A7B3K9"><button class="action-btn primary" style="margin-top:10px" onclick="joinRoom()">انضمام</button><div id="joinStatus"></div></div></div>`);
}
function roomCode(){const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from({length:6},()=>chars[Math.floor(Math.random()*chars.length)]).join("")}
function createRoom(){
  const code=roomCode();const peerId="R2-"+code;
  if(!window.Peer){toast("مكتبة الاتصال لم تحمل بعد","error");return}
  peer?.destroy();peer=new Peer(peerId);state.online={role:"host",code};
  peer.on("open",()=>{state.online.ready=true;renderHostRoom(code);toast("الغرفة جاهزة","success")});
  peer.on("connection",c=>{connection=c;wireConnection();sendRoomState()});
  peer.on("error",e=>{toast("تعذر إنشاء الغرفة، جرّب كودًا آخر","error")});
  renderHostRoom(code);
}
function renderHostRoom(code){
  const box=$("#hostRoom");if(!box)return;
  box.innerHTML=`<div class="room-code">${code}</div><button class="copy-btn" onclick="copyText('${code}')">نسخ الكود</button><p id="roomState" class="modal-sub">في انتظار الخصم…</p>`;
}
function joinRoom(){
  const code=$("#joinCode").value.trim().toUpperCase();if(code.length!==6){toast("الكود لازم 6 رموز","error");return}
  if(!window.Peer){toast("مكتبة الاتصال لم تحمل بعد","error");return}
  peer?.destroy();peer=new Peer();state.online={role:"guest",code};
  peer.on("open",()=>{connection=peer.connect("R2-"+code,{reliable:true});wireConnection()});
  peer.on("error",()=>toast("لم نجد الغرفة. تأكد من الكود.","error"));
  $("#joinStatus").innerHTML="<p class='modal-sub'>جاري الاتصال…</p>";
}
function wireConnection(){
  if(!connection)return;
  connection.on("open",()=>{toast("تم ربط الموبايلين 🔥","success");$("#roomState")?.replaceChildren(document.createTextNode("الخصم متصل!"))});
  connection.on("data",data=>handleRoomData(data));
}
function sendRoomState(){connection?.send({type:"hello",name:state.p1})}
function handleRoomData(data){
  if(data.type==="hello"){toast("الخصم دخل الغرفة","success");$("#roomState")?.replaceChildren(document.createTextNode("الخصم متصل!"))}
  if(data.type==="ping")connection?.send({type:"pong"});
}
function copyText(t){navigator.clipboard?.writeText(t);toast("تم النسخ","success")}

/* ===== SETTINGS ===== */
function openSettings(){
  openModal(`<div class="section-kicker">SYSTEM</div><h2 class="modal-title">الإعدادات</h2>
  <div class="settings-row"><div><b>🔊 صوت الموقع</b><small style="display:block;color:#7f8a9b">تشغيل المؤثرات الصوتية.</small></div><input type="checkbox" ${state.sound?"checked":""} onchange="state.sound=this.checked;saveSettings()"></div>
  <div class="settings-row"><div><b>🤖 صعوبة الروبوت</b><small style="display:block;color:#7f8a9b">تؤثر على أفضلية الروبوت في حساب النتيجة.</small></div><select class="difficulty" onchange="state.difficulty=this.value;saveSettings()">${DIFFICULTIES.map(x=>`<option ${x===state.difficulty?"selected":""}>${x}</option>`).join("")}</select></div>
  <div class="settings-row"><div><b>📳 الاهتزاز</b><small style="display:block;color:#7f8a9b">لو الجهاز يدعم الاهتزاز.</small></div><button class="mini-btn" onclick="navigator.vibrate?.(80);toast('تم الاختبار')">اختبار</button></div>`);
}
function saveSettings(){store.set("r2_settings",{sound:state.sound,difficulty:state.difficulty});toast("تم حفظ الإعدادات","success")}

/* ===== EVENTS ===== */
function openWeek(n){
  if(n!==1)return;
  const list=DATA.events.week1;
  openModal(`<div class="section-kicker">LA LIGA EVENT</div><h2 class="modal-title">الأسبوع 1</h2><p class="modal-sub">ملاحظة: الأوفرات دي مش في المزاد.</p><div class="week-players">${list.map(p=>`<div class="event-player"><div class="ep-ov">${p[1]}</div><div class="ep-pos">${p[2]}</div><h3>${esc(p[0])}</h3><div>🇪🇸 EVENT CARD</div></div>`).join("")}</div>`);
}
function openHow(){scrollToId("how")}

/* ===== LIBRARY ===== */
function renderLibrary(){
  const q=($("#librarySearch")?.value||"").toLowerCase();const pos=$("#libraryPos")?.value||"ALL";
  const list=allPlayers().filter(p=>(pos==="ALL"||p.pos===pos)&&p.name.toLowerCase().includes(q));
  $("#libraryGrid").innerHTML=list.map(p=>`<article class="library-card"><span class="flag">${flagFor(p.name)}</span><div class="ov">${p.ov}</div><div class="pos">${p.pos}</div><h4>${esc(p.name)}</h4><small style="color:#6f7b8c">R2 PLAYER CARD</small></article>`).join("")||"<div class='empty' style='grid-column:1/-1'>لاعب غير موجود.</div>";
}
function flagFor(name){
  if(/محمد|صلاح|الحضري|الشناوي|فتوح|هاني|جمعة|إبراهيم حسن|عاشور|الخطيب|شوبير|ياسر|ربيعة/.test(name))return"🇪🇬";
  if(/ميسي|دي ماريا/.test(name))return"🇦🇷";
  if(/رونالدو|فيغو|كريستيانو/.test(name))return"🇵🇹";
  if(/مبابي|هنري|بنزيما|بوغبا|كانافارو|باجيو|زيدان|كرويف/.test(name))return"🇫🇷";
  if(/نيمار|رونالدينيو|ريفالدو|كافو|ألفيس|غارينشا|جاييرزينيو|فينيسيوس/.test(name))return"🇧🇷";
  if(/كاسياس|تشافي|إنييستا|بيدري|جافي|كارفاخال|راموس/.test(name))return"🇪🇸";
  if(/هالاند|راشفورد|لامين|بيلينغهام|كين|تيري/.test(name))return"🏴";
  return"🌍";
}


/* ===== ULTIMATE TEAM + MARKET ===== */
const MARKET_RANGES={
  low:[5000,6500], mid:[10000,15000], good:[34000,60000], high:[61000,100000], elite:[101000,185000], prime:[200000,350000], icon:[500001,950000]
};
function marketPrice(ov){
  if(ov>=99)return randomInt(...MARKET_RANGES.icon);
  if(ov>=97)return randomInt(...MARKET_RANGES.prime);
  if(ov>=93)return randomInt(...MARKET_RANGES.elite);
  if(ov>=90)return randomInt(...MARKET_RANGES.high);
  if(ov>=86)return randomInt(...MARKET_RANGES.good);
  if(ov>=83)return randomInt(...MARKET_RANGES.mid);
  return randomInt(...MARKET_RANGES.low);
}
function marketCatalog(){
  const saved=store.get("r2_market_catalog",null);
  if(saved&&Array.isArray(saved)&&saved.length===allPlayers().length)return saved;
  const catalog=allPlayers().map((p,i)=>({...p,marketId:`m${i+1}`,price:marketPrice(p.ov)}));
  store.set("r2_market_catalog",catalog);return catalog;
}
function ut(){
  const d=store.get("r2_ultimate_team",null);
  if(d)return d;
  const fresh={coins:40000,points:0,team:[],bench:[],resources:[],drafts:0};store.set("r2_ultimate_team",fresh);return fresh;
}
function saveUT(d){store.set("r2_ultimate_team",d);updateMarketWallet();}
function updateMarketWallet(){const c=ut().coins.toLocaleString("en-US");["marketCoinsHome","marketCoinsModal"].forEach(id=>{const e=document.getElementById(id);if(e)e.textContent=c;});}
function slotForPlayer(p,team){const used=new Set(team.map(x=>x.pos));return p.pos;}
function addPurchasedToUltimate(p){
  const d=ut(); if(d.team.some(x=>x.name===p.name)||d.bench.some(x=>x.name===p.name)||d.resources.some(x=>x.name===p.name)){toast("اللاعب موجود عندك بالفعل","error");return false;}
  const count=d.team.length+d.bench.length+d.resources.length;
  if(d.team.length<11){d.team.push({...p,source:"market"});toast(`${p.name} دخل التشكيلة الأساسية 🏆`,"success");}
  else if(d.bench.length<11){d.bench.push({...p,source:"market"});toast(`${p.name} دخل الاحتياطيين` ,"success");}
  else d.resources.push({...p,source:"market"});
  saveUT(d);renderMarket();return true;
}
function buyMarketPlayer(id){
  const p=marketCatalog().find(x=>x.marketId===id);if(!p)return;
  const d=ut();if(d.coins<p.price){toast("عملات السوق غير كافية","error");return;}
  if(d.team.some(x=>x.name===p.name)||d.bench.some(x=>x.name===p.name)||d.resources.some(x=>x.name===p.name)){toast("أنت تملك هذا اللاعب بالفعل","error");return;}
  d.coins-=p.price;addPurchasedToUltimate({...p});saveUT(d);updateMarketWallet();
}
function renderMarket(){
  const grid=$("#marketGrid");if(!grid)return;const q=($("#marketSearch")?.value||"").trim().toLowerCase(),pos=$("#marketPos")?.value||"ALL",band=$("#marketOvr")?.value||"ALL";
  let list=marketCatalog().filter(p=>(!q||p.name.toLowerCase().includes(q))&&(pos==="ALL"||p.pos===pos));
  if(band!=="ALL")list=list.filter(p=>{const [a,b]=band.split("-").map(Number);return b? p.ov>=a&&p.ov<=b:p.ov===a});
  grid.innerHTML=list.map(p=>`<article class="market-card"><div class="market-card-top"><span class="market-pos">${p.pos}</span><strong>${p.ov}</strong></div><div class="market-avatar">⚽</div><h3>${esc(p.name)}</h3><p>سعر السوق</p><div class="market-price">${p.price.toLocaleString("en-US")} 🪙</div><button class="market-buy" onclick="buyMarketPlayer('${p.marketId}')">شراء وإضافة للفريق</button></article>`).join("")||`<div class="empty" style="grid-column:1/-1">لا يوجد لاعب بهذه المواصفات.</div>`;
  updateMarketWallet();
}
function openUltimateTeam(){
  const d=ut();openModal(`<div class="ut-head"><div><span class="section-kicker">ULTIMATE TEAM</span><h2 class="modal-title">فريقك النهائي</h2><p class="modal-sub">11 أساسي • 11 احتياطي • موارد بلا حد</p></div><div class="ut-wallet"><span>🪙 عملات السوق</span><b id="marketCoinsModal">${d.coins.toLocaleString("en-US")}</b><span>⭐ النقاط ${d.points.toLocaleString("en-US")}</span></div></div><div class="ut-tabs"><button onclick="showUTTab('team')">التشكيلة 11</button><button onclick="showUTTab('bench')">الاحتياطيين</button><button onclick="showUTTab('resources')">الموارد</button><button onclick="showUTTab('draft')">درافت</button></div><div id="utContent"></div>`);showUTTab('team');}
function showUTTab(tab){const d=ut(),box=$("#utContent");if(!box)return;
 if(tab==='team'){box.innerHTML=`<div class="ut-pitch">${POSITIONS.map((slot,i)=>{const p=d.team[i];return `<div class="ut-slot"><span>${slot}</span>${p?`<b>${esc(p.name)}</b><em>${p.ov}</em>`:`<small>خانة فارغة</small>`}</div>`}).join("")}</div>`;}
 if(tab==='bench')box.innerHTML=d.bench.length?`<div class="ut-list">${d.bench.map(p=>`<div><b>${esc(p.name)}</b><span>${p.pos} • ${p.ov}</span></div>`).join('')}</div>`:`<div class="empty">لا يوجد احتياطي حتى الآن.</div>`;
 if(tab==='resources')box.innerHTML=`<div class="ut-list">${d.resources.length?d.resources.map(p=>`<div><b>${esc(p.name)}</b><span>${p.pos} • ${p.ov}</span></div>`).join(''):'<div class="empty">الموارد فارغة.</div>'}</div>`;
 if(tab==='draft')box.innerHTML=`<div class="draft-panel"><h3>🎴 Draft عشوائي</h3><p>درافت واحد = 2,000 نقطة. اللاعب الذي يظهر لك يُضاف فورًا إلى مواردك، ثم تستطيع وضعه في التشكيلة.</p><button class="market-buy" onclick="openDraft()">فتح Draft بـ 2,000 نقطة</button></div>`;
}
function openDraft(){const d=ut();if(d.points<2000){toast("تحتاج 2,000 نقطة لفتح Draft","error");return;}d.points-=2000;const owned=new Set([...d.team,...d.bench,...d.resources].map(x=>x.name));const pool=allPlayers().filter(p=>!owned.has(p.name));if(!pool.length){toast("لا يوجد لاعب جديد متاح","error");d.points+=2000;saveUT(d);return;}const p=pool[Math.floor(Math.random()*pool.length)];d.resources.push({...p,source:'draft'});saveUT(d);openModal(`<div class="draft-win"><span>🎴 DRAFT OPENED</span><div class="player-card-big"><div class="rating">${p.ov}</div><div class="photo">⚽</div><div class="pc-name">${esc(p.name)}</div><div class="pc-pos">${p.pos}</div></div><h2>${esc(p.name)}</h2><p>تمت إضافته فورًا إلى الموارد.</p><button class="market-buy" onclick="openUltimateTeam()">الذهاب إلى Ultimate Team</button></div>`);}

/* ===== INIT ===== */
function loadSettings(){const s=store.get("r2_settings",null);if(s){state.sound=!!s.sound;state.difficulty=s.difficulty||"محترف"}}
function init(){loadSettings();marketCatalog();updateInboxBadge();renderLibrary();renderMarket();updateMarketWallet();$("#player1Name").value=store.get("r2_p1","اللاعب 1");$("#player2Name").value=store.get("r2_p2","اللاعب 2");$("#player1Name").addEventListener("change",e=>store.set("r2_p1",e.target.value));$("#player2Name").addEventListener("change",e=>store.set("r2_p2",e.target.value))}
document.addEventListener("DOMContentLoaded",init);

/* ===== R2 UI MICRO-INTERACTIONS ===== */
function flashElement(el){if(!el)return;el.animate([{transform:"scale(1)"},{transform:"scale(1.03)"},{transform:"scale(1)"}],{duration:300})}
function safeVibrate(pattern=35){if(state.sound&&navigator.vibrate)navigator.vibrate(pattern)}
function announce(text){const live=document.createElement("div");live.setAttribute("aria-live","polite");live.style.position="fixed";live.style.width="1px";live.style.height="1px";live.style.overflow="hidden";live.textContent=text;document.body.appendChild(live);setTimeout(()=>live.remove(),500)}
function formatMillions(n){return n>=1000?`${(n/1000).toFixed(n%1000?1:0)} مليار`:`${n} مليون`}
function scoreLabel(a,b){if(a>b)return"فوز اللاعب الأول";if(b>a)return"فوز اللاعب الثاني";return"تعادل"}
function currentTeam(team){return team==="A"?state.teamA:state.teamB}
function currentName(team){return team==="A"?state.p1:state.p2}
function teamAverage(team){const arr=currentTeam(team);return arr.length?arr.reduce((s,p)=>s+Number(p.ov),0)/arr.length:0}
function highestPlayer(team){return currentTeam(team).slice().sort((a,b)=>b.ov-a.ov)[0]||null}
function getSlot(team,slot){return currentTeam(team).find(p=>p.slot===slot)}
function teamSlots(team){return POSITIONS.map(slot=>({slot,player:getSlot(team,slot)}))}
function cloneTeam(team){return currentTeam(team).map(p=>({...p}))}
function resetOnline(){connection?.close();peer?.destroy();connection=null;peer=null;state.online=null}
function sendOnline(type,payload={}){if(connection?.open)connection.send({type,payload})}
function notifyOpponent(msg){sendOnline("notice",{msg})}
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
function randomInt(min,max){return Math.floor(Math.random()*(max-min+1))+min}
function weightedRandom(items,weight){const total=items.reduce((s,x)=>s+(weight(x)||0),0);let r=Math.random()*total;for(const x of items){r-=weight(x)||0;if(r<=0)return x}return items[items.length-1]}
function uniqueNames(arr){return [...new Set(arr.map(x=>x.name))]}
function validateTeamNoDuplicates(team){const names=team.map(x=>x.name);return names.length===new Set(names).size}
function validateNoCrossDuplicates(){const a=new Set(state.teamA.map(x=>x.name));return state.teamB.every(x=>!a.has(x.name))}
function gameSummary(){return{mode:state.mode,p1:state.p1,p2:state.p2,teamA:cloneTeam("A"),teamB:cloneTeam("B"),captains:{...state.captains},result:state.result}}
function saveLastMatch(){store.set("r2_last_match",gameSummary())}
function loadLastMatch(){return store.get("r2_last_match",null)}
function clearLastMatch(){localStorage.removeItem("r2_last_match")}
function openLastMatch(){const m=loadLastMatch();if(!m){toast("لا توجد مباراة محفوظة");return}toast(`آخر مباراة: ${m.p1} ${m.result?.ga??0}-${m.result?.gb??0} ${m.p2}`)}
function playerSearchExact(name){return allPlayers().find(p=>p.name===name)||null}
function playerOverall(name){return playerSearchExact(name)?.ov||0}
function rolePlayers(pos){return DATA.players[pos]||[]}
function roleAverage(pos){const list=rolePlayers(pos);return list.length?list.reduce((s,p)=>s+p[1],0)/list.length:0}
function renderRoleAverage(){return Object.keys(DATA.players).map(pos=>`${pos}: ${roleAverage(pos).toFixed(1)}`).join(" • ")}
function eventPlayers(){return DATA.events.week1.map(x=>({name:x[0],ov:x[1],pos:x[2],event:true}))}
function isEventPlayer(name){return eventPlayers().some(p=>p.name===name)}
function playerSourceLabel(p){return p.event?"حدث":"مكتبة اللاعبين"}
function randomAvailablePlayer(pos){const pool=candidatesFor(pos);return pool[Math.floor(Math.random()*pool.length)]}
function openPlayerPreview(name){const p=playerSearchExact(name)||eventPlayers().find(x=>x.name===name);if(!p)return;openModal(`<div class="player-card-big"><div class="rating">${p.ov}</div><div class="photo">⚽</div><div class="pc-name">${esc(p.name)}</div><div class="pc-pos">${p.pos}</div></div><h2 class="modal-title">${esc(p.name)}</h2><p class="modal-sub">${p.pos} • ${p.ov} • ${playerSourceLabel(p)}</p>`)}
function renderMiniTeam(team){return currentTeam(team).map(p=>`<div class="list-item"><span>${esc(p.name)}</span><b>${p.ov}</b></div>`).join("")}
function compareTeams(){const a=teamAverage("A"),b=teamAverage("B");return a===b?"متقاربين جدًا":a>b?`${state.p1} أقوى بفارق ${(a-b).toFixed(1)}`:`${state.p2} أقوى بفارق ${(b-a).toFixed(1)}`}
function enforceNoDuplicate(){if(!validateNoCrossDuplicates())throw new Error("Duplicate player detected")}
function addTeamPlayer(team,p){if(state.used.has(p.name))return false;state.used.add(p.name);currentTeam(team).push(p);return true}
function removeTeamPlayer(team,name){const arr=currentTeam(team);const i=arr.findIndex(p=>p.name===name);if(i<0)return false;arr.splice(i,1);state.used.delete(name);return true}
function swapTeamPlayers(team,a,b){const arr=currentTeam(team);const ia=arr.findIndex(p=>p.name===a),ib=arr.findIndex(p=>p.name===b);if(ia<0||ib<0)return false;[arr[ia],arr[ib]]=[arr[ib],arr[ia]];return true}
function sortTeamByOverall(team){currentTeam(team).sort((a,b)=>b.ov-a.ov)}
function teamStrengthWithCaptain(team){const base=teamAverage(team);const captain=state.captains[team];return base+(captain?4:0)}
function roleName(pos){return POS_LABEL[pos]||pos}
function gameModeName(mode){return({pro:"المزاد برو ماكس",five:"الملعب الخماسي",deal:"DEAL OR NO DEAL",bot:"روبوت ذكي",same:"جهاز واحد"}[mode]||mode)}
function resultText(){const r=state.result;return r?`${state.p1} ${r.ga} - ${r.gb} ${state.p2}`:"لم تبدأ المباراة"}
function copyResult(){if(state.result)copyText(resultText())}
function updateTitle(){document.title=`R2 — ${state.mode?gameModeName(state.mode):"Football Games"}`}
function setNames(a,b){$("#player1Name").value=a;$("#player2Name").value=b;state.p1=a;state.p2=b}
function clearNames(){$("#player1Name").value="";$("#player2Name").value=""}
function setBudget(n){state.budget=Math.max(50,Math.min(2000,n))}
function budgetOptions(){return[50,100,250,500,750,1000,1500,2000]}
function budgetButtons(){return budgetOptions().map(n=>`<button class="mini-btn" onclick="setBudget(${n});toast('الميزانية: '+formatMillions(${n}))">${formatMillions(n)}</button>`).join("")}
function openBudget(){openModal(`<h2 class="modal-title">ميزانية المزاد</h2><div class="list">${budgetButtons()}</div>`)}
function resetAllSettings(){localStorage.removeItem("r2_settings");loadSettings();toast("تمت إعادة الإعدادات")}
function exportMatch(){const blob=new Blob([JSON.stringify(gameSummary(),null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="r2-match.json";a.click();URL.revokeObjectURL(a.href)}
function importMatch(file){if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const m=JSON.parse(reader.result);store.set("r2_last_match",m);toast("تم استيراد المباراة")}catch{toast("ملف غير صالح","error")}};reader.readAsText(file)}
function keyboardShortcuts(e){if(e.key==="Escape")closeModal();if(e.key==="h"&&e.ctrlKey)openHow()}
document.addEventListener("keydown",keyboardShortcuts);

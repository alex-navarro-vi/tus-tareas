import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, collection, getDocs, addDoc, updateDoc,
  deleteDoc, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

/* ================= Utilidades de fecha ================= */
const pad = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const todayStr = () => fmtDate(new Date());
function parseDate(s){ const [y,m,dd]=s.split("-").map(Number); return new Date(y,m-1,dd); }
function addDays(dateStr, days){ const d=parseDate(dateStr); d.setDate(d.getDate()+days); return fmtDate(d); }
function weekdayOf(dateStr){ return parseDate(dateStr).getDay(); } // 0 dom … 6 sáb
function diffDays(a,b){ return Math.round((parseDate(b)-parseDate(a))/86400000); }
const WEEKDAYS_ES = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const WEEKDAYS_SHORT = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const MONTHS_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
function niceDate(s){
  const d=parseDate(s); const t=todayStr();
  if(s===t) return "Hoy";
  if(s===addDays(t,1)) return "Mañana";
  return `${WEEKDAYS_ES[d.getDay()]} ${d.getDate()} ${MONTHS_ES[d.getMonth()]}`;
}

/* ================= Constantes de juego ================= */
const ICONS_TASK = ["🍽️","🐶","🗑️","🧹","🧽","🛏️","🚿","👕","🪟","🌱","🛋️","🍳","🧺","🐱","🚽","💡"];
const ICONS_CLASS = ["📚","📝","🧪","📖","🧮","💻","🎨","🎒","🧠","✏️","📐","🌍"];
const ICONS_REWARD = ["🎬","🍕","🎮","📚","🛁","🍦","🎵","🏃","💅","☕","🍷","🎁"];
function xpForLevel(level){ return Math.round(100 * Math.pow(level, 1.35)); } // XP necesaria para pasar del nivel indicado al siguiente
function totalXpForLevel(level){ let t=0; for(let i=1;i<level;i++) t+=xpForLevel(i); return t; }
function levelFromXp(totalXp){
  let level=1, remaining=totalXp;
  while(remaining >= xpForLevel(level)){ remaining -= xpForLevel(level); level++; if(level>200) break; }
  return { level, intoLevel: remaining, needed: xpForLevel(level) };
}
const AVATAR_STAGES = [
  { minLevel:1,  emoji:"🥚", name:"Huevo curioso" },
  { minLevel:2,  emoji:"🐣", name:"Pollito valiente" },
  { minLevel:3,  emoji:"🐥", name:"Pico rápido" },
  { minLevel:5,  emoji:"🦆", name:"Pato ordenado" },
  { minLevel:8,  emoji:"🐰", name:"Conejo limpio" },
  { minLevel:12, emoji:"🦊", name:"Zorro impecable" },
  { minLevel:18, emoji:"🐼", name:"Panda zen" },
  { minLevel:25, emoji:"🦁", name:"León de la casa" },
  { minLevel:35, emoji:"🐲", name:"Dragón del hogar" },
  { minLevel:50, emoji:"👑", name:"Rey/Reina de la casa" },
];
function avatarForLevel(level){
  let cur=AVATAR_STAGES[0], idx=0;
  AVATAR_STAGES.forEach((s,i)=>{ if(level>=s.minLevel){ cur=s; idx=i; } });
  return { ...cur, index: idx+1, total: AVATAR_STAGES.length };
}
const ACHIEVEMENTS = [
  { id:"first",    icon:"🌱", name:"Primer paso",        desc:"Completa tu primera tarea",                 test:p=>p.totalTasks>=1 },
  { id:"ten",      icon:"🔟", name:"Diez y sumando",     desc:"Completa 10 tareas",                        test:p=>p.totalTasks>=10 },
  { id:"fifty",    icon:"⭐", name:"Estrella de la casa",desc:"Completa 50 tareas",                        test:p=>p.totalTasks>=50 },
  { id:"hundred",  icon:"💯", name:"¡Cien!",             desc:"Completa 100 tareas",                       test:p=>p.totalTasks>=100 },
  { id:"streak3",  icon:"🔥", name:"En racha",           desc:"3 días seguidos con tareas hechas",         test:p=>p.bestStreak>=3 },
  { id:"streak7",  icon:"🏕️", name:"Semana completa",    desc:"7 días seguidos con tareas hechas",         test:p=>p.bestStreak>=7 },
  { id:"streak30", icon:"🧊", name:"Imparable",          desc:"30 días seguidos con tareas hechas",        test:p=>p.bestStreak>=30 },
  { id:"level5",   icon:"🎓", name:"Nivel 5",            desc:"Llega al nivel 5",                          test:p=>p.totalXp>=totalXpForLevel(5) },
  { id:"rich",     icon:"💰", name:"Buen sueldo",        desc:"Gana 500 monedas en total",                 test:p=>p.totalCoinsEarned>=500 },
  { id:"spender",  icon:"🎁", name:"Premio merecido",    desc:"Canjea tu primer premio",                   test:p=>p.totalRedeemed>=1 },
  { id:"level10",  icon:"🚀", name:"Nivel 10",           desc:"Llega al nivel 10",                         test:p=>p.totalXp>=totalXpForLevel(10) },
  { id:"perfect",  icon:"🏆", name:"Día perfecto",       desc:"Completa todo lo de un día (100%)",         test:p=>p.perfectDays>=1 },
];

/* ================= Plantilla inicial ================= */
function defaultState(){
  const t = todayStr();
  const wd = weekdayOf(t);
  const sumWeekday = (target) => { let d=(target - wd + 7) % 7; if(d===0) d=7; return addDays(t,d); };
  const tasks = [
    { name:"Sacar el lavavajillas", icon:"🍽️", repeat:"daily",  weekday:null, xp:15, coins:10, nextDue:t },
    { name:"Poner el lavavajillas", icon:"🍽️", repeat:"daily",  weekday:null, xp:15, coins:10, nextDue:t },
    { name:"Recoger las cacas del perro", icon:"🐶", repeat:"daily",  weekday:null, xp:20, coins:15, nextDue:t },
    { name:"Tirar la basura", icon:"🗑️", repeat:"daily",  weekday:null, xp:15, coins:10, nextDue:t },
    { name:"Recoger la cocina", icon:"🍳", repeat:"daily",  weekday:null, xp:20, coins:15, nextDue:t },
    { name:"Recoger mi habitación", icon:"🛏️", repeat:"daily",  weekday:null, xp:20, coins:15, nextDue:t },
    { name:"Barrer", icon:"🧹", repeat:"weekly", weekday:6, xp:30, coins:25, nextDue:sumWeekday(6) },
    { name:"Aspirar", icon:"🧹", repeat:"weekly", weekday:6, xp:30, coins:25, nextDue:sumWeekday(6) },
  ];
  const rewards = [
    { name:"Ver un capítulo de mi serie", icon:"🎬", cost:150 },
    { name:"Un rato de videojuegos sin prisa", icon:"🎮", cost:200 },
    { name:"Pedir mi comida favorita", icon:"🍕", cost:400 },
    { name:"Tarde libre total (0 tareas mañana)", icon:"🎁", cost:600 },
  ];
  return {
    profile:{ totalXp:0, coins:0, totalCoinsEarned:0, totalTasks:0, lastActiveDate:null, currentStreak:0, bestStreak:0, perfectDays:0, totalRedeemed:0, unlocked:{} },
    tasks: tasks.map((t,i)=>({ ...t, id:`semilla-t-${i+1}` })),
    rewards: rewards.map((r,i)=>({ ...r, id:`semilla-r-${i+1}` })),
    completions:[], redemptions:[]
  };
}

/* ================= Catálogo de tareas de casa ================= */
// Tareas típicas de una persona normal. El botón "Tareas de casa" las añade
// sin duplicar las que ya existan (por nombre).
const CHORE_CATALOG = [
  // Diarias
  { name:"Hacer la cama",                 icon:"🛏️", repeat:"daily",  xp:10, coins:5 },
  { name:"Recoger la cocina",             icon:"🍳", repeat:"daily",  xp:20, coins:15 },
  { name:"Limpiar la encimera",           icon:"🧽", repeat:"daily",  xp:10, coins:5 },
  { name:"Poner el lavavajillas",         icon:"🍽️", repeat:"daily",  xp:15, coins:10 },
  { name:"Sacar el lavavajillas",         icon:"🍽️", repeat:"daily",  xp:15, coins:10 },
  { name:"Tirar la basura",               icon:"🗑️", repeat:"daily",  xp:15, coins:10 },
  { name:"Sacar la basura orgánica",      icon:"🥬", repeat:"daily",  xp:15, coins:10 },
  { name:"Recoger mi habitación",         icon:"🛏️", repeat:"daily",  xp:20, coins:15 },
  { name:"Dar de comer al perro",         icon:"🐶", repeat:"daily",  xp:15, coins:10 },
  { name:"Sacar al perro",                icon:"🦮", repeat:"daily",  xp:20, coins:15 },
  { name:"Recoger las cacas del perro",   icon:"🐶", repeat:"daily",  xp:20, coins:15 },
  { name:"Regar las plantas",             icon:"🌱", repeat:"daily",  xp:10, coins:5 },
  { name:"Tender la ropa",                icon:"👕", repeat:"daily",  xp:15, coins:10 },
  { name:"Recoger la ropa tendida",       icon:"🧺", repeat:"daily",  xp:15, coins:10 },
  { name:"Poner la lavadora",             icon:"🧺", repeat:"daily",  xp:15, coins:10 },
  { name:"Limpiar el arenero del gato",   icon:"🐱", repeat:"daily",  xp:15, coins:10 },
  // Semanales
  { name:"Barrer",                        icon:"🧹", repeat:"weekly", weekday:6, xp:30, coins:25 },
  { name:"Aspirar",                       icon:"🧹", repeat:"weekly", weekday:6, xp:30, coins:25 },
  { name:"Fregar el suelo",               icon:"🪣", repeat:"weekly", weekday:6, xp:35, coins:30 },
  { name:"Limpiar el baño",               icon:"🚿", repeat:"weekly", weekday:6, xp:35, coins:30 },
  { name:"Limpiar los cristales",         icon:"🪟", repeat:"weekly", weekday:6, xp:25, coins:20 },
  { name:"Cambiar las sábanas",           icon:"🛏️", repeat:"weekly", weekday:0, xp:25, coins:20 },
  { name:"Sacar el polvo",                icon:"🪶", repeat:"weekly", weekday:6, xp:20, coins:15 },
  { name:"Limpiar la nevera",             icon:"🧊", repeat:"weekly", weekday:0, xp:30, coins:25 },
  { name:"Ordenar el armario",            icon:"👕", repeat:"weekly", weekday:0, xp:25, coins:20 },
  { name:"Lavar el coche",                icon:"🚗", repeat:"weekly", weekday:0, xp:40, coins:35 },
  { name:"Limpiar el microondas",         icon:"🍲", repeat:"weekly", weekday:0, xp:20, coins:15 },
  // Mensuales / puntuales
  { name:"Limpiar el horno",              icon:"🔥", repeat:"none",  xp:45, coins:40, days:15 },
  { name:"Limpiar los filtros del aire",  icon:"🌬️", repeat:"none",  xp:35, coins:30, days:20 },
  { name:"Descalcificar el baño",         icon:"🚿", repeat:"none",  xp:30, coins:25, days:25 },
  { name:"Revisar el botiquín",           icon:"🩹", repeat:"none",  xp:20, coins:15, days:10 },
];

/* ================= Estado global ================= */
const $ = (s)=>document.querySelector(s);
const $$ = (s)=>document.querySelectorAll(s);
let state = null;
let mode = "demo";            // "demo" | "firebase"
let currentUser = null;       // { uid, email, name }
let fb = null;                // { auth, db }
let unsubscribers = [];
let selectedTaskIcon = "🍽️";
let selectedRewardIcon = "🎬";
let calCursor = (()=>{ const d=new Date(); return { y:d.getFullYear(), m:d.getMonth() }; })();
let lastLevel = 1;

/* ================= Persistencia ================= */
const firebaseConfigured = () => {
  const c = window.FIREBASE_CONFIG;
  return c && c.apiKey && !String(c.apiKey).startsWith("TU_") && c.projectId && !String(c.projectId).startsWith("TU_");
};
const allowedEmails = () => (window.ALLOWED_EMAILS||[]).map(e=>String(e).toLowerCase().trim()).filter(Boolean);
function isAllowedEmail(email){
  const list = allowedEmails();
  if(!list.length) return true;
  return list.includes(String(email||"").toLowerCase().trim());
}
function ensureStateIds(){
  if(!state) return;
  state.tasks = state.tasks||[];
  state.rewards = state.rewards||[];
  state.completions = state.completions||[];
  state.redemptions = state.redemptions||[];
  state.tasks.forEach((t,i)=>{ if(!t.id) t.id=`demo-t-${i}-${Date.now().toString(36)}`; });
  state.rewards.forEach((r,i)=>{ if(!r.id) r.id=`demo-rw-${i}-${Date.now().toString(36)}`; });
}
function demoKey(uid){ return `tus-tareas-demo-${uid||"invitado"}`; }
function loadDemo(uid){ try{ const raw=localStorage.getItem(demoKey(uid)); return raw?JSON.parse(raw):null; }catch{ return null; } }
function saveDemo(uid){ try{ localStorage.setItem(demoKey(uid), JSON.stringify(state)); }catch{} }
function userRef(uid){ return doc(fb.db, "users", uid); }
function tasksCol(uid){ return collection(fb.db, "users", uid, "tasks"); }
function rewardsCol(uid){ return collection(fb.db, "users", uid, "rewards"); }
function completionsCol(uid){ return collection(fb.db, "users", uid, "completions"); }
function redemptionsCol(uid){ return collection(fb.db, "users", uid, "redemptions"); }

async function loadStateFromFirestore(uid){
  const profSnap = await getDoc(userRef(uid));
  if(!profSnap.exists()){
    const seed = defaultState();
    await setDoc(userRef(uid), { ...seed.profile, email: currentUser.email, createdAt: serverTimestamp() });
    for(const t of seed.tasks) await addDoc(tasksCol(uid), t);
    for(const r of seed.rewards) await addDoc(rewardsCol(uid), r);
    subscribeFirestore(uid);
    return;
  }
  subscribeFirestore(uid);
}
function subscribeFirestore(uid){
  unsubscribers.forEach(u=>u()); unsubscribers=[];
  const un1 = onSnapshot(userRef(uid), (snap)=>{
    if(!snap.exists()) return;
    const d = snap.data();
    state.profile = {
      totalXp:d.totalXp||0, coins:d.coins||0, totalCoinsEarned:d.totalCoinsEarned||0,
      totalTasks:d.totalTasks||0, lastActiveDate:d.lastActiveDate||null,
      currentStreak:d.currentStreak||0, bestStreak:d.bestStreak||0,
      perfectDays:d.perfectDays||0, totalRedeemed:d.totalRedeemed||0, unlocked:d.unlocked||{}
    };
    if(state.profile.lastActiveDate && state.profile.lastActiveDate !== todayStr()){
      if(diffDays(state.profile.lastActiveDate, todayStr()) > 1 && state.profile.currentStreak>0){
        state.profile.currentStreak = 0; persistProfile();
      }
    }
    renderAll();
  }, (e)=>showAuthError("Error de conexión: "+e.message));
  const subTasks = ()=> onSnapshot(tasksCol(uid), (snap)=>{
    state.tasks = snap.docs.map(d=>({ id:d.id, ...d.data() }));
    renderAll();
  }, (e)=>showAuthError("Error de conexión: "+e.message));
  const subRewards = ()=> onSnapshot(rewardsCol(uid), (snap)=>{
    state.rewards = snap.docs.map(d=>({ id:d.id, ...d.data() }));
    renderAll();
  }, (e)=>showAuthError("Error de conexión: "+e.message));
  const subCompletions = ()=> onSnapshot(completionsCol(uid), (snap)=>{
    state.completions = snap.docs.map(d=>({ id:d.id, ...d.data() }));
    renderAll();
  }, (e)=>showAuthError("Error de conexión: "+e.message));
  const subRedemptions = ()=> onSnapshot(redemptionsCol(uid), (snap)=>{
    state.redemptions = snap.docs.map(d=>({ id:d.id, ...d.data() }));
    renderAll();
  }, (e)=>showAuthError("Error de conexión: "+e.message));
  unsubscribers = [un1, subTasks(), subRewards(), subCompletions(), subRedemptions()];
}
function persistProfile(){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  updateDoc(userRef(currentUser.uid), state.profile).catch(e=>toast("Error al guardar: "+e.message,"red"));
}
async function persistTask(task){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  const { id, ...data } = task;
  if(id && !String(id).startsWith("demo-")) await updateDoc(doc(fb.db,"users",currentUser.uid,"tasks",id), data);
  else await addDoc(tasksCol(currentUser.uid), data);
}
async function deleteTaskRemote(task){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  if(task.id && !String(task.id).startsWith("demo-")) await deleteDoc(doc(fb.db,"users",currentUser.uid,"tasks",task.id));
  else saveDemo(currentUser?.uid);
}
async function persistReward(reward){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  const { id, ...data } = reward;
  if(id && !String(id).startsWith("demo-")) await updateDoc(doc(fb.db,"users",currentUser.uid,"rewards",id), data);
  else await addDoc(rewardsCol(currentUser.uid), data);
}
async function deleteRewardRemote(reward){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  if(reward.id && !String(reward.id).startsWith("demo-")) await deleteDoc(doc(fb.db,"users",currentUser.uid,"rewards",reward.id));
  else saveDemo(currentUser?.uid);
}
async function addCompletionRemote(comp){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  await addDoc(completionsCol(currentUser.uid), comp);
}
async function addRedemptionRemote(red){
  if(mode==="demo"){ saveDemo(currentUser?.uid); return; }
  await addDoc(redemptionsCol(currentUser.uid), red);
}

/* ================= Render ================= */
function taskCountsOn(dateStr){
  const comps = state.completions.filter(c=>c.date===dateStr);
  return comps.length;
}
function dueTasks(dateStr=todayStr()){
  return state.tasks.filter(t=>t.nextDue && t.nextDue<=dateStr)
    .sort((a,b)=> (a.nextDue||"").localeCompare(b.nextDue||"") || a.name.localeCompare(b.name));
}
function doneToday(){
  const t=todayStr();
  return state.completions.filter(c=>c.date===t);
}
function nextDueAfter(task, fromDate){
  if(task.repeat==="daily") return addDays(fromDate,1);
  if(task.repeat==="weekly"){
    const wd=weekdayOf(fromDate); const target=task.weekday ?? 1;
    let d=(target-wd+7)%7; if(d===0) d=7;
    return addDays(fromDate,d);
  }
  return null;
}
function repeatLabel(task){
  if(task.repeat==="daily") return "Cada día";
  if(task.repeat==="weekly") return `Cada ${WEEKDAYS_ES[task.weekday ?? 1]}`;
  return "Una vez";
}
function classUpcomingTasks(days=21){
  const t=todayStr();
  const limit=addDays(t,days);
  return state.tasks
    .filter(x=>x.category==="clase" && x.nextDue && x.nextDue>t && x.nextDue<=limit)
    .sort((a,b)=>(a.nextDue||"").localeCompare(b.nextDue||"") || a.name.localeCompare(b.name));
}
function classCountdown(dateStr){
  const d=diffDays(todayStr(),dateStr);
  if(d<0) return { txt:"Vencida", cls:"late" };
  if(d===0) return { txt:"¡Hoy!", cls:"late" };
  if(d===1) return { txt:"Mañana", cls:"soon" };
  return { txt:`En ${d} días`, cls:"" };
}
function esc(s){ return String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

function renderAll(){
  if(!state) return;
  renderHeader();
  renderHoy();
  renderTareas();
  renderTienda();
  renderProgreso();
}
function renderHeader(){
  const p=state.profile;
  const { level, intoLevel, needed } = levelFromXp(p.totalXp);
  const av = avatarForLevel(level);
  $("#levelBadge").textContent = `Nivel ${level}`;
  $("#xpText").textContent = `${p.totalXp} XP`;
  $("#xpFill").style.width = `${Math.min(100, needed? (intoLevel/needed)*100 : 0)}%`;
  $("#xpNextText").textContent = `Te faltan ${Math.max(0, needed-intoLevel)} XP para el nivel ${level+1}`;
  $("#avatarEmoji").textContent = av.emoji;
  $("#avatarName").textContent = av.name;
  $("#avatarStage").textContent = `Etapa ${av.index} de ${av.total}`;
  $("#avatarCircle").classList.toggle("evolved", av.index>=3);
  $("#coinsVal").textContent = p.coins;
  $("#streakVal").textContent = p.currentStreak;
  $("#streakWord").textContent = p.currentStreak===1 ? "día" : "días";
  $("#totalVal").textContent = p.totalTasks;
  lastLevel = level;
}
function renderHoy(){
  const t=todayStr();
  const d=parseDate(t);
  $("#todayTitle").textContent = `Hoy · ${WEEKDAYS_ES[d.getDay()]} ${d.getDate()} ${MONTHS_ES[d.getMonth()]}`;
  const due=dueTasks(t);
  const done=doneToday();
  const total=due.length+done.length;
  const pct = total? Math.round(done.length/total*100) : 0;
  $("#todaySub").textContent = due.length? `${due.length} por hacer · dignas de confeti 🎉` : (total? "¡Todo hecho por hoy! 🏆" : "Nada pendiente hoy. Añade tareas cuando quieras.");
  $("#todayProgressText").textContent = total? `${done.length}/${total} (${pct}%)` : "";
  $("#todayFill").style.width = `${pct}%`;

  const dueBox=$("#dueList"); dueBox.innerHTML="";
  if(!due.length && !done.length){
    dueBox.innerHTML = `<div class="empty-hint">🌤️ Hoy no toca ninguna tarea.<br>Ve a la pestaña <b>Tareas</b> para preparar la semana.</div>`;
  }
  due.forEach(task=>{
    const late = task.nextDue < t;
    const card=document.createElement("div");
    card.className = "task-card" + (late?" overdue":" due-today");
    card.innerHTML = `
      <div class="task-icon" aria-hidden="true">${esc(task.icon||"✅")}</div>
      <div class="task-info">
        <div class="task-name">${esc(task.name)}</div>
        <div class="task-meta">
          <span class="tag ${late?"late":""}">${late? "⏰ Vencida · "+niceDate(task.nextDue) : niceDate(task.nextDue)}</span>
          ${task.category==="clase"
            ? `<span class="tag class-tag">📚 ${esc(task.subject||"Clase")}</span><span>Entrega</span>`
            : `<span>${repeatLabel(task)}</span>`}
          <span class="tag reward">+${task.xp} XP · +${task.coins} 🪙</span>
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn-done" data-done="${esc(task.id)}">¡Hecha! 🎉</button>
        <button type="button" class="btn-small" data-edit="${esc(task.id)}">Editar</button>
      </div>`;
    dueBox.appendChild(card);
  });

  renderClassRadar();

  const doneBox=$("#doneList"); doneBox.innerHTML="";
  $("#doneTitle").hidden = done.length===0;
  [...done].sort((a,b)=>String(b.at||"").localeCompare(String(a.at||""))).forEach(c=>{
    const el=document.createElement("div");
    el.className="task-card done-card";
    el.innerHTML=`
      <div class="check-bubble" aria-hidden="true">✓</div>
      <div class="task-info">
        <div class="task-name">${esc(c.taskName)} <span class="tag">+${c.xp} XP · +${c.coins} 🪙</span></div>
        <div class="task-meta"><span>Hecha hoy ${c.time? "a las "+c.time : ""}</span></div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn-small" data-undo="${esc(c.id)}">Deshacer</button>
      </div>`;
    doneBox.appendChild(el);
  });
  const allDone = due.length===0 && done.length>0;
  $("#allDoneBox").hidden = !allDone;
}
function renderClassRadar(){
  const wrap=$("#classRadar"), box=$("#classList");
  if(!wrap||!box) return;
  const list=classUpcomingTasks(21);
  wrap.hidden = list.length===0;
  box.innerHTML="";
  list.forEach(task=>{
    const c=classCountdown(task.nextDue);
    const el=document.createElement("div");
    el.className="task-card class-card";
    el.innerHTML=`
      <div class="task-icon" aria-hidden="true">${esc(task.icon||"📚")}</div>
      <div class="task-info">
        <div class="task-name">${esc(task.name)} <span class="tag class-tag">${esc(task.subject||"Clase")}</span></div>
        <div class="task-meta">
          <span class="tag ${c.cls}">📅 ${c.txt} · ${niceDate(task.nextDue)}</span>
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn-small" data-edit="${esc(task.id)}">Editar</button>
      </div>`;
    box.appendChild(el);
  });
}
function renderTareas(){
  const box=$("#allTasksList"); box.innerHTML="";
  const sorted=[...state.tasks].sort((a,b)=>a.name.localeCompare(b.name));
  if(!sorted.length) box.innerHTML=`<div class="empty-hint">🧺 Aún no tienes tareas. Pulsa <b>＋ Nueva</b> y añade la primera.</div>`;
  sorted.forEach(task=>{
    const el=document.createElement("div");
    el.className="task-card";
    el.innerHTML=`
      <div class="task-icon" aria-hidden="true">${esc(task.icon||"✅")}</div>
      <div class="task-info">
        <div class="task-name">${esc(task.name)}</div>
        <div class="task-meta">
          ${task.category==="clase"
            ? `<span class="tag class-tag">📚 ${esc(task.subject||"Clase")}</span><span>Entrega: ${task.nextDue? niceDate(task.nextDue):"—"}</span>`
            : `<span class="tag">${repeatLabel(task)}</span><span>Siguiente: ${task.nextDue? niceDate(task.nextDue):"—"}</span>`}
          <span class="tag reward">+${task.xp} XP · +${task.coins} 🪙</span>
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn-small" data-edit="${esc(task.id)}">Editar</button>
        <button type="button" class="btn-small danger" data-delete-task="${esc(task.id)}">Borrar</button>
      </div>`;
    box.appendChild(el);
  });
}
function renderTienda(){
  const p=state.profile;
  $("#walletVal").textContent=p.coins;
  const box=$("#rewardList"); box.innerHTML="";
  const sorted=[...state.rewards].sort((a,b)=>a.cost-b.cost);
  if(!sorted.length) box.innerHTML=`<div class="empty-hint">🎁 Sin premios todavía. Define tus caprichos con <b>＋ Premio</b>.</div>`;
  sorted.forEach(r=>{
    const can=p.coins>=r.cost;
    const el=document.createElement("div");
    el.className="reward-card"+(can?"":" cant-afford");
    el.innerHTML=`
      <div class="reward-icon" aria-hidden="true">${esc(r.icon||"🎁")}</div>
      <div class="reward-info">
        <div class="reward-name">${esc(r.name)}</div>
        <div class="reward-cost">🪙 ${r.cost} monedas ${can?"":"· te faltan "+(r.cost-p.coins)}</div>
      </div>
      <div class="reward-edit">
        <button type="button" class="btn-redeem" data-redeem="${esc(r.id)}" ${can?"":"disabled"}>Canjear</button>
        <button type="button" class="btn-small" data-edit-reward="${esc(r.id)}">Editar</button>
        <button type="button" class="btn-small danger" data-delete-reward="${esc(r.id)}">Borrar</button>
      </div>`;
    box.appendChild(el);
  });
  const redBox=$("#redemptionList"); redBox.innerHTML="";
  const recent=[...state.redemptions].sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).slice(0,8);
  if(!recent.length) redBox.innerHTML=`<div class="empty-hint">Todavía no has canjeado nada. Tu primer premio está cerca… 🎯</div>`;
  recent.forEach(r=>{
    const el=document.createElement("div");
    el.className="redemption-item";
    el.innerHTML=`<span>${esc(r.icon||"🎁")} ${esc(r.rewardName)}</span><span>🪙 -${r.cost} · ${r.date||""}</span>`;
    redBox.appendChild(el);
  });
}
function renderProgreso(){
  const p=state.profile;
  $("#statXp").textContent=p.totalXp;
  $("#statTasks").textContent=p.totalTasks;
  $("#statBestStreak").textContent=p.bestStreak;
  $("#statCoinsWon").textContent=p.totalCoinsEarned;

  const { y, m } = calCursor;
  $("#calTitle").textContent = `${MONTHS_ES[m]} ${y}`;
  const first=new Date(y,m,1);
  let startOffset=(first.getDay()+6)%7; // lunes primero
  const daysInMonth=new Date(y,m+1,0).getDate();
  const grid=$("#calGrid"); grid.innerHTML="";
  for(let i=0;i<startOffset;i++){ const s=document.createElement("span"); s.className="cal-day empty"; grid.appendChild(s); }
  const t=todayStr();
  for(let day=1;day<=daysInMonth;day++){
    const ds=`${y}-${pad(m+1)}-${pad(day)}`;
    const comps=state.completions.filter(c=>c.date===ds);
    // "completas": heurística — tareas que ese día eran due y se hicieron; simplificado a >=3 marca verde fuerte
    const full = comps.length>=3;
    const btn=document.createElement("button");
    btn.type="button";
    btn.className="cal-day"+(comps.length?" has-tasks":"")+(full?" full":"")+(ds===t?" today":"");
    btn.innerHTML=`<span>${day}</span>`+(comps.length?`<span class="dot">${comps.length} ✅</span>`:"");
    btn.addEventListener("click",()=>{
      const d=parseDate(ds);
      const names=comps.map(c=>c.taskName).join(", ");
      $("#calDetail").textContent = comps.length
        ? `${ds===t?"Hoy":WEEKDAYS_ES[d.getDay()]+" "+day+" de "+MONTHS_ES[m]}: ${comps.length} tarea(s) — ${names}. ¡Bien! 🎉`
        : `${WEEKDAYS_ES[d.getDay()]} ${day} de ${MONTHS_ES[m]}: sin registros.`;
    });
    grid.appendChild(btn);
  }

  const box=$("#achievementGrid"); box.innerHTML="";
  ACHIEVEMENTS.forEach(a=>{
    const unlocked=!!p.unlocked[a.id];
    const el=document.createElement("div");
    el.className="achievement-card"+(unlocked?" unlocked":"");
    el.innerHTML=`<div class="ach-icon">${a.icon}</div><div class="ach-name">${esc(a.name)}</div><div class="ach-desc">${esc(a.desc)}</div><div class="ach-desc">${unlocked?"✅ Desbloqueado":"🔒 Bloqueado"}</div>`;
    box.appendChild(el);
  });
}

/* ================= Confeti y efectos ================= */
const confettiState={ parts:[], running:false };
function launchConfetti(big=false){
  const canvas=$("#confettiCanvas");
  const ctx=canvas.getContext("2d");
  const dpr=Math.min(2, window.devicePixelRatio||1);
  canvas.width=innerWidth*dpr; canvas.height=innerHeight*dpr;
  ctx.scale(dpr,dpr);
  const colors=["#f5b301","#1f7a4d","#ef6a1a","#4285f4","#ea4335","#34a853"];
  const n=big?220:110;
  confettiState.parts=[];
  for(let i=0;i<n;i++){
    confettiState.parts.push({
      x:innerWidth/2+(Math.random()-0.5)*innerWidth*0.7,
      y:innerHeight*0.35+(Math.random()-0.5)*120,
      vx:(Math.random()-0.5)*14,
      vy:-Math.random()*13-4,
      w:Math.random()*9+5, h:Math.random()*6+4,
      rot:Math.random()*Math.PI, vr:(Math.random()-0.5)*0.3,
      color:colors[i%colors.length], life:0, max:90+Math.random()*60
    });
  }
  if(!confettiState.running){
    confettiState.running=true;
    const tick=()=>{
      ctx.clearRect(0,0,innerWidth,innerHeight);
      let alive=false;
      confettiState.parts.forEach(p=>{
        p.life++; p.vy+=0.32; p.x+=p.vx; p.y+=p.vy; p.rot+=p.vr; p.vx*=0.99;
        if(p.y<innerHeight+30 && p.life<p.max) alive=true;
        ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot);
        ctx.globalAlpha=Math.max(0,1-p.life/p.max);
        ctx.fillStyle=p.color; ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);
        ctx.restore();
      });
      if(alive) requestAnimationFrame(tick);
      else { ctx.clearRect(0,0,innerWidth,innerHeight); confettiState.running=false; }
    };
    requestAnimationFrame(tick);
  }
}
function floatReward(text){
  const el=document.createElement("div");
  el.className="float-reward"; el.textContent=text;
  document.body.appendChild(el);
  setTimeout(()=>el.remove(), 1700);
}
function showLevelUp(newLevel){
  const av=avatarForLevel(newLevel);
  const overlay=document.createElement("div");
  overlay.className="level-up-overlay";
  overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-label","Subida de nivel");
  overlay.innerHTML=`
    <div class="level-up-card">
      <div class="level-up-emoji">${av.emoji}</div>
      <h2>🎉 ¡Nivel ${newLevel}! 🎉</h2>
      <p>${esc(av.name)} ha evolucionado.<br>Tu mascota está orgullosa de ti. 💚</p>
      <button type="button" class="btn btn-primary">¡A seguir!</button>
    </div>`;
  overlay.addEventListener("click",()=>overlay.remove());
  document.body.appendChild(overlay);
  launchConfetti(true);
  if(navigator.vibrate) navigator.vibrate([60,40,120]);
  setTimeout(()=>{ if(document.body.contains(overlay)) overlay.remove(); }, 4200);
}
function toast(msg, kind=""){
  const box=$("#toastBox");
  const el=document.createElement("div");
  el.className="toast"+(kind?" "+kind:"");
  el.textContent=msg;
  box.appendChild(el);
  setTimeout(()=>{ el.classList.add("leaving"); setTimeout(()=>el.remove(),320); }, 2600);
}

/* ================= Lógica de juego ================= */
function touchStreak(){
  const p=state.profile; const t=todayStr();
  if(p.lastActiveDate===t) return;
  if(p.lastActiveDate && diffDays(p.lastActiveDate,t)===1) p.currentStreak+=1;
  else p.currentStreak=1;
  p.lastActiveDate=t;
  if(p.currentStreak>p.bestStreak) p.bestStreak=p.currentStreak;
}
function checkAchievements(){
  const p=state.profile;
  const newly=[];
  ACHIEVEMENTS.forEach(a=>{
    if(!p.unlocked[a.id] && a.test(p)){ p.unlocked[a.id]=true; newly.push(a); }
  });
  if(newly.length){
    setTimeout(()=>{ newly.forEach(a=>toast(`🏅 Logro: ${a.name} — ${a.desc}`,"gold")); }, 500);
  }
  return newly;
}
function checkPerfectDay(){
  const t=todayStr();
  const dueLeft=state.tasks.some(x=>x.nextDue && x.nextDue<=t);
  const done=doneToday().length;
  if(!dueLeft && done>0){
    // solo cuenta una vez al día: si ya se contó en completions anteriores… usamos marca en profile por fecha
    const key="perfect_"+t;
    if(!state.profile.unlocked[key]){ state.profile.unlocked[key]=true; state.profile.perfectDays=(state.profile.perfectDays||0)+1; }
  }
}

async function completeTask(taskId){
  const task=state.tasks.find(t=>t.id===taskId);
  if(!task) return;
  const p=state.profile;
  const before=levelFromXp(p.totalXp).level;
  const now=new Date();
  const comp={ taskId: task.id, taskName: task.name, xp: task.xp, coins: task.coins, date: todayStr(), time: `${pad(now.getHours())}:${pad(now.getMinutes())}`, at: now.toISOString() };

  touchStreak();
  p.totalXp+=task.xp; p.coins+=task.coins; p.totalCoinsEarned+=task.coins; p.totalTasks+=1;

  const next=nextDueAfter(task, todayStr());
  task.nextDue=next;

  if(mode==="demo"){
    comp.id=`demo-c-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    state.completions.push(comp);
    saveDemo(currentUser?.uid);
  } else {
    await addCompletionRemote(comp);
    await persistTask(task);
  }
  checkPerfectDay();
  checkAchievements();
  persistProfile();
  renderAll();

  launchConfetti(false);
  floatReward(`+${task.xp} XP · +${task.coins} 🪙`);
  if(navigator.vibrate) navigator.vibrate(40);
  const after=levelFromXp(p.totalXp).level;
  if(after>before) setTimeout(()=>showLevelUp(after), 650);
  else toast(`✅ ${task.name} — +${task.xp} XP, +${task.coins} 🪙`);
}
async function undoCompletion(compId){
  const idx=state.completions.findIndex(c=>String(c.id)===String(compId));
  if(idx<0) return;
  const comp=state.completions[idx];
  const p=state.profile;
  const task=state.tasks.find(t=>t.id===comp.taskId);
  p.totalXp=Math.max(0,p.totalXp-comp.xp);
  p.coins=Math.max(0,p.coins-comp.coins);
  p.totalCoinsEarned=Math.max(0,p.totalCoinsEarned-comp.coins);
  if(p.totalTasks>0) p.totalTasks-=1;
  if(task){
    // vuelve a ser debida hoy (o su fecha original si era one-shot pasada)
    task.nextDue=todayStr();
  }
  if(mode==="demo"){
    state.completions.splice(idx,1);
    saveDemo(currentUser?.uid);
  } else {
    await deleteDoc(doc(fb.db,"users",currentUser.uid,"completions",comp.id)).catch(()=>{});
    if(task) await persistTask(task);
    state.completions.splice(idx,1);
  }
  // recomputar unlocked no se deshace (los logros conseguidos se quedan)
  persistProfile();
  renderAll();
  toast("↩️ Tarea deshecha. Sin penalización extra.");
}
async function redeemReward(rewardId){
  const r=state.rewards.find(x=>x.id===rewardId);
  if(!r) return;
  const p=state.profile;
  if(p.coins<r.cost){ toast("Te faltan monedas 🪙. ¡A por más tareas!","red"); return; }
  p.coins-=r.cost; p.totalRedeemed+=1;
  const red={ rewardId:r.id, rewardName:r.name, icon:r.icon||"🎁", cost:r.cost, date:todayStr(), at:new Date().toISOString() };
  if(mode==="demo"){
    red.id=`demo-r-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    state.redemptions.push(red);
    saveDemo(currentUser?.uid);
  } else {
    await addRedemptionRemote(red);
  }
  checkAchievements();
  persistProfile();
  renderAll();
  launchConfetti(true);
  floatReward(`🎁 ${r.name}`);
  toast(`🎉 Premio canjeado: ${r.name} (-${r.cost} 🪙)`,"gold");
}

/* ================= Modales ================= */
function buildIconPicker(container, icons, selected, onPick){
  container.innerHTML="";
  icons.forEach(icon=>{
    const b=document.createElement("button");
    b.type="button"; b.className="icon-option"+(icon===selected?" selected":"");
    b.textContent=icon; b.setAttribute("aria-label","Icono "+icon);
    b.addEventListener("click",()=>{ onPick(icon); buildIconPicker(container, icons, icon, onPick); });
    container.appendChild(b);
  });
}
function openTaskModal(task=null){
  $("#taskModalError").hidden=true;
  $("#taskIdInput").value=task?.id||"";
  $("#taskNameInput").value=task?.name||"";
  const cat=task?.category==="clase"?"clase":"casa";
  $("#taskCategoryInput").value=cat;
  $("#taskSubjectInput").value=task?.subject||"";
  selectedTaskIcon=task?.icon || (cat==="clase"?"📚":"🍽️");
  buildIconPicker($("#iconPicker"), cat==="clase"?ICONS_CLASS:ICONS_TASK, selectedTaskIcon, v=>selectedTaskIcon=v);
  $("#taskRepeatInput").value=task?.repeat || (cat==="clase"?"none":"daily");
  $("#taskWeekdayInput").value=String(task?.weekday ?? 1);
  $("#taskOnceDateInput").value = task?.nextDue || todayStr();
  updateTaskCategoryUI();
  $("#taskXpInput").value=task?.xp??15;
  $("#taskCoinsInput").value=task?.coins??10;
  $("#taskModalTitle").textContent=task? "Editar tarea":"Nueva tarea";
  $("#taskModal").hidden=false;
  setTimeout(()=>$("#taskNameInput").focus(),50);
}
function closeTaskModal(){ $("#taskModal").hidden=true; }
function updateTaskCategoryUI(){
  const isClass=$("#taskCategoryInput").value==="clase";
  $("#subjectWrap").hidden = !isClass;
  $("#taskRepeatInput").disabled = isClass;
  if(isClass) $("#taskRepeatInput").value="none";
  const rep=$("#taskRepeatInput").value;
  $("#weekdayWrap").hidden = rep!=="weekly";
  $("#onceDateWrap").hidden = rep!=="none";
  const icons = isClass?ICONS_CLASS:ICONS_TASK;
  if(!icons.includes(selectedTaskIcon)) selectedTaskIcon = isClass?"📚":"🍽️";
  buildIconPicker($("#iconPicker"), icons, selectedTaskIcon, v=>selectedTaskIcon=v);
}
function openRewardModal(reward=null){
  $("#rewardIdInput").value=reward?.id||"";
  $("#rewardNameInput").value=reward?.name||"";
  selectedRewardIcon=reward?.icon||"🎬";
  buildIconPicker($("#rewardIconPicker"), ICONS_REWARD, selectedRewardIcon, v=>selectedRewardIcon=v);
  $("#rewardCostInput").value=reward?.cost??100;
  $("#rewardModalTitle").textContent=reward? "Editar premio":"Nuevo premio";
  $("#rewardModal").hidden=false;
  setTimeout(()=>$("#rewardNameInput").focus(),50);
}
function closeRewardModal(){ $("#rewardModal").hidden=true; }

async function addSuggestedTasks(){
  if(!state) return;
  const existingNames=new Set(state.tasks.map(t=>String(t.name||"").toLowerCase()));
  const t=todayStr(), wd=weekdayOf(t);
  const sumWeekday=(target)=>{ let d=(target-wd+7)%7; if(d===0) d=7; return addDays(t,d); };
  const toAdd=CHORE_CATALOG
    .filter(c=>!existingNames.has(c.name.toLowerCase()))
    .map(c=>({
      name:c.name, icon:c.icon, repeat:c.repeat||"daily", weekday:c.weekday??null,
      category:"casa", subject:"", xp:c.xp??15, coins:c.coins??10,
      nextDue: c.repeat==="weekly" ? sumWeekday(c.weekday) : (c.repeat==="none" ? addDays(t, c.days??7) : t)
    }));
  if(!toAdd.length){ toast("Ya tienes todas las tareas sugeridas ✅"); return; }
  try{
    if(mode==="demo"){
      state.tasks.push(...toAdd.map((x,i)=>({ id:`demo-t-${Date.now()}-${i}`, ...x })));
      saveDemo(currentUser?.uid); renderAll();
    } else {
      for(const x of toAdd) await addDoc(tasksCol(currentUser.uid), x);
    }
    toast(`➕ ${toAdd.length} tareas de casa añadidas`);
  }catch(ex){ toast("Error: "+ex.message,"red"); }
}
async function saveTaskForm(e){
  e.preventDefault();
  const name=$("#taskNameInput").value.trim();
  const err=$("#taskModalError");
  if(!name){ err.textContent="Ponle un nombre a la tarea."; err.hidden=false; return; }
  const xp=Math.max(1, Math.min(200, parseInt($("#taskXpInput").value||"15",10)||15));
  const coins=Math.max(0, Math.min(200, parseInt($("#taskCoinsInput").value||"10",10)||0));
  const category=$("#taskCategoryInput").value==="clase"?"clase":"casa";
  const subject=category==="clase"? $("#taskSubjectInput").value.trim() : "";
  const repeat= category==="clase" ? "none" : $("#taskRepeatInput").value;
  const weekday=repeat==="weekly"? parseInt($("#taskWeekdayInput").value,10) : null;
  if(repeat==="weekly" && (weekday===null||isNaN(weekday))){ err.textContent="Elige un día de la semana."; err.hidden=false; return; }
  let nextDue;
  const id=$("#taskIdInput").value;
  const existing=state.tasks.find(t=>t.id===id);
  if(repeat==="none"){
    nextDue=$("#taskOnceDateInput").value||todayStr();
  } else if(existing && existing.repeat===repeat && existing.category===category && (repeat!=="weekly" || existing.weekday===weekday)){
    nextDue=existing.nextDue||todayStr();
  } else if(repeat==="daily"){
    nextDue=todayStr();
  } else {
    const t=todayStr(); let d=(weekday-weekdayOf(t)+7)%7; if(d===0) d=0; // hoy si coincide
    nextDue=addDays(t,d);
  }
  const data={ name, icon:selectedTaskIcon, repeat, weekday, xp, coins, nextDue, category, subject };
  if(mode==="demo"){
    if(existing){ Object.assign(existing,data); }
    else state.tasks.push({ id:`demo-t-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, ...data });
    saveDemo(currentUser?.uid);
    closeTaskModal(); renderAll(); toast("✅ Tarea guardada");
  } else {
    try{
      if(existing){ await persistTask({ id:existing.id, ...data }); }
      else await addDoc(tasksCol(currentUser.uid), data);
      closeTaskModal(); toast("✅ Tarea guardada");
    }catch(ex){ err.textContent="Error al guardar: "+ex.message; err.hidden=false; }
  }
}
async function saveRewardForm(e){
  e.preventDefault();
  const name=$("#rewardNameInput").value.trim();
  if(!name) return;
  const cost=Math.max(1, Math.min(9999, parseInt($("#rewardCostInput").value||"100",10)||100));
  const id=$("#rewardIdInput").value;
  const existing=state.rewards.find(r=>r.id===id);
  const data={ name, icon:selectedRewardIcon, cost };
  if(mode==="demo"){
    if(existing) Object.assign(existing,data);
    else state.rewards.push({ id:`demo-rw-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, ...data });
    saveDemo(currentUser?.uid);
    closeRewardModal(); renderAll(); toast("🎁 Premio guardado","gold");
  } else {
    try{
      if(existing) await persistReward({ id:existing.id, ...data });
      else await addDoc(rewardsCol(currentUser.uid), data);
      closeRewardModal(); toast("🎁 Premio guardado","gold");
    }catch(ex){ toast("Error: "+ex.message,"red"); }
  }
}

/* ================= Navegación ================= */
function switchView(name){
  ["Hoy","Tareas","Tienda","Progreso"].forEach(v=>{
    $("#view"+v).hidden = v!==name;
  });
  $$(".nav-btn").forEach(b=>b.classList.toggle("active", b.dataset.view===name));
  window.scrollTo({top:0, behavior:"smooth"});
}

/* ================= Auth UI ================= */
function showAuthError(msg){
  const el=$("#authError");
  if(msg){ el.textContent=msg; el.hidden=false; } else el.hidden=true;
}
function enterDemo(){
  mode="demo";
  currentUser={ uid:"demo-local", email:"demo@local", name:"Modo demo" };
  state=loadDemo(currentUser.uid)||defaultState();
  ensureStateIds();
  saveDemo(currentUser.uid);
  showAppShell();
  toast("🧪 Modo demo: todo se guarda solo en este navegador");
}
function showAppShell(){
  $("#authScreen").hidden=true;
  $("#appScreen").hidden=false;
  $("#userLabel").textContent=currentUser?.email||"";
  renderHeader();
  renderAll();
  switchView("Hoy");
}
function exitToLogin(){
  unsubscribers.forEach(u=>u()); unsubscribers=[];
  mode = firebaseConfigured()? "firebase":"demo";
  currentUser=null; state=null;
  $("#appScreen").hidden=true;
  $("#authScreen").hidden=false;
  showAuthError("");
  if(!firebaseConfigured()) $("#firebaseNotice").hidden=false;
  else $("#firebaseNotice").hidden=true;
}

/* ================= Eventos ================= */
document.addEventListener("click", async (e)=>{
  const doneBtn=e.target.closest("[data-done]");
  if(doneBtn){ completeTask(doneBtn.dataset.done); return; }
  const undoBtn=e.target.closest("[data-undo]");
  if(undoBtn){ undoCompletion(undoBtn.dataset.undo); return; }
  const editBtn=e.target.closest("[data-edit]");
  if(editBtn){
    const t=state.tasks.find(x=>x.id===editBtn.dataset.edit);
    if(t) openTaskModal(t);
    return;
  }
  const delTask=e.target.closest("[data-delete-task]");
  if(delTask){
    const t=state.tasks.find(x=>x.id===delTask.dataset.deleteTask);
    if(t && confirm(`¿Borrar la tarea "${t.name}"?`)){
      state.tasks=state.tasks.filter(x=>x.id!==t.id);
      await deleteTaskRemote(t);
      if(mode==="demo") saveDemo(currentUser?.uid);
      renderAll(); toast("🗑️ Tarea borrada");
    }
    return;
  }
  const redeemBtn=e.target.closest("[data-redeem]");
  if(redeemBtn){ redeemReward(redeemBtn.dataset.redeem); return; }
  const editRew=e.target.closest("[data-edit-reward]");
  if(editRew){
    const r=state.rewards.find(x=>x.id===editRew.dataset.editReward);
    if(r) openRewardModal(r);
    return;
  }
  const delRew=e.target.closest("[data-delete-reward]");
  if(delRew){
    const r=state.rewards.find(x=>x.id===delRew.dataset.deleteReward);
    if(r && confirm(`¿Borrar el premio "${r.name}"?`)){
      state.rewards=state.rewards.filter(x=>x.id!==r.id);
      await deleteRewardRemote(r);
      if(mode==="demo") saveDemo(currentUser?.uid);
      renderAll(); toast("🗑️ Premio borrado");
    }
    return;
  }
  const nav=e.target.closest(".nav-btn");
  if(nav){ switchView(nav.dataset.view); return; }
  if(e.target.closest("[data-close-task]")) closeTaskModal();
  if(e.target.closest("[data-close-reward]")) closeRewardModal();
});
$("#addTaskBtn").addEventListener("click",()=>openTaskModal());
$("#addRewardBtn").addEventListener("click",()=>openRewardModal());
$("#addSuggestedBtn").addEventListener("click", addSuggestedTasks);
$("#taskForm").addEventListener("submit", saveTaskForm);
$("#rewardForm").addEventListener("submit", saveRewardForm);
$("#taskCategoryInput").addEventListener("change", updateTaskCategoryUI);
$("#taskRepeatInput").addEventListener("change",(e)=>{
  $("#weekdayWrap").hidden = e.target.value!=="weekly";
  $("#onceDateWrap").hidden = e.target.value!=="none";
});
$("#calPrev").addEventListener("click",()=>{ calCursor.m--; if(calCursor.m<0){calCursor.m=11;calCursor.y--;} renderProgreso(); });
$("#calNext").addEventListener("click",()=>{ calCursor.m++; if(calCursor.m>11){calCursor.m=0;calCursor.y++;} renderProgreso(); });
$$(".modal-backdrop").forEach(m=>{
  m.addEventListener("click",(e)=>{ if(e.target===m){ m.hidden=true; } });
});
document.addEventListener("keydown",(e)=>{
  if(e.key==="Escape"){ $("#taskModal").hidden=true; $("#rewardModal").hidden=true; }
});

/* ================= Arranque ================= */
async function initFirebase(){
  const cfg=window.FIREBASE_CONFIG;
  const app=initializeApp(cfg);
  const auth=getAuth(app);
  const db=getFirestore(app);
  fb={ auth, db };
  mode="firebase";

  // Persistencia local explícita (ayuda en móviles)
  try{ await setPersistence(auth, browserLocalPersistence); }catch{}

  // Resultado de redirección (móvil)
  try{
    const res = await getRedirectResult(auth);
    if(res?.user && !isAllowedEmail(res.user.email)){
      showAuthError("⛔ Esta cuenta no tiene acceso. Esta app es privada.");
      await signOut(auth).catch(()=>{});
    }
  }catch(e){
    if(e?.code && e.code!=="auth/no-auth-event") showAuthError(friendlyAuthError(e));
  }

  onAuthStateChanged(auth, async (user)=>{
    if(!user){ exitToLogin(); return; }
    if(!isAllowedEmail(user.email)){
      showAuthError("⛔ Esta cuenta no tiene acceso. Esta app es privada.");
      await signOut(auth).catch(()=>{});
      return;
    }
    currentUser={ uid:user.uid, email:user.email||"", name:user.displayName||user.email||"Usuario" };
    // Cargar (o crear) el documento del usuario y suscribirse
    state = { profile:{ totalXp:0, coins:0, totalCoinsEarned:0, totalTasks:0, lastActiveDate:null, currentStreak:0, bestStreak:0, perfectDays:0, totalRedeemed:0, unlocked:{} }, tasks:[], rewards:[], completions:[], redemptions:[] };
    showAppShell();
    $("#userLabel").textContent=currentUser.email;
    await loadStateFromFirestore(user.uid);
  });

  $("#googleBtn").addEventListener("click", async ()=>{
    showAuthError("");
    const provider=new GoogleAuthProvider();
    provider.setCustomParameters({ prompt:"select_account" });
    const ua=navigator.userAgent||"";
    const inApp=/Telegram|FBAN|FBAV|Instagram|Line\//i.test(ua);
    const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.matchMedia("(max-width: 820px)").matches;
    if(inApp){
      showAuthError("Este navegador integrado bloquea el login con Google. Abre la página en Chrome o Safari.");
      return;
    }
    if(mobile){
      try{ await signInWithRedirect(auth, provider); }
      catch(e){ showAuthError(friendlyAuthError(e)); }
      return;
    }
    try{ await signInWithPopup(auth, provider); }
    catch(e){
      if(e.code==="auth/popup-blocked" || e.code==="auth/cancelled-popup-request" || e.code==="auth/operation-not-supported-in-this-environment"){
        try{ await signInWithRedirect(auth, provider); }catch(err){ showAuthError(friendlyAuthError(err)); }
      } else { showAuthError(friendlyAuthError(e)); }
    }
  });
  // El login por correo se hace en el submit del formulario, para que funcione
  // también al pulsar "Ir/Enter" en el teclado del móvil.
  $("#emailForm").addEventListener("submit", async (e)=>{
    e.preventDefault(); showAuthError("");
    const email=$("#emailInput").value.trim(), pass=$("#passwordInput").value;
    if(!email||!pass){ showAuthError("Escribe tu correo y contraseña."); return; }
    const btn=$("#loginBtn"); btn.disabled=true;
    try{ await signInWithEmailAndPassword(auth, email, pass); }
    catch(err){ showAuthError(friendlyAuthError(err)); }
    finally{ btn.disabled=false; }
  });
  $("#registerBtn").addEventListener("click", async ()=>{
    showAuthError("");
    const email=$("#emailInput").value.trim(), pass=$("#passwordInput").value;
    if(!email||!pass){ showAuthError("Escribe correo y contraseña para crear la cuenta."); return; }
    if(!isAllowedEmail(email)){ showAuthError("⛔ Solo la cuenta autorizada puede registrarse."); return; }
    try{ await createUserWithEmailAndPassword(auth, email, pass); }
    catch(err){ showAuthError(friendlyAuthError(err)); }
  });
}
function friendlyAuthError(err){
  const map={
    "auth/invalid-credential":"Correo o contraseña incorrectos.",
    "auth/user-not-found":"No existe una cuenta con ese correo. Crea una cuenta nueva.",
    "auth/wrong-password":"Contraseña incorrecta.",
    "auth/email-already-in-use":"Ese correo ya tiene cuenta. Entra con tu contraseña.",
    "auth/weak-password":"La contraseña debe tener al menos 6 caracteres.",
    "auth/invalid-email":"Ese correo no parece válido.",
    "auth/too-many-requests":"Demasiados intentos. Espera un poco e inténtalo otra vez.",
    "auth/network-request-failed":"Sin conexión con Firebase. Revisa tu internet e inténtalo de nuevo.",
    "auth/unauthorized-domain":"Este dominio no está autorizado en Firebase. Añade 'alex-navarro-vi.github.io' en Authentication → Settings → Authorized domains.",
    "auth/popup-blocked":"El navegador bloqueó la ventana de Google. Prueba de nuevo o entra con correo.",
    "auth/popup-closed-by-user":"Cerraste la ventana de Google antes de terminar.",
    "auth/operation-not-supported-in-this-environment":"Tu navegador no permite este método. Abre la página en Chrome o Safari.",
    "auth/cancelled-popup-request":"Se canceló el intento anterior. Inténtalo otra vez.",
    "auth/internal-error":"Error interno de Firebase. Inténtalo de nuevo en unos segundos.",
    "auth/web-storage-unsupported":"Tu navegador bloquea el almacenamiento. Desactiva el modo incógnito o los bloqueadores."
  };
  const base = map[err?.code] || ("Error: "+(err?.message||err?.code||"desconocido"));
  return err?.code ? `${base} [${err.code}]` : base;
}

try{
  if(firebaseConfigured()){
    $("#firebaseNotice").hidden=true;
    initFirebase();
  } else {
    $("#firebaseNotice").hidden=false;
    $("#googleBtn").addEventListener("click",()=>toast("🔧 Firebase aún no conectado: prueba el modo demo o sigue la guía del README","red"));
    $("#emailForm").addEventListener("submit",(e)=>e.preventDefault());
    $("#loginBtn").addEventListener("click",(e)=>{ e.preventDefault(); showAuthError("🔧 Firebase aún no conectado. Prueba el modo demo."); });
    $("#registerBtn").addEventListener("click",()=>showAuthError("🔧 Firebase aún no conectado. Prueba el modo demo."));
  }
}catch(err){
  console.error(err);
  $("#firebaseNotice").hidden=false;
  showAuthError("Error al iniciar: "+err.message);
}
$("#demoBtn").addEventListener("click", enterDemo);
$("#logoutBtn").addEventListener("click", async ()=>{
  if(mode==="firebase" && fb?.auth) await signOut(fb.auth).catch(()=>{});
  exitToLogin();
});

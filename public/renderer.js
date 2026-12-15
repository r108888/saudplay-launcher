const $ = id => document.getElementById(id);
let games=[], installed={}, activeTab="store", storeFilter="all", currentDownloads={};
let wishlist = JSON.parse(localStorage.getItem("saudplay-wishlist") || "[]");
let profile = JSON.parse(localStorage.getItem("saudplay-profile") || '{"name":"Guest Player","bio":"Ready to play.","avatar":"G"}');
let searchTerm = "";
const views = ["store","library","downloads","wishlist","achievements","friends","profile","settings"];
function safe(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(msg){$("toast").textContent=msg;$("toast").classList.remove("hidden");setTimeout(()=>$("toast").classList.add("hidden"),3200);}
function noticeMarkup(msg){return `<div class="notice-line">${safe(msg)}</div>`;}
function isInstalled(g){return !!installed[g.id];}
function hasUpdate(g){return isInstalled(g)&&installed[g.id].version!==g.version;}
function visibleGames(){
 let list=activeTab==="library"?games.filter(isInstalled):activeTab==="wishlist"?games.filter(g=>wishlist.includes(g.id)):games;
 if(activeTab==="store"&&storeFilter==="installed")list=list.filter(isInstalled);
 if(activeTab==="store"&&storeFilter==="available")list=list.filter(g=>!isInstalled(g));
 if(searchTerm)list=list.filter(g=>(g.title+" "+(g.description||"")).toLowerCase().includes(searchTerm));
 return list;
}
function cardHTML(g){
 const ins=isInstalled(g), update=hasUpdate(g), busy=!!currentDownloads[g.id];
 const cover=g.coverUrl?`<img src="${safe(g.coverUrl)}" alt="${safe(g.title)} cover">`:`<div class="cover-placeholder">${safe((g.title||"S")[0].toUpperCase())}</div>`;
 const tag=update?"UPDATE AVAILABLE":ins?"IN LIBRARY":"SAUDPLAY ORIGINAL";
 return `<article class="game-card" data-game="${safe(g.id)}"><div class="cover">${cover}<span class="card-tag">${tag}</span></div><div class="game-info"><div class="game-title">${safe(g.title)}</div><div class="game-desc">${safe(g.description||"A Saudplay original.")}</div><div class="game-meta"><span>${ins?"INSTALLED":"FREE TO PLAY"}</span><span>v${safe(g.version||"1.0.0")}</span></div><div class="game-actions"><button class="game-action" data-action="main" data-id="${safe(g.id)}" ${busy?"disabled":""}>${busy?"WORKING…":update?"UPDATE":ins?"PLAY":"INSTALL"}</button><button class="game-action secondary" data-action="wish" data-id="${safe(g.id)}">${wishlist.includes(g.id)?"♥":"♡"}</button></div><div class="progress"><span id="progress-${safe(g.id)}"></span></div></div></article>`;
}
function renderStore(){
 const list=visibleGames();$("store-grid").innerHTML=list.length?list.map(cardHTML).join(""):`<div class="empty-state"><div class="empty-icon">⌕</div><h2>No games found</h2><p>Try another search or add games to your catalog.</p></div>`;
}
function renderGeneric(){
 const grid=$("generic-grid"), empty=$("empty-state"), downloads=$("downloads-list"), panel=$("feature-panel");
 grid.classList.remove("hidden");empty.classList.add("hidden");downloads.classList.add("hidden");panel.classList.add("hidden");
 let list=visibleGames();
 if(["library","wishlist"].includes(activeTab)){
  grid.innerHTML=list.map(cardHTML).join("");
  if(!list.length){grid.classList.add("hidden");empty.classList.remove("hidden");}
 }else if(activeTab==="downloads"){
  grid.classList.add("hidden");downloads.classList.remove("hidden");
  const entries=Object.entries(currentDownloads);
  downloads.innerHTML=entries.length?entries.map(([id,d])=>`<div class="download-row"><div class="download-cover">${safe((d.title||id)[0])}</div><div class="download-info"><b>${safe(d.title||id)}</b><small>${safe(d.status||"Preparing download")}${d.percent!=null?" · "+d.percent+"%":""}</small><div class="download-progress"><span style="width:${d.percent||0}%"></span></div></div></div>`).join(""):`<div class="empty-state"><div class="empty-icon">⇩</div><h2>No active downloads</h2><p>When you install or update a game, its progress appears here.</p></div>`;
 }else{
  grid.classList.add("hidden");panel.classList.remove("hidden");panel.innerHTML=featureContent(activeTab);
 }
}
function featureContent(tab){
 if(tab==="achievements")return `<h2>Achievements</h2><p>Achievements are planned as account-linked rewards. Once the Saudplay account service is connected, games can unlock achievements and sync them to your profile.</p><div class="feature-grid"><div class="feature-tile"><b>First steps</b><small>Launch your first Saudplay game.</small></div><div class="feature-tile"><b>Collector</b><small>Own five games in your library.</small></div><div class="feature-tile"><b>Completionist</b><small>Unlock every achievement in a game.</small></div></div>${noticeMarkup("These are preview achievement definitions, not yet server-tracked or unlockable.")}`;
 if(tab==="friends")return `<h2>Friends</h2><p>Find other Saudplay players, send friend requests, see who is online and join multiplayer sessions.</p><div class="feature-grid"><div class="feature-tile"><b>Friends list</b><small>Online status and recently played games.</small></div><div class="feature-tile"><b>Friend requests</b><small>Accept, ignore or send requests.</small></div><div class="feature-tile"><b>Game invites</b><small>Invite friends to supported games.</small></div></div>${noticeMarkup("Friends require real online accounts and a backend. Guest mode cannot create or sync friends.")}`;
 if(tab==="profile")return `<div class="profile-hero"><div class="profile-avatar">${safe((profile.name||"G")[0].toUpperCase())}</div><div><h2>${safe(profile.name)}</h2><p>${safe(profile.bio||"Saudplay player")} · Local profile</p></div><button class="game-action profile-edit" id="edit-profile">EDIT PROFILE</button></div><div class="stat-row"><div class="stat"><b>${Object.keys(installed).length}</b><small>GAMES OWNED</small></div><div class="stat"><b>${wishlist.length}</b><small>WISHLIST</small></div><div class="stat"><b>0</b><small>ACHIEVEMENTS</small></div></div>${noticeMarkup("This profile is saved on this PC only. Online profiles and cross-device sync need account services.")}`;
 return `<h2>Settings</h2><p>Customize your launcher and manage your local game installation.</p><div class="feature-grid"><div class="feature-tile"><b>Game location</b><small>Games are installed inside the Saudplay Launcher application data folder.</small></div><div class="feature-tile"><b>Downloads</b><small>Downloads use HTTPS URLs and verify the package SHA-256 hash before extraction.</small></div><div class="feature-tile"><b>Account</b><small>Guest profile is active. Online sign-in is not connected yet.</small></div></div>${noticeMarkup("To publish a catalog, configure SAUDPLAY_CATALOG_URL. See README.md for setup instructions.")}`;
}
function render(){
 $("library-count").textContent=Object.keys(installed).length;
 $("side-name").textContent=profile.name;$("side-avatar").textContent=(profile.name||"G")[0].toUpperCase();
 $("page-title").textContent=activeTab.toUpperCase();
 $("store-view").classList.toggle("hidden",activeTab!=="store");
 $("generic-view").classList.toggle("hidden",activeTab==="store");
 if(activeTab==="store")renderStore();
 else{
  const names={library:["YOUR COLLECTION","Your library","All the games you have installed."],downloads:["DOWNLOAD MANAGER","Downloads","Track your installs and updates."],wishlist:["SAVED FOR LATER","Your wishlist","Games you want to play."],achievements:["YOUR PROGRESS","Achievements","Milestones from your games."],friends:["YOUR COMMUNITY","Friends","Play and connect with other players."],profile:["PLAYER ACCOUNT","My profile","Your Saudplay identity."],settings:["PREFERENCES","Settings","Configure your launcher."]};
  const n=names[activeTab];$("view-eyebrow").textContent=n[0];$("view-title").textContent=n[1];$("view-subtitle").textContent=n[2];renderGeneric();
 }
 document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.tab===activeTab));
}
function openDetails(id){
 const g=games.find(x=>x.id===id);if(!g)return;
 const cover=g.coverUrl?`<img src="${safe(g.coverUrl)}" alt="">`:`<div class="cover-placeholder">S</div>`;
 const ins=isInstalled(g), upd=hasUpdate(g);
 $("modal-content").innerHTML=`<div class="detail-cover">${cover}</div><div class="detail-body"><div class="eyebrow">SAUDPLAY GAME STORE</div><h2>${safe(g.title)}</h2><div class="detail-meta"><span>${ins?"IN YOUR LIBRARY":"AVAILABLE TO INSTALL"}</span><span>VERSION ${safe(g.version||"1.0.0")}</span><span>${safe(g.genre||"PC GAME")}</span></div><p>${safe(g.description||"A game made by Saudplay.")}</p><div class="detail-actions"><button class="primary" id="detail-main">${upd?"UPDATE":ins?"PLAY":"INSTALL"} <span>→</span></button><button class="game-action secondary" id="detail-wish">${wishlist.includes(id)?"REMOVE FROM WISHLIST":"ADD TO WISHLIST"}</button></div></div>`;
 $("game-modal").classList.remove("hidden");
 $("detail-main").onclick=()=>{closeModal();mainAction(id);};
 $("detail-wish").onclick=()=>{toggleWish(id);openDetails(id);};
}
function closeModal(){$("game-modal").classList.add("hidden");}
function toggleWish(id){wishlist=wishlist.includes(id)?wishlist.filter(x=>x!==id):[...wishlist,id];localStorage.setItem("saudplay-wishlist",JSON.stringify(wishlist));render();}
async function mainAction(id){
 const g=games.find(x=>x.id===id);if(!g)return;
 if(isInstalled(g)&&!hasUpdate(g)){try{await window.saudplay.launchGame(id);toast("Launching "+g.title);}catch(e){toast(e.message);}return;}
 currentDownloads[id]={title:g.title,status:"Starting download",percent:0};render();
 try{await window.saudplay.installGame(g);installed=await window.saudplay.getLibrary();delete currentDownloads[id];render();toast(g.title+" is ready to play.");}
 catch(e){delete currentDownloads[id];render();toast("Install failed: "+e.message);}
}
document.addEventListener("click",e=>{
 const nav=e.target.closest("[data-tab]");if(nav){activeTab=nav.dataset.tab;render();return;}
 const action=e.target.closest("[data-action]");if(action){const id=action.dataset.id;if(action.dataset.action==="main")mainAction(id);if(action.dataset.action==="wish")toggleWish(id);return;}
 const card=e.target.closest("[data-game]");if(card)openDetails(card.dataset.game);
 if(e.target.dataset.close)closeModal();
});
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{storeFilter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderStore();}));
$("search-input").addEventListener("input",e=>{searchTerm=e.target.value.toLowerCase().trim();render();});
$("browse-button").onclick=()=>{activeTab="store";render();};
$("empty-store-button").onclick=()=>{activeTab="store";render();};
$("top-profile").onclick=()=>{activeTab="profile";render();};
document.addEventListener("click",e=>{
 if(e.target.id==="edit-profile"){
  const n=prompt("Choose your local display name:",profile.name);if(n&&n.trim()){profile.name=n.trim().slice(0,30);localStorage.setItem("saudplay-profile",JSON.stringify(profile));render();}
 }
});
window.saudplay.onDownloadProgress(d=>{if(currentDownloads[d.gameId]){currentDownloads[d.gameId].percent=d.percent;renderGeneric();}});
window.saudplay.onDownloadStatus(d=>{
 const g=games.find(x=>x.id===d.gameId);if(d.status==="downloading"||d.status==="installing"){currentDownloads[d.gameId]={title:g?.title||d.gameId,status:d.status==="downloading"?"Downloading":"Installing",percent:currentDownloads[d.gameId]?.percent||0};}
 if(d.status==="error")toast(d.error);
 if(d.status==="installed")delete currentDownloads[d.gameId];
 if(activeTab==="downloads")renderGeneric();
});
async function init(){
 try{const [catalog,lib]=await Promise.all([window.saudplay.getCatalog(),window.saudplay.getLibrary()]);games=catalog.games||[];installed=lib||{};if(catalog.message)toast(catalog.message);}
 catch(e){toast("Store could not load: "+e.message);}
 render();
}
init();

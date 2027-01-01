const scenes = {
  launcher: ['Launcher','Super + Space','Pick a highlighted app in the grid. The bottom bar takes you to a workspace.'],
  files: ['Files','Super + E','Home keeps Work, Projects, Documents, Images and Videos together. Try Tiles to open a terminal alongside Files.'],
  tiles: ['Tiles','Super + Enter','The new terminal takes half the screen. The ls command shows the same folders as Files.'],
  calc: ['Calculator','Super + 2','A separate workspace keeps Calculator clear of the first pair of tiles.'],
  terminal: ['Terminal','Super + Enter','Foot opens in the home folder. Change your default terminal and font in Setup.'],
  hub: ['Hub','Super + A','The control center shows themes and wallpaper controls. Choose Theme to see the next palette.'],
  theme: ['Theme','Super + T','The next theme brings a new wallpaper. Choose App grid to compare the launcher.'],
  apps: ['App grid','Super + Space','The launcher picks up the new accent. Choose Setup to see developer defaults.'],
  returning: ['Return','Super + 1','The terminal and Files are still tiled on the first workspace.'],
  setup: ['Setup','Launcher → Setup','Choose your editor, terminal, shell, browser and font. Save profiles for different projects.'],
  welcome: ['Welcome','Live ISO','Choose Try hemOS to explore the live session. The other choices start installation.'],
  desktop: ['Desktop','Esc at Welcome','The drop opens the launcher. The numbers on the bar switch workspaces.']
};
const ids = Object.keys(scenes);
const get = id => document.getElementById(id);
function button(parent, label, action) {
  const el = document.createElement('button');
  el.textContent = label;
  el.onclick = action;
  get(parent).append(el);
  return el;
}
const options = ids.map(id => button('choices', scenes[id][0], () => show(id)));
function target(id,x,y,w,h) {
  const el = button('targets','', () => {
    show(id);
    options[ids.indexOf(id)].focus({preventScroll:true});
  });
  el.title = scenes[id][0];
  el.setAttribute('aria-label','View '+el.title);
  Object.assign(el.style,{left:x/19.2+'%',top:y/10.8+'%',width:w/19.2+'%',height:h/10.8+'%'});
}
const viewport = document.querySelector('.viewport');
function centerCapture() {
  viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
  viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
}
get('zoom').onclick = () => {
  const zoomed = viewport.classList.toggle('zoomed');
  get('zoom').setAttribute('aria-pressed',zoomed);
  get('zoom').textContent = zoomed ? 'Zoom out' : 'Zoom in';
  centerCapture();
};
let current = 0;
function show(id) {
  current = ids.indexOf(id);
  centerCapture();
  const [name,keys,detail] = scenes[id];
  get('name').textContent = name;
  get('keys').textContent = keys;
  get('detail').textContent = detail;
  get('count').textContent = 'SCENE '+String(current+1).padStart(2,'0')+' / '+ids.length;
  get('capture').alt = name+' — '+detail;
  get('full').href = get('capture').src = 'assets/tour/'+id+'.webp';
  options.forEach((el,i) => el.setAttribute('aria-pressed',i===current));
  get('targets').replaceChildren();
  if (id === 'welcome') {
    target('desktop',565,324,790,50);
    return;
  }
  target(id==='launcher'||id==='apps'?'desktop':'launcher',6,1040,56,40);
  ['tiles','calc','hub','setup','desktop'].forEach((dest,i) => target(dest,68+i*44,1040,43,40));
  if (id==='launcher'||id==='apps') {
    for (const [cell,dest] of [[0,'terminal'],[2,'hub'],[6,'theme'],[9,'calc'],[11,'files'],[14,'setup']]) {
      target(dest,554+163*(cell%5),329+92*Math.floor(cell/5),157,86);
    }
  }
}
function step(by) { show(ids[(current+by+ids.length)%ids.length]); }
get('prev').onclick = () => step(-1);
get('next').onclick = () => step(1);
get('tour').onkeydown = e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  step(e.key==='ArrowRight'?1:-1);
  options[current].focus({preventScroll:true});
};
show('launcher');
const video = document.querySelector('video');
for (const [seconds,label] of [[0,'Welcome'],[6,'Launcher'],[15,'Tiling'],[25,'Workspaces'],[35,'Hub'],[43,'Themes'],[55,'Defaults']]) {
  button('chapters','0:'+String(seconds).padStart(2,'0')+'  '+label,()=>{
    video.currentTime = seconds;
    video.play().catch(()=>video.focus());
  });
}
function legacyLinks() {
  if (['#simulator','#features','#usage','#install'].includes(location.hash)) {
    location.replace('kernel.html'+location.hash);
  }
}
legacyLinks();
window.addEventListener('hashchange', legacyLinks);

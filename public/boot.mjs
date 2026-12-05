// Imports are real module loads, including the transitive Three.js dependencies.
export const GAME_MODULES=Object.freeze([
 '/vendor/three.module.js','/vendor/loaders/GLTFLoader.js','/vendor/loaders/DRACOLoader.js','/interpolation.mjs','/stairs.js','/materials.js',
 '/actors.js','/monster-audio.mjs','/soundscape.mjs','/mouse-look.mjs','/keyboard.mjs',
 '/shortcut-lock.mjs','/sky.mjs','/resource-cache.mjs','/touch-controls.mjs','/client.js'
]);
export async function runStartup({load,report,prepare}){
 let progress=0;
 const emit=async(percent,label)=>{
  progress=Math.max(progress,Math.min(99,Math.floor(percent)));
  await report(progress,label);
 };
 await emit(0,'Загрузка игровых файлов…');
 // Each completed import includes parsing and evaluating its dependency graph.
 let completed=0;const modules=await Promise.all(GAME_MODULES.map(async path=>{
  const module=await load(path);
  completed++;await emit(5+completed/GAME_MODULES.length*40,
   'Игровые файлы: '+completed+' / '+GAME_MODULES.length);
  return module;
 }));
 await emit(46,'Подготовка игрового движка…');
 const activate=await prepare(modules.at(-1),emit);
 if(typeof activate!=='function')throw Error('Game startup did not return an activation function');
 await report(100,'Всё готово. Можно играть.');
 activate();
}
function deadline(promise,ms,message){
 let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer));
}
export async function boot(){
 const button=document.querySelector('#join-btn'),panel=document.querySelector('#loading-panel'),bar=document.querySelector('#loading-progress'),label=document.querySelector('#loading-status'),percent=document.querySelector('#loading-percent'),retry=document.querySelector('#loading-retry');
 button.disabled=true;let failed=false;
 const paint=()=>new Promise(resolve=>{let done=false;const finish=()=>{if(!done){done=true;resolve()}};setTimeout(finish,120);requestAnimationFrame(()=>requestAnimationFrame(finish))});
 const report=async(value,message)=>{
  if(failed)return;
  bar.value=value;percent.textContent=value+'%';label.textContent=message;
  panel.dataset.state=value===100?'ready':'loading';
  await paint();
 };
 try{
  await runStartup({
   load:path=>deadline(import(path),60000,'Не удалось загрузить '+path),
   report,
   prepare:(module,emit)=>deadline(module.prepareGame(emit),180000,'Не удалось завершить подготовку игры')
  });
 }catch(error){
  failed=true;console.error('[startup]',error);button.disabled=true;panel.dataset.state='error';
  label.textContent='Не удалось загрузить игру. Проверьте соединение и поддержку WebGL 2.';
  retry.hidden=false;retry.focus();
 }
}

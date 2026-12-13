import {Camera} from './camera.mjs'
import {Motion,layout,newTree,spread,reunite,finishReturn} from './motion.mjs'
import {Scene} from './scene.mjs'
import {bindWish} from './wish.mjs'

const tree=newTree(), motion=new Motion()
const form=document.querySelector('form')
const error=document.querySelector('section')
const scene=new Scene(document.querySelector('canvas'))
const options=new URLSearchParams(location.search)
const monitor=options.get('check')==='1' && document.querySelector('aside')
const preview=options.get('preview')==='1'
if(preview){
  Object.assign(tree,{n:7,lit:true,phase:'shine'})
  const demo=options.get('scatter')==='1'
  if(demo || options.get('effects')==='1') Object.assign(tree,{ribbonTurns:3,snowing:true})
  if(options.get('wish')==='1'){
    tree.phase='idle'
    form.hidden=false
  } else if(demo){
    tree.items=[0,5,4,1,2,5].map((i,k)=>({i,id:k+1,layer:k,fraction:.26,angle:k%2 ? -.48 : .66}))
    tree.nextItemId=tree.items.length+1
    scene.canvas.style.cursor='pointer'
    scene.canvas.addEventListener('click',()=>{
      if(tree.scatter) reunite(tree,performance.now())
      else spread(tree,performance.now())
    })
  }
}
let hands=[], g, last=0, raf

// The check page uses the exact same camera and actions, with read-only feedback.
function showStatus(time) {
  const paths=[...motion.paths.values()]
  const pick=paths.find(p=>p.pick?.locked)?.pick || paths.find(p=>p.pick)?.pick
  const tap=!tree.lit && (paths.find(p=>p.tap?.out)?.tap || paths.find(p=>p.tap)?.tap)
  const lift=motion.lastRoof===time && motion.lift
  const meter=monitor.querySelector('meter')
  monitor.hidden=false
  monitor.querySelector('small').textContent=
    `第 ${tree.n} 层 / 上限 ${Math.max(tree.n,g.max)} 层　·　识别到 ${hands.length} 只手　·　挂饰 ${tree.items.length} 件`+
    `　·　丝带 ${+tree.ribbonTurns.toFixed(2)} 圈`+(tree.snowing?'　·　飘雪中':'')
  meter.hidden=!tap && (!lift || tree.n>=g.max)
  meter.value=tap?.progress ?? lift?.progress ?? 0
  let message
  if (tree.scatter) message=tree.scatter.back!=null ? '粒子正在归位' : '指尖朝上，双手向中间收拢即可归位'
  else if (pick) message=pick.locked ? '已抓住，拖到树外的背景中即可移除' : '对准同一件挂饰，连续停留 2 秒即可抓住'
  else if (hands.length && paths.some(p=>p.trace?.center)) message='正在缠绕，停手即可保留丝带'
  else if (tree.phase==='flying') message='愿望正在飞向星星'
  else if (tree.n && !lift && hands.length===2 && motion.fanReady) message=tree.snowing ? '双掌已就绪，向两侧轻轻展开即可散开' : '双掌已就绪，向外轻展散开，向下挥动飘雪'
  else if (tap?.out) message=tap.signal==='dip' ? '向上回到树尖，点亮星星' : '收回手指，回到树尖'
  else if (tap) message=tap.ready ? '已对准，食指向下轻点再抬回' : '对准树尖，等金色圆环出现'
  else if (paths.some(p=>p.slot!=null)) message='已选中挂饰，向树内滑动'
  else if (tree.n && hands.length===1 && hands[0].label==='Right' && !hands[0].pointing) message='已识别右手，伸出食指、收起其余手指即可画圈'
  else if (tree.n && hands.length===1 && hands[0].pointing) message=hands[0].label==='Right' ? '已识别右手，可在空白处画圈' : '已识别左手，画圈请用右手'
  else if (tree.phase==='shine') message='愿望已抵达'
  else if (tree.n>=g.max) message=tree.lit ? '已到顶，可以许愿' : '已到顶，放下一只手，另一只食指对准树尖'
  else if (lift) message=lift.up ? '已长一层，请双手回落' : '搭尖就绪，请双手一起上抬'
  else if (tree.lit) message='已点亮，可以许愿'
  else if (hands.length===2) message='指尖相靠，手腕分开，搭成 ∧'
  else if (hands.length===1) message=tree.n ? '双手搭尖继续长高，单指对准树尖点星' : '请让两只手和手腕都入镜'
  else message='请让双手入镜，指尖搭成 ∧'
  monitor.querySelector('div').textContent=message
}

function resize() {
  scene.resize(innerWidth,innerHeight)
  g=layout(innerWidth,innerHeight,tree.n)
  motion.reset()
  hands=[]
}
function update(points,time) {
  hands=points
  const layers=tree.n
  motion.update(points,g,tree,time)
  if(layers!==tree.n) g=layout(innerWidth,innerHeight,tree.n)
  form.hidden=!!tree.scatter || !tree.lit || tree.phase!=='idle'
  if (monitor) showStatus(time)
}
function animate(now) {
  if(tree.scatter){
    finishReturn(tree,now)
    if(!tree.scatter && !preview) form.hidden=!tree.lit || tree.phase!=='idle'
  } else if(!motion.dwelling) tree.rotation-=Math.min(80,now-last)*.00017
  last=now
  scene.draw(g,tree,hands,motion,now)
  raf=requestAnimationFrame(animate)
}
const camera=new Camera(update,message=>{
  error.querySelector('p').textContent=message
  error.hidden=false
})
function start() {
  if (preview) return
  error.hidden=true
  camera.start()
}
bindWish(form,tree)
error.querySelector('button').addEventListener('click',start)
addEventListener('resize',resize)
addEventListener('pagehide',()=>{
  cancelAnimationFrame(raf)
  camera.stop()
})
addEventListener('pageshow',event=>{
  if(event.persisted) { resize(); animate(performance.now()); start() }
})
resize()
animate(performance.now())
start()

// Camera gestures don't grant browser permission to play audio.
function mountMusic(button) {
  const audio=new Audio('./jingle-bells.mp3')
  audio.loop=true
  audio.volume=.65
  const label=button.querySelector('span')
  function show(text,playing=false){
    label.textContent=text
    button.classList.toggle('playing',playing)
    button.title='Jingle Bells · '+text
    button.setAttribute('aria-label',text+'《铃儿响叮当》')
  }
  function retry(event){
    if(button.contains(event.target) || event.repeat) return
    play()
  }
  function stopWaiting(){
    document.removeEventListener('click',retry)
    document.removeEventListener('keydown',retry)
  }
  async function play(){
    stopWaiting()
    try {
      await audio.play()
    } catch(error) {
      if(error.name==='NotAllowedError'){
        show('播放音乐')
        document.addEventListener('click',retry)
        document.addEventListener('keydown',retry)
      }
      else if(error.name!=='AbortError') show('重试播放')
    }
  }
  function refresh(){show(audio.muted?'打开声音':'音乐静音',!audio.muted)}
  audio.onplaying=refresh
  audio.onerror=()=>show('重试播放')
  button.onclick=()=>{
    if(!audio.paused){
      audio.muted=!audio.muted
      refresh()
      return
    }
    if(audio.error) audio.load()
    play()
  }
  addEventListener('pagehide',()=>{stopWaiting(); audio.pause()})
  addEventListener('pageshow',event=>{if(event.persisted) play()})
  button.hidden=false
  show('播放音乐')
  play()
}
if(options.get('music')!=='0') mountMusic(document.querySelector('#music'))


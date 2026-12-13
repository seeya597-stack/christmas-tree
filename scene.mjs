import {ornament} from './ornaments.mjs'
import {projectItem,projectRibbon,scatterAmount} from './motion.mjs'
import {drawWish} from './wish.mjs'

const tau=Math.PI*2
const clamp=x=>Math.max(0,Math.min(x,1))
function halo(color,center) {
  const tile=document.createElement('canvas')
  tile.width=tile.height=64
  const ctx=tile.getContext('2d')
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  gradient.addColorStop(0,center)
  gradient.addColorStop(.16,color)
  gradient.addColorStop(.36,color+'58')
  gradient.addColorStop(1,color+'00')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,64,64)
  return tile
}
const fern=halo('#30ee82','#faffb9')
const mint=halo('#77ffea','#ffffff')
const sun=halo('#ffae24','#fffce1')
const berry=halo('#ff294b','#ffd8bf')
const ice=halo('#91dbff','#ffffff')
const glints=[berry,ice,sun,sun,berry,sun]
const spot=(ctx,tile,x,y,size)=>ctx.drawImage(tile,x-size/2,y-size/2,size,size)

// Precompute the light profiles once. The large flare and the distant
// stars share a white core, long axial rays and shorter diagonal rays.
function texture(size,paint,height=size) {
  const tile=document.createElement('canvas')
  tile.width=size
  tile.height=height
  const c=tile.getContext('2d')
  const pixels=c.createImageData(size,height)
  paint(pixels.data)
  c.putImageData(pixels,0,0)
  return tile
}

function flare(size,small=false) {
  const radius=size/3
  const thickness=small ? .032 : .013
  const ray=(a,b,len)=>Math.exp(-Math.abs(a)*4/len-((b/(thickness+.02*Math.abs(a)))**2))
  return texture(size,data=>{
    for(let j=0;j<size;j++) for(let i=0;i<size;i++){
      const x=(i-size/2)/radius, y=(j-size/2)/radius
      const d=Math.sqrt(x*x+y*y)
      const u=(x+y)*.707,v=(x-y)*.707
      const rays=ray(x,y,1.06)+ray(y,x,.8)+.67*(ray(u,v,.48)+ray(v,u,.48))
      const power=(small?1.1:1.9)*(1.5*rays+.21*Math.exp(-5.8*d)+.6*Math.exp(-10*d)+
        1.25*Math.exp(-17*d)+3.3*Math.exp(-d*d/.0035))
      const k=(j*size+i)*4
      const warmth=small?0:.36*Math.exp(-d*d*8)+.05*Math.exp(-d*d)
      data[k]=255*(1-Math.exp(-power-warmth))
      data[k+1]=255*(1-Math.exp(-power*(small ? .74 : .87)-warmth*.6))
      data[k+2]=255*(1-Math.exp(-power*(small ? .34 : .55)-warmth*.15))
      data[k+3]=255
    }
  })
}
const beacon=flare(512),spark=flare(128,true)
const snowflake=texture(32,data=>{
  for(let i=0;i<1024;i++){
    const r=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16
    data.fill(255,i*4,i*4+3)
    data[i*4+3]=255*clamp(1-r*r)**2
  }
})
function star(c,g,t,opacity,impact) {
  c.globalAlpha=opacity
  c.globalCompositeOperation='lighter'
  spot(c,beacon,g.cx,g.starY,3*g.starRadius*(1+.035*Math.sin(t*2)+impact*.48))
  c.globalCompositeOperation='source-over'
  c.globalAlpha=1
}

function randomSequence(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

// An individual spray is a cloud of small Gaussian lights. Caching their
// combined radiance lets the 3D model carry hundreds of thousands of needles.
function spray(rnd,accent) {
  const size=96
  const palette=[[0,70,43],[0,144,74],[5,222,98],[123,240,131],[246,238,105],[255,189,73]]
  const thresholds=accent ? [.07,.21,.32,.52,.83,1] : [.14,.43,.82,.95,.976,1]
  return texture(size,data=>{
    const light=new Float32Array(data.length)
    // More, finer points per cached tile keep branch tips distinct without
    // increasing the number of per-frame draw calls.
    for(let n=0;n<192;n++){
      const a=rnd()*tau, r=39*rnd()**.66
      const x=48+r*Math.cos(a), y=48+r*Math.sin(a)
      const shade=rnd()
      const [red,green,blue]=palette[thresholds.findIndex(limit=>shade<limit)]
      const strength=(.075+rnd()**2.5)*.96
      const sigma=.72+rnd()**2*1.76
      const reach=Math.ceil(2.5*sigma)
      for(let j=Math.floor(y)-reach;j<=y+reach;j++) for(let i=Math.floor(x)-reach;i<=x+reach;i++){
        const f=strength*Math.exp(-.5*((i-x)**2+(j-y)**2)/(sigma*sigma))
        const k=4*(j*size+i)
        light[k]+=f*red
        light[k+1]+=f*green
        light[k+2]+=f*blue
      }
    }
    for(let k=0;k<data.length;k+=4){
      for(let j=0;j<3;j++) data[k+j]=255*(1-Math.exp(-light[k+j]/255))
      data[k+3]=255
    }
  })
}
const rng=randomSequence(420)
const needles=Array.from({length:36},()=>spray(rng,false))
const tips=Array.from({length:12},()=>spray(rng,true))

// Light scattered by the inner needles stays visible through the rotating
// branches, even when the frame budget reduces their sample count.
function foliage(tip) {
  const rnd=randomSequence(721)
  const w=512,h=160
  return texture(w,data=>{
    for(let j=0;j<h;j++){
      // Heights are measured in tier steps, relative to the branch ends.
      const y=1.36-1.92*j/h
      const width=tip ? (1.36-y)/1.36 : 1-.27*Math.max(0,y)
      const fade=tip ? clamp((1.36-y)*6) : clamp((1.08-y)*2.6)
      for(let i=0;i<w;i++){
        const x=i*2/w-1
        const fringe=y+.12*(1-x*x)+.04*Math.sin(23*x)+.025*Math.sin(49*x)
        const edge=clamp((width-Math.abs(x))/.24)*clamp((fringe+.39+.16*(rnd()-.5))*4)
        const lit=Math.exp(-((fringe/.28)**2))
        const grain=(.46+1.08*rnd())*fade*edge
        const k=4*(j*w+i)
        data[k]=grain*(2+21*lit)
        data[k+1]=grain*(32+22*lit+(tip ? 39*clamp(y*1.9) : 0))
        data[k+2]=grain*(15+11*lit+(tip ? 23*clamp(y*1.9) : 0))
        data[k+3]=255
      }
    }
  },h)
}
const interior=foliage(false), crownInterior=foliage(true)

// Curved boughs fan out around the trunk. Each carries both a dark interior
// and a bright drooping edge. The golden angle keeps partial samples balanced.
function tier(layer) {
  const rnd=randomSequence((layer+1)*45971)
  const points=[]
  for(let b=0;b<84;b++){
    const angle=b*2.399963 + rnd()*.09 + layer*1.3
    const len=.91+rnd()*.12, bend=(rnd()-.5)*.47, rise=rnd()*.16
    for(let j=0;j<12;j++){
      const u=(j+rnd())/12
      const r=len*u**.69
      const a=angle+bend*r+(rnd()-.5)*(.56-.34*r)
      const edge=j>=10
      const spread=(rnd()+rnd()+rnd()-1.5)
      const height=(1-r)*1.35+rise-.15+spread*(edge ? .25 : .42)
      const group=edge && rnd()<.72 ? tips : needles
      points.push({x:r*Math.sin(a),z:r*Math.cos(a),height,r,
        tile:group[Math.floor(rnd()*group.length)],brightness:.73+rnd()*.45,
        size:.78+rnd()*.42,phase:rnd()*tau,light:rnd()})
    }
  }
  return points
}

function shine(c,x,y,r) {
  c.beginPath()
  c.moveTo(x,y-r)
  for(const [a,b] of [[r*.68,0],[0,r],[-r*.68,0],[0,-r]]) c.quadraticCurveTo(x,y,x+a,y+b)
  c.fill()
}

function drawRibbon(c,points,front,t,scale,opacity) {
  if(!points.length || !opacity) return
  c.save()
  c.lineCap='round'
  c.lineJoin='round'
  c.beginPath()
  const visible=[]
  let connected=false
  for(let i=1;i<points.length;i++){
    const a=points[i-1], b=points[i]
    if((a.z+b.z>=0)!==front){ connected=false; continue }
    if(!connected) c.moveTo(a.x,a.y)
    c.lineTo(b.x,b.y)
    connected=true
    visible.push(i)
  }
  // The far side is seen faintly through the needles. Only the near side
  // carries the sharp thread and the brighter, moving flecks of gold.
  c.strokeStyle=front?'#ffab19':'#ac721e'
  c.globalAlpha=opacity*(front ? .26 : .06)
  c.lineWidth=scale*5
  c.stroke()
  c.globalAlpha=opacity*(front ? .98 : .21)
  c.lineWidth=scale*1.65
  c.strokeStyle=front?'#fff1a0':'#e29c39'
  c.stroke()
  c.globalCompositeOperation='lighter'
  for(const i of visible){
    const {x,y,z}=points[i]
    const phase=i*2.39996
    const power=.5+.5*Math.sin(phase*7+t*3)
    // Foreshortening packs samples together at each turn and near the tip.
    // Scale light by the projected spacing to keep those curves delicate.
    const spacing=Math.hypot(x-points[i-1].x,y-points[i-1].y)
    c.globalAlpha=opacity*(front ? (.38+.46*power)*clamp(spacing/(3*scale)) : .13*(1+z))
    spot(c,sun,x,y,scale*(8+8*power))
    if(!front) continue
    c.globalAlpha=opacity*(.43+.56*power)
    const d=scale*(5+8*Math.sin(phase*13))
    spot(c,sun,x+d*Math.cos(phase),y+d*Math.sin(phase),scale*(4+7*power))
    if(i%23===0) spot(c,spark,x,y,scale*(24+43*power))
  }
  c.restore()
}

function drawAim(c,g,tap) {
  const r=g.aim*.54
  c.save()
  c.translate(g.cx,g.top)
  const color=tap.out ? '#fff9cf' : tap.ready ? '#ffcd60' : '#9affe3'
  c.strokeStyle=color
  c.lineWidth=2
  c.lineCap='round'
  c.shadowBlur=9
  c.shadowColor=color
  c.beginPath()
  c.arc(0,0,r,0,tau)
  c.stroke()
  if (tap.ready) {
    // A downward mark becomes an upward cue as soon as the dip registers.
    const dir=tap.out ? -1 : 1
    const y=dir*(r+10)
    c.beginPath()
    c.moveTo(-6,y)
    c.lineTo(0,y+dir*5)
    c.lineTo(6,y)
    c.stroke()
  }
  c.restore()
}

// Seed each mote once. A few broad, offset currents give the floating
// particles structure, with nearer particles drifting further and faster.
function current(rnd) {
  const u=rnd()*2-1, band=Math.floor(rnd()*5), phase=rnd()*tau
  const spread=(rnd()+rnd()+rnd()-1.5)*(rnd()<.65 ? .09 : .42)
  const v=.5+.24*Math.sin(u*3.6+band*1.28)+.085*Math.sin(u*5.1+band*.76)+spread
  return {u,v,phase,depth:rnd(),lag:rnd()*.22,bend:(rnd()-.5)*.34}
}

function fly(p,x,y,g,t,amount) {
  const u=clamp((amount-p.lag)/(1-p.lag))
  const f=u*u*(2-u)
  const z=p.depth+.07*Math.sin(t*.62+p.phase)
  const scale=.88+z*.20
  const sway=t*(.35+p.depth*.24)+p.phase
  const dx=g.w*(.5+.46*p.u*scale+.022*Math.cos(sway))-x
  const dy=g.h*(.5+(p.v-.5)*scale+.036*Math.sin(sway))-y
  const curve=p.bend*4*f*(1-f)
  return {x:x+f*dx-curve*dy,y:y+f*dy+curve*dx,z,f}
}

// Sample each decoration's actual silhouette and colors once, then emit
// from that item's own location, including repeated copies of the same icon.
const fragments=new Map()
function ornamentDust(i) {
  if(fragments.has(i)) return fragments.get(i)
  const dots=[], tile=document.createElement('canvas')
  tile.width=tile.height=24
  const c=tile.getContext('2d')
  ornament(c,i,12,12,24)
  const data=c.getImageData(0,0,24,24).data
  for(let k=0;k<576;k++){
    const j=k*4
    if(data[j+3]<100) continue
    const glow=data[j+2]>145 ? ice : data[j+1]<data[j]*.42 ? berry : sun
    dots.push({x:(k%24-11.5)/24,y:(Math.floor(k/24)-11.5)/24,glow})
  }
  if(dots.length) fragments.set(i,dots)
  return dots
}

function accents(tree,g) {
  const rnd=randomSequence(97531), dots=[]
  function add(x,y,glow,size,icon=false){
    const motion=current(rnd)
    if(icon) motion.lag*=.45
    dots.push({x,y,glow,size,motion,icon})
  }
  for(const item of tree.items){
    const obj=projectItem(item,g,tree.rotation)
    for(const dot of ornamentDust(item.i)){
      add(obj.x+dot.x*obj.size,obj.y+dot.y*obj.size,dot.glow,9,true)
    }
  }
  const count=Math.min(1100,Math.ceil(tree.ribbonTurns*210))
  for(let i=0;i<count;i++){
    const p=projectRibbon(g,tree,tree.ribbonTurns*i/count)
    add(p.x,p.y,sun,8)
  }
  if(tree.lit) for(let i=0;i<135;i++){
    const a=rnd()*tau,r=rnd()**2*g.starRadius*.23
    add(g.cx+r*Math.cos(a),g.top+r*Math.sin(a),i%9 ? sun : spark,i%9 ? 12 : 72)
  }
  return dots
}

export class Scene {
  constructor(canvas) {
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{alpha:false})
    this.layers=[]
    this.density=1
    this.sampleFrames=0
    this.sampleTime=0
    const rnd=randomSequence(225)
    this.dust=Array.from({length:1250},()=>[rnd(),rnd(),rnd()])
    this.flakes=Array.from({length:560},()=>[rnd(),rnd(),rnd(),rnd()*tau])
  }
  resize(w,h) {
    this.cloud=null
    this.trails=new Map()
    const ratio=Math.min(devicePixelRatio,2)
    this.canvas.width=Math.round(w*ratio)
    this.canvas.height=Math.round(h*ratio)
    this.ctx.setTransform(ratio,0,0,ratio,0,0)
  }
  draw(g,tree,hands,motion,now) {
    const c=this.ctx,t=now*.001
    c.globalAlpha=1
    c.fillStyle='black'
    c.fillRect(0,0,g.w,g.h)
    if(tree.n) {
      const elapsed=tree.arrived==null ? Infinity : Math.max(0,(now-tree.arrived)/1000)
      if(tree.phase==='shine') this.sky(g,t,elapsed)
      if(tree.snowing) this.snow(g,t,false)
      const paths=[...motion.paths.values()]
      const picks=paths.map(s=>s.pick).filter(Boolean)
      const amount=scatterAmount(tree,now)
      const solid=1-clamp(amount*4)
      this.fir(g,tree,t,picks,amount,solid)
      if(tree.lit && solid){
        // A fingertip tap only wakes the top star. The wider pulse waits
        // for the wish to arrive, and neither effect restarts on a resize.
        this.litAt??=t
        const flash=tree.phase==='idle' ? .56*Math.exp(-(t-this.litAt)*5) : Math.exp(-elapsed*3.6)
        star(c,g,t,solid,flash)
      } else if(!tree.lit) this.litAt=null
      if(tree.n>=3 && solid) {
        const active=new Set(paths.map(s=>s.slot))
        g.slots.forEach(({x,y,tilt},i)=>{
          const hot=active.has(i)
          c.globalAlpha=solid*(hot ? .54+.09*Math.sin(t*6) : .095)
          spot(c,hot ? glints[i] : sun,x,y,g.hit*(hot ? 3.6 : 2.7))
          if(hot){
            c.globalCompositeOperation='lighter'
            for(let k=0;k<18;k++){
              const a=2.4*k+t*.42, r=g.hit*(.69+.42*Math.sin(k*17+t)**2)
              c.globalAlpha=solid*(.45+.4*Math.sin(t*4+k))
              spot(c,k%5 ? glints[i] : spark,x+Math.cos(a)*r,y+Math.sin(a)*r,k%5 ? 10 : g.hit*.68)
            }
            c.globalCompositeOperation='source-over'
          }
          c.globalAlpha=solid
          c.save()
          c.translate(x,y)
          c.rotate(tilt)
          ornament(c,i,0,0,g.hit*(hot?1.65:1.28))
          c.restore()
        })
        c.globalAlpha=1
      }
      if(tree.snowing) this.snow(g,t,true)
      if(tree.phase==='flying') drawWish(c,tree,g,now,sun,spark)
    }
    this.drawTrails(g,hands,motion,now)
    for(const p of hands){
      const path=motion.paths.get(p.id)
      const i=path?.slot
      const tap=!tree.lit && path?.tap
      if(path?.pick?.locked){
        c.globalAlpha=.38
        spot(c,glints[path.pick.i],p.x,p.y,g.hit*2)
        c.globalAlpha=1
        ornament(c,path.pick.i,p.x,p.y,g.hit*1.1)
        continue
      }
      if (tap) drawAim(c,g,tap)
      if(i!=null){
        const y=p.y-g.hit*.47
        c.globalAlpha=.5
        spot(c,glints[i],p.x,y,g.hit*2.2)
        c.globalAlpha=1
        ornament(c,i,p.x,y,g.hit*.92)
      }
      spot(c,tap?.ready||tap?.out||path?.trace?.center?sun:mint,p.x,p.y,44)
      c.fillStyle='#fff'
      shine(c,p.x,p.y,11)
    }
  }
  drawTrails(g,hands,motion,now) {
    const c=this.ctx
    c.globalCompositeOperation='lighter'
    for(const id of this.trails.keys()){
      if(!hands.some(p=>p.id===id)) this.trails.delete(id)
    }
    for(const p of hands){
      const path=motion.paths.get(p.id)
      const i=path?.pick?.locked ? path.pick.i : path?.slot
      const color=i!=null ? glints[i] : path?.trace?.center ? sun : mint
      const x=p.x,y=p.y-(path?.slot!=null ? g.hit*.47 : 0)
      let trail=this.trails.get(p.id)
      if(!trail || now-trail.time>180 || Math.hypot(x-trail.x,y-trail.y)>Math.min(g.w,g.h)*.34){
        trail={x,y,dots:[]}
        this.trails.set(p.id,trail)
      }
      const length=Math.hypot(x-trail.x,y-trail.y)
      const steps=Math.min(18,Math.floor(length/4))
      for(let k=0;k<steps;k++){
        const u=k/steps,phase=now*.041+k*2.4
        trail.dots.push({x:trail.x+(x-trail.x)*u,y:trail.y+(y-trail.y)*u,
          color,phase,birth:now,weight:i!=null ? 1.3 : .82})
      }
      if(steps){trail.x=x;trail.y=y}
      trail.time=now
      while(trail.dots.length && (trail.dots.length>96 || now-trail.dots[0].birth>290)) trail.dots.shift()
      for(const dot of trail.dots){
        const age=(now-dot.birth)/290
        const wobble=age*15
        c.globalAlpha=.84*(1-age)**1.5
        spot(c,dot.color,dot.x+Math.cos(dot.phase)*wobble,dot.y+Math.sin(dot.phase)*wobble-age*6,
          dot.weight*(10+5*Math.sin(dot.phase))*(1-age*.7))
      }
    }
    c.globalAlpha=1
    c.globalCompositeOperation='source-over'
  }
  snow(g,t,front) {
    const c=this.ctx
    const count=Math.min(this.flakes.length,Math.round(60+g.w*g.h/4400))
    for(let i=0;i<count;i++){
      const [u,v,depth,phase]=this.flakes[i]
      if((depth>.73)!==front) continue
      const drift=18*Math.sin(.42*t+phase)+9*Math.sin(.89*t+phase*3)
      const size=3.5*(2.6+7*depth**2)
      const x=u*(g.w+56)-28+drift
      const y=((v+t*(.039+depth*.058))%1)*(g.h+size)-size/2
      c.globalAlpha=.20+.42*depth
      spot(c,snowflake,x,y,size)
    }
    c.globalAlpha=1
  }
  sky(g,t,elapsed) {
    const c=this.ctx
    c.globalCompositeOperation='lighter'
    for(const [u,v,p] of this.dust){
      const x=u*g.w,y=v*g.h
      if(Math.abs(x-g.cx)<Math.max(g.starRadius*.68,(y-g.starY)*g.width(0)/(g.bottom-g.starY)) && y<g.bottom+.5*g.step) continue
      if(g.slots.some(s=>Math.hypot(x-s.x,y-s.y)<g.hit*.82)) continue
      const power=.5+.5*Math.sin(p*637+t*(1.1+u))
      const delay=elapsed<1.6 ? Math.hypot(x-g.cx,y-g.starY)/Math.hypot(g.w*.5,g.h)*.88 : 0
      const rise=clamp((elapsed-delay)*5)
      if(!rise) continue
      if(p<.093){
        c.globalAlpha=rise*(.52+.48*power)
        const flash=clamp(1-(elapsed-delay)*1.8)
        spot(c,spark,x,y,(.13+.50*(p/.093)**3+flash*.48)*g.starRadius)
      } else {
        c.globalAlpha=rise*(.08+.3*power)
        spot(c,sun,x,y,1+p*3.4)
      }
    }
    c.globalAlpha=1
    c.globalCompositeOperation='source-over'
  }
  fir(g,tree,t,picks,amount,solid) {
    // Reduce decorative work first when inference and rendering compete for frames.
    if(!this.sampleTime) this.sampleTime=t
    this.sampleFrames++
    const duration=t-this.sampleTime
    if(duration>=1){
      const fps=this.sampleFrames/duration
      if(!tree.scatter && duration<1.5 && fps<25) this.density=Math.max(.58,this.density-.105)
      if(!tree.scatter && fps>36) this.density=Math.min(1,this.density+.05)
      this.sampleFrames=0
      this.sampleTime=t
    }
    const c=this.ctx, sin=Math.sin(tree.rotation), cos=Math.cos(tree.rotation)
    const objects=tree.items.map(item=>projectItem(item,g,tree.rotation)).sort((a,b)=>a.z-b.z)
    function decorations(front) {
      for(const obj of objects) {
        if ((obj.z>=0)!==front) continue
        const pick=picks.find(p=>p.id===obj.id)
        if(pick?.locked) continue
        c.globalAlpha=solid*(front?1:.26)
        ornament(c,obj.i,obj.x,obj.y,obj.size)
      }
      c.globalAlpha=1
    }
    const breath=.955+.045*Math.sin(t*1.65)
    const unit=Math.sqrt(g.step/88*g.width(0)/366)
    const ribbon=[]
    if(tree.ribbonTurns && solid){
      const samples=Math.min(320,Math.max(40,Math.floor(4800/tree.ribbonTurns)))
      for(let i=0;i<=Math.ceil(tree.ribbonTurns*samples);i++){
        ribbon.push(projectRibbon(g,tree,Math.min(i/samples,tree.ribbonTurns)))
      }
    }
    decorations(false)
    drawRibbon(c,ribbon,false,t,Math.max(.62,unit),solid)
    c.globalCompositeOperation='lighter'
    if(!tree.scatter) this.cloud=null
    else if(this.cloud?.flight!==tree.scatter){
      this.cloud={flight:tree.scatter,dots:accents(tree,g)}
    }
    for(let i=0;i<tree.n;i++){
      const layer=this.layers[i]??={points:tier(i),birth:t}
      if(amount && !layer.flow){
        const rnd=randomSequence(3067+i*583)
        layer.flow=layer.points.map(()=>current(rnd))
      }
      const growth=1-(1-clamp((t-layer.birth)/.52))**3
      const radius=g.width(i)*growth
      const base=g.bottom-i*g.step
      const scaleY=g.step*growth
      const relative=g.width(i)/g.width(0)
      const wave=tree.arrived==null ? 0 : clamp(1-Math.abs((t-tree.arrived/1000)-(tree.n-i)*.075)*4)
      const count=Math.ceil(layer.points.length*relative*this.density)
      const sizeScale=unit/Math.sqrt(this.density)
      const tip=i===tree.n-1
      c.globalAlpha=growth*breath*solid
      if(solid) c.drawImage(tip?crownInterior:interior,g.cx-radius,base-1.36*scaleY,2*radius,1.92*scaleY)
      for(let j=0;j<count;j++){
        const p=layer.points[j]
        const z=p.z*cos-p.x*sin
        const x=g.cx+radius*(p.x*cos+p.z*sin)
        const height=tip ? Math.min(1.36-p.r*1.31,p.height) : p.height
        const y=base-scaleY*(height-.22*z)
        const depth=(z+1)*.5
        const taper=tip ? 1-.56*clamp(height/1.32)**3 : 1
        const intensity=.27+.26*Math.exp(-((height/.32)**2))
        const flicker=.9+.1*Math.sin(p.phase+t*2)
        const alpha=clamp(growth*breath*intensity*p.brightness*(.23+.67*depth)*flicker*(1+.38*wave))
        c.globalAlpha=alpha
        const size=39*sizeScale*taper*p.size*(.94+.12*depth)
        if(amount){
          const q=fly(layer.flow[j],x,y,g,t,amount)
          c.globalAlpha=alpha*(1-q.f)+q.f*(.045+.16*q.z)*flicker
          spot(c,p.tile,q.x,q.y,size*(1+.46*q.f))
          c.globalAlpha=clamp(q.f*(.34+.64*q.z)*flicker)
          spot(c,p.light<.16 ? sun : p.light<.4 ? mint : fern,q.x,q.y,unit*(4+14*q.z))
          if(p.light<.022) spot(c,spark,q.x,q.y,unit*(26+44*q.z))
          if(!solid) continue
        } else spot(c,p.tile,x,y,size)
        // Fine yellow-green highlights along the curved fringe of each tier.
        if(p.r>.87 && z>0){
          const rimY=base+scaleY*(.28*z-.06+.08*Math.sin(p.phase))
          c.globalAlpha=solid*growth*.54*clamp(z*6)*flicker
          spot(c,tips[j%tips.length],x,rimY,sizeScale*26)
        }
        if(p.light<.24 && z>0){
          c.globalAlpha=solid*growth*clamp(z*5)*(.58+.41*Math.sin(p.phase*3+t*2))
          spot(c,p.light<.16 ? sun : mint,x,y,unit*(p.light<.16 ? 12 : 8))
          if(tree.phase==='shine' && p.light<.029){
            c.globalAlpha=solid*growth*clamp(z*5)*(.70+.30*Math.sin(p.phase+t*3))
            spot(c,spark,x,y,unit*(28+36*p.phase/tau))
          }
        }
      }
    }
    if(amount) for(const dot of this.cloud.dots){
      const q=fly(dot.motion,dot.x,dot.y,g,t,amount)
      const dissolve=dot.icon ? 1-solid : clamp(q.f*3)
      c.globalAlpha=dissolve*(.45+.48*q.z)*(.84+.16*Math.sin(t*2+dot.motion.phase))
      spot(c,dot.glow,q.x,q.y,dot.size*unit*(.55+q.z)*(dot.icon ? .6+.4*q.f : 1))
    }
    // Close the small gap left where the last ring tapers to the beacon.
    const crown=this.layers[tree.n-1]
    const progress=1-(1-clamp((t-crown.birth)/.52))**3
    for(let j=0;j<48;j++){
      const p=crown.points[j], f=j/48
      const x=g.cx+g.width(tree.n-1)*.27*f*(p.x*cos+p.z*sin)
      c.globalAlpha=solid*progress*(.21-.12*f)
      const y=g.top+g.step*(1.36*(1-progress)+f*.43)
      spot(c,p.tile,x,y,(10+20*f)*unit)
    }
    c.globalCompositeOperation='source-over'
    c.globalAlpha=1
    if(!tree.lit && solid) {
      c.globalAlpha=solid
      spot(c,fern,g.cx,g.top,17*unit)
      c.globalAlpha=1
    }
    drawRibbon(c,ribbon,true,t,Math.max(.62,unit),solid)
    decorations(true)
  }
}


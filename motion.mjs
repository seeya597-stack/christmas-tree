// Centers and clockwise tilt in the approved 1910 × 915 composition.
const ornamentPositions = [
  [121,562,9], [416,416,-12], [294,715,6],
  [1740,441,11], [1496,525,-10], [1626,687,8]
]

export function layout(w, h, n) {
  const bottom = h * .833, max = Math.min(7, Math.max(5, Math.floor(h * .63 / 62)))
  const capacity = Math.max(n, max)
  const step = (bottom - h * 112/915) / (capacity + .36)
  const radius = Math.min(w * .28, h * .40)
  const width = i => radius * (1 - i / (capacity+.19))
  const top = bottom - (n+.36) * step
  const hit = Math.min(78, w * .075, h * .071)
  const narrow = clamp((1.94-w/h)/.89)
  const slots = ornamentPositions.map(([x,y,degrees], i) => {
    // Pull the inner ornaments outward when less space surrounds the tree.
    const inset = (i<3 ? x : 1910-x) * w/1910
    const room = w/2 - radius * Math.min(1,y/762+.13)
    const limit = room - hit*1.25
    const margin = hit + [.02,.70,.32,.04,.71,.29][i]*(limit-hit)
    const distance = Math.min(limit, inset*(1-narrow)+margin*narrow)
    const shift = i===3 ? -.042 : i===4 ? .014 : 0
    return {x:i<3 ? distance : w-distance, y:(y/915+shift*narrow)*h, tilt:degrees*Math.PI/180}
  })
  const aim = Math.min(70,w*.135,h*.115)
  const starRadius = Math.min(h * 150/915, w*.19)
  const starY = top
  // The highest tier ends in a point, even before the tree reaches full height.
  function surface(layer, fraction) {
    const tip = layer === n - 1
    return width(layer) * (1 - (tip ? (fraction/1.36)**1.4 : .31*fraction))
  }
  return {w,h,bottom,max,step,width,surface,top,starRadius,starY,slots,cx:w/2,hit,aim}
}

export function newTree() {
  return { n:0, items:[], nextItemId:1, lit:false, rotation:0, phase:'idle', ribbonTurns:0, snowing:false, scatter:null }
}

const clamp = v => Math.max(0, Math.min(1, v))

// Only the projection changes. Branches, decoration identities and the
// rotation at release remain the source of truth even after a resize.
const OUT_MS=820, IN_MS=1000
export function scatterAmount(tree,time) {
  const flight=tree.scatter
  if(!flight) return 0
  const u=flight.back==null ? clamp((time-flight.start)/OUT_MS) :
    Math.max(0,flight.turn-Math.max(0,time-flight.back)/IN_MS)
  return u*u*(3-2*u)
}

export function spread(tree,time) {
  if(tree.n && !tree.scatter && tree.phase!=='flying') tree.scatter={start:time}
}

export function reunite(tree,time) {
  const flight=tree.scatter
  if(!flight || flight.back!=null) return
  // Follow a quick inward reversal from the exact current position.
  flight.turn=clamp((time-flight.start)/OUT_MS)
  flight.back=time
}

export function finishReturn(tree,time) {
  if(tree.scatter?.back!=null && time-tree.scatter.back>=IN_MS*tree.scatter.turn) tree.scatter=null
}

// Hit testing and drawing share the current projection, including foreshortening.
export function projectItem(item,g,rotation) {
  const angle=item.angle+rotation
  const z=Math.cos(angle)
  return {...item,z,
    x:g.cx+Math.sin(angle)*g.surface(item.layer,item.fraction),
    y:g.bottom-(item.layer+item.fraction)*g.step,
    size:Math.min(g.step*.82,g.hit*.91)*(1+z*.12)}
}

// Keep the winding count independent of height. Pitch compresses as more
// turns are added and expands again when a new tier grows.
export function projectRibbon(g,tree,turns) {
  const angle=tree.rotation-(tree.ribbonOrigin??0)+turns*2*Math.PI-1.35
  const z=Math.cos(angle)
  const u=turns/Math.max(tree.ribbonTurns,Math.min(3,tree.n))
  const height=(tree.n+.36)*(.065+.855*u)
  const tip=clamp((height-tree.n+1)/1.36)
  const radius=g.width(Math.min(tree.n-1,height))*(1-tip**1.4)*.98
  const sag=Math.min(.34,height*.88)*radius/g.width(0)
  return {x:g.cx+radius*Math.sin(angle),y:g.bottom-g.step*(height-sag*z),z}
}

const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
const slotAt=(p,g)=>g.slots.findIndex(slot=>distance(p,slot)<g.hit)
const PICK_MS=2000
const anchor=(p,time)=>({x:p.x,y:p.y,time})

function nearestItem(p,g,tree) {
  let best, closest=Infinity
  for(const item of tree.items) {
    const obj=projectItem(item,g,tree.rotation)
    if(obj.z<0) continue
    const d=distance(p,obj)
    if(d>obj.size*.68 || d>closest) continue
    // Equal distances use the same depth and insertion order as the canvas.
    if(d===closest && obj.z<best.z) continue
    best=obj
    closest=d
  }
  return best
}

// Use the outline of the overlapping branches, independent of individual
// particles. Dark gaps and rotation must never count as leaving the tree.
function outsideTree(p,g,n) {
  const margin=g.hit*.14
  if(p.y<g.top-margin || p.y>g.bottom+.46*g.step+margin) return true
  const height=Math.max(0,(g.bottom-p.y)/g.step)
  const layer=Math.min(n-1,Math.floor(height))
  const fraction=height-layer
  let radius=g.surface(layer,Math.min(1.36,fraction))
  if(layer<n-1){
    // The next tier's hanging fringe extends into the current one.
    radius=Math.max(radius,g.width(layer+1)*clamp((fraction-.5)/.4))
  }
  return Math.abs(p.x-g.cx)>radius+margin
}

// Keep the branch placement intact until the tracked finger reaches the sky.
function dragItem(state,p,g,tree,time) {
  const pick=state.pick
  const index=tree.items.findIndex(item=>item.id===pick.id)
  if(index<0){
    state.pick=null
    return
  }
  if(!pick.locked){
    const obj=projectItem(tree.items[index],g,tree.rotation)
    if(obj.z<0 || distance(p,obj)>obj.size*.78){
      state.pick=null
      return
    }
    // The finger must stay on this instance for the full dwell. Allow small
    // hand tremors inside the target without resetting the timer.
    if(time-pick.hold.time>=PICK_MS){
      pick.locked=true
      pick.hold=anchor(p,time)
    }
  } else if(distance(p,pick.hold)>g.hit*.32 && outsideTree(p,g,tree.n)) {
    tree.items.splice(index,1)
    state.pick=null
    // Ignore icons crossed by the tail of the same outward stroke.
    state.removedAt=time
  }
}

// Use camera pixels for pose distances, mirrored viewport pixels for target selection.
export function mapHands(result, w, h, videoWidth, videoHeight, previous = []) {
  const available = new Set(previous)
  const mapped = result.landmarks.map((points, i) => {
    const wrist = points[0], base = points[9], finger = points[8]
    const aspect = videoHeight / videoWidth
    const size = Math.max(.025, Math.hypot(wrist.x-base.x, (wrist.y-base.y)*aspect, wrist.z-base.z))
    const x = clamp((.95-finger.x)/.9) * w
    const y = clamp((finger.y-.05)/.90) * h
    const z = (finger.z - points[5].z) / size
    // Relative depth barely changes when the whole hand moves toward the lens.
    // Use projected palm length and width as a separate proximity cue.
    const palm = Math.hypot(wrist.x-base.x,(wrist.y-base.y)*aspect) +
      Math.hypot(points[5].x-points[17].x,(points[5].y-points[17].y)*aspect)
    // The bundled Tasks model already reports Right for the demonstration's
    // right index. Mirror screen coordinates only, never the handedness label.
    const label = result.handedness[i][0].categoryName
    const length=(a,b)=>Math.hypot(points[a].x-points[b].x,(points[a].y-points[b].y)*aspect,
      points[a].z-points[b].z)
    const straight=[5,9,13,17].map(j=>length(0,j+3)>length(0,j+1)+size*.17 &&
      length(j,j+3)>.84*(length(j,j+1)+length(j+1,j+3)))
    // When the palm tilts, the little finger can be foreshortened. Three
    // extended fingers and a spread hand still indicate an open palm.
    const spanRatio=length(8,20)/Math.max(.001,length(5,17))
    const extended=straight.filter(Boolean).length
    const open=extended>=3 && spanRatio>1.02
    const fanning=straight[0] && straight[1] && spanRatio>1.5
    const raised=(wrist.y-base.y)*aspect>size*.18 && (extended>=3 || fanning)
    const match = [...available].sort((a,b) =>
      Math.hypot(a.x-x,a.y-y) - Math.hypot(b.x-x,b.y-y))[0]
    const near = match && Math.hypot(match.x-x,match.y-y) < size*w*1.8
    const prev = near ? match : null
    if (prev) available.delete(prev)
    const smooth = (key,value) => prev ? .32*prev[key] + .68*value : value
    return {
      id:prev?.id, label, open, fanning, raised, pointing:straight[0] && !open,
      x:smooth('x',x), y:smooth('y',y), z:smooth('z',z),
      size, palm:smooth('palm',palm), fx:1-finger.x, fy:finger.y*aspect, wx:1-wrist.x, wy:wrist.y*aspect,
      mx:1-(wrist.x+base.x)/2, my:(wrist.y+base.y)*aspect/2,
      span:size*Math.min(w,h/aspect)
    }
  })
  for (const hand of mapped) {
    if (hand.id == null) hand.id = mapped.some(p=>p.id===0) ? 1 : 0
  }
  return mapped
}

// All distances are fractions of the palm length in the camera image.
const RAISE=.43, LOWER=.32, GAP_MS=240
function roof(a,b,s,holding) {
  if(!b || b.wx-a.wx < s*.65) return false
  const distance=Math.hypot(a.fx-b.fx,a.fy-b.fy)
  const inward=holding ? -.08 : .09
  const rise=holding ? .05 : .20
  return distance < s*(holding ? 1.95 : 1.65) &&
    a.fx-a.wx > s*inward && b.wx-b.fx > s*inward &&
    a.wy-a.fy > s*rise && b.wy-b.fy > s*rise
}

// Store the two heights separately so a jump on just one hand cannot count.
function baseline(a,b,s,up=false) {
  return {left:a.wy,right:b.wy,size:s,up,progress:0}
}

function aimAt(p,time) {
  return {x:p.x,y:p.y,z:p.z,palm:p.palm,time,ready:false,out:false,progress:0}
}

// Keep the target locked through a short excursion. Only a reversal of the
// same signal back to the tree tip completes a tap. Dwell never commits one.
function pointStar(state,p,g,time) {
  const distance=Math.hypot(p.x-g.cx,p.y-g.top)
  const inside=distance<=g.aim
  let tap=state.tap
  if (!tap || (tap.out && time-tap.pressed>1050)) {
    state.tap=inside ? aimAt(p,time) : null
    return false
  }
  const dx=Math.abs(p.x-tap.x), dy=p.y-tap.y
  const travel=Math.hypot(dx,dy)
  const drift=g.aim*.28
  if (distance>g.aim*2 || dx>g.aim*.95 || dy < -g.aim || dy>g.aim*1.8) {
    state.tap=inside ? aimAt(p,time) : null
    return false
  }
  if (!tap.ready && !tap.out && travel>drift) {
    state.tap=inside ? aimAt(p,time) : null
    return false
  }
  const signals={
    depth:(tap.z-p.z)/.16,
    forward:tap.palm>.04 ? (p.palm/tap.palm-1)/.105 : 0,
    dip:dy/Math.max(16,g.aim*.43)
  }
  if (tap.out) {
    const value=signals[tap.signal]
    tap.peak=Math.max(tap.peak,value)
    tap.progress=clamp(1-value/tap.peak)
    return inside && travel<=g.aim*.74 && time-tap.time>=65 &&
      value<=Math.max(.48,tap.peak*.42)
  }
  const signal=Object.keys(signals).reduce((a,b)=>signals[a]>signals[b]?a:b)
  // A fast, clear fingertip push can start immediately. For screen-space
  // motion and whole-hand movement, first establish a stationary aim.
  if ((tap.ready || (signal==='depth' && signals.depth>=1.35)) && signals[signal]>=1) {
    Object.assign(tap,{out:true,signal,pressed:time,peak:signals[signal],progress:0})
  } else if (inside) {
    if (time-tap.time>=100 && travel<=drift) tap.ready=true
    tap.progress=tap.ready ? clamp(signals[signal]) : 0
    if (tap.ready && travel<drift && signals[signal]<.45) {
      // Follow slow baseline drift while waiting, without a periodic timeout.
      for(const key of ['x','y','z','palm']) {
        if(Number.isFinite(p[key]))tap[key]+=(p[key]-tap[key])*.15
      }
    }
  } else if (!tap.ready || dy<=0) state.tap=null
  return false
}

// Fit a circle in camera space, where a user's round gesture stays round
// regardless of the window aspect ratio. Reject lines and backtracking.
const TAU=2*Math.PI
function turn(a,b,center) {
  const ax=a.x-center.x, ay=a.y-center.y, bx=b.x-center.x, by=b.y-center.y
  return Math.atan2(ax*by-ay*bx,ax*bx+ay*by)/TAU
}

function fitArc(points,size) {
  const n=points.length
  if(n<6) return
  let mx=0,my=0
  for(const p of points){ mx+=p.x/n; my+=p.y/n }
  let xx=0,xy=0,yy=0,xr=0,yr=0
  for(const p of points){
    const x=p.x-mx, y=p.y-my, r=x*x+y*y
    xx+=x*x; xy+=x*y; yy+=y*y; xr+=x*r; yr+=y*r
  }
  const det=xx*yy-xy*xy
  if(det<=(xx+yy)**2*.035) return
  const dx=(yy*xr-xy*yr)/(2*det), dy=(xx*yr-xy*xr)/(2*det)
  const radius=Math.sqrt((xx+yy)/n+dx*dx+dy*dy)
  if(radius<size*.29) return
  const center={x:mx+dx,y:my+dy}
  let turns=0, travel=0, error=0
  for(let i=0;i<n;i++){
    const deviation=distance(points[i],center)/radius-1
    if(Math.abs(deviation)>.34) return
    error+=deviation**2
    if(!i) continue
    const step=turn(points[i-1],points[i],center)
    if(Math.abs(step)>.235) return
    turns+=step
    travel+=Math.abs(step)
  }
  if(error/n>.029 || Math.abs(turns)<Math.max(.35,travel*.84)) return
  return {center,radius,turns}
}

function traceCircle(state,p,tree,time) {
  const point={x:p.fx,y:p.fy,time}
  const trace=state.trace
  if(!trace || time-trace.points.at(-1).time>300){
    state.trace={points:[point]}
    return false
  }
  const {points}=trace, last=points.at(-1)
  if(distance(last,point)<p.size*.047) return !!trace.center
  if(trace.interrupted && trace.center && turn(last,point,trace.center)*trace.direction<-.015){
    state.trace={points:[last,point]}
    return false
  }
  trace.interrupted=false
  points.push(point)
  while(time-points[0].time>1900) points.shift()
  if(!trace.center){
    // A sharp change in direction marks the end of an approach or slide.
    // Compare chords long enough that small landmark jitter cannot split a loop.
    for(let i=points.length-2;i>0;i--){
      const pivot=points[i], outgoing=distance(point,pivot)
      if(outgoing<p.size*.22) continue
      if(outgoing>p.size*.5) break
      const before=points.slice(0,i).findLast(q=>distance(pivot,q)>=p.size*.22)
      if(before){
        const dot=(pivot.x-before.x)*(point.x-pivot.x)+(pivot.y-before.y)*(point.y-pivot.y)
        if(dot<.26*distance(pivot,before)*outgoing){
          points.splice(0,i)
          break
        }
      }
    }
    // A straight approach to the drawing area need not be part of the arc.
    let arc
    for(let i=0;i<=points.length-6;i++){
      arc=fitArc(points.slice(i),p.size)
      if(arc){
        points.splice(0,i)
        break
      }
    }
    if(!arc) return false
    // Start on the visible face even when the tree has rotated for a while.
    if(!tree.ribbonTurns) tree.ribbonOrigin=tree.rotation
    Object.assign(trace,arc,{base:tree.ribbonTurns,direction:Math.sign(arc.turns),start:points[0]})
  } else {
    const delta=turn(last,point,trace.center)
    if(Math.abs(distance(point,trace.center)/trace.radius-1)>.5 || Math.abs(delta)>.25){
      state.trace=null
      return false
    }
    trace.turns+=delta
    const arc=fitArc(points,p.size)
    if(arc){
      // Revise the first partial fit as the opposite side of the loop arrives.
      if(points[0]===trace.start) trace.turns=arc.turns
      trace.center=arc.center
      trace.radius=arc.radius
    }
  }
  // A slight tremor cannot undo a strand. Snap near closure without rounding
  // the underlying angles, so there is no accumulated bias over many turns.
  const count=trace.direction*trace.turns
  const whole=Math.round(count)
  tree.ribbonTurns=Math.max(tree.ribbonTurns,trace.base+(Math.abs(count-whole)<.045 ? whole : count))
  return true
}

// Count only the shared downward travel of two wrists within one short wave.
function waveDown(samples,a,b,size,time) {
  while(samples.length && time-samples[0].time>700) samples.shift()
  const last=samples.at(-1)
  if(last && (a.id!==last.a.id || b.id!==last.b.id || time-last.time>GAP_MS)) samples.length=0
  const shared=samples.length ? last.shared+Math.min(a.wy-last.a.wy,b.wy-last.b.wy) : 0
  samples.push({a,b,time,shared})
  return samples.some((start,i)=>{
    if(i+2>=samples.length || time-start.time<80 || shared-start.shared<size*.28) return false
    const downward=(hand,from)=>hand.wy-from.wy>Math.max(.5*size,Math.abs(hand.wx-from.wx)*1.1)
    return downward(a,start.a) && downward(b,start.b)
  })
}

// Use palm centers for the gesture and wrists to distinguish a downward
// wave from fingers straightening while the hands are stationary.
function pairSample(a,b,time) {
  return {left:a.mx??a.wx,right:b.mx??b.wx,ly:a.my??a.wy,ry:b.my??b.wy,
    ax:a.wx,bx:b.wx,ay:a.wy,by:b.wy,s:(a.size+b.size)/2,time,
    ready:(a.raised??a.open) && (b.raised??b.open)}
}

function remember(samples,p,windowMs) {
  if(samples.length && p.time-samples.at(-1).time>300) samples.length=0
  while(samples.length && p.time-samples[0].time>windowMs) samples.shift()
  samples.push(p)
}

function movingApart(samples,p,alternating) {
  // Compare the whole vertical excursion, so a downstroke followed by
  // lifting the hands back up cannot look horizontal at its endpoints.
  let minA=p.ay,maxA=p.ay,minB=p.by,maxB=p.by
  for(let i=samples.length-1;i>=0;i--){
    const start=samples[i]
    minA=Math.min(minA,start.ay);maxA=Math.max(maxA,start.ay)
    minB=Math.min(minB,start.by);maxB=Math.max(maxB,start.by)
    const dt=p.time-start.time, scale=(start.s+p.s)/2
    const left=start.left-p.left, right=p.right-start.right
    // Open palms prime the gesture at any separation. A larger displacement
    // is needed when there was no visible preparation or tracking flickered.
    const primed=start.ready && !alternating
    const threshold=primed ? (dt>=75 ? .27 : .42) : .85
    if(dt<25 || left+right<scale*threshold || Math.min(left,right)<scale*(primed ? .06 : .22)) continue
    const widening=(start.ax-p.ax)+(p.bx-start.bx)
    const drop=Math.max(0,p.ay-start.ay)+Math.max(0,p.by-start.by)
    if(widening<scale*.12 || drop>widening*.74 || maxA-minA+maxB-minB>widening*1.22) continue
    const vertical=Math.abs(p.ly-start.ly)+Math.abs(p.ry-start.ry)
    if(left+right>vertical*.78) return true
  }
  return false
}

function approachingPrayer(samples,a,b,time) {
  if(!a?.size) return false
  if(!b){
    // As the palms overlap, the model may return just one centered hand.
    // Require prior inward travel on BOTH sides before accepting this.
    const last=samples.at(-1)
    if(!last?.closing || time-last.time>200 || a.wy-a.fy<a.size*.45) return false
    return Math.abs((a.mx??a.wx)-(last.left+last.right)/2)<last.s*.5 &&
      Math.abs((a.my??a.wy)-(last.ly+last.ry)/2)<last.s*.8
  }
  if(!b.size) return false
  const p=pairSample(a,b,time), s=p.s
  remember(samples,p,1800)
  // Recognize the approach while both hands are still visible. Touching
  // index fingers with wrists splayed apart belong to the roof gesture.
  const wrists=b.wx-a.wx
  const tips=Math.hypot(a.fx-b.fx,a.fy-b.fy)
  if(p.right-p.left>s*2.3 || wrists>s*2.5 || Math.abs(p.ly-p.ry)>s*1.1 ||
     tips>s*2.4 || a.wy-a.fy<s*.25 || b.wy-b.fy<s*.25 ||
     (wrists>s*1.22 && tips<wrists*.44)) return false
  p.closing=samples.some(start=>{
    const left=p.left-start.left,right=start.right-p.right
    const scale=(start.s+s)/2
    return p.time>start.time && left+right>scale*.26 && Math.min(left,right)>scale*.035
  })
  return p.closing && p.right-p.left<=s*1.7 && wrists<=s*1.95 && tips<=s*1.9
}

export class Motion {
  constructor() { this.reset() }
  reset() {
    this.lift=null
    this.paths=new Map()
    this.lastRoof=-Infinity
    this.wave=[]
    this.lastOpen=-Infinity
    this.pairs=[]
    this.single=null
    this.readyAt=-Infinity
  }

  get fanReady() { return this.last-this.readyAt<200 }

  opening(a,b,time) {
    const prior=this.single
    this.single=a && !b ? {hand:a,time} : null
    if(b){
      if(!a.size || !b.size) return false
      const p=pairSample(a,b,time)
      remember(this.pairs,p,900)
      if(p.ready) this.readyAt=time
      if(!p.ready && !(a.open && b.open) && !(this.fanReady && (a.open || b.open))) return false
      return movingApart(this.pairs,p,false)
    }
    // In a fast fan the two hands can be visible on alternating frames.
    // Only complete a previously observed two-hand gesture.
    if(!a?.label || !prior || time-prior.time>120 || prior.hand.label===a.label ||
      !this.pairs.length || time-this.pairs.at(-1).time>300) return false
    const [left,right]=prior.hand.wx<a.wx ? [prior.hand,a] : [a,prior.hand]
    if(left.label!=='Left' || right.label!=='Right' || left.wx>=.5 || right.wx<=.5) return false
    if(!(left.open && (right.open || right.fanning) || right.open && left.fanning)) return false
    return movingApart(this.pairs,pairSample(left,right,time),true)
  }

  get dwelling() {
    // Keep a deliberate target from rotating out from under a still finger.
    for(const {pick} of this.paths.values()){
      if(pick && !pick.locked && this.last-pick.hold.time>=180) return true
    }
    return false
  }

  update(hands,g,tree,time) {
    if (time-this.last > 350) this.reset()
    const consecutive=this.last===this.lastRoof
    this.last = time
    const [a,b] = hands.slice().sort((p,q)=>p.wx-q.wx)
    const s = b && (a.size+b.size)/2
    if(tree.scatter){
      if(tree.scatter.back==null && approachingPrayer(this.pairs,a,b,time)){
        reunite(tree,time)
        this.reset()
      }
      return
    }
    if(tree.n && tree.phase!=='flying' && this.opening(a,b,time)){
      spread(tree,time)
      this.reset()
      if(b) this.pairs.push(pairSample(a,b,time))
      return
    }
    if (time-this.lastRoof>GAP_MS && (!consecutive || !b)) this.lift=null
    const continuous = !!this.lift
    const palmsOpen=tree.n && a?.open && b?.open
    // Spread palms can point slightly inwards. Reserve the roof gesture
    // for an actual apex, or for a lift already in progress.
    const apart=palmsOpen && Math.hypot(a.fx-b.fx,a.fy-b.fy)>s*1.1
    if ((continuous || !apart) && roof(a,b,s,continuous)) {
      this.lastRoof = time
      this.wave=[]
      this.paths.clear()
      const lift = this.lift ??= baseline(a,b,s)
      const scale=(s+lift.size)/2
      const direction=lift.up ? -1 : 1
      const left=(lift.left-a.wy)*direction/scale
      const right=(lift.right-b.wy)*direction/scale
      const travel=(left+right)/2
      const target=lift.up ? LOWER : RAISE
      lift.progress=clamp(Math.min(travel,Math.min(left,right)*2.5)/target)
      if (travel<0) {
        this.lift=baseline(a,b,s,lift.up)
      } else if (lift.progress>=1) {
        if (!lift.up && tree.n<g.max) tree.n++
        this.lift=baseline(a,b,s,!lift.up)
      }
      return
    }
    if(palmsOpen){
      this.lastOpen=time
      this.paths.clear()
      if(!tree.snowing && time-this.lastRoof>GAP_MS && waveDown(this.wave,a,b,s,time)){
        tree.snowing=true
        this.wave=[]
      }
      return
    }
    // Bridge a short tracking gap without counting it as an open-hand
    // sample. Only a new observation of both open palms can finish the wave.
    if(this.wave.length && a && time-this.lastOpen<=GAP_MS){
      // Keep the wrist path through a blurred palm, but never commit here.
      if(b && (a.open || b.open)) waveDown(this.wave,a,b,s,time)
      this.paths.clear()
      return
    }
    this.wave=[]
    if(tree.n && b && this.fanReady){
      this.paths.clear()
      return
    }
    // A single missing hand can bridge a brief occlusion, never commit a
    // gesture. Losing both cancels a pending raise but retains its release lock.
    const selecting=this.lift && tree.n>=3 && hands.some(p=>slotAt(p,g)>=0 || nearestItem(p,g,tree))
    const pointing=!b && a && tree.n && !tree.lit &&
      (this.paths.get(a.id)?.tap || Math.hypot(a.x-g.cx,a.y-g.top)<=g.aim)
    if (selecting || (!hands.length && !this.lift?.up)) this.lift=null
    // One index fingertip may pass the tree tip when the other hand is
    // occluded. Allow aiming without erasing the two-hand baseline.
    if (this.lift && !pointing) {
      this.paths.clear()
      return
    }
    const next = new Map()
    // Motion blur may hide a finger for a few frames. Retain just the arc,
    // never a pending ornament grab, swipe or tap, across a short gap.
    if(!hands.length){
      for(const [id,{trace,x,y}] of this.paths){
        if(trace && time-trace.points.at(-1).time<=GAP_MS){
          trace.interrupted=true
          next.set(id,{trace,x,y})
        }
      }
    }
    const claimed=new Set([...this.paths.values()].filter(s=>s.pick).map(s=>s.pick.id))
    for (const p of hands) {
      const prev = this.paths.get(p.id)
      const state = prev && Math.hypot(prev.x-p.x,prev.y-p.y)<p.span*2 ? prev : {}
      next.set(p.id,state)
      state.x = p.x
      state.y = p.y
      if (!tree.n) continue
      // After tracking drops mid-arc, a reappearing fingertip can jump right
      // onto an icon. Wait for a stable sample before starting a new swipe.
      if(prev?.trace?.interrupted && prev!==state) state.recovered=time
      const drawing=p.label==='Right' && p.pointing && !state.pick?.locked && state.slot==null
      if(!drawing && state.trace){
        if(!state.pick && state.slot==null && !p.open && time-state.trace.points.at(-1).time<=GAP_MS){
          state.trace.interrupted=true
          if(state.trace.center) continue
        } else state.trace=null
      }
      if(drawing && traceCircle(state,p,tree,time)){
        state.pick=null
        state.tap=null
        continue
      }
      if (tree.n>=3 && state.slot==null) {
        if(state.pick){
          dragItem(state,p,g,tree,time)
          continue
        }
        const i=slotAt(p,g)
        if(state.removedAt!=null){
          if(time-state.removedAt<260 || i>=0) continue
          state.removedAt=null
        }
        if (i>=0) {
          if(state.recovered!=null && time-state.recovered<100) continue
          state.slot=i
          state.trace=null
          state.start=time
          state.tap=null
        } else if(tree.lit || (!state.tap?.out && Math.hypot(p.x-g.cx,p.y-g.top)>g.aim*.54)){
          const item=nearestItem(p,g,tree)
          if(item && !claimed.has(item.id)){
            claimed.add(item.id)
            state.tap=null
            state.pick={id:item.id,i:item.i,hold:anchor(p,time),locked:false}
            continue
          }
        }
      }
      if (state.slot!=null) {
        this.slide(state,p,g,tree,time)
      } else if (!tree.lit && pointStar(state,p,g,time)) {
        tree.lit=true
        for(const path of next.values()) path.tap=null
      }
    }
    this.paths = next
  }

  slide(state,p,g,tree,time) {
    const i=state.slot, dir=i<3 ? 1 : -1
    const dx=(p.x-g.slots[i].x)*dir
    const height=(g.bottom-p.y)/g.step
    const layer=Math.floor(height)
    if (dx < -g.hit || time-state.start>3000 || (p.x-g.cx)*dir>g.hit) {
      state.slot=null
    } else if (dx>g.hit && layer>=0 && layer<tree.n) {
      const fraction=height-layer
      const radius=g.surface(layer,fraction)
      if (Math.abs(p.x-g.cx)>radius) return
      const angle=Math.asin((p.x-g.cx)/radius)-tree.rotation
      tree.items.push({id:tree.nextItemId++,i,layer,fraction,angle})
      state.slot=null
    }
  }
}


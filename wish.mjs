// Sample the painted glyphs locally. Only particle offsets survive submission.
function sample(input) {
  const tile=document.createElement('canvas')
  const rect=input.getBoundingClientRect()
  tile.width=Math.ceil(rect.width)
  tile.height=Math.ceil(rect.height)
  const c=tile.getContext('2d',{willReadFrequently:true})
  const style=getComputedStyle(input)
  c.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily
  c.textBaseline='middle'
  const inset=parseFloat(style.paddingLeft)
  c.fillText(input.value,inset,tile.height/2,Math.max(1,tile.width-inset-parseFloat(style.paddingRight)))
  const pixels=c.getImageData(0,0,tile.width,tile.height).data
  const dots=[]
  for(let y=0;y<tile.height;y++) for(let x=0;x<tile.width;x++){
    const alpha=pixels[(y*tile.width+x)*4+3]/255
    if(alpha>.08) dots.push([x/innerWidth,y/innerHeight,Math.random(),alpha,Math.random()*Math.PI*2,Math.random()])
  }
  return {dots,left:rect.left/innerWidth,top:rect.top/innerHeight}
}

export function bindWish(form,tree) {
  const input=form.querySelector('input')
  form.addEventListener('submit',event=>{
    event.preventDefault()
    if(tree.scatter || !tree.lit || tree.phase!=='idle' || !input.value.trim()) return
    tree.flight={...sample(input),start:performance.now()}
    tree.phase='flying'
    input.value=''
    form.hidden=true
  })
}

const clamp=v=>Math.min(1,Math.max(0,v))
const ease=v=>v*v*(3-2*v)

// The tip moves on a cubic curve. Reproject the path and the glyphs on
// every frame so resizing mid-flight never separates them from the star.
export function wishPath(g,progress) {
  const v=clamp(progress), k=1-v
  const launch=(g.slots[0].y+g.slots[2].y)*.5
  return [g.cx*(1-k*k*(1+.25*v)),g.starY+(launch-g.starY)*(1-v*v*(1.36-.36*v))]
}

export function drawWish(c,tree,g,now,light,spark) {
  const {start,dots,left,top}=tree.flight
  const u=clamp((now-start)/2100)
  const scale=Math.max(.56,Math.min(1.3,g.h/770,g.w/950))
  const draw=(tile,x,y,r)=>c.drawImage(tile,x-r,y-r,r*2,r*2)
  const [x,y]=wishPath(g,u)
  c.save()
  c.globalCompositeOperation='lighter'
  // A narrow white core and two tapered filaments stay local to the
  // shooting star. The rest of the sky is lit only on arrival.
  c.lineCap='round'
  for(let i=1;i<=60;i++){
    const f=i/60, v=u-f*.32
    if(v<0) break
    const [px,py]=wishPath(g,v)
    const [qx,qy]=wishPath(g,v+.32/60)
    c.globalAlpha=(1-f)**1.7
    draw(light,px,py,(9+9*f)*scale)
    c.strokeStyle='#fffbd9'
    c.lineWidth=scale*(.75+2.5*(1-f))
    c.beginPath()
    c.moveTo(px,py)
    c.lineTo(qx,qy)
    c.stroke()
    const width=f*(1-f)*scale*48
    for(const sign of [-1,1]){
      const a=sign*width*Math.sin(f*5-u*7)
      draw(light,px+a,py+a*.6,scale*3.6)
    }
  }
  c.fillStyle='#fffad0'
  for(const [dx,dy,seed,alpha,angle,radius] of dots){
    const k=ease(clamp((u-.035-seed*.14)/.36))
    const [ax,ay]=wishPath(g,u-seed*.29*clamp((1-u)*3))
    const spread=scale*Math.sin(k*2.5)*Math.sin(Math.PI*u)*(17+50*seed)*radius
    const px=(left+dx)*g.w*(1-k)+ax*k+Math.sin(angle+u*6)*spread
    const py=(top+dy)*g.h*(1-k)+ay*k+Math.cos(angle+u*6)*spread-80*scale*k*(1-k)
    c.globalAlpha=alpha*(1-k*.56)
    if(radius>.86 && k>.06) draw(light,px,py,(2+4*seed)*scale)
    else c.fillRect(px,py,1+k*.65,1+k*.65)
  }
  c.globalAlpha=1
  draw(light,x,y,27*scale)
  draw(spark,x,y,76*scale)
  c.restore()
  if(u===1) {
    tree.phase='shine'
    tree.arrived=now
    tree.flight=null
  }
}

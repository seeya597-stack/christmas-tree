// All six materials are painted into the same 100-unit tile at load time.
const palettes = {
  red:['#ffafa0','#fa343d','#95001d','#490314'],
  gold:['#fffeda','#ffd453','#df7907','#713205'],
  ice:['#ffffff','#daffff','#8fcfea','#518eae'],
  cookie:['#ffdc92','#e5984c','#af5220','#783117']
}
const paint = Object.entries(palettes).map(([key,colors]) =>
  `<radialGradient id="${key}" cx=".3" cy=".22" r=".85">${colors.map((color,i) =>
    `<stop offset="${i/3}" stop-color="${color}"/>`).join('')}</radialGradient>`).join('')+`
  <linearGradient id="brass">
    <stop stop-color="#863306"/><stop offset=".12" stop-color="#efa633"/>
    <stop offset=".31" stop-color="#fffcc1"/><stop offset=".46" stop-color="#ffd048"/>
    <stop offset=".77" stop-color="#b34e07"/><stop offset=".94" stop-color="#ffbc41"/>
    <stop offset="1" stop-color="#ffe997"/>
  </linearGradient>
  <linearGradient id="silk" x2=".25" y2="1">
    <stop stop-color="#ffaaa0"/><stop offset=".18" stop-color="#fc4052"/>
    <stop offset=".53" stop-color="#a00122"/><stop offset=".78" stop-color="#e51b39"/>
    <stop offset="1" stop-color="#580019"/>
  </linearGradient>
  <linearGradient id="sugar">
    <stop stop-color="#822432" stop-opacity=".5"/><stop offset=".22" stop-color="white" stop-opacity=".8"/>
    <stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset=".84" stop-color="#710823" stop-opacity=".46"/>
    <stop offset="1" stop-color="#fff" stop-opacity=".2"/>
  </linearGradient>`

function repeat(n,step,body) {
  return Array.from({length:n},(_,i)=>`<g transform="rotate(${step*i} 50 50)">${body}</g>`).join('')
}
const cane='M40 90V30C40 5 74 4 74 30'
const bowSide=`<path d="M42 46Q38 64 14 77L31 78L32 92Q46 83 52 49" fill="url(#silk)"/>
  <path d="M43 56Q39 71 25 76Q43 72 47 55" fill="#ff6971" opacity=".65"/>
  <path d="M49 43C25 25 13 7 7 27C1 51 5 67 24 58L49 48Z" fill="url(#silk)" stroke="#ff6578" stroke-width=".85"/>
  <path d="M44 46C20 34 8 30 10 44C12 54 22 53 44 46" fill="#64031d"/>
  <path d="M12 27Q17 16 36 36Q15 23 12 32M19 55L43 47Q36 54 19 55" fill="#ffab93" opacity=".78"/>`
const bellBody='M12 72C29 59 14 20 50 18C86 20 71 59 88 72Z'
const stripes=Array.from({length:4},(_,i)=>`<path transform="translate(0 ${i*17})"
  d="M32 26Q39 30 48 37V46Q40 38 32 35ZM32 38L48 49V51L32 40Z" fill="#ed1537"/>`).join('')
const shapes=[
  `<g transform="rotate(20 50 50)" fill="none" stroke-linecap="round">
    <path d="${cane}" stroke="#fdf6e6" stroke-width="17"/>
    <path d="M40 27C40 5 74 4 74 30" stroke="#ea1639" stroke-linecap="butt" stroke-width="16" stroke-dasharray="9 8"/>
    ${stripes}
    <rect x="32" y="28" width="16" height="66" fill="url(#sugar)"/>
    <path d="M36 89V30C36 5 71 4 71 29" stroke="#ffffff" opacity=".72" stroke-width="2.6"/>
  </g>`,
  repeat(6,60,`<path fill="none" stroke="#87c7ea" stroke-width="5.5" stroke-linecap="round"
    d="M50 50V9M37 16L50 28 63 16M40 30L50 40 60 30"/>
    <path fill="none" stroke="#fff" stroke-linecap="round" stroke-width="2.7" d="M49 50V8M36 15L49 26 62 15M39 29L49 38 59 29"/>
    <path fill="url(#ice)" d="M50 2L55 9 50 16 45 9Z M50 50L42 35 50 39 58 35Z"/>
    <path stroke="#b9f7ff" stroke-width="2.5" fill="none" d="M50 35L60 32 63 42"/>`)+
  '<circle cx="50" cy="50" r="8" stroke="#ffffff" stroke-width="2" fill="url(#ice)"/>',
  `<rect x="16" y="37" width="68" height="53" fill="url(#red)" rx="4"/>
    <path fill="#62071b" d="M16 44H84V55L16 50Z"/>
    <path fill="url(#brass)" d="M43 40H57V90H43Z"/>
    <rect fill="url(#silk)" x="10" y="29" width="80" height="19" rx="3"/>
    <path fill="url(#brass)" d="M42 29H58V48H42Z"/>
    <path d="M14 32H86M20 86V55" stroke="#fff4bc" opacity=".6" stroke-width="2"/>
    <path fill="none" stroke="url(#brass)" stroke-width="7" d="M50 29C1 38 25-13 50 29C100 37 77-12 50 29Z"/>
    <path fill="url(#brass)" d="M50 26L23 46 34 45 36 51 51 32 70 49 71 44 80 44Z"/>
    <rect x="42" y="22" width="16" height="13" fill="url(#gold)" rx="4"/>`,
  `<path d="M38 39 C8 26 0 48 21 53L32 56 20 77C12 91 31 101 40 87L50 72 61 88C71 101 89 90 80 77L68 56 82 52C102 45 90 26 61 39Z" fill="url(#cookie)"/>
    <circle cx="50" cy="28" r="20" fill="url(#cookie)"/>
    <g fill="#492112"><circle cx="42" cy="29" r="2.6"/><circle cx="58" cy="29" r="2.6"/></g>
    <g fill="#ef5e38"><circle cx="36" cy="34" r="3.4"/><circle cx="64" cy="34" r="3.4"/></g>
    <path stroke="#fff5df" fill="none" stroke-width="3" stroke-linecap="round"
      d="M43 35Q50 43 57 35M20 37Q13 39 18 44T16 51M80 37Q87 39 82 44T84 51M24 74Q31 70 31 78T39 83M76 74Q69 70 69 78T61 83"/>
    <path fill="url(#silk)" d="M50 48Q33 36 38 54L50 51Q67 58 62 42Z"/>
    <circle fill="#188348" cx="50" cy="58" r="4"/><circle fill="url(#red)" cx="50" cy="68" r="4"/>
    <path fill="url(#red)" d="M32 22Q36-11 79 16L58 13 67 20Z"/>
    <path stroke="#fffcf4" stroke-width="7" stroke-linecap="round" d="M31 23L68 19 M78 16h1"/>
    <circle fill="#fff" cx="79" cy="16" r="6"/>
    <path fill="#239346" d="M38 19L30 10 41 14 50 9 44 20Z"/><circle fill="#c00728" cx="42" cy="18" r="3"/>`,
  bowSide+`<g transform="translate(100) scale(-1 1)">${bowSide}</g>
    <rect x="39" y="34" width="22" height="23" rx="8" fill="url(#red)"/>`,
  `<g transform="rotate(14 50 50)">
    <circle cx="50" cy="15" r="9" fill="none" stroke="#f2b339" stroke-width="5"/>
    <path fill="url(#brass)" d="${bellBody}"/>
    <ellipse cx="50" cy="74" rx="41" ry="11" fill="#772a08" stroke="url(#brass)" stroke-width="5"/>
    <circle cx="50" cy="82" r="10" fill="url(#gold)"/>
    <path d="M20 61Q48 52 80 61M23 56Q50 47 77 56" fill="none" stroke="#aa530c" stroke-width="2"/>
    <path d="M20 59Q49 50 80 59M31 47Q32 35 39 30" fill="none" stroke="#fffade" stroke-width="3" stroke-linecap="round"/>
    <path fill="url(#silk)" d="M50 18Q18-6 25 27L50 21Q81 36 73 4Z"/>
    <circle fill="url(#red)" cx="50" cy="19" r="6"/></g>`
]

const icons = shapes.map(shape=>{
  const img=new Image()
  // Rasterize once before the third tier, outside the gesture/render loop.
  const tile=document.createElement('canvas')
  tile.width=tile.height=192
  img.onload=()=>tile.getContext('2d').drawImage(img,0,0)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 100 100"><defs>${paint}</defs>${shape}</svg>`
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  return tile
})

export function ornament(c,i,x,y,size) {
  c.drawImage(icons[i],x-size/2,y-size/2,size,size)
}

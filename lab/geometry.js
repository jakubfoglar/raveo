// A contour is a closed sequence of [x, y, kind]. 0 = control, 1 = corner, 2 = smooth.
export const weights = [300,400,620,900], widths = [85,100,115]
export const mid = (o,w,d) => 'o'+o+'-w'+w+'-wd'+d

function between(values,t) {
  if (values.includes(t)) return [[t,1]]
  const i = values.findIndex(x=>x>t)
  const k = (t-values[i-1])/(values[i]-values[i-1])
  return [[values[i-1],1-k],[values[i],k]]
}

// Match the master spacing and avar mapping used by fontc.
function designWeight(w) {
  if(w<=620) return w
  const mapped = w<=700 ? 400+.9*(w-400) : w<=800 ? 670+1.1*(w-700) : 780+1.2*(w-800)
  return 620+(mapped-598)*280/302
}

export function instance(data, edits, o, w, d) {
  const sources=[]
  for(const [wt,k] of between(weights,designWeight(w))) {
    for(const [wd,t] of between(widths,d)) {
      const id=mid(o,wt,wd)
      sources.push({base:data.masters[id],patch:edits[id],k:k*t})
    }
  }
  const mix=fn=>sources.reduce((s,m)=>s+fn(m)*m.k,0)
  const cache=new Map()
  function glyph(name) {
    if(cache.has(name)) return cache.get(name)
    const get=m=>m.patch?.glyphs?.[name] ?? m.base.glyphs[name]
    const first=get(sources[0])
    let paths=first.paths
    if(sources.length>1) paths=paths.map((path,i)=>path.map(([, ,t],j)=>[
      mix(m=>get(m).paths[i][j][0]),mix(m=>get(m).paths[i][j][1]),t]))
    const all=[...paths]
    for(const [i,[part]] of (first.parts??[]).entries()){
      const [a,b,c,e,x,y]=[1,2,3,4,5,6].map(j=>mix(m=>get(m).parts[i][j]))
      for(const path of glyph(part).paths)
        all.push(path.map(([u,v,t])=>[a*u+c*v+x,b*u+e*v+y,t]))
    }
    const value={paths:all,advance:mix(m=>get(m).advance)}
    cache.set(name,value)
    return value
  }
  const kern=pair=>mix(m=>(m.base.kern[pair]??0)+(m.patch?.kern?.[pair]??0))
  return {glyph,kern}
}

export function segments(path) {
  const first=path.findIndex(n=>n[2])
  if(first<0)return []
  const result=[]
  let curve=[path[first]]
  for(let i=1;i<=path.length;i++){
    const n=path[(first+i)%path.length]
    curve.push(n)
    if(n[2]){result.push(curve);curve=[n]}
  }
  return result
}
function xy([x,y]){return x+','+y}
export function outline(paths) {
  return paths.map(p=>{
    const curves=segments(p)
    if(!curves.length)return ''
    return 'M'+xy(curves[0][0])+curves.map(c=>(c.length===4?'C':'L')+c.slice(1).map(xy).join(' ')).join('')+'Z'
  }).join('')
}

export function move(path,i,x,y,lock) {
  const at=j=>path[(i+j+path.length)%path.length], node=at(0)
  const dx=x-node[0],dy=y-node[1]
  function align(p,q,r,project) {
    const vx=p[0]-q[0],vy=p[1]-q[1],l=Math.hypot(vx,vy)
    if(!l)return
    const a=r[0]-q[0],b=r[1]-q[1]
    const t=project?Math.min(0,(a*vx+b*vy)/(l*l)):-Math.hypot(a,b)/l
    r[0]=Math.round(q[0]+t*vx);r[1]=Math.round(q[1]+t*vy)
  }
  node[0]=x;node[1]=y
  for(const j of [-1,1]){
    const near=at(j),far=at(2*j)
    if(node[2]&&!near[2]){near[0]+=dx;near[1]+=dy}
    if(!lock)continue
    if(!node[2]&&near[2]===2){
      if(!far[2])align(node,near,far,false)
      else align(far,near,node,true)
    }
    if(node[2]&&near[2]===2&&!far[2])align(node,near,far,false)
  }
  if(node[2]===2&&lock){
    for(const j of [-1,1])if(at(j)[2]&&!at(-j)[2])align(at(j),node,at(-j),false)
  }
}

// Sample signed curvature and integrate area. Values are optical diagnostics in font units.
export function inspect(paths,showComb=false){
  let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity,ink=0,comb='',kinks=0
  for(const p of paths){
    for(const [i,b] of p.entries())if(b[2]===2){
      const a=p[(i+p.length-1)%p.length], c=p[(i+1)%p.length]
      const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-b[0],v=c[1]-b[1]
      if(Math.abs(Math.atan2(x*v-y*u,x*u+y*v))>Math.PI/90)kinks++
    }
    for(const curve of segments(p)){
      const [a,b,c,d]=curve
      let last=a
      const samples=d?36:1
      for(let j=1;j<=samples;j++){
        const t=j/samples,s=1-t
        const [x,y]=d?[0,1].map(i=>s**3*a[i]+3*s*s*t*b[i]+3*s*t*t*c[i]+t**3*d[i]):b
        xMin=Math.min(xMin,x);xMax=Math.max(xMax,x);yMin=Math.min(yMin,y);yMax=Math.max(yMax,y)
        ink+=last[0]*y-last[1]*x;last=[x,y]
        if(showComb&&d&&j%3===0){
          const [u,v]=[0,1].map(i=>3*(s*s*(b[i]-a[i])+2*s*t*(c[i]-b[i])+t*t*(d[i]-c[i])))
          const [du,dv]=[0,1].map(i=>6*(s*(c[i]-2*b[i]+a[i])+t*(d[i]-2*c[i]+b[i])))
          const l=Math.hypot(u,v)||1
          const length=Math.max(-195,Math.min(195,23000*(u*dv-v*du)/l**3))
          comb+='M'+x+','+y+'l'+(v/l*length)+','+(-u/l*length)
        }
      }
    }
  }
  return {xMin,xMax,yMin,yMax,kinks,comb,ink:Math.abs(ink/2)}
}

// Nonzero winding gives continuous ink runs even through overlaps in outlines like e.
export function runs(paths,axis,value) {
  const crossings=[]
  for(const path of paths)for(const [a,b,c,d] of segments(path)){
    let last=a
    const steps=d?64:1
    for(let i=1;i<=steps;i++){
      const t=i/steps,s=1-t
      const next=d?[0,1].map(j=>s**3*a[j]+3*s*s*t*b[j]+3*s*t*t*c[j]+t**3*d[j]):b
      const sign=Number(next[axis]>value)-Number(last[axis]>value)
      if(sign){
        const k=(value-last[axis])/(next[axis]-last[axis])
        crossings.push([last[1-axis]*(1-k)+next[1-axis]*k,sign])
      }
      last=next
    }
  }
  let level=0,start
  const result=[]
  for(const [x,sign] of crossings.sort((a,b)=>a[0]-b[0])){
    if(!level)start=x
    level+=sign
    if(!level)result.push([start,x])
  }
  return result
}

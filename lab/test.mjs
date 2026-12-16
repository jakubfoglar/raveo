// Run with node lab/test.mjs after generating the two baselines.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {instance, inspect, move, outline, runs} from './geometry.js'

const contour=[[0,0,1],[10,0,1],[10,20,1],[0,20,1]]
assert.deepEqual(runs([contour],1,5),[[0,10]])
assert.deepEqual(runs([contour],0,5),[[0,20]])
const curve=[[-30,0,0],[0,0,2],[60,0,0],[100,0,1]]
move(curve,0,0,30,true)
assert.deepEqual(curve[2],[0,-60,0])
move(curve,1,7,10,true)
assert.deepEqual(curve[0],[7,40,0])
assert.deepEqual(curve[2],[7,-50,0])

// Tangents alone miss pinched bowls. Compare signed endpoint curvatures
// at the two bowls, the shoulder and the counter, allowing grid rounding.
function checkCurvature([outer,inner],location){
  for(const [path,joins] of [[outer,[2,9,12,19,40]],[inner,[7,10]]]){
    for(const i of joins){
      const [x,y]=path[i]
      const curvature=dir=>{
        const [a,b]=path.at((i+dir)%path.length)
        const [u,v]=path.at((i+dir*2)%path.length)
        return dir*((a-x)*(v-y)-(b-y)*(u-x))/Math.hypot(a-x,b-y)**3
      }
      const ratio=curvature(-1)/curvature(1)
      assert.ok(ratio>=1/1.3&&ratio<=1.3,location+' curvature at '+i+' ratio '+ratio)
    }
  }
}

for(const cut of ['roman','italic']){
  const data=JSON.parse(readFileSync(new URL('../build/lab/'+cut+'/base.json',import.meta.url)))
  let checked=0
  for(const o of [14,32])for(const w of [300,350,400,520,620,730,810,900])for(const d of [85,92,100,107,115]){
    const style=instance(data,{},o,w,d)
    for(const [c,name] of Object.entries(data.chars)){
      const g=style.glyph(name)
      const location=[cut,c,o,w,d].join(' ')
      assert.doesNotMatch(outline(g.paths),/NaN|undefined/,location)
      if(/[a-zA-Z0-9]/.test(c))assert.equal(inspect(g.paths).kinks,0,location)
      if(c==='a')checkCurvature(g.paths,location)
      checked++
    }
  }
  const master=data.masters['o32-w620-wd115']
  const {paths,advance}=structuredClone(master.glyphs.a)
  paths[0][19][1]+=20
  const edits={'o32-w620-wd115':{glyphs:{a:{paths,advance}},kern:{ra:8}}}
  const before=instance(data,{},32,510,115)
  const after=instance(data,edits,32,510,115)
  assert.equal(after.kern('ra')-before.kern('ra'),4)
  for(const c of 'aá'){
    const n=data.chars[c]
    assert.equal(after.glyph(n).paths[0][19][1]-before.glyph(n).paths[0][19][1],10)
  }
  console.log(cut,checked,'glyph previews checked')
}

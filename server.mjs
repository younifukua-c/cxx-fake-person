import {createServer} from 'node:http'
import {cameraCard} from './camera-card.mjs'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {gameFile,available} from './portrait-studio/game-assets.mjs'

const types = {'.json':'application/json; charset=utf-8', '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png','.strand':'application/octet-stream'}
types['.mp3']='audio/mpeg'
types['.jpg']='image/jpeg'
types['.glb']='model/gltf-binary'
const helpers=new Set(['/three/loaders/GLTFLoader.js','/three/utils/BufferGeometryUtils.js'])
const port = Number(process.env.PORT || 2050)
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if(path==='/camera'||path.startsWith('/camera/')){
      try{await cameraCard(req,res,path)}
      catch{if(!res.headersSent)res.writeHead(400);res.end()}
      return
    }
    const check=path.match(/^\/cast\/([\w-]+)\.json$/)
    if(check){
      const ready=await available(check[1])
      res.writeHead(200,{'Content-Type':types['.json'],'Cache-Control':'no-store'}).end(JSON.stringify({ready}))
      return
    }
    let file = path === '/' ? 'public/index.html' : 'public' + path
    if (/^\/src\/(?:(?:(?:core|ui|render)\/)?[\w-]+\.js|stories\/[\w-]+\.json)$/.test(path)) file = path.slice(1)
    if (/^\/three\/(three.core|three.module).js$/.test(path)) file = 'node_modules/three/build/' + path.split('/').pop()
    if(helpers.has(path))file='node_modules/three/examples/jsm/'+path.slice(7)
    if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..') || !types[extname(file)]) throw Error()
    const data = await readFile(gameFile(path)??new URL(file, import.meta.url))
    const bytes=helpers.has(path)?Buffer.from(data.toString().replaceAll("from 'three'","from '/three/three.module.js'")):data
    res.writeHead(200, {'Content-Type': types[extname(file)], 'Content-Length':bytes.length, 'Cache-Control':'no-cache'})
    res.end(bytes)
  } catch { res.writeHead(404).end() }
})
server.listen(port,'127.0.0.1',()=>console.log('Pineveil Manor | http://127.0.0.1:'+port+'/'))

import http from 'node:http';
import fs from 'node:fs/promises';
const port=Number(process.env.PORT||4173);
const server=http.createServer(async(req,res)=>{if(req.url==='/'||req.url.startsWith('/index.html')){try{const html=await fs.readFile('dist/index.html');res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);}catch(e){res.writeHead(500);res.end(e.message);}}else{res.writeHead(404);res.end('Not found');}});
server.listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));

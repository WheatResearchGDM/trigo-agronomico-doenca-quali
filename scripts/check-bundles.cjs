const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({console,setTimeout,clearTimeout,Uint8Array,ArrayBuffer,Date});context.window=context;
const html=fs.readFileSync('dist/index.html','utf8');
for(const id of ['sheet-reader','sheet-writer']){
 const source=html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>'))[1];
 try{vm.runInContext(source,context);console.log(id,{keys:Object.keys(context.XLSX),version:context.XLSX.version});}catch(e){console.error(id,e.stack.slice(0,1000));}
}

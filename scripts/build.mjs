import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),C=require('../src/core.js');
const legacy=JSON.parse(await fs.readFile('reference/legacy-data.json','utf8'));
let html=await fs.readFile('src/shell.html','utf8');
const inputs={FONT:'src/font.css',STYLE:'src/style.css',READER:'vendor/sheetjs-0.20.3.min.js',WRITER:'vendor/xlsx-js-style-1.2.0.js',CORE:'src/core.js',IO:'src/io.js',APP:'src/app.js',OFL:'vendor/Montserrat-OFL.txt'};
for(const [name,path]of Object.entries(inputs)){let content=await fs.readFile(path,'utf8');if(['READER','WRITER','CORE','IO','APP'].includes(name))content=content.replace(/<\/script/gi,'<\\/script').replace(/\/\/# sourceMappingURL=.*$/gm,'');html=html.replace(`/*__${name}__*/`,()=>content);}
html=html.replace('/*__DATA__*/',()=>JSON.stringify(C.freshState(legacy)).replace(/</g,'\\u003c'));
const licenses='SheetJS 0.20.3\n'+await fs.readFile('vendor/SheetJS-LICENSE.txt','utf8')+'\n\nxlsx-js-style 1.2.0\n'+await fs.readFile('vendor/xlsx-js-style-LICENSE.txt','utf8');
html=html.replace('/*__LICENSES__*/',()=>licenses);
if(/\/\*__[A-Z]+__\*\//.test(html))throw Error('Unresolved build marker');
await fs.mkdir('dist',{recursive:true});await fs.writeFile('dist/index.html',html);await fs.writeFile('index.html',html);
console.log(`Built self-contained HTML (${Buffer.byteLength(html)} bytes), ${legacy.rows.length} genotypes.`);

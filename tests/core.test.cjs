const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const C=require('../src/core.js'),IO=require('../src/io.js');
const Reader=require('../vendor/sheetjs-0.20.3.min.js');
const vm=require('node:vm'),writerContext=vm.createContext({console,Buffer,setTimeout,clearTimeout,Uint8Array,ArrayBuffer,Date});
vm.runInContext(fs.readFileSync('vendor/xlsx-js-style-1.2.0.js','utf8'),writerContext);
const Writer=writerContext.XLSX;
const legacy={id:'fixture',title:'Matriz de teste',subtitle:'Dados sintéticos',groups:['AGRONÔMICO','FITOSSANITÁRIO','QUALIDADE'],headers:C.COLUMNS.filter(c=>c.index<17).map(c=>c.label),rows:Array.from({length:32},(_,i)=>({experimental:i===22||i===24,cells:[String(i+1),'TESTE_'+String(i+1).padStart(2,'0'),110-i,5500-i*25,i%2?'M':'P',i%4+6,6,7,6,5,7,6,5,7,'Clara','Pão','Boa']}))};
const fresh=()=>C.freshState(legacy);
test('GID fica no Excel e no backup, preserva zeros e não vira coluna da matriz',()=>{
 const state=fresh();
 const template=IO.workbook(state,{template:true},Writer);
 assert.equal(template.Sheets.Dados.C1.v,'GID');
 state.rows[0].gid='000123';
 const book=IO.workbook(state,{scope:'all'},Writer);
 assert.equal(book.Sheets.Dados.C2.t,'s');
 const read=IO.readWorkbook(Writer.write(book,{type:'buffer',bookType:'xlsx'}),Reader);
 const preview=C.importPreview(state,read.table,{scale:read.scale,mode:'replace',columnMap:read.columnMap});
 assert.deepEqual(preview.errors,[]);
 assert.equal(preview.rows[0].gid,'000123');
 const incoming=[['GENÓTIPO','GID','Acam'],[state.rows[0].genotype,'',6]];
 assert.equal(C.importPreview(state,incoming,{scale:'comercial'}).rows[0].gid,'000123');
 assert.equal(C.importPreview(state,incoming,{scale:'comercial',eraseBlanks:true}).rows[0].gid,undefined);
 assert.equal(C.validateState(state).rows[0].gid,'000123');
 assert(!C.visibleColumns(state).some(c=>c.id==='gid'));
});
test('busca múltiplos genótipos e reconhece as duas grafias de Pão/Melhor',()=>{
 const state=fresh();
 state.search=' teste_01, , TESTE_32, inexistente ';
 assert.deepEqual(C.viewRows(state).map(r=>r.genotype),['TESTE_01','TESTE_32']);
 state.filters.genotype={query:'teste_32, teste_20'};
 assert.deepEqual(C.viewRows(state).map(r=>r.genotype),['TESTE_32']);
 for(const id of ['reologia','panificacao']){
   assert(C.knownCategory(id,'Pão/Melhor'));
   assert.equal(C.color(state,id,'Pão/Melhor'),C.color(state,id,'Pão/Melhorador'));
 }
});
test('migra backups v2 e preserva notas, identificações e ordem das linhas',()=>{
 const state=fresh();
 state.version=2;
 state.headers.brus='Brus.';
 delete state.columnOrder;
 delete state.hiddenColumns;
 for(const c of C.COLUMNS.filter(c=>c.index>=17)){
   delete state.headers[c.id];
   state.rows.forEach(r=>delete r[c.id]);
 }
 const restored=C.validateState(state);
 assert.equal(restored.headers.brus,'Brus.E.');
 assert.equal(restored.rows[0].brus,state.rows[0].brus);
 assert.equal(restored.rows[0].dee,null);
 assert.deepEqual(restored.rows.map(r=>r.id),state.rows.map(r=>r.id));
});
test('gradientes fixos, novas notas reversíveis e preferências de coluna',()=>{
 const state=fresh();
 const [low,high]=state.rows;
 for(const id of ['dee','estat','prot']){low[id]=10;high[id]=30;}
 high.brusF=7.5;
 assert.equal(C.color(state,'dee',30),'#e8a29a');
 assert.equal(C.color(state,'estat',30),'#e8a29a');
 assert.equal(C.color(state,'prot',30),'#66ad78');
 C.switchScale(state,'pesquisa');
 assert.equal(C.displayValue(high,'dee',state.scale),30);
 assert.equal(C.displayValue(high,'estat',state.scale),30);
 assert.equal(C.displayValue(high,'prot',state.scale),30);
 assert.equal(C.displayValue(high,'brusF',state.scale),2.5);
 assert.equal(C.color(state,'dee',30),'#e8a29a');
 state.columnOrder.unshift(state.columnOrder.pop());
 state.hiddenColumns=['dee'];
 const columns=C.visibleColumns(C.validateState(state));
 assert.deepEqual(columns.slice(0,2).map(c=>c.id),['genotype','prot']);
 assert(!columns.some(c=>c.id==='dee'||c.id==='originalId'));
 assert.equal(IO.csv(state).split('\r\n')[0].split(';')[1],'"Prot."');
});
test('preserva todos os 32 materiais, identificações, destaques e migra somente as seis doenças',()=>{
 const s=fresh();assert.equal(s.rows.length,32);assert.equal(s.rows.filter(r=>r.experimental).length,2);
 s.rows.forEach((r,i)=>{assert.equal(r.experimental,legacy.rows[i].experimental);C.COLUMNS.filter(c=>c.index<17).forEach(c=>{const j=c.index;const v=c.type==='text'?legacy.rows[i].cells[j]:C.parseNumber(legacy.rows[i].cells[j]);assert.equal(r[c.id],C.DISEASES.includes(c.id)?C.inverse(v):v);});});
 assert.equal(s.rows[0].gib,4);assert.equal(s.rows[0].acam,6);
});
test('apenas quinze colunas conversíveis; 8 ↔ 2 e 7,5 ↔ 2,5; troca nunca muta os dados',()=>{
 const s=fresh(),before=C.clone(s.rows);assert.equal(C.SCORES.length,15);const r=s.rows[0];r.acam=8;r.gib=7.5;const canonical=C.clone(s.rows);
 assert.equal(C.displayValue(r,'acam','pesquisa'),2);assert.equal(C.displayValue(r,'gib','pesquisa'),2.5);
 for(let i=0;i<50;i++){C.switchScale(s,'pesquisa');C.switchScale(s,'comercial');}assert.deepEqual(s.rows,canonical);
 C.COLUMNS.filter(c=>!C.SCORES.includes(c.id)).forEach(c=>assert.equal(C.displayValue(r,c.id,'pesquisa'),before[0][c.id]));
 assert.equal(C.inverse(7.1),2.9);assert.equal(C.inverse(2.9),7.1);
});
test('parseia pt-BR, decimais de ponto não ambíguos e vazios sem arredondar',()=>{
 for(const [input,output]of [['106,3',106.3],['5.377,2',5377.2],['6,5',6.5],['106.3',106.3],['1,2345678901234567',1.2345678901234567],['',null],['  ',null],[null,null],[0,0]])assert.equal(C.parseNumber(input),output);
 for(const v of ['5.377','abc','5,3x','1,2,3','Infinity'])assert.throws(()=>C.parseNumber(v));
});
test('edição valida notas, preserva o último valor válido e converte entrada em pesquisa',()=>{
 const s=fresh(),id=s.rows[0].id,old=s.rows[0].gib;assert.throws(()=>C.editCells(s,[{rowId:id,columnId:'gib',value:'10'}]));assert.equal(s.rows[0].gib,old);
 C.switchScale(s,'pesquisa');C.editCells(s,[{rowId:id,columnId:'gib',value:'2,5'}]);assert.equal(s.rows[0].gib,7.5);
 C.editCells(s,[{rowId:id,columnId:'rdYield',value:'5.377,2'}]);assert.equal(s.rows[0].rdYield,5377.2);
 C.editCells(s,[{rowId:id,columnId:'gib',value:''}]);assert.equal(s.rows[0].gib,null);assert.throws(()=>C.editCells(s,[{rowId:id,columnId:'genotype',value:'  '}]));
});
test('colagem em bloco é atômica e aceita renomes simultâneos sem trocar dados de linhas',()=>{
 const s=fresh(),a=s.rows[0],b=s.rows[1],before=C.clone(s.rows);
 assert.throws(()=>C.editCells(s,[{rowId:a.id,columnId:'acam',value:'7,5'},{rowId:b.id,columnId:'gib',value:'99'}]));assert.deepEqual(s.rows,before);
 C.editCells(s,[{rowId:a.id,columnId:'genotype',value:b.genotype},{rowId:b.id,columnId:'genotype',value:a.genotype}]);assert.equal(s.rows[0].rdYield,a.rdYield);assert.equal(s.rows[1].rdYield,b.rdYield);
});
test('inclusão, exclusão e desfazer preservam dados, destaque, identificação e posição',()=>{
 const s=fresh(),old=C.clone(s.rows);assert.throws(()=>C.addRow(s,' '+s.rows[0].genotype.toLowerCase()+' '));assert.throws(()=>C.addRow(s,''));
 const r=C.addRow(s,'Novo material');assert.equal(r.originalId,'33');assert(C.COLUMNS.slice(2).every(c=>r[c.id]===null));
 const removed=C.clone(s.rows[22]);C.deleteRow(s,removed.id);assert.equal(s.rows.length,32);assert.deepEqual(C.undoDelete(s),removed);assert.deepEqual(s.rows.slice(0,32),old);
});
test('setas trocam linhas inteiras visíveis e mantêm a ordem relativa de ocultos',()=>{
 const s=fresh(),original=C.clone(s.rows);s.onlyExperimental=true;const visible=C.viewRows(s);assert.equal(visible.length,2);
 C.moveRow(s,visible[0].id,1);assert.deepEqual(C.viewRows(s),[visible[1],visible[0]]);assert.deepEqual(s.rows.filter(r=>!r.experimental),original.filter(r=>!r.experimental));
 assert.deepEqual(s.rows.find(r=>r.id===visible[0].id),visible[0]);C.moveRow(s,visible[0].id,-1);assert.deepEqual(s.rows,original);
 s.sort={id:'rdIndex',direction:'desc'};assert.throws(()=>C.moveRow(s,visible[0].id,1));
});
test('ordenação numérica, estável, vazios ao final e retorno à ordem manual',()=>{
 const s=fresh(),manual=s.rows.map(r=>r.id);s.rows[0].rdIndex=9;s.rows[1].rdIndex=100;s.rows[2].rdIndex=null;s.rows[3].rdIndex=9;
 s.sort={id:'rdIndex',direction:'asc'};let view=C.viewRows(s);assert.equal(view[0].id,s.rows[0].id);assert.equal(view[1].id,s.rows[3].id);assert.equal(view.at(-1).id,s.rows[2].id);
 s.sort.direction='desc';assert.equal(C.viewRows(s).at(-1).id,s.rows[2].id);s.sort=null;assert.deepEqual(C.viewRows(s).map(r=>r.id),manual);
});
test('filtros entre colunas combinam E e seleções de valores combinam OU',()=>{
 const s=fresh();s.filters={ciclo:{values:['P','M']},rdIndex:{op:'gte',a:103}};
 const expected=s.rows.filter(r=>['P','M'].includes(r.ciclo)&&r.rdIndex>=103);assert.deepEqual(C.viewRows(s),expected);
 s.rows[0].gib=null;s.filters={gib:{presence:'empty'}};assert.deepEqual(C.viewRows(s).map(r=>r.id),[s.rows[0].id]);s.filters.gib.presence='present';assert.equal(C.viewRows(s).length,31);
});
test('filtros e ordenação mantêm materiais e ordem ao alternar escala',()=>{
 for(const f of [{op:'gte',a:7},{op:'lte',a:6},{op:'gt',a:6},{op:'lt',a:8},{op:'eq',a:7},{op:'between',a:6,b:8}]){
 const s=fresh();s.filters={acam:C.clone(f)};s.sort={id:'acam',direction:'desc'};const ids=C.viewRows(s).map(r=>r.id);
 C.switchScale(s,'pesquisa');assert.deepEqual(C.viewRows(s).map(r=>r.id),ids);assert.equal(s.sort.direction,'asc');if(f.op==='gte')assert.deepEqual(s.filters.acam,{op:'lte',a:3});if(f.op==='between')assert.deepEqual(s.filters.acam,{op:'between',a:2,b:4});
 C.switchScale(s,'comercial');assert.deepEqual(s.filters.acam,f);assert.deepEqual(C.viewRows(s).map(r=>r.id),ids);
 }});
test('edição sob filtros e ranking usa identidade estável, não índice visível',()=>{
 const s=fresh();s.onlyExperimental=true;s.sort={id:'rdYield',direction:'asc'};const target=C.viewRows(s)[0],other=s.rows[0].rdYield;
 C.editCells(s,[{rowId:target.id,columnId:'rdYield',value:'6.999,9'}]);assert.equal(s.rows.find(r=>r.id===target.id).rdYield,6999.9);assert.equal(s.rows[0].rdYield,other);
});
test('cores fixas, interpolação decimal, vazios neutros e RD relativo a toda a base',()=>{
 const s=fresh(),r=s.rows[0];for(let n=1;n<=9;n++)assert.equal(C.color(s,'acam',n).toUpperCase(),C.PALETTE[n-1]);assert.equal(C.color(s,'acam',7.5),C.blend(C.PALETTE[6],C.PALETTE[7],.5));assert.equal(C.color(s,'acam',null),'#eef0ed');
 const rd=C.color(s,'rdIndex',r.rdIndex),score=C.color(s,'gib',r.gib);s.search=r.genotype;assert.equal(C.color(s,'rdIndex',r.rdIndex),rd);C.switchScale(s,'pesquisa');assert.equal(C.color(s,'gib',r.gib),score);
 s.rows.forEach(r=>r.rdIndex=4);assert.equal(C.color(s,'rdIndex',4),'#f5e3b2');assert.equal(C.color(s,'cor','desconhecida'),'#eef0ed');assert.equal(C.color(s,'panificacao','Pão'),'#f5e3b2');
});
test('importa escalas comercial, pesquisa e legado misto por nome de coluna',()=>{
 for(const [scale,gib,acam]of [['comercial',4,6],['pesquisa',6,4],['legado',6,6]]){
 const s=fresh(),table=[['Acam.','GENÓTIPO','RD Yield','Gib.'],[acam,s.rows[0].genotype,'5.377,2',gib]],p=C.importPreview(s,table,{scale});assert.deepEqual(p.errors,[]);assert.equal(p.updated,1);assert.equal(p.rows[0].gib,4);assert.equal(p.rows[0].acam,6);assert.equal(p.rows[0].rdYield,5377.2);assert.equal(p.rows[0].id,s.rows[0].id);
 }
 assert.throws(()=>C.importPreview(fresh(),[['GENÓTIPO'],['ABC']],{}));
});
test('mesclagem preserva ordem/IDs, adiciona ao final, respeita vazios e não resolve duplicatas',()=>{
 const s=fresh(),old=C.clone(s.rows),table=[['GENÓTIPO','Gib.','Experimental','Campo desconhecido'],[' '+s.rows[0].genotype.toLowerCase()+' ',null,null,'x'],['Novo A',7,'Sim'],['Novo B',8,'Não']];
 const p=C.importPreview(s,table,{scale:'comercial'});assert.deepEqual(p.errors,[]);assert.equal(p.warnings.length,1);assert.equal(p.rows[0].gib,old[0].gib);assert.equal(p.rows[0].id,old[0].id);assert.deepEqual(p.rows.slice(-2).map(r=>r.genotype),['Novo A','Novo B']);assert(p.rows.at(-2).experimental);
 const erase=C.importPreview(s,table,{scale:'comercial',eraseBlanks:true});assert.equal(erase.rows[0].gib,null);
 const duplicate=C.importPreview(s,[['GENÓTIPO'],['Duplicado'],['duplicado']],{scale:'comercial'});assert(duplicate.errors.some(e=>e.includes('duplicado')));assert.deepEqual(s.rows,old);
});
test('valida nomes, notas, cabeçalhos duplicados, IDs conflitantes e categorias desconhecidas',()=>{
 const s=fresh();for(const table of [[['GENÓTIPO'],['']], [['GENÓTIPO','Gib.'],['ABC',10]], [['GENÓTIPO','GENÓTIPO'],['A','B']], [['GENÓTIPO','ID interno'],[s.rows[1].genotype,s.rows[0].id]]])assert(C.importPreview(s,table,{scale:'comercial'}).errors.length>0);
 const p=C.importPreview(s,[['GENÓTIPO','Cor'],['ABC','Nova cor']],{scale:'comercial'});assert.equal(p.errors.length,0);assert(p.warnings.some(w=>w.includes('neutra')));
});
test('Excel real: exporta/reimporta nas duas escalas sem dupla conversão e preserva IDs/destaques',()=>{
 for(const scale of ['comercial','pesquisa']){
 const s=fresh();s.rows[0].gib=7.5;s.rows[1].rdIndex=106.333333333333;s.headers.gib='Giberela editada';
 const book=IO.workbook(s,{scope:'all',scale},Writer),bytes=Writer.write(book,{type:'buffer',bookType:'xlsx'}),read=IO.readWorkbook(bytes,Reader);
 assert.equal(read.scale,scale);assert.equal(read.metadata.versao,3);const p=C.importPreview(s,read.table,{scale:read.scale,mode:'replace',columnMap:read.columnMap});assert.deepEqual(p.errors,[]);assert.deepEqual(p.rows,s.rows);
 const merged=C.importPreview(s,read.table,{scale:read.scale,columnMap:read.columnMap});assert.deepEqual(merged.errors,[]);assert.deepEqual(merged.rows,s.rows);
 assert.equal(book.Sheets.Dados['!cols'][0].hidden,true);
 }});
test('templates Excel vazios em ambas as escalas e escopos de exportação',()=>{
 const s=fresh();for(const scale of ['comercial','pesquisa']){const book=IO.workbook(s,{template:true,scale},Writer),bytes=Writer.write(book,{type:'buffer',bookType:'xlsx'}),read=IO.readWorkbook(bytes,Reader);assert.equal(read.table.length,1);assert.equal(read.scale,scale);assert.deepEqual(Array.from(book.SheetNames),['Dados','Instruções','Metadados']);}
 s.onlyExperimental=true;s.sort={id:'rdIndex',direction:'asc'};assert.equal(IO.exportRows(s,'view').length,2);assert.equal(IO.exportRows(s,'all').length,32);
 const csv=IO.csv(s,{scope:'view',scale:'pesquisa'});assert(csv.startsWith('\uFEFF'));assert.equal(csv.split('\r\n').length,3);assert(csv.includes(';'));
});
test('backup/recarregamento mantêm valores, configuração, filtros e ordem sem nova migração',()=>{
 const s=fresh();C.moveRow(s,s.rows[1].id,-1);s.theme='azul';s.scale='pesquisa';s.filters={gib:{op:'lte',a:3}};s.sort={id:'gib',direction:'asc'};s.title='Teste';const restored=C.validateState(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s);assert.equal(restored.rows[1].gib,4);assert.throws(()=>C.validateState({...s,internalScale:'pesquisa'}));assert.throws(()=>C.validateState({...s,version:1}));
});
test('HTML compilado contém base criptografada, Montserrat, licenças e nenhuma CDN',()=>{
 const html=fs.readFileSync('dist/index.html','utf8'),data=JSON.parse(html.match(/<script type="application\/json" id="initial-data">([\s\S]*?)<\/script>/)[1]);assert.equal(data.format,'wheat-fixed-list-v1');assert.equal(data.rows,undefined);assert(data.ciphertext.length>100);assert(html.includes('data:font/ttf;base64,'));assert(html.includes('SIL OPEN FONT LICENSE'));assert(html.includes('Apache License'));assert(!/<script[^>]+src=/i.test(html));assert(!/<link[^>]+href=["']https?:/i.test(html));
});

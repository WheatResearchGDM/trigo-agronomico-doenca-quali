/* Domain model. No DOM, network or storage dependencies. */
(function (root) {
  'use strict';
  const VERSION = 3;
  const COLUMNS = [
    ['originalId','#','text'],['genotype','GENÓTIPO','text'],
    ['rdIndex','RD Index','number'],['rdYield','RD Yield','number'],['ciclo','Ciclo','text'],['acam','Acam.','score'],
    ['gib','Gib.','score'],['brus','Brus.','score'],['oidio','Oídio','score'],['ma','MA','score'],['ff','FF','score'],['bact','Bact.','score'],
    ['phs','PHS','score'],['ph','PH','score'],['cor','Cor','text'],['reologia','Reologia','text'],['panificacao','Panificação','text']
  ].map(([id,label,type],index)=>({id,label,type,index,group:index<2?-1:index<6?0:index<12?1:2}));
  const oldCount=COLUMNS.length;
  COLUMNS.find(c=>c.id==='brus').label='Brus.E.';
  for(const [id,label,type,group] of [
    ['dee','DEE','number',0],['estat','Estat.','number',0],['deb','Deb.','score',0],
    ['brusF','Brus.F.','score',1],['vnac','VNAC','score',1],['mos','Mos.','score',1],
    ['xant','Xant.','score',1],['pseud','Pseud.','score',1],['prot','Prot.','number',2]
  ]) COLUMNS.push({id,label,type,group,index:COLUMNS.length});
  COLUMNS.sort((a,b)=>a.group-b.group);
  const [brusF]=COLUMNS.splice(COLUMNS.findIndex(c=>c.id==='brusF'),1);
  COLUMNS.splice(COLUMNS.findIndex(c=>c.id==='brus')+1,0,brusF);
  const DATA_COLUMNS=COLUMNS.filter(c=>c.group>=0);
  const gradients={rdIndex:1,rdYield:1,dee:-1,estat:-1,prot:1};
  const visibleColumns=state=>[COLUMNS[1],...state.columnOrder.filter(id=>!state.hiddenColumns.includes(id)).map(id=>DATA_COLUMNS.find(c=>c.id===id))];
  function columnGroups(columns){
    const groups=[];
    for(const c of columns.filter(c=>c.group>=0)){
      if(groups.at(-1)?.group===c.group)groups.at(-1).columns.push(c);
      else groups.push({group:c.group,columns:[c]});
    }
    return groups;
  }
  const SCORES = COLUMNS.filter(c=>c.type==='score').map(c=>c.id);
  const DISEASES = ['gib','brus','oidio','ma','ff','bact'];
  const PALETTE = ['#E9A3A3','#EDB7A5','#F1CBA8','#F5DFAE','#F7EDB7','#E1E8B5','#C8DEB5','#AED3B5','#91C7B1'];
  const THEMES = {
    original:{name:'Original',groups:['#405957','#65794b','#987b42'],accent:'#405957',soft:'#eff3ef',background:'#f5f7f5',border:'#d2dcd4'},
    azul:{name:'Azul',groups:['#1D3B5F','#557ca3','#366488'],accent:'#1D3B5F',soft:'#dce9f4',background:'#F0F4F8',border:'#7FA9D1'},
    biotrigo:{name:'Biotrigo',groups:['#FF6B00','#C49460','#7e5734'],groupInk:['#382515','#382515','#ffffff'],accent:'#a94600',soft:'#f8e5d2',background:'#FBF8EF',border:'#BE986F',brand:'#FF6B00',caramel:'#C49460'}
  };
  const clone = value=>structuredClone(value);
  const norm = value=>String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
  const uid = ()=>globalThis.crypto?.randomUUID?.() || 'row-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const genotypeTerms=query=>String(query??'').split(',').map(norm).filter(Boolean);
  const matchesGenotype=(value,terms)=>!terms.length||terms.some(term=>norm(value).includes(term));
  const empty = value=>value===null || value===undefined || value==='';
  function parseNumber(value) {
    if (empty(value) || typeof value==='string' && !value.trim()) return null;
    if (typeof value==='number') { if(Number.isFinite(value)) return value; throw Error('Informe um número finito.'); }
    const s=String(value).trim();
    if(s.includes(',')) {
      if(!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(s)) throw Error('Número inválido. Ex.: 106,3 ou 5.377,2.');
      const n=Number(s.replace(/\./g,'').replace(',','.')); if(Number.isFinite(n)) return n;
    } else {
      if(/^[+-]?\d{1,3}(?:\.\d{3}){2,}$/.test(s)) return Number(s.replace(/\./g,''));
      if(/^[+-]?\d{1,3}\.\d{3}$/.test(s)) throw Error('Ponto ambíguo: use vírgula decimal ou acrescente ,0 para milhar.');
      if(/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s) && Number.isFinite(Number(s))) return Number(s);
    }
    throw Error('Número inválido. Ex.: 106,3 ou 5.377,2.');
  }
  // Decimal complement avoids binary artifacts such as 10 - 7.1 = 2.9000000000000004.
  function inverse(n) {
    if(empty(n)) return null;
    const str=String(n); if(str.includes('e') || Math.abs(n)>=1e20) return 10-n;
    const places=(str.split('.')[1]||'').length, factor=10n**BigInt(places);
    const result=10n*factor-BigInt(str.replace('.',''));
    const negative=result<0n, digits=(negative?-result:result).toString().padStart(places+1,'0');
    return Number((negative?'-':'')+(places?digits.slice(0,-places)+'.'+digits.slice(-places):digits));
  }
  function toCommercial(value,id,scale) {
    if(empty(value)) return null;
    return SCORES.includes(id) && (scale==='pesquisa' || scale==='legado' && DISEASES.includes(id)) ? inverse(value) : value;
  }
  function displayValue(row,id,scale) { return SCORES.includes(id) && scale==='pesquisa' ? inverse(row[id]) : row[id]; }
  const format = value=>empty(value)?'—':typeof value==='number'?value.toLocaleString('pt-BR',{maximumFractionDigits:20}):String(value);
  function validateValue(column,value,scale='comercial') {
    const c=typeof column==='string'?COLUMNS.find(c=>c.id===column):column;
    if(!c) throw Error('Coluna desconhecida.');
    if(c.type==='text') {
      const text=String(value??'').trim().replace(/[\r\n\t]+/g,' ');
      if(c.id==='genotype' && !text) throw Error('Informe o nome do genótipo.');
      if(text.length>500) throw Error('Limite de 500 caracteres por célula.');
      return text || null;
    }
    const n=parseNumber(value);
    if(c.type==='score' && n!==null && (n<1 || n>9)) throw Error('A nota deve estar entre 1 e 9.');
    return toCommercial(n,c.id,scale);
  }
  function freshState(legacy) {
    const state={version:VERSION,internalScale:'comercial',storageId:'matriz-trigo-v2-'+legacy.id,
      title:legacy.title,subtitle:legacy.subtitle,groups:legacy.groups.slice(),
      headers:Object.fromEntries(COLUMNS.map(c=>[c.id,c.id==="brus"?c.label:legacy.headers[c.index]??c.label])),
      columnOrder:DATA_COLUMNS.map(c=>c.id),hiddenColumns:[],compact:true,theme:'original',scale:'comercial',filters:{},search:'',onlyExperimental:false,sort:null,deleted:[],rows:[]};
    state.rows=legacy.rows.map((r,i)=>({id:'legacy-'+i+'-'+r.cells[0],experimental:!!r.experimental,
      ...Object.fromEntries(COLUMNS.map(c=>[c.id,validateValue(c,c.index<oldCount?r.cells[c.index]:null,'legado')]))}));
    return state;
  }
  function checkUnique(rows) {
    const names=new Set(),ids=new Set(),numbers=new Set();
    for(const r of rows) {
      if(!r.id || ids.has(r.id)) throw Error('Identificador interno ausente ou duplicado.'); ids.add(r.id);
      if(!norm(r.genotype) || names.has(norm(r.genotype))) throw Error('Nome vazio ou duplicado: '+(r.genotype||'—')); names.add(norm(r.genotype));
      if(empty(r.originalId) || numbers.has(String(r.originalId))) throw Error('Identificação # ausente ou duplicada.'); numbers.add(String(r.originalId));
    }
  }
  function normalizeGid(value) {
    const code=String(value??'').trim();
    return code || undefined;
  }
  function validateState(input) {
    if(!input || ![2,VERSION].includes(input.version) || input.internalScale!=='comercial') throw Error('Backup incompatível: formato 2 ou 3 e escala interna comercial obrigatórios.');
    if(input.version===2){
      input=clone(input);
      input.version=VERSION;
      if(input.headers?.brus==='Brus.')input.headers.brus='Brus.E.';
      for(const c of COLUMNS)if(input.headers&&!Object.hasOwn(input.headers,c.id))input.headers[c.id]=c.label;
      input.columnOrder=DATA_COLUMNS.map(c=>c.id);
      input.hiddenColumns=[];
      input.onlyExperimental=false;
      if(input.filters)delete input.filters.originalId;
      if(input.sort?.id==='originalId')input.sort=null;
    }
    const ids=DATA_COLUMNS.map(c=>c.id);
    if(!Array.isArray(input.columnOrder)||input.columnOrder.length!==ids.length||new Set(input.columnOrder).size!==ids.length||input.columnOrder.some(id=>!ids.includes(id))||!Array.isArray(input.hiddenColumns)||input.hiddenColumns.some(id=>!ids.includes(id)))throw Error('Configuração de colunas inválida.');
    if(!Array.isArray(input.rows) || input.rows.length>10000) throw Error('Base inválida ou acima de 10.000 genótipos.');
    if(!['comercial','pesquisa'].includes(input.scale) || !Object.hasOwn(THEMES,input.theme)) throw Error('Escala ou tema inválido.');
    if(typeof input.title!=='string' || typeof input.subtitle!=='string' || !Array.isArray(input.groups) || input.groups.length!==3 || input.groups.some(g=>typeof g!=='string')) throw Error('Títulos inválidos.');
    if(!input.headers || COLUMNS.some(c=>typeof input.headers[c.id]!=='string' || !input.headers[c.id].trim())) throw Error('Cabeçalhos inválidos.');
    const state=clone(input);
    state.compact=typeof state.compact==='boolean'?state.compact:true;
    for(const row of state.rows) {
      if(typeof row.id!=='string' || typeof row.experimental!=='boolean') throw Error('Identidade ou destaque inválido.');
      const gid=normalizeGid(row.gid);
      if(gid===undefined)delete row.gid;else row.gid=gid;
      for(const c of COLUMNS) {
        if(c.type!=='text' && !empty(row[c.id]) && typeof row[c.id]!=='number') throw Error('Backup contém número armazenado como texto.');
        row[c.id]=validateValue(c,row[c.id]);
      }
    }
    checkUnique(state.rows);
    if(!state.filters || typeof state.filters!=='object' || Array.isArray(state.filters)) throw Error('Filtros inválidos.');
    for(const [id,f] of Object.entries(state.filters)) {
      const c=COLUMNS.find(c=>c.id===id);
      if(!c || !f || !['any','present','empty'].includes(f.presence||'any')) throw Error('Filtro inválido.');
      if(f.op && !['eq','gt','gte','lt','lte','between'].includes(f.op)) throw Error('Operador inválido.');
      for(const key of ['a','b']) if(!empty(f[key]) && (typeof f[key]!=='number' || !Number.isFinite(f[key]))) throw Error('Limite de filtro inválido.');
      if(f.values && (!Array.isArray(f.values) || f.values.some(v=>typeof v!=='string'))) throw Error('Seleção de filtro inválida.');
      if(f.query!==undefined && typeof f.query!=='string') throw Error('Busca de filtro inválida.');
    }
    if(state.sort && (!COLUMNS.some(c=>c.id===state.sort.id) || !['asc','desc'].includes(state.sort.direction))) throw Error('Ordenação inválida.');
    if(typeof state.search!=='string' || typeof state.onlyExperimental!=='boolean') throw Error('Busca inválida.');
    state.deleted=[]; return state;
  }
  function matches(value,f={}) {
    if(f.presence==='empty') return empty(value);
    if(f.presence==='present' && empty(value)) return false;
    if(f.query && !norm(value).includes(norm(f.query))) return false;
    if(f.values?.length && !f.values.some(v=>norm(v)===norm(value))) return false;
    if(f.op && !empty(f.a)) {
      if(empty(value)) return false;
      switch(f.op) {
        case 'eq':return value===f.a;
        case 'gt':return value>f.a;
        case 'gte':return value>=f.a;
        case 'lt':return value<f.a;
        case 'lte':return value<=f.a;
        case 'between':return value>=f.a && (empty(f.b)||value<=f.b);
      }
    }
    return true;
  }
  function viewRows(state) {
    const terms=genotypeTerms(state.search);
    const columnTerms=genotypeTerms(state.filters.genotype?.query);
    let rows=state.rows.filter(r=>(!state.onlyExperimental||r.experimental) && matchesGenotype(r.genotype,terms) && Object.entries(state.filters).every(([id,f])=>id==='genotype'?matchesGenotype(r.genotype,columnTerms)&&matches(r.genotype,{...f,query:''}):matches(displayValue(r,id,state.scale),f)));
    if(state.sort) {
      const {id,direction}=state.sort, sign=direction==='desc'?-1:1;
      const c=COLUMNS.find(c=>c.id===id);
      rows=rows.slice().sort((a,b)=>{
        const x=displayValue(a,id,state.scale),y=displayValue(b,id,state.scale);
        if(empty(x)||empty(y)) return empty(x)===empty(y)?0:empty(x)?1:-1;
        return sign*(c.type==='text'?String(x).localeCompare(String(y),'pt-BR',{numeric:id==='originalId'}):x-y);
      });
    }
    return rows;
  }
  function switchScale(state,scale) {
    if(scale===state.scale) return;
    if(!['comercial','pesquisa'].includes(scale)) throw Error('Escala inválida.');
    for(const id of SCORES) {
      const f=state.filters[id]; if(!f?.op || empty(f.a)) continue;
      if(f.op==='between') { const a=f.a,b=f.b; f.a=empty(b)?1:inverse(b); f.b=inverse(a); }
      else { f.a=inverse(f.a); f.op=({eq:'eq',gt:'lt',gte:'lte',lt:'gt',lte:'gte'})[f.op]; }
    }
    if(state.sort && SCORES.includes(state.sort.id)) state.sort.direction=state.sort.direction==='asc'?'desc':'asc';
    state.scale=scale;
  }
  function editCells(state,changes) {
    const rows=clone(state.rows);
    for(const {rowId,columnId,value} of changes) {
      const row=rows.find(r=>r.id===rowId); if(!row) throw Error('Genótipo não encontrado.');
      if(columnId==='originalId') throw Error('A identificação original é preservada.');
      row[columnId]=validateValue(columnId,value,state.scale);
    }
    checkUnique(rows); state.rows=rows;
  }
  function nextOriginalId(rows) { const used=new Set(rows.map(r=>String(r.originalId))); let n=Math.max(0,...rows.map(r=>/^\d+$/.test(r.originalId)?Number(r.originalId):0))+1; while(used.has(String(n))) n++; return String(n); }
  function addRow(state,name) {
    const row={id:uid(),experimental:false,...Object.fromEntries(COLUMNS.map(c=>[c.id,null]))};
    row.originalId=nextOriginalId([...state.rows,...(state.deleted||[]).map(x=>x.row)]);row.genotype=validateValue('genotype',name);
    checkUnique([...state.rows,row]);state.rows.push(row);return row;
  }
  function deleteRow(state,id) { const index=state.rows.findIndex(r=>r.id===id);if(index<0) return; (state.deleted||=[]).push({row:clone(state.rows[index]),index});state.rows.splice(index,1); }
  function undoDelete(state) { const item=state.deleted?.at(-1);if(!item)return null;checkUnique([...state.rows,item.row]);state.deleted.pop();state.rows.splice(Math.min(item.index,state.rows.length),0,item.row);return item.row; }
  function moveRow(state,id,direction) {
    if(state.sort) throw Error('Volte à ordem manual para mover genótipos');
    const visible=viewRows(state),index=visible.findIndex(r=>r.id===id),other=visible[index+direction];
    if(index<0 || !other) return;
    const a=state.rows.findIndex(r=>r.id===id),b=state.rows.findIndex(r=>r.id===other.id);
    [state.rows[a],state.rows[b]]=[state.rows[b],state.rows[a]];
  }
  function blend(a,b,t) {const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));const x=rgb(a),y=rgb(b);return '#'+x.map((n,i)=>Math.round(n+(y[i]-n)*t).toString(16).padStart(2,'0')).join('');}
  function color(state,id,value) {
    if(empty(value)) return '#eef0ed';
    if(SCORES.includes(id)) {const i=Math.floor(value)-1;return blend(PALETTE[i],PALETTE[Math.min(i+1,8)],value-Math.floor(value));}
    if(Object.hasOwn(gradients,id)) {
      const values=state.rows.map(r=>r[id]).filter(v=>!empty(v)),min=Math.min(...values),max=Math.max(...values),position=min===max?.5:(value-min)/(max-min),t=gradients[id]<0?1-position:position;
      return t<=.5?blend('#e8a29a','#f5e3b2',t*2):blend('#f5e3b2','#66ad78',(t-.5)*2);
    }
    const text=norm(value);
    if(id==='cor') return ({'muito clara':'#82b78f','clara':'#9cc7a5','tend. escura':'#f5e3b2','escura':'#e8a29a'})[text]||'#eef0ed';
    if(id==='reologia'||id==='panificacao') {
      const v=({'melhorador':'#66ad78','pão/melhorador':'#b8d7ae','pão/melhor':'#b8d7ae','pão':'#f5e3b2'})[text];if(v)return v;
      if(id==='panificacao')return ({'alta':'#9cc7a5','boa':'#b8d7ae','aceitável':'#f5e3b2','baixa':'#e8a29a'})[text]||'#eef0ed';
    }
    return '#eef0ed';
  }
  function knownCategory(id,value) {
    if(empty(value))return true;
    const categories={cor:['muito clara','clara','tend. escura','escura'],reologia:['melhorador','pão/melhorador','pão/melhor','pão'],panificacao:['alta','boa','aceitável','baixa','melhorador','pão/melhorador','pão/melhor','pão']};
    return !categories[id] || categories[id].includes(norm(value));
  }
  function booleanValue(v) {
    if(empty(v))return null;
    if(v===true || ['sim','true','1','x','★'].includes(norm(v)))return true;
    if(v===false || ['não','nao','false','0'].includes(norm(v)))return false;
    throw Error('Experimental deve ser Sim ou Não.');
  }
  function importPreview(state,table,{scale,mode='merge',eraseBlanks=false,columnMap={}}={}) {
    if(!['comercial','pesquisa','legado'].includes(scale))throw Error('Escolha explicitamente a escala de origem.');
    if(!['merge','replace'].includes(mode))throw Error('Modo de importação inválido.');
    const errors=[],warnings=[],entries=[],aliases=new Map();
    COLUMNS.forEach(c=>[c.id,c.label,c.label.replace(/\.$/,''),state.headers[c.id]].forEach(a=>{const key=norm(a);if(!aliases.has(key))aliases.set(key,c.id);else if(aliases.get(key)!==c.id)aliases.set(key,null);}));
    aliases.set('brus.','brus');aliases.set('gid','gid');aliases.set('experimental','experimental');aliases.set('id interno','id');aliases.set('__id','id');
    const keys=(table[0]||[]).map(h=>Object.hasOwn(columnMap,String(h))?columnMap[String(h)]:aliases.get(norm(h)));
    (table[0]||[]).forEach((h,i)=>{if(!keys[i])warnings.push('Cabeçalho desconhecido ou ambíguo ignorado: '+h);});
    if(!keys.includes('genotype'))errors.push('Cabeçalho GENÓTIPO obrigatório.');
    const repeated=keys.filter((k,i)=>k && keys.indexOf(k)!==i);if(repeated.length)errors.push('Cabeçalhos duplicados: '+repeated.join(', '));
    const seenNames=new Set(),seenIds=new Set();let added=0,updated=0;
    const result=mode==='merge'?clone(state.rows):[];
    for(let i=1;i<table.length;i++) {
      if(!table[i].some(v=>!empty(v)))continue;
      const record={},present=new Set(keys.filter(Boolean));
      try {
        keys.forEach((id,j)=>{if(!id)return;const value=table[i][j];record[id]=id==='id'?String(value??'').trim():id==='experimental'?booleanValue(value):id==='gid'?normalizeGid(value):validateValue(id,value,scale);});
        if(!norm(record.genotype))throw Error('Nome do genótipo vazio.');
        if(seenNames.has(norm(record.genotype)))throw Error('Nome duplicado no arquivo: '+record.genotype);seenNames.add(norm(record.genotype));
        if(record.id && seenIds.has(record.id))throw Error('ID interno duplicado no arquivo.');if(record.id)seenIds.add(record.id);
        const byName=state.rows.find(r=>norm(r.genotype)===norm(record.genotype));
        const byId=record.id?state.rows.find(r=>r.id===record.id):null;
        if(byId && byName && byId.id!==byName.id)throw Error('ID interno e nome apontam para genótipos diferentes.');
        const existing=byId||byName;
        let row;
        if(mode==='merge' && existing) {
          row=result.find(r=>r.id===existing.id);
          if(entries.some(e=>e.rowId===row.id))throw Error('Mais de uma linha aponta para o mesmo genótipo.');
          if(record.originalId && record.originalId!==existing.originalId)warnings.push(`Linha ${i+1}: # ${existing.originalId} preservado para ${record.genotype}.`);
          for(const c of COLUMNS)if(c.id!=='originalId' && present.has(c.id) && (!empty(record[c.id])||eraseBlanks))row[c.id]=record[c.id]??null;
          if(present.has('experimental') && record.experimental!==null)row.experimental=record.experimental;
          updated++;
        } else {
          row={id:record.id||uid(),experimental:record.experimental??false,...Object.fromEntries(COLUMNS.map(c=>[c.id,record[c.id]??null]))};
          row.originalId=row.originalId||existing?.originalId||nextOriginalId([...result,...state.rows]);
          if(result.some(r=>r.id===row.id))throw Error('ID interno já existe na base.');
          result.push(row);added++;
        }
        if(present.has('gid')) {
          if(record.gid!==undefined)row.gid=record.gid;
          else if(eraseBlanks)delete row.gid;
        }
        COLUMNS.forEach(c=>{if(!knownCategory(c.id,row[c.id]))warnings.push(`Linha ${i+1}, ${c.label}: categoria “${row[c.id]}” ficará neutra para revisão.`);});
        entries.push({line:i+1,name:record.genotype,action:mode==='merge'&&existing?'Atualizado':'Novo',rowId:row.id});
      }catch(error){errors.push(`Linha ${i+1}: ${error.message}`);}
    }
    if(!entries.length)errors.push('O arquivo não contém linhas de dados válidas.');
    try{checkUnique(result);}catch(e){errors.push(e.message);}
    if(result.length>10000)errors.push('Limite de 10.000 genótipos excedido.');
    return {rows:result,entries,errors,warnings,added,updated,mode,scale};
  }
  const api={VERSION,COLUMNS,DATA_COLUMNS,visibleColumns,columnGroups,SCORES,DISEASES,PALETTE,THEMES,clone,norm,uid,empty,parseNumber,inverse,toCommercial,displayValue,format,validateValue,freshState,checkUnique,validateState,matches,viewRows,switchScale,editCells,nextOriginalId,addRow,deleteRow,undoDelete,moveRow,blend,color,knownCategory,booleanValue,importPreview};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MatrixCore=api;
})(globalThis);

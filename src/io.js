/* File exchange. Readers and writers are bundled; no runtime CDN. */
(function(root){
  'use strict';
  const C=typeof module!=='undefined'&&module.exports?require('./core.js'):root.MatrixCore;
  const baseName=(kind,scale)=>`trigo-${kind}-${scale}-${new Date().toISOString().slice(0,10)}`;
  function exportRows(state,scope){return scope==='all'?state.rows:C.viewRows(state);}
  function workbook(state,{scope='view',scale=state.scale,template=false}={},X=root.SheetWriter){
    if(!X)throw Error('Biblioteca Excel indisponível. Abra novamente o HTML completo.');
    const columns=template||scope==='all'?C.COLUMNS.slice():[C.COLUMNS[0],...C.visibleColumns(state)];
    columns.splice(2,0,{id:'gid',label:'GID',type:'text',group:-1});
    const rows=template?[]:exportRows(state,scope), wb=X.utils.book_new();
    const headers=columns.map(c=>c.id==='gid'?c.label:state.headers[c.id]).concat('Experimental','ID interno');
    const data=[headers,...rows.map(r=>columns.map(c=>C.displayValue(r,c.id,scale)).concat(r.experimental?'Sim':'Não',r.id))];
    const ws=X.utils.aoa_to_sheet(data),theme=C.THEMES[state.theme];
    ws['!cols']=columns.map(c=>({hidden:c.id==='originalId',wch:c.id==='genotype'?26:c.type==='text'?18:12})).concat({wch:16},{wch:42,hidden:true});
    ws['!autofilter']={ref:X.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(0,rows.length),c:headers.length-1}})};
    ws['!rows']=[{hpt:30},...rows.map(()=>({hpt:24}))];
    for(let r=0;r<data.length;r++)for(let c=0;c<headers.length;c++){
      const address=X.utils.encode_cell({r,c});
      const cell=ws[address]||(ws[address]={t:'s',v:''});
      const column=columns[c],row=rows[r-1];
      const bg=r===0?(column?.group>=0?theme.groups[column.group]:theme.accent):column && c>1?C.color(state,column.id,row[column.id]):'#f7f8f6';
      cell.s={font:{name:'Montserrat',sz:11,bold:r===0||column?.type!=="text",color:{rgb:r===0?'FFFFFF':'233A32'}},fill:{fgColor:{rgb:bg.slice(1)}},alignment:{vertical:'center',horizontal:c===1?'left':'center',wrapText:true},border:{bottom:{style:'hair',color:{rgb:'FFFFFF'}}}};
      if(column?.id==='gid')cell.z='@';
      else if(cell.t==='n')cell.z='0.####################';
    }
    X.utils.book_append_sheet(wb,ws,'Dados');
    const instructions=[
      ['MATRIZ DE PERFORMANCE GENÉTICA — TRIGO'],
      ['Escala das nove colunas de notas',scale==='comercial'?'COMERCIAL: 9 = melhor; 1 = pior':'PESQUISA: 1 = melhor; 9 = pior'],
      ['Colunas conversíveis','Acam., Deb., Gib., Brus.E., Brus.F., Oídio, MA, FF, Bact., VNAC, Mos., Xant., Pseud., PHS e PH. DEE, Estat. e Prot. são números na escala original.'],
      ['Números','Use células numéricas do Excel ou textos pt-BR como 106,3; 5.377,2; 6,5. Notas aceitam decimais entre 1 e 9.'],
      ['Vazios','Vazio significa ausência de informação, nunca zero. Ao mesclar, vazios preservam os dados atuais por padrão.'],
      ['Genótipo','Obrigatório e único. Espaços extras e diferenças de maiúsculas/minúsculas não criam outro material.'],
      ['GID','Código opcional de controle interno. Preencha como texto para preservar zeros à esquerda.'],
      ['Identificação #','Identificação original, não posição no ranking. IDs existentes são preservados na mesclagem.'],
      ['Experimental','Opcional: Sim ou Não. Se estiver vazio na mesclagem, preserva o destaque existente.'],
      ['ID interno','Identificador estável oculto. Preserve ao editar materiais existentes; deixe vazio para novos.'],
      ['Categorias','Ciclo é texto. Cor: Muito Clara, Clara, Tend. Escura, Escura. Reologia: Melhorador, Pão/Melhor, Pão. Panificação: Alta, Boa, Aceitável, Baixa. Outras categorias serão neutras.'],
      ['Importação','Não altere o sentido das notas sem atualizar a escala. Confirme a escala e revise a prévia antes de gravar.'],
      ['Cabeçalhos','Uma linha simples, sem mesclagem. É permitido reordenar colunas. A aba Metadados identifica cada coluna.'],
      ['Escopo',template?'Template vazio':scope==='all'?'Base completa, ordem manual':'Visão filtrada e ordenada'],
      ['Título',state.title],['Subtítulo',state.subtitle]
    ];
    const guide=X.utils.aoa_to_sheet(instructions);guide['!cols']=[{wch:28},{wch:110}];guide['!rows']=instructions.map(()=>({hpt:42}));
    Object.entries(guide).forEach(([k,v])=>{if(!k.startsWith('!'))v.s={font:{name:'Montserrat',sz:11},alignment:{wrapText:true,vertical:'center'}};});
    X.utils.book_append_sheet(wb,guide,'Instruções');
    const metadata=[['chave','valor'],['formato','matriz-trigo'],['versao',C.VERSION],['escala',scale],['escopo',template?'template':scope],['escalaInterna','comercial'],['geradoEm',new Date().toISOString()],...C.COLUMNS.map(c=>['coluna:'+state.headers[c.id],c.id]),['coluna:GID','gid'],['coluna:Experimental','experimental'],['coluna:ID interno','id']];
    const meta=X.utils.aoa_to_sheet(metadata);meta['!cols']=[{wch:32},{wch:34}];X.utils.book_append_sheet(wb,meta,'Metadados');
    wb.Props={Title:state.title,Subject:`Matriz de trigo — escala ${scale}`,Author:'Matriz de performance genética',Comments:'Formato 3; dados numéricos de notas na escala indicada em Metadados.'};
    return wb;
  }
  function readWorkbook(buffer,X=root.SheetReader){
    if(!X)throw Error('Biblioteca de leitura Excel indisponível.');
    const book=X.read(buffer,{type:'array',cellDates:false,cellFormula:false,sheetRows:10002});
    if(!book.Sheets.Dados)throw Error('A planilha deve conter a aba “Dados”. Use o template disponível.');
    const range=book.Sheets.Dados['!fullref']||book.Sheets.Dados['!ref'];
    if(range){const end=X.utils.decode_range(range).e;if(end.r>10000 || end.c>100)throw Error('Limite: 10.000 genótipos e 101 colunas.');}
    const sheet=book.Sheets.Dados;
    const table=X.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null,blankrows:true});
    const gidIndex=table[0]?.findIndex(value=>C.norm(value)==='gid')??-1;
    if(gidIndex>=0&&sheet['!ref']){
      const start=X.utils.decode_range(sheet['!ref']).s;
      for(let i=1;i<table.length;i++){
        const cell=sheet[X.utils.encode_cell({r:start.r+i,c:start.c+gidIndex})];
        if(cell?.t==='n'&&/^0\d+$/.test(cell.w??''))table[i][gidIndex]=cell.w;
      }
    }
    const meta=book.Sheets.Metadados?X.utils.sheet_to_json(book.Sheets.Metadados,{header:1,raw:true,defval:null}):[];
    const metadata=Object.fromEntries(meta.slice(1).filter(r=>typeof r[0]==='string').map(r=>[r[0],r[1]]));
    const columnMap=Object.fromEntries(Object.entries(metadata).filter(([k,v])=>k.startsWith('coluna:')&&[...C.COLUMNS.map(c=>c.id),'experimental','id','gid'].includes(v)).map(([k,v])=>[k.slice(7),v]));
    if(metadata.versao && ![2,C.VERSION].includes(Number(metadata.versao)))throw Error('Versão de metadados não suportada: '+metadata.versao);
    return {table,metadata,columnMap,scale:['comercial','pesquisa','legado'].includes(metadata.escala)?metadata.escala:''};
  }
  function csv(state,{scope='view',scale=state.scale}={}) {
    const safe=value=>{
      let text=C.empty(value)?'':typeof value==='number'?C.format(value):String(value);
      if(typeof value==='string'&&/^[\s]*[=+@-]/.test(text))text="'"+text;
      return '"'+text.replace(/"/g,'""')+'"';
    };
    const columns=scope==='all'?C.COLUMNS.slice(1):C.visibleColumns(state);
    return '\uFEFF'+[columns.map(c=>state.headers[c.id]).concat('Experimental'),...exportRows(state,scope).map(r=>columns.map(c=>C.displayValue(r,c.id,scale)).concat(r.experimental?'Sim':'Não'))].map(r=>r.map(safe).join(';')).join('\r\n');
  }
  function download(content,type,name){
    const blob=content instanceof Blob?content:new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return blob;
  }
  function htmlSnapshot(state,doc=document){
    const snapshot=C.clone(state);snapshot.storageId='matriz-trigo-v2-'+C.uid();
    const html=doc.documentElement.cloneNode(true);
    // Only authored app elements belong in a portable snapshot (browser extensions may inject UI).
    const ownIds=new Set(['dialog','excel-file','json-file','initial-data','sheet-reader','sheet-writer','matrix-core','matrix-io','matrix-app','montserrat-license','excel-licenses']);
    Array.from(html.children).forEach(e=>{if(!['HEAD','BODY'].includes(e.tagName))e.remove();});
    Array.from(html.querySelector('body').children).forEach(e=>{if(!e.classList.contains('app-shell')&&!ownIds.has(e.id))e.remove();});
    html.querySelector('#initial-data').textContent=JSON.stringify(snapshot).replace(/</g,'\\u003c');
    for(const id of ['head','body','cols','dialog-body','active-filters'])html.querySelector('#'+id)?.replaceChildren();
    html.querySelector('#dialog').removeAttribute('open');html.querySelector('#status').textContent='';
    html.querySelectorAll('input[type=file]').forEach(e=>e.value='');
    return '<!doctype html>\n'+html.outerHTML;
  }
  async function pngCanvases(state,{scope='view',scale=state.scale,layout='auto'}={}){
    await document.fonts.load('400 16px Montserrat');await document.fonts.load('700 16px Montserrat');await document.fonts.ready;
    if(!document.fonts.check('400 16px Montserrat'))throw Error('A fonte Montserrat não carregou. Reabra o HTML completo.');
    const rows=exportRows(state,scope),theme=C.THEMES[state.theme],scratch=document.createElement('canvas'),measure=scratch.getContext('2d');
    const columns=scope==='all'?C.COLUMNS.slice(1):C.visibleColumns(state),groups=C.columnGroups(columns);
    const widths=columns.map(c=>c.id==='genotype'?235:c.type==='text'?140:105),gap=2,pad=36,tableWidth=widths.reduce((a,b)=>a+b,0)+gap*(widths.length-1),width=Math.max(630,tableWidth+pad*2);
    function wrap(value,max,size=14,bold=false){
      measure.font=`${bold?700:400} ${size}px Montserrat`;const lines=[];
      for(const para of String(value).split(/\r?\n/)){
        let line='';for(const word of para.split(/\s+/)){
          if(line&&measure.measureText(line+' '+word).width>max){lines.push(line);line='';}
          if(measure.measureText(word).width<=max){line+=(line?' ':'')+word;continue;}
          for(const ch of word){if(line&&measure.measureText(line+ch).width>max){lines.push(line);line='';}line+=ch;}
        }lines.push(line);
      }return lines.length?lines:[''];
    }
    const title=wrap(state.title,tableWidth,28,true),subtitle=wrap(state.subtitle,tableWidth,16),caption=`Escala ${scale.toLocaleUpperCase('pt-BR')} · ${scale==='comercial'?'9 = melhor; 1 = pior':'1 = melhor; 9 = pior'} · ${scope==='all'?'Base completa · ordem manual':'Visão atual'} · ${rows.length} genótipos`;
    const captionLines=wrap(caption,tableWidth,13),introHeight=pad+title.length*36+8+subtitle.length*24+18+captionLines.length*21+22;
    const groupLabels=groups.map(({group,columns:items})=>wrap(state.groups[group],items.reduce((w,c)=>w+widths[columns.indexOf(c)],0)-20,14,true));
    const groupH=Math.max(40,...groupLabels.map(l=>l.length*20+18));
    const headLines=columns.map((c,i)=>wrap(state.headers[c.id],widths[i]-12,13,true)),subH=Math.max(44,...headLines.map(l=>l.length*19+14));
    const headerH=groupH+gap+subH;
    const prepared=rows.map(r=>{const texts=columns.map((c,i)=>wrap(C.format(C.displayValue(r,c.id,scale)),widths[i]-14,14,c.type!=='text'||i===0));return{row:r,texts,height:Math.max(35,...texts.map(t=>t.length*20+14))};});
    const note=wrap('Notas: escala fixa. RD Index, RD Yield, DEE, Estat. e Prot.: gradientes relativos à base completa. Cinza: sem informação ou categoria a revisar.',tableWidth,12);
    const footerHeight=104+note.length*18,pages=[];
    let page=[],height=introHeight+headerH+footerHeight;
    const maxHeight=layout==='panorama'?Math.round(width*9/16):7000;
    for(const item of prepared){if(page.length&&height+item.height+gap>maxHeight){pages.push(page);page=[];height=introHeight+headerH+footerHeight;}page.push(item);height+=item.height+gap;}
    if(page.length||!pages.length)pages.push(page);
    return pages.map((items,pageIndex)=>{
      const contentH=introHeight+headerH+items.reduce((sum,r)=>sum+r.height+gap,0)+footerHeight;
      const canvas=document.createElement('canvas'),h=layout==='panorama'?Math.max(contentH,Math.round(width*9/16)):contentH;
      const resolution=Math.min(2,16000/width,16000/h,Math.sqrt(50000000/(width*h)));
      canvas.width=Math.ceil(width*resolution);canvas.height=Math.ceil(h*resolution);const ctx=canvas.getContext('2d');ctx.scale(resolution,resolution);ctx.fillStyle=theme.background;ctx.fillRect(0,0,width,h);
      function text(lines,x,y,w,size,bold,color='#233a32',align='left',lineH=size*1.45){ctx.font=`${bold?700:400} ${size}px Montserrat`;ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=align;lines.forEach((line,i)=>ctx.fillText(line,align==='center'?x+w/2:x,y+i*lineH));}
      function cell(x,y,w,h,fill,lines,size=14,bold=false,ink='#233a32',align='center'){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);text(lines,x+7,y+(h-lines.length*20)/2+2,w-14,size,bold,ink,align,20);}
      let y=pad;text(title,pad,y,tableWidth,28,true);y+=title.length*36+8;text(subtitle,pad,y,tableWidth,16,false);y+=subtitle.length*24+18;text(captionLines,pad,y,tableWidth,13,true,theme.accent);y=introHeight;
      const xs=[];let x=pad;widths.forEach(w=>{xs.push(x);x+=w+gap;});
      cell(xs[0],y,widths[0],headerH,theme.soft,headLines[0],13,true);
      groups.forEach(({group,columns:items},i)=>{
        const start=columns.indexOf(items[0]);
        const w=items.reduce((sum,_,j)=>sum+widths[start+j],0)+gap*(items.length-1);
        cell(xs[start],y,w,groupH,theme.groups[group],groupLabels[i],14,true,theme.groupInk?.[group]||'#ffffff');
      });
      for(let i=1;i<columns.length;i++)cell(xs[i],y+groupH+gap,widths[i],subH,theme.soft,headLines[i],13,true);
      y+=headerH+gap;
      items.forEach(({row,texts,height},r)=>{
        columns.forEach((c,i)=>cell(xs[i],y,widths[i],height,i?C.color(state,c.id,row[c.id]):r%2?'#eef0ed':'#f7f8f6',texts[i],14,i===0||c.type!=='text','#233a32',i===0?'left':'center'));
        y+=height+gap;
      });
      y+=22;const legendWidth=520,gradient=ctx.createLinearGradient(pad,0,pad+legendWidth,0);C.PALETTE.forEach((color,i)=>gradient.addColorStop(i/8,color));ctx.fillStyle=gradient;ctx.fillRect(pad,y,legendWidth,12);
      for(let i=0;i<9;i++)text([String(scale==='comercial'?i+1:9-i)],pad+i*legendWidth/8-5,y+18,10,12,false,'#536c5c','center');
      text(['Pior'],pad,y+39,legendWidth,12,false);text(['Melhor'],pad+legendWidth-43,y+39,43,12,false);
      if(pages.length>1)text([`Parte ${pageIndex+1} de ${pages.length}`],width-pad-160,y,160,12,true,theme.accent);
      text(note,pad,y+65,tableWidth,12,false,'#536c5c','left',18);
      return canvas;
    });
  }
  const api={baseName,exportRows,workbook,readWorkbook,csv,download,htmlSnapshot,pngCanvases};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MatrixIO=api;
})(globalThis);

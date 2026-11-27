(function(){
  'use strict';
  const C=window.MatrixCore,IO=window.MatrixIO,$=id=>document.getElementById(id);
  const protection=window.WheatFixedList;
  const source=JSON.parse($('initial-data').textContent);
  const exportSource=document.documentElement.cloneNode(true);
  let state,storageKey,sessionPassword,activeEdit=null,dialogUrls=[];
  let saveQueue=Promise.resolve();
  function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
  function button(text,action,cls){const b=node('button',text,cls);b.type='button';b.onclick=action;return b;}
  function notice(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
  function save(legacyKey) {
    const snapshot=C.clone(state);
    saveQueue=saveQueue.then(async()=>{
      try{
        const sealed=await protection.seal(snapshot,sessionPassword);
        localStorage.setItem(storageKey,JSON.stringify(sealed));
        if(legacyKey)localStorage.removeItem(legacyKey);
        notice('Salvo neste navegador · '+new Date().toLocaleTimeString('pt-BR'));
        return true;
      }catch{
        notice('Salvamento local indisponível. Exporte o HTML protegido para guardar as alterações.',true);
        return false;
      }
    });
    return saveQueue;
  }
  function refresh(){render();save();}
  function setTheme(){const t=C.THEMES[state.theme],style=document.documentElement.style;for(const [k,v]of Object.entries({accent:t.accent,soft:t.soft,border:t.border,agro:t.groups[0],fito:t.groups[1],qual:t.groups[2]}))style.setProperty('--'+k,v);style.background=t.background;}
  function filterDescription(id,f){const bits=[state.headers[id]];if(f.presence==='empty')bits.push('sem informação');if(f.presence==='present')bits.push('com informação');if(f.query)bits.push('contém “'+f.query+'”');if(f.values?.length)bits.push(f.values.join(' ou '));if(f.op&&!C.empty(f.a))bits.push(({'eq':'=','gt':'>','gte':'≥','lt':'<','lte':'≤','between':'entre'})[f.op]+' '+C.format(f.a)+(f.op==='between'?' e '+C.format(f.b):''));return bits.join(' · ');}
  function makeHeader(c,rowspan){const th=node('th');if(rowspan)th.rowSpan=rowspan;th.scope='col';if(c.index===0)th.classList.add('ident');if(c.index===1)th.classList.add('genotype');if([6,12].includes(c.index))th.classList.add('group-start');const b=button('',()=>openFilter(c.id),'head-button');b.append(node('span',state.headers[c.id]));b.title='Filtrar e ordenar '+state.headers[c.id];b.setAttribute('aria-label','Filtrar e ordenar '+state.headers[c.id]);if(state.filters[c.id])b.classList.add('filtered');if(state.sort?.id===c.id){b.append(node('span',state.sort.direction==='asc'?'▲':'▼','sort-indicator'));th.setAttribute('aria-sort',state.sort.direction==='asc'?'ascending':'descending');}th.append(b);return th;}
  function render(){
    $('matrix').classList.toggle('compact',state.compact);
    $('density').setAttribute('aria-pressed',state.compact);
    activeEdit=null;setTheme();document.title=state.title;$('title').textContent=state.title;$('subtitle').textContent=state.subtitle;
    $('commercial').setAttribute('aria-pressed',state.scale==='comercial');$('research').setAttribute('aria-pressed',state.scale==='pesquisa');
    $('scale-description').textContent=state.scale==='comercial'?'Notas de 1 a 9 · quanto maior, melhor':'Notas de 1 a 9 · quanto menor, melhor';
    $('legend-scale').textContent=state.scale==='comercial'?'Escala comercial':'Escala pesquisa';$('legend-ticks').replaceChildren(...Array.from({length:9},(_,i)=>node('span',state.scale==='comercial'?i+1:9-i)));
    $('search').value=state.search;$('undo').disabled=!state.deleted?.length;
    $('active-filters').replaceChildren(...Object.entries(state.filters).map(([id,f])=>{const b=button(filterDescription(id,f)+' ×',()=>{delete state.filters[id];refresh();});b.setAttribute('aria-label','Remover filtro '+filterDescription(id,f));return b;}));
    const columns=C.visibleColumns(state),groups=C.columnGroups(columns);
    const first=node('tr'),second=node('tr'),span=groups.length?2:1;
    first.append(makeHeader(columns[0],span));
    for(const {group,columns:items} of groups){
      const th=node('th',undefined,'group '+['agro','fito','qual'][group]);
      th.append(node('span',state.groups[group]));
      th.title=state.groups[group];
      th.colSpan=items.length;th.style.color=C.THEMES[state.theme].groupInk?.[group]||'';th.scope='colgroup';first.append(th);
      items.forEach(c=>second.append(makeHeader(c)));
    }
    const actions=node('th','Ações');actions.rowSpan=span;first.append(actions);
    $('head').replaceChildren(...(groups.length?[first,second]:[first]));
    const widths=state.compact
      ? columns.map(c=>c.id==='genotype'?152:c.id==='ciclo'?49:c.type==='number'?72:c.type==='text'?94:48).concat(84)
      : columns.map(c=>c.id==='genotype'?210:c.type==='number'?102:c.type==='text'?116:83).concat(110);
    $('matrix').style.minWidth=widths.reduce((sum,w)=>sum+w,0)+'px';
    $('cols').replaceChildren(...widths.map(w=>{const col=node('col');col.style.width=w+'px';return col;}));
    const rows=C.viewRows(state),fragment=document.createDocumentFragment();
    rows.forEach((row,index)=>{
      const tr=node('tr');tr.dataset.id=row.id;
      columns.forEach(c=>{const td=node('td',C.format(C.displayValue(row,c.id,state.scale)));td.dataset.row=row.id;td.dataset.col=c.id;td.tabIndex=0;td.setAttribute('aria-label',state.headers[c.id]+' · '+row.genotype+' · '+td.textContent);if(c.group>=0)td.style.backgroundColor=C.color(state,c.id,row[c.id]);if(c.type!=='text')td.classList.add('numeric');if(!C.knownCategory(c.id,row[c.id])){td.classList.add('review');td.title='Categoria sem classificação de cor. Disponível para revisão.';}if(c.id==='originalId')td.title='Identificação original; preservada ao ordenar e mesclar.';else td.onclick=()=>startEdit(td);tr.append(td);});
      const cell=node('td',undefined,'actions');
      for(const [label,direction,disabled]of [['↑',-1,index===0],['↓',1,index===rows.length-1]]){const b=button(label,()=>{C.moveRow(state,row.id,direction);refresh();focusCell(row.id,'genotype');});b.disabled=!!state.sort||disabled;b.title=state.sort?'Volte à ordem manual para mover genótipos':direction<0?'Subir':'Descer';b.setAttribute('aria-label',(direction<0?'Subir ':'Descer ')+row.genotype);cell.append(b);}
      const del=button('×',()=>confirmDelete(row.id),'delete');del.title='Excluir genótipo';del.setAttribute('aria-label','Excluir '+row.genotype);cell.append(del);tr.append(cell);fragment.append(tr);
    });
    $('body').replaceChildren(fragment);$('count').textContent=`${rows.length} de ${state.rows.length} genótipos`;$('empty-state').hidden=!!rows.length;
    requestAnimationFrame(measureHeader);
  }
  function measureHeader(){const tr=$('head').firstElementChild;if(tr)document.documentElement.style.setProperty('--first-head',tr.getBoundingClientRect().height+'px');const first=$('head').querySelector('th');if(first)document.documentElement.style.setProperty('--id-width',first.getBoundingClientRect().width+'px');}
  new ResizeObserver(measureHeader).observe($('table-scroll'));
  function findCell(id,col){return Array.from($('body').querySelectorAll('td[data-col]')).find(td=>td.dataset.row===id&&td.dataset.col===col);}
  function focusCell(id,col){const td=findCell(id,col);td?.focus({preventScroll:true});td?.scrollIntoView({block:'nearest',inline:'nearest'});}
  function cellError(edit,message){edit.td.classList.add('invalid');edit.input.setAttribute('aria-invalid','true');let label=edit.td.querySelector('.cell-error');if(!label){label=node('span',undefined,'cell-error');label.id='cell-error';label.setAttribute('role','alert');edit.td.append(label);}label.textContent=message;edit.input.setAttribute('aria-describedby',label.id);notice(message,true);}
  function startEdit(td,replace){
    if(td.dataset.col==='originalId'||activeEdit?.td===td)return;
    if(activeEdit&&!commitEdit()){activeEdit.input.focus();return;}
    const row=state.rows.find(r=>r.id===td.dataset.row);if(!row)return;
    // A preceding commit may have rebuilt the table; always resolve by stable identity.
    td=findCell(row.id,td.dataset.col)||td;const value=C.displayValue(row,td.dataset.col,state.scale),input=node('input');input.className='cell-input';input.value=replace??(C.empty(value)?'':C.format(value));input.setAttribute('aria-label','Editar '+state.headers[td.dataset.col]+' de '+row.genotype);input.autocomplete='off';input.spellcheck=false;if(C.COLUMNS.find(c=>c.id===td.dataset.col).type!=='text')input.inputMode='decimal';
    td.classList.add('editing');td.append(input);activeEdit={td,input,rowId:row.id,columnId:td.dataset.col,original:C.empty(value)?'':C.format(value)};
    input.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();const {rowId,columnId}=activeEdit;activeEdit=null;render();focusCell(rowId,columnId);return;}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.stopPropagation();const current=activeEdit;const cells=Array.from($('body').querySelectorAll('td[data-col]:not([data-col=originalId])')),pos=cells.indexOf(current.td),target=e.key==='Tab'?cells[pos+(e.shiftKey?-1:1)]:current.td;const identity=target?{id:target.dataset.row,col:target.dataset.col}:null;if(commitEdit()&&identity)focusCell(identity.id,identity.col);}
    };
    input.onblur=()=>{if(activeEdit?.input===input)commitEdit();};input.focus();if(replace===undefined)input.select();else input.setSelectionRange(input.value.length,input.value.length);
  }
  function commitEdit(){
    const edit=activeEdit;if(!edit)return true;
    if(edit.input.value===edit.original){activeEdit=null;edit.input.remove();edit.td.querySelector('.cell-error')?.remove();edit.td.classList.remove('editing','invalid');return true;}
    try{C.editCells(state,[{rowId:edit.rowId,columnId:edit.columnId,value:edit.input.value}]);activeEdit=null;refresh();return true;}catch(e){cellError(edit,e.message);return false;}
  }
  $('body').addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const td=e.target.closest('td[data-col]');if(!td||td.dataset.col==='originalId')return;if(e.key==='Enter'||e.key==='F2'){e.preventDefault();startEdit(td);}else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();startEdit(td,e.key);}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();startEdit(td,'');}});
  $('body').addEventListener('paste',e=>{
    const td=e.target.closest('td[data-col]');if(!td||td.dataset.col==='originalId')return;const content=e.clipboardData.getData('text/plain');if(e.target.tagName==='INPUT'&&!/[\t\r\n]/.test(content))return;
    e.preventDefault();const columns=C.visibleColumns(state),grid=content.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(r=>r.split('\t')),visible=C.viewRows(state),ri=visible.findIndex(r=>r.id===td.dataset.row),ci=columns.findIndex(c=>c.id===td.dataset.col),changes=[];
    try{if(ri+grid.length>visible.length)throw Error('A colagem excede as linhas visíveis. Inclua os genótipos antes de colar.');for(let r=0;r<grid.length;r++)for(let c=0;c<grid[r].length;c++){const column=columns[ci+c];if(!column)throw Error('A colagem excede as colunas da matriz.');try{C.validateValue(column,grid[r][c],state.scale);}catch(error){throw Error(visible[ri+r].genotype+' · '+column.label+': '+error.message);}changes.push({rowId:visible[ri+r].id,columnId:column.id,value:grid[r][c]});}C.editCells(state,changes);activeEdit=null;refresh();focusCell(td.dataset.row,td.dataset.col);notice(`${changes.length} células coladas e salvas.`);}catch(error){if(!activeEdit)startEdit(td);cellError(activeEdit,error.message);}
  });
  function closeDialog(){if(activeEdit)commitEdit();$('dialog').close();dialogUrls.forEach(URL.revokeObjectURL);dialogUrls=[];}
  function openDialog(title,wide=false){$('dialog-title').textContent=title;$('dialog-body').replaceChildren();$('dialog').classList.toggle('wide',wide);if(!$('dialog').open)$('dialog').showModal();return $('dialog-body');}
  $('dialog-close').onclick=closeDialog;$('dialog').addEventListener('close',()=>{dialogUrls.forEach(URL.revokeObjectURL);dialogUrls=[];});
  function field(labelText,type='text',value=''){const label=node('label',undefined,'form-field'),input=node('input');input.type=type;input.value=value;label.append(node('span',labelText),input);return{label,input};}
  function selectField(labelText,options,value){const label=node('label',undefined,'form-field'),input=node('select');options.forEach(([value,text])=>{const o=node('option',text);o.value=value;input.append(o);});input.value=value;label.append(node('span',labelText),input);return{label,input};}
  function checkField(text,checked=false){const label=node('label',undefined,'check-label'),input=node('input');input.type='checkbox';input.checked=checked;label.append(input,node('span',text));return{label,input};}
  function showError(parent,message){let error=parent.querySelector(':scope > .error-box');if(!error){error=node('div',undefined,'error-box');error.setAttribute('role','alert');parent.append(error);}error.textContent=message;}
  function clearFilters(){state.filters={};state.search='';state.onlyExperimental=false;refresh();}
  $('clear-filters').onclick=clearFilters;$('empty-clear').onclick=clearFilters;$('search').oninput=e=>{state.search=e.target.value;refresh();};
  document.querySelectorAll('[data-scale]').forEach(b=>b.onclick=()=>{C.switchScale(state,b.dataset.scale);refresh();});
  $('add').onclick=()=>{const body=openDialog('Incluir genótipo'),name=field('Nome do genótipo');name.input.required=true;body.append(name.label,node('p','O novo material será incluído no final da ordem manual, com as células de dados vazias.','muted'));const submit=()=>{try{const row=C.addRow(state,name.input.value);state.sort=null;state.filters={};state.search='';state.onlyExperimental=false;closeDialog();refresh();focusCell(row.id,'genotype');notice(row.genotype+' incluído. Filtros limpos para exibir o novo material.');}catch(e){showError(body,e.message);}};body.append(button('Incluir genótipo',submit,'primary'));name.input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};name.input.focus();};
  function confirmDelete(id){const row=state.rows.find(r=>r.id===id),body=openDialog('Excluir genótipo');body.append(node('p','Excluir “'+row.genotype+'”?'),node('p','Você poderá restaurar os dados e a posição usando Desfazer exclusão.','muted'));const actions=node('div',undefined,'dialog-actions');actions.append(button('Cancelar',closeDialog),button('Excluir genótipo',()=>{C.deleteRow(state,id);closeDialog();refresh();notice(row.genotype+' excluído. Use Desfazer exclusão para restaurar.');},'danger'));body.append(actions);}
  $('undo').onclick=()=>{try{const row=C.undoDelete(state);refresh();if(row)notice(row.genotype+' restaurado na posição manual original.');}catch(e){notice(e.message,true);}};
  function openFilter(id){
    const c=C.COLUMNS.find(c=>c.id===id),f=C.clone(state.filters[id]||{}),body=openDialog('Filtrar e ordenar · '+state.headers[id]);
    const sortbar=node('div',undefined,'button-group');sortbar.append(button(c.type==='text'?'A–Z':'Crescente',()=>{state.sort={id,direction:'asc'};closeDialog();refresh();}),button(c.type==='text'?'Z–A':'Decrescente',()=>{state.sort={id,direction:'desc'};closeDialog();refresh();}));if(state.sort)sortbar.append(button('Limpar classificação',()=>{state.sort=null;closeDialog();refresh();}));body.append(sortbar);
    const presence=selectField('Informação',[['any','Todas as células'],['present','Com informação'],['empty','Sem informação']],f.presence||'any');presence.label.style.marginTop='18px';body.append(presence.label);
    let query,values=[],op,a,b;
    if(c.type==='text'){
      query=field(id==='genotype'?'Genótipos separados por vírgula':'Contém o texto','text',f.query||'');body.append(query.label,node('p','Selecione um ou vários valores (qualquer um dos selecionados).','muted'));
      const list=node('div',undefined,'value-list');const options=[...new Set(state.rows.map(r=>r[id]).filter(v=>!C.empty(v)))].sort((x,y)=>String(x).localeCompare(String(y),'pt-BR'));
      options.forEach(value=>{const item=checkField(value,f.values?.includes(value));values.push({value,input:item.input});list.append(item.label);});body.append(list);
    }else{
      op=selectField('Condição',[['','Sem condição numérica'],['eq','Igual a (=)'],['gt','Maior que (>)'],['gte','Maior ou igual (≥)'],['lt','Menor que (<)'],['lte','Menor ou igual (≤)'],['between','Intervalo mínimo / máximo']],f.op||'');
      a=field('Valor / mínimo','text',C.empty(f.a)?'':C.format(f.a));b=field('Máximo','text',C.empty(f.b)?'':C.format(f.b));a.input.inputMode=b.input.inputMode='decimal';const grid=node('div',undefined,'form-grid');grid.append(a.label,b.label);body.append(op.label,grid);const toggle=()=>{a.label.hidden=!op.input.value;b.label.hidden=op.input.value!=='between';};op.input.onchange=toggle;toggle();
      if(c.type==='score')body.append(node('p','Limites na escala '+state.scale+'. Ao alternar a escala, este filtro mantém as mesmas reações.','muted'));
    }
    const actions=node('div',undefined,'dialog-actions');actions.append(button('Limpar filtro da coluna',()=>{delete state.filters[id];closeDialog();refresh();}),button('Aplicar filtro',()=>{
      try{const filter={presence:presence.input.value};if(query){filter.query=query.input.value.trim();filter.values=values.filter(v=>v.input.checked).map(v=>v.value);}else if(op.input.value){filter.op=op.input.value;filter.a=C.parseNumber(a.input.value);if(filter.a===null)throw Error('Informe o valor do filtro.');if(filter.op==='between'){filter.b=C.parseNumber(b.input.value);if(filter.b===null||filter.b<filter.a)throw Error('Informe um máximo maior ou igual ao mínimo.');}if(c.type==='score'&&[filter.a,filter.b].some(v=>v!==undefined&&(v<1||v>9)))throw Error('Use limites entre 1 e 9 para as notas.');}if(filter.presence==='any'&&!filter.query&&!filter.values?.length&&!filter.op)delete state.filters[id];else state.filters[id]=filter;closeDialog();refresh();}catch(e){showError(body,e.message);}
    },'primary'));body.append(actions);
  }
  for(const id of ['title','subtitle']){
    $(id).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}if(e.key==='Escape'){e.target.textContent=state[id];e.target.blur();}};
    $(id).onblur=e=>{const value=e.target.textContent.trim().replace(/[\r\n]+/g,' ');if(!value||value.length>500){e.target.textContent=state[id];notice('Use um texto de 1 a 500 caracteres.',true);return;}state[id]=value;document.title=state.title;save();};
    $(id).onpaste=e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain').replace(/[\r\n\t]+/g,' ');const selection=window.getSelection();if(selection.rangeCount){const range=selection.getRangeAt(0);range.deleteContents();range.insertNode(document.createTextNode(text));range.collapse(false);selection.removeAllRanges();selection.addRange(range);}};
  }
  $('density').onclick=()=>{state.compact=!state.compact;refresh();};
  $('columns').onclick=()=>{
    const body=openDialog('Colunas da tabela');
    const order=state.columnOrder.slice(),hidden=new Set(state.hiddenColumns);
    const list=node('div',undefined,'column-list');
    function draw(){
      list.replaceChildren();
      order.forEach((id,index)=>{
        const column=C.DATA_COLUMNS.find(c=>c.id===id);
        const row=node('div',undefined,'column-option');
        const toggle=checkField(state.headers[id],!hidden.has(id));
        toggle.input.onchange=()=>{if(toggle.input.checked)hidden.delete(id);else hidden.add(id);};
        row.append(toggle.label,node('span',state.groups[column.group],'muted'));
        for(const [step,label] of [[-1,'Subir'],[1,'Descer']]){
          const move=button(label,()=>{
            [order[index],order[index+step]]=[order[index+step],order[index]];
            draw();
            const moved=list.children[index+step].querySelectorAll('button')[step<0?0:1];
            (moved.disabled?moved.parentElement.querySelector('input'):moved).focus();
          });
          move.disabled=index+step<0||index+step>=order.length;
          move.setAttribute('aria-label',label+' '+state.headers[id]);
          row.append(move);
        }
        list.append(row);
      });
    }
    draw();
    const actions=node('div',undefined,'dialog-actions');
    actions.append(button('Restaurar padrão',()=>{order.splice(0,order.length,...C.DATA_COLUMNS.map(c=>c.id));hidden.clear();draw();}),button('Aplicar colunas',()=>{
      state.columnOrder=order;
      state.hiddenColumns=Array.from(hidden);
      closeDialog();refresh();
    },'primary'));
    body.append(node('p','Marque e reordene as colunas. Genótipo permanece fixo.','muted'),list,actions);
  };
  $('settings').onclick=()=>{
    const body=openDialog('Personalizar matriz',true),theme=selectField('Tema',[['original','Original da matriz'],['azul','Azul'],['biotrigo','Biotrigo']],state.theme);body.append(theme.label);
    const title=field('Título','text',state.title),subtitle=field('Subtítulo','text',state.subtitle);body.append(title.label,subtitle.label,node('h3','Grupos e cabeçalhos'));
    const groupFields=state.groups.map(g=>field('Grupo','text',g)),grid=node('div',undefined,'settings-columns');groupFields.forEach(f=>grid.append(f.label));const headerFields=C.COLUMNS.slice(1).map(c=>({c,...field(c.label,'text',state.headers[c.id])}));headerFields.forEach(f=>grid.append(f.label));body.append(grid,node('p','Os identificadores das colunas e o significado dos dados são preservados ao renomear.','muted'));
    body.append(button('Salvar personalização',()=>{try{const all=[title,subtitle,...groupFields,...headerFields];if(all.some(f=>!f.input.value.trim()||f.input.value.length>500))throw Error('Preencha todos os nomes com até 500 caracteres.');const labels=headerFields.map(f=>C.norm(f.input.value));if(new Set(labels).size!==labels.length||labels.includes('experimental')||labels.includes('id interno')||labels.includes('gid'))throw Error('Os cabeçalhos devem ser únicos e não podem usar Experimental, ID interno ou GID.');state.theme=theme.input.value;state.title=title.input.value.trim();state.subtitle=subtitle.input.value.trim();state.groups=groupFields.map(f=>f.input.value.trim());state.headers={...state.headers,...Object.fromEntries(headerFields.map(f=>[f.c.id,f.input.value.trim()]))};closeDialog();refresh();}catch(e){showError(body,e.message);}},'primary'));
  };
  function exportOptions(body,template=false){const scope=selectField('Linhas',[['view','Visão atual · filtros e ordem exibidos'],['all','Base completa · ordem manual']],'view'),scale=selectField('Escala do arquivo',[['comercial','Comercial · 9 = melhor'],['pesquisa','Pesquisa · 1 = melhor']],state.scale);const grid=node('div',undefined,'form-grid');if(!template)grid.append(scope.label);grid.append(scale.label);body.append(grid);return{scope:()=>scope.input.value,scale:()=>scale.input.value};}
  function saveExcel(options){const wb=IO.workbook(state,options);const bytes=window.SheetWriter.write(wb,{type:'array',bookType:'xlsx'});IO.download(bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',IO.baseName(options.template?'template':'matriz',options.scale)+'.xlsx');notice('Excel exportado na escala '+options.scale+'.');}
  $('template').onclick=()=>{const body=openDialog('Baixar template Excel'),options=exportOptions(body,true);body.append(node('p','Arquivo vazio com as abas Dados, Instruções e Metadados. As colunas de notas usam a escala escolhida. DEE, Estat. e Prot. mantêm seus valores.','muted'),button('Baixar template .xlsx',()=>{try{saveExcel({template:true,scale:options.scale()});}catch(e){showError(body,e.message);}},'primary'));};
  $('exports').onclick=()=>{
    const body=openDialog('Exportar matriz'),options=exportOptions(body),layout=selectField('Formato do PNG',[['auto','Altura automática · matriz completa'],['panorama','Panorâmico 16:9 · dividir em partes se necessário']],'auto');body.append(layout.label);
    const grid=node('div',undefined,'export-buttons');
    grid.append(button('Exportar Excel',()=>{try{saveExcel({scope:options.scope(),scale:options.scale()});}catch(e){showError(body,e.message);}}),button('Exportar CSV',()=>{IO.download(IO.csv(state,{scope:options.scope(),scale:options.scale()}),'text/csv;charset=utf-8',IO.baseName('matriz',options.scale())+'.csv');notice('CSV UTF-8 exportado com separador ponto e vírgula.');}));
    const png=button('Exportar PNG',async()=>{png.disabled=true;notice('Gerando PNG com a fonte Montserrat…');try{const canvases=await IO.pngCanvases(state,{scope:options.scope(),scale:options.scale(),layout:layout.input.value}),result=node('div');result.append(node('p',canvases.length===1?'Imagem pronta para baixar:':`${canvases.length} imagens prontas. Baixe cada parte abaixo:`));for(let i=0;i<canvases.length;i++){const canvas=canvases[i],blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível gerar a imagem.')),'image/png')),url=URL.createObjectURL(blob);dialogUrls.push(url);const a=node('a',`Baixar PNG${canvases.length>1?' · parte '+(i+1):''} (${canvas.width} × ${canvas.height})`);a.href=url;a.download=IO.baseName('matriz',options.scale())+(canvases.length>1?'-parte-'+(i+1):'')+'.png';a.style.display='block';result.append(a);if(canvases.length===1)a.click();}body.querySelector('.png-results')?.remove();result.className='png-results info-box';body.append(result);notice('PNG gerado com títulos, legenda e todas as linhas do escopo escolhido.');}catch(e){showError(body,e.message);notice(e.message,true);}finally{png.disabled=false;}});grid.append(png,button('Baixar HTML protegido',async()=>{try{IO.download(await IO.htmlSnapshot(state,sessionPassword,exportSource),'text/html;charset=utf-8',IO.baseName('aplicativo',state.scale)+'.html');notice('HTML protegido exportado com a base completa.');}catch(e){showError(body,e.message);}}),button('Backup JSON completo',()=>{IO.download(JSON.stringify(state,null,2),'application/json',IO.baseName('backup',state.scale)+'.json');notice('Backup completo exportado.');}));body.append(grid,node('p','O HTML protegido inclui a base completa e pede a mesma senha. Os arquivos Excel, CSV, PNG e JSON podem ser lidos diretamente depois de baixados.','muted'));
  };
  $('import-excel').onclick=()=>{$('excel-file').value='';$('excel-file').click();};
  $('excel-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>12*1024*1024)throw Error('Use um arquivo .xlsx de até 12 MB.');const imported=IO.readWorkbook(await file.arrayBuffer());showImport(imported,file.name);}catch(error){const body=openDialog('Não foi possível ler o Excel');showError(body,error.message);}};
  function showImport(imported,filename){
    const body=openDialog('Importar Excel · revisar e confirmar',true);body.append(node('p',filename,'muted'));
    const scale=selectField('Escala de origem',[['','Escolha a escala do arquivo'],['comercial','Comercial · 9 = melhor em todas as notas'],['pesquisa','Pesquisa · 1 = melhor em todas as notas'],['legado','Legado misto · doenças em pesquisa; Acam., PHS e PH em comercial']],imported.scale),mode=selectField('Como aplicar',[['merge','Mesclar com a base atual'],['replace','Substituir toda a base']],'merge'),confirmed=checkField(imported.scale?'Confirmo a escala indicada nos metadados.':'Confirmo que escolhi a escala correta; os valores não determinam a escala.'),erase=checkField('Vazios apagam os valores atuais na mesclagem'),replace=checkField('Confirmo a substituição de toda a base atual.');
    const grid=node('div',undefined,'form-grid');grid.append(scale.label,mode.label);body.append(grid,node('p',imported.scale?'Metadados encontrados: escala '+imported.scale+'. Confirme antes de continuar.':'Arquivo sem metadados de escala: a escolha explícita é obrigatória.','info-box'),confirmed.label,erase.label,replace.label);replace.label.hidden=true;
    const previewBox=node('div'),actions=node('div',undefined,'dialog-actions');let preview=null;
    const apply=button('Confirmar importação',()=>{if(!preview||preview.errors.length)return;try{if(preview.mode==='replace'&&!replace.input.checked)throw Error('Confirme a substituição de toda a base.');C.checkUnique(preview.rows);state.rows=C.clone(preview.rows);state.deleted=[];closeDialog();refresh();notice(`Importação salva: ${preview.added} novos, ${preview.updated} atualizados.${C.viewRows(state).length<state.rows.length?' Filtros ativos continuam aplicados.':''}`);}catch(e){showError(body,e.message);}},'primary');apply.disabled=true;
    const invalidate=()=>{preview=null;apply.disabled=true;previewBox.replaceChildren();replace.label.hidden=mode.input.value!=='replace';erase.label.hidden=mode.input.value!=='merge';};[scale.input,mode.input,confirmed.input,erase.input].forEach(el=>el.onchange=invalidate);
    const validate=button('Validar e ver prévia',()=>{
      try{if(!scale.input.value||!confirmed.input.checked)throw Error('Escolha e confirme a escala de origem.');body.querySelector(':scope > .error-box')?.remove();preview=C.importPreview(state,imported.table,{scale:scale.input.value,mode:mode.input.value,eraseBlanks:erase.input.checked,columnMap:imported.columnMap});previewBox.replaceChildren();
        const chips=node('div',undefined,'summary-chips');chips.append(node('span',`${preview.added} novos`),node('span',`${preview.updated} atualizados`),node('span',`${preview.warnings.length} avisos`),node('span',`${preview.errors.length} erros`));previewBox.append(chips);
        if(preview.errors.length)previewBox.append(node('div',preview.errors.join('\n'),'error-box'));if(preview.warnings.length){const details=node('details'),summary=node('summary',`${preview.warnings.length} avisos para revisão`);details.append(summary,node('p',preview.warnings.join('\n'),'warning-box'));previewBox.append(details);}
        const scroll=node('div',undefined,'preview-table'),table=node('table'),thead=node('thead'),tr=node('tr');['Ação',...C.COLUMNS.slice(1).map(c=>state.headers[c.id]),'Experimental'].forEach(v=>tr.append(node('th',v)));thead.append(tr);table.append(thead);const tbody=node('tbody');preview.entries.forEach(entry=>{const row=preview.rows.find(r=>r.id===entry.rowId),r=node('tr');r.append(node('td',entry.action));C.COLUMNS.slice(1).forEach(c=>r.append(node('td',C.format(C.displayValue(row,c.id,state.scale)))));r.append(node('td',row.experimental?'Sim':'Não'));tbody.append(r);});table.append(tbody);scroll.append(table);previewBox.append(node('p','Prévia do resultado na escala de exibição atual: '+state.scale+'. Nada foi gravado.','muted'),scroll);apply.disabled=!!preview.errors.length;
      }catch(e){showError(body,e.message);apply.disabled=true;}
    });actions.append(validate,apply);body.append(actions,previewBox);
  }
  $('restore').onclick=()=>{$('json-file').value='';$('json-file').click();};
  $('json-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>15*1024*1024)throw Error('Backup acima de 15 MB.');const backup=C.validateState(JSON.parse(await file.text())),body=openDialog('Restaurar backup completo');body.append(node('p',`“${backup.title}”: ${backup.rows.length} genótipos. Esta restauração substitui os dados e configurações atuais.`));body.append(button('Restaurar e substituir',()=>{backup.storageId=state.storageId;state=backup;closeDialog();refresh();notice('Backup restaurado sem conversão adicional das notas.');},'primary'));}catch(error){const body=openDialog('Backup inválido');showError(body,error.message);}};
  $('licenses').onclick=()=>{const body=openDialog('Sobre e licenças');body.append(node('p','Matriz de performance genética · formato 3'),node('p','Aplicativo estático. Montserrat, leitor SheetJS 0.20.3 e exportador xlsx-js-style 1.2.0 estão incorporados. O aplicativo funciona sem internet. O salvamento automático depende do armazenamento permitido pelo navegador.','muted'));for(const [title,id]of [['Montserrat · SIL Open Font License','montserrat-license'],['Bibliotecas Excel · Apache 2.0','excel-licenses']]){const details=node('details');details.append(node('summary',title),node('pre',$(id).textContent,'license-text'));body.append(details);}};
  $('unlock-form').onsubmit=async event=>{
    event.preventDefault();
    const input=$('matrix-password'),submit=$('unlock-submit'),status=$('unlock-status');
    if(submit.disabled)return;
    submit.disabled=true;
    status.textContent='';
    const password=input.value;
    try{
      const initial=C.validateState(await protection.open(source,password));
      sessionPassword=password;
      state=initial;
      storageKey=initial.storageId+':sealed-v1';
      let legacyKey,localWarning,cached,previous;
      try{
        cached=localStorage.getItem(storageKey);
        if(!cached)previous=localStorage.getItem(initial.storageId);
      }catch{localWarning='Não foi possível recuperar o salvamento deste navegador.';}
      if(cached){
        const payload=JSON.parse(cached);
        try{
          state=C.validateState(await protection.open(payload,password));
        }catch{
          const field=$('previous-password-field'),oldInput=$('previous-password');
          field.hidden=false;
          try{
            state=C.validateState(await protection.open(payload,oldInput.value));
          }catch{
            status.textContent='Digite a senha anterior para preservar as edições salvas neste navegador.';
            oldInput.focus();
            return;
          }
          try{
            const migrated=await protection.seal(state,password);
            localStorage.setItem(storageKey,JSON.stringify(migrated));
          }catch{
            status.textContent='Não foi possível salvar as edições com a nova senha. O salvamento anterior foi preservado.';
            return;
          }
        }
      }else if(previous){
        state=C.validateState(JSON.parse(previous));
        legacyKey=initial.storageId;
      }
      $('unlock-screen').hidden=true;
      $('matrix-app-shell').hidden=false;
      render();
      input.value='';
      $('previous-password').value='';
      $('lock-matrix').focus();
      if(localWarning)notice(localWarning,true);
      else if(legacyKey)save(legacyKey);
      else notice('Matriz desbloqueada · '+state.rows.length+' genótipos.');
    }catch(error){
      status.textContent=error.message;
      input.select();
      input.focus();
    }finally{submit.disabled=false;}
  };
  $('lock-matrix').onclick=async()=>{
    if(!commitEdit())return;
    if(await save())location.reload();
  };
})();

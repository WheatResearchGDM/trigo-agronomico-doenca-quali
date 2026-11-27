# Matriz de performance genética de trigo

Abra o app publicado ou use o servidor local. A matriz é desbloqueada com a senha. O HTML contém os dados criptografados, a fonte Montserrat e as bibliotecas Excel.

## Uso

- Use **Mostrar genótipos** para desbloquear a matriz. O salvamento local e o HTML exportado ficam criptografados. As exportações Excel, CSV, PNG e JSON podem ser lidas diretamente.
- A senha deve ser armazenada fora do repositório. Versões antigas do repositório contêm a base original.

- Clique nas células para editar. Enter confirma, Esc cancela, Tab/Shift+Tab navegam. Aceita colagem retangular do Excel e números como `106,3` e `5.377,2`.
- Use Comercial/Pesquisa para alternar somente as 15 colunas de notas. As cores e os materiais filtrados são preservados.
- Clique em um cabeçalho para filtrar ou ordenar. “Limpar classificação”, no próprio cabeçalho, restaura a sequência salva; as setas movimentam materiais inteiros.
- “Personalizar” altera tema, título, subtítulo e cabeçalhos.
- Baixe o template, preencha a aba Dados e use “Importar Excel”. Confirme a escala, valide a prévia e confirme a importação. Mesclagem preserva IDs, ordem e valores existentes quando o arquivo tem vazios; a opção de apagar vazios é explícita.
- “Exportar” oferece Excel, CSV, PNG, HTML e JSON. Excel, CSV e PNG permitem visão atual ou base completa. HTML e JSON sempre contêm a base completa.
- Guarde um backup JSON ou HTML atualizado. O salvamento automático é local ao navegador, sem sincronização entre usuários ou dispositivos.

O **Modo compacto** reduz a largura da tabela e mantém os números em negrito. A preferência é salva no navegador. A opção **Colunas** permite ocultar e reordenar. O genótipo permanece fixo. As novas colunas começam vazias. DEE e Estat. ficam mais vermelhos com valores mais altos, e Prot. fica mais verde. Esses três valores e cores são independentes da escala ativa.

## Dados e escalas

Os 32 genótipos, identificações # e dois destaques experimentais foram preservados. A migração inicial converte apenas Gib., Brus., Oídio, MA, FF e Bact. para a escala interna comercial. Acam., PHS e PH já estavam na escala comercial. O formato versionado impede dupla conversão. PH mantém o significado da referência, sem interpretação adicional.

As 15 notas aceitam decimais de 1 a 9. Vazios são ausência de informação. Categorias desconhecidas ficam neutras para revisão. RD Index/RD Yield usam limites relativos à base completa.

## Desenvolvimento

Sem instalação de dependências para uso, build ou testes. Node.js 20 ou superior:

```sh
node scripts/build.mjs
node --test tests/core.test.cjs
node scripts/serve.mjs
```

Código em `src/`; distribuição autossuficiente em `index.html` e `dist/index.html`. `scripts/prepare.mjs` recupera as versões fixadas das dependências e extrai os recursos da referência; não é necessário para executar o aplicativo.

Leitura de Excel: SheetJS 0.20.3. Escrita com estilos: xlsx-js-style 1.2.0, isolado e usado somente para exportação. Licenças Apache 2.0 e SIL OFL preservadas em `vendor/` e no HTML.

## Verificação executada

21 testes automatizados passaram: preservação dos 32 materiais; migração de escalas; 8↔2 e 7,5↔2,5; entrada pt-BR; validação atômica; inclusão/exclusão/desfazer; movimento sob filtros; ordenação e retorno manual; filtros equivalentes; edição por identidade; cores; importação nas três escalas; templates; exportação/reimportação real de XLSX nas duas escalas; CSV; backup versionado; distribuição sem CDN.

No navegador foram verificados edição e erro junto à célula, troca de escala, equivalência do filtro ≥7/≤3 com 18 materiais, importação do Excel exportado (32 atualizados, zero avisos/erros), confirmação da prévia, inclusão/exclusão/desfazer, persistência após recarregar, tema azul, Montserrat e alinhamento dos cabeçalhos fixos (42 px em ambas as referências).

PNG foi gerado a 3518×3114 na base completa e dividido em duas imagens 3518×1978 no modo panorâmico. A inspeção visual do arquivo PNG final não pôde ser concluída por restrição do navegador de automação ao abrir URLs blob; geração e dimensões foram confirmadas. O navegador integrado pode restringir downloads sucessivos; o aplicativo oferece links individuais para as partes do PNG.

## Limites

- Importação `.xlsx`: até 12 MB e 10.000 genótipos. Sem execução de macros ou fórmulas importadas.
- Números usam precisão numérica nativa do JavaScript/Excel; não há arredondamento deliberado ao salvar.
- Números textuais ambíguos como `5.377` exigem `5.377,0` para milhar ou `5,377` para decimal.
- O histórico de desfazer exclusão vale para a sessão atual. O armazenamento local depende das permissões do navegador.
- PNG panorâmico divide matrizes grandes para preservar legibilidade. Textos excepcionalmente longos podem exigir altura maior que 16:9.

O deploy inicial contém a base original normalizada. Edições feitas por um visitante permanecem no navegador desse visitante e não alteram automaticamente o repositório.

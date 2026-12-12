# VerificaMalha

Aplicação local (HTML/JS/CSS) para:
1. carregar um DayRep em HTML,
2. organizar os segmentos por matrícula em linha do tempo,
3. cadastrar restrições de malha,
4. analisar impactos e gerar eventos.

## Arquivos principais

- `index.html`: upload do DayRep, parsing, filtro por data, mapa das etapas e timeline por matrícula.
- `restricoes.html`: cadastro/edição/exclusão de restrições.
- `analise.html`: cruzamento DayRep x restrições e lista de eventos.
- `handover.html`: organização de parágrafos por prefixos e números.

## Como usar

1. Abra `index.html` no navegador e carregue o DayRep (`DayRep.html` ou equivalente).
2. Verifique a timeline (ordem cronológica por matrícula), incluindo voo anterior e sucessor por etapa.
3. Abra `restricoes.html` e cadastre as regras desejadas.
4. Abra `analise.html` para visualizar os eventos detectados.

### Handover

Abra `handover.html` pelo menu, informe um prefixo por linha na ordem desejada e cole o texto com os parágrafos separados por linhas em branco. As seções de prefixos e texto podem ser recolhidas ou expandidas pelos respectivos títulos. Uma linha iniciada por um prefixo também começa um novo relato, mesmo sem linha em branco; as demais linhas continuam no mesmo parágrafo. Ao organizar, os parágrafos são agrupados pelos prefixos (sem distinção entre maiúsculas e minúsculas), seguidos dos que começam por números em ordem numérica e, por fim, dos demais na ordem original. Prefixos sem parágrafos aparecem com “Sem relatos”. Se vários prefixos corresponderem ao início de um parágrafo, prevalece o primeiro da lista. O resultado se expande conforme o conteúdo e pode ser copiado pelo botão correspondente. Os campos e o resultado permanecem salvos no navegador até usar **Apagar registros**; após editar os campos, organize novamente para atualizar o resultado.

## Persistência local

A aplicação usa `localStorage`:

- `currentDayRepSegments`: segmentos enriquecidos do DayRep.
- `currentDayRepMeta`: metadados do último DayRep carregado.
- `restrictionsV2`: restrições cadastradas.
- `lastAnalysis`: última análise gerada.
- `wxConfig`: configuração meteorológica, incluindo coordenadas das bases usadas no mapa e na consulta meteo.
- `handoverV1`: prefixos, texto e resultado do handover.

Ao carregar um novo DayRep em `index.html`, a chave `lastAnalysis` é removida para forçar nova análise.

## Campos de restrição implementados

- Restriction Type
- ARPT_IATA_Arr
- ARPT_IATA_Orig
- Weekday
- Day (aceita valores únicos, múltiplos separados por vírgula, intervalos como `1-15`, ou datas associadas como `15/08`)
- Month (aceita números `1-12`, nomes/abreviações em português ou inglês como `JUL`, `AGO`, listas e intervalos como `1-6`, ou mês/ano como `08/2026`)
- Year (aceita ano único como `2026`, múltiplos e intervalos como `2025-2027`)
- Init_Hour1 / End_Hour1
- Init_Hour2 / End_Hour2
- Init_Hour3 / End_Hour3
- Fleet_Type
- Max Arr Delay Time / Anticipation
- Max Dep Delay Time / Anticipation
- Max Ground Time
- Max Duty Time
- Min Crew Composition
- Effective Date / início de validade
- Expiration Date / validade
- Description / remarks

Campos vazios funcionam como wildcard (não restritivo). Day, Month e Year operam de forma associativa para filtrar dias específicos de meses ou meses de determinados anos.

## Lógica de análise

- Critérios gerais em **AND**.
- Blocos de hora em **OR** entre as 3 janelas.
- `Max Arr Delay/Anticipation`: compara `Atraso/Adiantamento de Chegada` (`ETA − STA`, com fallback para `OrigSTA` quando `STA` não existir) com o limite cadastrado. Valor positivo = máximo de atraso; valor negativo = máximo de antecipação aceitável.
- `Max Dep Delay/Anticipation`: compara `Atraso/Adiantamento de Partida` (`ETD − STD`, com fallback para `OrigSTD` quando `STD` não existir) com o limite cadastrado. Valor positivo = máximo de atraso; valor negativo = máximo de antecipação aceitável.
- `Max Ground Time`: compara tempo de solo estimado entre chegada atual e partida da próxima etapa da mesma matrícula.
- `Min Crew Composition`: compara com `Crew #` do DayRep (evento quando crew real fica abaixo do mínimo exigido).

## Suposições de parsing do DayRep

Parser implementado com heurística resiliente para DayRep HTML:

1. Procura linha de cabeçalho com `DATE`, `REG`, `DEP`, `ARR`, `STD`, `STA`.
2. Usa primeira ocorrência de cada coluna principal (evita colunas repetidas do relatório).
3. Aceita datas `dd/mm/yy` ou `dd/mm/yyyy` e horários `HH:MM`.
4. Para referências operacionais, usa a hierarquia `ETD > STD > OrgSTD` na partida e `ETA > STA > OrgSTA` no pouso.
5. Ajusta cruzamento de meia-noite quando horário de chegada é menor que partida.
6. Ignora linhas sem dados mínimos de voo.

## Visualização gráfica em `index.html`

- Filtro por data com base nas datas encontradas no DayRep carregado.
- Mapa 2D com projeção simples latitude/longitude usando as coordenadas cadastradas em `meteo.html`.
- Linhas ligando origem e destino das etapas filtradas.
- Destaque para bases sem coordenadas cadastradas, impedindo a plotagem da rota correspondente.

Essas heurísticas foram validadas com o `DayRep.html` presente no repositório.

# Estudos para Concursos

Espaço de estudos para concursos públicos: chat tutor, simulados, flashcards
importados com aulas geradas por tema, aulas em voz, questões de frases,
mapas mentais e busca de concursos disponíveis (prefeituras do norte de MG,
estadual e federal).

## Estrutura

- `client/` — interface (React + TypeScript)
- `server/` — ações do servidor e schema do banco
- `drizzle/` — migrações do banco de dados
- `conteudo/` — o conteúdo do espaço, exportado em Markdown/JSON:
  - `aulas-flashcards/` — aulas geradas a partir dos flashcards, por matéria
  - `aulas-em-voz/` — roteiros/transcrições das aulas em voz
  - `mapas-mentais/` — mapas mentais das aulas
  - `flashcards-importados/` — flashcards brutos importados, um JSON por grupo
  - `concursos-disponiveis.json` — concursos encontrados na busca automática
  - `frases.json` — todas as questões de frases geradas
  - `questoes-das-aulas.json` — questões geradas para as aulas
  - `indice.json` — contagens e índice das aulas e grupos de flashcards
- `audios/` — MP3s das aulas em voz (upload manual, arquivos binários)
- `scripts/exportar-conteudo.py` — exporta código e conteúdo do espaço para cá

## Observações

Este espaço roda na estrutura do Muse (runtime de espaços, geração de
conteúdo e voz no servidor); o repositório é o código-fonte e o conteúdo
completo do espaço, não uma versão que rode sozinha fora dessa estrutura.

Fora do repositório ficam o banco de dados em si, o progresso de estudo,
as respostas, os simulados e o chat (decisão do Marcos), e os MP3 das aulas
em voz no push automático de texto (binários; sobem manualmente para
`audios/`, e aqui ficam os roteiros em `conteudo/aulas-em-voz/`).

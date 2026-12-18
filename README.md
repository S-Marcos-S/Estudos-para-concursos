# Estudos para Concursos

Espaço de estudos para concursos públicos: chat tutor, simulados, flashcards
importados com aulas geradas por tema, aulas em voz, questões de frases,
mapas mentais e busca de concursos disponíveis (prefeituras do norte de MG,
estadual e federal).

## Estrutura

- `client/` — interface (React + TypeScript)
- `server/` — ações do servidor e schema do banco
- `drizzle/` — migrações do banco de dados
- `conteudo/` — conteúdo gerado automaticamente, exportado em Markdown/JSON:
  - `aulas-flashcards/` — aulas geradas a partir dos flashcards, por matéria
  - `aulas-em-voz/` — roteiros/transcrições das aulas em voz
  - `mapas-mentais/` — mapas mentais das aulas
  - `concursos-disponiveis.json` — concursos encontrados na busca automática
  - `frases.json`, `questoes-das-aulas.json`, `indice.json`
- `scripts/exportar-conteudo.py` — exporta código e conteúdo do espaço para cá

## Observações

Este espaço roda na estrutura do Muse (runtime de espaços, geração de
conteúdo e voz no servidor); o repositório é o código-fonte e o conteúdo
gerado, não uma versão que rode sozinha fora dessa estrutura.

Não estão no repositório: progresso de estudo, respostas, conversas,
flashcards brutos importados, banco de dados e os áudios MP3 das aulas em
voz (arquivos binários; aqui ficam os roteiros).

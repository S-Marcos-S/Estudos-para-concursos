# PA, PG e MATRIZES

- Matéria/grupo: Vestibular · Matemática
- Tema: PA, PG e MATRIZES
- Duração estimada: 15 min
- Flashcards cobertos: 15
- Gerada em: 2026-12-18

Nesta aula, **PA** e **PG** serão trabalhadas pelo termo geral, pela razão e pelas somas. Em **matrizes**, o essencial é identificar linhas e colunas para transpor, multiplicar e inverter. Os exemplos mostram como transformar os dados em contas curtas e diretas.

## Progressão aritmética (PA)

- **Termo geral da PA:** a_n = a_1 + (n-1)·r, somando ao primeiro termo o produto da razão por n-1.
- **Descobrir a_1 e r pela soma:** se S_n = 3n² - 2n, então S_1 = 1 e **a_1 = 1**; como S_2 = 8, tem-se a_2 = 7 e **r = 6**.
- **Encontros em PA:** os andares comuns a 1, 3, 5, 7... e 1, 4, 7, 10... são 1, 7, 13..., de razão 6; o 20º termo é 1 + 19·6 = **115 andares**.

## Progressão geométrica (PG)

- **Termo geral da PG:** a sequência segue a_1, a_1·q, a_1·q·q, a_1·q·q·q..., multiplicando cada termo pela razão **q**.
- **Três termos em PG:** fixe o termo do meio e escreva b/q, b, b·q; no paralelepípedo com dimensões nessa ordem e b = 2, o volume é **b³ = 8**.
- **Encontrar q por equações:** com 6 = a_1·q e 54 = a_1·q³, as razões entre as partes são iguais; multiplicando cruzado, encontra-se q.
- **Soma de PG finita:** identifique **a_1** como primeiro termo, **q** como razão e **n** como número de elementos.
- **Soma de PG infinita:** em 1 + 1/2 + 1/4 + 1/8 + ..., multiplique por **2**, número que faz o segundo termo se tornar o primeiro, para montar a relação da soma.

## Matrizes

- **Dimensão:** a notação é sempre **linha × coluna**; assim, uma matriz 4x2 tem 4 linhas e 2 colunas.
- **Elemento a_ij:** **i** indica a linha e **j** indica a coluna do termo.
- **Matriz transposta:** a linha vira coluna e vice-versa; em especial, a primeira linha vira a primeira coluna.
- **Multiplicação:** no exemplo, A é 3x2 e B é 2x3; multiplique cada linha por uma coluna, termo a termo, e some os produtos, primeiro com primeiro e segundo com segundo.

- **Leitura de a_ij:** se a_ij é o dinheiro transferido do banco i para o banco j, cada linha reúne as transferências de um banco; somando as linhas, o **banco 1** tem a maior movimentação.
- **Matriz inversa:** A^-1 satisfaz A·A^-1 = **matriz identidade**, o “1” das matrizes, como em 2·(1/2) = 1; monte esse produto e resolva os sistemas obtidos.

## Pontos-chave

- PA: a_n = a_1 + (n-1)·r; se S_n = 3n² - 2n, então a_1 = 1 e r = 6.
- Andares comuns em PA de razão 6: o 20º termo é 1 + 19·6 = 115.
- PG: os termos seguem a_1, a_1·q, a_1·q²...; três termos podem ser escritos como b/q, b, b·q, com produto b³.
- Matriz m×n significa m linhas e n colunas; em a_ij, i é a linha e j é a coluna.
- Na transposta, linhas viram colunas; na inversa, A·A^-1 é a matriz identidade.

## Questões comentadas

### Questão 1

*Tema: PA: soma e termo geral*

Uma PA tem soma dos n primeiros termos dada por S_n = 3n² - 2n. Um candidato determinou o primeiro termo, a razão e o vigésimo termo dessa PA. Qual trio está correto?

- **A)** a_1 = 1, r = 6 e a_20 = 115
- **B)** a_1 = 1, r = 6 e a_20 = 121
- **C)** a_1 = 1, r = 7 e a_20 = 134
- **D)** a_1 = 8, r = 6 e a_20 = 122

**Resposta: A**

Como S_1 = 1, tem-se a_1 = 1; como S_2 = 8, tem-se a_2 = 7 e, portanto, r = 6, donde a_20 = 1 + 19·6 = 115. A alternativa mais tentadora confunde a_2 = 7 com a razão, enquanto outra usa n em lugar de n - 1 no termo geral.

### Questão 2

*Tema: PG: razão e três termos*

Numa PG de termos positivos, valem a_1·q = 6 e a_1·q³ = 54. Qual trio apresenta corretamente a razão, o primeiro termo e o produto dos três primeiros termos?

- **A)** q = 9, a_1 = 2/3 e produto = 216
- **B)** q = 3, a_1 = 6 e produto = 5832
- **C)** q = 3, a_1 = 2 e produto = 216
- **D)** q = 3, a_1 = 2 e produto = 8

**Resposta: C**

Dividindo a segunda igualdade pela primeira, obtém-se q² = 9; como os termos são positivos, q = 3 e a_1 = 2. Os três primeiros termos são 2, 6 e 18, cujo produto é o cubo do termo do meio, 6³ = 216; a alternativa tentadora com produto 8 trata 2 como termo do meio, e não como primeiro termo.

### Questão 3

*Tema: Matrizes: multiplicação*

Sejam A uma matriz 3x2 e B uma matriz 2x3. No produto AB, qual expressão fornece o elemento situado na linha 2 e na coluna 2?

- **A)** a_21·b_21 + a_22·b_22
- **B)** a_12·b_21 + a_22·b_22
- **C)** a_21·b_12 + a_22·b_22
- **D)** a_12·b_12 + a_22·b_22

**Resposta: C**

Esse elemento resulta da linha 2 de A, formada por a_21 e a_22, multiplicada pela coluna 2 de B, formada por b_12 e b_22, termo a termo e somando os produtos. A alternativa mais tentadora usa b_21 em vez de b_12, trocando linha e coluna ao ler o índice de B.

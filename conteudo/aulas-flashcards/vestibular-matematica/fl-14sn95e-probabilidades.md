# Probabilidades

- Matéria/grupo: Vestibular · Matemática
- Tema: Probabilidades
- Duração estimada: 8 min
- Flashcards cobertos: 5
- Gerada em: 2026-12-18

Em probabilidade, muitos erros vêm de esquecer uma etapa, um cenário ou uma ordem possível. Por isso, **separe o problema em partes**: calcule cada probabilidade e depois combine os resultados por multiplicação, complementar ou permutação.

## Etapas consecutivas: calcule uma a uma

- **Duas bolas pretas** numa urna com 10 bolas, 5 pretas: **5/10 · 4/9** — após a primeira, restam 4 pretas em 9.
- **13 na segunda jogada**, entre 1 e 50: **49/50 · 1/49 = 1/50**, pois primeiro sai qualquer número exceto o 13.
- Nunca calcule só a primeira etapa: **separe e multiplique** as probabilidades consecutivas.

## Não esqueça o caso complementar

- **Pelo menos um** de 3 alunos fala inglês (30% cada): use **1 − nenhum fala** = **1 − 7/10 · 7/10 · 7/10 = 657/1000**.
- Para o **atraso**, some chuva (**30% · 1/2**) e **não chover** (**70% · 1/4**), obtendo **13/40**.

## Ordens diferentes também contam

Para 5 filhos, com **2 meninos (H) e 3 meninas (M)**, primeiro multiplique as probabilidades de uma sequência específica. Depois, multiplique pela **permutação** das ordens possíveis, como **HHMMM**, **HMHMM** e **MMMHH**, para abranger todos os casos.

## Pontos-chave

- Etapas consecutivas: calcule cada probabilidade separadamente, atualizando o que restou, e multiplique — ex.: 5/10 · 4/9.
- Sortear o 13 só na segunda jogada, entre 1 e 50: 49/50 · 1/49 = 1/50.
- Pelo menos um = 1 − nenhum: para 3 alunos com 30% de falar inglês, 1 − (7/10)³ = 657/1000.
- Chuva/sem chuva: 30% · 1/2 + 70% · 1/4 = 13/40; nunca esqueça a probabilidade de não chover.
- Quando várias ordens servem, multiplique a probabilidade de uma sequência pela permutação das ordens possíveis.

## Questões comentadas

### Questão 1

*Tema: Etapas consecutivas*

Considere duas retiradas sem reposição. I: de uma urna com 10 bolas, 5 pretas, saem duas pretas consecutivas. II: entre os números de 1 a 50, o 13 sai somente na segunda jogada. Qual é o par (I, II) de probabilidades?

- **A)** I = 1/5 e II = 1/50.
- **B)** I = 2/9 e II = 1/50.
- **C)** I = 1/4 e II = 1/49.
- **D)** I = 2/9 e II = 49/2500.

**Resposta: B**

Na urna, após uma preta restam 4 pretas em 9 bolas, logo 5/10 · 4/9 = 2/9; para o 13 sair só na segunda, é preciso não sair na primeira e sair na segunda: 49/50 · 1/49 = 1/50. O par com 49/2500 é tentador porque acerta a urna, mas mantém 50 no denominador da segunda jogada, ignorando o número já retirado.

### Questão 2

*Tema: Cenários complementares*

Em determinado dia, a probabilidade de chover é de 30%. Uma pessoa tem probabilidade 1/2 de se atrasar se chover e 1/4 de se atrasar se não chover. Qual é a probabilidade de ela se atrasar nesse dia?

- **A)** 3/20, obtido por 30% · 1/2, considerando o cenário de chuva.
- **B)** 13/40, obtido por 30% · 1/2 + 70% · 1/4, reunindo os dois cenários.
- **C)** 7/40, obtido por 70% · 1/4, considerando o cenário sem chuva.
- **D)** 3/8, obtido por (1/2 + 1/4)/2, reunindo os dois cenários.

**Resposta: B**

O atraso pode ocorrer com chuva ou sem chuva, por isso somam-se os cenários ponderados: 30% · 1/2 + 70% · 1/4 = 13/40. O valor 3/20 é tentador, mas conta apenas o cenário de chuva e esquece os 70% de não chover; já 3/8 usa média simples e ignora esses pesos.

### Questão 3

*Tema: Permutação das ordens*

Suponha que, em cada nascimento, de forma independente, menino e menina tenham probabilidade 1/2. Para um casal com 5 filhos, qual é a probabilidade de nascerem exatamente 2 meninos e 3 meninas, em qualquer ordem?

- **A)** 5/16, pois há 10 ordens possíveis, cada uma com probabilidade 1/32.
- **B)** 5/32, pois há 5 ordens possíveis, cada uma com probabilidade 1/32.
- **C)** 1/32, pois basta a ordem HHMMM, com probabilidade 1/32.
- **D)** 3/8, pois há 12 ordens possíveis, cada uma com probabilidade 1/32.

**Resposta: A**

Uma sequência específica, como HHMMM, tem probabilidade (1/2)^5 = 1/32, e há 10 ordens com 2 meninos e 3 meninas, totalizando 10/32 = 5/16. O valor 1/32 é tentador porque calcula uma única ordem e ignora as demais, como HMHMM e MMMHH.

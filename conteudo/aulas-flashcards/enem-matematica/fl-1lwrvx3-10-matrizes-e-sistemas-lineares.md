# 10 - Matrizes e Sistemas Lineares

- Matéria/grupo: ENEM · Matemática
- Tema: 10 - Matrizes e Sistemas Lineares
- Duração estimada: 15 min
- Flashcards cobertos: 59
- Gerada em: 2026-12-17

Uma **matriz** organiza elementos em **linhas e colunas**, e suas formas especiais dependem dessa organização. A partir dela, estudamos operações, **determinantes** e **sistemas lineares**. Dominar as condições de cada operação é o passo central desta aula.

## Matrizes e formas especiais
- **Matriz**: objeto organizado em **linhas e colunas**; elemento **Aij**, com **i** na linha e **j** na coluna.
- **Especiais** diferem pela **organização dos elementos**: quadrada, identidade, nula, linha, diagonal e coluna.
- **Linha**: uma única linha. **Coluna**: uma única coluna.
- Só a **quadrada**, com mesmo número de linhas e colunas, tem **diagonais principal e secundária**.
- **Identidade**: diagonal principal com elementos **1**. **Diagonal**: quadrada; fora da diagonal principal, elementos **nulos**.
- **Oposta**: troca de **sinal** dos elementos.
- **Transposta**: letra **t sobrescrita** à letra da matriz; linhas e colunas **trocam de posição**.

## Operações com matrizes
- **Adição**: exige o mesmo número de linhas e colunas; soma-se cada elemento ao seu **correspondente**.
- **Subtração**: subtrai-se cada elemento do seu correspondente; o resultado mantém **igual** número de linhas e colunas.
- **Número real × matriz**: multiplica-se **cada elemento** por esse número.
- **Multiplicação de matrizes**: o número de linhas de uma deve ser igual ao número de **colunas** da outra.
- Nela, elementos das **linhas** de uma são multiplicados pelos elementos da **coluna** da outra.
- **Não é possível definir a divisão** de matrizes.

## Determinantes
- Toda **matriz quadrada** está associada a um número chamado **determinante**, que a transforma em um **número real**.
- Na matriz de **primeira ordem**, o determinante é o **elemento único**.
- Se o determinante é **zero**, a matriz **não possui inversa**.
- Aplicações: **resolução de sistemas lineares** e definição da **área de um triângulo** no plano cartesiano.

## Regra de Sarrus e Teorema de Laplace
- **Sarrus, 2ª etapa**: multiplicar os elementos da **diagonal principal** e das diagonais à direita dela.
- **5ª etapa**: repetir esse procedimento com a **diagonal secundária**.
- **6ª etapa**: subtrair o produto da diagonal secundária com as demais.
- **Laplace — cofator**: **Aij = (-1)^(i+j) · Dij**.
- **i** é a linha e **j**, a coluna do elemento; **Dij** é o determinante após eliminar a linha **i** e a coluna **j**.

## Sistemas lineares
- Um sistema é sinalizado por **chaves {** no lado esquerdo.
- Os **coeficientes** de cada incógnita são números **reais**; após a igualdade ficam os **termos independentes**.
- É **normal** quando o número de coeficientes é igual ao de incógnitas.
- É **homogêneo** quando o termo independente é igual a **zero**.
- O resultado do sistema é dado pelo resultado de **cada equação**.

## Classificação dos sistemas
- **Possível e determinado**: existe **apenas uma solução**; determinante igual a **zero**.
- **Possível e indeterminado**: soluções **infinitas**.
- **Impossível**: determinante principal igual a **zero**.
- No sistema impossível, um ou mais **determinantes secundários** são **iguais a zero**.

## Para não confundir
- **Identidade**: 1 na diagonal **principal**, não na secundária.
- **Adição**: mesmo número de linhas e colunas. **Multiplicação**: linhas de uma iguais às colunas da outra.
- **Determinante zero**: matriz sem inversa.
- **Determinado**: uma solução. **Indeterminado**: infinitas soluções.

## Pontos-chave

- **Aij**: **i** indica a linha e **j**, a coluna; só matrizes **quadradas** têm diagonais principal e secundária.
- Adição e subtração atuam nos **elementos correspondentes**; a multiplicação exige linhas de uma iguais às **colunas** da outra, e **não há divisão** de matrizes.
- **Determinante** associa uma matriz quadrada a um **número real**; se for **zero**, não há inversa. Cofator: **Aij = (-1)^(i+j) · Dij**.
- Sistema **possível e determinado** tem uma solução; **possível e indeterminado**, infinitas; **impossível**, determinante principal zero.
- **Homogêneo**: termo independente **zero**. **Normal**: número de coeficientes igual ao de incógnitas.

## Questões comentadas

### Questão 1

*Tema: Matrizes especiais*

Considere uma matriz quadrada M cujos elementos fora da diagonal principal são todos nulos e cujos elementos da diagonal principal são 2 e 3. Um aluno a classificou como identidade apenas por ser quadrada e ter zeros fora da diagonal principal. A classificação correta de M, segundo as definições da aula, é:

- **A)** Matriz identidade, mas não diagonal: na diagonal principal há elementos diferentes de zero, mas fora dela os elementos deveriam ser iguais a 1.
- **B)** Matriz diagonal, mas não identidade: fora da diagonal principal há zeros, mas nela os elementos deveriam ser iguais a 1 para ser identidade.
- **C)** Matriz diagonal e identidade: sendo quadrada e tendo zeros fora da diagonal principal, os valores 2 e 3 nela não alteram a classificação.
- **D)** Matriz nula, mas não diagonal: fora da diagonal principal há zeros, e isso bastaria para considerar todos os seus elementos como nulos.

**Resposta: B**

M é diagonal porque é quadrada e tem zeros fora da diagonal principal, mas não é identidade porque os elementos dessa diagonal são 2 e 3, e não 1. A alternativa que também a classifica como identidade erra ao considerar apenas a forma quadrada e os zeros externos, ignorando o valor exigido na diagonal principal.

### Questão 2

*Tema: Operações com matrizes*

Sejam A e B matrizes, ambas com 2 linhas e 3 colunas. Um aluno afirma que pode somá-las e também multiplicá-las, pois ambas têm exatamente as mesmas dimensões. Avaliando separadamente as condições apresentadas na aula para cada operação, conclui-se que:

- **A)** Só a adição é possível, pois ela exige o mesmo número de linhas e colunas, enquanto a multiplicação exige linhas de uma iguais às colunas da outra.
- **B)** Nenhuma é possível, pois ambas as operações exigiriam linhas de uma iguais às colunas da outra, e não apenas o mesmo número de linhas e colunas.
- **C)** Ambas são possíveis, pois o mesmo número de linhas e colunas satisfaz tanto a condição exigida para a adição quanto a exigida para a multiplicação.
- **D)** Só a multiplicação é possível, pois ela exige o mesmo número de linhas e colunas, enquanto a adição exige linhas de uma iguais às colunas da outra.

**Resposta: A**

A e B têm o mesmo número de linhas e colunas, condição da adição entre elementos correspondentes, mas têm 2 linhas e 3 colunas, de modo que as linhas de uma não igualam as colunas da outra, condição da multiplicação. A alternativa que autoriza ambas as operações confunde as duas condições e trata a igualdade de dimensões como suficiente também para multiplicar.

### Questão 3

*Tema: Teorema de Laplace*

Ao aplicar o Teorema de Laplace, um aluno escolheu uma fila da matriz e precisa do cofator do elemento situado na linha 2 e na coluna 3, para multiplicá-lo pelo respectivo elemento na soma prevista pelo teorema. Esse cofator deve ser escrito como:

- **A)** A23 = (-1)^(2+3) · D23, com D23 obtido ao eliminar a linha 2 e a coluna 3 da matriz.
- **B)** A23 = (-1)^(2·3) · D23, com D23 obtido ao eliminar a linha 2 e a coluna 3 da matriz.
- **C)** A23 = (-1)^(2+3) · D32, com D32 obtido ao eliminar a linha 3 e a coluna 2 da matriz.
- **D)** A23 = (-1)^(2+3) · D23, com D23 obtido ao manter a linha 2 e a coluna 3 e eliminar as demais.

**Resposta: A**

Para o elemento da linha 2 e da coluna 3, i vale 2 e j vale 3, logo o cofator é (-1)^(2+3) · D23, com D23 obtido pela eliminação dessa linha e dessa coluna. A alternativa com D32 é tentadora por manter a soma dos índices, mas inverte linha e coluna e, portanto, elimina as filas erradas.

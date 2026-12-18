# Análise Combinatória

- Matéria/grupo: Vestibular · Matemática
- Tema: Análise Combinatória
- Duração estimada: 10 min
- Flashcards cobertos: 26
- Gerada em: 2026-12-17

Nesta aula de Análise Combinatória, você revisa os fatos centrais do tópico um a um, no formato pergunta e resposta.

- **Esses carrinhos podem ser pintados de verde, vermelho, azul e branco. Deve ter pelo menos 1 de cada cor. Ignorando a ordem, quantas são as maneiras possíveis de pinta-los** — Usar o método do pau-bola Porém como deve ter pelo menos 1 de cada cor, já vamos fixar dentro do recipiente de cada cor 1 carrinho, e assim, vamos ter que alocar apenas 6 carrinhos (aqui é o pulo do gato para garantir que todos sejam pintados de pelo menos 1 cor)
- **Quando a combinação deverá ser utilizada? Qual é a fórmula e suas notações alternativas** — Quando a ordem dos elementos NÃO FOR importante Obs: nas notações alternativas, o n sempre fica em baixo, e o p em cima
- **Quantos números ímpares de 4 algarismos distintos podemos formar com os dígitos 1, 2, 3, 4, 5, 6, 7** — Sempre que tiver uma restrição, como nesse caso, deve começar com ela. Ou seja, o último número pode ser apenas 1, 3, 5 ou 7, tendo assim 4 opções Após isso, continuar resolvendo normalmente, ou seja, a primeira casa terão 6 algarismos disponíveis (já que um foi utilizado na utlima casa), e assim por diante
- **Quantos números pares, de 3 algarismos distintos, maiores do que 700, existem no sistema de numeração decimal** — Nesse caso, utilizar o PFC, porém, vai dar um problema, pois o 8 estará aparecendo tanto na primeira quanto na segunda restrição. Se fizer 3.8.5 VAI DAR ERRADO Nesse caso, entende-se que deve-se calcular os números que terminam em 8 ou que não terminam em 8 (como é OU, no final deve somar esses valores)
- **Quantos números naturais, de 3 algarismos, podemos formar com os dígitos 2, 3, 4, 5, 6? E se os algarismos forem distintos** — Há 5 algarismos, no primeiro caso ficará 5.5.5 = 125 Se não puder repetir, ficará 5.4.3 = 60

- **Quantos são os anagramas da palavra SALADAS** — Nesse caso, deverá ser utilizado permutação com repetição, pois o S repete 2 vezes, e o A repete 3 vezes.
- **Tenho 6 pessoas, dentre elas Ana e Fernanda, que são brigadas uma com a outra. Quantos times de 4 pessoas posso formar sem ter Ana e Fernanda juntas** — Como a ordem não importa, será usado COMBINAÇÃO Para resolver esse problema, devo calcular o total de comissões, e subtrair pela quantidade de comissões em que Ana e Fernanda estão juntas Para calcular as comissões em que elas tão juntas, fixar as duas A,F _ _ e com isso terão 2 vagas disponíveis para 4 pessoas (C4,2)
- **Em uma escola em que há 6 professores de mat e 4 de física, quantas comissões de 5 pessoas terão 3 prof de mat e 2 de física** — Pensar como se fossem 2 mini problemas de combinação, no qual os 6 professores de matemática terão que escolher 3 para ir para a comissão, e os professores de física terão que escolher 2 para ir para a comissão Como a ordem não importa, será COMBINAÇÃO
- **Quanto vale 0!** — 0! = 1
- **As retas r e s são paralelas, quantos triangulos com vértices nos pontos destacados podem ser formados** — O triângulo pode ou ter os dois vértices na reta r e um vértice na reta s OU um dois vértices na resta s e um vértice na reta r A ordem NÃO IMPORTA, pois um triângulo ABG = GBA Com isso, deverá ser utilizado combinação

O tópico tem 26 cartões no total; os demais fatos seguem o mesmo padrão dos itens acima e aparecem nas questões desta aula.

Revise os itens acima até responder cada um sem olhar a resposta.

## Pontos-chave

- Esses carrinhos podem ser pintados de verde, vermelho, azul e branco. Deve ter pelo menos 1 de cada cor. Ignorando a ordem, quantas são as maneiras possíveis de pinta-los: Usar o método do pau-bola Porém como deve ter pelo menos 1 de cada c
- Quando a combinação deverá ser utilizada? Qual é a fórmula e suas notações alternativas: Quando a ordem dos elementos NÃO FOR importante Obs: nas notações alternativas, o n sempre fica em baixo, e o p em cima
- Quantos números ímpares de 4 algarismos distintos podemos formar com os dígitos 1, 2, 3, 4, 5, 6, 7: Sempre que tiver uma restrição, como nesse caso, deve começar com ela. Ou seja, o último número pode ser apenas 1, 3, 5 ou 7, tendo assim 4
- Quantos números pares, de 3 algarismos distintos, maiores do que 700, existem no sistema de numeração decimal: Nesse caso, utilizar o PFC, porém, vai dar um problema, pois o 8 estará aparecendo tanto na primeira quanto na segunda restrição.
- Quantos números naturais, de 3 algarismos, podemos formar com os dígitos 2, 3, 4, 5, 6? E se os algarismos forem distintos: Há 5 algarismos, no primeiro caso ficará 5.5.5 = 125 Se não puder repetir, ficará 5.4.3 = 60

## Questões comentadas

### Questão 1

*Tema: PFC com restrições sobrepostas*

Considere os números pares de três algarismos distintos, maiores que 700. Um candidato calculou 3·8·5 = 120, atribuindo 3 opções à centena, 8 à dezena e 5 à unidade. Qual é o diagnóstico correto desse cálculo e o total de números?

- **A)** O cálculo falha porque o 8 pode estar na centena ou na unidade; separando conforme o número termine ou não em 8, há 112 números.
- **B)** O cálculo falha porque o zero não pode ocupar a unidade de um número de três algarismos; excluindo o zero dessa posição, há 88 números.
- **C)** O cálculo está correto, pois as escolhas da centena, da dezena e da unidade são independentes; há 120 números.
- **D)** O cálculo falha porque um número maior que 700 não pode começar por 7; restringindo a centena a 8 ou 9, há 72 números.

**Resposta: A**

Terminando em 8, há 2 opções para a centena (7 ou 9) e 8 para a dezena: 16 números. Não terminando em 8, há 4 opções para a unidade, 3 para a centena e 8 para a dezena: 96 números, totalizando 112. O 120 supõe sempre 5 unidades pares disponíveis, mas, se a centena for 8, restam apenas 4.

### Questão 2

*Tema: Combinação e caso complementar*

Em uma escola há 6 professores de matemática e 4 de física. Quantas comissões de 5 professores podem ser formadas com pelo menos um professor de física?

- **A)** 60 comissões
- **B)** 252 comissões
- **C)** 246 comissões
- **D)** 126 comissões

**Resposta: C**

Sem restrição há C(10,5) = 252 comissões; as formadas só por matemáticos são C(6,5) = 6, logo restam 252 − 6 = 246. O valor 126 contaria apenas as comissões com um físico previamente fixado, e não aquelas com qualquer um dos quatro físicos.

### Questão 3

*Tema: Combinação com repetição (pau-bola)*

Considere apenas quantos carrinhos ficam de cada cor. Situação I: 10 carrinhos serão pintados de verde, vermelho, azul e branco, com pelo menos 1 de cada cor. Situação II: 4 carrinhos já estão pintados, um de cada uma dessas cores, e os 6 restantes serão pintados com essas cores, sem obrigação de usar todas. Quais são, respectivamente, os números de distribuições possíveis?

- **A)** 286 e 84
- **B)** 84 e 10
- **C)** 84 e 84
- **D)** 504 e 504

**Resposta: C**

Na situação I, reservar 1 carrinho de cada cor deixa 6 para distribuir entre as 4 cores; com 6 bolas e 3 barras, são 9!/(6!·3!) = 84 distribuições. Na situação II, distribuem-se diretamente os 6 restantes entre as 4 cores, o que leva à mesma conta e a 84. O par 286 e 84 é tentador, mas 286 ignora a exigência de pelo menos 1 de cada cor na situação I.

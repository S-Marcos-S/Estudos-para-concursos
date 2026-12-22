# Arquitetura de software 5°S

- Matéria/grupo: Engenharia de Software
- Tema: Arquitetura de software 5°S
- Duração estimada: 8 min
- Flashcards cobertos: 9
- Gerada em: 2026-12-21

A **documentação arquitetural** mostra como um sistema é organizado, como suas partes se relacionam e como os dados circulam. Seus documentos devem ser claros, coerentes, integrados a outros artefatos e atualizados conforme o sistema evolui.

## Representações da arquitetura

- **Diagrama de arquitetura**: mostra a organização dos componentes e suas relações; no comércio eletrônico, inclui banco de dados, servidor web, front-end e sistemas externos de pagamento.
- **Modelo de componentes**: descreve os componentes e suas interações; numa rede social, inclui perfil do usuário, feed de notícias, mensagens e busca.
- **Fluxo de dados**: mostra como os dados são processados e movimentados; no estoque, pedidos de compra são recebidos, processados e registrados no banco de dados.
- **Documentação de interfaces**: descreve como os componentes se comunicam; entre front-end e servidor web, define métodos e parâmetros da troca de informações.

## Abordagem modular

A **abordagem modular** destaca as partes do sistema e suas interações, identificando **componentes, módulos e camadas** e tornando a estrutura clara. Isso facilita a **manutenção e a evolução**, pois cada parte pode ser modificada independentemente das outras.

## Qualidade e manutenção dos documentos

- **Clareza e compreensibilidade**: linguagem acessível, sem jargões complexos, para desenvolvedores, gerentes de projeto e clientes, qualquer que seja o nível técnico.
- **Coerência e consistência**: informações de documentos e diagramas alinhadas, sem contradições, para a documentação ser uma referência confiável.
- **Integração com outros artefatos**: ligação com requisitos, casos de uso, diagramas de sequência e planos de testes, garantindo visão completa e consistência do processo.
- **Atualização e precisão**: refletir mudanças em requisitos, funcionalidades e componentes conforme o sistema evolui, evitando divergência com o sistema real.

## Pontos-chave

- Diagrama e modelo de componentes mostram organização, componentes e interações; fluxo de dados e interfaces mostram movimentação de dados e comunicação.
- A abordagem modular identifica componentes, módulos e camadas e permite modificar partes independentemente, facilitando manutenção e evolução.
- Os documentos devem ser claros e acessíveis a desenvolvedores, gerentes de projeto e clientes, sem jargões complexos.
- Coerência interna e integração com requisitos, casos de uso, diagramas de sequência e planos de testes garantem consistência e visão completa.
- Atualizar a documentação conforme requisitos, funcionalidades e componentes mudam evita inconsistências com o sistema real.

## Questões comentadas

### Questão 1

*Tema: Representações da arquitetura*

Em um comércio eletrônico, a equipe já mapeou banco de dados, servidor web, front-end e sistema externo de pagamento e também sabe o caminho percorrido pelos dados do pedido. A pendência é definir, na comunicação entre front-end e servidor web, quais métodos e parâmetros serão usados na troca de informações. Qual representação atende diretamente a essa pendência?

- **A)** O modelo de componentes, porque descreve os diferentes componentes do sistema e suas interações.
- **B)** O fluxo de dados, porque mostra como os dados são processados e movimentados dentro do sistema.
- **C)** A documentação de interfaces, porque descreve como os componentes se comunicam e define métodos e parâmetros da troca.
- **D)** O diagrama de arquitetura, porque mostra a organização dos componentes do sistema e as relações entre eles.

**Resposta: C**

A pendência é sobre a comunicação entre front-end e servidor web, com métodos e parâmetros, que é o objeto da documentação de interfaces. O modelo de componentes é o distrator mais tentador porque também trata de interações, mas descreve os componentes e suas interações, sem definir os métodos e parâmetros da troca.

### Questão 2

*Tema: Qualidade da documentação arquitetural*

Uma documentação usa linguagem acessível a desenvolvedores, gerentes e clientes e está ligada a requisitos, casos de uso, diagramas de sequência e planos de testes. Contudo, um diagrama contradiz o texto de outro documento e uma funcionalidade alterada não foi refletida nos registros. Quais princípios foram descumpridos, nessa ordem?

- **A)** Atualização e precisão; coerência e consistência.
- **B)** Coerência e consistência; integração com outros artefatos.
- **C)** Clareza e compreensibilidade; atualização e precisão.
- **D)** Coerência e consistência; atualização e precisão.

**Resposta: D**

A contradição entre diagrama e texto viola a coerência e a consistência, que exigem informações alinhadas e sem contradições. Não refletir a funcionalidade alterada viola a atualização e a precisão; a alternativa com os dois princípios invertidos erra a correspondência com cada problema, embora cite os princípios envolvidos.

### Questão 3

*Tema: Abordagem modular*

Em uma rede social, a equipe quer alterar apenas o sistema de busca, sem modificar perfil do usuário, feed de notícias e mensagens, e ainda manter clara a identificação de componentes, módulos e camadas. Qual fundamento da aula justifica diretamente essa possibilidade?

- **A)** A abordagem modular, que destaca as partes e suas interações e permite modificá-las independentemente umas das outras.
- **B)** A atualização e a precisão, que refletem mudanças de requisitos, funcionalidades e componentes conforme o sistema evolui.
- **C)** A clareza e a compreensibilidade, que evitam jargões complexos para envolvidos de diferentes níveis técnicos.
- **D)** A integração com requisitos, casos de uso, diagramas de sequência e planos de testes, que proporciona visão completa do processo.

**Resposta: A**

A abordagem modular identifica componentes, módulos e camadas e permite modificar cada parte independentemente, facilitando manutenção e evolução. A atualização é tentadora porque a busca será alterada, mas ela trata de refletir mudanças na documentação, não de tornar a modificação independente das demais partes.

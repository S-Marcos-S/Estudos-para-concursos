# Cyber security

- Matéria/grupo: Outros · Cyber security
- Tema: Cyber security
- Duração estimada: 8 min
- Flashcards cobertos: 5
- Gerada em: 2026-12-21

Em **cyber security**, monitorar, responder e preservar evidências são tarefas distintas. Nesta aula, você verá ferramentas de monitoramento e conceitos usados na resposta a incidentes.

## Monitoramento: SIEM e analisador de protocolos

- **SIEM tools**: aplicativo que **coleta e analisa dados de log** para monitorar **atividades críticas** em uma organização.
- **Network protocol analyzer (packet sniffer)**: ferramenta para **capturar e analisar o tráfego de dados** em uma rede.

## Resposta ao incidente: playbook e cadeia de custódia

- **Playbook**: manual com detalhes sobre qualquer **ação operacional**, como **responder a um incidente de segurança**.
- **Chain of custody**: processo de **documentar posse e controle das evidências** durante o **ciclo de vida do incidente**.

## Preservação: ordem de volatilidade

A **order of volatility** é a sequência que define a ordem dos dados a preservar, **do primeiro ao último**. A prioridade é dada aos **dados voláteis**.

Para não confundir: **SIEM** observa logs, o **packet sniffer** observa tráfego e o **playbook** orienta a ação. Já **chain of custody** documenta as evidências e **order of volatility** define a prioridade de preservação.

## Pontos-chave

- SIEM tools: coleta e analisa logs para monitorar atividades críticas.
- Network protocol analyzer (packet sniffer): captura e analisa tráfego de rede.
- Playbook: manual de ações operacionais, como responder a incidente de segurança.
- Chain of custody: documenta posse e controle das evidências no ciclo do incidente.
- Order of volatility: ordem de preservação dos dados, priorizando os voláteis.

## Questões comentadas

### Questão 1

*Tema: Monitoramento: SIEM e packet sniffer*

O analista A precisa monitorar atividades críticas da organização; o analista B precisa examinar o tráfego de dados da rede. Qual atribuição de ferramentas e funções está correta?

- **A)** A deve usar o network protocol analyzer, pois ele captura e analisa o tráfego; B deve usar o SIEM, pois ele coleta e analisa logs.
- **B)** A deve usar o SIEM, pois ele coleta e analisa logs; B deve usar o network protocol analyzer, pois ele captura e analisa o tráfego.
- **C)** A deve usar o network protocol analyzer, pois ele coleta e analisa logs; B deve usar o SIEM, pois ele captura e analisa o tráfego.
- **D)** A deve usar o SIEM, pois ele captura e analisa o tráfego; B deve usar o network protocol analyzer, pois ele coleta e analisa logs.

**Resposta: B**

O SIEM coleta e analisa logs para monitorar atividades críticas, enquanto o network protocol analyzer captura e analisa o tráfego de rede. A alternativa que atribui o analyzer a A e o SIEM a B é tentadora por descrever bem as ferramentas, mas inverte a correspondência com as necessidades de cada analista.

### Questão 2

*Tema: Preservação e cadeia de custódia*

Em um incidente, há dados voláteis e outros dados a preservar, e as evidências passarão por diferentes responsáveis ao longo do ciclo. Qual conduta aplica corretamente os conceitos envolvidos?

- **A)** Preservar os dados voláteis por último, segundo a order of volatility, e documentar posse e controle das evidências, segundo a chain of custody.
- **B)** Preservar os dados voláteis primeiro, segundo a order of volatility, e documentar posse e controle das evidências, segundo a chain of custody.
- **C)** Preservar os dados voláteis primeiro, segundo a order of volatility, e consultar o manual de ação operacional de resposta, segundo a chain of custody.
- **D)** Preservar os dados voláteis primeiro, segundo a chain of custody, e documentar posse e controle das evidências, segundo a order of volatility.

**Resposta: B**

A order of volatility define a preservação do primeiro ao último, priorizando os dados voláteis, e a chain of custody documenta posse e controle das evidências no ciclo do incidente. Trocar os nomes dos dois conceitos mantém as ações corretas, mas atribui a cada um a função do outro.

### Questão 3

*Tema: Cyber security: resposta a incidentes*

Durante um incidente, a primeira frente precisa de detalhes para executar a resposta, sem registrar evidências; a segunda, acompanhar atividades críticas pelos logs, sem capturar tráfego; a terceira, registrar posse e controle das evidências no ciclo, sem definir a ordem de preservação. Nessa ordem, os conceitos são:

- **A)** Playbook, SIEM e chain of custody.
- **B)** Chain of custody, SIEM e playbook.
- **C)** Playbook, chain of custody e SIEM.
- **D)** SIEM, playbook e chain of custody.

**Resposta: A**

O playbook detalha a ação operacional de resposta, o SIEM coleta e analisa logs de atividades críticas e a chain of custody documenta posse e controle das evidências. Começar por SIEM confunde a ferramenta de monitoramento de logs com o manual que orienta a resposta.

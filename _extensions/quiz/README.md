# Extensão `quiz`

Questões com correção automática para páginas HTML do site.
Já está ativada para o site inteiro em `_quarto.yml` (`filters: - quiz`).

## Sintaxe

Coloque as questões dentro de um bloco `.quiz` (um placar por bloco):

```markdown
::: {.quiz titulo="Questões do Módulo 2" embaralhar="true"}

::: {.questao}
Enunciado da múltipla escolha.

- [ ] alternativa errada
- [x] alternativa correta
- [ ] alternativa errada

::: {.explicacao}
Comentário mostrado depois que o aluno responde.
:::
:::

::: {.questao tipo="vf" resposta="F"}
Afirmação para julgar como verdadeira ou falsa.

::: {.explicacao}
Por que é falsa.
:::
:::

::: {.questao tipo="discursiva"}
Pergunta aberta.

::: {.gabarito}
Resposta esperada e critérios de correção (usados pela IA e mostrados
quando o aluno clica em "Ver resposta esperada").
:::
:::

:::
```

## Outros tipos de questão

### Completar (lacunas e menus)

Lacunas de texto e menus suspensos no meio do enunciado. A questão só conta
como certa se todos os campos estiverem certos.

```markdown
::: {.questao tipo="completar"}
A glicólise tem [ ]{.lacuna resposta="10|dez"} reações e ocorre no
[ ]{.menu opcoes="núcleo|*citosol|mitocôndria"}. O pH do citosol é
cerca de [ ]{.lacuna resposta="7,2" tolerancia="0,2"}.
:::
```

- `.lacuna`: `resposta` aceita várias respostas separadas por `|`. A
  comparação ignora maiúsculas, acentos e espaços extras (use `exato="true"`
  para exigir a grafia exata). Números aceitam vírgula ou ponto e, com
  `tolerancia`, qualquer valor dentro da margem. `tamanho="20"` muda a
  largura do campo.
- `.menu`: opções separadas por `|`; a correta leva `*` na frente.
- Forma curta, com um campo só abaixo do enunciado:
  `::: {.questao tipo="lacuna" resposta="glicólise|glicolise"}`.

### Ordenar

Escreva os itens **na ordem correta**; o site embaralha para o aluno, que
reordena arrastando ou com as setas ▲▼.

```markdown
::: {.questao tipo="ordenar"}
Coloque as etapas do ciclo na ordem correta.

1. Teoria
2. Modelagem
3. Validação experimental
4. Refinamento do modelo
:::
```

### Dicas

Qualquer questão pode ter um ou mais blocos `.dica`. Aparece o botão
"Ver dica" (com várias, elas são mostradas uma de cada vez).

```markdown
::: {.dica}
Pense no que acontece quando os componentes interagem.
:::
```

## Comportamento

- Múltipla escolha com mais de um `[x]` vira "marque todas as corretas".
- `embaralhar="true"` embaralha as alternativas a cada visita (não afeta V/F).
- O placar (total, respondidas, certas, erradas) fica salvo no navegador do
  aluno (localStorage). "Refazer questões" zera o bloco todo; "Tentar de
  novo" zera só aquela questão.
- Discursivas entram no placar **só quando a correção por IA está ativa**:
  nota maior ou igual a `nota-minima` (padrão 6) conta como certa. O limite
  pode ser definido no `_quarto.yml` (`quiz: nota-minima: 6`), no bloco
  (`::: {.quiz nota-minima="7"}`) ou na questão.
- `titulo` é opcional.
- Correção de discursivas por IA: veja `_corretor-ia/README.md`. Sem o
  endpoint configurado, o aluno escreve a resposta e compara com o gabarito.

## Slides RevealJS e placar geral

Em slides, cada questão costuma ficar num slide. Use um bloco `.quiz` por
slide com `placar="false"` e, num slide final, um placar que soma todos:

```markdown
## Questão 1

::: {.quiz placar="false"}
::: {.questao}
...
:::
:::

## Resultado

::: {.placar-geral titulo="Seu resultado"}
:::
```

O `.placar-geral` também funciona em páginas comuns, somando todos os blocos
`.quiz` da página.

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

- Múltipla escolha com mais de um `[x]` vira "marque todas as corretas".
- `embaralhar="true"` embaralha as alternativas a cada visita (não afeta V/F).
- O placar (total, respondidas, certas, erradas) conta só as objetivas e fica
  salvo no navegador do aluno (localStorage); o botão "Refazer questões" zera.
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

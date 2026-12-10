--[[
  Quiz — questões objetivas (V/F, múltipla escolha) com correção automática
  e questões discursivas (autoavaliação ou correção por IA via endpoint).

  Sintaxe (dentro de um documento .qmd):

  ::: {.quiz}

  ::: {.questao}
  Enunciado da questão.

  - [ ] alternativa errada
  - [x] alternativa correta

  ::: {.explicacao}
  Comentário mostrado após a resposta.
  :::
  :::

  ::: {.questao tipo="vf" resposta="F"}
  Afirmação a ser julgada.
  :::

  ::: {.questao tipo="discursiva"}
  Pergunta aberta.

  ::: {.gabarito}
  Resposta esperada / critérios de correção.
  :::
  :::

  :::
]]

local ia_endpoint = nil
local quiz_count = 0
local rotulo_count = 0  -- numeração contínua das questões no documento

-- base64 simples, só para não deixar o gabarito legível "a olho" no HTML
local b64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function b64(data)
  return ((data:gsub('.', function(x)
    local r, b = '', x:byte()
    for i = 8, 1, -1 do r = r .. (b % 2 ^ i - b % 2 ^ (i - 1) > 0 and '1' or '0') end
    return r
  end) .. '0000'):gsub('%d%d%d?%d?%d?%d?', function(x)
    if #x < 6 then return '' end
    local c = 0
    for i = 1, 6 do c = c + (x:sub(i, i) == '1' and 2 ^ (6 - i) or 0) end
    return b64chars:sub(c + 1, c + 1)
  end) .. ({ '', '==', '=' })[#data % 3 + 1])
end

local function has_class(el, cls)
  return el.classes and el.classes:includes(cls)
end

local function add_deps()
  quarto.doc.add_html_dependency({
    name = 'quiz',
    version = '1.0.0',
    scripts = { 'quiz.js' },
    stylesheets = { 'quiz.css' },
  })
end

-- Lê a lista de tarefas (- [ ] / - [x]) e devolve as alternativas
local function parse_task_list(list)
  local opts = {}
  for _, item in ipairs(list.content) do
    local first = item[1]
    if not first or not first.content or #first.content == 0 then return nil end
    local mark = first.content[1]
    if mark.t ~= 'Str' or (mark.text ~= '☐' and mark.text ~= '☒') then return nil end
    local correct = mark.text == '☒'
    local inl = pandoc.List(first.content)
    inl:remove(1)
    if #inl > 0 and inl[1].t == 'Space' then inl:remove(1) end
    local blocks = pandoc.List({ pandoc.Plain(inl) })
    for i = 2, #item do blocks:insert(item[i]) end
    table.insert(opts, { correct = correct, blocks = blocks })
  end
  return opts
end

local function build_options(opts)
  local divs = pandoc.List()
  local k = {}
  for i, o in ipairs(opts) do
    if o.correct then table.insert(k, tostring(i - 1)) end
    divs:insert(pandoc.Div(o.blocks, pandoc.Attr('', { 'quiz-opcao' }, { ['data-i'] = tostring(i - 1) })))
  end
  return divs, table.concat(k, ',')
end

local function questao(div, n, qid)
  rotulo_count = rotulo_count + 1
  local tipo = (div.attributes['tipo'] or 'multipla'):lower()
  local enunciado = pandoc.List()
  local extra = pandoc.List()
  local opts = nil

  for _, b in ipairs(div.content) do
    if b.t == 'Div' and (has_class(b, 'explicacao') or has_class(b, 'gabarito')) then
      local cls = has_class(b, 'explicacao') and 'quiz-explicacao' or 'quiz-gabarito'
      extra:insert(pandoc.Div(b.content, pandoc.Attr('', { cls })))
    elseif b.t == 'BulletList' and tipo ~= 'vf' and tipo ~= 'discursiva' and opts == nil then
      local parsed = parse_task_list(b)
      if parsed then opts = parsed else enunciado:insert(b) end
    else
      enunciado:insert(b)
    end
  end

  local attrs = { ['data-tipo'] = tipo, ['data-n'] = tostring(n) }
  local content = pandoc.List()
  local rotulo = tipo == 'vf' and 'Verdadeiro ou falso' or (tipo == 'discursiva' and 'Discursiva' or 'Múltipla escolha')
  content:insert(pandoc.Div({ pandoc.Plain({ pandoc.Strong({ pandoc.Str('Questão ' .. rotulo_count) }), pandoc.Space(),
    pandoc.Span({ pandoc.Str(rotulo) }, pandoc.Attr('', { 'quiz-tipo' })) }) }, pandoc.Attr('', { 'quiz-cabecalho' })))
  content:insert(pandoc.Div(enunciado, pandoc.Attr('', { 'quiz-enunciado' })))

  if tipo == 'vf' then
    local r = (div.attributes['resposta'] or ''):upper():sub(1, 1)
    if r ~= 'V' and r ~= 'F' then
      quarto.log.warning('[quiz] questão ' .. n .. ' do tipo vf sem resposta="V" ou resposta="F"')
    end
    opts = {
      { correct = r == 'V', blocks = { pandoc.Plain({ pandoc.Str('Verdadeiro') }) } },
      { correct = r == 'F', blocks = { pandoc.Plain({ pandoc.Str('Falso') }) } },
    }
  end

  if tipo ~= 'discursiva' then
    if not opts or #opts == 0 then
      quarto.log.warning('[quiz] questão ' .. n .. ' sem alternativas (use - [ ] e - [x])')
      opts = {}
    end
    local divs, k = build_options(opts)
    if k == '' then quarto.log.warning('[quiz] questão ' .. n .. ' sem alternativa correta marcada com [x]') end
    attrs['data-k'] = b64(qid .. ':' .. k)
    attrs['data-multi'] = select(2, k:gsub(',', '')) > 0 and 'true' or 'false'
    content:insert(pandoc.Div(divs, pandoc.Attr('', { 'quiz-opcoes' })))
  end

  content:extend(extra)
  return pandoc.Div(content, pandoc.Attr('', { 'quiz-questao' }, attrs))
end

local function quiz(div)
  if not quarto.doc.is_format('html') then return nil end
  if has_class(div, 'placar-geral') then
    add_deps()
    local a = {}
    if div.attributes['titulo'] then a['data-titulo'] = div.attributes['titulo'] end
    return pandoc.Div({}, pandoc.Attr(div.identifier, { 'quiz-placar-geral' }, a))
  end
  if not has_class(div, 'quiz') then return nil end
  add_deps()
  quiz_count = quiz_count + 1
  local out = pandoc.List()
  local n = 0
  for _, b in ipairs(div.content) do
    if b.t == 'Div' and has_class(b, 'questao') then
      n = n + 1
      out:insert(questao(b, n, 'q' .. quiz_count .. '-' .. n))
    else
      out:insert(b)
    end
  end
  local attrs = { ['data-quiz'] = tostring(quiz_count) }
  if div.attributes['embaralhar'] then attrs['data-embaralhar'] = div.attributes['embaralhar'] end
  if ia_endpoint then attrs['data-ia'] = ia_endpoint end
  if div.attributes['titulo'] then attrs['data-titulo'] = div.attributes['titulo'] end
  if div.attributes['placar'] then attrs['data-placar'] = div.attributes['placar'] end
  return pandoc.Div(out, pandoc.Attr(div.identifier, { 'quiz' }, attrs))
end

return {
  {
    Meta = function(meta)
      if meta.quiz and meta.quiz['ia-endpoint'] then
        ia_endpoint = pandoc.utils.stringify(meta.quiz['ia-endpoint'])
        if ia_endpoint == '' then ia_endpoint = nil end
      end
    end,
  },
  { Div = quiz },
}

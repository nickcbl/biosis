--[[
  Quiz — questões com correção automática para páginas HTML e slides.

  Tipos (atributo tipo= no bloco .questao):
    multipla (padrão)  lista - [ ] / - [x]; mais de um [x] = várias corretas
    vf                 resposta="V" ou resposta="F"
    completar          lacunas [ ]{.lacuna resposta="a|b" tolerancia="0.1"}
                       e menus [ ]{.menu opcoes="a|*b|c"} no texto, ou
                       resposta="..." no próprio .questao (um campo só)
    ordenar            lista com os itens na ordem correta (o site embaralha)
    discursiva         .gabarito; correção por IA se quiz: ia-endpoint estiver
                       configurado (conta no placar com nota >= nota-minima)

  Blocos opcionais em qualquer questão: .dica (botão "Ver dica") e
  .explicacao (mostrada depois da resposta). Veja README.md.
]]

local ia_endpoint = nil
local nota_minima = nil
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

local ROTULOS = {
  multipla = 'Múltipla escolha',
  vf = 'Verdadeiro ou falso',
  discursiva = 'Discursiva',
  ordenar = 'Ordenar',
  completar = 'Completar',
}

-- Troca [ ]{.lacuna resposta="..."} e [ ]{.menu opcoes="a|*b|c"} por
-- marcadores que o quiz.js transforma em campo de texto ou menu suspenso.
local function processar_lacunas(blocks, n, qid)
  local count = 0
  local filtro = {
    Span = function(sp)
      if has_class(sp, 'lacuna') then
        local resp = sp.attributes['resposta']
        if not resp or resp == '' then
          quarto.log.warning('[quiz] questão ' .. n .. ': lacuna sem resposta="..."')
          resp = ''
        end
        local a = { ['data-k'] = b64(qid .. ':' .. count .. ':' .. resp), ['data-j'] = tostring(count) }
        if sp.attributes['tolerancia'] then a['data-tol'] = sp.attributes['tolerancia'] end
        if sp.attributes['tamanho'] then a['data-tamanho'] = sp.attributes['tamanho'] end
        if sp.attributes['exato'] then a['data-exato'] = sp.attributes['exato'] end
        count = count + 1
        return pandoc.Span({}, pandoc.Attr('', { 'quiz-lacuna' }, a))
      elseif has_class(sp, 'menu') then
        local raw = sp.attributes['opcoes'] or ''
        local ops, certa = {}, nil
        for op in (raw .. '|'):gmatch('(.-)|') do
          op = op:gsub('^%s+', ''):gsub('%s+$', '')
          if op:sub(1, 1) == '*' then
            op = op:sub(2):gsub('^%s+', '')
            certa = #ops
          end
          if op ~= '' then table.insert(ops, op) end
        end
        if certa == nil then
          quarto.log.warning('[quiz] questão ' .. n .. ': menu sem opção correta (marque com *)')
          certa = -1
        end
        local a = {
          ['data-opcoes'] = table.concat(ops, '|'),
          ['data-k'] = b64(qid .. ':' .. count .. ':' .. certa),
          ['data-j'] = tostring(count),
        }
        count = count + 1
        return pandoc.Span({}, pandoc.Attr('', { 'quiz-menu' }, a))
      end
    end,
  }
  local out = pandoc.List()
  for _, b in ipairs(blocks) do out:insert(pandoc.walk_block(b, filtro)) end
  return out, count
end

local function questao(div, n, qid)
  rotulo_count = rotulo_count + 1
  local tipo = (div.attributes['tipo'] or 'multipla'):lower()
  if tipo == 'lacuna' or tipo == 'preencher' then tipo = 'completar' end
  if tipo == 'ordem' or tipo == 'ordenacao' then tipo = 'ordenar' end
  if tipo == 'multipla-escolha' or tipo == 'me' then tipo = 'multipla' end
  if not ROTULOS[tipo] then
    quarto.log.warning('[quiz] questão ' .. n .. ': tipo="' .. tipo .. '" desconhecido; usando múltipla escolha')
    tipo = 'multipla'
  end
  local enunciado = pandoc.List()
  local extra = pandoc.List()
  local dicas = pandoc.List()
  local opts = nil
  local itens = nil

  for _, b in ipairs(div.content) do
    if b.t == 'Div' and (has_class(b, 'explicacao') or has_class(b, 'gabarito')) then
      local cls = has_class(b, 'explicacao') and 'quiz-explicacao' or 'quiz-gabarito'
      extra:insert(pandoc.Div(b.content, pandoc.Attr('', { cls })))
    elseif b.t == 'Div' and has_class(b, 'dica') then
      dicas:insert(pandoc.Div(b.content, pandoc.Attr('', { 'quiz-dica-texto' })))
    elseif tipo == 'multipla' and b.t == 'BulletList' and opts == nil then
      local parsed = parse_task_list(b)
      if parsed then opts = parsed else enunciado:insert(b) end
    elseif tipo == 'ordenar' and (b.t == 'OrderedList' or b.t == 'BulletList') and itens == nil then
      itens = b
    else
      enunciado:insert(b)
    end
  end

  local attrs = { ['data-tipo'] = tipo, ['data-n'] = tostring(n) }
  if tipo == 'discursiva' and div.attributes['nota-minima'] then
    attrs['data-nota-minima'] = div.attributes['nota-minima']
  end
  local content = pandoc.List()
  content:insert(pandoc.Div({ pandoc.Plain({ pandoc.Strong({ pandoc.Str('Questão ' .. rotulo_count) }), pandoc.Space(),
    pandoc.Span({ pandoc.Str(ROTULOS[tipo]) }, pandoc.Attr('', { 'quiz-tipo' })) }) }, pandoc.Attr('', { 'quiz-cabecalho' })))

  if tipo == 'completar' then
    local count
    enunciado, count = processar_lacunas(enunciado, n, qid)
    if count == 0 then
      -- forma curta: resposta="..." no próprio .questao vira um campo abaixo do enunciado
      local resp = div.attributes['resposta']
      if resp and resp ~= '' then
        local a = { ['data-k'] = b64(qid .. ':0:' .. resp), ['data-j'] = '0' }
        if div.attributes['tolerancia'] then a['data-tol'] = div.attributes['tolerancia'] end
        if div.attributes['exato'] then a['data-exato'] = div.attributes['exato'] end
        enunciado:insert(pandoc.Plain({ pandoc.Span({}, pandoc.Attr('', { 'quiz-lacuna', 'quiz-lacuna-bloco' }, a)) }))
        count = 1
      else
        quarto.log.warning('[quiz] questão ' .. n .. ' do tipo completar sem [ ]{.lacuna}, [ ]{.menu} ou resposta="..."')
      end
    end
    attrs['data-lacunas'] = tostring(count)
  end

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

  if tipo == 'multipla' or tipo == 'vf' then
    if not opts or #opts == 0 then
      quarto.log.warning('[quiz] questão ' .. n .. ' sem alternativas (use - [ ] e - [x])')
      opts = {}
    end
    local divs, k = build_options(opts)
    if k == '' then quarto.log.warning('[quiz] questão ' .. n .. ' sem alternativa correta marcada com [x]') end
    attrs['data-k'] = b64(qid .. ':' .. k)
    attrs['data-multi'] = select(2, k:gsub(',', '')) > 0 and 'true' or 'false'
    content:insert(pandoc.Div(divs, pandoc.Attr('', { 'quiz-opcoes' })))
  elseif tipo == 'ordenar' then
    if not itens or #itens.content < 2 then
      quarto.log.warning('[quiz] questão ' .. n .. ' do tipo ordenar precisa de uma lista com 2 ou mais itens, na ordem correta')
      itens = pandoc.BulletList({})
    end
    local divs = pandoc.List()
    for i, item in ipairs(itens.content) do
      divs:insert(pandoc.Div(item, pandoc.Attr('', { 'quiz-item' }, { ['data-i'] = tostring(i - 1) })))
    end
    attrs['data-total-itens'] = tostring(#itens.content)
    content:insert(pandoc.Div(divs, pandoc.Attr('', { 'quiz-itens' })))
  end

  if #dicas > 0 then
    content:insert(pandoc.Div(dicas, pandoc.Attr('', { 'quiz-dicas' })))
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
  local nm = div.attributes['nota-minima'] or nota_minima
  if nm then attrs['data-nota-minima'] = nm end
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
      if meta.quiz and meta.quiz['nota-minima'] then
        nota_minima = pandoc.utils.stringify(meta.quiz['nota-minima'])
        if nota_minima == '' then nota_minima = nil end
      end
    end,
  },
  { Div = quiz },
}

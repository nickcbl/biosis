/* Quiz — correção automática de questões objetivas e discursivas (IA opcional)
   Tipos: multipla, vf, completar (lacunas e menus), ordenar, discursiva. */
(function () {
  'use strict';

  // ---------- utilitários ----------
  function decodeRaw(s) {
    try {
      var bin = atob(s || '');
      try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
    } catch (e) { return ''; }
  }
  // "qid:resto" -> "resto"
  function decodePart(s) {
    var t = decodeRaw(s);
    var i = t.indexOf(':');
    return i < 0 ? '' : t.slice(i + 1);
  }
  // "qid:j:resto" -> "resto"
  function decodePart2(s) {
    var t = decodePart(s);
    var i = t.indexOf(':');
    return i < 0 ? '' : t.slice(i + 1);
  }
  function decodeKey(q) {
    var part = decodePart(q.getAttribute('data-k'));
    return part === '' ? [] : part.split(',').map(Number);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var seqId = 0;
  function idUnico(pref) { seqId += 1; return pref + '-' + seqId; }
  function sr(text) { return el('span', 'quiz-sr', text); }
  function btn(text, cls) {
    var b = el('button', 'quiz-btn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    return b;
  }
  function toArr(x) { return Array.prototype.slice.call(x); }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    return a.slice().sort().join(',') === b.slice().sort().join(',');
  }

  function normalizar(s, exato) {
    s = String(s).replace(/\s+/g, ' ').trim();
    if (exato) return s;
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function numero(s) {
    var t = String(s).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null;
    return parseFloat(t);
  }
  function lacunaCerta(valor, aceitas, tol, exato) {
    var nv = numero(valor);
    for (var i = 0; i < aceitas.length; i++) {
      var a = aceitas[i];
      var na = numero(a);
      if (nv !== null && na !== null) {
        if (Math.abs(nv - na) <= (tol || 0) + 1e-9 * Math.max(1, Math.abs(na))) return true;
      } else if (normalizar(valor, exato) === normalizar(a, exato)) {
        return true;
      }
    }
    return false;
  }

  // ---------- placar ----------
  var registro = [];
  var gerais = [];
  function atualizarTodos() {
    registro.forEach(function (r) { r.atualizar(); });
    if (gerais.length) {
      var c = { total: 0, certas: 0, erradas: 0 };
      registro.forEach(function (r) { var x = r.contagem(); c.total += x.total; c.certas += x.certas; c.erradas += x.erradas; });
      gerais.forEach(function (u) { u(c); });
    }
  }

  function criarPlacar(tituloTxt, onReset) {
    var placar = el('div', 'quiz-placar');
    placar.setAttribute('aria-live', 'polite');
    var titulo = el('div', 'quiz-placar-titulo', tituloTxt);
    var nums = el('div', 'quiz-placar-numeros');
    function stat(label, cls) {
      var box = el('div', 'quiz-stat ' + cls);
      var v = el('span', 'quiz-stat-valor', '0');
      box.appendChild(v);
      box.appendChild(el('span', 'quiz-stat-rotulo', label));
      nums.appendChild(box);
      return v;
    }
    var vTotal = stat('Total', 'quiz-stat-total');
    var vResp = stat('Respondidas', 'quiz-stat-resp');
    var vCertas = stat('Certas', 'quiz-stat-certas');
    var vErradas = stat('Erradas', 'quiz-stat-erradas');
    var barra = el('div', 'quiz-barra');
    var barCertas = el('div', 'quiz-barra-certas');
    var barErradas = el('div', 'quiz-barra-erradas');
    barra.appendChild(barCertas); barra.appendChild(barErradas);
    var msg = el('div', 'quiz-placar-msg');
    var reset = btn('Refazer questões', 'quiz-btn-sec');
    reset.addEventListener('click', onReset);
    placar.appendChild(titulo); placar.appendChild(nums); placar.appendChild(barra);
    placar.appendChild(msg); placar.appendChild(reset);
    function update(c) {
      var resp = c.certas + c.erradas;
      vTotal.textContent = c.total;
      vResp.textContent = resp;
      vCertas.textContent = c.certas;
      vErradas.textContent = c.erradas;
      barCertas.style.width = c.total ? (100 * c.certas / c.total) + '%' : '0';
      barErradas.style.width = c.total ? (100 * c.erradas / c.total) + '%' : '0';
      if (c.total && resp === c.total) {
        msg.textContent = 'Você concluiu! Aproveitamento: ' + Math.round(100 * c.certas / c.total) + '% (' + c.certas + ' de ' + c.total + ').';
      } else {
        msg.textContent = c.total ? 'Faltam ' + (c.total - resp) + ' questão(ões).' : '';
      }
      reset.style.display = resp > 0 ? '' : 'none';
    }
    return { el: placar, update: update };
  }

  // ---------- tipos de questão objetiva ----------
  // Cada tipo devolve { el, pronto(), resposta(), corrigir(resp) -> bool,
  //                     mostrar(resp), limpar(), aoMudar(fn) }

  function tipoEscolha(q, quiz) {
    var multi = q.getAttribute('data-multi') === 'true';
    var box = q.querySelector('.quiz-opcoes');
    if (!box) return {};
    var mudou = function () { };
    box.setAttribute('role', multi ? 'group' : 'radiogroup');
    var enun = q.querySelector('.quiz-enunciado');
    if (enun) {
      if (!enun.id) enun.id = idUnico('quiz-enun');
      box.setAttribute('aria-labelledby', enun.id);
    }
    var opcoes = toArr(box.querySelectorAll('.quiz-opcao'));
    if (quiz.getAttribute('data-embaralhar') === 'true' && q.getAttribute('data-tipo') !== 'vf') {
      shuffle(opcoes).forEach(function (o) { box.appendChild(o); });
    }
    var letras = 'abcdefghijklmnopqrstuvwxyz';
    opcoes = toArr(box.querySelectorAll('.quiz-opcao'));
    opcoes.forEach(function (o, idx) {
      if (q.getAttribute('data-tipo') !== 'vf') o.insertBefore(el('span', 'quiz-letra', letras[idx] + ')'), o.firstChild);
      o.setAttribute('role', multi ? 'checkbox' : 'radio');
      o.setAttribute('aria-checked', 'false');
      o.tabIndex = 0;
    });
    if (multi) box.insertBefore(el('div', 'quiz-dica', 'Marque todas as alternativas corretas.'), box.firstChild);

    function escolher(o) {
      if (q.classList.contains('quiz-respondida')) return;
      if (!multi) opcoes.forEach(function (x) { x.classList.remove('quiz-selecionada'); x.setAttribute('aria-checked', 'false'); });
      var on = !o.classList.contains('quiz-selecionada');
      o.classList.toggle('quiz-selecionada', on);
      o.setAttribute('aria-checked', on ? 'true' : 'false');
      mudou();
    }
    opcoes.forEach(function (o) {
      o.addEventListener('click', function (ev) { if (!ev.target.closest('a')) escolher(o); });
      o.addEventListener('keydown', function (ev) {
        if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); escolher(o); }
      });
    });
    return {
      el: box,
      aoMudar: function (fn) { mudou = fn; },
      pronto: function () { return !!box.querySelector('.quiz-selecionada'); },
      resposta: function () {
        return toArr(box.querySelectorAll('.quiz-selecionada')).map(function (o) { return Number(o.getAttribute('data-i')); });
      },
      corrigir: function (sel) { return sameSet(sel, decodeKey(q)); },
      mostrar: function (sel) {
        var key = decodeKey(q);
        opcoes.forEach(function (o) {
          var i = Number(o.getAttribute('data-i'));
          o.tabIndex = -1;
          var certa = key.indexOf(i) >= 0, marcada = sel.indexOf(i) >= 0;
          if (certa) o.classList.add('quiz-opcao-certa');
          else if (marcada) o.classList.add('quiz-opcao-errada');
          if (marcada) { o.classList.add('quiz-selecionada'); o.setAttribute('aria-checked', 'true'); }
          var velho = o.querySelector('.quiz-sr');
          if (velho) velho.remove();
          o.appendChild(sr(certa
            ? (marcada ? ' (alternativa correta, foi a sua resposta)' : ' (esta era a alternativa correta)')
            : (marcada ? ' (a sua resposta, incorreta)' : '')));
        });
      },
      limpar: function () {
        opcoes.forEach(function (o) {
          o.classList.remove('quiz-selecionada', 'quiz-opcao-certa', 'quiz-opcao-errada');
          var velho = o.querySelector('.quiz-sr');
          if (velho) velho.remove();
          o.setAttribute('aria-checked', 'false');
          o.tabIndex = 0;
        });
      }
    };
  }

  function tipoOrdenar(q) {
    var box = q.querySelector('.quiz-itens');
    if (!box) return {};
    var itens = toArr(box.querySelectorAll('.quiz-item'));
    var n = itens.length;
    var arrastando = null;
    box.setAttribute('role', 'list');
    box.parentNode.insertBefore(el('div', 'quiz-dica', 'Arraste os itens ou use as setas para colocá-los na ordem correta.'), box);

    itens.forEach(function (it) {
      it.setAttribute('role', 'listitem');
      it.draggable = true;
      var pos = el('span', 'quiz-item-pos');
      var corpo = el('div', 'quiz-item-corpo');
      while (it.firstChild) corpo.appendChild(it.firstChild);
      var setas = el('span', 'quiz-item-setas');
      var up = btn('▲', 'quiz-seta'); up.setAttribute('aria-label', 'Mover para cima');
      var down = btn('▼', 'quiz-seta'); down.setAttribute('aria-label', 'Mover para baixo');
      setas.appendChild(up); setas.appendChild(down);
      it.appendChild(pos); it.appendChild(corpo); it.appendChild(setas);
      up.addEventListener('click', function () { mover(it, -1); up.focus(); });
      down.addEventListener('click', function () { mover(it, 1); down.focus(); });
      it.addEventListener('dragstart', function (ev) {
        if (q.classList.contains('quiz-respondida')) { ev.preventDefault(); return; }
        arrastando = it; it.classList.add('quiz-arrastando');
        try { ev.dataTransfer.setData('text/plain', ''); ev.dataTransfer.effectAllowed = 'move'; } catch (e) { }
      });
      it.addEventListener('dragend', function () { it.classList.remove('quiz-arrastando'); arrastando = null; numerar(); });
      it.addEventListener('dragover', function (ev) {
        if (!arrastando || arrastando === it) return;
        ev.preventDefault();
        var r = it.getBoundingClientRect();
        box.insertBefore(arrastando, ev.clientY > r.top + r.height / 2 ? it.nextSibling : it);
      });
      it.addEventListener('drop', function (ev) { ev.preventDefault(); });
    });

    function atuais() { return toArr(box.querySelectorAll('.quiz-item')); }
    function numerar() {
      atuais().forEach(function (it, k) { it.querySelector('.quiz-item-pos').textContent = (k + 1) + '.'; });
    }
    var aviso = el('div', 'quiz-sr');
    aviso.setAttribute('aria-live', 'polite');
    box.parentNode.insertBefore(aviso, box.nextSibling);
    function mover(it, d) {
      if (q.classList.contains('quiz-respondida')) return;
      var lista = atuais();
      var k = lista.indexOf(it) + d;
      if (k < 0 || k >= lista.length) return;
      if (d < 0) box.insertBefore(it, lista[k]); else box.insertBefore(lista[k], it);
      numerar();
      var corpo = it.querySelector('.quiz-item-corpo');
      aviso.textContent = (corpo ? corpo.textContent.trim() : 'Item') +
        ': agora na posição ' + (k + 1) + ' de ' + lista.length + '.';
    }
    function aplicar(ordem) {
      ordem.forEach(function (i) { if (itens[i]) box.appendChild(itens[i]); });
      numerar();
    }
    function embaralhar() {
      var ordem = itens.map(function (_, i) { return i; });
      if (n > 1) { do { shuffle(ordem); } while (ordem.every(function (v, i) { return v === i; })); }
      aplicar(ordem);
    }
    embaralhar();

    return {
      el: box,
      aoMudar: function () { },
      pronto: function () { return n > 1; },
      resposta: function () { return atuais().map(function (it) { return Number(it.getAttribute('data-i')); }); },
      corrigir: function (ordem) { return ordem.length === n && ordem.every(function (v, i) { return v === i; }); },
      mostrar: function (ordem) {
        aplicar(ordem);
        atuais().forEach(function (it, k) {
          var i = Number(it.getAttribute('data-i'));
          it.draggable = false;
          it.classList.add(i === k ? 'quiz-opcao-certa' : 'quiz-opcao-errada');
          var old = it.querySelector('.quiz-item-correta');
          if (old) old.remove();
          if (i !== k) it.querySelector('.quiz-item-corpo').appendChild(el('span', 'quiz-item-correta', 'posição correta: ' + (i + 1)));
        });
      },
      limpar: function () {
        itens.forEach(function (it) {
          it.draggable = true;
          it.classList.remove('quiz-opcao-certa', 'quiz-opcao-errada');
          var old = it.querySelector('.quiz-item-correta');
          if (old) old.remove();
        });
        embaralhar();
      }
    };
  }

  function tipoCompletar(q, enviar) {
    var campos = toArr(q.querySelectorAll('.quiz-lacuna, .quiz-menu'));
    var mudou = function () { };
    campos.forEach(function (c) {
      var ctrl;
      if (c.classList.contains('quiz-lacuna')) {
        ctrl = el('input', 'quiz-campo');
        ctrl.type = 'text';
        ctrl.autocomplete = 'off';
        ctrl.spellcheck = false;
        ctrl.size = Number(c.getAttribute('data-tamanho')) || (c.classList.contains('quiz-lacuna-bloco') ? 30 : 12);
        ctrl.setAttribute('aria-label', 'Resposta da lacuna ' + (Number(c.getAttribute('data-j')) + 1));
        ctrl.addEventListener('input', function () { mudou(); });
        ctrl.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); enviar(); } });
      } else {
        ctrl = el('select', 'quiz-campo');
        var vazio = el('option', null, '—');
        vazio.value = '';
        ctrl.appendChild(vazio);
        (c.getAttribute('data-opcoes') || '').split('|').forEach(function (op, i) {
          var o = el('option', null, op);
          o.value = String(i);
          ctrl.appendChild(o);
        });
        ctrl.setAttribute('aria-label', 'Escolha a opção ' + (Number(c.getAttribute('data-j')) + 1));
        ctrl.addEventListener('change', function () { mudou(); });
      }
      c.appendChild(ctrl);
      c._ctrl = ctrl;
    });
    function certo(c, v) {
      if (c.classList.contains('quiz-menu')) return v !== '' && v === decodePart2(c.getAttribute('data-k'));
      var aceitas = decodePart2(c.getAttribute('data-k')).split('|');
      return lacunaCerta(v, aceitas, parseFloat((c.getAttribute('data-tol') || '0').replace(',', '.')) || 0,
        c.getAttribute('data-exato') === 'true');
    }
    function respostaCerta(c) {
      var k = decodePart2(c.getAttribute('data-k'));
      if (c.classList.contains('quiz-menu')) return (c.getAttribute('data-opcoes') || '').split('|')[Number(k)] || '';
      return k.split('|')[0];
    }
    return {
      el: campos.length ? q.querySelector('.quiz-enunciado') : null,
      aoMudar: function (fn) { mudou = fn; },
      pronto: function () { return campos.every(function (c) { return c._ctrl.value.trim() !== ''; }); },
      resposta: function () { return campos.map(function (c) { return c._ctrl.value; }); },
      corrigir: function (vals) { return campos.every(function (c, i) { return certo(c, vals[i] || ''); }); },
      mostrar: function (vals) {
        campos.forEach(function (c, i) {
          var v = vals[i] || '';
          c._ctrl.value = v;
          c._ctrl.disabled = true;
          var ok = certo(c, v);
          c.classList.add(ok ? 'quiz-campo-certo' : 'quiz-campo-errado');
          if (!ok) c.appendChild(el('span', 'quiz-campo-gabarito', respostaCerta(c)));
        });
      },
      limpar: function () {
        campos.forEach(function (c) {
          c._ctrl.value = '';
          c._ctrl.disabled = false;
          c.classList.remove('quiz-campo-certo', 'quiz-campo-errado');
          var g = c.querySelector('.quiz-campo-gabarito');
          if (g) g.remove();
        });
      }
    };
  }

  // ---------- dicas ----------
  function montarDicas(q, acoes) {
    var box = q.querySelector('.quiz-dicas');
    if (!box) return function () { };
    var dicas = toArr(box.querySelectorAll('.quiz-dica-texto'));
    var mostradas = 0;
    var b = btn('', 'quiz-btn-sec quiz-btn-dica');
    function rotulo() {
      if (mostradas >= dicas.length) { b.style.display = 'none'; return; }
      b.style.display = '';
      b.textContent = dicas.length > 1 ? 'Ver dica (' + (mostradas + 1) + ' de ' + dicas.length + ')' : 'Ver dica';
    }
    b.addEventListener('click', function () {
      if (mostradas < dicas.length) dicas[mostradas++].classList.add('quiz-visivel');
      rotulo();
    });
    acoes.appendChild(b);
    rotulo();
    return function esconder() {
      mostradas = 0;
      dicas.forEach(function (d) { d.classList.remove('quiz-visivel'); });
      rotulo();
    };
  }

  // ---------- quiz ----------
  function initQuiz(quiz) {
    var id = quiz.getAttribute('data-quiz');
    var storeKey = 'quiz:' + location.pathname + ':' + id;
    var state = {};
    try { state = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { state = {}; }
    function save() { try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) { } }

    var endpoint = quiz.getAttribute('data-ia');
    var questoes = toArr(quiz.querySelectorAll('.quiz-questao'));
    var objetivas = questoes.filter(function (q) { return q.getAttribute('data-tipo') !== 'discursiva'; });
    var discursivas = questoes.filter(function (q) { return q.getAttribute('data-tipo') === 'discursiva'; });
    // Discursivas só entram no placar quando há correção por IA
    var contadas = endpoint ? questoes : objetivas;
    var limpadores = {};

    // ---------- Placar ----------
    var placarUpd = null;
    if (quiz.getAttribute('data-placar') !== 'false') {
      var placar = criarPlacar(quiz.getAttribute('data-titulo') || 'Questões do módulo', function () {
        refazer(); atualizarTodos();
      });
      quiz.insertBefore(placar.el, quiz.firstChild);
      placarUpd = placar.update;
    }
    function refazer() {
      state = {}; save();
      questoes.forEach(function (q) { var f = limpadores[q.getAttribute('data-n')]; if (f) f(); });
    }
    function contagem() {
      var c = { total: contadas.length, certas: 0, erradas: 0 };
      contadas.forEach(function (q) {
        var s = state[q.getAttribute('data-n')];
        if (s && s.ok === true) c.certas++;
        else if (s && s.ok === false) c.erradas++;
      });
      return c;
    }
    function atualizarPlacar() { if (placarUpd) placarUpd(contagem()); }
    registro.push({ contagem: contagem, atualizar: atualizarPlacar, refazer: refazer });

    // ---------- Questões objetivas ----------
    objetivas.forEach(function (q) {
      var n = q.getAttribute('data-n');
      var tipo = q.getAttribute('data-tipo');
      var acoes = el('div', 'quiz-acoes');
      var bResp = btn('Responder', 'quiz-responder');
      var bDenovo = btn('Tentar de novo', 'quiz-btn-sec quiz-denovo');
      var fb = el('span', 'quiz-feedback');
      fb.setAttribute('aria-live', 'polite');

      var h;
      if (tipo === 'ordenar') h = tipoOrdenar(q);
      else if (tipo === 'completar') h = tipoCompletar(q, function () { if (!bResp.disabled) bResp.click(); });
      else h = tipoEscolha(q, quiz);
      if (!h.el) return;

      acoes.appendChild(bResp);
      acoes.appendChild(bDenovo);
      var esconderDicas = montarDicas(q, acoes);
      acoes.appendChild(fb);
      var depois = q.querySelector('.quiz-itens, .quiz-opcoes') || q.querySelector('.quiz-enunciado');
      depois.parentNode.insertBefore(acoes, depois.nextSibling);
      var dicasBox = q.querySelector('.quiz-dicas');
      if (dicasBox) acoes.parentNode.insertBefore(dicasBox, acoes.nextSibling);

      function estadoBotao() { bResp.disabled = !h.pronto(); }
      h.aoMudar(estadoBotao);

      function mostrar(resp, ok) {
        h.mostrar(resp);
        q.classList.add('quiz-respondida', ok ? 'quiz-correta' : 'quiz-errada');
        fb.textContent = ok ? '✔ Correto!' : '✘ Incorreto.';
        bResp.style.display = 'none';
        bDenovo.style.display = '';
      }
      function limpar() {
        h.limpar();
        q.classList.remove('quiz-respondida', 'quiz-correta', 'quiz-errada');
        fb.textContent = '';
        bResp.style.display = '';
        bDenovo.style.display = 'none';
        esconderDicas();
        estadoBotao();
      }
      limpadores[n] = limpar;

      bResp.addEventListener('click', function () {
        if (!h.pronto() || q.classList.contains('quiz-respondida')) return;
        var resp = h.resposta();
        var ok = h.corrigir(resp);
        state[n] = { sel: resp, ok: ok };
        save();
        mostrar(resp, ok);
        atualizarTodos();
      });
      bDenovo.addEventListener('click', function () {
        delete state[n];
        save();
        limpar();
        atualizarTodos();
      });

      bDenovo.style.display = 'none';
      estadoBotao();
      var s = state[n];
      if (s && s.sel) mostrar(s.sel, h.corrigir(s.sel));
    });

    // ---------- Questões discursivas ----------
    var limiarQuiz = parseFloat(quiz.getAttribute('data-nota-minima'));
    discursivas.forEach(function (q) {
      var n = q.getAttribute('data-n');
      var limiar = parseFloat(q.getAttribute('data-nota-minima'));
      if (isNaN(limiar)) limiar = isNaN(limiarQuiz) ? 6 : limiarQuiz;
      var gab = q.querySelector('.quiz-gabarito');
      var enun = q.querySelector('.quiz-enunciado');
      var dkey = storeKey + ':d' + n;
      var ta = el('textarea', 'quiz-texto');
      ta.rows = 6;
      ta.maxLength = 3000;
      ta.placeholder = 'Escreva sua resposta aqui…';
      ta.setAttribute('aria-label', 'Sua resposta para a questão ' + n);
      if (enun) {
        if (!enun.id) enun.id = idUnico('quiz-enun');
        ta.setAttribute('aria-describedby', enun.id);
      }
      try { ta.value = localStorage.getItem(dkey) || ''; } catch (e) { }
      ta.addEventListener('input', function () { try { localStorage.setItem(dkey, ta.value); } catch (e) { } });

      var acoes = el('div', 'quiz-acoes');
      var res = el('div', 'quiz-ia-resultado');
      enun.parentNode.insertBefore(ta, enun.nextSibling);
      ta.parentNode.insertBefore(acoes, ta.nextSibling);
      acoes.parentNode.insertBefore(res, acoes.nextSibling);

      function mostrarNota(j) {
        var ok = Number(j.nota) >= limiar;
        res.className = 'quiz-ia-resultado';
        res.textContent = '';
        res.appendChild(el('div', 'quiz-ia-nota', 'Nota sugerida: ' + j.nota + ' / 10 ' +
          (ok ? '✔ conta como certa' : '✘ conta como errada') + ' (mínimo ' + limiar + ')'));
        res.appendChild(el('div', 'quiz-ia-feedback', j.feedback || ''));
        res.appendChild(el('div', 'quiz-ia-aviso', 'Correção automática por IA: serve como orientação e pode conter erros. Você pode reescrever e corrigir de novo.'));
        q.classList.remove('quiz-correta', 'quiz-errada');
        q.classList.add('quiz-respondida', ok ? 'quiz-correta' : 'quiz-errada');
        return ok;
      }
      function limparIA() {
        res.className = 'quiz-ia-resultado';
        res.textContent = '';
        q.classList.remove('quiz-respondida', 'quiz-correta', 'quiz-errada');
      }

      if (endpoint) {
        var bIA = btn('Corrigir com IA');
        acoes.appendChild(bIA);
        bIA.addEventListener('click', function () {
          var resposta = ta.value.trim();
          if (resposta.length < 10) { res.className = 'quiz-ia-resultado'; res.textContent = 'Escreva uma resposta um pouco mais completa antes de enviar.'; return; }
          bIA.disabled = true;
          res.className = 'quiz-ia-resultado quiz-carregando';
          res.textContent = 'Corrigindo…';
          fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pergunta: enun.innerText.trim(),
              gabarito: gab ? gab.innerText.trim() : '',
              resposta: resposta
            })
          }).then(function (r) {
            return r.json().then(function (j) { if (!r.ok) throw new Error(j.erro || ('HTTP ' + r.status)); return j; });
          }).then(function (j) {
            var ok = mostrarNota(j);
            state[n] = { ok: ok, nota: j.nota, feedback: j.feedback || '' };
            save();
            atualizarTodos();
          }).catch(function (e) {
            res.className = 'quiz-ia-resultado quiz-erro';
            res.textContent = 'Não foi possível corrigir agora (' + e.message + '). Tente mais tarde ou compare com a resposta esperada.';
          }).finally(function () { bIA.disabled = false; });
        });
        var s = state[n];
        if (s && s.nota != null) mostrarNota(s);
      }

      var esconderDicas = montarDicas(q, acoes);
      var dicasBox = q.querySelector('.quiz-dicas');
      if (dicasBox) res.parentNode.insertBefore(dicasBox, res);
      limpadores[n] = function () { limparIA(); esconderDicas(); };

      if (gab) {
        var bGab = btn('Ver resposta esperada', 'quiz-btn-sec');
        acoes.appendChild(bGab);
        bGab.addEventListener('click', function () {
          var on = gab.classList.toggle('quiz-visivel');
          bGab.textContent = on ? 'Ocultar resposta esperada' : 'Ver resposta esperada';
        });
      }
    });
  }

  function start() {
    document.querySelectorAll('.quiz').forEach(initQuiz);
    document.querySelectorAll('.quiz-placar-geral').forEach(function (g) {
      var p = criarPlacar(g.getAttribute('data-titulo') || 'Placar geral', function () {
        registro.forEach(function (r) { r.refazer(); });
        atualizarTodos();
      });
      g.appendChild(p.el);
      gerais.push(p.update);
    });
    atualizarTodos();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

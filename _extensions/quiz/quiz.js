/* Quiz — correção automática de questões objetivas e discursivas (IA opcional) */
(function () {
  'use strict';

  function decodeKey(q) {
    try {
      var s = atob(q.getAttribute('data-k') || '');
      var part = s.split(':')[1] || '';
      return part === '' ? [] : part.split(',').map(Number);
    } catch (e) { return []; }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var s = a.slice().sort().join(',');
    return s === b.slice().sort().join(',');
  }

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
    var reset = el('button', 'quiz-btn quiz-btn-sec', 'Refazer questões');
    reset.type = 'button';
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

  function initQuiz(quiz) {
    var id = quiz.getAttribute('data-quiz');
    var storeKey = 'quiz:' + location.pathname + ':' + id;
    var state = {};
    try { state = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) { state = {}; }
    function save() { try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (e) { } }

    var questoes = Array.prototype.slice.call(quiz.querySelectorAll('.quiz-questao'));
    var objetivas = questoes.filter(function (q) { return q.getAttribute('data-tipo') !== 'discursiva'; });
    var discursivas = questoes.filter(function (q) { return q.getAttribute('data-tipo') === 'discursiva'; });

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
      objetivas.forEach(resetQuestao);
    }
    function contagem() {
      var c = { total: objetivas.length, certas: 0, erradas: 0 };
      objetivas.forEach(function (q) {
        var s = state[q.getAttribute('data-n')];
        if (s && s.ok === true) c.certas++;
        else if (s && s.ok === false) c.erradas++;
      });
      return c;
    }
    function atualizarPlacar() { if (placarUpd) placarUpd(contagem()); }
    registro.push({ contagem: contagem, atualizar: atualizarPlacar, refazer: refazer });

    // ---------- Questões objetivas ----------
    function resetQuestao(q) {
      q.classList.remove('quiz-respondida', 'quiz-correta', 'quiz-errada');
      q.querySelectorAll('.quiz-opcao').forEach(function (o) {
        o.classList.remove('quiz-selecionada', 'quiz-opcao-certa', 'quiz-opcao-errada');
        o.setAttribute('aria-checked', 'false');
        o.tabIndex = 0;
      });
      var fb = q.querySelector('.quiz-feedback');
      if (fb) fb.textContent = '';
      var btn = q.querySelector('.quiz-responder');
      if (btn) { btn.disabled = true; btn.style.display = ''; }
    }

    function corrigir(q, sel, salvar) {
      var key = decodeKey(q);
      var ok = sameSet(sel, key);
      q.classList.add('quiz-respondida', ok ? 'quiz-correta' : 'quiz-errada');
      q.querySelectorAll('.quiz-opcao').forEach(function (o) {
        var i = Number(o.getAttribute('data-i'));
        o.tabIndex = -1;
        if (key.indexOf(i) >= 0) o.classList.add('quiz-opcao-certa');
        else if (sel.indexOf(i) >= 0) o.classList.add('quiz-opcao-errada');
        if (sel.indexOf(i) >= 0) o.classList.add('quiz-selecionada');
      });
      q.querySelector('.quiz-feedback').textContent = ok ? '✔ Correto!' : '✘ Incorreto.';
      q.querySelector('.quiz-responder').style.display = 'none';
      if (salvar) {
        state[q.getAttribute('data-n')] = { sel: sel, ok: ok };
        save();
        atualizarTodos();
      }
    }

    objetivas.forEach(function (q) {
      var multi = q.getAttribute('data-multi') === 'true';
      var box = q.querySelector('.quiz-opcoes');
      if (!box) return;
      box.setAttribute('role', multi ? 'group' : 'radiogroup');
      var opcoes = Array.prototype.slice.call(box.querySelectorAll('.quiz-opcao'));
      if (quiz.getAttribute('data-embaralhar') === 'true' && q.getAttribute('data-tipo') !== 'vf') {
        shuffle(opcoes).forEach(function (o) { box.appendChild(o); });
      }
      var letras = 'abcdefghijklmnopqrstuvwxyz';
      opcoes = Array.prototype.slice.call(box.querySelectorAll('.quiz-opcao'));
      opcoes.forEach(function (o, idx) {
        if (q.getAttribute('data-tipo') !== 'vf') o.insertBefore(el('span', 'quiz-letra', letras[idx] + ')'), o.firstChild);
        o.setAttribute('role', multi ? 'checkbox' : 'radio');
        o.setAttribute('aria-checked', 'false');
        o.tabIndex = 0;
      });
      if (multi) box.insertBefore(el('div', 'quiz-dica', 'Marque todas as alternativas corretas.'), box.firstChild);

      var acoes = el('div', 'quiz-acoes');
      var btn = el('button', 'quiz-btn quiz-responder', 'Responder');
      btn.type = 'button';
      btn.disabled = true;
      var fb = el('span', 'quiz-feedback');
      acoes.appendChild(btn); acoes.appendChild(fb);
      box.parentNode.insertBefore(acoes, box.nextSibling);

      function escolher(o) {
        if (q.classList.contains('quiz-respondida')) return;
        if (!multi) opcoes.forEach(function (x) { x.classList.remove('quiz-selecionada'); x.setAttribute('aria-checked', 'false'); });
        var on = !o.classList.contains('quiz-selecionada');
        o.classList.toggle('quiz-selecionada', on);
        o.setAttribute('aria-checked', on ? 'true' : 'false');
        btn.disabled = !box.querySelector('.quiz-selecionada');
      }
      opcoes.forEach(function (o) {
        o.addEventListener('click', function (ev) {
          if (ev.target.closest('a')) return;
          escolher(o);
        });
        o.addEventListener('keydown', function (ev) {
          if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); escolher(o); }
        });
      });
      btn.addEventListener('click', function () {
        var sel = Array.prototype.slice.call(box.querySelectorAll('.quiz-selecionada'))
          .map(function (o) { return Number(o.getAttribute('data-i')); });
        if (sel.length) corrigir(q, sel, true);
      });

      var s = state[q.getAttribute('data-n')];
      if (s && s.sel) corrigir(q, s.sel, false);
    });

    // ---------- Questões discursivas ----------
    var endpoint = quiz.getAttribute('data-ia');
    discursivas.forEach(function (q) {
      var gab = q.querySelector('.quiz-gabarito');
      var enun = q.querySelector('.quiz-enunciado');
      var dkey = storeKey + ':d' + q.getAttribute('data-n');
      var ta = el('textarea', 'quiz-texto');
      ta.rows = 6;
      ta.maxLength = 3000;
      ta.placeholder = 'Escreva sua resposta aqui…';
      try { ta.value = localStorage.getItem(dkey) || ''; } catch (e) { }
      ta.addEventListener('input', function () { try { localStorage.setItem(dkey, ta.value); } catch (e) { } });

      var acoes = el('div', 'quiz-acoes');
      var res = el('div', 'quiz-ia-resultado');
      var insertAfter = enun;
      enun.parentNode.insertBefore(ta, insertAfter.nextSibling);
      ta.parentNode.insertBefore(acoes, ta.nextSibling);
      acoes.parentNode.insertBefore(res, acoes.nextSibling);

      if (endpoint) {
        var bIA = el('button', 'quiz-btn', 'Corrigir com IA');
        bIA.type = 'button';
        acoes.appendChild(bIA);
        bIA.addEventListener('click', function () {
          var resposta = ta.value.trim();
          if (resposta.length < 10) { res.textContent = 'Escreva uma resposta um pouco mais completa antes de enviar.'; return; }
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
            res.className = 'quiz-ia-resultado';
            res.textContent = '';
            var nota = el('div', 'quiz-ia-nota', 'Nota sugerida: ' + j.nota + ' / 10');
            var fbk = el('div', 'quiz-ia-feedback', j.feedback || '');
            var aviso = el('div', 'quiz-ia-aviso', 'Correção automática por IA: serve como orientação e pode conter erros.');
            res.appendChild(nota); res.appendChild(fbk); res.appendChild(aviso);
          }).catch(function (e) {
            res.className = 'quiz-ia-resultado quiz-erro';
            res.textContent = 'Não foi possível corrigir agora (' + e.message + '). Tente mais tarde ou compare com a resposta esperada.';
          }).finally(function () { bIA.disabled = false; });
        });
      }

      if (gab) {
        var bGab = el('button', 'quiz-btn quiz-btn-sec', 'Ver resposta esperada');
        bGab.type = 'button';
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

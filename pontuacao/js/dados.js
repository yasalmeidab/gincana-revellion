/* ============================================================
   Gincana Revellion — camada de dados (Supabase)
   Front-end estático: Supabase Postgres + Auth + RLS + RPCs.
   ============================================================ */
(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://ejgcuyucbbftsehvpafj.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_k4r0qiZYHTBA0uZ2ENRlIg_zzRFDNpy';
  const INTERVALO_ATUALIZACAO = 15000;

  const CATEGORIAS = {
    adulto: { rotulo: 'Adulto' },
    crianca: { rotulo: 'Criança' }
  };

  let cliente = null;
  let estado = {
    revisao: 0,
    config: configPadrao(),
    participantes: [],
    lancamentos: [],
    jogos: [],
    ranking: []
  };
  let whatsappAdmin = null;
  let sessao = null;
  let adminValido = false;
  let estadoCarregado = false;
  let saindoIntencional = false;
  let consultaEmAndamento = false;
  let temporizadorPoll = null;
  let temporizadorAtualizacao = null;
  let canalRealtime = null;
  let erroInicial = null;
  const ouvintesAtualizacao = [];

  let resolverPronto;
  const prontoPromise = new Promise(resolve => { resolverPronto = resolve; });

  if (global.supabase && typeof global.supabase.createClient === 'function') {
    try {
      cliente = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    } catch (erro) {
      erroInicial = erro;
    }
  } else {
    erroInicial = new Error('Biblioteca do Supabase não carregada.');
  }

  /* --------------------------- utilidades --------------------------- */

  function normalizarNome(nome) {
    return String(nome || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function obterConfig() {
    const base = configPadrao();
    const atual = estado.config || {};
    const cfg = Object.assign({}, base, atual);
    cfg.apostas = Object.assign({}, base.apostas, atual.apostas || {});
    cfg.desempates = atual.desempates && typeof atual.desempates === 'object' ? atual.desempates : {};
    cfg.whatsapp = normalizarWhatsapp(whatsappAdmin);
    return cfg;
  }

  function normalizarWhatsapp(w) {
    const base = configPadrao().whatsapp;
    const saida = Object.assign({}, base, w || {});
    saida.telefone = String(saida.telefone || '');
    saida.data = String(saida.data || '');
    saida.silencioInicio = String(saida.silencioInicio || '00:00');
    saida.silencioFim = String(saida.silencioFim || '08:00');
    saida.intervaloMin = Number(saida.intervaloMin) || 90;
    saida.ativo = !!saida.ativo;
    saida.temChave = !!saida.temChave;
    return saida;
  }

  function configPadrao() {
    return {
      versao: 1,
      criadoEm: new Date().toISOString(),
      competicaoEncerrada: false,
      podioLiberado: false,
      apostas: { bexigas: 10 },
      desempates: {},
      whatsapp: {
        ativo: false,
        telefone: '',
        data: '',
        silencioInicio: '00:00',
        silencioFim: '08:00',
        intervaloMin: 90,
        temChave: false,
        ultimaTentativaISO: null,
        ultimoEnvioISO: null,
        ultimoStatus: '',
        ultimoErro: ''
      }
    };
  }

  function notificarOuvintes() {
    ouvintesAtualizacao.slice().forEach(fn => {
      try { fn(); } catch (erro) { console.error('Falha ao atualizar a tela:', erro); }
    });
  }

  function aoAtualizar(fn) {
    if (typeof fn === 'function' && ouvintesAtualizacao.indexOf(fn) < 0) ouvintesAtualizacao.push(fn);
  }

  function dispararSessaoExpirada() {
    const tinha = !!sessao || adminValido;
    sessao = null;
    adminValido = false;
    whatsappAdmin = null;
    if (cliente) {
      try { cliente.auth.signOut().catch(() => {}); } catch (e) { /* ignora */ }
    }
    if (tinha && typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      global.dispatchEvent(new global.CustomEvent('revellion:sessao-expirada'));
    }
    notificarOuvintes();
  }

  function traduzirErro(erro) {
    const mensagem = String((erro && erro.message) || erro || 'Erro inesperado.');
    if (/Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed/i.test(mensagem)) {
      return new Error('Não foi possível conectar ao servidor de dados. Verifique sua internet.');
    }
    const codigo = erro && (erro.code || erro.status);
    if (codigo === 'PGRST301' || codigo === 'PGRST302' || codigo === 401 ||
        /JWT expired|invalid JWT|not authenticated/i.test(mensagem)) {
      dispararSessaoExpirada();
      return new Error('Sessão administrativa expirada. Entre novamente no painel.');
    }
    if (/Ação administrativa|permission denied/i.test(mensagem)) {
      dispararSessaoExpirada();
      return new Error(mensagem);
    }
    return new Error(mensagem);
  }

  async function chamarRpc(nome, argumentos) {
    if (!cliente) throw new Error('Não foi possível conectar ao servidor de dados.');
    let resposta;
    try {
      resposta = await cliente.rpc(nome, argumentos || {});
    } catch (erro) {
      throw traduzirErro(erro);
    }
    if (resposta.error) throw traduzirErro(resposta.error);
    return resposta.data;
  }

  function aplicarSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    const base = configPadrao();
    const cfgRecebida = snap.config && typeof snap.config === 'object' ? snap.config : {};
    const cfg = Object.assign({}, base, cfgRecebida);
    cfg.apostas = Object.assign({}, base.apostas, cfgRecebida.apostas || {});
    cfg.desempates = cfgRecebida.desempates && typeof cfgRecebida.desempates === 'object' ? cfgRecebida.desempates : {};
    estado = {
      revisao: Number(snap.revisao) || 0,
      config: cfg,
      participantes: Array.isArray(snap.participantes) ? snap.participantes : [],
      lancamentos: Array.isArray(snap.lancamentos) ? snap.lancamentos : [],
      jogos: Array.isArray(snap.jogos) ? snap.jogos : [],
      ranking: Array.isArray(snap.ranking) ? snap.ranking : []
    };
  }

  async function carregarWhatsappAdmin() {
    const w = await chamarRpc('admin_whatsapp_obter');
    whatsappAdmin = normalizarWhatsapp(w);
  }

  async function carregarEstado() {
    const snap = await chamarRpc('estado_publico');
    aplicarSnapshot(snap);
    estadoCarregado = true;
    erroInicial = null;
    if (sessao && adminValido) {
      try { await carregarWhatsappAdmin(); } catch (e) { /* mantém o restante */ }
    }
  }

  async function recarregarERetornar(resultado) {
    await carregarEstado();
    notificarOuvintes();
    return resultado;
  }

  function agendarAtualizacao() {
    if (temporizadorAtualizacao) clearTimeout(temporizadorAtualizacao);
    temporizadorAtualizacao = global.setTimeout(() => {
      temporizadorAtualizacao = null;
      consultarAlteracoes();
    }, 120);
  }

  async function consultarAlteracoes() {
    if (!cliente || consultaEmAndamento) return;
    consultaEmAndamento = true;
    try {
      const snap = await chamarRpc('estado_publico');
      const revisao = Number(snap && snap.revisao) || 0;
      if (!estadoCarregado || revisao !== estado.revisao) {
        aplicarSnapshot(snap);
        estadoCarregado = true;
        erroInicial = null;
        if (sessao && adminValido) {
          try { await carregarWhatsappAdmin(); } catch (e) { /* ignora */ }
        }
        notificarOuvintes();
      }
    } catch (erro) {
      /* rede momentaneamente indisponível: tenta novamente no próximo ciclo */
    } finally {
      consultaEmAndamento = false;
    }
  }

  function configurarRealtime() {
    if (!cliente || typeof cliente.channel !== 'function') return;
    try {
      let canal = cliente.channel('revellion-tempo-real');
      ['participantes', 'jogos', 'lancamentos', 'config'].forEach(tabela => {
        canal = canal.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: tabela },
          agendarAtualizacao
        );
      });
      canalRealtime = canal.subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          agendarAtualizacao();
        }
      });
    } catch (erro) {
      console.warn('Tempo real indisponível; usando atualização periódica.', erro);
    }
  }

  /* --------------------------- autenticação --------------------------- */

  function sessaoAtiva() {
    return !!(sessao && sessao.user && adminValido);
  }

  function exigirAdmin() {
    if (!sessaoAtiva()) throw new Error('Ação administrativa: faça login no painel administrativo.');
  }

  async function entrar(email, senha) {
    if (!cliente) throw new Error('Não foi possível conectar ao servidor de dados.');
    const emailLimpo = String(email || '').trim();
    if (!emailLimpo) throw new Error('Informe o e-mail do administrador.');
    if (!senha) throw new Error('Informe a senha.');
    let resposta;
    try {
      resposta = await cliente.auth.signInWithPassword({ email: emailLimpo, password: String(senha) });
    } catch (erro) {
      throw traduzirErro(erro);
    }
    if (resposta.error) {
      const msg = String(resposta.error.message || '');
      if (/invalid login credentials/i.test(msg)) throw new Error('E-mail ou senha incorretos.');
      if (/email not confirmed/i.test(msg)) throw new Error('E-mail ainda não confirmado. Confirme o usuário no painel do Supabase.');
      throw traduzirErro(resposta.error);
    }
    sessao = resposta.data.session || null;
    try {
      await carregarWhatsappAdmin();
      adminValido = true;
      await carregarEstado();
    } catch (erro) {
      saindoIntencional = true;
      try { await cliente.auth.signOut(); } catch (e) { /* ignora */ }
      saindoIntencional = false;
      sessao = null;
      adminValido = false;
      whatsappAdmin = null;
      throw new Error('Esta conta não tem permissão de administrador.');
    }
    notificarOuvintes();
    return true;
  }

  async function alterarSenha(senhaAtual, novaSenha) {
    exigirAdmin();
    novaSenha = String(novaSenha || '');
    if (novaSenha.length < 6) throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
    const email = sessao && sessao.user && sessao.user.email;
    if (!email) throw new Error('Sessão sem e-mail associado.');
    const confere = await cliente.auth.signInWithPassword({ email, password: String(senhaAtual || '') });
    if (confere.error) throw new Error('Senha atual incorreta.');
    const resposta = await cliente.auth.updateUser({ password: novaSenha });
    if (resposta.error) throw new Error(String(resposta.error.message || 'Não foi possível alterar a senha.'));
    return true;
  }

  async function sair() {
    saindoIntencional = true;
    try {
      if (cliente) await cliente.auth.signOut();
    } catch (e) { /* ignora */ }
    saindoIntencional = false;
    sessao = null;
    adminValido = false;
    whatsappAdmin = null;
    notificarOuvintes();
  }

  /* ------------------------- participantes ------------------------- */

  function listarParticipantes(opcoes) {
    const todos = estado.participantes || [];
    const filtrados = (opcoes && opcoes.incluirInativos === false) ? todos.filter(p => p.ativo) : todos;
    return filtrados.slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  }

  function buscarParticipante(id) {
    return (estado.participantes || []).find(p => p.id === id) || null;
  }

  async function adicionarParticipante(nome, categoria) {
    exigirAdmin();
    const nomeLimpo = String(nome || '').trim().replace(/\s+/g, ' ');
    if (nomeLimpo.length < 2) throw new Error('Informe o nome do participante.');
    if (!CATEGORIAS[categoria]) throw new Error('Categoria inválida.');
    const resultado = await chamarRpc('admin_participante_adicionar', {
      p_nome: nomeLimpo,
      p_categoria: categoria
    });
    return recarregarERetornar(resultado);
  }

  async function editarParticipante(id, dados) {
    exigirAdmin();
    const nome = String((dados && dados.nome) || '').trim().replace(/\s+/g, ' ');
    const categoria = dados && dados.categoria;
    if (nome.length < 2) throw new Error('Informe o nome do participante.');
    if (!CATEGORIAS[categoria]) throw new Error('Categoria inválida.');
    const resultado = await chamarRpc('admin_participante_editar', {
      p_id: id,
      p_nome: nome,
      p_categoria: categoria
    });
    return recarregarERetornar(resultado);
  }

  async function definirAtivo(id, ativo) {
    exigirAdmin();
    const resultado = await chamarRpc('admin_participante_definir_ativo', {
      p_id: id,
      p_ativo: !!ativo
    });
    return recarregarERetornar(resultado);
  }

  /* ------------------------- histórico ------------------------- */

  function listarHistorico(filtros) {
    filtros = filtros || {};
    let lista = (estado.lancamentos || []).slice();
    if (filtros.tipo) lista = lista.filter(l => l.tipo === filtros.tipo);
    if (filtros.jogoId) lista = lista.filter(l => l.jogoId === filtros.jogoId);
    if (filtros.participanteId) {
      lista = lista.filter(l =>
        l.participanteId === filtros.participanteId ||
        (l.extras && Array.isArray(l.extras.integrantes) && l.extras.integrantes.includes(filtros.participanteId))
      );
    }
    if (filtros.termo) {
      const termo = normalizarNome(filtros.termo);
      lista = lista.filter(l =>
        normalizarNome(l.participanteNome || '').includes(termo) ||
        normalizarNome(l.motivo || '').includes(termo) ||
        normalizarNome(l.jogoNome || '').includes(termo) ||
        normalizarNome(l.admin || '').includes(termo)
      );
    }
    lista.sort((a, b) => String(b.dataISO || '').localeCompare(String(a.dataISO || '')));
    if (filtros.limite) lista = lista.slice(0, filtros.limite);
    return lista;
  }

  function existeAssinatura(assinatura) {
    if (!assinatura) return null;
    const historico = estado.lancamentos || [];
    for (let i = historico.length - 1; i >= 0; i--) {
      if (historico[i].assinatura === assinatura) return historico[i];
    }
    return null;
  }

  /* ------------------------- lançamentos ------------------------- */

  async function registrarEvento(dados) {
    exigirAdmin();
    if (obterConfig().competicaoEncerrada) {
      throw new Error('A competição está encerrada. Reabra no painel para lançar pontos.');
    }
    const itens = (dados && dados.lancamentos) || [];
    if (!itens.length) throw new Error('Nenhum ponto para registrar.');
    const resultado = await chamarRpc('admin_registrar_evento', {
      p_jogo_id: (dados && dados.jogoId) || null,
      p_jogo_nome: (dados && dados.jogoNome) || null,
      p_lancamentos: itens,
      p_extras: (dados && dados.extras) || null,
      p_assinatura: (dados && dados.assinatura) || null
    });
    return recarregarERetornar(resultado);
  }

  async function ajustarPontos(participanteId, pontos, justificativa) {
    exigirAdmin();
    if (obterConfig().competicaoEncerrada) {
      throw new Error('A competição está encerrada. Reabra no painel para corrigir pontos.');
    }
    justificativa = String(justificativa || '').trim();
    if (justificativa.length < 3) throw new Error('Toda correção administrativa exige justificativa.');
    const valor = Math.round(Number(pontos));
    if (!Number.isFinite(valor) || valor === 0) {
      throw new Error('Informe uma quantidade de pontos diferente de zero.');
    }
    const resultado = await chamarRpc('admin_ajustar_pontos', {
      p_participante_id: participanteId,
      p_pontos: valor,
      p_justificativa: justificativa
    });
    return recarregarERetornar(resultado);
  }

  /* ------------------------- jogos (brincadeiras) ------------------------- */

  function listarJogos() {
    return (estado.jogos || []).slice();
  }

  function buscarJogo(id) {
    return (estado.jogos || []).find(jogo => jogo.id === id) || null;
  }

  async function adicionarJogo(dados) {
    exigirAdmin();
    dados = dados || {};
    const modo = dados.modo === 'livre' ? 'livre' : 'colocacao';
    const payload = {
      nome: String(dados.nome || ''),
      icone: String(dados.icone || ''),
      modo,
      regras: Array.isArray(dados.regras) ? dados.regras : []
    };
    if (modo === 'livre') {
      payload.pontos = Number(dados.pontos) || 0;
    } else {
      payload.participacao = Number(dados.participacao) || 0;
      payload.colocacao = {
        1: Number((dados.colocacao || {})[1]) || 0,
        2: Number((dados.colocacao || {})[2]) || 0,
        3: Number((dados.colocacao || {})[3]) || 0
      };
    }
    const resultado = await chamarRpc('admin_jogo_adicionar', { p_dados: payload });
    return recarregarERetornar(resultado);
  }

  async function removerJogo(id) {
    exigirAdmin();
    const resultado = await chamarRpc('admin_jogo_remover', { p_id: id });
    return recarregarERetornar(resultado);
  }

  async function restaurarJogos() {
    exigirAdmin();
    const resultado = await chamarRpc('admin_jogos_restaurar');
    return recarregarERetornar(resultado);
  }

  /* ------------------------- ranking e desempate ------------------------- */

  function listarRanking() {
    return (estado.ranking || []).map(p => ({
      id: p.id,
      nome: p.nome,
      categoria: p.categoria,
      pontos: Number(p.pontos) || 0,
      ativo: true,
      desempate: !!p.desempate,
      justificativaDesempate: p.justificativaDesempate || null
    }));
  }

  function gruposEmpate() {
    const ranking = listarRanking();
    const cfg = obterConfig();
    const grupos = [];
    let atual = null;
    ranking.forEach(p => {
      if (atual && atual.pontos === p.pontos) atual.itens.push(p);
      else { atual = { pontos: p.pontos, itens: [p] }; grupos.push(atual); }
    });
    return grupos.filter(g => g.itens.length > 1).map(g => {
      const chave = g.itens.map(p => p.id).sort().join('|');
      return { pontos: g.pontos, itens: g.itens, chave, decisao: cfg.desempates[chave] || null };
    });
  }

  async function definirDesempate(ids, ordem, justificativa) {
    exigirAdmin();
    justificativa = String(justificativa || '').trim();
    if (justificativa.length < 5) {
      throw new Error('Registre a justificativa da decisão de desempate (mínimo 5 caracteres).');
    }
    if (!Array.isArray(ids) || !Array.isArray(ordem) || ids.length !== ordem.length) {
      throw new Error('Ordem de desempate inválida.');
    }
    const idsOrdenados = ids.slice().sort();
    const ordemOrdenada = ordem.slice().sort();
    if (idsOrdenados.join('|') !== ordemOrdenada.join('|')) {
      throw new Error('A ordem precisa conter exatamente os participantes empatados.');
    }
    const resultado = await chamarRpc('admin_definir_desempate', {
      p_ids: ids,
      p_ordem: ordem,
      p_justificativa: justificativa
    });
    return recarregarERetornar(resultado);
  }

  /* ------------------------- configuração ------------------------- */

  async function atualizarConfig(alteracoes) {
    exigirAdmin();
    alteracoes = alteracoes || {};
    const payload = {};
    if (typeof alteracoes.apostasBexigas === 'number') {
      if (!Number.isFinite(alteracoes.apostasBexigas) || alteracoes.apostasBexigas < 1) {
        throw new Error('Os pontos de aposta devem ser um número maior que zero.');
      }
      payload.apostasBexigas = Math.round(alteracoes.apostasBexigas);
    }
    if (typeof alteracoes.podioLiberado === 'boolean') payload.podioLiberado = alteracoes.podioLiberado;
    if (typeof alteracoes.competicaoEncerrada === 'boolean') payload.competicaoEncerrada = alteracoes.competicaoEncerrada;
    const resultado = await chamarRpc('admin_atualizar_config', { p_alteracoes: payload });
    await carregarEstado();
    notificarOuvintes();
    return resultado;
  }

  /* ------------------------- WhatsApp ------------------------- */

  async function configurarWhatsapp(dados) {
    exigirAdmin();
    const resultado = await chamarRpc('admin_whatsapp_configurar', { p_dados: dados || {} });
    whatsappAdmin = normalizarWhatsapp(resultado);
    await carregarEstado();
    notificarOuvintes();
    return { ok: true, whatsapp: whatsappAdmin };
  }

  async function testarWhatsapp() {
    exigirAdmin();
    if (!cliente || typeof cliente.functions.invoke !== 'function') {
      throw new Error('Função do WhatsApp indisponível.');
    }
    let resposta;
    try {
      resposta = await cliente.functions.invoke('whatsapp', { body: { acao: 'teste' } });
    } catch (erro) {
      throw traduzirErro(erro);
    }
    if (resposta.error) {
      let mensagem = resposta.error.message || 'Falha ao chamar a função do WhatsApp.';
      try {
        if (resposta.error.context && typeof resposta.error.context.json === 'function') {
          const corpo = await resposta.error.context.json();
          if (corpo && corpo.erro) mensagem = corpo.erro;
        }
      } catch (e) { /* mantém mensagem original */ }
      if (/Failed to fetch|FunctionsFetchError/i.test(mensagem)) {
        mensagem = 'Não foi possível chamar a função do WhatsApp. Verifique se ela foi publicada no Supabase.';
      }
      throw new Error(mensagem);
    }
    const dados = resposta.data || {};
    if (dados.whatsapp) whatsappAdmin = normalizarWhatsapp(dados.whatsapp);
    notificarOuvintes();
    return dados;
  }

  /* ------------------------- estatísticas ------------------------- */

  function estatisticas() {
    const participantes = estado.participantes || [];
    const ativos = participantes.filter(p => p.ativo);
    const cfg = obterConfig();
    const historico = estado.lancamentos || [];
    return {
      totalParticipantes: participantes.length,
      ativos: ativos.length,
      adultos: ativos.filter(p => p.categoria === 'adulto').length,
      criancas: ativos.filter(p => p.categoria === 'crianca').length,
      inativos: participantes.length - ativos.length,
      pontosEmCirculacao: ativos.reduce((soma, p) => soma + (Number(p.pontos) || 0), 0),
      lancamentos: historico.filter(l => l.tipo === 'jogo' || l.tipo === 'ajuste').length,
      jogos: listarJogos().length,
      competicaoEncerrada: !!cfg.competicaoEncerrada
    };
  }

  /* ------------------------- backup ------------------------- */

  function exportarBackup() {
    exigirAdmin();
    return JSON.parse(JSON.stringify({
      geradoEm: new Date().toISOString(),
      config: obterConfig(),
      participantes: estado.participantes || [],
      lancamentos: estado.lancamentos || [],
      jogos: listarJogos()
    }));
  }

  async function importarBackup(dados) {
    exigirAdmin();
    if (!dados || !Array.isArray(dados.participantes) || !dados.config) {
      throw new Error('Arquivo de backup inválido.');
    }
    await chamarRpc('admin_importar_backup', { p_dados: dados });
    await carregarEstado();
    notificarOuvintes();
  }

  async function restaurarInicial() {
    exigirAdmin();
    await chamarRpc('admin_restaurar_inicial');
    await carregarEstado();
    notificarOuvintes();
  }

  /* ------------------------- inicialização ------------------------- */

  async function iniciar() {
    try {
      if (!cliente) throw erroInicial || new Error('Não foi possível conectar ao servidor de dados.');
      const sessaoAtual = await cliente.auth.getSession();
      const dadosSessao = sessaoAtual && sessaoAtual.data ? sessaoAtual.data.session : null;
      sessao = dadosSessao || null;
      if (sessao) {
        try {
          await carregarWhatsappAdmin();
          adminValido = true;
        } catch (erro) {
          adminValido = false;
          whatsappAdmin = null;
        }
      }
      await carregarEstado();
      configurarRealtime();
      temporizadorPoll = global.setInterval(consultarAlteracoes, INTERVALO_ATUALIZACAO);
      if (typeof global.addEventListener === 'function') {
        global.addEventListener('focus', consultarAlteracoes);
      }
      if (global.document && typeof global.document.addEventListener === 'function') {
        global.document.addEventListener('visibilitychange', () => {
          if (!global.document.hidden) consultarAlteracoes();
        });
      }
      cliente.auth.onAuthStateChange((evento, novaSessao) => {
        if (evento === 'SIGNED_OUT') {
          const tinha = !!sessao || adminValido;
          sessao = null;
          adminValido = false;
          whatsappAdmin = null;
          if (tinha && !saindoIntencional) {
            if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
              global.dispatchEvent(new global.CustomEvent('revellion:sessao-expirada'));
            }
          }
          notificarOuvintes();
        } else if (evento === 'SIGNED_IN' || evento === 'TOKEN_REFRESHED') {
          if (novaSessao) sessao = novaSessao;
          global.setTimeout(() => { agendarAtualizacao(); }, 0);
        }
      });
    } catch (erro) {
      erroInicial = erro;
      console.error('Falha ao iniciar a conexão com os dados:', erro);
      if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
        global.dispatchEvent(new global.CustomEvent('revellion:erro-carregamento', { detail: erro }));
      }
    } finally {
      resolverPronto();
      notificarOuvintes();
    }
  }

  /* ------------------------- exposição ------------------------- */

  global.Store = {
    CATEGORIAS,
    iniciar,
    pronto: () => prontoPromise,
    entrar, sair, alterarSenha, sessaoAtiva, exigirAdmin,
    listarParticipantes, buscarParticipante, adicionarParticipante, editarParticipante, definirAtivo,
    listarHistorico, existeAssinatura, registrarEvento, ajustarPontos,
    listarJogos, buscarJogo, adicionarJogo, removerJogo, restaurarJogos,
    listarRanking, gruposEmpate, definirDesempate,
    obterConfig, atualizarConfig, estatisticas,
    exportarBackup, importarBackup, restaurarInicial,
    configurarWhatsapp, testarWhatsapp,
    modo: () => 'supabase',
    suportaWhatsapp: () => true,
    aoAtualizar
  };

  iniciar();
})(typeof window !== 'undefined' ? window : globalThis);

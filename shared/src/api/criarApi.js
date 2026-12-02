import { criarMockServidor } from './mockServidor.js';
import {
  normalizarSolicitacao,
  normalizarLista,
  normalizarListaHistorico,
  normalizarNotificacao,
  normalizarEquipamento,
  normalizarOrdemServico,
} from './normalizar.js';

/**
 * Rotas da API .NET (backend PROJ_II_SISTEMA_DE_MANUTENCAO_BACKEND, conferidas
 * nos controllers em 02/12/2026).
 */
export const ROTAS = Object.freeze({
  login: '/auth/login',
  // CatalogoController: estação -> equipamentos da estação
  estacoes: '/estacoes',
  equipamentos: '/equipamentos',
  solicitacoes: '/solicitacoes',
  minhas: '/solicitacoes/minhas',
  // US-07: fila do técnico (SSLs RECEBIDAS)
  recebidas: '/solicitacoes/recebidas',
  solicitacao: (id) => `/solicitacoes/${id}`,
  aprovar: (id) => `/solicitacoes/${id}/aprovar`,
  devolver: (id) => `/solicitacoes/${id}/devolver`,
  reenviar: (id) => `/solicitacoes/${id}/reenviar`,
  cancelar: (id) => `/solicitacoes/${id}/cancelar`,
  historico: (id) => `/solicitacoes/${id}/historico`,
  autorizarRetirada: (id) => `/solicitacoes/${id}/autorizar-retirada`,
  iniciarManutencao: (id) => `/solicitacoes/${id}/iniciar-manutencao`,
  concluir: (id) => `/solicitacoes/${id}/concluir`,
  naoExecutar: (id) => `/solicitacoes/${id}/nao-executar`,
  // OrdensServicoController
  minhasManutencoes: '/ordens-servico/minhas',
  pecas: (osmId) => `/ordens-servico/${osmId}/pecas`,
  // PedidosPecaController (o cancelamento é pelo id do pedido, sem a OSM)
  cancelarPedido: (pedidoId) => `/pedidos-peca/${pedidoId}/cancelar`,
  notificacoes: '/notificacoes',
  notificacaoLida: (id) => `/notificacoes/${id}/lida`,
});

/**
 * Monta o multipart do POST /solicitacoes (o backend lê a foto via IFormFile).
 * @param {import('../tipos.js').NovaSolicitacao} dados
 */
export function montarFormData(dados) {
  const form = new FormData();
  form.append('equipamentoId', String(dados.equipamentoId));
  form.append('descricao', dados.descricao.trim());
  if (dados.foto) form.append('foto', /** @type {any} */ (dados.foto));
  return form;
}

/**
 * Multipart do PUT /solicitacoes/{id}/reenviar (CPTM-62): manda só o que mudou.
 * @param {{ descricao?: string | null, foto?: object | null }} correcao
 */
export function montarFormDataReenvio({ descricao, foto }) {
  const form = new FormData();
  if (descricao != null) form.append('descricao', descricao.trim());
  if (foto) form.append('foto', /** @type {any} */ (foto));
  return form;
}

/**
 * Cria o cliente da API com interruptor mock/real. Cada app passa a sua
 * instância do Axios (shared/ não tem dependências).
 *
 * @param {{ http?: import('axios').AxiosInstance, usarMock?: boolean, mock?: ReturnType<typeof criarMockServidor> }} opcoes
 */
export function criarApi({ http, usarMock = false, mock } = {}) {
  if (usarMock) return mock ?? criarMockServidor();
  if (!http) throw new Error('criarApi: informe "http" (instância do Axios) ou usarMock: true.');

  const dados = (resposta) => resposta.data;

  return {
    /** POST /api/auth/login { matricula, senha } -> { token } (AuthController.cs) */
    login: (matricula, senha) =>
      http.post(ROTAS.login, { matricula: String(matricula).trim(), senha }).then((r) => r.data.token),

    /** GET /estacoes -> [{ id, nome, linha }] */
    listarEstacoes: () => http.get(ROTAS.estacoes).then(dados),

    /** GET /equipamentos?estacaoId= -> [{ id, estacaoId, descricao, patrimonio }] */
    listarEquipamentos: (estacaoId) =>
      http
        .get(ROTAS.equipamentos, { params: { estacaoId } })
        .then(dados)
        .then((lista) => (Array.isArray(lista) ? lista.map(normalizarEquipamento) : [])),

    listarSolicitacoes: ({ status } = {}) =>
      http.get(ROTAS.solicitacoes, { params: status ? { status } : undefined }).then(dados).then(normalizarLista),

    /** CPTM-60: GET /solicitacoes/minhas (mais recente primeiro) */
    listarMinhasSolicitacoes: () => http.get(ROTAS.minhas).then(dados).then(normalizarLista),

    /** CPTM-60: GET /solicitacoes/{id} (403 se for de outro dono) */
    obterSolicitacao: (id) => http.get(ROTAS.solicitacao(id)).then(dados).then(normalizarSolicitacao),

    criarSolicitacao: (nova) =>
      http
        .post(ROTAS.solicitacoes, montarFormData(nova), {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then(dados)
        .then(normalizarSolicitacao),

    /** CPTM-62: PUT /solicitacoes/{id}/reenviar (multipart: descricao e/ou foto) -> REENVIADA */
    reenviarSolicitacao: (id, correcao) =>
      http
        .put(ROTAS.reenviar(id), montarFormDataReenvio(correcao), {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then(dados),

    /** CPTM-63: PUT /solicitacoes/{id}/cancelar (já existe no SolicitacoesController) */
    cancelarSolicitacao: (id) => http.put(ROTAS.cancelar(id)).then(dados),

    /** CPTM-37: fila para assumir = GET /solicitacoes/recebidas (só Técnico). */
    listarFilaTecnico: () => http.get(ROTAS.recebidas).then(dados).then(normalizarLista),

    /** CPTM-37: GET /ordens-servico/minhas — OSMs do técnico, convertidas para o formato de SSL. */
    listarMinhasManutencoes: () =>
      http
        .get(ROTAS.minhasManutencoes)
        .then(dados)
        .then((lista) => (Array.isArray(lista) ? lista.map(normalizarOrdemServico) : []))
        // abertas (EM MANUTENCAO) primeiro; a API já manda a mais recente primeiro
        .then((lista) => lista.sort((a, b) => Number(b.status === 'EM MANUTENCAO') - Number(a.status === 'EM MANUTENCAO'))),

    /** CPTM-70/36: PUT /solicitacoes/{id}/iniciar-manutencao (só Técnico) -> EM MANUTENCAO + OSM */
    iniciarManutencao: (id) => http.put(ROTAS.iniciarManutencao(id)).then(dados),

    /** CPTM-71/72: PUT /{id}/concluir { laudo } -> CONCLUIDA (400 com pecasPendentes se houver) */
    concluirManutencao: (id, laudo) => http.put(ROTAS.concluir(id), { laudo: laudo.trim() }).then(dados),

    /** CPTM-71/72: PUT /{id}/nao-executar { motivo } -> NAO EXECUTADA (cancela pedidos pendentes) */
    naoExecutarManutencao: (id, motivo) =>
      http.put(ROTAS.naoExecutar(id), { motivo: motivo.trim() }).then(dados),

    /** CPTM-38/73: POST /ordens-servico/{id}/pecas { item, quantidade, justificativa } -> 201 SOLICITADO */
    pedirPeca: (osmId, { item, quantidade, justificativa }) =>
      http
        .post(ROTAS.pecas(osmId), {
          item: item.trim(),
          quantidade: Number(quantidade),
          justificativa: justificativa.trim(),
        })
        .then(dados),

    /** CPTM-74/76: GET /ordens-servico/{id}/pecas — pedidos da OSM com status */
    listarPedidosPeca: (osmId) => http.get(ROTAS.pecas(osmId)).then(dados),

    /** CPTM-74/76: PUT /pedidos-peca/{pedidoId}/cancelar — só SOLICITADO/ENCAMINHADO (osmId fica pela assinatura do mock) */
    cancelarPedidoPeca: (_osmId, pedidoId, motivo = null) =>
      http.put(ROTAS.cancelarPedido(pedidoId), { motivo }).then(dados),

    /** CPTM-87/89: GET /solicitacoes/{id}/historico — ordem cronológica */
    listarHistorico: (id) => http.get(ROTAS.historico(id)).then(dados).then(normalizarListaHistorico),

    /** CPTM-84/86: GET /notificacoes -> { naoLidas, notificacoes } (mais recente primeiro) */
    listarNotificacoes: () =>
      http
        .get(ROTAS.notificacoes)
        .then(dados)
        .then((corpo) => {
          const lista = Array.isArray(corpo) ? corpo : corpo?.notificacoes;
          return (Array.isArray(lista) ? lista.map(normalizarNotificacao) : []).sort((a, b) =>
            String(b.data ?? '').localeCompare(String(a.data ?? '')),
          );
        }),

    /** CPTM-84/86: PUT /notificacoes/{id}/lida */
    marcarNotificacaoLida: (id) => http.put(ROTAS.notificacaoLida(id)).then(dados),

    /**
     * CPTM-79/80: PUT /solicitacoes/{id}/autorizar-retirada { nome, documento } -> RETIRADA AUTORIZADA.
     * A API não recebe o tipo do documento: o CPF vai só com dígitos.
     */
    autorizarRetirada: (id, { nome, tipoDocumento, documento }) =>
      http
        .put(ROTAS.autorizarRetirada(id), {
          nome: nome.trim(),
          documento: tipoDocumento === 'CPF' ? documento.replace(/\D/g, '') : documento.trim(),
        })
        .then(dados),

    /**
     * Triagem (web). A API tem uma rota por ação: APROVADA -> PUT /aprovar,
     * DEVOLVIDA -> PUT /devolver { motivo }, CANCELADA -> PUT /cancelar.
     */
    alterarStatus: (id, status, motivo = null) => {
      if (status === 'APROVADA') return http.put(ROTAS.aprovar(id)).then(dados);
      if (status === 'DEVOLVIDA') return http.put(ROTAS.devolver(id), { motivo }).then(dados);
      if (status === 'CANCELADA') return http.put(ROTAS.cancelar(id)).then(dados);
      return Promise.reject(new Error(`alterarStatus: a API não tem rota para ${status}.`));
    },
  };
}

const MENSAGEM_PADRAO = {
  401: 'Sessão expirada. Entre novamente.',
  403: 'Acesso negado: você não tem permissão para esta ação.',
  404: 'Registro não encontrado.',
};

/**
 * Extrai uma mensagem legível de um erro do Axios ou do mock.
 * A API devolve { erro }, { message } ou { mensagem }; o Forbid() do .NET vem sem corpo.
 */
export function mensagemDeErro(erro) {
  const resposta = erro?.response;
  if (!resposta) return 'Sem conexão com o servidor. Verifique a rede e tente novamente.';
  const corpo = resposta.data;
  if (typeof corpo === 'string' && corpo.trim()) return corpo;
  return (
    corpo?.erro ??
    corpo?.mensagem ??
    corpo?.message ??
    MENSAGEM_PADRAO[resposta.status] ??
    corpo?.title ??
    `Erro ${resposta.status} ao falar com o servidor.`
  );
}

/** @param {any} erro @returns {number | null} status HTTP do erro, se houver */
export function statusDoErro(erro) {
  return erro?.response?.status ?? null;
}

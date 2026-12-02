import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarApi } from '../src/index.js';

// Respostas copiadas da API hospedada (app-cptm-api-2026) em 02/12/2026.
const RESPOSTAS = {
  'GET /estacoes': [{ id: 1, nome: 'Luz', linha: '7-Rubi' }],
  'GET /equipamentos': [{ id: 2, estacaoId: 1, descricao: 'Catraca de acesso principal', patrimonio: 'PAT-LUZ-0002' }],
  'GET /solicitacoes/10': {
    id: 10, status: 'EM MANUTENCAO', descricao: 'Bebedouro sem pressão', fotoUrl: null,
    dataAbertura: '2026-11-01T12:00:00Z', matriculaSolicitante: 'comum123',
    equipamento: { id: 14, estacaoId: 5, descricao: 'Escada rolante do saguão', patrimonio: 'PAT-AGU-0002' },
    estacao: { id: 5, nome: 'Aeroporto-Guarulhos', linha: '13-Jade' },
    motivoDevolucao: null, matriculaTecnico: 'tec123', dataInicioManutencao: '2026-11-01T12:02:00Z',
    historico: [
      { statusAnterior: 'SOLICITADA', statusNovo: 'EM MANUTENCAO', matricula: 'SISTEMA', data: '2026-11-01T12:01:00Z', observacao: 'Carga inicial' },
      { statusAnterior: null, statusNovo: 'SOLICITADA', matricula: 'comum123', data: '2026-11-01T12:00:00Z', observacao: null },
    ],
    diasParaExpirar: null, numeroSsm: 'SSM-2026-000001', ordemServicoId: 1,
    autorizadoNome: 'Maria', autorizadoDocumento: '12345678901',
  },
  'GET /ordens-servico/minhas': [
    { id: 2, solicitacaoId: 11, numeroSsm: 'SSM-2026-000002', statusSolicitacao: 'CONCLUIDA', descricao: 'Piso', equipamento: null, estacao: null, matriculaTecnico: 'tec123', dataAbertura: '2026-11-02T12:00:00Z', dataConclusao: '2026-11-02T13:00:00Z', laudo: 'ok', motivoNaoExecucao: null },
    { id: 1, solicitacaoId: 10, numeroSsm: 'SSM-2026-000001', statusSolicitacao: 'EM MANUTENCAO', descricao: 'Bebedouro', equipamento: null, estacao: null, matriculaTecnico: 'tec123', dataAbertura: '2026-11-01T12:00:00Z', dataConclusao: null, laudo: null, motivoNaoExecucao: null },
  ],
  'GET /notificacoes': {
    naoLidas: 1,
    notificacoes: [
      { id: 1, solicitacaoId: 1, mensagem: 'antiga', lida: true, data: '2026-11-23T13:50:54Z', dataLeitura: null },
      { id: 2, solicitacaoId: 12, mensagem: 'nova', lida: false, data: '2026-11-24T18:27:52Z', dataLeitura: null },
    ],
  },
};

function httpFalso() {
  const chamadas = [];
  const responder = (metodo) => (url, corpo, config) => {
    chamadas.push({ metodo, url, corpo, config: metodo === 'GET' ? corpo : config });
    return Promise.resolve({ data: RESPOSTAS[`${metodo} ${url}`] ?? { message: 'ok' } });
  };
  return { chamadas, get: responder('GET'), put: responder('PUT'), post: responder('POST') };
}

test('API real: catálogo estação -> equipamentos com patrimônio como código', async () => {
  const http = httpFalso();
  const api = criarApi({ http });
  assert.equal((await api.listarEstacoes())[0].linha, '7-Rubi');
  const [eq] = await api.listarEquipamentos(1);
  assert.equal(eq.codigo, 'PAT-LUZ-0002');
  assert.deepEqual(http.chamadas[1].config, { params: { estacaoId: 1 } });
});

test('API real: detalhe com estação, OSM, SSM, histórico e autorização', async () => {
  const s = await criarApi({ http: httpFalso() }).obterSolicitacao(10);
  assert.deepEqual(s.localidade, { id: 5, sigla: 'Linha 13-Jade', nome: 'Aeroporto-Guarulhos' });
  assert.equal(s.numeroSsm, 'SSM-2026-000001');
  assert.equal(s.ordemServico.id, 1);
  assert.equal(s.ordemServico.matriculaTecnico, 'tec123');
  assert.deepEqual(s.historico.map((h) => h.status), ['SOLICITADA', 'EM MANUTENCAO']);
  assert.deepEqual(s.autorizacaoRetirada, { nome: 'Maria', tipoDocumento: 'CPF', documento: '12345678901' });
});

test('API real: OSMs do técnico viram SSLs, abertas primeiro', async () => {
  const lista = await criarApi({ http: httpFalso() }).listarMinhasManutencoes();
  assert.deepEqual(lista.map((s) => s.id), [10, 11]);
  assert.equal(lista[0].ordemServico.id, 1);
  assert.equal(lista[1].ordemServico.laudo, 'ok');
});

test('API real: notificações vêm dentro de { naoLidas, notificacoes }', async () => {
  const lista = await criarApi({ http: httpFalso() }).listarNotificacoes();
  assert.deepEqual(lista.map((n) => n.id), [2, 1]);
});

test('API real: rotas de escrita batem com os controllers', async () => {
  const http = httpFalso();
  const api = criarApi({ http });
  await api.listarFilaTecnico();
  await api.cancelarPedidoPeca(7, 3);
  await api.autorizarRetirada(10, { nome: ' Ana ', tipoDocumento: 'CPF', documento: '123.456.789-01' });
  await api.alterarStatus(5, 'DEVOLVIDA', 'sem foto');
  const [fila, cancelar, autorizar, devolver] = http.chamadas;
  assert.equal(fila.url, '/solicitacoes/recebidas');
  assert.equal(cancelar.url, '/pedidos-peca/3/cancelar');
  assert.deepEqual(autorizar.corpo, { nome: 'Ana', documento: '12345678901' });
  assert.equal(devolver.url, '/solicitacoes/5/devolver');
  assert.deepEqual(devolver.corpo, { motivo: 'sem foto' });
});

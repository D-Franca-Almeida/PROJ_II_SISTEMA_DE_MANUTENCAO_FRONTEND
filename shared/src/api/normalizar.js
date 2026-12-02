/**
 * Adapta o JSON da API .NET (camelCase) ao formato usado pelas telas.
 * É AQUI que se ajusta quando os DTOs do backend mudarem: as telas não leem o JSON cru.
 *
 * DTOs atuais (Models/SolicitacaoDtos.cs): SolicitacaoDto e SolicitacaoDetalheDto com
 * equipamento { id, estacaoId, descricao, patrimonio }, estacao { id, nome, linha },
 * numeroSsm, ordemServicoId, matriculaTecnico, autorizadoNome/autorizadoDocumento e historico.
 */

const ou = (...valores) => valores.find((v) => v !== undefined && v !== null) ?? null;

/** Equipamento da API ({ patrimonio }) no formato das telas ({ codigo }). */
export function normalizarEquipamento(dto) {
  if (!dto || typeof dto !== 'object') return null;
  return { ...dto, codigo: ou(dto.codigo, dto.patrimonio) };
}

/** EstacaoDto { id, nome, linha } -> localidade exibida como "Linha 7-Rubi - Luz". */
function localidadeDaEstacao(estacao) {
  if (!estacao) return null;
  if (typeof estacao !== 'object') return estacao;
  if (estacao.sigla) return estacao;
  return { id: estacao.id, sigla: estacao.linha ? `Linha ${estacao.linha}` : null, nome: estacao.nome };
}

/** A API manda só nome e documento; 11 dígitos = CPF, o resto é matrícula. */
function autorizacaoDoDto(dto) {
  if (dto.autorizacaoRetirada) return dto.autorizacaoRetirada;
  const nome = ou(dto.autorizadoNome, dto.nomeAutorizado);
  if (!nome) return null;
  const documento = ou(dto.autorizadoDocumento, dto.documentoAutorizado);
  const tipoDocumento = ou(
    dto.tipoDocumentoAutorizado,
    /^\d{11}$/.test(String(documento ?? '').replace(/[.\-\s]/g, '')) ? 'CPF' : 'MATRICULA',
  );
  return { nome, tipoDocumento, documento };
}

/** @returns {import('../tipos.js').Solicitacao} */
export function normalizarSolicitacao(dto) {
  if (!dto || typeof dto !== 'object') return dto;
  const tecnico = ou(dto.ordemServico?.matriculaTecnico, dto.matriculaTecnico);
  return {
    id: dto.id,
    numero: ou(dto.numero, `SSL ${dto.id}`),
    numeroSsm: ou(dto.numeroSsm),
    equipamento: normalizarEquipamento(dto.equipamento),
    avaria: ou(dto.avaria),
    localidade: localidadeDaEstacao(ou(dto.localidade, dto.estacao)),
    descricao: ou(dto.descricao, ''),
    fotoUrl: ou(dto.fotoUrl, dto.urlFoto),
    status: dto.status,
    motivoDevolucao: ou(dto.motivoDevolucao),
    matriculaSolicitante: ou(dto.matriculaSolicitante, dto.solicitante),
    dataAbertura: ou(dto.dataAbertura, dto.dataCriacao),
    diasParaExpirar: ou(dto.diasParaExpirar, dto.DiasParaExpirar),
    ordemServico: tecnico
      ? {
          id: ou(dto.ordemServico?.id, dto.ordemServicoId),
          matriculaTecnico: tecnico,
          dataInicio: ou(dto.ordemServico?.dataInicio, dto.dataInicioManutencao),
          dataFim: ou(dto.ordemServico?.dataFim),
          laudo: ou(dto.ordemServico?.laudo, dto.laudo),
          motivoNaoExecucao: ou(dto.ordemServico?.motivoNaoExecucao),
        }
      : null,
    autorizacaoRetirada: autorizacaoDoDto(dto),
    historico: Array.isArray(dto.historico) ? normalizarListaHistorico(dto.historico) : [],
  };
}

/**
 * OrdemServicoDto (GET /ordens-servico/minhas) -> Solicitacao, para a lista
 * "Minhas manutenções" usar o mesmo cartão. O id é o da SSL (abre o detalhe).
 */
export function normalizarOrdemServico(dto) {
  const s = normalizarSolicitacao({
    id: dto.solicitacaoId,
    numeroSsm: dto.numeroSsm,
    status: dto.statusSolicitacao,
    descricao: dto.descricao,
    equipamento: dto.equipamento,
    estacao: dto.estacao,
  });
  s.ordemServico = {
    id: dto.id,
    matriculaTecnico: dto.matriculaTecnico,
    dataInicio: ou(dto.dataAbertura),
    dataFim: ou(dto.dataConclusao),
    laudo: ou(dto.laudo),
    motivoNaoExecucao: ou(dto.motivoNaoExecucao),
  };
  return s;
}

/** @param {any} dados */
export const normalizarLista = (dados) => (Array.isArray(dados) ? dados.map(normalizarSolicitacao) : []);

/**
 * Item do GET /solicitacoes/{id}/historico. Aceita nomes alternativos até o DTO fechar.
 * @returns {import('../tipos.js').Historico}
 */
export function normalizarHistorico(dto) {
  return {
    status: dto.statusNovo ?? dto.status ?? '',
    data: ou(dto.data, dto.dataHora, dto.dataAlteracao),
    usuario: ou(dto.usuario, dto.matricula, dto.matriculaUsuario, dto.quem),
    observacao: ou(dto.observacao, dto.motivo, dto.comentario),
  };
}

/** Ordem cronológica (mais antigo primeiro). */
export const normalizarListaHistorico = (dados) =>
  (Array.isArray(dados) ? dados.map(normalizarHistorico) : []).sort((a, b) =>
    String(a.data ?? '').localeCompare(String(b.data ?? '')),
  );

/** Item do GET /notificacoes (CPTM-84). */
export function normalizarNotificacao(dto) {
  return {
    id: dto.id,
    mensagem: ou(dto.mensagem, dto.texto, dto.titulo, ''),
    solicitacaoId: ou(dto.solicitacaoId, dto.idSolicitacao),
    lida: Boolean(dto.lida),
    data: ou(dto.data, dto.dataCriacao, dto.dataHora),
  };
}

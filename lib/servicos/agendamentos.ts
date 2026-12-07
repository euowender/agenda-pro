import { exigirPodeCancelar, exigirPodeConcluir, exigirPodeCriarAgendamento } from "@/lib/dominio/autorizacao";
import { erros } from "@/lib/dominio/erros";
import { calcularIntervalo, verificarCancelamento, verificarConclusao, verificarConflito, verificarFuncionamento } from "@/lib/dominio/horarios";
import type { Agendamento, Usuario } from "@/lib/dominio/tipos";
import {
  atualizarStatusAgendamento,
  buscarAgendamento,
  buscarCliente,
  buscarProfissional,
  buscarServico,
  criarAgendamento,
  enfileirarNotificacao,
  listarAgendamentosDoProfissional,
  listarHorarios,
} from "@/lib/repositorios/repositorios";
import { executarTransacao } from "@/lib/repositorios/db";

// Casos de uso de agendamento: orquestram domínio + repositórios + fila.

export interface NovoAgendamento {
  profissionalId: number;
  servicoId: number;
  clienteId: number;
  inicio: string;
}

export function agendar(usuario: Usuario, dados: NovoAgendamento, agora: Date = new Date()): Agendamento {
  // Transação: checar conflito + inserir + enfileirar é atômico — dois
  // pedidos simultâneos para o mesmo horário não criam duplicidade.
  return executarTransacao(() => agendarInterno(usuario, dados, agora));
}

function agendarInterno(usuario: Usuario, dados: NovoAgendamento, agora: Date): Agendamento {
  exigirPodeCriarAgendamento(usuario, dados.clienteId);

  const profissional = buscarProfissional(usuario.empresaId, dados.profissionalId);
  if (!profissional) throw erros.naoEncontrado("Profissional");
  if (!profissional.ativo) throw erros.profissionalInativo();

  const servico = buscarServico(usuario.empresaId, dados.servicoId);
  if (!servico) throw erros.naoEncontrado("Serviço");
  if (!servico.ativo) throw erros.servicoInativo();

  const cliente = buscarCliente(usuario.empresaId, dados.clienteId);
  if (!cliente) throw erros.naoEncontrado("Cliente");

  const intervalo = calcularIntervalo(dados.inicio, servico, agora);
  verificarFuncionamento(intervalo, listarHorarios(usuario.empresaId));
  verificarConflito(intervalo, listarAgendamentosDoProfissional(profissional.id, intervalo));

  const agendamento = criarAgendamento({
    empresaId: usuario.empresaId,
    profissionalId: profissional.id,
    servicoId: servico.id,
    clienteId: cliente.id,
    inicio: new Date(intervalo.inicioMs).toISOString(),
    fim: new Date(intervalo.fimMs).toISOString(),
    criadoPor: usuario.id,
  });

  enfileirarNotificacao(usuario.empresaId, "agendamento_criado", cliente.email, {
    agendamentoId: agendamento.id,
    profissional: profissional.nome,
    servico: servico.nome,
    inicio: agendamento.inicio,
  });

  return agendamento;
}

export function cancelar(usuario: Usuario, agendamentoId: number, agora: Date = new Date()): Agendamento {
  return executarTransacao(() => cancelarInterno(usuario, agendamentoId, agora));
}

function cancelarInterno(usuario: Usuario, agendamentoId: number, agora: Date): Agendamento {
  const agendamento = buscarAgendamento(usuario.empresaId, agendamentoId);
  if (!agendamento) throw erros.naoEncontrado("Agendamento");
  exigirPodeCancelar(usuario, agendamento);
  verificarCancelamento(agendamento, agora);

  const atualizado = atualizarStatusAgendamento(usuario.empresaId, agendamentoId, "cancelado");
  const cliente = buscarCliente(usuario.empresaId, agendamento.clienteId);
  if (cliente) {
    enfileirarNotificacao(usuario.empresaId, "agendamento_cancelado", cliente.email, {
      agendamentoId: agendamento.id,
      inicio: agendamento.inicio,
    });
  }
  return atualizado;
}

export function concluir(usuario: Usuario, agendamentoId: number, agora: Date = new Date()): Agendamento {
  return executarTransacao(() => {
    const agendamento = buscarAgendamento(usuario.empresaId, agendamentoId);
    if (!agendamento) throw erros.naoEncontrado("Agendamento");
    exigirPodeConcluir(usuario, agendamento);
    verificarConclusao(agendamento, agora);

    const atualizado = atualizarStatusAgendamento(usuario.empresaId, agendamentoId, "concluido");
    const cliente = buscarCliente(usuario.empresaId, agendamento.clienteId);
    if (cliente) {
      enfileirarNotificacao(usuario.empresaId, "agendamento_concluido", cliente.email, {
        agendamentoId: agendamento.id,
        inicio: agendamento.inicio,
      });
    }
    return atualizado;
  });
}

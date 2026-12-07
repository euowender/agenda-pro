// Tipos centrais do domínio do AgendaPro.
// Esta camada não conhece banco de dados nem HTTP: apenas dados e regras.

export type Papel = "admin" | "profissional" | "cliente";

export type StatusAgendamento = "agendado" | "cancelado" | "concluido";

export type StatusNotificacao = "pendente" | "enviada" | "falha";

export interface Empresa {
  id: number;
  nome: string;
  slug: string;
  criadaEm: string;
}

export interface Usuario {
  id: number;
  empresaId: number;
  nome: string;
  email: string;
  papel: Papel;
  profissionalId: number | null;
  clienteId: number | null;
}

export interface Profissional {
  id: number;
  empresaId: number;
  nome: string;
  especialidade: string;
  ativo: boolean;
}

export interface Servico {
  id: number;
  empresaId: number;
  nome: string;
  duracaoMin: number;
  precoCentavos: number;
  ativo: boolean;
}

export interface Cliente {
  id: number;
  empresaId: number;
  nome: string;
  email: string;
  telefone: string;
}

export interface HorarioFuncionamento {
  id: number;
  empresaId: number;
  /** 0 = domingo ... 6 = sábado (mesma convenção de Date.getDay). */
  diaSemana: number;
  /** "HH:MM" */
  abre: string;
  /** "HH:MM" */
  fecha: string;
}

export interface Agendamento {
  id: number;
  empresaId: number;
  profissionalId: number;
  servicoId: number;
  clienteId: number;
  /** ISO 8601 */
  inicio: string;
  /** ISO 8601 */
  fim: string;
  status: StatusAgendamento;
  criadoPor: number;
  criadoEm: string;
}

export interface Notificacao {
  id: number;
  empresaId: number;
  tipo: string;
  destino: string;
  payload: string;
  status: StatusNotificacao;
  tentativas: number;
  proximaTentativa: string;
  criadaEm: string;
  enviadaEm: string | null;
}

/** Intervalo de tempo [inicio, fim) em milissegundos desde a epoch. */
export interface Intervalo {
  inicioMs: number;
  fimMs: number;
}

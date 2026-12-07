import { erros } from "./erros";
import type { Agendamento, HorarioFuncionamento, Intervalo, Servico } from "./tipos";

// Regras puras de agenda: conflito, janela de funcionamento e cancelamento.
// Tudo aqui é testável sem banco e sem HTTP.

/** Antecedência mínima (em horas) para cancelar um agendamento. */
export const ANTECEDENCIA_CANCELAMENTO_HORAS = 2;

/** Dois intervalos [a, b) se sobrepõem? Encostar (fim == início) não é conflito. */
export function intervalosSeSobrepoem(a: Intervalo, b: Intervalo): boolean {
  return a.inicioMs < b.fimMs && b.inicioMs < a.fimMs;
}

export function intervaloDoAgendamento(ag: Pick<Agendamento, "inicio" | "fim">): Intervalo {
  return { inicioMs: Date.parse(ag.inicio), fimMs: Date.parse(ag.fim) };
}

/**
 * Calcula o intervalo de um novo agendamento a partir do início e da duração
 * do serviço. Lança erro se o início for inválido ou estiver no passado.
 */
export function calcularIntervalo(inicioIso: string, servico: Servico, agora: Date): Intervalo {
  const inicioMs = Date.parse(inicioIso);
  if (Number.isNaN(inicioMs)) {
    throw erros.inicioNoPassado();
  }
  if (inicioMs <= agora.getTime()) {
    throw erros.inicioNoPassado();
  }
  return { inicioMs, fimMs: inicioMs + servico.duracaoMin * 60_000 };
}

/**
 * Verifica conflito com agendamentos ativos (status "agendado") do mesmo
 * profissional. `ignorarId` permite revalidar o próprio agendamento ao editar.
 */
export function verificarConflito(
  novo: Intervalo,
  existentes: Pick<Agendamento, "id" | "inicio" | "fim" | "status">[],
  ignorarId?: number,
): void {
  for (const existente of existentes) {
    if (existente.status !== "agendado") continue;
    if (ignorarId !== undefined && existente.id === ignorarId) continue;
    if (intervalosSeSobrepoem(novo, intervaloDoAgendamento(existente))) {
      throw erros.conflitoHorario();
    }
  }
}

function minutosDoDia(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * O intervalo precisa caber inteiro dentro do horário de funcionamento do
 * dia da semana correspondente (horário local do servidor). Agendamentos que
 * cruzam a meia-noite são rejeitados.
 */
export function verificarFuncionamento(
  intervalo: Intervalo,
  horarios: HorarioFuncionamento[],
): void {
  const inicio = new Date(intervalo.inicioMs);
  const fim = new Date(intervalo.fimMs);
  const mesmoDia =
    inicio.getFullYear() === fim.getFullYear() &&
    inicio.getMonth() === fim.getMonth() &&
    inicio.getDate() === fim.getDate();
  if (!mesmoDia) {
    throw erros.foraDoFuncionamento();
  }
  const horario = horarios.find((h) => h.diaSemana === inicio.getDay());
  if (!horario) {
    throw erros.foraDoFuncionamento();
  }
  const inicioMin = inicio.getHours() * 60 + inicio.getMinutes();
  const fimMin = fim.getHours() * 60 + fim.getMinutes();
  if (inicioMin < minutosDoDia(horario.abre) || fimMin > minutosDoDia(horario.fecha)) {
    throw erros.foraDoFuncionamento();
  }
}

/**
 * Cancelamento só é permitido para agendamentos ativos e com antecedência
 * mínima em relação ao início.
 */
export function verificarCancelamento(
  agendamento: Pick<Agendamento, "inicio" | "status">,
  agora: Date,
  antecedenciaHoras: number = ANTECEDENCIA_CANCELAMENTO_HORAS,
): void {
  if (agendamento.status === "cancelado") {
    throw erros.jaCancelado();
  }
  if (agendamento.status !== "agendado") {
    throw erros.jaCancelado();
  }
  const limiteMs = Date.parse(agendamento.inicio) - antecedenciaHoras * 3_600_000;
  if (agora.getTime() > limiteMs) {
    throw erros.cancelamentoTardio(antecedenciaHoras);
  }
}

/** Horários de funcionamento padrão (seg–sex 08h–18h, sáb 08h–12h). */
export function horariosPadrao(empresaId: number): Omit<HorarioFuncionamento, "id">[] {
  const diasUteis = [1, 2, 3, 4, 5].map((diaSemana) => ({
    empresaId,
    diaSemana,
    abre: "08:00",
    fecha: "18:00",
  }));
  return [...diasUteis, { empresaId, diaSemana: 6, abre: "08:00", fecha: "12:00" }];
}

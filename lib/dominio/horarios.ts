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
    throw erros.inicioInvalido();
  }
  if (!Number.isFinite(servico.duracaoMin) || servico.duracaoMin <= 0) {
    throw erros.duracaoInvalida();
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

function instanteDoDia(base: Date, hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  // h pode ser 24 ("24:00" = meia-noite do dia seguinte); o Date normaliza.
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m).getTime();
}

/**
 * Janela [abre, fecha] de um dia. Se `fecha` <= `abre` (ex.: 22:00–02:00),
 * o fechamento cai no dia seguinte (turno que cruza a meia-noite).
 */
function janelaDoDia(base: Date, horario: HorarioFuncionamento): Intervalo {
  const abreMs = instanteDoDia(base, horario.abre);
  let fechaMs = instanteDoDia(base, horario.fecha);
  if (fechaMs <= abreMs) {
    fechaMs = instanteDoDia(
      new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1),
      horario.fecha,
    );
  }
  return { inicioMs: abreMs, fimMs: fechaMs };
}

/**
 * O intervalo precisa caber inteiro dentro do horário de funcionamento.
 * A comparação é em milissegundos (segundos contam: terminar 18:00:30 com
 * fechamento às 18:00 é fora do funcionamento). Turnos que cruzam a
 * meia-noite são aceitos: um agendamento às 00:30 pode pertencer à janela
 * que abriu às 22:00 do dia anterior.
 */
export function verificarFuncionamento(
  intervalo: Intervalo,
  horarios: HorarioFuncionamento[],
): void {
  const inicio = new Date(intervalo.inicioMs);
  const candidatos = [inicio, new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() - 1)];
  for (const base of candidatos) {
    const horario = horarios.find((h) => h.diaSemana === base.getDay());
    if (!horario) continue;
    const janela = janelaDoDia(base, horario);
    if (intervalo.inicioMs >= janela.inicioMs && intervalo.fimMs <= janela.fimMs) {
      return;
    }
  }
  throw erros.foraDoFuncionamento();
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
  if (agendamento.status === "concluido") {
    throw erros.jaConcluido();
  }
  const limiteMs = Date.parse(agendamento.inicio) - antecedenciaHoras * 3_600_000;
  if (agora.getTime() > limiteMs) {
    throw erros.cancelamentoTardio(antecedenciaHoras);
  }
}

/**
 * Conclusão só é permitida para agendamentos ativos cujo início já chegou
 * (não faz sentido concluir um atendimento que ainda não começou).
 */
export function verificarConclusao(
  agendamento: Pick<Agendamento, "inicio" | "status">,
  agora: Date,
): void {
  if (agendamento.status === "cancelado") {
    throw erros.jaCancelado();
  }
  if (agendamento.status === "concluido") {
    throw erros.jaConcluido();
  }
  if (agora.getTime() < Date.parse(agendamento.inicio)) {
    throw erros.conclusaoAntecipada();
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

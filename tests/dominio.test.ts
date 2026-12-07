import { describe, expect, it } from "vitest";
import { ErroDominio } from "@/lib/dominio/erros";
import {
  calcularIntervalo,
  intervalosSeSobrepoem,
  verificarCancelamento,
  verificarConclusao,
  verificarConflito,
  verificarFuncionamento,
} from "@/lib/dominio/horarios";
import { podeVerAgendamento, exigirPodeConcluir, exigirPodeCriarAgendamento } from "@/lib/dominio/autorizacao";
import type { Agendamento, HorarioFuncionamento, Servico, Usuario } from "@/lib/dominio/tipos";

// Testes unitários das regras puras de domínio.

const servico: Servico = { id: 1, empresaId: 1, nome: "Sessão", duracaoMin: 60, precoCentavos: 10000, ativo: true };

function agendamento(inicio: string, fim: string, status: Agendamento["status"] = "agendado", id = 1): Agendamento {
  return {
    id, empresaId: 1, profissionalId: 1, servicoId: 1, clienteId: 1,
    inicio, fim, status, criadoPor: 1, criadoEm: inicio,
  };
}

describe("intervalosSeSobrepoem", () => {
  it("detecta sobreposição parcial", () => {
    expect(intervalosSeSobrepoem({ inicioMs: 0, fimMs: 10 }, { inicioMs: 5, fimMs: 15 })).toBe(true);
  });
  it("encostar (fim == início) não é sobreposição", () => {
    expect(intervalosSeSobrepoem({ inicioMs: 0, fimMs: 10 }, { inicioMs: 10, fimMs: 20 })).toBe(false);
  });
  it("intervalos distantes não se sobrepõem", () => {
    expect(intervalosSeSobrepoem({ inicioMs: 0, fimMs: 10 }, { inicioMs: 20, fimMs: 30 })).toBe(false);
  });
  it("intervalo contido é sobreposição", () => {
    expect(intervalosSeSobrepoem({ inicioMs: 0, fimMs: 100 }, { inicioMs: 10, fimMs: 20 })).toBe(true);
  });
});

describe("calcularIntervalo", () => {
  const agora = new Date("2026-12-07T08:00:00");
  it("calcula o fim pela duração do serviço", () => {
    const intervalo = calcularIntervalo("2026-12-08T10:00:00", servico, agora);
    expect(new Date(intervalo.fimMs).getHours()).toBe(11);
  });
  it("rejeita início no passado", () => {
    expect(() => calcularIntervalo("2026-12-07T07:00:00", servico, agora)).toThrowError(ErroDominio);
  });
  it("rejeita data inválida com código próprio (não INICIO_NO_PASSADO)", () => {
    try {
      calcularIntervalo("não-é-data", servico, agora);
      expect.unreachable();
    } catch (e) {
      expect((e as ErroDominio).codigo).toBe("INICIO_INVALIDO");
    }
  });

  it("rejeita serviço com duração inválida", () => {
    expect(() =>
      calcularIntervalo("2026-12-08T10:00:00", { ...servico, duracaoMin: 0 }, agora),
    ).toThrowError(ErroDominio);
  });
});

describe("verificarConflito", () => {
  const existentes = [agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00")];
  it("lança 409 quando há sobreposição com agendamento ativo", () => {
    const novo = { inicioMs: Date.parse("2026-12-08T10:30:00"), fimMs: Date.parse("2026-12-08T11:30:00") };
    try {
      verificarConflito(novo, existentes);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ErroDominio);
      expect((e as ErroDominio).statusHttp).toBe(409);
    }
  });
  it("permite horário encostado (11h em ponto)", () => {
    const novo = { inicioMs: Date.parse("2026-12-08T11:00:00"), fimMs: Date.parse("2026-12-08T12:00:00") };
    expect(() => verificarConflito(novo, existentes)).not.toThrow();
  });
  it("ignora agendamentos cancelados", () => {
    const cancelado = [agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00", "cancelado")];
    const novo = { inicioMs: Date.parse("2026-12-08T10:00:00"), fimMs: Date.parse("2026-12-08T11:00:00") };
    expect(() => verificarConflito(novo, cancelado)).not.toThrow();
  });
  it("ignorarId permite revalidar o próprio agendamento", () => {
    const novo = { inicioMs: Date.parse("2026-12-08T10:00:00"), fimMs: Date.parse("2026-12-08T11:00:00") };
    expect(() => verificarConflito(novo, existentes, 1)).not.toThrow();
  });
});

describe("verificarFuncionamento", () => {
  // 2026-12-07 é segunda-feira; 2026-12-13 é domingo.
  const horarios: HorarioFuncionamento[] = [
    { id: 1, empresaId: 1, diaSemana: 1, abre: "08:00", fecha: "18:00" },
  ];
  it("aceita horário dentro da janela", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-07T09:00:00"), fimMs: Date.parse("2026-12-07T10:00:00") };
    expect(() => verificarFuncionamento(intervalo, horarios)).not.toThrow();
  });
  it("rejeita antes da abertura", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-07T07:00:00"), fimMs: Date.parse("2026-12-07T08:00:00") };
    expect(() => verificarFuncionamento(intervalo, horarios)).toThrowError(ErroDominio);
  });
  it("rejeita término depois do fechamento", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-07T17:30:00"), fimMs: Date.parse("2026-12-07T18:30:00") };
    expect(() => verificarFuncionamento(intervalo, horarios)).toThrowError(ErroDominio);
  });
  it("rejeita dia sem funcionamento (domingo)", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-13T09:00:00"), fimMs: Date.parse("2026-12-13T10:00:00") };
    expect(() => verificarFuncionamento(intervalo, horarios)).toThrowError(ErroDominio);
  });
  it("rejeita cruzamento de meia-noite", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-07T23:30:00"), fimMs: Date.parse("2026-12-08T00:30:00") };
    expect(() => verificarFuncionamento(intervalo, horarios)).toThrowError(ErroDominio);
  });

  it("segundos contam: terminar 18:00:30 com fechamento 18:00 é fora", () => {
    const intervalo = { inicioMs: Date.parse("2026-12-07T17:30:00"), fimMs: Date.parse("2026-12-07T18:00:30") };
    expect(() => verificarFuncionamento(intervalo, horarios)).toThrowError(ErroDominio);
    const exato = { inicioMs: Date.parse("2026-12-07T17:00:00"), fimMs: Date.parse("2026-12-07T18:00:00") };
    expect(() => verificarFuncionamento(exato, horarios)).not.toThrow();
  });

  it("turno que cruza a meia-noite (22h–02h) aceita noite e madrugada", () => {
    const noturno: HorarioFuncionamento[] = [
      { id: 1, empresaId: 1, diaSemana: 1, abre: "22:00", fecha: "02:00" },
    ];
    const noite = { inicioMs: Date.parse("2026-12-07T23:00:00"), fimMs: Date.parse("2026-12-07T23:30:00") };
    expect(() => verificarFuncionamento(noite, noturno)).not.toThrow();
    // 00:30 de terça pertence à janela que abriu segunda às 22:00.
    const madrugada = { inicioMs: Date.parse("2026-12-08T00:30:00"), fimMs: Date.parse("2026-12-08T01:00:00") };
    expect(() => verificarFuncionamento(madrugada, noturno)).not.toThrow();
    const depois = { inicioMs: Date.parse("2026-12-08T03:00:00"), fimMs: Date.parse("2026-12-08T03:30:00") };
    expect(() => verificarFuncionamento(depois, noturno)).toThrowError(ErroDominio);
  });
});

describe("verificarCancelamento", () => {
  const ag = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00");
  it("permite cancelar com antecedência suficiente", () => {
    expect(() => verificarCancelamento(ag, new Date("2026-12-08T07:00:00"))).not.toThrow();
  });
  it("rejeita cancelamento com menos de 2h de antecedência", () => {
    expect(() => verificarCancelamento(ag, new Date("2026-12-08T09:00:00"))).toThrowError(ErroDominio);
  });
  it("rejeita cancelar o que já foi cancelado", () => {
    const cancelado = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00", "cancelado");
    expect(() => verificarCancelamento(cancelado, new Date("2026-12-07T08:00:00"))).toThrowError(ErroDominio);
  });

  it("cancelar concluído retorna JA_CONCLUIDO (não JA_CANCELADO)", () => {
    const concluido = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00", "concluido");
    try {
      verificarCancelamento(concluido, new Date("2026-12-07T08:00:00"));
      expect.unreachable();
    } catch (e) {
      expect((e as ErroDominio).codigo).toBe("JA_CONCLUIDO");
      expect((e as ErroDominio).statusHttp).toBe(409);
    }
  });

  it("exatamente no limite de 2h ainda pode cancelar", () => {
    expect(() => verificarCancelamento(ag, new Date("2026-12-08T08:00:00"))).not.toThrow();
  });
});

describe("verificarConclusao", () => {
  const ag = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00");

  it("permite concluir a partir do início", () => {
    expect(() => verificarConclusao(ag, new Date("2026-12-08T10:00:00"))).not.toThrow();
    expect(() => verificarConclusao(ag, new Date("2026-12-08T12:00:00"))).not.toThrow();
  });

  it("rejeita concluir antes do início (422)", () => {
    try {
      verificarConclusao(ag, new Date("2026-12-08T09:59:00"));
      expect.unreachable();
    } catch (e) {
      expect((e as ErroDominio).codigo).toBe("CONCLUSAO_ANTECIPADA");
      expect((e as ErroDominio).statusHttp).toBe(422);
    }
  });

  it("rejeita concluir cancelado/concluído (409)", () => {
    const cancelado = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00", "cancelado");
    const concluido = agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00", "concluido");
    expect(() => verificarConclusao(cancelado, new Date("2026-12-08T12:00:00"))).toThrowError(ErroDominio);
    expect(() => verificarConclusao(concluido, new Date("2026-12-08T12:00:00"))).toThrowError(ErroDominio);
  });
});

describe("autorização (RBAC + multi-tenant)", () => {
  const admin: Usuario = { id: 1, empresaId: 1, nome: "Admin", email: "a@a.teste", papel: "admin", profissionalId: null, clienteId: null };
  const profissional: Usuario = { id: 2, empresaId: 1, nome: "Pro", email: "p@p.teste", papel: "profissional", profissionalId: 7, clienteId: null };
  const cliente: Usuario = { id: 3, empresaId: 1, nome: "Cli", email: "c@c.teste", papel: "cliente", profissionalId: null, clienteId: 9 };
  const ag = { ...agendamento("2026-12-08T10:00:00", "2026-12-08T11:00:00"), profissionalId: 7, clienteId: 9 };

  it("admin vê qualquer agendamento da empresa", () => {
    expect(podeVerAgendamento(admin, ag)).toBe(true);
  });
  it("profissional vê a própria agenda, não a de outro", () => {
    expect(podeVerAgendamento(profissional, ag)).toBe(true);
    expect(podeVerAgendamento(profissional, { ...ag, profissionalId: 8 })).toBe(false);
  });
  it("cliente vê apenas os próprios agendamentos", () => {
    expect(podeVerAgendamento(cliente, ag)).toBe(true);
    expect(podeVerAgendamento(cliente, { ...ag, clienteId: 10 })).toBe(false);
  });
  it("ninguém vê agendamento de outra empresa", () => {
    expect(podeVerAgendamento(admin, { ...ag, empresaId: 2 })).toBe(false);
  });
  it("concluir é da equipe: admin e profissional dono sim, cliente não", () => {
    expect(() => exigirPodeConcluir(admin, ag)).not.toThrow();
    expect(() => exigirPodeConcluir(profissional, ag)).not.toThrow();
    expect(() => exigirPodeConcluir(profissional, { ...ag, profissionalId: 8 })).toThrowError(ErroDominio);
    expect(() => exigirPodeConcluir(cliente, ag)).toThrowError(ErroDominio);
    try {
      exigirPodeConcluir(admin, { ...ag, empresaId: 2 });
      expect.unreachable();
    } catch (e) {
      expect((e as ErroDominio).statusHttp).toBe(404);
    }
  });

  it("cliente só agenda para si; profissional não agenda", () => {
    expect(() => exigirPodeCriarAgendamento(cliente, 9)).not.toThrow();
    expect(() => exigirPodeCriarAgendamento(cliente, 10)).toThrowError(ErroDominio);
    expect(() => exigirPodeCriarAgendamento(profissional, 9)).toThrowError(ErroDominio);
    expect(() => exigirPodeCriarAgendamento(admin, 10)).not.toThrow();
  });
});

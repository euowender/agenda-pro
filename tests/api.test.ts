import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Banco temporário isolado para a suíte (definido antes dos imports do app).
const arquivoDb = path.join(os.tmpdir(), `agenda-pro-teste-${process.pid}.db`);
process.env.DATABASE_PATH = arquivoDb;

import { POST as registro } from "@/app/api/auth/registro/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as criarUsuario } from "@/app/api/usuarios/route";
import { GET as listarProfissionais, POST as criarProfissional } from "@/app/api/profissionais/route";
import { POST as criarServico } from "@/app/api/servicos/route";
import { POST as criarCliente } from "@/app/api/clientes/route";
import { GET as listarAgendamentos, POST as criarAgendamento } from "@/app/api/agendamentos/route";
import { POST as cancelarAgendamento } from "@/app/api/agendamentos/[id]/cancelar/route";
import { POST as processarNotificacoes } from "@/app/api/notificacoes/route";
import { fecharDb } from "@/lib/repositorios/db";
import { listarNotificacoes } from "@/lib/repositorios/repositorios";

// Testes de integração: chamam os handlers das rotas com Request reais,
// exercitando auth (cookie), RBAC, multi-tenant, conflito e fila.

function requisicao(url: string, metodo: string, corpo?: unknown, cookie?: string): Request {
  return new Request(url, {
    method: metodo,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  });
}

function cookieDaResposta(res: Response): string {
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

/** Próxima segunda-feira às 10:00 (horário local), sempre no futuro. */
function proximaSegunda10h(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
}

let cookieAdmin = "";
let cookieCliente = "";
let cookieProfissional = "";
let profissionalId = 0;
let servicoId = 0;
let clienteId = 0;
let agendamentoId = 0;

beforeAll(async () => {
  const res = await registro(
    requisicao("http://teste/api/auth/registro", "POST", {
      empresaNome: "Clínica Teste",
      nome: "Admin Teste",
      email: "admin@clinica.teste",
      senha: "senha-segura-123",
    }),
  );
  expect(res.status).toBe(201);
  cookieAdmin = cookieDaResposta(res);
});

afterAll(() => {
  fecharDb();
  for (const sufixo of ["", "-wal", "-shm"]) {
    fs.rmSync(arquivoDb + sufixo, { force: true });
  }
});

describe("autenticação", () => {
  it("rejeita acesso sem login (401)", async () => {
    const res = await listarProfissionais(requisicao("http://teste/api/profissionais", "GET"));
    expect(res.status).toBe(401);
  });

  it("rejeita login com senha errada (401)", async () => {
    const res = await login(
      requisicao("http://teste/api/auth/login", "POST", { email: "admin@clinica.teste", senha: "errada-123" }),
    );
    expect(res.status).toBe(401);
  });

  it("login correto devolve cookie de sessão", async () => {
    const res = await login(
      requisicao("http://teste/api/auth/login", "POST", { email: "admin@clinica.teste", senha: "senha-segura-123" }),
    );
    expect(res.status).toBe(200);
    expect(cookieDaResposta(res)).toContain("agenda_sessao=");
  });

  it("rejeita registro com e-mail duplicado (409)", async () => {
    const res = await registro(
      requisicao("http://teste/api/auth/registro", "POST", {
        empresaNome: "Outra",
        nome: "Outra Pessoa",
        email: "admin@clinica.teste",
        senha: "senha-segura-123",
      }),
    );
    expect(res.status).toBe(409);
  });

  it("rejeita dados inválidos (400)", async () => {
    const res = await login(requisicao("http://teste/api/auth/login", "POST", { email: "não-é-email" }));
    expect(res.status).toBe(400);
  });
});

describe("cadastros e RBAC", () => {
  it("admin cria profissional, serviço e cliente", async () => {
    const rp = await criarProfissional(
      requisicao("http://teste/api/profissionais", "POST", { nome: "Ana Ribeiro", especialidade: "Fisio" }, cookieAdmin),
    );
    expect(rp.status).toBe(201);
    profissionalId = (await rp.json()).profissional.id;

    const rs = await criarServico(
      requisicao("http://teste/api/servicos", "POST", { nome: "Sessão", duracaoMin: 60, precoCentavos: 12000 }, cookieAdmin),
    );
    expect(rs.status).toBe(201);
    servicoId = (await rs.json()).servico.id;

    const rc = await criarCliente(
      requisicao("http://teste/api/clientes", "POST", { nome: "Marina Souza", email: "marina@exemplo.teste", telefone: "11999990001" }, cookieAdmin),
    );
    expect(rc.status).toBe(201);
    clienteId = (await rc.json()).cliente.id;
  });

  it("admin cria usuários cliente e profissional, que conseguem logar", async () => {
    const rc = await criarUsuario(
      requisicao("http://teste/api/usuarios", "POST", {
        nome: "Marina Souza", email: "marina@exemplo.teste", senha: "senha-cliente-123",
        papel: "cliente", clienteId,
      }, cookieAdmin),
    );
    expect(rc.status).toBe(201);

    const rp = await criarUsuario(
      requisicao("http://teste/api/usuarios", "POST", {
        nome: "Ana Ribeiro", email: "ana@clinica.teste", senha: "senha-pro-123",
        papel: "profissional", profissionalId,
      }, cookieAdmin),
    );
    expect(rp.status).toBe(201);

    const loginCliente = await login(
      requisicao("http://teste/api/auth/login", "POST", { email: "marina@exemplo.teste", senha: "senha-cliente-123" }),
    );
    cookieCliente = cookieDaResposta(loginCliente);
    const loginPro = await login(
      requisicao("http://teste/api/auth/login", "POST", { email: "ana@clinica.teste", senha: "senha-pro-123" }),
    );
    cookieProfissional = cookieDaResposta(loginPro);
    expect(cookieCliente).toContain("agenda_sessao=");
    expect(cookieProfissional).toContain("agenda_sessao=");
  });

  it("cliente não pode criar profissional (403)", async () => {
    const res = await criarProfissional(
      requisicao("http://teste/api/profissionais", "POST", { nome: "Invasor" }, cookieCliente),
    );
    expect(res.status).toBe(403);
  });

  it("profissional não pode criar serviço (403)", async () => {
    const res = await criarServico(
      requisicao("http://teste/api/servicos", "POST", { nome: "X", duracaoMin: 30 }, cookieProfissional),
    );
    expect(res.status).toBe(403);
  });
});

describe("agendamentos", () => {
  it("admin agenda com sucesso (201) e enfileira notificação", async () => {
    const res = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: proximaSegunda10h(),
      }, cookieAdmin),
    );
    expect(res.status).toBe(201);
    const dados = await res.json();
    agendamentoId = dados.agendamento.id;
    expect(dados.agendamento.status).toBe("agendado");

    const notificacoes = listarNotificacoes(dados.agendamento.empresaId);
    expect(notificacoes.some((n) => n.tipo === "agendamento_criado" && n.status === "pendente")).toBe(true);
  });

  it("conflito de horário retorna 409", async () => {
    const inicio = new Date(proximaSegunda10h());
    inicio.setMinutes(30);
    const res = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: inicio.toISOString(),
      }, cookieAdmin),
    );
    expect(res.status).toBe(409);
    const dados = await res.json();
    expect(dados.codigo).toBe("CONFLITO_HORARIO");
  });

  it("horário encostado (11h) é aceito", async () => {
    const inicio = new Date(proximaSegunda10h());
    inicio.setHours(11, 0, 0, 0);
    const res = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: inicio.toISOString(),
      }, cookieAdmin),
    );
    expect(res.status).toBe(201);
  });

  it("fora do funcionamento retorna 422 (domingo)", async () => {
    const domingo = new Date();
    domingo.setDate(domingo.getDate() + 1);
    while (domingo.getDay() !== 0) domingo.setDate(domingo.getDate() + 1);
    domingo.setHours(10, 0, 0, 0);
    const res = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: domingo.toISOString(),
      }, cookieAdmin),
    );
    expect(res.status).toBe(422);
  });

  it("cliente agenda para si, mas não para outro cliente (403)", async () => {
    const inicio = new Date(proximaSegunda10h());
    inicio.setHours(14, 0, 0, 0);
    const ok = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: inicio.toISOString(),
      }, cookieCliente),
    );
    expect(ok.status).toBe(201);

    const proibido = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId: clienteId + 999, inicio: inicio.toISOString(),
      }, cookieCliente),
    );
    expect(proibido.status).toBe(403);
  });

  it("profissional não cria agendamento (403)", async () => {
    const res = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: proximaSegunda10h(),
      }, cookieProfissional),
    );
    expect(res.status).toBe(403);
  });

  it("listagem respeita o papel: cliente vê só os próprios", async () => {
    const res = await listarAgendamentos(requisicao("http://teste/api/agendamentos", "GET", undefined, cookieCliente));
    expect(res.status).toBe(200);
    const dados = await res.json();
    expect(dados.agendamentos.length).toBeGreaterThan(0);
    expect(dados.agendamentos.every((a: { clienteId: number }) => a.clienteId === clienteId)).toBe(true);
  });

  it("cancelamento funciona e libera o horário", async () => {
    const res = await cancelarAgendamento(
      requisicao(`http://teste/api/agendamentos/${agendamentoId}/cancelar`, "POST", undefined, cookieAdmin),
      { params: Promise.resolve({ id: String(agendamentoId) }) },
    );
    expect(res.status).toBe(200);
    expect((await res.json()).agendamento.status).toBe("cancelado");

    const deNovo = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: proximaSegunda10h(),
      }, cookieAdmin),
    );
    expect(deNovo.status).toBe(201);
  });

  it("cancelar de novo retorna 409", async () => {
    const res = await cancelarAgendamento(
      requisicao(`http://teste/api/agendamentos/${agendamentoId}/cancelar`, "POST", undefined, cookieAdmin),
      { params: Promise.resolve({ id: String(agendamentoId) }) },
    );
    expect(res.status).toBe(409);
  });
});

describe("multi-tenant", () => {
  it("empresa B não enxerga nem usa recursos da empresa A", async () => {
    const resB = await registro(
      requisicao("http://teste/api/auth/registro", "POST", {
        empresaNome: "Empresa B",
        nome: "Admin B",
        email: "admin@empresab.teste",
        senha: "senha-segura-456",
      }),
    );
    const cookieB = cookieDaResposta(resB);

    const lista = await listarProfissionais(requisicao("http://teste/api/profissionais", "GET", undefined, cookieB));
    expect((await lista.json()).profissionais).toHaveLength(0);

    const tentativa = await criarAgendamento(
      requisicao("http://teste/api/agendamentos", "POST", {
        profissionalId, servicoId, clienteId, inicio: proximaSegunda10h(),
      }, cookieB),
    );
    expect(tentativa.status).toBe(404);
  });
});

describe("fila de notificações", () => {
  it("processador envia pendentes e reagenda falhas", async () => {
    const res = await processarNotificacoes(
      requisicao("http://teste/api/notificacoes", "POST", undefined, cookieAdmin),
    );
    expect(res.status).toBe(200);
    const dados = await res.json();
    expect(dados.resultado.processadas).toBeGreaterThan(0);
    expect(dados.resultado.enviadas).toBeGreaterThan(0);
  });

  it("cliente não processa a fila (403)", async () => {
    const res = await processarNotificacoes(
      requisicao("http://teste/api/notificacoes", "POST", undefined, cookieCliente),
    );
    expect(res.status).toBe(403);
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const arquivoDb = path.join(os.tmpdir(), `agenda-pro-fila-${process.pid}.db`);
process.env.DATABASE_PATH = arquivoDb;

import { fecharDb } from "@/lib/repositorios/db";
import { criarEmpresa, enfileirarNotificacao, listarNotificacoes } from "@/lib/repositorios/repositorios";
import { MAX_TENTATIVAS, processarFila } from "@/lib/notificacoes/processador";
import { gerarHashSenha, verificarSenha } from "@/lib/auth/senhas";

// Testes da fila de notificações (retry/backoff) e do hash de senha.

let empresaId = 0;

beforeAll(() => {
  empresaId = criarEmpresa("Empresa Fila", "empresa-fila").id;
});

afterAll(() => {
  fecharDb();
  for (const sufixo of ["", "-wal", "-shm"]) fs.rmSync(arquivoDb + sufixo, { force: true });
});

describe("processador da fila", () => {
  it("envia notificação válida e marca como enviada", async () => {
    enfileirarNotificacao(empresaId, "teste", "ok@exemplo.teste", { msg: "oi" });
    const resultado = await processarFila(new Date());
    expect(resultado.enviadas).toBe(1);
    const [n] = listarNotificacoes(empresaId);
    expect(n.status).toBe("enviada");
    expect(n.tentativas).toBe(1);
    expect(n.enviadaEm).not.toBeNull();
  });

  it("falha reagenda com backoff e depois vira falha definitiva", async () => {
    enfileirarNotificacao(empresaId, "teste", "x@falha.teste", { msg: "oi" });
    const agora = new Date();

    let resultado = await processarFila(agora);
    expect(resultado.reagendadas).toBe(1);
    let [n] = listarNotificacoes(empresaId).filter((x) => x.destino === "x@falha.teste");
    expect(n.status).toBe("pendente");
    expect(n.tentativas).toBe(1);
    expect(Date.parse(n.proximaTentativa)).toBeGreaterThan(agora.getTime());

    // Avança o relógio além do backoff até esgotar as tentativas.
    let relogio = agora.getTime();
    for (let i = 0; i < MAX_TENTATIVAS; i++) {
      relogio += 60 * 60_000;
      resultado = await processarFila(new Date(relogio));
    }
    [n] = listarNotificacoes(empresaId).filter((x) => x.destino === "x@falha.teste");
    expect(n.status).toBe("falha");
    expect(n.tentativas).toBe(MAX_TENTATIVAS);
  });

  it("não processa notificações futuras", async () => {
    enfileirarNotificacao(empresaId, "teste", "y@falha.teste", {});
    await processarFila(new Date()); // falha 1x, reagenda para o futuro
    const resultado = await processarFila(new Date()); // ainda não venceu
    expect(resultado.processadas).toBe(0);
  });
});

describe("hash de senha (scrypt)", () => {
  it("verifica a senha correta e rejeita a errada", () => {
    const hash = gerarHashSenha("minha-senha-123");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verificarSenha("minha-senha-123", hash)).toBe(true);
    expect(verificarSenha("outra-senha", hash)).toBe(false);
  });

  it("hashes da mesma senha são diferentes (salt aleatório)", () => {
    expect(gerarHashSenha("abc-123456")).not.toBe(gerarHashSenha("abc-123456"));
  });

  it("rejeita hash malformado", () => {
    expect(verificarSenha("x", "lixo")).toBe(false);
  });
});

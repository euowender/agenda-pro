import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const arquivoDb = path.join(os.tmpdir(), `agenda-pro-fila-${process.pid}.db`);
process.env.DATABASE_PATH = arquivoDb;

import { fecharDb } from "@/lib/repositorios/db";
import { criarEmpresa, enfileirarNotificacao, listarNotificacoes } from "@/lib/repositorios/repositorios";
import type { Notificacao } from "@/lib/dominio/tipos";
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
    const resultado = await processarFila(empresaId, new Date());
    expect(resultado.enviadas).toBe(1);
    const [n] = listarNotificacoes(empresaId);
    expect(n.status).toBe("enviada");
    expect(n.tentativas).toBe(1);
    expect(n.enviadaEm).not.toBeNull();
  });

  it("falha reagenda com backoff e depois vira falha definitiva", async () => {
    enfileirarNotificacao(empresaId, "teste", "x@falha.teste", { msg: "oi" });
    const agora = new Date();

    let resultado = await processarFila(empresaId, agora);
    expect(resultado.reagendadas).toBe(1);
    let [n] = listarNotificacoes(empresaId).filter((x) => x.destino === "x@falha.teste");
    expect(n.status).toBe("pendente");
    expect(n.tentativas).toBe(1);
    expect(Date.parse(n.proximaTentativa)).toBeGreaterThan(agora.getTime());

    // Avança o relógio além do backoff até esgotar as tentativas.
    let relogio = agora.getTime();
    for (let i = 0; i < MAX_TENTATIVAS; i++) {
      relogio += 60 * 60_000;
      resultado = await processarFila(empresaId, new Date(relogio));
    }
    [n] = listarNotificacoes(empresaId).filter((x) => x.destino === "x@falha.teste");
    expect(n.status).toBe("falha");
    expect(n.tentativas).toBe(MAX_TENTATIVAS);
  });

  it("não processa notificações futuras", async () => {
    enfileirarNotificacao(empresaId, "teste", "y@falha.teste", {});
    await processarFila(empresaId, new Date()); // falha 1x, reagenda para o futuro
    const resultado = await processarFila(empresaId, new Date()); // ainda não venceu
    expect(resultado.processadas).toBe(0);
  });

  it("não processa notificações de outra empresa (escopo multi-tenant)", async () => {
    const outra = criarEmpresa("Outra Empresa", "outra-empresa-fila").id;
    enfileirarNotificacao(outra, "teste", "z@exemplo.teste", {});

    const resultado = await processarFila(empresaId, new Date());
    expect(resultado.enviadas).toBe(0);

    const [n] = listarNotificacoes(outra);
    expect(n.status).toBe("pendente");

    const resultadoOutra = await processarFila(outra, new Date());
    expect(resultadoOutra.enviadas).toBe(1);
  });

  it("processamentos simultâneos não enviam duplicado (reivindicação)", async () => {
    enfileirarNotificacao(empresaId, "teste", "concorrente@exemplo.teste", {});
    let envios = 0;
    const enviadorLento = async (_n: Notificacao) => {
      envios += 1;
      await new Promise((r) => setTimeout(r, 50));
    };

    const [r1, r2] = await Promise.all([
      processarFila(empresaId, new Date(), enviadorLento),
      processarFila(empresaId, new Date(), enviadorLento),
    ]);

    expect(envios).toBe(1);
    expect(r1.enviadas + r2.enviadas).toBe(1);
    // Só um dos processamentos reivindica/processa; o outro nem a enxerga
    // como pendente (o lease empurra a próxima tentativa) ou a ignora.
    expect(r1.processadas + r2.processadas).toBe(1);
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
    expect(verificarSenha("x", "scrypt::")).toBe(false);
    expect(verificarSenha("x", "scrypt:zz:yy")).toBe(false);
    expect(verificarSenha("x", "scrypt:00:00")).toBe(false);
  });
});

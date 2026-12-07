import { ZodError } from "zod";
import { ErroDominio } from "@/lib/dominio/erros";

// Helpers compartilhados das rotas: JSON de erro padronizado e leitura de corpo.

export function respostaErro(erro: unknown): Response {
  if (erro instanceof ErroDominio) {
    return Response.json(
      { erro: erro.message, codigo: erro.codigo },
      { status: erro.statusHttp },
    );
  }
  if (erro instanceof ZodError) {
    return Response.json(
      { erro: "Dados inválidos.", codigo: "VALIDACAO", detalhes: erro.issues.map((i) => i.message) },
      { status: 400 },
    );
  }
  console.error("[agenda-pro] erro inesperado", erro);
  return Response.json({ erro: "Erro interno.", codigo: "INTERNO" }, { status: 500 });
}

export async function lerJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

export function json(dados: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(dados, { status, headers });
}

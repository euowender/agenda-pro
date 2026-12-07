import { json, respostaErro } from "@/lib/api-helpers";
import { encerrarSessao } from "@/lib/auth/sessoes";

// POST /api/auth/logout
export async function POST(req: Request) {
  try {
    return json({ ok: true }, 200, { "Set-Cookie": encerrarSessao(req) });
  } catch (erro) {
    return respostaErro(erro);
  }
}

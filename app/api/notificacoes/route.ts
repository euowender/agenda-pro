import { json, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { processarFila } from "@/lib/notificacoes/processador";
import { listarNotificacoes } from "@/lib/repositorios/repositorios";

// GET /api/notificacoes (admin) · POST /api/notificacoes/processar (admin)
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    return json({ notificacoes: listarNotificacoes(usuario.empresaId) });
  } catch (erro) {
    return respostaErro(erro);
  }
}

export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const resultado = await processarFila();
    return json({ resultado });
  } catch (erro) {
    return respostaErro(erro);
  }
}

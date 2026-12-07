import { json, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { cancelar } from "@/lib/servicos/agendamentos";
import { idParamSchema } from "@/lib/validacao";

// POST /api/agendamentos/:id/cancelar
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = exigirUsuario(req);
    const { id } = await params;
    const agendamento = cancelar(usuario, idParamSchema.parse(id));
    return json({ agendamento });
  } catch (erro) {
    return respostaErro(erro);
  }
}

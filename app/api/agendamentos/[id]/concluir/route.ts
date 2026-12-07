import { json, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { concluir } from "@/lib/servicos/agendamentos";
import { idParamSchema } from "@/lib/validacao";

// POST /api/agendamentos/:id/concluir — admin ou o profissional da agenda,
// a partir do horário de início.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = exigirUsuario(req);
    const { id } = await params;
    const agendamento = concluir(usuario, idParamSchema.parse(id));
    return json({ agendamento });
  } catch (erro) {
    return respostaErro(erro);
  }
}

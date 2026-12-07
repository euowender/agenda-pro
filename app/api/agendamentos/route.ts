import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import type { Usuario } from "@/lib/dominio/tipos";
import { listarAgendamentos } from "@/lib/repositorios/repositorios";
import { agendar } from "@/lib/servicos/agendamentos";
import { agendamentoSchema, agendamentosQuerySchema } from "@/lib/validacao";

// GET /api/agendamentos?profissionalId=&clienteId=&de=&ate=
// POST /api/agendamentos — cria com validação de conflito/funcionamento.
function escopoDoUsuario(usuario: Usuario) {
  if (usuario.papel === "profissional") {
    return { profissionalId: usuario.profissionalId ?? -1 };
  }
  if (usuario.papel === "cliente") {
    return { clienteId: usuario.clienteId ?? -1 };
  }
  return undefined;
}

export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    const url = new URL(req.url);
    const query = agendamentosQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const { itens, total } = listarAgendamentos(usuario.empresaId, {
      ...query,
      escopo: escopoDoUsuario(usuario),
    });
    return json({
      agendamentos: itens,
      total,
      limite: query.limite,
      offset: query.offset,
    });
  } catch (erro) {
    return respostaErro(erro);
  }
}

export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    const dados = agendamentoSchema.parse(await lerJson(req));
    const agendamento = agendar(usuario, dados);
    return json({ agendamento }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}

import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { podeVerAgendamento } from "@/lib/dominio/autorizacao";
import { listarAgendamentos } from "@/lib/repositorios/repositorios";
import { agendar } from "@/lib/servicos/agendamentos";
import { agendamentoSchema } from "@/lib/validacao";

// GET /api/agendamentos?profissionalId=&clienteId=&de=&ate=
// POST /api/agendamentos — cria com validação de conflito/funcionamento.
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    const url = new URL(req.url);
    const num = (chave: string) => {
      const v = url.searchParams.get(chave);
      return v ? Number(v) : undefined;
    };
    const todos = listarAgendamentos(usuario.empresaId, {
      profissionalId: num("profissionalId"),
      clienteId: num("clienteId"),
      de: url.searchParams.get("de") ?? undefined,
      ate: url.searchParams.get("ate") ?? undefined,
    });
    return json({ agendamentos: todos.filter((a) => podeVerAgendamento(usuario, a)) });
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

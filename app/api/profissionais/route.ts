import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { criarProfissional, listarProfissionais } from "@/lib/repositorios/repositorios";
import { profissionalSchema } from "@/lib/validacao";

// GET /api/profissionais · POST /api/profissionais (admin)
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    return json({ profissionais: listarProfissionais(usuario.empresaId) });
  } catch (erro) {
    return respostaErro(erro);
  }
}

export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const dados = profissionalSchema.parse(await lerJson(req));
    const profissional = criarProfissional(usuario.empresaId, dados.nome, dados.especialidade);
    return json({ profissional }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}

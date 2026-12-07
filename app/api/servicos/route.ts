import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { criarServico, listarServicos } from "@/lib/repositorios/repositorios";
import { servicoSchema } from "@/lib/validacao";

// GET /api/servicos · POST /api/servicos (admin)
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    return json({ servicos: listarServicos(usuario.empresaId) });
  } catch (erro) {
    return respostaErro(erro);
  }
}

export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const dados = servicoSchema.parse(await lerJson(req));
    const servico = criarServico(usuario.empresaId, dados.nome, dados.duracaoMin, dados.precoCentavos);
    return json({ servico }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}

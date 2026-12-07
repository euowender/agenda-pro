import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { gerarHashSenha } from "@/lib/auth/senhas";
import { exigirUsuario } from "@/lib/auth/sessoes";
import { exigirAdmin } from "@/lib/dominio/autorizacao";
import { erros } from "@/lib/dominio/erros";
import { buscarUsuarioPorEmail, criarUsuario } from "@/lib/repositorios/repositorios";
import { usuarioSchema } from "@/lib/validacao";

// POST /api/usuarios — admin cria usuários (profissional/cliente/admin) na empresa.
export async function POST(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    exigirAdmin(usuario);
    const dados = usuarioSchema.parse(await lerJson(req));
    if (buscarUsuarioPorEmail(dados.email)) throw erros.emailEmUso();
    const novo = criarUsuario({
      empresaId: usuario.empresaId,
      nome: dados.nome,
      email: dados.email,
      senhaHash: gerarHashSenha(dados.senha),
      papel: dados.papel,
      profissionalId: dados.profissionalId,
      clienteId: dados.clienteId,
    });
    return json({ usuario: novo }, 201);
  } catch (erro) {
    return respostaErro(erro);
  }
}

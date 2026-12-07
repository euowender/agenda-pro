import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { verificarSenha } from "@/lib/auth/senhas";
import { iniciarSessao } from "@/lib/auth/sessoes";
import { erros } from "@/lib/dominio/erros";
import { buscarUsuarioPorEmail } from "@/lib/repositorios/repositorios";
import { loginSchema } from "@/lib/validacao";

// POST /api/auth/login
export async function POST(req: Request) {
  try {
    const dados = loginSchema.parse(await lerJson(req));
    const usuario = buscarUsuarioPorEmail(dados.email);
    if (!usuario || !verificarSenha(dados.senha, usuario.senhaHash)) {
      throw erros.credenciaisInvalidas();
    }
    return json(
      { usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel } },
      200,
      { "Set-Cookie": iniciarSessao(usuario.id) },
    );
  } catch (erro) {
    return respostaErro(erro);
  }
}

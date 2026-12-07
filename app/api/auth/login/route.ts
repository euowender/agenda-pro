import { json, lerJson, respostaErro } from "@/lib/api-helpers";
import { gerarHashSenha, verificarSenha } from "@/lib/auth/senhas";
import { iniciarSessao } from "@/lib/auth/sessoes";
import { erros } from "@/lib/dominio/erros";
import { buscarUsuarioPorEmail } from "@/lib/repositorios/repositorios";
import { loginSchema } from "@/lib/validacao";

// Hash descartável para equalizar o tempo de resposta quando o e-mail não
// existe (sem isso, "e-mail inexistente" responderia mais rápido que
// "senha errada", permitindo enumerar contas pelo relógio).
let hashDummy: string | null = null;

// POST /api/auth/login
export async function POST(req: Request) {
  try {
    const dados = loginSchema.parse(await lerJson(req));
    const usuario = buscarUsuarioPorEmail(dados.email);
    if (!usuario) {
      hashDummy ??= gerarHashSenha("senha-dummy-para-equalizar-tempo");
      verificarSenha(dados.senha, hashDummy);
      throw erros.credenciaisInvalidas();
    }
    if (!verificarSenha(dados.senha, usuario.senhaHash)) {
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

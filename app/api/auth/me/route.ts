import { json, respostaErro } from "@/lib/api-helpers";
import { exigirUsuario } from "@/lib/auth/sessoes";

// GET /api/auth/me — usuário da sessão atual (a UI usa para adaptar telas
// ao papel sem adivinhar permissões).
export async function GET(req: Request) {
  try {
    const usuario = exigirUsuario(req);
    return json({
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        papel: usuario.papel,
        empresaId: usuario.empresaId,
        profissionalId: usuario.profissionalId,
        clienteId: usuario.clienteId,
      },
    });
  } catch (erro) {
    return respostaErro(erro);
  }
}

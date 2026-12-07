import { erros } from "@/lib/dominio/erros";
import type { Usuario } from "@/lib/dominio/tipos";
import { apagarSessao, buscarSessao, buscarUsuarioPorId, criarSessao } from "@/lib/repositorios/repositorios";
import { NOME_COOKIE_SESSAO, expiracaoSessao, gerarTokenSessao, hashToken } from "./senhas";

// Resolução do usuário autenticado a partir do cookie de sessão.
// As rotas leem o cookie do header da requisição (facilita testes de
// integração sem depender de next/headers).

function lerCookie(req: Request, nome: string): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const parte of header.split(";")) {
    const [chave, ...resto] = parte.trim().split("=");
    if (chave === nome) {
      try {
        return decodeURIComponent(resto.join("="));
      } catch {
        return null; // cookie malformado = sem sessão, não erro 500
      }
    }
  }
  return null;
}

function atributosCookie(): string {
  // Em produção (HTTPS), o cookie de sessão exige Secure.
  return process.env.NODE_ENV === "production" ? "; Secure" : "";
}

export function usuarioDaRequisicao(req: Request): Usuario | null {
  const token = lerCookie(req, NOME_COOKIE_SESSAO);
  if (!token) return null;
  const sessao = buscarSessao(hashToken(token));
  if (!sessao) return null;
  if (Date.parse(sessao.expiraEm) <= Date.now()) {
    apagarSessao(hashToken(token));
    return null;
  }
  return buscarUsuarioPorId(sessao.usuarioId);
}

export function exigirUsuario(req: Request): Usuario {
  const usuario = usuarioDaRequisicao(req);
  if (!usuario) throw erros.naoAutenticado();
  return usuario;
}

/** Cria a sessão e devolve o valor do header Set-Cookie. */
export function iniciarSessao(usuarioId: number): string {
  const token = gerarTokenSessao();
  criarSessao(hashToken(token), usuarioId, expiracaoSessao());
  const maxAge = 7 * 24 * 3600;
  return `${NOME_COOKIE_SESSAO}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${atributosCookie()}`;
}

export function encerrarSessao(req: Request): string {
  const token = lerCookie(req, NOME_COOKIE_SESSAO);
  if (token) apagarSessao(hashToken(token));
  return `${NOME_COOKIE_SESSAO}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${atributosCookie()}`;
}

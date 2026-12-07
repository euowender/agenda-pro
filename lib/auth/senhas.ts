import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

// Hash de senha com scrypt (nativo do Node) e sessões opacas.
// Formato do hash: scrypt:<saltHex>:<hashHex>

const TAMANHO_HASH = 64;

export function gerarHashSenha(senha: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(senha, salt, TAMANHO_HASH);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verificarSenha(senha: string, hashSalvo: string): boolean {
  const partes = hashSalvo.split(":");
  if (partes.length !== 3 || partes[0] !== "scrypt") return false;
  const salt = Buffer.from(partes[1], "hex");
  const esperado = Buffer.from(partes[2], "hex");
  // Hash malformado (salt/hash curtos ou hex inválido) nunca autentica —
  // e nunca lança exceção (scrypt com keylen 0 lançaria).
  if (salt.length < 16 || esperado.length !== TAMANHO_HASH) return false;
  try {
    const calculado = scryptSync(senha, salt, esperado.length);
    return timingSafeEqual(esperado, calculado);
  } catch {
    return false;
  }
}

/** Token de sessão aleatório (valor que vai no cookie). */
export function gerarTokenSessao(): string {
  return randomBytes(32).toString("hex");
}

/** No banco guardamos apenas o SHA-256 do token, nunca o token em si. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const NOME_COOKIE_SESSAO = "agenda_sessao";
export const DURACAO_SESSAO_DIAS = 7;

export function expiracaoSessao(): string {
  return new Date(Date.now() + DURACAO_SESSAO_DIAS * 24 * 3_600_000).toISOString();
}

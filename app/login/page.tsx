"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Login() {
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [empresaNome, setEmpresaNome] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const rota = modo === "criar" ? "/api/auth/registro" : "/api/auth/login";
      const corpo = modo === "criar" ? { empresaNome, nome, email, senha } : { email, senha };
      const res = await fetch(rota, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(dados.erro ?? "Não foi possível continuar.");
        return;
      }
      router.push("/painel");
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div style={{ maxWidth: 440, margin: "2rem auto" }}>
      <h1>{modo === "criar" ? "Criar sua empresa" : "Bem-vindo de volta"}</h1>
      <p className="pequeno">AgendaPro — agendamentos sem conflito, com notificações automáticas.</p>
      <div className="cartao">
        {erro && <div className="erro" role="alert">{erro}</div>}
        <form onSubmit={enviar}>
          {modo === "criar" && (
            <>
              <label htmlFor="empresa">Nome da empresa</label>
              <input id="empresa" value={empresaNome} onChange={(e) => setEmpresaNome(e.target.value)} autoComplete="organization" required />
              <label htmlFor="nome">Seu nome</label>
              <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
            </>
          )}
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <label htmlFor="senha">Senha</label>
          <input
            id="senha"
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete={modo === "criar" ? "new-password" : "current-password"}
            minLength={modo === "criar" ? 8 : undefined}
            aria-describedby={modo === "criar" ? "senha-dica" : undefined}
            required
          />
          {modo === "criar" && (
            <p className="pequeno" id="senha-dica">Mínimo de 8 caracteres.</p>
          )}
          <button className="botao" type="submit" disabled={enviando} style={{ width: "100%" }}>
            {enviando ? "Aguarde…" : modo === "criar" ? "Criar conta" : "Entrar"}
          </button>
        </form>
        <p className="pequeno" style={{ marginTop: "1rem" }}>
          {modo === "criar" ? "Já tem conta? " : "Ainda não tem conta? "}
          <button
            type="button"
            onClick={() => setModo(modo === "criar" ? "entrar" : "criar")}
            style={{ background: "none", border: "none", color: "var(--primaria-escura)", fontWeight: 700, cursor: "pointer" }}
          >
            {modo === "criar" ? "Entrar" : "Criar empresa"}
          </button>
        </p>
      </div>
    </div>
  );
}

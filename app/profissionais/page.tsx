"use client";

import { useCallback, useEffect, useState } from "react";
import { buscarJson, buscarUsuarioAtual, enviarJson, type UsuarioAtual } from "../_lib/cliente";

interface Profissional { id: number; nome: string; especialidade: string; ativo: boolean }
interface Cliente { id: number; nome: string; email: string; telefone: string }

export default function Profissionais() {
  const [usuario, setUsuario] = useState<UsuarioAtual | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [nome, setNome] = useState("");
  const [especialidade, setEspecialidade] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [clienteEmail, setClienteEmail] = useState("");
  const [clienteTelefone, setClienteTelefone] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [eu, p, c] = await Promise.all([
        buscarUsuarioAtual(),
        buscarJson<{ profissionais: Profissional[] }>("/api/profissionais"),
        buscarJson<{ clientes: Cliente[] }>("/api/clientes"),
      ]);
      setUsuario(eu);
      setProfissionais(p.profissionais ?? []);
      setClientes(c.clientes ?? []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os dados.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  async function criarProfissional(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    try {
      await enviarJson("/api/profissionais", { nome, especialidade });
      setSucesso("Profissional criado.");
      setNome(""); setEspecialidade("");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível criar o profissional.");
    }
  }

  async function criarCliente(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    try {
      await enviarJson("/api/clientes", { nome: clienteNome, email: clienteEmail, telefone: clienteTelefone });
      setSucesso("Cliente criado.");
      setClienteNome(""); setClienteEmail(""); setClienteTelefone("");
      await carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível criar o cliente.");
    }
  }

  return (
    <>
      <h1>Profissionais e clientes</h1>
      {erro && <div className="erro" role="alert">{erro}</div>}
      {sucesso && <div className="sucesso" role="status">{sucesso}</div>}
      {carregando ? (
        <div className="cartao" role="status">Carregando…</div>
      ) : usuario?.papel === "admin" ? (
      <div className="cartao">
        <h2>Novo profissional</h2>
        <form onSubmit={criarProfissional}>
          <label htmlFor="nome">Nome</label>
          <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
          <label htmlFor="esp">Especialidade</label>
          <input id="esp" value={especialidade} onChange={(e) => setEspecialidade(e.target.value)} />
          <button className="botao" type="submit">Criar profissional</button>
        </form>
      </div>
      ) : (
        <div className="cartao"><p>Apenas administradores podem cadastrar profissionais e clientes.</p></div>
      )}
      {!carregando && profissionais.length === 0 && (
        <div className="cartao">Nenhum profissional cadastrado ainda.</div>
      )}
      {profissionais.map((p) => (
        <div className="cartao linha" key={p.id}>
          <div><strong>{p.nome}</strong><div className="pequeno">{p.especialidade || "Sem especialidade"}</div></div>
          <span className="selo">{p.ativo ? "ativo" : "inativo"}</span>
        </div>
      ))}

      <h2 style={{ marginTop: "2rem" }}>Clientes</h2>
      {usuario?.papel === "admin" && (
      <div className="cartao">
        <h2>Novo cliente</h2>
        <form onSubmit={criarCliente}>
          <label htmlFor="cnome">Nome</label>
          <input id="cnome" value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} required />
          <label htmlFor="cemail">E-mail</label>
          <input id="cemail" type="email" value={clienteEmail} onChange={(e) => setClienteEmail(e.target.value)} required />
          <label htmlFor="ctel">Telefone</label>
          <input id="ctel" value={clienteTelefone} onChange={(e) => setClienteTelefone(e.target.value)} />
          <button className="botao" type="submit">Criar cliente</button>
        </form>
      </div>
      )}
      {!carregando && clientes.length === 0 && (
        <div className="cartao">Nenhum cliente cadastrado ainda.</div>
      )}
      {clientes.map((c) => (
        <div className="cartao linha" key={c.id}>
          <div><strong>{c.nome}</strong><div className="pequeno">{c.email}</div></div>
          <span className="pequeno">{c.telefone}</span>
        </div>
      ))}
    </>
  );
}

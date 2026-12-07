"use client";

import { useEffect, useState } from "react";

interface Profissional { id: number; nome: string; especialidade: string; ativo: boolean }
interface Cliente { id: number; nome: string; email: string; telefone: string }

export default function Profissionais() {
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [nome, setNome] = useState("");
  const [especialidade, setEspecialidade] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [clienteEmail, setClienteEmail] = useState("");
  const [clienteTelefone, setClienteTelefone] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  async function carregar() {
    const [p, c] = await Promise.all([
      fetch("/api/profissionais").then((r) => r.json()),
      fetch("/api/clientes").then((r) => r.json()),
    ]);
    setProfissionais(p.profissionais ?? []);
    setClientes(c.clientes ?? []);
  }
  useEffect(() => { carregar(); }, []);

  async function criarProfissional(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    const res = await fetch("/api/profissionais", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, especialidade }),
    });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) { setErro(dados.erro ?? "Não foi possível criar o profissional."); return; }
    setSucesso("Profissional criado.");
    setNome(""); setEspecialidade("");
    await carregar();
  }

  async function criarCliente(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    const res = await fetch("/api/clientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: clienteNome, email: clienteEmail, telefone: clienteTelefone }),
    });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) { setErro(dados.erro ?? "Não foi possível criar o cliente."); return; }
    setSucesso("Cliente criado.");
    setClienteNome(""); setClienteEmail(""); setClienteTelefone("");
    await carregar();
  }

  return (
    <>
      <h1>Profissionais e clientes</h1>
      {erro && <div className="erro">{erro}</div>}
      {sucesso && <div className="sucesso">{sucesso}</div>}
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
      {profissionais.map((p) => (
        <div className="cartao linha" key={p.id}>
          <div><strong>{p.nome}</strong><div className="pequeno">{p.especialidade || "Sem especialidade"}</div></div>
          <span className="selo">{p.ativo ? "ativo" : "inativo"}</span>
        </div>
      ))}

      <h2 style={{ marginTop: "2rem" }}>Clientes</h2>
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
      {clientes.map((c) => (
        <div className="cartao linha" key={c.id}>
          <div><strong>{c.nome}</strong><div className="pequeno">{c.email}</div></div>
          <span className="pequeno">{c.telefone}</span>
        </div>
      ))}
    </>
  );
}

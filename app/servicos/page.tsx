"use client";

import { useEffect, useState } from "react";

interface Servico { id: number; nome: string; duracaoMin: number; precoCentavos: number; ativo: boolean }

export default function Servicos() {
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [nome, setNome] = useState("");
  const [duracaoMin, setDuracaoMin] = useState(30);
  const [preco, setPreco] = useState("0");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  async function carregar() {
    const dados = await fetch("/api/servicos").then((r) => r.json());
    setServicos(dados.servicos ?? []);
  }
  useEffect(() => { carregar(); }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setErro(""); setSucesso("");
    const res = await fetch("/api/servicos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, duracaoMin, precoCentavos: Math.round(Number(preco.replace(",", ".")) * 100) || 0 }),
    });
    const dados = await res.json().catch(() => ({}));
    if (!res.ok) { setErro(dados.erro ?? "Não foi possível criar o serviço."); return; }
    setSucesso("Serviço criado.");
    setNome("");
    await carregar();
  }

  return (
    <>
      <h1>Serviços</h1>
      {erro && <div className="erro">{erro}</div>}
      {sucesso && <div className="sucesso">{sucesso}</div>}
      <div className="cartao">
        <h2>Novo serviço</h2>
        <form onSubmit={criar}>
          <label htmlFor="nome">Nome</label>
          <input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
          <label htmlFor="dur">Duração (minutos)</label>
          <input id="dur" type="number" min={5} max={480} value={duracaoMin} onChange={(e) => setDuracaoMin(Number(e.target.value))} required />
          <label htmlFor="preco">Preço (R$)</label>
          <input id="preco" value={preco} onChange={(e) => setPreco(e.target.value)} />
          <button className="botao" type="submit">Criar serviço</button>
        </form>
      </div>
      {servicos.map((s) => (
        <div className="cartao linha" key={s.id}>
          <div><strong>{s.nome}</strong><div className="pequeno">{s.duracaoMin} min</div></div>
          <span>{(s.precoCentavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
        </div>
      ))}
    </>
  );
}

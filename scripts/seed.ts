import { gerarHashSenha } from "@/lib/auth/senhas";
import { horariosPadrao } from "@/lib/dominio/horarios";
import {
  buscarUsuarioPorEmail,
  criarCliente,
  criarEmpresa,
  criarProfissional,
  criarServico,
  criarUsuario,
  definirHorarios,
} from "@/lib/repositorios/repositorios";
import { agendar } from "@/lib/servicos/agendamentos";
import { executarTransacao } from "@/lib/repositorios/db";

// Seed de demonstração: empresa fictícia com profissionais, serviços,
// clientes, usuários dos três papéis e um agendamento de exemplo.
// Senhas de demonstração (apenas para ambiente local): "agenda123".

function proximoDiaUtilAmanha(hora: number, minuto = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0) d.setDate(d.getDate() + 1); // pula domingo
  d.setHours(hora, minuto, 0, 0);
  return d;
}

function main() {
  if (buscarUsuarioPorEmail("admin@studiozen.teste")) {
    console.log("Seed já aplicado (admin@studiozen.teste existe). Nada a fazer.");
    return;
  }

  // Transação: o seed inteiro entra ou nada entra (sem seed pela metade).
  executarTransacao(aplicarSeed);
}

function aplicarSeed() {

  const empresa = criarEmpresa("Studio Zen (demo)", "studio-zen-demo");
  definirHorarios(empresa.id, horariosPadrao(empresa.id));

  const admin = criarUsuario({
    empresaId: empresa.id,
    nome: "Admin Demo",
    email: "admin@studiozen.teste",
    senhaHash: gerarHashSenha("agenda123"),
    papel: "admin",
  });

  const ana = criarProfissional(empresa.id, "Ana Ribeiro", "Fisioterapia");
  const bruno = criarProfissional(empresa.id, "Bruno Costa", "Personal trainer");
  criarUsuario({
    empresaId: empresa.id,
    nome: "Ana Ribeiro",
    email: "ana@studiozen.teste",
    senhaHash: gerarHashSenha("agenda123"),
    papel: "profissional",
    profissionalId: ana.id,
  });

  const avaliacao = criarServico(empresa.id, "Avaliação inicial", 60, 15000);
  criarServico(empresa.id, "Sessão de fisioterapia", 45, 12000);
  criarServico(empresa.id, "Treino personalizado", 60, 10000);

  const marina = criarCliente(empresa.id, "Marina Souza", "marina@exemplo.teste", "11999990001");
  criarCliente(empresa.id, "Carlos Lima", "carlos@exemplo.teste", "11999990002");
  criarUsuario({
    empresaId: empresa.id,
    nome: "Marina Souza",
    email: "marina@exemplo.teste",
    senhaHash: gerarHashSenha("agenda123"),
    papel: "cliente",
    clienteId: marina.id,
  });

  const inicio = proximoDiaUtilAmanha(10);
  const agendamento = agendar(admin, {
    profissionalId: ana.id,
    servicoId: avaliacao.id,
    clienteId: marina.id,
    inicio: inicio.toISOString(),
  });
  void bruno;

  console.log("Seed aplicado com sucesso:");
  console.log(`  Empresa: ${empresa.nome} (id ${empresa.id})`);
  console.log("  Logins (senha agenda123):");
  console.log("    admin@studiozen.teste (admin)");
  console.log("    ana@studiozen.teste (profissional)");
  console.log("    marina@exemplo.teste (cliente)");
  console.log(`  Agendamento de exemplo: id ${agendamento.id} em ${agendamento.inicio}`);
}

main();

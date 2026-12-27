/* ============================================================
   Portal dos Grêmios — UMESPA
   App estático (sem build). Dois modos:
   - Demonstração: config.js sem chaves -> dados de exemplo em
     memória, login de teste, nada é salvo de verdade.
   - Supabase: config.js preenchido -> login real (Auth), banco
     Postgres com RLS e arquivos no Storage.
   ============================================================ */
"use strict";

/* ---------------- Constantes ---------------- */

/* Composição padrão do Corpo de Dirigentes, na ordem do Art. 28 do
   Estatuto do GEUPE (modelo para os grêmios filiados).
   Mandato de referência: 2 anos (Art. 59 do Estatuto do GEUPE). */
const CARGOS_PADRAO = [
  "Presidente(a)",
  "1º Vice-Presidente(a)",
  "2º Vice-Presidente(a)",
  "Secretário(a) Geral",
  "1º Secretário(a)",
  "Tesoureiro(a) Geral",
  "1º Tesoureiro(a)",
  "Diretor(a) de Educação, Ação e Cidadania",
  "Diretor(a) de Esportes",
  "Diretor(a) de Cultura e Eventos",
  "Diretor(a) de Comunicação",
  "Diretora de Mulheres",
  "Diretor(a) de Diversidade e Inclusão",
];

const MANDATO_ANOS = 2;

const ROTULOS = {
  filiacao: { filiado: "Filiado", em_regularizacao: "Em regularização", nao_filiado: "Não filiado" },
  regularizacao: { regularizado: "Regularizado (CNPJ)", em_andamento: "Regularização em andamento", sem_cnpj: "Sem CNPJ" },
  demanda: { aberta: "Aberta", em_andamento: "Em andamento", resolvida: "Resolvida" },
  prioridade: { baixa: "Baixa", media: "Média", alta: "Alta" },
  prestacao: { pendente_presidente: "Aguardando conferência do presidente",
    enviada: "Enviada à UMESPA", recebida: "Recebida", aprovada: "Aprovada" },
  relatorio: { pendente_presidente: "Aguardando conferência do presidente",
    enviado: "Enviado à UMESPA", recebido: "Recebido" },
  ata: { pendente_presidente: "Aguardando conferência do presidente",
    registrada: "Registrada" },
  tipoDocumento: { ata: "Ata", oficio: "Ofício", documento: "Documento" },
  tipoEvento: { evento: "Evento", reuniao: "Reunião" },
  categoriaEvento: { presidentes: "Encontro de presidentes", diretoria: "Diretoria",
    comeb: "COMEB", geral: "Encontro geral", atividade: "Atividade", outra: "Outra" },
  oficio: { recebida: "Recebida pela UMESPA", em_elaboracao: "Em elaboração",
    emitida: "Emitida", recusada: "Recusada" },
};

/* Papéis de acesso (profiles.papel). O login do presidente é o e-mail
   do grêmio; secretário, tesoureiro e diretores têm acesso próprio,
   vinculado ao cargo. */
const ROTULOS_PAPEL = {
  admin_umespa: "Presidência da UMESPA (admin geral)",
  admin: "Presidência da UMESPA (admin geral)",
  umespa_secretaria: "Secretaria-Geral da UMESPA",
  umespa_tesouraria: "Tesouraria da UMESPA",
  umespa_gremios: "Diretoria de Grêmios Estudantis da UMESPA",
  umespa_comunicacao: "Diretoria de Comunicação da UMESPA",
  presidente: "Presidente",
  secretario: "Secretário(a)",
  tesoureiro: "Tesoureiro(a)",
  diretor: "Diretor(a)",
};
const PASTAS = CARGOS_PADRAO.slice(7); // diretorias temáticas

const cfg = window.UMESPA_CONFIG || {};
const MODO_DEMO =
  !cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf("COLE_AQUI") === 0 ||
  !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.indexOf("COLE_AQUI") === 0;

let sb = null;
if (!MODO_DEMO && window.supabase) {
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
}

/* ---------------- Utilidades ---------------- */

const $app = document.getElementById("app");

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function uid() {
  return "id-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
function hoje() { return new Date().toISOString().slice(0, 10); }
/* Fim de referência do mandato: início + 2 anos. */
function fimMandato(inicio) {
  if (!inicio) return "";
  const p = String(inicio).slice(0, 10).split("-");
  if (p.length !== 3) return "";
  return (parseInt(p[0], 10) + MANDATO_ANOS) + "-" + p[1] + "-" + p[2];
}
/* Marcos de mandato do grêmio (datas editáveis na ficha): GEUPE até
   21/03/2027, processo eleitoral desde ~21/01/2027; demais grêmios
   até 07/10/2027, processo desde ~07/08/2027. Se a ficha estiver em
   branco, usa a próxima ocorrência de 07/10 como marco provisório. */
function proximaOcorrencia(diaMes) {
  const ano = parseInt(hoje().slice(0, 4), 10);
  const cand = ano + "-" + diaMes;
  return cand >= hoje() ? cand : (ano + 1) + "-" + diaMes;
}
function deslocaDataMeses(iso, delta) {
  const p = String(iso).slice(0, 10).split("-");
  const d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1 + delta,
    parseInt(p[2], 10));
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
    "-" + String(d.getDate()).padStart(2, "0");
}
function marcosMandato(g) {
  const fim = g.fim_mandato || proximaOcorrencia("10-07");
  const processo = g.inicio_processo_eleitoral || deslocaDataMeses(fim, -2);
  return { fim: fim, processo: processo, provisorio: !g.fim_mandato };
}
function fmtData(iso) {
  if (!iso) return "—";
  const p = String(iso).slice(0, 10).split("-");
  return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso;
}
function fmtMoeda(v) {
  return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function selo(texto, classe) {
  return '<span class="selo ' + (classe || "") + '">' + esc(texto) + "</span>";
}
function seloStatus(tipo, valor) {
  const texto = (ROTULOS[tipo] && ROTULOS[tipo][valor]) || valor || "—";
  const verde = ["filiado", "regularizado", "resolvida", "aprovada", "recebido", "registrada", "emitida"];
  const amarelo = ["em_regularizacao", "em_andamento", "enviada", "enviado", "media", "pendente_presidente", "recebida", "em_elaboracao"];
  const vermelho = ["nao_filiado", "sem_cnpj", "aberta", "alta", "recusada"];
  let classe = "selo-azul";
  if (verde.indexOf(valor) >= 0) classe = "selo-verde";
  else if (amarelo.indexOf(valor) >= 0) classe = "selo-amarelo";
  else if (vermelho.indexOf(valor) >= 0) classe = "selo-vermelho";
  return selo(texto, classe);
}
let toastTimer = null;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.hidden = true; }, 3400);
}
function opcoes(mapa, selecionado) {
  return Object.keys(mapa).map(function (k) {
    return '<option value="' + k + '"' + (k === selecionado ? " selected" : "") + ">" + esc(mapa[k]) + "</option>";
  }).join("");
}
function campo(form, nome) {
  const el = form.elements[nome];
  return el ? String(el.value || "").trim() : "";
}
function campoNum(form, nome) {
  const v = campo(form, nome).replace(/\./g, "").replace(",", ".");
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

/* ============================================================
   Camada de dados
   Mesma interface nos dois modos. No demo, tudo em memória.
   ============================================================ */

const demo = {
  usuario: null,
  gremios: [
    { id: "g-geupe", nome: "Grêmio Estudantil Unidos Pela Educação", sigla: "GEUPE",
      escola: "Colégio Estadual Carlina Barbosa de Deus",
      email_gremio: "gremio.upe.carlina@gmail.com", email_presidente: "",
      whatsapp_presidente: "", instagram: "@gremioupee",
      situacao_filiacao: "filiado", situacao_regularizacao: "regularizado",
      cnpj: "63.063.528/0001-20", estudantes_alcancados: null, ativo: true,
      fim_mandato: "2027-03-21", inicio_processo_eleitoral: "2027-01-21",
      observacoes: "Sede da UMESPA em comodato. Thiago Santos da Silva consta presidente no CNPJ e responde juridicamente pelo grêmio." },
    { id: "g-juntos", nome: "Grêmio Estudantil Juntos Somos Mais", sigla: "",
      escola: "Colégio Estadual Paulo Freire", email_gremio: "", email_presidente: "", whatsapp_presidente: "",
      instagram: "@gremio.juntosomosmais", situacao_filiacao: "filiado",
      situacao_regularizacao: "sem_cnpj", cnpj: "", estudantes_alcancados: null,
      ativo: true, fim_mandato: "2027-10-07", inicio_processo_eleitoral: "2027-08-07", observacoes: "" },
    { id: "g-voz-juventude", nome: "Grêmio Estudantil Voz da Juventude", sigla: "",
      escola: "CETIPA", email_gremio: "", email_presidente: "", whatsapp_presidente: "", instagram: "",
      situacao_filiacao: "filiado", situacao_regularizacao: "sem_cnpj", cnpj: "",
      estudantes_alcancados: null, ativo: true, fim_mandato: "2027-10-07", inicio_processo_eleitoral: "2027-08-07", observacoes: "" },
    { id: "g-voz-futuro", nome: "Grêmio Estudantil Voz do Futuro", sigla: "",
      escola: "CETEPI-II Wilson Pereira", email_gremio: "", email_presidente: "", whatsapp_presidente: "", instagram: "",
      situacao_filiacao: "filiado", situacao_regularizacao: "sem_cnpj", cnpj: "",
      estudantes_alcancados: null, ativo: true, fim_mandato: "2027-10-07", inicio_processo_eleitoral: "2027-08-07", observacoes: "" },
    { id: "g-tempos", nome: "Grêmio Estudantil Tempos de Educação e Progresso", sigla: "",
      escola: "CETEPI-I", email_gremio: "", email_presidente: "", whatsapp_presidente: "", instagram: "",
      situacao_filiacao: "filiado", situacao_regularizacao: "sem_cnpj", cnpj: "",
      estudantes_alcancados: null, ativo: true, fim_mandato: "2027-10-07", inicio_processo_eleitoral: "2027-08-07", observacoes: "" },
    { id: "g-jovens", nome: "Grêmio Estudantil Jovens Pela Mudança", sigla: "",
      escola: "Colégio Estadual de Tempo Integral Quitéria Maria de Jesus",
      email_gremio: "", email_presidente: "", whatsapp_presidente: "", instagram: "", situacao_filiacao: "filiado",
      situacao_regularizacao: "sem_cnpj", cnpj: "", estudantes_alcancados: null,
      ativo: true, fim_mandato: "2027-10-07", inicio_processo_eleitoral: "2027-08-07", observacoes: "" },
  ],
  diretoria: [
    { id: uid(), gremio_id: "g-geupe", cargo: "Presidente(a)", nome_ocupante: "Jennyfer Cristine de Oliveira Roque", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-juntos", cargo: "Presidente(a)", nome_ocupante: "Ingrid Lorrana da Conceiçãoe", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-voz-juventude", cargo: "Presidente(a)", nome_ocupante: "Monayanne Rayara Albuquerque Silva", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-voz-futuro", cargo: "Presidente(a)", nome_ocupante: "Hanne Torres Batista", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-tempos", cargo: "Presidente(a)", nome_ocupante: "Roberta Vitória Silva Teixeira Lima", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-jovens", cargo: "Presidente(a)", nome_ocupante: "João Augusto da Silva Neto", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-geupe", cargo: "Secretário(a) Geral", nome_ocupante: "Ocupante de demonstração (secretário)", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-geupe", cargo: "Tesoureiro(a) Geral", nome_ocupante: "Ocupante de demonstração (tesoureiro)", inicio: "", fim: "", atual: true },
    { id: uid(), gremio_id: "g-geupe", cargo: "Diretor(a) de Esportes", nome_ocupante: "Ocupante de demonstração (esportes)", inicio: "", fim: "", atual: true },
  ],
  demandas: [
    { id: uid(), gremio_id: "g-geupe", titulo: "Exemplo: bebedouro do pátio quebrado",
      descricao: "Demanda de exemplo do modo demonstração.", status: "aberta",
      prioridade: "media", criado_em: hoje() },
  ],
  prestacoes: [
    { id: uid(), gremio_id: "g-geupe", periodo_inicio: hoje(), periodo_fim: hoje(),
      receitas: 500, despesas: 320, saldo: 180,
      descricao: "Exemplo do modo demonstração, lançado pelo tesoureiro.",
      status: "pendente_presidente", comprovante_path: null, criado_em: hoje() },
  ],
  relatorios: [
    { id: uid(), gremio_id: "g-geupe", titulo: "Exemplo: torneio interclasses",
      data_atividade: hoje(), descricao: "Relatório de exemplo da pasta de Esportes.",
      publico_alcancado: 120, pasta: "Diretor(a) de Esportes",
      arquivo_path: null, status: "pendente_presidente", criado_em: hoje() },
  ],
  atas: [
    { id: uid(), gremio_id: "g-geupe", titulo: "Exemplo: ata da reunião da diretoria",
      data_documento: hoje(), tipo: "ata", descricao: "Ata de exemplo do modo demonstração.",
      arquivo_path: null, link: "", status: "registrada", criado_em: hoje() },
  ],
  eventos: [
    { id: uid(), gremio_id: null, titulo: "Encontro mensal dos presidentes (exemplo)",
      tipo: "reuniao", categoria: "presidentes", data_evento: hoje(),
      hora_inicio: "14:00", hora_fim: "16:00",
      local: "Sede da UMESPA (GEUPE)", descricao: "Transição dos grêmios e calendário 2027.",
      participantes: "Presidentes dos grêmios filiados", ata_resumo: "", criado_em: hoje() },
    { id: uid(), gremio_id: "g-geupe", titulo: "Exemplo: assembleia do GEUPE",
      tipo: "reuniao", categoria: "diretoria", data_evento: hoje(),
      hora_inicio: "12:00", hora_fim: "", local: "Auditório da escola",
      descricao: "Reunião de exemplo do modo demonstração.",
      participantes: "Diretoria do GEUPE", ata_resumo: "", criado_em: hoje() },
  ],
  solicitacoes: [
    { id: uid(), gremio_id: "g-geupe",
      assunto: "Exemplo: solicitação de espaço para assembleia",
      destinatario: "Direção do Colégio Estadual Carlina Barbosa de Deus",
      finalidade: "Pedir o auditório para a assembleia de início do ano.",
      prazo_desejado: hoje(), texto_base: "Solicitamos, respeitosamente, a cessão do auditório...",
      status: "recebida", numero_oficio: "", arquivo_path: null, link_oficio: "",
      resposta: "", vista_pelo_gremio: true, criado_em: hoje() },
    { id: uid(), gremio_id: "g-geupe",
      assunto: "Exemplo: ofício já emitido pela UMESPA",
      destinatario: "Secretaria Municipal de Educação",
      finalidade: "Exemplo de resposta da UMESPA no modo demonstração.",
      prazo_desejado: hoje(), texto_base: "",
      status: "emitida", numero_oficio: "001/2027", arquivo_path: null,
      link_oficio: "", resposta: "Ofício emitido e assinado pela presidência.",
      vista_pelo_gremio: false, criado_em: hoje() },
  ],
  comunicados: [
    { id: uid(), titulo: "Bem-vindos ao Portal dos Grêmios",
      texto: "Este é o canal oficial da UMESPA com os grêmios filiados. " +
        "Mantenham a diretoria e os contatos atualizados, registrem as demandas " +
        "da escola e enviem prestação de contas e relatórios por aqui.",
      criado_em: hoje() },
  ],
  leituras: [],
};

function demoMapa() {
  return { gremios: demo.gremios, diretoria: demo.diretoria,
    demandas: demo.demandas, prestacoes_contas: demo.prestacoes,
    relatorios_atividades: demo.relatorios, atas_documentos: demo.atas,
    eventos: demo.eventos, solicitacoes_oficio: demo.solicitacoes,
    comunicados: demo.comunicados,
    leitura_comunicados: demo.leituras };
}

const db = {
  /* ----- sessão ----- */
  async usuarioAtual() {
    if (MODO_DEMO) return demo.usuario;
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const { data: perfil, error } = await sb
      .from("profiles").select("*").eq("id", data.session.user.id).single();
    if (error) throw new Error("Seu usuário ainda não foi ligado a um papel. Fale com a UMESPA.");
    return perfil;
  },
  async entrar(email, senha) {
    if (MODO_DEMO) {
      const testes = {
        "admin@umespa.demo": { id: "demo-admin", nome: "Thiago Santos da Silva",
          papel: "admin_umespa", cargo: "Presidente da UMESPA", gremio_id: null },
        "secretaria@umespa.demo": { id: "demo-umespa-sec",
          nome: "Ocupante de demonstração (Secretaria-Geral UMESPA)",
          papel: "umespa_secretaria", cargo: "Secretária-Geral da UMESPA", gremio_id: null },
        "tesouraria@umespa.demo": { id: "demo-umespa-tes",
          nome: "Ocupante de demonstração (Tesouraria UMESPA)",
          papel: "umespa_tesouraria", cargo: "Tesoureira-Geral da UMESPA", gremio_id: null },
        "gremios@umespa.demo": { id: "demo-umespa-gre",
          nome: "Ocupante de demonstração (Grêmios UMESPA)",
          papel: "umespa_gremios", cargo: "Diretora de Grêmios Estudantis da UMESPA", gremio_id: null },
        "comunicacao@umespa.demo": { id: "demo-umespa-com",
          nome: "Ocupante de demonstração (Comunicação UMESPA)",
          papel: "umespa_comunicacao", cargo: "Diretora de Comunicação da UMESPA", gremio_id: null },
        "gremio.upe.carlina@gmail.com": { id: "demo-pres",
          nome: "Jennyfer Cristine de Oliveira Roque", papel: "presidente",
          cargo: "Presidente(a)", gremio_id: "g-geupe" },
        "secretario@geupe.demo": { id: "demo-sec",
          nome: "Ocupante de demonstração (secretário)", papel: "secretario",
          cargo: "Secretário(a) Geral", gremio_id: "g-geupe" },
        "tesoureiro@geupe.demo": { id: "demo-tes",
          nome: "Ocupante de demonstração (tesoureiro)", papel: "tesoureiro",
          cargo: "Tesoureiro(a) Geral", gremio_id: "g-geupe" },
        "esportes@geupe.demo": { id: "demo-dir",
          nome: "Ocupante de demonstração (esportes)", papel: "diretor",
          cargo: "Diretor(a) de Esportes", gremio_id: "g-geupe" },
      };
      if (!testes[email]) {
        throw new Error("No modo demonstração, use um dos acessos de teste abaixo.");
      }
      demo.usuario = Object.assign({ email: email }, testes[email]);
      return demo.usuario;
    }
    const { error } = await sb.auth.signInWithPassword({ email: email, password: senha });
    if (error) throw new Error("E-mail ou senha incorretos.");
    return db.usuarioAtual();
  },
  async sair() {
    if (MODO_DEMO) { demo.usuario = null; return; }
    await sb.auth.signOut();
  },
  async recuperarSenha(email) {
    if (MODO_DEMO) throw new Error("Recuperação de senha só funciona com o Supabase conectado.");
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.href.split("#")[0],
    });
    if (error) throw new Error("Não foi possível enviar o e-mail de recuperação.");
  },

  /* ----- leitura ----- */
  async listar(tabela) {
    if (MODO_DEMO) {
      const mapa = demoMapa();
      return mapa[tabela].slice();
    }
    const { data, error } = await sb.from(tabela).select("*")
      .order("criado_em", { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  },

  /* ----- escrita genérica ----- */
  async inserir(tabela, registro) {
    if (MODO_DEMO) {
      const mapa = demoMapa();
      const novo = Object.assign({ id: uid(), criado_em: new Date().toISOString() }, registro);
      if (tabela === "prestacoes_contas") novo.saldo = (novo.receitas || 0) - (novo.despesas || 0);
      mapa[tabela].unshift(novo);
      return novo;
    }
    const { data, error } = await sb.from(tabela).insert(registro).select().single();
    if (error) throw new Error(error.message);
    return data;
  },
  async atualizar(tabela, id, mudancas) {
    if (MODO_DEMO) {
      const mapa = demoMapa();
      const reg = mapa[tabela].find(function (r) { return r.id === id; });
      if (reg) {
        Object.assign(reg, mudancas);
        if (tabela === "prestacoes_contas") reg.saldo = (reg.receitas || 0) - (reg.despesas || 0);
      }
      return reg;
    }
    const { data, error } = await sb.from(tabela).update(mudancas)
      .eq("id", id).select().single();
    if (error) throw new Error(error.message);
    return data;
  },
  async excluir(tabela, id) {
    if (MODO_DEMO) {
      const mapa = demoMapa();
      const resto = mapa[tabela].filter(function (r) { return r.id !== id; });
      mapa[tabela].length = 0;
      resto.forEach(function (r) { mapa[tabela].push(r); });
      return;
    }
    const { error } = await sb.from(tabela).delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  /* ----- arquivos ----- */
  async enviarArquivo(bucket, gremioId, arquivo) {
    if (!arquivo) return null;
    if (MODO_DEMO) return gremioId + "/" + arquivo.name + " (demonstração)";
    const nomeSeguro = arquivo.name.replace(/[^\w.\-]+/g, "_");
    const caminho = gremioId + "/" + Date.now() + "-" + nomeSeguro;
    const { error } = await sb.storage.from(bucket).upload(caminho, arquivo);
    if (error) throw new Error("Falha no envio do arquivo: " + error.message);
    return caminho;
  },
  async linkArquivo(bucket, caminho) {
    if (!caminho) return null;
    if (MODO_DEMO) return null;
    const { data, error } = await sb.storage.from(bucket)
      .createSignedUrl(caminho, 3600);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  },
};

/* ============================================================
   Estado e navegação
   ============================================================ */

const estado = {
  usuario: null,
  gremios: [], diretoria: [], demandas: [], prestacoes: [], relatorios: [],
  atas: [], eventos: [], solicitacoes: [], comunicados: [], leituras: [],
  calRef: null,        // "AAAA-MM" do mês exibido no calendário
  calDia: null,        // dia selecionado "AAAA-MM-DD"
  modeloTipo: "oficio", relMes: null, filtroAno: {},
  tela: "inicio",          // inicio | gremio
  gremioId: null,
  aba: "inicio",           // inicio | ficha | diretoria | atas | demandas |
                           // oficios | prestacoes | relatorios |
                           // calendario | comunicados
};

/* ---------- Permissões por papel (espelho das policies RLS) ---------- */
/* Diretoria Executiva da UMESPA: admin geral (presidência) vê tudo;
   cada pasta enxerga só as suas abas, em todos os grêmios. */
const AREAS_UMESPA = {
  umespa_secretaria: ["atas", "oficios", "comunicados", "calendario"],
  umespa_tesouraria: ["prestacoes"],
  umespa_gremios: ["ficha", "diretoria", "demandas", "calendario", "novo_gremio"],
  umespa_comunicacao: ["comunicados", "relatorios", "calendario"],
};
function papel() { return estado.usuario ? estado.usuario.papel : ""; }
function ehAdmin() { return papel() === "admin_umespa" || papel() === "admin"; }
function ehUmespa() {
  return ehAdmin() || Object.prototype.hasOwnProperty.call(AREAS_UMESPA, papel());
}
function umespaPode(area) {
  if (ehAdmin()) return true;
  const areas = AREAS_UMESPA[papel()];
  return !!areas && areas.indexOf(area) >= 0;
}
function ehDoGremio(gremioId) {
  return ehAdmin() || (estado.usuario && estado.usuario.gremio_id === gremioId);
}
function temPapel(gremioId, papeis, area) {
  if (area ? umespaPode(area) : ehAdmin()) return true;
  return !!(estado.usuario && estado.usuario.gremio_id === gremioId &&
    papeis.indexOf(papel()) >= 0);
}
function podeFicha(g) { return temPapel(g, ["presidente", "secretario"], "ficha"); }
function podeDiretoria(g) { return temPapel(g, ["presidente", "secretario"], "diretoria"); }
function podeDemandas(g) { return temPapel(g, ["presidente", "secretario"], "demandas"); }
function podeAtas(g) { return temPapel(g, ["presidente", "secretario"], "atas"); }
function podePrestacoes(g) { return temPapel(g, ["presidente", "tesoureiro"], "prestacoes"); }
function podeRelatorios(g) { return temPapel(g, ["presidente", "secretario", "diretor"], "relatorios"); }
function podeEventos(g) { return temPapel(g, ["presidente", "secretario"], "calendario"); }
function podeSolicitarOficio(g) { return temPapel(g, ["presidente", "secretario"]); }
function podeGerirOficios() { return umespaPode("oficios"); }
function podeVerOficios(g) { return podeGerirOficios() || podeSolicitarOficio(g); }
function podePublicarComunicado() { return umespaPode("comunicados"); }
function podeEventoGeral() { return umespaPode("calendario"); }
function ehPresidenteDe(g) { return temPapel(g, ["presidente"]) && !ehUmespa(); }
function rotuloPapel(u) {
  const base = ROTULOS_PAPEL[u.papel] || u.papel;
  if (ehUmespa()) return base + (u.cargo ? " · " + u.cargo : "");
  return base + (u.cargo && u.papel === "diretor" ? " — " + u.cargo : "") +
    " · " + nomeGremio(u.gremio_id);
}
function oficiosPendentesUmespa() {
  return estado.solicitacoes.filter(function (o) {
    return o.status === "recebida" || o.status === "em_elaboracao";
  });
}
function oficiosRespostaNaoVista(gremioId) {
  return estado.solicitacoes.filter(function (o) {
    return o.gremio_id === gremioId && !o.vista_pelo_gremio &&
      (o.status === "emitida" || o.status === "recusada" ||
       o.status === "em_elaboracao");
  });
}
function comunicadosNaoLidos() {
  const lidos = new Set(estado.leituras
    .filter(function (l) { return l.profile_id === estado.usuario.id; })
    .map(function (l) { return l.comunicado_id; }));
  return estado.comunicados.filter(function (c) { return !lidos.has(c.id); });
}
function pendentesPresidente(gremioId) {
  const doGremio = function (r) {
    return r.gremio_id === gremioId && r.status === "pendente_presidente";
  };
  return {
    prestacoes: estado.prestacoes.filter(doGremio),
    relatorios: estado.relatorios.filter(doGremio),
    atas: estado.atas.filter(doGremio),
  };
}
/* ---------- Automações: vencimentos e cobrança suave ---------- */
/* Tudo calculado dos dados já lançados, sem tabela nova:
   - prestação mensal: grêmio sem prestação cobrindo o mês anterior
     (vence dia 10) ou o mês corrente;
   - reunião dos presidentes: próximo encontro geral dessa categoria
     (alerta se não houver nos próximos 30 dias);
   - fim de mandato: diretoria com início + 2 anos em até 90 dias
     ou já vencido;
   - ofício com prazo desejado próximo/vencido;
   - demanda aberta há mais de 30 dias. */

function mesRef(iso) { return String(iso || "").slice(0, 7); }
function mesAtual() { return hoje().slice(0, 7); }
function deslocaMes(ref, delta) {
  const d = new Date(parseInt(ref.slice(0, 4), 10),
    parseInt(ref.slice(5, 7), 10) - 1 + delta, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function nomeMes(ref) {
  return MESES[parseInt(ref.slice(5, 7), 10) - 1] + "/" + ref.slice(0, 4);
}
function diasEntre(a, b) {
  return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
}
function prestacaoDoMes(gremioId, ref) {
  return estado.prestacoes.some(function (p) {
    return p.gremio_id === gremioId &&
      mesRef(p.periodo_inicio) <= ref && mesRef(p.periodo_fim) >= ref;
  });
}
function relatorioDoMes(gremioId, ref) {
  return estado.relatorios.some(function (r) {
    return r.gremio_id === gremioId && mesRef(r.data_atividade) === ref;
  });
}
/* Cobrança suave: o que falta neste mês (e no anterior, p/ prestação). */
const INICIO_COBRANCA = "2027-01";
function pendenciasDoMes(gremioId) {
  const atual = mesAtual(), anterior = deslocaMes(atual, -1);
  if (atual < INICIO_COBRANCA) return [];
  const falta = [];
  if (!prestacaoDoMes(gremioId, anterior))
    falta.push("prestação de contas de " + nomeMes(anterior));
  else if (!prestacaoDoMes(gremioId, atual))
    falta.push("prestação de contas de " + nomeMes(atual));
  if (!relatorioDoMes(gremioId, atual))
    falta.push("relatório de atividades de " + nomeMes(atual));
  return falta;
}

function vencimentos(gremioId) {
  const itens = [];
  const gremios = gremioId
    ? estado.gremios.filter(function (g) { return g.id === gremioId; })
    : estado.gremios;
  const atual = mesAtual(), anterior = deslocaMes(atual, -1);

  gremios.forEach(function (g) {
    if (anterior >= INICIO_COBRANCA && !prestacaoDoMes(g.id, anterior)) {
      const vence = atual + "-10";
      itens.push({ tipo: "prestacao", gremio_id: g.id, aba: "prestacoes",
        titulo: "Prestação de contas de " + nomeMes(anterior) + " pendente",
        detalhe: nomeGremio(g.id), data: vence,
        urgencia: hoje() > vence ? "vencido" : "proximo" });
    }
    const marcos = marcosMandato(g);
    const diasProcesso = diasEntre(hoje(), marcos.processo);
    if (diasProcesso <= 60) itens.push({ tipo: "mandato", gremio_id: g.id,
      aba: "ficha",
      titulo: (diasProcesso < 0
        ? "Processo eleitoral já deveria ter começado"
        : "Abertura do processo eleitoral em " + diasProcesso + " dia(s)"),
      detalhe: nomeGremio(g.id) + " · eleição até " + fmtData(marcos.fim) +
        (marcos.provisorio ? " · data provisória (07/10), confirmar na ficha" : ""),
      data: marcos.processo,
      urgencia: diasProcesso < 0 ? "vencido" : "proximo" });
    const diasFim = diasEntre(hoje(), marcos.fim);
    if (diasFim <= 90) itens.push({ tipo: "mandato", gremio_id: g.id,
      aba: "ficha",
      titulo: "Fim do mandato do grêmio",
      detalhe: nomeGremio(g.id) +
        (marcos.provisorio ? " · 07/10 provisório, confirmar na ficha" : ""),
      data: marcos.fim, urgencia: diasFim < 0 ? "vencido" : "proximo" });
    estado.diretoria.filter(function (d) {
      return d.gremio_id === g.id && d.atual && d.inicio;
    }).forEach(function (d) {
      const fim = fimMandato(d.inicio);
      if (d.cargo === "Presidente(a)" && fim === marcos.fim) return;
      const dias = diasEntre(hoje(), fim);
      if (dias <= 90) itens.push({ tipo: "mandato", gremio_id: g.id, aba: "diretoria",
        titulo: "Fim de mandato: " + d.cargo + " (" + d.nome_ocupante + ")",
        detalhe: nomeGremio(g.id) + " · mandato de 2 anos",
        data: fim, urgencia: dias < 0 ? "vencido" : "proximo" });
    });
    estado.demandas.filter(function (d) {
      return d.gremio_id === g.id && d.status !== "resolvida";
    }).forEach(function (d) {
      const idade = diasEntre(String(d.criado_em).slice(0, 10), hoje());
      if (idade > 30) itens.push({ tipo: "demanda", gremio_id: g.id, aba: "demandas",
        titulo: "Demanda aberta há " + idade + " dias: " + d.titulo,
        detalhe: nomeGremio(g.id), data: String(d.criado_em).slice(0, 10),
        urgencia: "proximo" });
    });
    estado.solicitacoes.filter(function (o) {
      return o.gremio_id === g.id &&
        (o.status === "recebida" || o.status === "em_elaboracao") &&
        o.prazo_desejado;
    }).forEach(function (o) {
      const dias = diasEntre(hoje(), o.prazo_desejado);
      if (dias <= 7) itens.push({ tipo: "oficio", gremio_id: g.id, aba: "oficios",
        titulo: "Ofício solicitado com prazo " +
          (dias < 0 ? "vencido" : "próximo") + ": " + o.assunto,
        detalhe: nomeGremio(g.id) + " · para " + o.destinatario,
        data: o.prazo_desejado, urgencia: dias < 0 ? "vencido" : "proximo" });
    });
  });

  const proxPresidentes = estado.eventos.filter(function (e) {
    return !e.gremio_id && e.categoria === "presidentes" && e.data_evento >= hoje();
  })[0];
  if (!proxPresidentes || diasEntre(hoje(), proxPresidentes.data_evento) > 30) {
    itens.push({ tipo: "presidentes", gremio_id: null, aba: "calendario",
      titulo: proxPresidentes
        ? "Próxima reunião dos presidentes só em " + fmtData(proxPresidentes.data_evento)
        : "Nenhuma reunião dos presidentes marcada",
      detalhe: "Encontro mensal dos presidentes dos grêmios",
      data: proxPresidentes ? proxPresidentes.data_evento : hoje(),
      urgencia: proxPresidentes ? "proximo" : "vencido" });
  } else {
    itens.push({ tipo: "presidentes", gremio_id: null, aba: "calendario",
      titulo: "Reunião dos presidentes: " + proxPresidentes.titulo,
      detalhe: fmtData(proxPresidentes.data_evento) +
        (proxPresidentes.hora_inicio
          ? " às " + String(proxPresidentes.hora_inicio).slice(0, 5) : "") +
        (proxPresidentes.local ? " · " + proxPresidentes.local : ""),
      data: proxPresidentes.data_evento, urgencia: "ok" });
  }

  const ordem = { vencido: 0, proximo: 1, ok: 2 };
  return itens.sort(function (a, b) {
    return ordem[a.urgencia] - ordem[b.urgencia] ||
      String(a.data).localeCompare(String(b.data));
  });
}

/* Painel de vencimentos filtrado pela pasta de quem acessa. */
function vencimentosDaPasta(gremioId) {
  return vencimentos(gremioId).filter(function (v) {
    if (!ehUmespa()) return true;
    if (v.tipo === "prestacao") return umespaPode("prestacoes");
    if (v.tipo === "oficio") return umespaPode("oficios");
    if (v.tipo === "mandato" || v.tipo === "demanda") return umespaPode("demandas");
    if (v.tipo === "presidentes") return umespaPode("calendario");
    return ehAdmin();
  });
}

function secaoVencimentos(gremioId, limite) {
  const itens = vencimentosDaPasta(gremioId);
  if (!itens.length) return "";
  const mostrar = limite ? itens.slice(0, limite) : itens;
  return '<div class="secao-titulo"><h2>Painel de vencimentos e lembretes</h2></div>' +
    '<div class="cartao">' +
    mostrar.map(function (v) {
      return '<div class="item"><div><strong>' + esc(v.titulo) + "</strong> " +
        (v.urgencia === "vencido" ? selo("Vencido", "selo-vermelho")
          : v.urgencia === "proximo" ? selo("Próximo", "selo-amarelo")
          : selo("Em dia", "selo-verde")) +
        '<div class="muted">' + esc(v.detalhe) + " · " + fmtData(v.data) + "</div>" +
        '</div><div class="acoes">' +
        (v.gremio_id
          ? '<button class="btn btn-small" data-abrir-gremio="' + v.gremio_id +
            '" data-aba="' + v.aba + '">Abrir</button>'
          : "") +
        "</div></div>";
    }).join("") +
    (limite && itens.length > limite
      ? '<div class="muted">+ ' + (itens.length - limite) + " outro(s) lembrete(s).</div>"
      : "") +
    "</div>";
}

/* Aviso suave ao acessar: falta relatório/prestação do mês. */

/* Prestação de contas mensal: mês anterior até o dia 5. */
function prestacaoMesAnteriorPendente(gremioId) {
  if (deslocaMes(mesAtual(), -1) < INICIO_COBRANCA) return null;
  const anterior = deslocaMes(mesAtual(), -1);
  if (anterior < INICIO_COBRANCA) {
    return '<div class="secao-titulo"><h2>Prestação de contas mensal</h2></div>' +
      '<div class="cartao"><p class="muted">A cobrança mensal começa em janeiro de 2027 ' +
      "(prestação de janeiro até 5 de fevereiro), sem retroativo. Até lá, cada presidente " +
      "cadastra na ficha do grêmio o saldo em caixa atual, para a transição de gestão.</p></div>";
  }
  return prestacaoDoMes(gremioId, anterior) ? null : anterior;
}
function avisoPrestacaoDia5(gremioId) {
  const anterior = prestacaoMesAnteriorPendente(gremioId);
  if (!anterior) return "";
  const dia = new Date().getDate();
  const prazo = "5 de " + nomeMes(mesAtual());
  const atrasada = dia > 5;
  return '<div class="' + (atrasada ? "erro" : "aviso") + '" style="margin-bottom:14px">' +
    "<strong>Prestação de contas de " + esc(nomeMes(anterior)) + ":</strong> " +
    (atrasada
      ? "o prazo era " + esc(prazo) + " e ela ainda não foi lançada. Lance o quanto antes na aba Prestação de contas."
      : "lance até " + esc(prazo) + " na aba Prestação de contas.") +
    "</div>";
}

function avisoPendenciaMes(gremioId) {
  const falta = pendenciasDoMes(gremioId);
  if (!falta.length) return "";
  return '<div class="aviso-suave" style="margin-bottom:14px">' +
    "<strong>Lembrete do mês:</strong> ainda falta " + esc(falta.join(" e ")) +
    " do seu grêmio. Quando puder, lance pelo portal — leva poucos minutos.</div>";
}

function gremioPorId(id) {
  return estado.gremios.find(function (g) { return g.id === id; }) || null;
}
function nomeGremio(id) {
  const g = gremioPorId(id);
  return g ? (g.sigla ? g.sigla + " — " + g.nome : g.nome) : "Grêmio";
}
function presidenteDe(gremioId) {
  const p = estado.diretoria.find(function (d) {
    return d.gremio_id === gremioId && d.atual && d.cargo === "Presidente(a)";
  });
  return p ? p.nome_ocupante : "—";
}

async function carregarDados() {
  const [gremios, diretoria, demandas, prestacoes, relatorios,
         atas, eventos, solicitacoes, comunicados, leituras, perfis] = await Promise.all([
    db.listar("gremios"), db.listar("diretoria"), db.listar("demandas"),
    db.listar("prestacoes_contas"), db.listar("relatorios_atividades"),
    db.listar("atas_documentos"), db.listar("eventos"),
    db.listar("solicitacoes_oficio"),
    db.listar("comunicados"), db.listar("leitura_comunicados"),
    db.listar("profiles").catch(function () { return []; }),
  ]);
  estado.gremios = gremios.sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR"); });
  estado.diretoria = diretoria;
  estado.demandas = demandas;
  estado.prestacoes = prestacoes;
  estado.relatorios = relatorios;
  estado.atas = atas;
  estado.eventos = eventos.sort(function (a, b) {
    return String(a.data_evento).localeCompare(String(b.data_evento)) ||
      String(a.hora_inicio || "").localeCompare(String(b.hora_inicio || ""));
  });
  estado.solicitacoes = solicitacoes;
  estado.comunicados = comunicados;
  estado.leituras = leituras;
  estado.perfis = perfis || [];
}

function render() {
  if (!estado.usuario) return telaLogin();
  if (estado.tela === "gremio" && gremioPorId(estado.gremioId)) telaGremio();
  else telaInicio();
  ligarAvisoEventos();
}

function cabecalho() {
  const u = estado.usuario;
  return (
    (MODO_DEMO
      ? '<div class="faixa-demo">Modo demonstração — dados de exemplo em memória, nada é salvo de verdade.</div>'
      : "") +
    '<header class="topo">' +
      '<div class="u">U</div>' +
      "<div><strong>Portal dos Grêmios</strong><br><small>UMESPA — Paulo Afonso/BA</small></div>" +
      '<div class="quem"><strong>' + esc(u.nome) + "</strong>" +
        esc(rotuloPapel(u)) +
      "</div>" +
      '<button class="btn btn-small" data-acao="sair">Sair</button>' +
    "</header>"
  );
}
function rodape() {
  return '<footer class="rodape">União Municipal dos Estudantes de Paulo Afonso — UMESPA<br>' +
    "Dados pessoais tratados conforme a LGPD. Dúvidas: umespa.oficial@gmail.com</footer>";
}
function ligarSair() {
  const b = document.querySelector('[data-acao="sair"]');
  if (b) b.addEventListener("click", async function () {
    await db.sair();
    estado.usuario = null;
    estado.tela = "inicio";
    render();
  });
}

/* ============================================================
   Tela de login
   ============================================================ */

function telaLogin(mensagem, tipo) {
  $app.innerHTML =
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="marca"><div class="u">U</div><div>' +
        "<strong>UMESPA</strong>" +
        "<span>União Municipal dos Estudantes de Paulo Afonso</span>" +
      "</div></div>" +
      "<h1>Portal dos Grêmios</h1>" +
      '<p class="muted">Acesso dos grêmios filiados e da diretoria da UMESPA. O presidente entra com o e-mail institucional do grêmio; secretário, tesoureiro e diretores têm acesso próprio, vinculado ao cargo.</p>' +
      '<form id="form-login">' +
        '<label for="email">E-mail de acesso</label>' +
        '<input id="email" name="email" type="email" autocomplete="username" required placeholder="gremio@exemplo.com">' +
        '<label for="senha">Senha</label>' +
        '<input id="senha" name="senha" type="password" autocomplete="current-password" required placeholder="Sua senha">' +
        (mensagem ? '<div class="' + (tipo === "ok" ? "aviso" : "erro") + '">' + esc(mensagem) + "</div>" : "") +
        '<button class="btn btn-primary btn-block" type="submit">Entrar</button>' +
      "</form>" +
      '<p style="text-align:center;margin-top:14px">' +
        '<a href="#" id="link-recuperar">Esqueci minha senha</a></p>' +
      (MODO_DEMO
        ? '<div class="demo-box"><strong>Modo demonstração</strong> — o Supabase ainda não foi ' +
          "conectado (veja o README). Teste as telas com um acesso de exemplo, qualquer senha:" +
          '<div class="row">' +
            '<button class="btn btn-small" data-demo="admin@umespa.demo">Presidência UMESPA (admin)</button>' +
            '<button class="btn btn-small" data-demo="secretaria@umespa.demo">Secretaria-Geral UMESPA</button>' +
            '<button class="btn btn-small" data-demo="tesouraria@umespa.demo">Tesouraria UMESPA</button>' +
            '<button class="btn btn-small" data-demo="gremios@umespa.demo">Grêmios UMESPA</button>' +
            '<button class="btn btn-small" data-demo="comunicacao@umespa.demo">Comunicação UMESPA</button>' +
            '<button class="btn btn-small" data-demo="gremio.upe.carlina@gmail.com">Presidente do GEUPE</button>' +
            '<button class="btn btn-small" data-demo="secretario@geupe.demo">Secretário do GEUPE</button>' +
            '<button class="btn btn-small" data-demo="tesoureiro@geupe.demo">Tesoureiro do GEUPE</button>' +
            '<button class="btn btn-small" data-demo="esportes@geupe.demo">Diretor de Esportes</button>' +
          "</div></div>"
        : "") +
    "</div></div>";

  document.getElementById("form-login").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      estado.usuario = await db.entrar(campo(form, "email"), campo(form, "senha"));
      await carregarDados();
      estado.tela = "inicio";
      render();
    } catch (e) {
      telaLogin(e.message, "erro");
    }
  });

  document.getElementById("link-recuperar").addEventListener("click", async function (ev) {
    ev.preventDefault();
    const email = document.getElementById("email").value.trim();
    if (!email) { telaLogin("Digite seu e-mail acima e clique de novo em “Esqueci minha senha”.", "erro"); return; }
    try {
      await db.recuperarSenha(email);
      telaLogin("Enviamos um link de recuperação para " + email + ". Confira também a caixa de spam.", "ok");
    } catch (e) {
      telaLogin(e.message, "erro");
    }
  });

  document.querySelectorAll("[data-demo]").forEach(function (b) {
    b.addEventListener("click", async function () {
      estado.usuario = await db.entrar(b.getAttribute("data-demo"), "demo");
      await carregarDados();
      estado.tela = "inicio";
      render();
    });
  });
}


function telaDefinirSenha(mensagem, tipo) {
  $app.innerHTML =
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="marca"><div class="u">U</div><div>' +
        "<strong>UMESPA</strong>" +
        "<span>União Municipal dos Estudantes de Paulo Afonso</span>" +
      "</div></div>" +
      "<h1>Criar sua senha</h1>" +
      '<p class="muted">Você chegou pelo link do convite. Defina uma senha para entrar no Portal dos Grêmios nas próximas vezes.</p>' +
      '<form id="form-senha">' +
        '<label for="nova-senha">Nova senha (mínimo 6 caracteres)</label>' +
        '<input id="nova-senha" name="senha" type="password" autocomplete="new-password" required minlength="6" placeholder="Crie sua senha">' +
        '<label for="confirmar-senha">Confirmar senha</label>' +
        '<input id="confirmar-senha" name="confirmar" type="password" autocomplete="new-password" required minlength="6" placeholder="Repita a senha">' +
        (mensagem ? '<div class="' + (tipo === "ok" ? "aviso" : "erro") + '">' + esc(mensagem) + "</div>" : "") +
        '<button class="btn btn-primary btn-block" type="submit">Salvar senha e entrar</button>' +
      "</form>" +
    "</div></div>";
  document.getElementById("form-senha").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const senha = campo(form, "senha");
    if (senha !== campo(form, "confirmar")) {
      telaDefinirSenha("As senhas não conferem. Digite a mesma senha nos dois campos.", "erro");
      return;
    }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const { error } = await sb.auth.updateUser({ password: senha });
      if (error) throw new Error(error.message);
      history.replaceState(null, "", window.location.pathname);
      estado.usuario = await db.usuarioAtual();
      if (estado.usuario && estado.usuario.trocar_senha) {
        await db.atualizar("profiles", estado.usuario.id, { trocar_senha: false });
        estado.usuario.trocar_senha = false;
      }
      await carregarDados();
      estado.tela = "inicio";
      render();
    } catch (e) {
      telaDefinirSenha("Não foi possível salvar a senha: " + e.message, "erro");
    }
  });
}

/* ============================================================
   Tela inicial: painel admin ou painel do presidente
   ============================================================ */

function cartaoNumero(rotulo, valor, detalhe) {
  return '<div class="cartao"><div class="rotulo">' + esc(rotulo) + "</div>" +
    '<div class="numero">' + esc(valor) + "</div>" +
    (detalhe ? '<div class="muted">' + esc(detalhe) + "</div>" : "") + "</div>";
}

function itemDemanda(d, mostrarGremio) {
  return '<div class="item"><div>' +
    "<strong>" + esc(d.titulo) + "</strong> " + seloStatus("demanda", d.status) +
    " " + selo("Prioridade " + (ROTULOS.prioridade[d.prioridade] || d.prioridade),
      d.prioridade === "alta" ? "selo-vermelho" : d.prioridade === "media" ? "selo-amarelo" : "") +
    (mostrarGremio ? '<div class="muted">' + esc(nomeGremio(d.gremio_id)) + "</div>" : "") +
    (d.descricao ? '<div class="muted">' + esc(d.descricao) + "</div>" : "") +
    '<div class="muted">Registrada em ' + fmtData(d.criado_em) + "</div>" +
  "</div></div>";
}


function secaoAcessos() {
  if (!ehAdmin()) return "";
  const papeis = [
    ["presidente", "Presidente do grêmio (login = e-mail do grêmio)"],
    ["secretario", "Secretário(a) do grêmio"],
    ["tesoureiro", "Tesoureiro(a) do grêmio"],
    ["diretor", "Diretor(a) de pasta do grêmio"],
    ["umespa_secretaria", "UMESPA — Secretaria-Geral"],
    ["umespa_tesouraria", "UMESPA — Tesouraria"],
    ["umespa_gremios", "UMESPA — Grêmios Estudantis"],
    ["umespa_comunicacao", "UMESPA — Comunicação"],
    ["admin_umespa", "UMESPA — Admin geral (presidência)"],
  ];
  return '<div class="secao-titulo"><h2>Cadastrar acesso (e-mail e senha)</h2></div>' +
    '<div class="cartao">' +
    '<p class="muted">Você mesmo cadastra o e-mail e a senha de cada acesso e entrega para a pessoa. ' +
    'Se o e-mail já tiver acesso, a senha é redefinida e o papel atualizado. ' +
    'Para presidente, use o e-mail institucional do grêmio.</p>' +
    '<form id="form-acesso"><div class="grade grade-2">' +
      '<div><label>Nome completo *</label><input name="nome" required></div>' +
      '<div><label>E-mail de acesso *</label><input name="email" type="email" required placeholder="gremio@exemplo.com"></div>' +
      '<div><label>Senha (mínimo 6 caracteres) *</label><input name="senha" type="text" required minlength="6" placeholder="Senha que você vai entregar"></div>' +
      '<div><label>Papel *</label><select name="papel">' +
        papeis.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + "</option>"; }).join("") +
      "</select></div>" +
      '<div><label>Grêmio (para acessos de grêmio)</label><select name="gremio_id">' +
        '<option value="">— nenhum / UMESPA —</option>' +
        estado.gremios.map(function (g) {
          return '<option value="' + g.id + '">' + esc(g.sigla || g.nome) + " — " + esc(g.escola || "") + "</option>";
        }).join("") +
      "</select></div>" +
      '<div><label>Cargo (opcional)</label><input name="cargo" placeholder="Ex.: Diretor(a) de Esportes"></div>' +
    "</div>" +
    '<div id="acesso-msg"></div>' +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Salvar acesso</button>' +
    "</form></div>" +
    '<div class="secao-titulo"><h2>Acessos cadastrados (' + (estado.perfis || []).length + ")</h2></div>" +
    '<div class="cartao">' +
    ((estado.perfis || []).length
      ? estado.perfis.map(function (u) {
          return '<div class="item"><div><strong>' + esc(u.nome) + "</strong> " +
            selo(ROTULOS_PAPEL[u.papel] || u.papel, "selo-azul") +
            '<div class="muted">' + esc(u.email || "") +
            (u.cargo ? " · " + esc(u.cargo) : "") +
            (u.gremio_id ? " · " + esc(nomeGremio(u.gremio_id)) : " · UMESPA") +
            (u.trocar_senha ? " · senha temporária, aguardando primeiro acesso" : "") +
            '</div></div><div class="acoes">' +
            '<button class="btn btn-small" data-alterar-acesso="' + u.id + '">Alterar senha</button>' +
            "</div></div>";
        }).join("")
      : '<div class="vazio">Nenhum acesso cadastrado.</div>') +
    "</div>";
}

function ligarAcessos() {
  const form = document.getElementById("form-acesso");
  if (!form) return;
  document.querySelectorAll("[data-alterar-acesso]").forEach(function (b) {
    b.addEventListener("click", function () {
      const u = (estado.perfis || []).find(function (x) {
        return x.id === b.getAttribute("data-alterar-acesso");
      });
      if (!u) return;
      form.elements.nome.value = u.nome || "";
      form.elements.email.value = u.email || "";
      form.elements.papel.value = u.papel;
      form.elements.gremio_id.value = u.gremio_id || "";
      form.elements.cargo.value = u.cargo || "";
      form.elements.senha.value = "";
      form.elements.senha.focus();
      form.scrollIntoView({ behavior: "smooth" });
      toast("Digite a nova senha e clique em Salvar acesso.");
    });
  });
  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const msg = document.getElementById("acesso-msg");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      if (MODO_DEMO) throw new Error("Cadastro de acesso só funciona com o Supabase conectado.");
      const { data, error } = await sb.functions.invoke("criar-acesso", {
        body: {
          nome: campo(form, "nome"), email: campo(form, "email"),
          senha: campo(form, "senha"), papel: campo(form, "papel"),
          gremio_id: campo(form, "gremio_id") || null,
          cargo: campo(form, "cargo") || null,
        },
      });
      if (error) {
        let detalhe = error.message;
        try { const corpo = await error.context.json(); if (corpo && corpo.erro) detalhe = corpo.erro; } catch (e) {}
        throw new Error(detalhe);
      }
      if (data && data.erro) throw new Error(data.erro);
      msg.innerHTML = '<div class="aviso">Acesso ' + (data && data.atualizado ? "atualizado" : "criado") +
        " para " + esc(campo(form, "email")) + ". Entregue o e-mail e a senha para a pessoa entrar.</div>";
      form.reset();
    } catch (e) {
      msg.innerHTML = '<div class="erro">' + esc(e.message) + "</div>";
    } finally {
      btn.disabled = false;
    }
  });
}


function secaoControlePrestacoes() {
  if (!ehUmespa()) return "";
  const anterior = deslocaMes(mesAtual(), -1);
  const linhas = estado.gremios.map(function (g) {
    const prest = prestacaoDoMes(g.id, anterior);
    return '<div class="item"><div><strong>' + esc(g.sigla || g.nome) + "</strong>" +
      '<div class="muted">' + esc(g.escola || "") + "</div></div>" +
      "<div>" + (prest
        ? selo("lançada · " + (ROTULOS.prestacao[prest.status] || prest.status), "selo-verde")
        : selo("não lançada", "selo-vermelho")) + "</div></div>";
  }).join("");
  return '<div class="secao-titulo"><h2>Prestação de contas de ' + esc(nomeMes(anterior)) +
    " (prazo: dia 5)</h2></div>" + '<div class="cartao">' + linhas + "</div>";
}


/* Aviso de evento novo: aparece na tela inicial de quem é do grêmio
   (e no painel da UMESPA) até a pessoa marcar como visto. */
function eventosNovos() {
  const vistos = JSON.parse(localStorage.getItem("eventosVistos-" + estado.usuario.id) || "[]");
  return estado.eventos.filter(function (e) {
    if (e.data_evento < hoje()) return false;
    if (vistos.indexOf(e.id) > -1) return false;
    if (!e.gremio_id) return !ehUmespa();
    if (ehUmespa()) return true;
    return estado.usuario.gremio_id === e.gremio_id;
  }).sort(function (a, b) { return String(a.data_evento).localeCompare(String(b.data_evento)); });
}
function avisoEventosNovos() {
  const novos = eventosNovos();
  if (!novos.length) return "";
  return '<div class="aviso" style="margin-bottom:14px">' +
    "<strong>Novo no calendário:</strong>" +
    novos.map(function (e) {
      return "<div>" + esc(e.titulo) + " — " + fmtData(e.data_evento) +
        (e.hora_inicio ? " às " + esc(e.hora_inicio) : "") +
        (e.local ? " · " + esc(e.local) : "") +
        (e.gremio_id ? " · " + esc(nomeGremio(e.gremio_id)) : " · UMESPA") + "</div>";
    }).join("") +
    '<button class="btn btn-small" id="eventos-vistos" style="margin-top:8px">Entendi, marcar como visto</button></div>';
}
function ligarAvisoEventos() {
  const b = document.getElementById("eventos-vistos");
  if (!b) return;
  b.addEventListener("click", function () {
    const chave = "eventosVistos-" + estado.usuario.id;
    const vistos = JSON.parse(localStorage.getItem(chave) || "[]");
    eventosNovos().forEach(function (e) { vistos.push(e.id); });
    localStorage.setItem(chave, JSON.stringify(vistos));
    render();
  });
}

function telaInicio() {
  const abertas = estado.demandas.filter(function (d) { return d.status !== "resolvida"; });
  const prestPendentes = estado.prestacoes.filter(function (p) { return p.status === "enviada"; });
  const relPendentes = estado.relatorios.filter(function (r) { return r.status === "enviado"; });
  const oficiosPend = oficiosPendentesUmespa();
  const escolas = new Set(estado.gremios.map(function (g) { return g.escola; })).size;

  let html = cabecalho() + '<main class="conteudo">';

  if (ehUmespa()) {
    const cartoes = [cartaoNumero("Grêmios", estado.gremios.length, escolas + " escola(s)")];
    if (umespaPode("demandas"))
      cartoes.push(cartaoNumero("Demandas abertas", abertas.length, "aguardando andamento"));
    if (umespaPode("oficios"))
      cartoes.push(cartaoNumero("Ofícios solicitados", oficiosPend.length,
        "aguardando a Secretaria-Geral"));
    if (umespaPode("prestacoes"))
      cartoes.push(cartaoNumero("Prestações a receber", prestPendentes.length,
        "enviadas pelos grêmios"));
    if (umespaPode("relatorios"))
      cartoes.push(cartaoNumero("Relatórios a receber", relPendentes.length,
        "enviados pelos grêmios"));
    if (umespaPode("calendario"))
      cartoes.push(cartaoNumero("Próximos eventos",
        estado.eventos.filter(function (e) { return e.data_evento >= hoje(); }).length,
        "gerais e dos grêmios"));
    const abaU = estado.abaUmespa || "inicio";
    const menuU = [["inicio", "Início"], ["gremios", "Grêmios"],
      ["calendario", "Calendário"], ["comunicados", "Comunicados"],
      ["relatorio", "Relatório mensal"]]
      .concat(ehAdmin() ? [["acessos", "Acessos"]] : []);
    html += "<h1>Painel da UMESPA</h1>" +
      '<nav class="abas">' + menuU.map(function (m) {
        return '<button class="aba' + (abaU === m[0] ? " ativa" : "") +
          '" data-aba-umespa="' + m[0] + '">' + m[1] + "</button>";
      }).join("") + "</nav>" +
      '<p class="muted">Você acessa como <strong>' + esc(ROTULOS_PAPEL[papel()] || papel()) +
      "</strong>. " + esc(textoDoPapel()) +
      " Clique num grêmio para abrir as abas da sua pasta.</p>" +
      (abaU === "inicio" ? '<div class="grade grade-4">' + cartoes.join("") + "</div>" : "");

    const filas = [];
    if (umespaPode("oficios")) oficiosPend.forEach(function (o) {
      filas.push('<div class="item"><div><strong>Solicitação de ofício:</strong> ' +
        esc(o.assunto) + " " + seloStatus("oficio", o.status) +
        '<div class="muted">' + esc(nomeGremio(o.gremio_id)) +
        " · para " + esc(o.destinatario) +
        (o.prazo_desejado ? " · prazo desejado " + fmtData(o.prazo_desejado) : "") +
        '</div></div><div class="acoes"><button class="btn btn-small" data-abrir-gremio="' +
        o.gremio_id + '" data-aba="oficios">Responder</button></div></div>');
    });
    if (umespaPode("prestacoes")) prestPendentes.forEach(function (p) {
      filas.push('<div class="item"><div><strong>Prestação de contas</strong> — ' +
        esc(nomeGremio(p.gremio_id)) +
        '<div class="muted">Período ' + fmtData(p.periodo_inicio) + " a " +
        fmtData(p.periodo_fim) + " · saldo " + fmtMoeda(p.saldo) + "</div></div>" +
        '<div class="acoes"><button class="btn btn-small" data-abrir-gremio="' +
        p.gremio_id + '" data-aba="prestacoes">Abrir</button></div></div>');
    });
    if (umespaPode("relatorios")) relPendentes.forEach(function (r) {
      filas.push('<div class="item"><div><strong>Relatório:</strong> ' + esc(r.titulo) +
        '<div class="muted">' + esc(nomeGremio(r.gremio_id)) + " · " +
        fmtData(r.data_atividade) + '</div></div>' +
        '<div class="acoes"><button class="btn btn-small" data-abrir-gremio="' +
        r.gremio_id + '" data-aba="relatorios">Abrir</button></div></div>');
    });
    if (abaU === "inicio" && filas.length) {
      html += '<div class="secao-titulo"><h2>Pendências da sua pasta</h2></div>' +
        '<div class="cartao">' + filas.join("") + "</div>";
    }

    if (abaU === "inicio") html += secaoVencimentos(null, 8);
    if (abaU === "relatorio") html += secaoRelatorioMensal();

    if (ehAdmin()) {
      const aguardandoPres = estado.prestacoes.concat(estado.relatorios, estado.atas)
        .filter(function (r) { return r.status === "pendente_presidente"; }).length;
      if (aguardandoPres) {
        html += '<div class="aviso" style="margin-top:14px">' + aguardandoPres +
          " lançamento(s) da equipe aguardando conferência dos presidentes " +
          "(ainda não chegaram à UMESPA).</div>";
      }
    }

    if (abaU === "inicio" && umespaPode("demandas") && abertas.length) {
      html += '<div class="secao-titulo"><h2>Demandas abertas dos grêmios</h2></div>' +
        '<div class="cartao">' +
        abertas.slice(0, 8).map(function (d) { return itemDemanda(d, true); }).join("") +
        "</div>";
    }

    html = html.replace('<main class="conteudo">', '<main class="conteudo">' + avisoEventosNovos());
    if (abaU === "inicio") html += secaoControlePrestacoes();
    if (abaU === "acessos") html += secaoAcessos();
    if (abaU === "comunicados") html += secaoComunicados(podePublicarComunicado());
    if (abaU === "calendario" && umespaPode("calendario")) html += secaoCalendarioGeral();
    else if (abaU === "calendario") {
      const proximos = estado.eventos.filter(function (e) {
        return e.data_evento >= hoje() && !e.gremio_id;
      }).slice(0, 3);
      if (proximos.length)
        html += '<div class="secao-titulo"><h2>Próximos eventos gerais</h2></div>' +
          '<div class="cartao">' +
          proximos.map(function (e) { return itemEvento(e, true); }).join("") + "</div>";
    }

    if (abaU === "gremios") html += '<div class="secao-titulo"><h2>Grêmios filiados</h2>' +
      (umespaPode("novo_gremio")
        ? '<button class="btn btn-primary btn-small" data-acao="novo-gremio">Cadastrar grêmio</button>'
        : "") + "</div>" +
      '<div id="form-novo-gremio"></div>' +
      '<div class="grade grade-2">' +
      estado.gremios.map(function (g) {
        const dem = estado.demandas.filter(function (d) {
          return d.gremio_id === g.id && d.status !== "resolvida";
        }).length;
        const ofi = estado.solicitacoes.filter(function (o) {
          return o.gremio_id === g.id &&
            (o.status === "recebida" || o.status === "em_elaboracao");
        }).length;
        return '<div class="cartao clicavel" data-abrir-gremio="' + g.id + '">' +
          "<h3>" + esc(g.sigla ? g.sigla + " — " : "") + esc(g.nome) + "</h3>" +
          '<div class="muted">' + esc(g.escola) + "</div>" +
          '<div class="muted">Presidente: ' + esc(presidenteDe(g.id)) + "</div>" +
          (umespaPode("ficha")
            ? (g.email_gremio
                ? '<div class="muted">Login do portal: ' + esc(g.email_gremio) + "</div>"
                : '<div class="muted">Sem e-mail do grêmio cadastrado (login)</div>') +
              (g.email_presidente || g.whatsapp_presidente
                ? '<div class="muted">Contato do presidente: ' +
                  esc([g.email_presidente, g.whatsapp_presidente].filter(Boolean).join(" · ")) + "</div>"
                : "")
            : "") +
          '<p style="margin:10px 0 0">' + seloStatus("filiacao", g.situacao_filiacao) + " " +
          seloStatus("regularizacao", g.situacao_regularizacao) + " " +
          (umespaPode("demandas")
            ? (dem ? selo(dem + " demanda(s) aberta(s)", "selo-amarelo")
                   : selo("Sem demandas abertas", "selo-verde")) + " "
            : "") +
          (umespaPode("oficios") && ofi
            ? selo(ofi + " ofício(s) solicitado(s)", "selo-amarelo") + " " : "") +
          (pendenciasDoMes(g.id).length
            ? selo("Falta: " + pendenciasDoMes(g.id).join("; "), "selo-amarelo")
            : selo("Mês em dia", "selo-verde")) +
          "</p></div>";
      }).join("") +
      "</div>";
  } else {
    const g = gremioPorId(estado.usuario.gremio_id);
    const naoLidos = comunicadosNaoLidos().length;
    const proximos = estado.eventos.filter(function (e) {
      return e.data_evento >= hoje();
    }).slice(0, 3);
    const respostas = g ? oficiosRespostaNaoVista(g.id).length : 0;
    html += avisoEventosNovos() + "<h1>Olá, " + esc(estado.usuario.nome.split(" ")[0]) + "</h1>" +
      '<p class="muted">Você acessa como <strong>' + esc(ROTULOS_PAPEL[papel()] || papel()) +
      "</strong>" + (estado.usuario.cargo ? " (" + esc(estado.usuario.cargo) + ")" : "") +
      ". " + esc(textoDoPapel()) + "</p>" +
      (g ? avisoPendenciaMes(g.id) : "") +
      (respostas
        ? '<div class="aviso" style="margin-bottom:14px">A UMESPA respondeu ' +
          respostas + " solicitação(ões) de ofício do seu grêmio. " +
          "Abra a aba Solicitações de ofício para ver e baixar.</div>"
        : "") +
      '<div class="grade grade-4">' +
        cartaoNumero("Demandas abertas", abertas.length, "da sua escola") +
        cartaoNumero("Comunicados não lidos", naoLidos, "da UMESPA") +
        cartaoNumero("Próximos eventos", proximos.length, "gerais e do grêmio") +
        (papel() === "presidente"
          ? cartaoNumero("Aguardando sua conferência",
              pendentesPresidente(estado.usuario.gremio_id).prestacoes.length +
              pendentesPresidente(estado.usuario.gremio_id).relatorios.length +
              pendentesPresidente(estado.usuario.gremio_id).atas.length,
              "lançamentos da equipe")
          : cartaoNumero("Respostas de ofício", respostas, "da UMESPA, não vistas")) +
      "</div>" +
      (g
        ? '<div class="secao-titulo"><h2>Seu grêmio</h2></div>' +
          '<div class="cartao clicavel" data-abrir-gremio="' + g.id + '">' +
          "<h3>" + esc(g.sigla ? g.sigla + " — " : "") + esc(g.nome) + "</h3>" +
          '<div class="muted">' + esc(g.escola) + "</div>" +
          '<p style="margin:10px 0 0">' + seloStatus("filiacao", g.situacao_filiacao) + " " +
          seloStatus("regularizacao", g.situacao_regularizacao) + "</p>" +
          '<p><button class="btn btn-primary btn-small">Abrir meu grêmio</button></p></div>'
        : '<div class="erro">Seu usuário ainda não está ligado a um grêmio. Fale com a UMESPA.</div>') +
      (g ? secaoVencimentos(g.id, 5) : "") +
      secaoComunicados(false) +
      (proximos.length
        ? '<div class="secao-titulo"><h2>Próximos eventos e reuniões</h2></div>' +
          '<div class="cartao">' +
          proximos.map(function (e) { return itemEvento(e, true); }).join("") + "</div>"
        : "");
  }

  html += "</main>" + rodape();
  $app.innerHTML = html;
  ligarSair();
  document.querySelectorAll("[data-aba-umespa]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.abaUmespa = b.getAttribute("data-aba-umespa");
      render();
    });
  });
  ligarAbrirGremio();

  const btnNovo = document.querySelector('[data-acao="novo-gremio"]');
  if (btnNovo) btnNovo.addEventListener("click", formularioNovoGremio);
  ligarComunicados(document);
  ligarEventos(document, null);
  ligarRelatorioMensal(document);
  ligarAcessos();
}

function ligarAbrirGremio() {
  document.querySelectorAll("[data-abrir-gremio]").forEach(function (el) {
    el.addEventListener("click", function () {
      estado.gremioId = el.getAttribute("data-abrir-gremio");
      estado.aba = el.getAttribute("data-aba") || "inicio";
      estado.tela = "gremio";
      render();
      window.scrollTo(0, 0);
    });
  });
}

function formularioNovoGremio() {
  const caixa = document.getElementById("form-novo-gremio");
  caixa.innerHTML =
    '<form class="cartao" id="form-gremio-novo" style="margin-bottom:14px">' +
      "<h3>Cadastrar grêmio</h3>" +
      '<div class="form-grid">' +
        '<div class="larga"><label>Nome do grêmio *</label><input name="nome" required></div>' +
        "<div><label>Sigla</label><input name=\"sigla\" placeholder=\"Ex.: GEUPE\"></div>" +
        "<div><label>Escola *</label><input name=\"escola\" required></div>" +
        "<div><label>Presidente (nome completo)</label><input name=\"presidente\"></div>" +
        '<div><label>E-mail do grêmio (login do portal)</label><input name="email_gremio" type="email" placeholder="gremio@exemplo.com"></div>' +
        '<div><label>E-mail do presidente (pessoal)</label><input name="email_presidente" type="email"></div>' +
        '<div><label>WhatsApp do presidente</label><input name="whatsapp_presidente" placeholder="(75) 9...."></div>' +
        "<div><label>Instagram</label><input name=\"instagram\" placeholder=\"@gremio...\"></div>" +
        '<div><label>Fim do mandato</label><input name="fim_mandato" type="date"></div>' +
        '<div><label>Início do processo eleitoral</label><input name="inicio_processo_eleitoral" type="date"></div>' +
      "</div>" +
      '<button class="btn btn-primary" type="submit" style="margin-top:14px">Salvar grêmio</button> ' +
      '<button class="btn btn-ghost" type="button" id="cancelar-novo">Cancelar</button>' +
    "</form>";
  document.getElementById("cancelar-novo").addEventListener("click", function () { caixa.innerHTML = ""; });
  document.getElementById("form-gremio-novo").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    try {
      const g = await db.inserir("gremios", {
        nome: campo(form, "nome"), sigla: campo(form, "sigla") || null,
        escola: campo(form, "escola"), instagram: campo(form, "instagram") || null,
        link_diario_oficial: campo(form, "link_diario_oficial") || null,
        saldo_caixa: campo(form, "saldo_caixa") === "" ? null
          : parseFloat(campo(form, "saldo_caixa").replace(".", "").replace(",", ".")),
        email_gremio: campo(form, "email_gremio") || null,
        email_presidente: campo(form, "email_presidente") || null,
        whatsapp_presidente: campo(form, "whatsapp_presidente") || null,
        fim_mandato: campo(form, "fim_mandato") || null,
        inicio_processo_eleitoral: campo(form, "inicio_processo_eleitoral") || null,
        situacao_filiacao: "em_regularizacao", situacao_regularizacao: "sem_cnpj", ativo: true,
      });
      if (campo(form, "presidente")) {
        await db.inserir("diretoria", {
          gremio_id: g.id, cargo: "Presidente(a)",
          nome_ocupante: campo(form, "presidente"), atual: true,
        });
      }
      await carregarDados();
      toast("Grêmio cadastrado.");
      render();
    } catch (e) { toast(e.message); }
  });
}

/* ============================================================
   Tela do grêmio (abas)
   ============================================================ */

function telaGremio() {
  const g = gremioPorId(estado.gremioId);
  const naoLidos = comunicadosNaoLidos().length;
  const doGremio = !ehUmespa();
  const ofiPend = podeGerirOficios()
    ? estado.solicitacoes.filter(function (o) {
        return o.gremio_id === g.id &&
          (o.status === "recebida" || o.status === "em_elaboracao");
      }).length
    : oficiosRespostaNaoVista(g.id).length;
  const abas = [["inicio", "Início"]];
  if (doGremio || umespaPode("ficha")) abas.push(["ficha", "Ficha"]);
  if (doGremio || umespaPode("diretoria")) abas.push(["diretoria", "Diretoria"]);
  if (doGremio || umespaPode("atas")) abas.push(["atas", "Atas e documentos"]);
  if (doGremio || umespaPode("demandas")) abas.push(["demandas", "Demandas"]);
  if (podeVerOficios(g.id))
    abas.push(["oficios", "Solicitações de ofício" + (ofiPend ? " (" + ofiPend + ")" : "")]);
  if (podePrestacoes(g.id)) abas.push(["prestacoes", "Prestação de contas"]);
  if (doGremio || umespaPode("relatorios")) abas.push(["relatorios", "Relatórios"]);
  if (!ehUmespa() || umespaPode("atas")) abas.push(["modelos", "Modelos prontos"]);
  abas.push(["calendario", "Calendário"],
    ["comunicados", "Comunicados" + (naoLidos ? " (" + naoLidos + ")" : "")]);
  if (!abas.some(function (a) { return a[0] === estado.aba; })) estado.aba = "inicio";
  let html = cabecalho() + '<main class="conteudo">' +
    '<button class="btn btn-ghost btn-small voltar" data-acao="voltar">← Voltar</button>' +
    "<h1>" + esc(g.sigla ? g.sigla + " — " : "") + esc(g.nome) + "</h1>" +
    '<p class="muted">' + esc(g.escola) + " · Presidente: " + esc(presidenteDe(g.id)) + "</p>" +
    '<p>' + seloStatus("filiacao", g.situacao_filiacao) + " " +
      seloStatus("regularizacao", g.situacao_regularizacao) + "</p>" +
    '<nav class="abas">' +
      abas.map(function (a) {
        return '<button class="aba' + (estado.aba === a[0] ? " ativa" : "") +
          '" data-aba="' + a[0] + '">' + a[1] + "</button>";
      }).join("") +
    "</nav>" +
    '<div id="conteudo-aba"></div>' +
    "</main>" + rodape();
  $app.innerHTML = html;
  ligarSair();
  document.querySelector('[data-acao="voltar"]').addEventListener("click", function () {
    estado.tela = "inicio"; render();
  });
  document.querySelectorAll("[data-aba]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.aba = b.getAttribute("data-aba");
      render();
    });
  });

  const caixa = document.getElementById("conteudo-aba");
  if (estado.aba === "inicio") abaInicioGremio(caixa, g);
  else if (estado.aba === "ficha") abaFicha(caixa, g);
  else if (estado.aba === "diretoria") abaDiretoria(caixa, g);
  else if (estado.aba === "atas") abaAtas(caixa, g);
  else if (estado.aba === "demandas") abaDemandas(caixa, g);
  else if (estado.aba === "oficios") abaOficios(caixa, g);
  else if (estado.aba === "prestacoes") abaPrestacoes(caixa, g);
  else if (estado.aba === "relatorios") abaRelatorios(caixa, g);
  else if (estado.aba === "modelos") abaModelos(caixa, g);
  else if (estado.aba === "calendario") abaCalendario(caixa, g);
  else if (estado.aba === "comunicados") abaComunicados(caixa, g);
}

/* ---------- Ficha ---------- */

function abaFicha(caixa, g) {
  const pode = podeFicha(g.id);
  caixa.innerHTML =
    '<form class="cartao" id="form-ficha"><h3>Ficha do grêmio</h3>' +
    '<p class="muted">O login do portal é o <strong>e-mail do grêmio</strong> (institucional, fica com o grêmio na troca de gestão). ' +
    'O e-mail e o WhatsApp do presidente são contatos pessoais de quem ocupa o cargo agora e devem ser atualizados a cada transição.</p>' +
    '<div class="form-grid">' +
      '<div class="larga"><label>Nome do grêmio *</label><input name="nome" required value="' + esc(g.nome) + '"></div>' +
      '<div><label>Sigla</label><input name="sigla" value="' + esc(g.sigla || "") + '"></div>' +
      '<div><label>Escola *</label><input name="escola" required value="' + esc(g.escola) + '"></div>' +
      '<div><label>E-mail do grêmio (login do portal)</label><input name="email_gremio" type="email" value="' + esc(g.email_gremio || "") + '" placeholder="gremio@exemplo.com"></div>' +
      '<div><label>E-mail do presidente (pessoal)</label><input name="email_presidente" type="email" value="' + esc(g.email_presidente || "") + '"></div>' +
      '<div><label>WhatsApp do presidente</label><input name="whatsapp_presidente" value="' + esc(g.whatsapp_presidente || "") + '" placeholder="(75) 9...."></div>' +
      '<div><label>Instagram</label><input name="instagram" value="' + esc(g.instagram || "") + '" placeholder="@gremio..."></div>' +
      '<div><label>Saldo em caixa atual (R$)</label><input name="saldo_caixa" inputmode="decimal" value="' + esc(g.saldo_caixa != null ? String(g.saldo_caixa).replace(".", ",") : "") + '" placeholder="0,00"></div>' +
      '<div class="larga"><label>Diário Oficial do grêmio (link da pasta no Drive)</label><input name="link_diario_oficial" type="url" value="' + esc(g.link_diario_oficial || "") + '" placeholder="https://drive.google.com/..."></div>' +
      '<div><label>CNPJ (se tiver)</label><input name="cnpj" value="' + esc(g.cnpj || "") + '"></div>' +
      '<div><label>Situação da filiação à UMESPA</label><select name="situacao_filiacao">' +
        opcoes(ROTULOS.filiacao, g.situacao_filiacao) + "</select></div>" +
      '<div><label>Situação da regularização</label><select name="situacao_regularizacao">' +
        opcoes(ROTULOS.regularizacao, g.situacao_regularizacao) + "</select></div>" +
      '<div><label>Fim do mandato do grêmio</label>' +
        '<input name="fim_mandato" type="date" value="' + esc(g.fim_mandato || "") + '">' +
        '<div class="muted">GEUPE: 21/03/2027. Demais grêmios: ' +
        "07/10/2027. Editável.</div></div>" +
      '<div><label>Início do processo eleitoral</label>' +
        '<input name="inicio_processo_eleitoral" type="date" value="' +
        esc(g.inicio_processo_eleitoral || "") + '">' +
        '<div class="muted">Cerca de 2 meses antes do fim do mandato ' +
        "(GEUPE: ~21/01/2027; demais: ~07/08/2027). Em branco, o portal " +
        "calcula 2 meses antes automaticamente.</div></div>" +
      '<div><label>Estudantes alcançados (estimativa)</label>' +
        '<input name="estudantes_alcancados" type="number" min="0" value="' +
        esc(g.estudantes_alcancados == null ? "" : g.estudantes_alcancados) + '"></div>' +
      '<div class="larga"><label>Observações</label><textarea name="observacoes" rows="3">' +
        esc(g.observacoes || "") + "</textarea></div>" +
    "</div>" +
    (pode
      ? '<button class="btn btn-primary" type="submit" style="margin-top:14px">Salvar ficha</button>'
      : '<p class="muted" style="margin-top:14px">Somente leitura para o seu cargo: ' +
        "quem edita a ficha é o presidente, o secretário ou a Diretoria de " +
        "Grêmios da UMESPA.</p>") +
    "</form>";
  if (!pode) {
    caixa.querySelectorAll("input, select, textarea").forEach(function (el) {
      el.disabled = true;
    });
  }

  document.getElementById("form-ficha").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const alc = campo(form, "estudantes_alcancados");
    try {
      await db.atualizar("gremios", g.id, {
        nome: campo(form, "nome"), sigla: campo(form, "sigla") || null,
        escola: campo(form, "escola"),
        email_gremio: campo(form, "email_gremio") || null,
        email_presidente: campo(form, "email_presidente") || null,
        whatsapp_presidente: campo(form, "whatsapp_presidente") || null,
        instagram: campo(form, "instagram") || null,
        cnpj: campo(form, "cnpj") || null,
        situacao_filiacao: campo(form, "situacao_filiacao"),
        situacao_regularizacao: campo(form, "situacao_regularizacao"),
        estudantes_alcancados: alc === "" ? null : parseInt(alc, 10),
        fim_mandato: campo(form, "fim_mandato") || null,
        inicio_processo_eleitoral: campo(form, "inicio_processo_eleitoral") || null,
        observacoes: campo(form, "observacoes") || null,
        link_diario_oficial: campo(form, "link_diario_oficial") || null,
        saldo_caixa: campo(form, "saldo_caixa") === "" ? null
          : parseFloat(campo(form, "saldo_caixa").replace(/\./g, "").replace(",", ".")),
      });
      await carregarDados();
      toast("Ficha salva.");
      render();
    } catch (e) { toast(e.message); }
  });
}


function idadeDe(nascimento) {
  if (!nascimento) return null;
  const n = new Date(nascimento + "T12:00:00");
  const h = new Date();
  let idade = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) idade--;
  return idade;
}
function seloIdade(d) {
  const idade = idadeDe(d.data_nascimento);
  if (idade === null) return selo("idade não informada", "selo-amarelo");
  return selo(idade + " anos · " + (idade < 18 ? "menor de idade" : "maior de idade"),
    idade < 18 ? "selo-amarelo" : "selo-verde");
}
function camposPessoa(d) {
  d = d || {};
  return '<div><label>E-mail pessoal</label><input name="email" type="email" value="' + esc(d.email || "") + '"></div>' +
    '<div><label>WhatsApp</label><input name="whatsapp" value="' + esc(d.whatsapp || "") + '" placeholder="(75) 9...."></div>' +
    '<div><label>CPF</label><input name="cpf" value="' + esc(d.cpf || "") + '" placeholder="000.000.000-00" inputmode="numeric"></div>' +
    '<div><label>Data de nascimento</label><input name="data_nascimento" type="date" value="' + esc(d.data_nascimento || "") + '"></div>';
}
function dadosPessoa(form) {
  return {
    email: campo(form, "email") || null,
    whatsapp: campo(form, "whatsapp") || null,
    cpf: campo(form, "cpf") || null,
    data_nascimento: campo(form, "data_nascimento") || null,
  };
}


function textoAto(g, d, tipo) {
  const hojeFmt = new Date().toLocaleDateString("pt-BR",
    { day: "numeric", month: "long", year: "numeric" });
  const dados = [d.cpf ? "CPF " + d.cpf : "",
    d.data_nascimento ? "nascido(a) em " + fmtData(d.data_nascimento) : ""]
    .filter(Boolean).join(", ");
  if (tipo === "nomeacao") {
    return "ATO DE NOMEAÇÃO — " + (g.sigla || g.nome) + "\n\n" +
      "Fica nomeado(a) " + d.nome_ocupante + (dados ? " (" + dados + ")" : "") +
      " para o cargo de " + d.cargo + " do " + g.nome + ", " + (g.escola || "") +
      ", com início em " + (d.inicio ? fmtData(d.inicio) : hojeFmt) + ".\n\n" +
      "Paulo Afonso/BA, " + hojeFmt + ".";
  }
  return "ATO DE EXONERAÇÃO — " + (g.sigla || g.nome) + "\n\n" +
    "Fica exonerado(a) " + d.nome_ocupante + (dados ? " (" + dados + ")" : "") +
    " do cargo de " + d.cargo + " do " + g.nome + ", " + (g.escola || "") +
    ", com efeitos a partir de " + (d.fim ? fmtData(d.fim) : hojeFmt) + ".\n\n" +
    "Paulo Afonso/BA, " + hojeFmt + ".";
}
function secaoDiarioOficial(g) {
  const todos = estado.diretoria.filter(function (d) { return d.gremio_id === g.id; });
  let html = '<div class="cartao" style="margin-top:14px"><h3>Diário Oficial — atos de nomeação e exoneração</h3>' +
    '<p class="muted">Cada nomeação (preencher cargo) e exoneração (encerrar/trocar ocupante) gera um ato. ' +
    "Copie ou baixe o texto e publique na pasta do Diário Oficial do grêmio no Drive.</p>" +
    (g.link_diario_oficial
      ? '<p><a href="' + esc(g.link_diario_oficial) + '" target="_blank" rel="noopener">Abrir o Diário Oficial no Drive</a></p>'
      : '<p class="muted">Link do Diário Oficial ainda não cadastrado — informe na aba Ficha.</p>');
  if (!todos.length) html += '<div class="vazio">Nenhum ato ainda.</div>';
  todos.forEach(function (d) {
    html += '<div class="item"><div><strong>Nomeação</strong> — ' + esc(d.cargo) +
      "<div>" + esc(d.nome_ocupante) + '</div><div class="muted">desde ' +
      (d.inicio ? fmtData(d.inicio) : "?") + "</div></div>" +
      '<div class="acoes"><button class="btn btn-small btn-ghost" data-ato="nomeacao" data-id="' + d.id + '">Copiar ato</button></div></div>';
    if (!d.atual) {
      html += '<div class="item"><div><strong>Exoneração</strong> — ' + esc(d.cargo) +
        "<div>" + esc(d.nome_ocupante) + '</div><div class="muted">até ' +
        (d.fim ? fmtData(d.fim) : "?") + "</div></div>" +
        '<div class="acoes"><button class="btn btn-small btn-ghost" data-ato="exoneracao" data-id="' + d.id + '">Copiar ato</button></div></div>';
    }
  });
  return html + "</div>";
}

/* ---------- Diretoria ---------- */


function papelDoCargo(cargo) {
  if (cargo === "Presidente(a)") return "presidente";
  if (cargo.indexOf("Secretário") > -1 || cargo.indexOf("Secretária") > -1) return "secretario";
  if (cargo.indexOf("Tesoureiro") > -1 || cargo.indexOf("Tesoureira") > -1) return "tesoureiro";
  return "diretor";
}
function gerarSenha() {
  return "Gremio-" + Math.floor(100000 + Math.random() * 900000);
}
async function criarAcessoDiretoria(g, form, cargo) {
  const caixa = form.querySelector("[data-criar-acesso]");
  if (!caixa || !caixa.checked) return null;
  const email = campo(form, "email");
  if (!email) throw new Error("Para criar o acesso, preencha o e-mail pessoal da pessoa.");
  const senha = gerarSenha();
  const { data, error } = await sb.functions.invoke("criar-acesso", {
    body: {
      nome: campo(form, "nome_ocupante"), email: email, senha: senha,
      papel: papelDoCargo(cargo), gremio_id: g.id, cargo: cargo, senha_gerada: true,
    },
  });
  if (error) {
    let detalhe = error.message;
    try { const corpo = await error.context.json(); if (corpo && corpo.erro) detalhe = corpo.erro; } catch (e) {}
    throw new Error(detalhe);
  }
  if (data && data.erro) throw new Error(data.erro);
  return { email: email, senha: senha };
}
function mostrarAcessoCriado(g, nome, acesso) {
  const texto = "Olá, " + nome.split(" ")[0] + "! Você foi cadastrado(a) no Portal dos Grêmios da UMESPA (" +
    (g.sigla || g.nome) + ").\nAcesse: https://umespante24-stack.github.io/umespa-site/portal/" +
    "\nE-mail: " + acesso.email + "\nSenha temporária: " + acesso.senha +
    "\nNo primeiro acesso, o portal vai pedir para você criar sua senha pessoal.";
  const caixa = document.getElementById("conteudo-aba") || document.body;
  const div = document.createElement("div");
  div.className = "aviso";
  div.style.margin = "14px 0";
  div.innerHTML = "<strong>Acesso criado para " + esc(nome) + ".</strong>" +
    "<div>E-mail: " + esc(acesso.email) + " · Senha temporária: <strong>" + esc(acesso.senha) + "</strong></div>" +
    '<button class="btn btn-small" style="margin-top:8px">Copiar mensagem para enviar à pessoa</button>';
  div.querySelector("button").addEventListener("click", async function () {
    try { await navigator.clipboard.writeText(texto); toast("Mensagem copiada."); }
    catch (e) { toast("Não foi possível copiar automaticamente."); }
  });
  caixa.prepend(div);
  div.scrollIntoView({ behavior: "smooth" });
}

function abaDiretoria(caixa, g) {
  const atuais = estado.diretoria.filter(function (d) { return d.gremio_id === g.id && d.atual; });
  const historico = estado.diretoria.filter(function (d) { return d.gremio_id === g.id && !d.atual; });
  const ordem = function (cargo) {
    const i = CARGOS_PADRAO.indexOf(cargo);
    return i < 0 ? 99 : i;
  };
  atuais.sort(function (a, b) { return ordem(a.cargo) - ordem(b.cargo); });

  const pode = podeDiretoria(g.id);
  let html = '<div class="cartao"><h3>Diretoria atual</h3>' +
    '<p class="muted">Composição padrão de 13 cargos (Art. 28 do Estatuto do GEUPE), ' +
    "mandato de referência de 2 anos. Para trocar quem ocupa um cargo, " +
    "use “Trocar ocupante”: o ocupante anterior vai para o histórico, sem apagar o registro.</p>";
  if (!atuais.length) html += '<div class="vazio">Nenhum cargo preenchido ainda.</div>';
  atuais.forEach(function (d) {
    html += '<div class="item"><div><strong>' + esc(d.cargo) + "</strong>" +
      "<div>" + esc(d.nome_ocupante) + " " + seloIdade(d) + "</div>" +
      ((d.email || d.whatsapp || d.cpf || d.data_nascimento)
        ? '<div class="muted">' + esc([d.email, d.whatsapp,
            d.cpf ? "CPF " + d.cpf : "",
            d.data_nascimento ? "nasc. " + fmtData(d.data_nascimento) : ""]
            .filter(Boolean).join(" · ")) + "</div>" : "") +
      (d.inicio ? '<div class="muted">Mandato desde ' + fmtData(d.inicio) +
        " · 2 anos, até " + fmtData(fimMandato(d.inicio)) + "</div>" : "") +
      '</div><div class="acoes">' +
      (pode
        ? '<button class="btn btn-small btn-ghost" data-editar-dados="' + d.id + '">Editar dados</button>' +
          '<button class="btn btn-small btn-ghost" data-trocar="' + d.id + '">Trocar ocupante</button>' +
          '<button class="btn btn-small btn-ghost" data-encerrar="' + d.id + '">Encerrar</button>'
        : "") +
      "</div></div>" +
      '<div id="troca-' + d.id + '"></div>';
  });
  html += "</div>";

  const vagos = CARGOS_PADRAO.filter(function (c) {
    return !atuais.some(function (d) { return d.cargo === c; });
  });
  if (pode) html += '<form class="cartao" id="form-cargo" style="margin-top:14px"><h3>Preencher cargo</h3>' +
    '<div class="form-grid">' +
      "<div><label>Cargo</label><select name=\"cargo\">" +
        vagos.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") +
        '<option value="__coordenador">Coordenador(a) (digitar a área abaixo)</option>' +
        '<option value="__outro">Outro cargo (digitar abaixo)</option></select></div>' +
      '<div><label>Outro cargo</label><input name="cargo_outro" placeholder="Só se escolheu “Outro”"></div>' +
      '<div><label>Nome de quem ocupa *</label><input name="nome_ocupante" required></div>' +
      camposPessoa() +
      '<div><label>Início do mandato (2 anos)</label><input name="inicio" type="date"></div>' +
    "</div>" +
    '<div class="larga"><label style="font-weight:400"><input type="checkbox" data-criar-acesso checked> Criar acesso ao portal para esta pessoa (e-mail pessoal + senha temporária gerada; ela troca no primeiro acesso)</label></div>' +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Salvar cargo</button></form>';
  else html += '<p class="muted" style="margin-top:14px">Somente leitura para o seu cargo: ' +
    "quem edita a diretoria é o presidente ou o secretário.</p>";

  if (historico.length) {
    html += '<div class="cartao" style="margin-top:14px"><h3>Histórico de ocupantes</h3>' +
      historico.map(function (d) {
        return '<div class="item"><div><strong>' + esc(d.cargo) + "</strong><div>" +
          esc(d.nome_ocupante) + '</div><div class="muted">' +
          (d.inicio ? fmtData(d.inicio) : "?") + " a " + (d.fim ? fmtData(d.fim) : "?") +
          "</div></div></div>";
      }).join("") + "</div>";
  }

  html += secaoDiarioOficial(g);
  caixa.innerHTML = html;
  caixa.querySelectorAll("[data-ato]").forEach(function (b) {
    b.addEventListener("click", async function () {
      const d = estado.diretoria.find(function (x) { return x.id === b.getAttribute("data-id"); });
      try {
        await navigator.clipboard.writeText(textoAto(g, d, b.getAttribute("data-ato")));
        toast("Ato copiado. Cole no documento do Diário Oficial no Drive.");
      } catch (e) { toast("Não foi possível copiar automaticamente."); }
    });
  });

  const formCargo = document.getElementById("form-cargo");
  if (formCargo) formCargo.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    let cargo = campo(form, "cargo");
    if (cargo === "__outro") cargo = campo(form, "cargo_outro");
    if (cargo === "__coordenador") {
      const area = campo(form, "cargo_outro");
      cargo = area ? "Coordenador(a) de " + area : "Coordenador(a)";
    }
    if (!cargo) { toast("Informe o cargo."); return; }
    try {
      await db.inserir("diretoria", {
        gremio_id: g.id, cargo: cargo,
        nome_ocupante: campo(form, "nome_ocupante"),
        ...dadosPessoa(form),
        inicio: campo(form, "inicio") || null, atual: true,
      });
      const acesso = await criarAcessoDiretoria(g, form, cargo);
      await carregarDados();
      toast("Cargo salvo.");
      render();
      if (acesso) mostrarAcessoCriado(g, campo(form, "nome_ocupante"), acesso);
    } catch (e) { toast(e.message); }
  });

  caixa.querySelectorAll("[data-encerrar]").forEach(function (b) {
    b.addEventListener("click", async function () {
      if (!confirm("Encerrar este ocupante? Ele vai para o histórico.")) return;
      try {
        await db.atualizar("diretoria", b.getAttribute("data-encerrar"),
          { atual: false, fim: hoje() });
        await carregarDados();
        toast("Ocupante encerrado.");
        render();
      } catch (e) { toast(e.message); }
    });
  });


  caixa.querySelectorAll("[data-editar-dados]").forEach(function (b) {
    b.addEventListener("click", function () {
      const id = b.getAttribute("data-editar-dados");
      const atual = estado.diretoria.find(function (d) { return d.id === id; });
      const alvo = document.getElementById("troca-" + id);
      alvo.innerHTML =
        '<form class="cartao" style="margin:8px 0">' +
        "<strong>Editar dados de " + esc(atual.nome_ocupante) + "</strong>" +
        '<div class="form-grid">' +
          '<div><label>Nome *</label><input name="nome_ocupante" required value="' + esc(atual.nome_ocupante) + '"></div>' +
          camposPessoa(atual) +
        "</div>" +
        '<button class="btn btn-primary btn-small" type="submit" style="margin-top:12px">Salvar dados</button>' +
        "</form>";
      alvo.querySelector("form").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        const form = ev.target;
        try {
          await db.atualizar("diretoria", id, {
            nome_ocupante: campo(form, "nome_ocupante"),
            ...dadosPessoa(form),
          });
          await carregarDados();
          toast("Dados salvos.");
          render();
        } catch (e) { toast(e.message); }
      });
    });
  });

  caixa.querySelectorAll("[data-trocar]").forEach(function (b) {
    b.addEventListener("click", function () {
      const id = b.getAttribute("data-trocar");
      const atual = estado.diretoria.find(function (d) { return d.id === id; });
      const alvo = document.getElementById("troca-" + id);
      alvo.innerHTML =
        '<form class="cartao" style="margin:8px 0" data-form-troca="' + id + '">' +
        "<strong>Trocar ocupante de " + esc(atual.cargo) + "</strong>" +
        '<div class="form-grid">' +
          '<div><label>Novo ocupante *</label><input name="nome_ocupante" required></div>' +
          camposPessoa() +
          '<div><label>Início do mandato (2 anos)</label><input name="inicio" type="date" value="' + hoje() + '"></div>' +
        "</div>" +
        '<div class="larga"><label style="font-weight:400"><input type="checkbox" data-criar-acesso checked> Criar acesso ao portal para esta pessoa (e-mail pessoal + senha temporária gerada; ela troca no primeiro acesso)</label></div>' +
        '<button class="btn btn-primary btn-small" type="submit" style="margin-top:12px">Confirmar troca</button>' +
        "</form>";
      alvo.querySelector("form").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        const form = ev.target;
        try {
          await db.atualizar("diretoria", id, { atual: false, fim: hoje() });
          await db.inserir("diretoria", {
            gremio_id: g.id, cargo: atual.cargo,
            nome_ocupante: campo(form, "nome_ocupante"),
            ...dadosPessoa(form),
            inicio: campo(form, "inicio") || null, atual: true,
          });
          const acesso = await criarAcessoDiretoria(g, form, atual.cargo);
          await carregarDados();
          toast("Troca registrada.");
          render();
          if (acesso) mostrarAcessoCriado(g, campo(form, "nome_ocupante"), acesso);
        } catch (e) { toast(e.message); }
      });
    });
  });
}

/* ---------- Demandas ---------- */

function abaDemandas(caixa, g) {
  const pode = podeDemandas(g.id);
  const lista = estado.demandas.filter(function (d) { return d.gremio_id === g.id; });
  let html = pode ? '<form class="cartao" id="form-demanda"><h3>Registrar demanda da escola</h3>' +
    '<div class="form-grid">' +
      '<div class="larga"><label>Título *</label><input name="titulo" required placeholder="Ex.: falta de merenda, quadra interditada..."></div>' +
      '<div class="larga"><label>Descrição</label><textarea name="descricao" rows="3"></textarea></div>' +
      '<div><label>Prioridade</label><select name="prioridade">' +
        opcoes(ROTULOS.prioridade, "media") + "</select></div>" +
    "</div>" +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Registrar demanda</button></form>'
    : '<div class="cartao"><h3>Demandas da escola</h3>' +
      '<p class="muted">Somente leitura para o seu cargo: quem registra e movimenta ' +
      "demandas é o presidente ou o secretário. Passe a demanda para um deles.</p></div>";

  html += '<div class="cartao" style="margin-top:14px"><h3>Demandas (' + lista.length + ")</h3>";
  if (!lista.length) html += '<div class="vazio">Nenhuma demanda registrada.</div>';
  lista.forEach(function (d) {
    html += '<div class="item"><div><strong>' + esc(d.titulo) + "</strong> " +
      seloStatus("demanda", d.status) + " " +
      selo("Prioridade " + (ROTULOS.prioridade[d.prioridade] || d.prioridade),
        d.prioridade === "alta" ? "selo-vermelho" : d.prioridade === "media" ? "selo-amarelo" : "") +
      (d.descricao ? '<div class="muted">' + esc(d.descricao) + "</div>" : "") +
      '<div class="muted">Registrada em ' + fmtData(d.criado_em) + "</div></div>" +
      '<div class="acoes">' +
        (!pode ? "" :
        (d.status === "aberta"
          ? '<button class="btn btn-small" data-demanda-status="' + d.id + '" data-para="em_andamento">Em andamento</button>' : "") +
        (d.status !== "resolvida"
          ? '<button class="btn btn-small btn-primary" data-demanda-status="' + d.id + '" data-para="resolvida">Resolver</button>'
          : '<button class="btn btn-small btn-ghost" data-demanda-status="' + d.id + '" data-para="aberta">Reabrir</button>')) +
      "</div></div>";
  });
  html += "</div>";
  caixa.innerHTML = html;

  const formDemanda = document.getElementById("form-demanda");
  if (formDemanda) formDemanda.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    try {
      await db.inserir("demandas", {
        gremio_id: g.id, titulo: campo(form, "titulo"),
        descricao: campo(form, "descricao") || null,
        prioridade: campo(form, "prioridade"), status: "aberta",
        criado_por: MODO_DEMO ? null : estado.usuario.id,
      });
      await carregarDados();
      toast("Demanda registrada.");
      render();
    } catch (e) { toast(e.message); }
  });

  caixa.querySelectorAll("[data-demanda-status]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        const para = b.getAttribute("data-para");
        await db.atualizar("demandas", b.getAttribute("data-demanda-status"),
          { status: para,
            resolvida_em: para === "resolvida" ? new Date().toISOString() : null });
        await carregarDados();
        toast("Demanda atualizada.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

/* ---------- Prestação de contas ---------- */

function abaPrestacoes(caixa, g) {
  const lista = estado.prestacoes.filter(function (p) { return p.gremio_id === g.id; });
  const podeEnviar = temPapel(g.id, ["presidente", "tesoureiro"]);
  let html = !podeEnviar
    ? '<div class="cartao"><h3>Prestação de contas</h3>' +
      '<p class="muted">Pasta da Tesouraria da UMESPA: registre o recebimento ' +
      "e aprove as prestações enviadas pelo grêmio.</p></div>"
    : '<form class="cartao" id="form-prestacao"><h3>Enviar prestação de contas</h3>' +
    '<p class="muted">Informe o período, quanto entrou e quanto saiu. Anexe os comprovantes ' +
    "(foto ou PDF). " +
    (papel() === "tesoureiro"
      ? "Seu lançamento vai primeiro para a conferência do presidente e só depois para a UMESPA."
      : "A UMESPA registra o recebimento aqui no portal.") + "</p>" +
    '<div class="form-grid">' +
      '<div><label>Período — início *</label><input name="periodo_inicio" type="date" required></div>' +
      '<div><label>Período — fim *</label><input name="periodo_fim" type="date" required></div>' +
      '<div><label>Receitas (R$) *</label><input name="receitas" inputmode="decimal" placeholder="0,00" required></div>' +
      '<div><label>Despesas (R$) *</label><input name="despesas" inputmode="decimal" placeholder="0,00" required></div>' +
      '<div class="larga"><label>Descrição</label><textarea name="descricao" rows="3" ' +
        'placeholder="De onde veio o dinheiro e onde foi gasto"></textarea></div>' +
      '<div class="larga"><label>Comprovantes (foto ou PDF)</label>' +
        '<input name="arquivo" type="file" accept="image/*,.pdf"></div>' +
    "</div>" +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Enviar prestação</button></form>';

  const somaSaldos = lista.reduce(function (t, p) {
    return t + (p.saldo != null ? p.saldo : (p.receitas || 0) - (p.despesas || 0));
  }, 0);
  html += '<div class="aviso" style="margin-top:14px"><strong>Caixa do grêmio:</strong> ' +
    (g.saldo_caixa != null
      ? "saldo inicial cadastrado de " + fmtMoeda(g.saldo_caixa) +
        " + saldos das prestações " + fmtMoeda(somaSaldos) +
        " = <strong>" + fmtMoeda(Number(g.saldo_caixa) + somaSaldos) + "</strong>."
      : "saldo inicial ainda não cadastrado. O presidente cadastra na ficha do grêmio " +
        "quanto há em caixa hoje, para a transição de gestão.") + "</div>";
  const listaAno = filtrarPorAno("prestacoes", lista, "periodo_fim");
  html += '<div class="cartao" style="margin-top:14px"><h3>Prestações enviadas (' + lista.length + ")</h3>" +
    filtroAnoHTML("prestacoes", lista, "periodo_fim");
  if (!listaAno.length) html += '<div class="vazio">Nenhuma prestação neste ano.</div>';
  else {
    html += '<div class="tabela-wrap"><table><thead><tr>' +
      "<th>Período</th><th>Situação</th><th class=\"num\">Receitas</th>" +
      "<th class=\"num\">Despesas</th><th class=\"num\">Saldo</th><th></th></tr></thead><tbody>";
    listaAno.forEach(function (p) {
      const saldo = p.saldo != null ? p.saldo : (p.receitas || 0) - (p.despesas || 0);
      html += "<tr><td>" + fmtData(p.periodo_inicio) + " a " + fmtData(p.periodo_fim) +
        (p.descricao ? '<div class="muted">' + esc(p.descricao) + "</div>" : "") +
        (p.comprovante_path ? '<div class="muted">Comprovante anexado</div>' : "") +
        "</td><td>" + seloStatus("prestacao", p.status) + "</td>" +
        '<td class="num">' + fmtMoeda(p.receitas) + "</td>" +
        '<td class="num">' + fmtMoeda(p.despesas) + "</td>" +
        '<td class="num ' + (saldo >= 0 ? "pos" : "neg") + '">' + fmtMoeda(saldo) + "</td>" +
        '<td><div class="acoes" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' +
        (p.comprovante_path && !MODO_DEMO
          ? '<button class="btn btn-small btn-ghost" data-ver-arquivo="comprovantes" data-caminho="' +
            esc(p.comprovante_path) + '">Ver comprovante</button>' : "") +
        (ehPresidenteDe(g.id) && p.status === "pendente_presidente"
          ? '<button class="btn btn-small btn-primary" data-prestacao-status="' + p.id + '" data-para="enviada">Conferir e enviar à UMESPA</button>' : "") +
        (umespaPode("prestacoes") && p.status === "enviada"
          ? '<button class="btn btn-small" data-prestacao-status="' + p.id + '" data-para="recebida">Registrar recebimento</button>' : "") +
        (umespaPode("prestacoes") && p.status === "recebida"
          ? '<button class="btn btn-small btn-primary" data-prestacao-status="' + p.id + '" data-para="aprovada">Aprovar</button>' : "") +
        "</div></td></tr>";
    });
    html += "</tbody></table></div>";
  }
  html += "</div>";
  html += secaoRelatorioConsolidado(g);
  caixa.innerHTML = html;
  ligarVerArquivo(caixa);
  ligarFiltroAno(caixa);
  ligarRelatorioConsolidado(caixa, g);

  const formPrestacao = document.getElementById("form-prestacao");
  if (formPrestacao) formPrestacao.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const arquivo = form.elements.arquivo.files[0] || null;
      const caminho = await db.enviarArquivo("comprovantes", g.id, arquivo);
      await db.inserir("prestacoes_contas", {
        gremio_id: g.id,
        periodo_inicio: campo(form, "periodo_inicio"),
        periodo_fim: campo(form, "periodo_fim"),
        receitas: campoNum(form, "receitas"),
        despesas: campoNum(form, "despesas"),
        descricao: campo(form, "descricao") || null,
        status: papel() === "tesoureiro" ? "pendente_presidente" : "enviada",
        comprovante_path: caminho,
        enviado_por: MODO_DEMO ? null : estado.usuario.id,
      });
      await carregarDados();
      toast(papel() === "tesoureiro"
        ? "Prestação lançada. Aguardando conferência do presidente."
        : "Prestação de contas enviada.");
      render();
    } catch (e) { toast(e.message); btn.disabled = false; }
  });

  caixa.querySelectorAll("[data-prestacao-status]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.atualizar("prestacoes_contas", b.getAttribute("data-prestacao-status"),
          { status: b.getAttribute("data-para") });
        await carregarDados();
        toast("Situação atualizada.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

/* ---------- Relatórios de atividades ---------- */


function textoRelatorioGremio(g, ref, anual) {
  const noPeriodo = function (data) {
    if (!data) return false;
    return anual ? String(data).slice(0, 4) === ref : String(data).slice(0, 7) === ref;
  };
  const rels = estado.relatorios.filter(function (r) {
    return r.gremio_id === g.id && noPeriodo(r.data_atividade);
  }).sort(function (a, b) { return String(a.data_atividade).localeCompare(String(b.data_atividade)); });
  const prests = estado.prestacoes.filter(function (p) {
    return p.gremio_id === g.id && noPeriodo(p.periodo_fim);
  });
  const demandas = estado.demandas.filter(function (d) {
    return d.gremio_id === g.id && noPeriodo(d.criado_em);
  });
  const atos = estado.diretoria.filter(function (d) {
    return d.gremio_id === g.id && (noPeriodo(d.inicio) || noPeriodo(d.fim));
  });
  const titulo = anual ? "RELATÓRIO ANUAL DE ATIVIDADES — " + ref
    : "RELATÓRIO MENSAL DE ATIVIDADES — " + nomeMes(ref);
  let t = titulo + "\n" + g.nome + " (" + (g.sigla || "") + ") — " + (g.escola || "") +
    "\nPresidente: " + presidenteDe(g.id) + "\n\n";
  t += "ATIVIDADES REALIZADAS (" + rels.length + ")\n";
  if (!rels.length) t += "Nenhuma atividade registrada no período.\n";
  rels.forEach(function (r) {
    t += "\n• " + fmtData(r.data_atividade) + " — " + r.titulo +
      (r.pasta ? " (" + r.pasta + ")" : "") + "\n";
    if (r.local) t += "  Local: " + r.local + "\n";
    if (r.objetivo) t += "  Objetivo: " + r.objetivo + "\n";
    if (r.descricao) t += "  " + r.descricao + "\n";
    if (r.participantes) t += "  Participantes: " + r.participantes + "\n";
    if (r.publico_alcancado) t += "  Público alcançado: " + r.publico_alcancado + "\n";
    if (r.resultados) t += "  Resultados: " + r.resultados + "\n";
    if (r.link_fotos) t += "  Fotos: " + r.link_fotos + "\n";
  });
  t += "\nPRESTAÇÃO DE CONTAS\n";
  if (!prests.length) t += "Nenhuma prestação registrada no período.\n";
  prests.forEach(function (p) {
    const saldo = p.saldo != null ? p.saldo : (p.receitas || 0) - (p.despesas || 0);
    t += "• " + fmtData(p.periodo_inicio) + " a " + fmtData(p.periodo_fim) +
      ": receitas " + fmtMoeda(p.receitas) + ", despesas " + fmtMoeda(p.despesas) +
      ", saldo " + fmtMoeda(saldo) + " (" +
      (ROTULOS.prestacao[p.status] || p.status) + ")\n";
    if (p.descricao) t += "  " + p.descricao + "\n";
  });
  t += "\nDEMANDAS DA ESCOLA (" + demandas.length + " novas no período, " +
    demandas.filter(function (d) { return d.status === "resolvida"; }).length + " resolvidas)\n";
  demandas.forEach(function (d) {
    t += "• " + d.titulo + " — " + (ROTULOS.demanda[d.status] || d.status) + "\n";
  });
  if (atos.length) {
    t += "\nATOS DE NOMEAÇÃO E EXONERAÇÃO\n";
    atos.forEach(function (d) {
      if (noPeriodo(d.inicio)) t += "• Nomeação: " + d.nome_ocupante + " — " + d.cargo +
        " (desde " + fmtData(d.inicio) + ")\n";
      if (d.fim && noPeriodo(d.fim)) t += "• Exoneração: " + d.nome_ocupante + " — " +
        d.cargo + " (até " + fmtData(d.fim) + ")\n";
    });
  }
  t += "\nPaulo Afonso/BA, " + new Date().toLocaleDateString("pt-BR",
    { day: "numeric", month: "long", year: "numeric" }) + ".";
  return t;
}
function secaoRelatorioConsolidado(g) {
  const meses = [];
  for (let i = 0; i < 12; i++) meses.push(deslocaMes(mesAtual(), -i));
  const ano = String(new Date().getFullYear());
  return '<div class="cartao" style="margin-top:14px"><h3>Relatório mensal e anual do grêmio</h3>' +
    '<p class="muted">Gerado automaticamente dos relatórios de atividade, da prestação de contas, ' +
    "das demandas e dos atos do período. O presidente emite, copia ou baixa e publica no Diário Oficial " +
    "do grêmio, prestando contas à diretoria e aos estudantes.</p>" +
    '<div class="form-grid"><div><label>Mês do relatório mensal</label>' +
    '<select id="cons-mes">' + meses.map(function (m) {
      return '<option value="' + m + '">' + nomeMes(m) + "</option>";
    }).join("") + "</select></div></div>" +
    '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn btn-small" data-cons="mensal-copiar">Copiar relatório mensal</button>' +
      '<button class="btn btn-small" data-cons="mensal-baixar">Baixar mensal (.txt)</button>' +
      '<button class="btn btn-small" data-cons="anual-copiar">Copiar relatório anual ' + ano + "</button>" +
      '<button class="btn btn-small" data-cons="anual-baixar">Baixar anual (.txt)</button>' +
      (g.link_diario_oficial
        ? '<a class="btn btn-small btn-ghost" href="' + esc(g.link_diario_oficial) +
          '" target="_blank" rel="noopener">Abrir Diário Oficial no Drive</a>' : "") +
    "</div></div>";
}
function ligarRelatorioConsolidado(caixa, g) {
  caixa.querySelectorAll("[data-cons]").forEach(function (b) {
    b.addEventListener("click", async function () {
      const tipo = b.getAttribute("data-cons");
      const anual = tipo.indexOf("anual") === 0;
      const ref = anual ? String(new Date().getFullYear())
        : document.getElementById("cons-mes").value;
      const texto = textoRelatorioGremio(g, ref, anual);
      if (tipo.indexOf("copiar") > -1) {
        try {
          await navigator.clipboard.writeText(texto);
          toast("Relatório copiado. Cole no Diário Oficial do grêmio no Drive.");
        } catch (e) { toast("Não foi possível copiar automaticamente."); }
      } else {
        baixarTexto("relatorio-" + (g.sigla || "gremio").toLowerCase() + "-" + ref + ".txt", texto);
      }
    });
  });
}

function abaRelatorios(caixa, g) {
  const pode = temPapel(g.id, ["presidente", "secretario", "diretor"]);
  const lista = estado.relatorios.filter(function (r) { return r.gremio_id === g.id; });
  const pastaFixa = papel() === "diretor" ? (estado.usuario.cargo || "") : "";
  let html = pode ? '<form class="cartao" id="form-relatorio"><h3>Enviar relatório de atividade</h3>' +
    '<p class="muted">Conte o que o grêmio fez: assembleia, campanha, torneio, formação... ' +
    "Anexe fotos ou documento, se tiver. " +
    (papel() === "secretario" || papel() === "diretor"
      ? "Seu relatório vai primeiro para a conferência do presidente."
      : "") + "</p>" +
    '<div class="form-grid">' +
      '<div class="larga"><label>Título da atividade *</label><input name="titulo" required></div>' +
      '<div><label>Data *</label><input name="data_atividade" type="date" required value="' + hoje() + '"></div>' +
      '<div><label>Público alcançado</label><input name="publico_alcancado" type="number" min="0"></div>' +
      '<div><label>Pasta / diretoria responsável</label>' +
      (pastaFixa
        ? '<input name="pasta" value="' + esc(pastaFixa) + '" readonly>'
        : '<select name="pasta"><option value="Geral">Geral</option>' +
          PASTAS.map(function (c) {
            return '<option value="' + esc(c) + '">' + esc(c) + "</option>";
          }).join("") + "</select>") + "</div>" +
      '<div><label>Local</label><input name="local" placeholder="Ex.: quadra da escola"></div>' +
      '<div><label>Participantes (quantidade)</label><input name="participantes" type="number" min="0"></div>' +
      '<div class="larga"><label>Objetivo da atividade</label><textarea name="objetivo" rows="2" placeholder="Para que foi feita"></textarea></div>' +
      '<div class="larga"><label>Como foi / descrição</label><textarea name="descricao" rows="4"></textarea></div>' +
      '<div class="larga"><label>Resultados</label><textarea name="resultados" rows="3" placeholder="O que foi alcançado, encaminhamentos..."></textarea></div>' +
      '<div class="larga"><label>Link das fotos (Drive/Instagram)</label><input name="link_fotos" type="url" placeholder="https://..."></div>' +
      '<div class="larga"><label>Fotos ou documento</label>' +
        '<input name="arquivo" type="file" accept="image/*,.pdf"></div>' +
    "</div>" +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Enviar relatório</button></form>'
    : '<div class="cartao"><h3>Relatórios de atividades</h3>' +
      '<p class="muted">' + (umespaPode("relatorios")
        ? "Pasta da Comunicação da UMESPA: acompanhe e registre o recebimento " +
          "dos relatórios enviados pelo grêmio."
        : "Somente leitura para o seu cargo: quem envia relatório é o " +
          "presidente, o secretário ou o diretor da pasta.") + "</p></div>";

  const listaAno = filtrarPorAno("relatorios", lista, "data_atividade");
  html += '<div class="cartao" style="margin-top:14px"><h3>Relatórios enviados (' + lista.length + ")</h3>" +
    filtroAnoHTML("relatorios", lista, "data_atividade");
  if (!listaAno.length) html += '<div class="vazio">Nenhum relatório neste ano.</div>';
  listaAno.forEach(function (r) {
    html += '<div class="item"><div><strong>' + esc(r.titulo) + "</strong> " +
      seloStatus("relatorio", r.status) +
      '<div class="muted">' + fmtData(r.data_atividade) +
      (r.pasta ? " · " + esc(r.pasta) : "") +
      (r.publico_alcancado ? " · " + r.publico_alcancado + " pessoa(s) alcançada(s)" : "") + "</div>" +
      (r.local ? '<div class="muted">Local: ' + esc(r.local) +
        (r.participantes ? " · " + r.participantes + " participante(s)" : "") + "</div>" : "") +
      (r.objetivo ? "<div><strong>Objetivo:</strong> " + esc(r.objetivo) + "</div>" : "") +
      (r.descricao ? "<div>" + esc(r.descricao) + "</div>" : "") +
      (r.resultados ? "<div><strong>Resultados:</strong> " + esc(r.resultados) + "</div>" : "") +
      (r.link_fotos ? '<div><a href="' + esc(r.link_fotos) + '" target="_blank" rel="noopener">Fotos da atividade</a></div>' : "") +
      (r.arquivo_path ? '<div class="muted">Arquivo anexado</div>' : "") +
      '</div><div class="acoes">' +
      (r.arquivo_path && !MODO_DEMO
        ? '<button class="btn btn-small btn-ghost" data-ver-arquivo="relatorios" data-caminho="' +
          esc(r.arquivo_path) + '">Ver arquivo</button>' : "") +
      (ehPresidenteDe(g.id) && r.status === "pendente_presidente"
        ? '<button class="btn btn-small btn-primary" data-relatorio-conferir="' + r.id + '">Conferir e enviar à UMESPA</button>' : "") +
      (umespaPode("relatorios") && r.status === "enviado"
        ? '<button class="btn btn-small btn-primary" data-relatorio-recebido="' + r.id + '">Registrar recebimento</button>' : "") +
      "</div></div>";
  });
  html += "</div>";
  caixa.innerHTML = html;
  ligarVerArquivo(caixa);
  ligarFiltroAno(caixa);

  const formRelatorio = document.getElementById("form-relatorio");
  if (formRelatorio) formRelatorio.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const arquivo = form.elements.arquivo.files[0] || null;
      const caminho = await db.enviarArquivo("relatorios", g.id, arquivo);
      const pub = campo(form, "publico_alcancado");
      await db.inserir("relatorios_atividades", {
        gremio_id: g.id, titulo: campo(form, "titulo"),
        data_atividade: campo(form, "data_atividade"),
        descricao: campo(form, "descricao") || null,
        objetivo: campo(form, "objetivo") || null,
        local: campo(form, "local") || null,
        participantes: campo(form, "participantes") === "" ? null : parseInt(campo(form, "participantes"), 10),
        resultados: campo(form, "resultados") || null,
        link_fotos: campo(form, "link_fotos") || null,
        publico_alcancado: pub === "" ? null : parseInt(pub, 10),
        pasta: campo(form, "pasta") || "Geral",
        arquivo_path: caminho,
        status: (papel() === "secretario" || papel() === "diretor")
          ? "pendente_presidente" : "enviado",
        enviado_por: MODO_DEMO ? null : estado.usuario.id,
      });
      await carregarDados();
      toast((papel() === "secretario" || papel() === "diretor")
        ? "Relatório lançado. Aguardando conferência do presidente."
        : "Relatório enviado.");
      render();
    } catch (e) { toast(e.message); btn.disabled = false; }
  });

  caixa.querySelectorAll("[data-relatorio-conferir]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.atualizar("relatorios_atividades", b.getAttribute("data-relatorio-conferir"),
          { status: "enviado" });
        await carregarDados();
        toast("Conferido e enviado à UMESPA.");
        render();
      } catch (e) { toast(e.message); }
    });
  });

  caixa.querySelectorAll("[data-relatorio-recebido]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.atualizar("relatorios_atividades", b.getAttribute("data-relatorio-recebido"),
          { status: "recebido" });
        await carregarDados();
        toast("Recebimento registrado.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

/* ---------- Texto do papel / Início do grêmio ---------- */

function textoDoPapel() {
  switch (papel()) {
    case "admin_umespa":
    case "admin":
      return "Presidência da UMESPA: você vê todos os grêmios e todas as pastas, " +
        "publica comunicados e eventos gerais e aprova o que cada pasta recebe.";
    case "umespa_secretaria":
      return "Sua pasta cuida de atas e documentos, solicitações de ofício, " +
        "comunicados e calendário, em todos os grêmios.";
    case "umespa_tesouraria":
      return "Sua pasta cuida da prestação de contas de todos os grêmios: " +
        "registre o recebimento e aprove as contas enviadas.";
    case "umespa_gremios":
      return "Sua pasta cuida das fichas, diretorias, demandas e calendário " +
        "dos grêmios, acompanhando a transição de cada um.";
    case "umespa_comunicacao":
      return "Sua pasta cuida de comunicados, relatórios de atividades e " +
        "eventos, em todos os grêmios.";
    case "presidente":
      return "Você cuida de tudo do grêmio, confere os lançamentos da equipe " +
        "(secretário, tesoureiro e diretores) antes de irem para a UMESPA e " +
        "pode solicitar ofícios à UMESPA.";
    case "secretario":
      return "Você cuida da diretoria e contatos, atas e documentos, relatórios, " +
        "demandas, calendário e solicitações de ofício à UMESPA. Seus " +
        "lançamentos passam pela conferência do presidente.";
    case "tesoureiro":
      return "Você cuida da prestação de contas. Seus lançamentos passam pela " +
        "conferência do presidente antes de irem para a UMESPA.";
    case "diretor":
      return "Você envia os relatórios de atividades da sua pasta. Eles passam " +
        "pela conferência do presidente antes de irem para a UMESPA.";
    default:
      return "";
  }
}

function abaInicioGremio(caixa, g) {
  const abertas = estado.demandas.filter(function (d) {
    return d.gremio_id === g.id && d.status !== "resolvida";
  });
  const pend = pendentesPresidente(g.id);
  const totalPend = pend.prestacoes.length + pend.relatorios.length + pend.atas.length;
  const naoLidos = comunicadosNaoLidos().length;
  const proximas = estado.eventos.filter(function (e) {
    return e.data_evento >= hoje() && (!e.gremio_id || e.gremio_id === g.id);
  }).slice(0, 3);
  const ofiResp = oficiosRespostaNaoVista(g.id).length;
  const ofiPend = estado.solicitacoes.filter(function (o) {
    return o.gremio_id === g.id &&
      (o.status === "recebida" || o.status === "em_elaboracao");
  }).length;
  const cargosPreenchidos = estado.diretoria.filter(function (d) {
    return d.gremio_id === g.id && d.atual;
  }).length;

  let html = avisoEventosNovos() + avisoPrestacaoDia5(g.id) + (ehUmespa() ? "" : avisoPendenciaMes(g.id)) +
    '<div class="grade grade-4">' +
    cartaoNumero("Demandas abertas", abertas.length, "da escola") +
    cartaoNumero("Diretoria", cargosPreenchidos + " de 13", "cargos preenchidos") +
    cartaoNumero("Comunicados não lidos", naoLidos, "da UMESPA") +
    cartaoNumero("Aguardando o presidente", totalPend, "lançamentos da equipe") +
    "</div>";

  if (ehPresidenteDe(g.id) && totalPend) {
    html += '<div class="secao-titulo"><h2>Aguardando sua conferência</h2></div><div class="cartao">';
    pend.prestacoes.forEach(function (p) {
      html += '<div class="item"><div><strong>Prestação de contas</strong>' +
        '<div class="muted">Período ' + fmtData(p.periodo_inicio) + " a " +
        fmtData(p.periodo_fim) + " · saldo " + fmtMoeda(p.saldo) + "</div></div>" +
        '<div class="acoes"><button class="btn btn-small" data-ir-aba="prestacoes">Conferir</button></div></div>';
    });
    pend.relatorios.forEach(function (r) {
      html += '<div class="item"><div><strong>Relatório:</strong> ' + esc(r.titulo) +
        '<div class="muted">' + fmtData(r.data_atividade) +
        (r.pasta ? " · " + esc(r.pasta) : "") + "</div></div>" +
        '<div class="acoes"><button class="btn btn-small" data-ir-aba="relatorios">Conferir</button></div></div>';
    });
    pend.atas.forEach(function (a) {
      html += '<div class="item"><div><strong>' +
        esc(ROTULOS.tipoDocumento[a.tipo] || "Documento") + ":</strong> " + esc(a.titulo) +
        '<div class="muted">' + fmtData(a.data_documento) + "</div></div>" +
        '<div class="acoes"><button class="btn btn-small" data-ir-aba="atas">Conferir</button></div></div>';
    });
    html += "</div>";
  }

  html += '<div class="secao-titulo"><h2>O que você pode fazer aqui</h2></div>' +
    '<div class="cartao"><p style="margin:0">' + esc(textoDoPapel()) + "</p>" +
    '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
    (podeDiretoria(g.id) ? '<button class="btn btn-small" data-ir-aba="diretoria">Diretoria</button>' : "") +
    (podeAtas(g.id) ? '<button class="btn btn-small" data-ir-aba="atas">Atas e documentos</button>' : "") +
    (podeDemandas(g.id) ? '<button class="btn btn-small" data-ir-aba="demandas">Demandas</button>' : "") +
    (podeVerOficios(g.id)
      ? '<button class="btn btn-small" data-ir-aba="oficios">Solicitações de ofício' +
        ((podeGerirOficios() ? ofiPend : ofiResp)
          ? " (" + (podeGerirOficios() ? ofiPend : ofiResp) + ")" : "") + "</button>"
      : "") +
    (podePrestacoes(g.id) ? '<button class="btn btn-small" data-ir-aba="prestacoes">Prestação de contas</button>' : "") +
    (podeRelatorios(g.id) ? '<button class="btn btn-small" data-ir-aba="relatorios">Relatórios</button>' : "") +
    '<button class="btn btn-small" data-ir-aba="calendario">Calendário</button>' +
    '<button class="btn btn-small" data-ir-aba="comunicados">Comunicados</button>' +
    "</div></div>";

  if (proximas.length) {
    html += '<div class="secao-titulo"><h2>Próximos eventos e reuniões</h2></div>' +
      '<div class="cartao">' +
      proximas.map(function (e) { return itemEvento(e, true); }).join("") + "</div>";
  }
  html += secaoVencimentos(g.id, 5);
  html += secaoComunicados(podePublicarComunicado(), 3);

  caixa.innerHTML = html;
  caixa.querySelectorAll("[data-ir-aba]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.aba = b.getAttribute("data-ir-aba");
      render();
    });
  });
  ligarComunicados(caixa);
  ligarEventos(caixa, g.id);
  ligarAbrirGremio();
}

/* ---------- Arquivo organizado por ano ---------- */
function filtroAnoHTML(chave, itens, campoData) {
  const anos = Array.from(new Set(itens.map(function (i) {
    return String(i[campoData] || "").slice(0, 4);
  }).filter(Boolean))).sort().reverse();
  if (anos.length < 2 && !estado.filtroAno[chave]) return "";
  const sel = estado.filtroAno[chave] || "";
  return '<div class="form-grid" style="margin-bottom:10px"><div>' +
    "<label>Arquivo por ano</label>" +
    '<select data-filtro-ano="' + chave + '">' +
    '<option value="">Todos os anos (' + itens.length + ")</option>" +
    anos.map(function (a) {
      const n = itens.filter(function (i) {
        return String(i[campoData] || "").slice(0, 4) === a;
      }).length;
      return '<option value="' + a + '"' + (a === sel ? " selected" : "") +
        ">" + a + " (" + n + ")</option>";
    }).join("") + "</select></div></div>";
}
function filtrarPorAno(chave, itens, campoData) {
  const ano = estado.filtroAno[chave];
  if (!ano) return itens;
  return itens.filter(function (i) {
    return String(i[campoData] || "").slice(0, 4) === ano;
  });
}
function ligarFiltroAno(caixa) {
  caixa.querySelectorAll("[data-filtro-ano]").forEach(function (sel) {
    sel.addEventListener("change", function () {
      estado.filtroAno[sel.getAttribute("data-filtro-ano")] = sel.value;
      render();
    });
  });
}

/* ---------- Atas e documentos ---------- */

function abaAtas(caixa, g) {
  const pode = temPapel(g.id, ["presidente", "secretario"]);
  const lista = estado.atas.filter(function (a) { return a.gremio_id === g.id; });
  let html = pode
    ? '<form class="cartao" id="form-ata"><h3>Registrar ata ou documento</h3>' +
      '<p class="muted">Ata de reunião, ofício enviado ou outro documento do grêmio. ' +
      (papel() === "secretario"
        ? "Seu registro vai primeiro para a conferência do presidente."
        : "") + "</p>" +
      '<div class="form-grid">' +
        '<div class="larga"><label>Título *</label><input name="titulo" required ' +
          'placeholder="Ex.: Ata da reunião da diretoria de janeiro"></div>' +
        '<div><label>Tipo</label><select name="tipo">' +
          opcoes(ROTULOS.tipoDocumento, "ata") + "</select></div>" +
        '<div><label>Data *</label><input name="data_documento" type="date" required value="' + hoje() + '"></div>' +
        '<div class="larga"><label>Descrição / resumo</label><textarea name="descricao" rows="3"></textarea></div>' +
        '<div><label>Arquivo (foto ou PDF)</label><input name="arquivo" type="file" accept="image/*,.pdf"></div>' +
        '<div><label>Ou link do documento</label><input name="link" type="url" placeholder="https://..."></div>' +
      "</div>" +
      '<button class="btn btn-primary" type="submit" style="margin-top:14px">Registrar</button></form>'
    : '<div class="cartao"><h3>Atas e documentos</h3>' +
      '<p class="muted">' + (umespaPode("atas")
        ? "Pasta da Secretaria-Geral da UMESPA: acompanhe atas e documentos " +
          "registrados pelo grêmio."
        : "Somente leitura para o seu cargo: quem registra é o " +
          "presidente ou o secretário.") + "</p></div>";

  const listaAno = filtrarPorAno("atas", lista, "data_documento");
  html += '<div class="cartao" style="margin-top:14px"><h3>Documentos (' + lista.length + ")</h3>" +
    filtroAnoHTML("atas", lista, "data_documento");
  if (!listaAno.length) html += '<div class="vazio">Nenhum documento neste ano.</div>';
  listaAno.forEach(function (a) {
    html += '<div class="item"><div><strong>' + esc(a.titulo) + "</strong> " +
      selo(ROTULOS.tipoDocumento[a.tipo] || a.tipo, "selo-azul") + " " +
      seloStatus("ata", a.status) +
      '<div class="muted">' + fmtData(a.data_documento) + "</div>" +
      (a.descricao ? "<div>" + esc(a.descricao) + "</div>" : "") +
      (a.arquivo_path ? '<div class="muted">Arquivo anexado</div>' : "") +
      (a.link ? '<div><a href="' + esc(a.link) + '" target="_blank" rel="noopener">Abrir link do documento</a></div>' : "") +
      '</div><div class="acoes">' +
      (a.arquivo_path && !MODO_DEMO
        ? '<button class="btn btn-small btn-ghost" data-ver-arquivo="documentos" data-caminho="' +
          esc(a.arquivo_path) + '">Ver arquivo</button>' : "") +
      (ehPresidenteDe(g.id) && a.status === "pendente_presidente"
        ? '<button class="btn btn-small btn-primary" data-ata-conferir="' + a.id + '">Conferir e registrar</button>' : "") +
      (temPapel(g.id, ["presidente"], "atas")
        ? '<button class="btn btn-small btn-ghost" data-ata-excluir="' + a.id + '">Excluir</button>' : "") +
      "</div></div>";
  });
  html += "</div>";
  caixa.innerHTML = html;
  ligarVerArquivo(caixa);
  ligarFiltroAno(caixa);

  const formAta = document.getElementById("form-ata");
  if (formAta) formAta.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const arquivo = form.elements.arquivo.files[0] || null;
      const caminho = await db.enviarArquivo("documentos", g.id, arquivo);
      await db.inserir("atas_documentos", {
        gremio_id: g.id, titulo: campo(form, "titulo"),
        tipo: campo(form, "tipo"), data_documento: campo(form, "data_documento"),
        descricao: campo(form, "descricao") || null,
        arquivo_path: caminho, link: campo(form, "link") || null,
        status: papel() === "secretario" ? "pendente_presidente" : "registrada",
        criado_por: MODO_DEMO ? null : estado.usuario.id,
      });
      await carregarDados();
      toast(papel() === "secretario"
        ? "Registrado. Aguardando conferência do presidente."
        : "Documento registrado.");
      render();
    } catch (e) { toast(e.message); btn.disabled = false; }
  });

  caixa.querySelectorAll("[data-ata-conferir]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.atualizar("atas_documentos", b.getAttribute("data-ata-conferir"),
          { status: "registrada" });
        await carregarDados();
        toast("Conferido e registrado.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
  caixa.querySelectorAll("[data-ata-excluir]").forEach(function (b) {
    b.addEventListener("click", async function () {
      if (!confirm("Excluir este documento do portal?")) return;
      try {
        await db.excluir("atas_documentos", b.getAttribute("data-ata-excluir"));
        await carregarDados();
        toast("Documento excluído.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

/* ---------- Calendário de eventos e reuniões ---------- */
/* Evento geral da UMESPA: gremio_id nulo, todos veem. Evento do
   grêmio: presidente/secretário lançam; todos do grêmio veem os
   gerais + os do próprio; UMESPA (pastas de calendário) vê tudo. */

function eventosVisiveis(gremioId) {
  const reais = estado.eventos.filter(function (e) {
    if (!e.gremio_id) return true;
    if (umespaPode("calendario")) return true;
    return e.gremio_id === gremioId ||
      (estado.usuario && estado.usuario.gremio_id === e.gremio_id);
  });
  /* Marcos editáveis de mandato/eleição (editam-se na ficha do
     grêmio): fim do mandato e abertura do processo eleitoral. */
  const gremios = gremioId
    ? estado.gremios.filter(function (g) { return g.id === gremioId; })
    : estado.gremios;
  const marcos = [];
  gremios.forEach(function (g) {
    const m = marcosMandato(g);
    const prov = m.provisorio ? " (07/10 provisório, confirmar na ficha)" : "";
    marcos.push({ id: "marco-processo-" + g.id, gremio_id: g.id, virtual: true,
      titulo: "Abertura do processo eleitoral — " + (g.sigla || g.nome),
      tipo: "reuniao", categoria: "outra", data_evento: m.processo,
      hora_inicio: "", hora_fim: "", local: "",
      descricao: "Início do processo eleitoral (cerca de 2 meses antes " +
        "do fim do mandato, em " + fmtData(m.fim) + ")" + prov +
        ". Data editável na ficha do grêmio.",
      participantes: "", ata_resumo: "" });
    marcos.push({ id: "marco-fim-" + g.id, gremio_id: g.id, virtual: true,
      titulo: "Fim do mandato — " + (g.sigla || g.nome),
      tipo: "evento", categoria: "outra", data_evento: m.fim,
      hora_inicio: "", hora_fim: "", local: "",
      descricao: "Fim do mandato da diretoria atual" + prov +
        ". Data editável na ficha do grêmio.",
      participantes: "", ata_resumo: "" });
  });
  return reais.concat(marcos).sort(function (a, b) {
    return String(a.data_evento).localeCompare(String(b.data_evento));
  });
}
function podeEditarEvento(e) {
  if (e.virtual) return false; // marco de mandato: edita-se na ficha
  if (!e.gremio_id) return podeEventoGeral();
  return podeEventos(e.gremio_id);
}

function itemEvento(e, mostrarOrigem) {
  const geral = !e.gremio_id;
  return '<div class="item"><div><strong>' + esc(e.titulo) + "</strong> " +
    selo(ROTULOS.tipoEvento[e.tipo] || "Evento", e.tipo === "evento" ? "selo-azul" : "") + " " +
    selo(ROTULOS.categoriaEvento[e.categoria] || e.categoria || "", "") +
    (geral ? " " + selo("UMESPA — todos os grêmios", "selo-amarelo") : "") +
    (e.virtual ? " " + selo("Marco de mandato", "selo-vermelho") : "") +
    '<div class="muted">' + fmtData(e.data_evento) +
    (e.hora_inicio ? " às " + esc(String(e.hora_inicio).slice(0, 5)) : "") +
    (e.hora_fim ? "–" + esc(String(e.hora_fim).slice(0, 5)) : "") +
    (e.local ? " · " + esc(e.local) : "") +
    (mostrarOrigem && !geral ? " · " + esc(nomeGremio(e.gremio_id)) : "") + "</div>" +
    (e.descricao ? "<div>" + esc(e.descricao) + "</div>" : "") +
    (e.participantes ? '<div class="muted">Participantes: ' + esc(e.participantes) + "</div>" : "") +
    (e.ata_resumo ? "<div><strong>Ata/resumo:</strong> " + esc(e.ata_resumo) + "</div>" : "") +
    '</div><div class="acoes">' +
    (podeEditarEvento(e)
      ? (e.tipo === "reuniao"
          ? '<button class="btn btn-small btn-ghost" data-evento-ata="' + e.id + '">Registrar ata/resumo</button>'
          : "") +
        '<button class="btn btn-small btn-ghost" data-evento-excluir="' + e.id + '">Excluir</button>'
      : "") +
    '</div></div><div id="ata-evento-' + e.id + '"></div>';
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function calendarioMensalHTML(eventos) {
  if (!estado.calRef) estado.calRef = hoje().slice(0, 7);
  const ano = parseInt(estado.calRef.slice(0, 4), 10);
  const mes = parseInt(estado.calRef.slice(5, 7), 10) - 1;
  const primeiro = new Date(ano, mes, 1);
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const inicioSemana = primeiro.getDay(); // 0 = domingo
  const porDia = {};
  eventos.forEach(function (e) {
    const d = String(e.data_evento).slice(0, 10);
    if (!porDia[d]) porDia[d] = [];
    porDia[d].push(e);
  });
  let celulas = "";
  for (let i = 0; i < inicioSemana; i++)
    celulas += '<div class="cal-dia cal-fora"></div>';
  for (let dia = 1; dia <= diasNoMes; dia++) {
    const iso = ano + "-" + String(mes + 1).padStart(2, "0") + "-" +
      String(dia).padStart(2, "0");
    const doDia = porDia[iso] || [];
    celulas += '<button type="button" class="cal-dia' +
      (iso === hoje() ? " cal-hoje" : "") +
      (iso === estado.calDia ? " cal-selecionado" : "") +
      '" data-cal-dia="' + iso + '">' +
      '<span class="cal-num">' + dia + "</span>" +
      doDia.slice(0, 3).map(function (e) {
        return '<span class="cal-chip' + (e.gremio_id ? " cal-chip-gremio" : "") +
          '" title="' + esc(e.titulo) + '">' +
          (e.hora_inicio ? esc(String(e.hora_inicio).slice(0, 5)) + " " : "") +
          esc(e.titulo) + "</span>";
      }).join("") +
      (doDia.length > 3
        ? '<span class="cal-mais">+' + (doDia.length - 3) + " outro(s)</span>" : "") +
      "</button>";
  }
  return '<div class="cartao cal-wrap">' +
    '<div class="cal-topo">' +
      '<button class="btn btn-small btn-ghost" data-cal-nav="-1">← Mês anterior</button>' +
      "<strong>" + MESES[mes] + " de " + ano + "</strong>" +
      '<span><button class="btn btn-small btn-ghost" data-cal-nav="0">Hoje</button> ' +
      '<button class="btn btn-small btn-ghost" data-cal-nav="1">Próximo mês →</button></span>' +
    "</div>" +
    '<div class="cal-semana">' +
      ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map(function (d) {
        return "<span>" + d + "</span>";
      }).join("") + "</div>" +
    '<div class="cal-grade">' + celulas + "</div>" +
    '<div class="muted" style="margin-top:8px">' +
      '<span class="cal-legenda cal-legenda-geral"></span> evento geral da UMESPA · ' +
      '<span class="cal-legenda cal-legenda-gremio"></span> evento de grêmio. ' +
      "Clique num dia para ver os eventos dele.</div>" +
    "</div>";
}

function formularioEventoHTML(gremioId, geral) {
  return '<form class="cartao" data-form-evento="' + (geral ? "geral" : gremioId) + '">' +
    "<h3>" + (geral ? "Cadastrar evento/reunião geral da UMESPA"
                    : "Cadastrar evento/reunião do grêmio") + "</h3>" +
    (geral
      ? '<p class="muted">Evento geral aparece no calendário de todos os grêmios ' +
        "(encontro de presidentes, COMEB, formação, festa...).</p>"
      : '<p class="muted">O evento aparece no calendário do seu grêmio e no ' +
        "painel da UMESPA.</p>") +
    '<div class="form-grid">' +
      '<div class="larga"><label>Título *</label><input name="titulo" required ' +
        'placeholder="Ex.: Assembleia de início do ano, torneio interclasses..."></div>' +
      '<div><label>Tipo</label><select name="tipo">' +
        opcoes(ROTULOS.tipoEvento, geral ? "reuniao" : "evento") + "</select></div>" +
      '<div><label>Categoria</label><select name="categoria">' +
        opcoes(ROTULOS.categoriaEvento, geral ? "presidentes" : "atividade") + "</select></div>" +
      '<div><label>Data *</label><input name="data_evento" type="date" required value="' +
        esc(estado.calDia || hoje()) + '"></div>' +
      '<div><label>Hora de início</label><input name="hora_inicio" type="time"></div>' +
      '<div><label>Hora de fim</label><input name="hora_fim" type="time"></div>' +
      '<div><label>Local</label><input name="local" placeholder="Ex.: auditório da escola"></div>' +
      '<div class="larga"><label>Descrição / pauta</label>' +
        '<textarea name="descricao" rows="2"></textarea></div>' +
      '<div class="larga"><label>Participantes</label><input name="participantes" ' +
        'placeholder="Ex.: diretoria completa, presidentes dos grêmios..."></div>' +
      (podeEventoGeral() && gremioId && !geral
        ? '<div class="larga"><label style="font-weight:400">' +
          '<input type="checkbox" name="geral" style="width:auto"> ' +
          "É evento geral da UMESPA (todos os grêmios veem)</label></div>"
        : "") +
    "</div>" +
    '<button class="btn btn-primary" type="submit" style="margin-top:14px">Cadastrar no calendário</button></form>';
}

function listaEventosHTML(eventos, mostrarOrigem) {
  const proximos = eventos.filter(function (e) { return e.data_evento >= hoje(); });
  const passados = eventos.filter(function (e) { return e.data_evento < hoje(); }).reverse();
  let html = "";
  if (estado.calDia) {
    const doDia = eventos.filter(function (e) {
      return String(e.data_evento).slice(0, 10) === estado.calDia;
    });
    html += '<div class="cartao" style="margin-top:14px"><h3>Eventos de ' +
      fmtData(estado.calDia) + " (" + doDia.length + ")</h3>";
    if (!doDia.length) html += '<div class="vazio">Nenhum evento neste dia.</div>';
    html += doDia.map(function (e) { return itemEvento(e, mostrarOrigem); }).join("") + "</div>";
  }
  html += '<div class="cartao" style="margin-top:14px"><h3>Próximos eventos e reuniões (' +
    proximos.length + ")</h3>";
  if (!proximos.length) html += '<div class="vazio">Nenhum evento marcado.</div>';
  html += proximos.map(function (e) { return itemEvento(e, mostrarOrigem); }).join("") + "</div>";
  if (passados.length) {
    html += '<div class="cartao" style="margin-top:14px"><h3>Eventos anteriores</h3>' +
      passados.slice(0, 10).map(function (e) { return itemEvento(e, mostrarOrigem); }).join("") +
      "</div>";
  }
  return html;
}

function secaoCalendarioGeral() {
  const eventos = eventosVisiveis(null);
  return '<div class="secao-titulo"><h2>Calendário de eventos e reuniões</h2></div>' +
    calendarioMensalHTML(eventos) +
    '<div style="margin-top:14px">' + formularioEventoHTML(null, true) + "</div>" +
    listaEventosHTML(eventos, true);
}

function abaCalendario(caixa, g) {
  const eventos = eventosVisiveis(g.id);
  let html = calendarioMensalHTML(eventos) + '<div style="margin-top:14px">' +
    (podeEventos(g.id)
      ? formularioEventoHTML(g.id, false)
      : '<div class="cartao"><h3>Calendário</h3><p class="muted">Eventos e reuniões ' +
        "do grêmio e eventos gerais da UMESPA. Quem cadastra pelo grêmio é o " +
        "presidente ou o secretário.</p></div>") +
    "</div>" + listaEventosHTML(eventos, true);
  caixa.innerHTML = html;
  ligarEventos(caixa, g.id);
}

function ligarEventos(raiz, gremioId) {
  raiz.querySelectorAll("[data-cal-nav]").forEach(function (b) {
    b.addEventListener("click", function () {
      const passo = parseInt(b.getAttribute("data-cal-nav"), 10);
      if (passo === 0) {
        estado.calRef = hoje().slice(0, 7);
        estado.calDia = hoje();
      } else {
        if (!estado.calRef) estado.calRef = hoje().slice(0, 7);
        const d = new Date(parseInt(estado.calRef.slice(0, 4), 10),
          parseInt(estado.calRef.slice(5, 7), 10) - 1 + passo, 1);
        estado.calRef = d.getFullYear() + "-" +
          String(d.getMonth() + 1).padStart(2, "0");
      }
      render();
    });
  });
  raiz.querySelectorAll("[data-cal-dia]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.calDia = b.getAttribute("data-cal-dia");
      estado.calRef = estado.calDia.slice(0, 7);
      render();
    });
  });

  raiz.querySelectorAll("[data-form-evento]").forEach(function (form) {
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      const alvo = form.getAttribute("data-form-evento");
      const geral = alvo === "geral" ||
        (form.elements.geral && form.elements.geral.checked);
      try {
        await db.inserir("eventos", {
          gremio_id: geral ? null : (alvo || gremioId),
          titulo: campo(form, "titulo"), tipo: campo(form, "tipo"),
          categoria: campo(form, "categoria"),
          data_evento: campo(form, "data_evento"),
          hora_inicio: campo(form, "hora_inicio") || null,
          hora_fim: campo(form, "hora_fim") || null,
          local: campo(form, "local") || null,
          descricao: campo(form, "descricao") || null,
          participantes: campo(form, "participantes") || null,
          criado_por: MODO_DEMO ? null : estado.usuario.id,
        });
        estado.calDia = campo(form, "data_evento");
        estado.calRef = estado.calDia.slice(0, 7);
        await carregarDados();
        toast(geral ? "Evento geral cadastrado." : "Evento cadastrado no calendário.");
        render();
      } catch (e) { toast(e.message); }
    });
  });

  raiz.querySelectorAll("[data-evento-ata]").forEach(function (b) {
    b.addEventListener("click", function () {
      const id = b.getAttribute("data-evento-ata");
      const e = estado.eventos.find(function (x) { return x.id === id; });
      const alvo = document.getElementById("ata-evento-" + id);
      if (!alvo || !e) return;
      alvo.innerHTML =
        '<form class="cartao" style="margin:8px 0" data-form-ata-evento="' + id + '">' +
        "<strong>Ata/resumo — " + esc(e.titulo) + "</strong>" +
        '<label>Participantes</label><input name="participantes" value="' +
          esc(e.participantes || "") + '">' +
        '<label>Ata / resumo do que foi decidido</label>' +
        '<textarea name="ata_resumo" rows="4">' + esc(e.ata_resumo || "") + "</textarea>" +
        '<button class="btn btn-primary btn-small" type="submit" style="margin-top:12px">Salvar ata</button>' +
        "</form>";
      alvo.querySelector("form").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        const form = ev.target;
        try {
          await db.atualizar("eventos", id, {
            participantes: campo(form, "participantes") || null,
            ata_resumo: campo(form, "ata_resumo") || null,
          });
          await carregarDados();
          toast("Ata/resumo salvo.");
          render();
        } catch (err) { toast(err.message); }
      });
    });
  });

  raiz.querySelectorAll("[data-evento-excluir]").forEach(function (b) {
    b.addEventListener("click", async function () {
      if (!confirm("Excluir este evento do calendário?")) return;
      try {
        await db.excluir("eventos", b.getAttribute("data-evento-excluir"));
        await carregarDados();
        toast("Evento excluído.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

/* ---------- Solicitações de ofício ---------- */
/* Grêmio (presidente/secretário) solicita; Secretaria-Geral da UMESPA
   (ou presidência) responde com status, número e arquivo/link. */

function itemOficio(o, g) {
  const gerir = podeGerirOficios();
  let html = '<div class="item"><div><strong>' + esc(o.assunto) + "</strong> " +
    seloStatus("oficio", o.status) +
    (!gerir && !o.vista_pelo_gremio && o.status !== "recebida"
      ? " " + selo("Resposta nova", "selo-amarelo") : "") +
    '<div class="muted">' + esc(nomeGremio(o.gremio_id)) +
    " · para " + esc(o.destinatario) +
    " · solicitado em " + fmtData(o.criado_em) +
    (o.prazo_desejado ? " · prazo desejado " + fmtData(o.prazo_desejado) : "") +
    "</div>" +
    (o.finalidade ? "<div><strong>Finalidade:</strong> " + esc(o.finalidade) + "</div>" : "") +
    (o.texto_base ? '<div class="muted"><strong>Texto/base:</strong> ' + esc(o.texto_base) + "</div>" : "") +
    (o.numero_oficio ? "<div><strong>Ofício nº " + esc(o.numero_oficio) + "</strong></div>" : "") +
    (o.resposta ? "<div><strong>Resposta da UMESPA:</strong> " + esc(o.resposta) + "</div>" : "") +
    (o.arquivo_path ? '<div class="muted">Ofício emitido anexado</div>' : "") +
    (o.link_oficio
      ? '<div><a href="' + esc(o.link_oficio) + '" target="_blank" rel="noopener">Baixar/abrir o ofício emitido</a></div>'
      : "") +
    '</div><div class="acoes">' +
    (o.arquivo_path && !MODO_DEMO
      ? '<button class="btn btn-small btn-primary" data-ver-arquivo="oficios" data-caminho="' +
        esc(o.arquivo_path) + '">Baixar ofício</button>' : "") +
    (!gerir && !o.vista_pelo_gremio && o.status !== "recebida"
      ? '<button class="btn btn-small" data-oficio-vista="' + o.id + '">Marcar como vista</button>'
      : "") +
    (gerir
      ? '<button class="btn btn-small" data-oficio-responder="' + o.id + '">Responder</button>'
      : "") +
    "</div></div>" +
    '<div id="resposta-oficio-' + o.id + '"></div>';
  return html;
}

function abaOficios(caixa, g) {
  const lista = estado.solicitacoes.filter(function (o) { return o.gremio_id === g.id; });
  const solicitar = podeSolicitarOficio(g.id) && !ehUmespa();
  let html = solicitar
    ? '<form class="cartao" id="form-oficio"><h3>Solicitar ofício à UMESPA</h3>' +
      '<p class="muted">Precisa de um ofício da UMESPA para a direção da escola, ' +
      "secretaria, órgão público ou parceiro? Solicite aqui: a Secretaria-Geral " +
      "recebe, elabora e devolve o ofício emitido nesta mesma aba.</p>" +
      '<div class="form-grid">' +
        '<div class="larga"><label>Assunto *</label><input name="assunto" required ' +
          'placeholder="Ex.: Solicitação de espaço para assembleia estudantil"></div>' +
        '<div class="larga"><label>Destinatário / órgão *</label><input name="destinatario" required ' +
          'placeholder="Ex.: Direção do Colégio Estadual ..."></div>' +
        '<div class="larga"><label>Finalidade *</label><textarea name="finalidade" rows="2" required ' +
          'placeholder="Para que o ofício será usado"></textarea></div>' +
        '<div><label>Prazo desejado</label><input name="prazo_desejado" type="date"></div>' +
        '<div class="larga"><label>Texto/base (opcional)</label>' +
          '<textarea name="texto_base" rows="4" ' +
          'placeholder="Se já tiver uma minuta ou os pontos que o ofício deve conter, cole aqui"></textarea></div>' +
      "</div>" +
      '<button class="btn btn-primary" type="submit" style="margin-top:14px">Enviar solicitação</button></form>'
    : '<div class="cartao"><h3>Solicitações de ofício</h3>' +
      '<p class="muted">Pasta da Secretaria-Geral da UMESPA: responda cada ' +
      "solicitação com o status, o número do ofício e o arquivo ou link do " +
      "ofício emitido. O grêmio acompanha e baixa por aqui.</p></div>";

  html += '<div class="cartao" style="margin-top:14px"><h3>Solicitações (' +
    lista.length + ")</h3>";
  if (!lista.length) html += '<div class="vazio">Nenhuma solicitação de ofício ainda.</div>';
  html += lista.map(function (o) { return itemOficio(o, g); }).join("") + "</div>";
  caixa.innerHTML = html;
  ligarVerArquivo(caixa);

  const formOficio = document.getElementById("form-oficio");
  if (formOficio) formOficio.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const form = ev.target;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await db.inserir("solicitacoes_oficio", {
        gremio_id: g.id, assunto: campo(form, "assunto"),
        destinatario: campo(form, "destinatario"),
        finalidade: campo(form, "finalidade"),
        prazo_desejado: campo(form, "prazo_desejado") || null,
        texto_base: campo(form, "texto_base") || null,
        status: "recebida", vista_pelo_gremio: true,
        solicitado_por: MODO_DEMO ? null : estado.usuario.id,
      });
      await carregarDados();
      toast("Solicitação enviada à Secretaria-Geral da UMESPA.");
      render();
    } catch (e) { toast(e.message); btn.disabled = false; }
  });

  caixa.querySelectorAll("[data-oficio-vista]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.atualizar("solicitacoes_oficio", b.getAttribute("data-oficio-vista"),
          { vista_pelo_gremio: true });
        await carregarDados();
        render();
      } catch (e) { toast(e.message); }
    });
  });

  caixa.querySelectorAll("[data-oficio-responder]").forEach(function (b) {
    b.addEventListener("click", function () {
      const id = b.getAttribute("data-oficio-responder");
      const o = estado.solicitacoes.find(function (x) { return x.id === id; });
      const alvo = document.getElementById("resposta-oficio-" + id);
      if (!alvo || !o) return;
      alvo.innerHTML =
        '<form class="cartao" style="margin:8px 0" data-form-resposta-oficio="' + id + '">' +
        "<strong>Responder solicitação — " + esc(o.assunto) + "</strong>" +
        '<div class="form-grid">' +
          '<div><label>Status</label><select name="status">' +
            opcoes(ROTULOS.oficio, o.status) + "</select></div>" +
          '<div><label>Número do ofício</label><input name="numero_oficio" ' +
            'placeholder="Ex.: 012/2027" value="' + esc(o.numero_oficio || "") + '"></div>' +
          '<div><label>Arquivo do ofício emitido (PDF/foto)</label>' +
            '<input name="arquivo" type="file" accept="image/*,.pdf"></div>' +
          '<div><label>Ou link do ofício</label><input name="link_oficio" type="url" ' +
            'placeholder="https://..." value="' + esc(o.link_oficio || "") + '"></div>' +
          '<div class="larga"><label>Resposta / observação para o grêmio</label>' +
            '<textarea name="resposta" rows="3">' + esc(o.resposta || "") + "</textarea></div>" +
        "</div>" +
        '<button class="btn btn-primary btn-small" type="submit" style="margin-top:12px">Salvar resposta</button>' +
        "</form>";
      alvo.querySelector("form").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        const form = ev.target;
        const btn = form.querySelector("button[type=submit]");
        btn.disabled = true;
        try {
          const arquivo = form.elements.arquivo.files[0] || null;
          const caminho = arquivo
            ? await db.enviarArquivo("oficios", o.gremio_id, arquivo)
            : o.arquivo_path;
          await db.atualizar("solicitacoes_oficio", id, {
            status: campo(form, "status"),
            numero_oficio: campo(form, "numero_oficio") || null,
            arquivo_path: caminho,
            link_oficio: campo(form, "link_oficio") || null,
            resposta: campo(form, "resposta") || null,
            vista_pelo_gremio: false,
            respondido_por: MODO_DEMO ? null : estado.usuario.id,
          });
          await carregarDados();
          toast("Resposta salva. O grêmio já pode ver e baixar.");
          render();
        } catch (e) { toast(e.message); btn.disabled = false; }
      });
    });
  });
}

/* ---------- Modelos prontos (ofício, ata, declaração, convocação) ---------- */
/* Preenche a partir dos dados do grêmio; gera texto para copiar,
   baixar (.txt) ou imprimir/salvar em PDF pelo navegador. */

const MODELOS = {
  oficio: "Ofício",
  ata: "Ata de reunião",
  declaracao: "Declaração",
  convocacao: "Convocação",
};

function dataExtenso(iso) {
  const p = String(iso || hoje()).slice(0, 10).split("-");
  return parseInt(p[2], 10) + " de " + MESES[parseInt(p[1], 10) - 1] +
    " de " + p[0];
}

function montarModelo(tipo, g, f) {
  const presidente = presidenteDe(g.id);
  const cab = (g.sigla ? g.sigla + " — " : "") + g.nome + "\n" +
    g.escola + " — Paulo Afonso/BA\n" +
    (g.email_gremio ? g.email_gremio + "\n" : "") +
    "Filiado à União Municipal dos Estudantes de Paulo Afonso — UMESPA\n";
  const localData = "Paulo Afonso/BA, " + dataExtenso(f.data) + ".";
  const assinatura = "\n\n_________________________________\n" +
    presidente + "\nPresidente(a) do " + (g.sigla || g.nome) + "\n";
  if (tipo === "oficio") {
    return cab + "\nOFÍCIO Nº " + (f.numero || "___/____") + "\n\n" + localData +
      "\n\nA " + (f.destinatario || "[destinatário]") +
      "\n\nAssunto: " + (f.assunto || "[assunto]") +
      "\n\nPrezado(a) senhor(a),\n\n" +
      (f.texto || "Vimos, por meio deste, solicitar [descreva o pedido], " +
        "para [finalidade].") +
      "\n\nCertos de contar com a atenção de Vossa Senhoria, agradecemos " +
      "antecipadamente e colocamo-nos à disposição para esclarecimentos." +
      "\n\nAtenciosamente," + assinatura;
  }
  if (tipo === "ata") {
    return cab + "\nATA DE REUNIÃO\n\n" +
      "Aos " + dataExtenso(f.data) + ", às " + (f.hora || "__h__") +
      ", no(a) " + (f.local || "[local]") + ", reuniu-se a diretoria do " +
      g.nome + ", com a presença de " + (f.participantes || "[participantes]") +
      ", sob a presidência de " + presidente + ".\n\nPauta: " +
      (f.assunto || "[pauta]") + ".\n\nDeliberações:\n" +
      (f.texto || "1. [primeira deliberação]\n2. [segunda deliberação]") +
      "\n\nNada mais havendo a tratar, encerrou-se a reunião, e eu, " +
      (f.secretario || "[secretário(a)]") +
      ", lavrei a presente ata, que segue assinada." + assinatura +
      "\n_________________________________\n" +
      (f.secretario || "[secretário(a)]") + "\nSecretário(a) Geral\n";
  }
  if (tipo === "declaracao") {
    return cab + "\nDECLARAÇÃO\n\n" +
      "Declaro, para os devidos fins, que " + (f.nome || "[nome completo]") +
      " " + (f.texto ||
        "exerce a função de [cargo] na diretoria deste grêmio estudantil, " +
        "no mandato vigente") + ".\n\n" + localData + assinatura;
  }
  return cab + "\nCONVOCAÇÃO\n\n" +
    "O(A) presidente do " + g.nome + ", " + presidente +
    ", convoca " + (f.destinatario || "a diretoria e os estudantes") +
    " para reunião a realizar-se no dia " + dataExtenso(f.data) +
    ", às " + (f.hora || "__h__") + ", no(a) " + (f.local || "[local]") +
    ", com a seguinte pauta: " + (f.assunto || "[pauta]") + ".\n\n" +
    (f.texto || "A presença de todos é importante para as decisões do grêmio.") +
    "\n\n" + localData + assinatura;
}

function baixarTexto(nomeArquivo, texto) {
  const blob = new Blob([texto], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
}

function imprimirPDF(titulo, texto) {
  const w = window.open("", "_blank");
  if (!w) { toast("Permita pop-ups para gerar o PDF."); return; }
  w.document.write("<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">" +
    "<title>" + esc(titulo) + "</title><style>" +
    "body{font-family:Georgia,serif;max-width:720px;margin:40px auto;" +
    "padding:0 24px;line-height:1.6;color:#111}" +
    "pre{white-space:pre-wrap;font-family:inherit;font-size:15px}" +
    ".topo{border-bottom:3px solid #d90101;padding-bottom:8px;margin-bottom:24px}" +
    "</style></head><body><div class=\"topo\"><strong>UMESPA</strong> — " +
    "União Municipal dos Estudantes de Paulo Afonso</div><pre>" +
    esc(texto) + "</pre><script>window.onload=function(){window.print()}<\/script>" +
    "</body></html>");
  w.document.close();
}

function abaModelos(caixa, g) {
  const tipo = estado.modeloTipo || "oficio";
  const secretario = (estado.diretoria.find(function (d) {
    return d.gremio_id === g.id && d.atual && d.cargo === "Secretário(a) Geral";
  }) || {}).nome_ocupante || "";
  const camposPorTipo = {
    oficio: [["numero", "Número do ofício", "Ex.: 012/2027"],
             ["destinatario", "Destinatário", "Ex.: Direção do " + g.escola],
             ["assunto", "Assunto", ""],
             ["texto", "Texto do pedido", "Descreva o pedido e a finalidade"]],
    ata: [["hora", "Hora", "14h00"], ["local", "Local", ""],
          ["participantes", "Participantes", ""],
          ["assunto", "Pauta", ""], ["secretario", "Secretário(a) que lavra a ata", ""],
          ["texto", "Deliberações (uma por linha)", ""]],
    declaracao: [["nome", "Nome de quem a declaração trata", ""],
                 ["texto", "Texto da declaração", "exerce a função de..."]],
    convocacao: [["destinatario", "Quem está sendo convocado", "a diretoria e os estudantes"],
                 ["hora", "Hora", "14h00"], ["local", "Local", ""],
                 ["assunto", "Pauta", ""], ["texto", "Texto complementar", ""]],
  };
  let html = '<div class="cartao"><h3>Modelos prontos</h3>' +
    '<p class="muted">Escolha o modelo, confira os campos — já vêm preenchidos ' +
    "com os dados do grêmio — e gere o texto para copiar, baixar ou " +
    "imprimir/salvar em PDF. Depois é só assinar.</p>" +
    '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap">' +
    Object.keys(MODELOS).map(function (t) {
      return '<button class="btn btn-small' + (t === tipo ? " btn-primary" : "") +
        '" data-modelo-tipo="' + t + '">' + MODELOS[t] + "</button>";
    }).join("") + "</div>" +
    '<form id="form-modelo" style="margin-top:8px"><div class="form-grid">' +
    '<div><label>Data</label><input name="data" type="date" value="' + hoje() + '"></div>' +
    camposPorTipo[tipo].map(function (c) {
      const valor = c[0] === "secretario" ? secretario : "";
      const longo = c[0] === "texto" || c[0] === "participantes";
      return '<div class="' + (longo ? "larga" : "") + '"><label>' + c[1] + "</label>" +
        (longo
          ? '<textarea name="' + c[0] + '" rows="3" placeholder="' + esc(c[2]) + '">' +
            esc(valor) + "</textarea>"
          : '<input name="' + c[0] + '" placeholder="' + esc(c[2]) +
            '" value="' + esc(valor) + '">') + "</div>";
    }).join("") +
    "</div>" +
    '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn btn-primary" type="submit">Gerar texto</button>' +
      '<button class="btn" type="button" id="modelo-copiar">Copiar</button>' +
      '<button class="btn" type="button" id="modelo-baixar">Baixar texto (.txt)</button>' +
      '<button class="btn" type="button" id="modelo-pdf">Imprimir / salvar PDF</button>' +
    "</div></form>" +
    '<label style="margin-top:16px">Texto gerado (pode editar antes de baixar)</label>' +
    '<textarea id="modelo-texto" rows="18" style="font-family:Georgia,serif"></textarea>' +
    "</div>";
  caixa.innerHTML = html;

  const form = document.getElementById("form-modelo");
  const area = document.getElementById("modelo-texto");
  function gerar() {
    const f = { data: campo(form, "data") || hoje() };
    camposPorTipo[tipo].forEach(function (c) { f[c[0]] = campo(form, c[0]); });
    area.value = montarModelo(tipo, g, f);
    return area.value;
  }
  gerar();
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    gerar();
    toast("Texto gerado a partir dos dados do grêmio.");
  });
  caixa.querySelectorAll("[data-modelo-tipo]").forEach(function (b) {
    b.addEventListener("click", function () {
      estado.modeloTipo = b.getAttribute("data-modelo-tipo");
      render();
    });
  });
  document.getElementById("modelo-copiar").addEventListener("click", async function () {
    try {
      await navigator.clipboard.writeText(area.value);
      toast("Texto copiado.");
    } catch (e) {
      area.select();
      toast("Selecione o texto e copie manualmente.");
    }
  });
  document.getElementById("modelo-baixar").addEventListener("click", function () {
    baixarTexto(tipo + "-" + (g.sigla || "gremio").toLowerCase() + "-" +
      hoje() + ".txt", area.value);
  });
  document.getElementById("modelo-pdf").addEventListener("click", function () {
    imprimirPDF(MODELOS[tipo] + " — " + (g.sigla || g.nome), area.value);
  });
}

/* ---------- Relatório mensal automático da UMESPA ---------- */

function dadosRelatorioMensal(ref) {
  const noMes = function (iso) { return mesRef(iso) === ref; };
  return {
    ref: ref,
    demandasNovas: estado.demandas.filter(function (d) { return noMes(d.criado_em); }),
    demandasAbertas: estado.demandas.filter(function (d) { return d.status !== "resolvida"; }),
    demandasResolvidasMes: estado.demandas.filter(function (d) {
      return d.status === "resolvida" && noMes(d.resolvida_em || d.atualizado_em);
    }),
    eventos: estado.eventos.filter(function (e) { return noMes(e.data_evento); }),
    relatorios: estado.relatorios.filter(function (r) { return noMes(r.data_atividade); }),
    prestacoes: estado.prestacoes.filter(function (p) {
      return mesRef(p.periodo_inicio) <= ref && mesRef(p.periodo_fim) >= ref;
    }),
    oficios: estado.solicitacoes.filter(function (o) { return noMes(o.criado_em); }),
    comunicados: estado.comunicados.filter(function (c) { return noMes(c.criado_em); }),
    semRelatorio: estado.gremios.filter(function (g) { return !relatorioDoMes(g.id, ref); }),
    semPrestacao: estado.gremios.filter(function (g) { return !prestacaoDoMes(g.id, ref); }),
  };
}

function textoRelatorioMensal(ref) {
  const d = dadosRelatorioMensal(ref);
  const linhas = [
    "RELATÓRIO MENSAL DA UMESPA — " + nomeMes(ref).toUpperCase(),
    "União Municipal dos Estudantes de Paulo Afonso",
    "Gerado automaticamente pelo Portal dos Grêmios em " + fmtData(hoje()),
    "",
    "RESUMO",
    "- Grêmios filiados: " + estado.gremios.length,
    "- Demandas novas no mês: " + d.demandasNovas.length +
      " · resolvidas no mês: " + d.demandasResolvidasMes.length +
      " · abertas hoje: " + d.demandasAbertas.length,
    "- Eventos e reuniões no mês: " + d.eventos.length,
    "- Relatórios de atividades: " + d.relatorios.length,
    "- Prestações de contas do período: " + d.prestacoes.length,
    "- Solicitações de ofício: " + d.oficios.length,
    "- Comunicados publicados: " + d.comunicados.length,
    "",
    "DEMANDAS NOVAS",
  ];
  d.demandasNovas.forEach(function (x) {
    linhas.push("- [" + nomeGremio(x.gremio_id) + "] " + x.titulo +
      " (" + (ROTULOS.demanda[x.status] || x.status) + ")");
  });
  if (!d.demandasNovas.length) linhas.push("- Nenhuma.");
  linhas.push("", "EVENTOS E REUNIÕES");
  d.eventos.forEach(function (e) {
    linhas.push("- " + fmtData(e.data_evento) + " — " + e.titulo +
      " (" + (e.gremio_id ? nomeGremio(e.gremio_id) : "UMESPA, geral") + ")");
  });
  if (!d.eventos.length) linhas.push("- Nenhum.");
  linhas.push("", "RELATÓRIOS DE ATIVIDADES");
  d.relatorios.forEach(function (r) {
    linhas.push("- [" + nomeGremio(r.gremio_id) + "] " + r.titulo +
      " (" + fmtData(r.data_atividade) +
      (r.publico_alcancado ? ", " + r.publico_alcancado + " pessoas" : "") + ")");
  });
  if (!d.relatorios.length) linhas.push("- Nenhum.");
  linhas.push("", "PRESTAÇÕES DE CONTAS");
  d.prestacoes.forEach(function (p) {
    linhas.push("- [" + nomeGremio(p.gremio_id) + "] " +
      fmtData(p.periodo_inicio) + " a " + fmtData(p.periodo_fim) +
      " · saldo " + fmtMoeda(p.saldo) +
      " (" + (ROTULOS.prestacao[p.status] || p.status) + ")");
  });
  if (!d.prestacoes.length) linhas.push("- Nenhuma.");
  linhas.push("", "SOLICITAÇÕES DE OFÍCIO");
  d.oficios.forEach(function (o) {
    linhas.push("- [" + nomeGremio(o.gremio_id) + "] " + o.assunto +
      " (" + (ROTULOS.oficio[o.status] || o.status) + ")");
  });
  if (!d.oficios.length) linhas.push("- Nenhuma.");
  linhas.push("", "PENDÊNCIAS DO MÊS",
    "- Sem relatório: " +
      (d.semRelatorio.map(function (g) { return g.sigla || g.nome; }).join(", ") || "nenhum"),
    "- Sem prestação: " +
      (d.semPrestacao.map(function (g) { return g.sigla || g.nome; }).join(", ") || "nenhum"));
  return linhas.join("\n");
}

function csvRelatorioMensal(ref) {
  const d = dadosRelatorioMensal(ref);
  const escCsv = function (v) {
    return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  };
  const linhas = [["tipo", "gremio", "titulo", "data", "situacao", "detalhe"]
    .map(escCsv).join(";")];
  d.demandasNovas.forEach(function (x) {
    linhas.push(["demanda", nomeGremio(x.gremio_id), x.titulo,
      String(x.criado_em).slice(0, 10), x.status, x.descricao || ""].map(escCsv).join(";"));
  });
  d.eventos.forEach(function (e) {
    linhas.push(["evento", e.gremio_id ? nomeGremio(e.gremio_id) : "UMESPA",
      e.titulo, e.data_evento, e.tipo, e.local || ""].map(escCsv).join(";"));
  });
  d.relatorios.forEach(function (r) {
    linhas.push(["relatorio", nomeGremio(r.gremio_id), r.titulo,
      r.data_atividade, r.status, r.pasta || ""].map(escCsv).join(";"));
  });
  d.prestacoes.forEach(function (p) {
    linhas.push(["prestacao", nomeGremio(p.gremio_id),
      p.periodo_inicio + " a " + p.periodo_fim, p.periodo_fim, p.status,
      "saldo " + p.saldo].map(escCsv).join(";"));
  });
  d.oficios.forEach(function (o) {
    linhas.push(["oficio", nomeGremio(o.gremio_id), o.assunto,
      String(o.criado_em).slice(0, 10), o.status, o.destinatario].map(escCsv).join(";"));
  });
  return linhas.join("\n");
}

function secaoRelatorioMensal() {
  if (!ehUmespa()) return "";
  const ref = estado.relMes || mesAtual();
  const d = dadosRelatorioMensal(ref);
  const meses = [];
  for (let i = 0; i < 12; i++) meses.push(deslocaMes(mesAtual(), -i));
  return '<div class="secao-titulo"><h2>Relatório mensal da UMESPA</h2></div>' +
    '<div class="cartao">' +
    '<p class="muted">Gerado automaticamente dos lançamentos do portal: ' +
    "demandas, eventos, relatórios, prestações e ofícios do mês.</p>" +
    '<div class="form-grid"><div><label>Mês</label>' +
    '<select id="rel-mes">' +
    meses.map(function (m) {
      return '<option value="' + m + '"' + (m === ref ? " selected" : "") + ">" +
        nomeMes(m) + "</option>";
    }).join("") + "</select></div></div>" +
    '<div class="grade grade-4" style="margin-top:12px">' +
      cartaoNumero("Demandas novas", d.demandasNovas.length, d.demandasAbertas.length + " abertas hoje") +
      cartaoNumero("Eventos", d.eventos.length, "no mês") +
      cartaoNumero("Relatórios", d.relatorios.length, d.semRelatorio.length + " grêmio(s) sem relatório") +
      cartaoNumero("Prestações", d.prestacoes.length, d.semPrestacao.length + " grêmio(s) sem prestação") +
    "</div>" +
    '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn btn-small" data-relatorio-baixar="texto">Baixar relatório (.txt)</button>' +
      '<button class="btn btn-small" data-relatorio-baixar="csv">Exportar planilha (.csv)</button>' +
      '<button class="btn btn-small" data-relatorio-baixar="pdf">Imprimir / salvar PDF</button>' +
    "</div></div>";
}

function ligarRelatorioMensal(raiz) {
  const sel = raiz.querySelector("#rel-mes");
  if (sel) sel.addEventListener("change", function () {
    estado.relMes = sel.value;
    render();
  });
  raiz.querySelectorAll("[data-relatorio-baixar]").forEach(function (b) {
    b.addEventListener("click", function () {
      const ref = estado.relMes || mesAtual();
      const tipo = b.getAttribute("data-relatorio-baixar");
      if (tipo === "csv")
        baixarTexto("relatorio-umespa-" + ref + ".csv", csvRelatorioMensal(ref));
      else if (tipo === "pdf")
        imprimirPDF("Relatório mensal da UMESPA — " + nomeMes(ref),
          textoRelatorioMensal(ref));
      else
        baixarTexto("relatorio-umespa-" + ref + ".txt", textoRelatorioMensal(ref));
    });
  });
}

/* ---------- Comunicados da UMESPA ---------- */

function itemComunicado(c) {
  const lido = estado.leituras.some(function (l) {
    return l.comunicado_id === c.id && l.profile_id === estado.usuario.id;
  });
  const totalLeituras = estado.leituras.filter(function (l) {
    return l.comunicado_id === c.id;
  }).length;
  return '<div class="item"><div><strong>' + esc(c.titulo) + "</strong> " +
    (podePublicarComunicado()
      ? selo(totalLeituras + " leitura(s)", "selo-azul")
      : lido ? selo("Lido", "selo-verde") : selo("Novo", "selo-amarelo")) +
    '<div class="muted">UMESPA · ' + fmtData(c.criado_em) + "</div>" +
    "<div>" + esc(c.texto).replace(/\n/g, "<br>") + "</div>" +
    '</div><div class="acoes">' +
    (!podePublicarComunicado() && !lido
      ? '<button class="btn btn-small btn-primary" data-comunicado-lido="' + c.id + '">Marcar como lido</button>'
      : "") +
    (podePublicarComunicado()
      ? '<button class="btn btn-small btn-ghost" data-comunicado-excluir="' + c.id + '">Excluir</button>'
      : "") +
    "</div></div>";
}

function secaoComunicados(comFormulario, limite) {
  const lista = limite ? estado.comunicados.slice(0, limite) : estado.comunicados;
  let html = '<div class="secao-titulo"><h2>Comunicados da UMESPA</h2></div>';
  if (comFormulario && podePublicarComunicado()) {
    html += '<form class="cartao" data-form-comunicado="1" style="margin-bottom:14px">' +
      "<h3>Publicar comunicado</h3>" +
      '<p class="muted">Todos os grêmios veem ao entrar no portal, sem depender de WhatsApp.</p>' +
      '<label>Título *</label><input name="titulo" required>' +
      '<label>Texto *</label><textarea name="texto" rows="4" required></textarea>' +
      '<button class="btn btn-primary" type="submit" style="margin-top:14px">Publicar para todos os grêmios</button></form>';
  }
  html += '<div class="cartao">';
  if (!lista.length) html += '<div class="vazio">Nenhum comunicado publicado ainda.</div>';
  html += lista.map(itemComunicado).join("") + "</div>";
  return html;
}

function abaComunicados(caixa, g) {
  caixa.innerHTML = secaoComunicados(podePublicarComunicado(), 0);
  ligarComunicados(caixa);
}

function ligarComunicados(raiz) {
  raiz.querySelectorAll("[data-form-comunicado]").forEach(function (form) {
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      try {
        await db.inserir("comunicados", {
          titulo: campo(form, "titulo"), texto: campo(form, "texto"),
          criado_por: MODO_DEMO ? null : estado.usuario.id,
        });
        await carregarDados();
        toast("Comunicado publicado para todos os grêmios.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
  raiz.querySelectorAll("[data-comunicado-lido]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        await db.inserir("leitura_comunicados", {
          comunicado_id: b.getAttribute("data-comunicado-lido"),
          profile_id: estado.usuario.id,
          gremio_id: estado.usuario.gremio_id || null,
          lido_em: new Date().toISOString(),
        });
        await carregarDados();
        toast("Marcado como lido.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
  raiz.querySelectorAll("[data-comunicado-excluir]").forEach(function (b) {
    b.addEventListener("click", async function () {
      if (!confirm("Excluir este comunicado?")) return;
      try {
        await db.excluir("comunicados", b.getAttribute("data-comunicado-excluir"));
        await carregarDados();
        toast("Comunicado excluído.");
        render();
      } catch (e) { toast(e.message); }
    });
  });
}

function ligarVerArquivo(caixa) {
  caixa.querySelectorAll("[data-ver-arquivo]").forEach(function (b) {
    b.addEventListener("click", async function () {
      try {
        const url = await db.linkArquivo(
          b.getAttribute("data-ver-arquivo"), b.getAttribute("data-caminho"));
        if (url) window.open(url, "_blank", "noopener");
      } catch (e) { toast(e.message); }
    });
  });
}

/* ============================================================
   Início
   ============================================================ */

(async function iniciar() {
  const tipoLink = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("type");
  if (!MODO_DEMO && (tipoLink === "invite" || tipoLink === "recovery")) {
    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) { telaDefinirSenha(); return; }
    } catch (e) { /* segue para o login */ }
  }
  try {
    estado.usuario = await db.usuarioAtual();
    if (estado.usuario && estado.usuario.trocar_senha) {
      telaDefinirSenha("Primeiro acesso: defina sua senha pessoal para continuar.", "ok");
      return;
    }
    if (estado.usuario) await carregarDados();
  } catch (e) {
    estado.usuario = null;
    telaLogin(e.message, "erro");
    return;
  }
  render();
})();

// ============================================================
// Configuração do Portal dos Grêmios — UMESPA
// ------------------------------------------------------------
// Para conectar ao Supabase de verdade:
//   1. Crie o projeto gratuito em https://supabase.com
//   2. Rode o arquivo supabase/schema.sql no SQL Editor
//   3. Em Settings > API, copie a "Project URL" e a chave "anon public"
//   4. Cole os dois valores abaixo, substituindo os placeholders
//
// Enquanto os placeholders estiverem aqui, o portal abre em
// MODO DEMONSTRAÇÃO: dados de exemplo em memória, sem conta real,
// para testar as telas. Nada é salvo de verdade nesse modo.
//
// ATENÇÃO: a chave "anon" é pública por desenho (a segurança vem
// das políticas RLS do banco). NUNCA cole aqui a chave
// "service_role" — ela ignora a segurança e não pode ir para o site.
// ============================================================

window.UMESPA_CONFIG = {
  SUPABASE_URL: "https://vystyiopdupmutzftryi.supabase.co",        // ex.: https://abcdefgh.supabase.co
  SUPABASE_ANON_KEY: "sb_publishable_xehooh7z_H39BgpdVyYQRw_fG83RsQT",    // chave "anon public" do projeto
};

/* BH Merece · configuração pública do site
   Tudo aqui é público. NUNCA coloque a chave service_role/secret neste arquivo.
   - supabaseUrl / anonKey: os mesmos de ../assets/supabase-config.js (projeto brasa-site).
   - funcao: Edge Function "abaixo-assinado" (serve todas as campanhas).
   - campanha: slug em campanhas.campanhas.
   - turnstileSiteKey: chave PÚBLICA do Cloudflare Turnstile (gratuito). Vazio = sem o desafio
     (a Edge Function só exige o Turnstile quando TURNSTILE_SECRET_KEY estiver configurada). */
window.BHM_CONFIG = {
  supabaseUrl: 'https://yfmhzitrowczpewhmvdw.supabase.co',
  anonKey: 'sb_publishable_JjUQramG4QDnkiPiRUMU7w_8CpKCUZ1',
  funcao: 'https://yfmhzitrowczpewhmvdw.supabase.co/functions/v1/abaixo-assinado',
  campanha: 'bhmerece',
  siteUrl: 'https://bhmerece.brasamov.com.br',
  turnstileSiteKey: '',
};

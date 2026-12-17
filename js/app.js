// BH Merece · página do abaixo-assinado
import { UFS, mascaraTelefone, validarAssinatura } from './validacao.js';

const CFG = window.BHM_CONFIG;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = new Intl.NumberFormat('pt-BR');
const fmtPct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const abertoEm = Date.now();
const guardar = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} };
const ler = (k) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } };

/* ---------------- origem (UTM do primeiro acesso da sessão) ----------------
   Fica só neste navegador e vai junto com a assinatura. Nada é enviado a ferramentas de analytics. */
const origem = (() => {
  const salvo = ler('bhm_origem');
  if (salvo) return salvo;
  const q = new URLSearchParams(location.search);
  let referencia = null;
  try { if (document.referrer) { const h = new URL(document.referrer).hostname; if (h !== location.hostname) referencia = h; } } catch {}
  const o = { utm_source: q.get('utm_source'), utm_medium: q.get('utm_medium'), utm_campaign: q.get('utm_campaign'), utm_content: q.get('utm_content'), referencia };
  guardar('bhm_origem', o);
  return o;
})();

/* ---------------- utilidades ---------------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('is-on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('is-on'), 3200);
}
function aviso(titulo, texto) {
  $('#aviso-titulo').textContent = titulo; $('#aviso-texto').textContent = texto;
  const d = $('#aviso');
  if (d.showModal) d.showModal(); else alert(`${titulo}\n\n${texto}`);
}
$$('dialog [data-fechar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

async function chamarFuncao(corpo) {
  const r = await fetch(CFG.funcao, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: CFG.anonKey },
    body: JSON.stringify({ campanha: CFG.campanha, ...corpo }),
  });
  let j = {};
  try { j = await r.json(); } catch {}
  return { status: r.status, ...j };
}
async function rpcPublico(nome, args) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: CFG.anonKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${nome}: HTTP ${r.status}`);
  return r.json();
}
function contar(el, de, ate, ms = 1500) {
  if (reduzMovimento || ate === de) { el.textContent = fmt.format(ate); return; }
  const t0 = performance.now();
  const passo = (t) => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4);
    el.textContent = fmt.format(Math.round(de + (ate - de) * e));
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/* ---------------- topo, entradas e botão fixo ---------------- */
const topo = $('#topo');
const hero = $('.hero');
new IntersectionObserver(([e]) => topo.classList.toggle('is-solid', !e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' }).observe(hero);
const ioRv = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); ioRv.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
$$('.rv').forEach((el) => ioRv.observe(el));
{
  const fab = $('#fab');
  const visiveis = new Set();
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
    fab.classList.toggle('is-on', visiveis.size === 0);
  });
  [$('#cta-principal'), $('#assinar'), $('#rodape')].forEach((el) => io.observe(el));
}

/* ---------------- placar (com cache curto para poupar o Supabase) ---------------- */
const CACHE_PLACAR_MS = 30_000;
let placar = null, mostrado = 0;
async function carregarPlacar({ forcar = false } = {}) {
  const box = $('#placar');
  try {
    let p = ler('bhm_placar');
    if (forcar || !p || Date.now() - p.lido > CACHE_PLACAR_MS) {
      p = await rpcPublico('cmp_placar', { p_slug: CFG.campanha });
      if (!p) throw new Error('campanha não encontrada');
      p.lido = Date.now();
      guardar('bhm_placar', p);
    }
    placar = p;
    box.classList.remove('is-erro');
    contar($('#placar-total'), mostrado, p.total); mostrado = p.total;
    $('#placar-meta').textContent = fmt.format(p.meta);
    const pct = Math.min(100, (p.total / p.meta) * 100);
    $('#placar-barra i').style.width = `${p.total > 0 ? Math.max(pct, 1) : 0}%`;
    $('#placar-barra').setAttribute('aria-valuenow', pct.toFixed(1));
    $('#placar-pct').textContent = `${fmtPct.format(pct)}% da meta`;
    const faltam = p.meta - p.total;
    $('#placar-faltam').textContent = p.aberta === false
      ? 'Este abaixo-assinado foi encerrado. Obrigado a todas as pessoas que assinaram.'
      : faltam > 0 ? `Faltam ${fmt.format(faltam)} ${faltam === 1 ? 'assinatura' : 'assinaturas'} para alcançarmos nossa meta.`
        : 'Meta alcançada! Continue assinando e compartilhando: cada assinatura fortalece a cobrança.';
    if (p.texto_versao) $('#doc-versao').textContent = p.texto_versao;
    if (p.aberta === false) fecharFormulario();
  } catch (e) {
    console.error(e);
    box.classList.add('is-erro');
    if (!placar) $('#placar-faltam').textContent = 'Não foi possível carregar o placar agora. Você ainda pode assinar normalmente.';
  } finally {
    box.setAttribute('aria-busy', 'false');
  }
}
carregarPlacar();
setInterval(() => { if (document.visibilityState === 'visible') carregarPlacar(); }, 60_000);

function fecharFormulario() {
  const f = $('#form');
  if (f.dataset.fechado) return;
  f.dataset.fechado = '1';
  $$('input, select, button', f).forEach((el) => (el.disabled = true));
  $('#form-status').textContent = 'Este abaixo-assinado não está recebendo novas assinaturas.';
  $('#fab').remove();
}

/* ---------------- transparência ---------------- */
const STATUS_ETAPA = { prevista: 'Prevista', em_andamento: 'Em andamento', concluida: 'Concluída' };
const TIPO_ATU = { noticia: 'Atualização', documento: 'Documento', protocolo: 'Protocolo', resposta_oficial: 'Resposta oficial' };
const fmtData = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
function pintarEtapas() { $$('#linha li').forEach((li) => { $('.st', li).textContent = STATUS_ETAPA[li.dataset.status]; }); }
pintarEtapas();
async function carregarTransparencia() {
  try {
    const t = await rpcPublico('cmp_transparencia', { p_slug: CFG.campanha });
    if (!t) return;
    for (const e of t.etapas) {
      const li = $(`#linha li[data-ordem="${e.ordem}"]`);
      if (!li) continue;
      li.dataset.status = e.status;
      $('h3', li).textContent = e.titulo; $('p', li).textContent = e.descricao;
    }
    pintarEtapas();
    if (!t.atualizacoes.length) return;
    const ul = $('#atu-lista'); ul.innerHTML = '';
    for (const a of t.atualizacoes) {
      const li = document.createElement('li');
      li.innerHTML = '<span class="atu-meta"></span><b class="atu-tit"></b>';
      $('.atu-meta', li).textContent = `${TIPO_ATU[a.tipo] || 'Atualização'} · ${fmtData(a.data)}${a.etapa ? ` · etapa ${String(a.etapa).padStart(2, '0')}` : ''}`;
      $('.atu-tit', li).textContent = a.titulo;
      if (a.texto) { const p = document.createElement('p'); p.className = 'atu-txt'; p.textContent = a.texto; li.appendChild(p); }
      if (a.link_url && /^https:\/\//i.test(a.link_url)) {
        const l = document.createElement('a');
        l.className = 'atu-link'; l.href = a.link_url; l.target = '_blank'; l.rel = 'noopener';
        l.innerHTML = '<svg aria-hidden="true"><use href="#i-doc" /></svg><span></span>';
        $('span', l).textContent = 'Abrir documento';
        li.appendChild(l);
      }
      ul.appendChild(li);
    }
  } catch (e) { console.error(e); }
}
new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); carregarTransparencia(); } }, { rootMargin: '400px' }).observe($('#depois'));

/* ---------------- formulário: estados, cidades, máscara e rascunho ---------------- */
const form = $('#form');
const selUf = $('#f-uf');
selUf.innerHTML = Object.entries(UFS).sort((a, b) => a[1][0].localeCompare(b[1][0], 'pt-BR'))
  .map(([sigla, [nome]]) => `<option value="${sigla}">${nome}</option>`).join('');
selUf.value = 'MG';

let municipios = null;
const carregarMunicipios = () => (municipios ??= fetch('data/municipios.json').then((r) => r.json()).catch(() => ({})));
async function preencherCidades() {
  const lista = (await carregarMunicipios())[selUf.value] || [];
  $('#l-cidades').innerHTML = lista.map(([, nome]) => `<option value="${nome.replace(/"/g, '&quot;')}"></option>`).join('');
}
async function codigoIbge() {
  const lista = (await carregarMunicipios())[selUf.value] || [];
  const alvo = form.elements.cidade.value.trim().toLocaleLowerCase('pt-BR');
  return lista.find(([, n]) => n.toLocaleLowerCase('pt-BR') === alvo)?.[0] ?? null;
}
$('#f-cidade').addEventListener('focus', preencherCidades, { once: true });
selUf.addEventListener('change', () => {
  // se a pessoa trocou de estado e a cidade ainda é a sugerida, limpa para ela escolher
  if (form.elements.cidade.value === 'Belo Horizonte' && selUf.value !== 'MG') form.elements.cidade.value = '';
  preencherCidades();
});

$('#f-tel').addEventListener('input', (e) => {
  const el = e.target, fim = el.selectionEnd === el.value.length;
  el.value = mascaraTelefone(el.value);
  if (fim) el.setSelectionRange(el.value.length, el.value.length);
});

// rascunho na sessão: se a página recarregar ou der erro, nada se perde (só nesta aba)
const CAMPOS_RASCUNHO = ['nome', 'email', 'telefone', 'uf', 'cidade', 'bairro', 'relacao'];
{
  const r = ler('bhm_rascunho');
  if (r) CAMPOS_RASCUNHO.forEach((k) => { if (r[k]) form.elements[k].value = r[k]; });
  form.addEventListener('input', () => guardar('bhm_rascunho', Object.fromEntries(CAMPOS_RASCUNHO.map((k) => [k, form.elements[k].value]))));
}

/* ---------------- Turnstile (só se configurado) ---------------- */
const ts = { pronto: null, id: undefined };
function prepararTurnstile() {
  if (!CFG.turnstileSiteKey) return Promise.resolve(null);
  ts.pronto ??= new Promise((ok) => {
    window.bhmTurnstile = () => ok(window.turnstile);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=bhmTurnstile';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  });
  return ts.pronto;
}
async function tokenTurnstile() {
  const t = await prepararTurnstile();
  if (!t) return null;
  if (ts.id === undefined) ts.id = t.render('#ts-assinar', { sitekey: CFG.turnstileSiteKey, appearance: 'interaction-only', language: 'pt-br', theme: 'light' });
  for (let i = 0; i < 100; i++) {
    const tok = t.getResponse(ts.id);
    if (tok) return tok;
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}
form.addEventListener('focusin', () => { prepararTurnstile().then((t) => t && tokenTurnstile()); }, { once: true });

/* ---------------- erros por campo ---------------- */
function mostrarErros(erros) {
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  $$('.erro', form).forEach((el) => (el.textContent = ''));
  let primeiro = null;
  for (const [campo, msg] of Object.entries(erros || {})) {
    const p = $(`#e-${campo}`);
    if (p) p.textContent = msg;
    const input = form.elements[campo];
    if (input) { input.setAttribute('aria-invalid', 'true'); primeiro ??= input; }
  }
  if (primeiro) { primeiro.focus({ preventScroll: true }); primeiro.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' }); }
}

/* ---------------- assinatura ---------------- */
let ultimoEnvio = null;
async function lerForm() {
  const el = form.elements;
  return {
    nome: el.nome.value, email: el.email.value, telefone: el.telefone.value, uf: el.uf.value,
    cidade: el.cidade.value, municipio_ibge: await codigoIbge(), bairro: el.bairro.value, relacao: el.relacao.value,
    consentimento_peticao: el.consentimento_peticao.checked,
    consentimento_atualizacoes: el.consentimento_atualizacoes.checked,
    consentimento_brasa: el.consentimento_brasa.checked,
  };
}

async function enviarAssinatura(dados, { botao, status }) {
  const textoBotao = botao.innerHTML;
  botao.disabled = true;
  botao.innerHTML = '<span class="spin" aria-hidden="true"></span> Enviando…';
  status.classList.remove('is-erro'); status.textContent = '';
  try {
    const espera = 2600 - (Date.now() - abertoEm);
    if (espera > 0) await new Promise((r) => setTimeout(r, espera));
    const turn = await tokenTurnstile();
    if (CFG.turnstileSiteKey && !turn) throw Object.assign(new Error(), { mensagem: 'Não conseguimos verificar que você não é um robô. Recarregue a página e tente de novo.' });
    const r = await chamarFuncao({ acao: 'assinar', ...dados, origem, site_web: form.elements.site_web.value, t_ms: Date.now() - abertoEm, turnstile: turn });
    if (window.turnstile && ts.id !== undefined) window.turnstile.reset(ts.id);
    if (r.ok) return true;
    if (r.erro === 'validacao') { mostrarErros(r.campos); return false; }
    if (r.erro === 'fechada') fecharFormulario();
    throw Object.assign(new Error(), { mensagem: r.mensagem || 'Algo deu errado. Tente de novo em alguns minutos.' });
  } catch (e) {
    status.classList.add('is-erro');
    status.textContent = e.mensagem || 'Sem conexão. Confira sua internet e tente de novo. Seus dados continuam preenchidos.';
    return false;
  } finally {
    botao.disabled = false;
    botao.innerHTML = textoBotao;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = await lerForm();
  const v = validarAssinatura(dados);
  if (!v.ok) { mostrarErros(v.erros); return; }
  mostrarErros({});
  const ok = await enviarAssinatura(dados, { botao: $('#btn-assinar'), status: $('#form-status') });
  if (!ok) return;
  ultimoEnvio = { dados, em: Date.now() };
  form.hidden = true;
  const env = $('#enviado');
  $('#enviado-email').textContent = v.dados.email;
  env.hidden = false;
  env.focus({ preventScroll: true });
  env.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' });
});

$('#btn-reenviar').addEventListener('click', async () => {
  const st = $('#enviado-status');
  if (!ultimoEnvio) return;
  const falta = 60 - Math.round((Date.now() - ultimoEnvio.em) / 1000);
  if (falta > 0) { st.classList.remove('is-erro'); st.textContent = `Aguarde ${falta} segundos para reenviar.`; return; }
  const ok = await enviarAssinatura(ultimoEnvio.dados, { botao: $('#btn-reenviar'), status: st });
  if (ok) { ultimoEnvio.em = Date.now(); st.classList.remove('is-erro'); st.textContent = 'Reenviamos. Confira a caixa de entrada e o spam.'; }
});
$('#btn-corrigir').addEventListener('click', () => {
  $('#enviado').hidden = true; form.hidden = false;
  form.elements.email.focus(); form.elements.email.select();
});

/* ---------------- compartilhar ---------------- */
// links com UTM: assim o painel mostra de qual rede veio cada nova assinatura
const LINK = {
  whatsapp: `${CFG.siteUrl}/?utm_source=whatsapp&utm_medium=share&utm_campaign=bhmerece`,
  x: `${CFG.siteUrl}/?utm_source=x&utm_medium=social&utm_campaign=bhmerece`,
  facebook: `${CFG.siteUrl}/?utm_source=facebook&utm_medium=share&utm_campaign=bhmerece`,
  nativo: `${CFG.siteUrl}/?utm_source=compartilhar&utm_medium=nativo&utm_campaign=bhmerece`,
  copiado: `${CFG.siteUrl}/?utm_source=link&utm_medium=copiado&utm_campaign=bhmerece`,
  tres: `${CFG.siteUrl}/?utm_source=whatsapp&utm_medium=share&utm_campaign=bhmerece&utm_content=mais3`,
};
const MSG_WA = (url) => `Acabei de assinar um abaixo-assinado por um transporte público melhor em Belo Horizonte e por condições dignas de trabalho para os motoristas.\n\nQuem utiliza e quem trabalha no transporte merece respeito.\n\nAssine também:\n\n${url}`;
const MSG_X = 'BH merece um transporte digno. Assinei o abaixo-assinado por melhores condições para passageiros e motoristas de ônibus.\n\nAssine também:';

function prepararCompartilhar() {
  $('#sh-wa').href = `https://wa.me/?text=${encodeURIComponent(MSG_WA(LINK.whatsapp))}`;
  $('#sh-x').href = `https://x.com/intent/post?text=${encodeURIComponent(MSG_X)}&url=${encodeURIComponent(LINK.x)}`;
  $('#sh-fb').href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(LINK.facebook)}`;
  const nat = $('#sh-nativo');
  nat.hidden = !navigator.share;
  nat.onclick = () => navigator.share({ title: 'BH Merece um Transporte Digno', text: MSG_WA('').trim(), url: LINK.nativo }).catch(() => {});
  $('#sh-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(LINK.copiado); toast('Link copiado. Agora é só colar onde quiser.'); }
    catch { prompt('Copie o link:', LINK.copiado); }
  };
  let enviados = 0;
  $('#sh-3').onclick = async () => {
    const url = LINK.tres;
    if (navigator.share) {
      try { await navigator.share({ title: 'BH Merece um Transporte Digno', text: MSG_WA('').trim(), url }); } catch { return; }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(MSG_WA(url))}`, '_blank', 'noopener');
    }
    enviados = Math.min(3, enviados + 1);
    $$('.tres i').forEach((i, n) => i.classList.toggle('on', n < enviados));
    $('#sh-3-status').textContent = enviados < 3 ? `${enviados} de 3. Mande para mais ${3 - enviados}!` : 'Três pessoas convidadas. Obrigado por espalhar!';
  };
}

function abrirSucesso({ titulo, texto } = {}) {
  prepararCompartilhar();
  if (titulo) $('#suc-titulo').textContent = titulo;
  if (texto) $('#suc-txt').textContent = texto;
  const s = $('#sucesso');
  s.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#suc-fechar').focus();
  const fechar = () => { s.hidden = true; document.body.style.overflow = ''; };
  $('#suc-fechar').onclick = fechar;
  s.onkeydown = (e) => { if (e.key === 'Escape') fechar(); };
}

async function mostrarPlacarNoSucesso() {
  await carregarPlacar({ forcar: true });
  if (!placar) return;
  const el = $('#suc-placar');
  el.hidden = false;
  el.innerHTML = `Já somos <b></b> pessoas. Faltam <span></span> para a meta de <span></span>.`;
  $('b', el).textContent = fmt.format(placar.total);
  const [faltam, meta] = $$('span', el);
  faltam.textContent = fmt.format(Math.max(0, placar.meta - placar.total));
  meta.textContent = fmt.format(placar.meta);
  if (placar.total >= placar.meta) el.innerHTML = `Já somos <b>${fmt.format(placar.total)}</b> pessoas. Meta alcançada!`;
}

/* ---------------- confirmação pelo link do e-mail ---------------- */
function limparUrl(...chaves) {
  const u = new URL(location.href);
  chaves.forEach((k) => u.searchParams.delete(k));
  history.replaceState(null, '', u.pathname + u.search + u.hash);
}

async function tratarConfirmacao(token) {
  limparUrl('confirmar');
  try {
    const r = await chamarFuncao({ acao: 'confirmar', token });
    if (r.ok) {
      try { sessionStorage.removeItem('bhm_rascunho'); } catch {}
      abrirSucesso({
        titulo: 'Você faz parte dessa mudança.',
        texto: r.resultado === 'ja_confirmada'
          ? 'Sua assinatura já estava registrada e continua valendo. Agora precisamos fazer essa mobilização chegar a mais pessoas.'
          : 'Sua assinatura foi registrada. Agora precisamos fazer essa mobilização chegar a mais pessoas.',
      });
      mostrarPlacarNoSucesso();
      if (r.descadastro) {
        const d = $('#suc-desc');
        const base = `${location.pathname}?descadastrar=${r.descadastro.id}`;
        d.hidden = false;
        d.innerHTML = `Mudou de ideia sobre receber mensagens? <a href="${base}&tipo=atualizacoes&sig=${r.descadastro.sig_atualizacoes}">Parar atualizações da mobilização</a> · <a href="${base}&tipo=brasa&sig=${r.descadastro.sig_brasa}">Parar comunicações do Brasa</a>. Sua assinatura continua valendo.`;
      }
      return;
    }
    if (r.resultado === 'expirado') aviso('Este link venceu', 'O link de confirmação vale por 7 dias. Preencha o formulário de novo com o mesmo e-mail: enviaremos um link novo.');
    else if (r.erro === 'limite') aviso('Muitas tentativas', r.mensagem);
    else aviso('Link inválido', 'Não encontramos esta confirmação. Use o link do e-mail mais recente ou assine de novo com o mesmo e-mail.');
  } catch {
    aviso('Sem conexão', 'Não foi possível confirmar agora. Abra o link do e-mail de novo em instantes.');
  }
}

async function tratarDescadastro(q) {
  const id = q.get('descadastrar'), tipo = q.get('tipo'), sig = q.get('sig');
  limparUrl('descadastrar', 'tipo', 'sig');
  try {
    const r = await chamarFuncao({ acao: 'descadastrar', id, tipo, sig });
    if (r.ok) aviso('Pronto', tipo === 'brasa'
      ? 'Você não vai mais receber comunicações do Movimento Brasa. Sua assinatura continua valendo.'
      : 'Você não vai mais receber atualizações desta mobilização. Sua assinatura continua valendo.');
    else aviso('Link inválido', 'Não foi possível concluir. Se preferir, escreva para o contato do Aviso de Privacidade.');
  } catch { aviso('Sem conexão', 'Tente abrir o link de novo em instantes.'); }
}

{
  const q = new URLSearchParams(location.search);
  if (q.get('confirmar')) tratarConfirmacao(q.get('confirmar'));
  else if (q.get('descadastrar')) tratarDescadastro(q);
  else if (location.hash === '#compartilhar') {
    abrirSucesso({ titulo: 'Chame mais gente.', texto: 'Cada nova assinatura fortalece a cobrança por um transporte digno em Belo Horizonte.' });
    mostrarPlacarNoSucesso();
  }
}

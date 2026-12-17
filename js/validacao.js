// Plataforma de abaixo-assinados do Movimento Brasa · validação compartilhada
// O MESMO arquivo existe em bhmerece/js/validacao.js (navegador) e em
// supabase/functions/abaixo-assinado/validacao.js (Edge Function).
// O teste testes/campanhas-validacao.test.mjs falha se as cópias ficarem diferentes.

export const UFS = {
  AC: ['Acre', 12], AL: ['Alagoas', 27], AP: ['Amapá', 16], AM: ['Amazonas', 13], BA: ['Bahia', 29],
  CE: ['Ceará', 23], DF: ['Distrito Federal', 53], ES: ['Espírito Santo', 32], GO: ['Goiás', 52],
  MA: ['Maranhão', 21], MT: ['Mato Grosso', 51], MS: ['Mato Grosso do Sul', 50], MG: ['Minas Gerais', 31],
  PA: ['Pará', 15], PB: ['Paraíba', 25], PR: ['Paraná', 41], PE: ['Pernambuco', 26], PI: ['Piauí', 22],
  RJ: ['Rio de Janeiro', 33], RN: ['Rio Grande do Norte', 24], RS: ['Rio Grande do Sul', 43],
  RO: ['Rondônia', 11], RR: ['Roraima', 14], SC: ['Santa Catarina', 42], SP: ['São Paulo', 35],
  SE: ['Sergipe', 28], TO: ['Tocantins', 17],
};

// DDDs em uso no Brasil (Anatel)
const DDDS = new Set([11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99]);

const limpar = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

export const normalizarEmail = (v) => String(v ?? '').trim().toLowerCase();

export function emailValido(v) {
  const e = normalizarEmail(v);
  if (e.length < 6 || e.length > 254) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/.test(e)) return false;
  const [local] = e.split('@');
  return local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..');
}

export function nomeValido(v) {
  const n = limpar(v);
  return n.length >= 3 && n.length <= 120 && (n.match(/\p{L}/gu) || []).length >= 3
    && n.includes(' ') && !/[<>{}\[\]\\\/@]|https?:/i.test(n);
}

export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');

// Aceita (31) 98765-4321, 31987654321, +55 31 98765-4321, (31) 3456-7890
export function normalizarTelefone(v) {
  let d = soDigitos(v);
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length > 11 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d;
}

export function telefoneValido(v) {
  const d = normalizarTelefone(v);
  if (!/^\d{10,11}$/.test(d)) return false;
  if (!DDDS.has(Number(d.slice(0, 2)))) return false;
  if (d.length === 11) return d[2] === '9';      // celular
  return /[2-5]/.test(d[2]);                     // fixo
}

// Máscara enquanto digita: (31) 98765-4321
export function mascaraTelefone(v) {
  const d = normalizarTelefone(v).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2), r = d.slice(2);
  if (r.length <= 4) return `(${ddd}) ${r}`;
  if (d.length <= 10) return `(${ddd}) ${r.slice(0, 4)}-${r.slice(4)}`;
  return `(${ddd}) ${r.slice(0, 5)}-${r.slice(5)}`;
}

export function municipioDaUf(codigo, uf) {
  const c = Number(codigo);
  return Number.isInteger(c) && c >= 1100000 && c <= 5399999 && !!UFS[uf] && Math.floor(c / 100000) === UFS[uf][1];
}

export function limparUtm(v) {
  const s = String(v ?? '').toLowerCase().trim().slice(0, 60);
  return /^[a-z0-9._-]+$/.test(s) ? s : null;
}

export const slugValido = (v) => typeof v === 'string' && /^[a-z0-9-]{2,40}$/.test(v);

const textoCurto = (v, max) => {
  const s = limpar(v);
  return s && s.length <= max && !/[<>{}]|https?:/i.test(s) && /\p{L}/u.test(s) ? s : null;
};

// Valida e normaliza a assinatura. Devolve { ok, dados, erros }.
// Campos que não estão aqui (CPF, RG, endereço...) são descartados.
export function validarAssinatura(entrada, { exigeTelefone = true } = {}) {
  const e = entrada || {};
  const erros = {};
  const dados = {
    nome: limpar(e.nome).slice(0, 120),
    email: normalizarEmail(e.email),
    telefone: null, uf: null, cidade: null, municipio_ibge: null, bairro: null, relacao: null,
    consentimento_peticao: e.consentimento_peticao === true,
    consentimento_atualizacoes: e.consentimento_atualizacoes === true,
    consentimento_brasa: e.consentimento_brasa === true,
  };
  if (!nomeValido(e.nome)) erros.nome = 'Escreva seu nome completo (nome e sobrenome).';
  if (!emailValido(e.email)) erros.email = 'Confira o e-mail. Exemplo: nome@gmail.com';
  if (limpar(e.telefone)) {
    if (telefoneValido(e.telefone)) dados.telefone = normalizarTelefone(e.telefone);
    else erros.telefone = 'Use DDD e número, como (31) 98765-4321.';
  } else if (exigeTelefone) erros.telefone = 'Informe seu telefone com WhatsApp e DDD.';
  const uf = limpar(e.uf).toUpperCase();
  if (UFS[uf]) dados.uf = uf; else erros.uf = 'Escolha o estado.';
  dados.cidade = textoCurto(e.cidade, 80);
  if (!dados.cidade || dados.cidade.length < 2) { dados.cidade = null; erros.cidade = 'Informe a cidade.'; }
  if (e.municipio_ibge !== undefined && e.municipio_ibge !== null && e.municipio_ibge !== '') {
    if (dados.uf && municipioDaUf(e.municipio_ibge, dados.uf)) dados.municipio_ibge = Number(e.municipio_ibge);
  }
  if (limpar(e.bairro)) {
    dados.bairro = textoCurto(e.bairro, 80);
    if (!dados.bairro) erros.bairro = 'Use até 80 caracteres, sem links.';
  }
  if (limpar(e.relacao)) {
    if (/^[a-z_]{2,40}$/.test(e.relacao)) dados.relacao = e.relacao; else erros.relacao = 'Escolha uma opção da lista.';
  }
  if (!dados.consentimento_peticao) erros.consentimento_peticao = 'Para assinar, marque que leu e apoia o abaixo-assinado.';
  return { ok: Object.keys(erros).length === 0, dados, erros };
}

export const primeiroNome = (n) => limpar(n).split(' ')[0] || '';

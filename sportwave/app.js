/* Sport Wave — app de vendas e gestão (PWA para iPhone)
 * Tudo roda no aparelho: os dados ficam salvos no próprio iPhone (localStorage).
 * Faça backups em Mais › Backup.
 */
'use strict';

/* ============================== Utilidades ============================== */
const KEY = 'sportwave_db_v1';
const $ = (s, el = document) => el.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fm = v => BRL.format(+v || 0);
const r2 = v => Math.round((+v || 0) * 100) / 100;
const num = v => {
  if (typeof v === 'number') return v;
  v = String(v ?? '').trim().replace(/[R$\s]/g, '');
  if (!v) return 0;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
};
const mv = v => (v === '' || v == null) ? '' : String(r2(v)).replace('.', ',');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const z2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + z2(d.getMonth() + 1) + '-' + z2(d.getDate());
const today = () => iso(new Date());
const dt = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => {
  const d = dt(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};
const diffDays = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const fd = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
const fds = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const fdt = ts => { const d = new Date(ts); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const match = (txt, q) => semAcento(txt).toLowerCase().includes(semAcento(q).toLowerCase());
const onlyDigits = s => String(s || '').replace(/\D/g, '');
const initials = s => String(s || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* ============================== Banco de dados ============================== */
const parceladoPadrao = () => { const o = {}; for (let n = 2; n <= 12; n++) o[n] = r2(4.59 + (n - 2) * 0.75); return o; };
const DEFAULT_CFG = {
  loja: { nome: 'Sport Wave', cnpj: '', telefone: '', instagram: '@sportwave', endereco: '', cidade: '' },
  pix: { chave: '', nome: 'SPORT WAVE', cidade: 'SAO PAULO' },
  taxas: { pix: 0, debito: 1.99, credito1: 3.49, parcelado: parceladoPadrao(), link: 4.99, boletoFixo: 3.49 },
  juros: { semJurosAte: 3, taxaMes: 2.99, multa: 2, moraMes: 1 },
  maxParcelas: 12, crediarioMax: 6, estoqueMinimo: 2, metaMensal: 20000, prazoBoleto: 3,
};
function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k in over) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') out[k] = deepMerge(base[k], over[k]);
    else out[k] = over[k];
  }
  return out;
}
function emptyDB() {
  return { versao: 1, seq: 0, cfg: structuredClone(DEFAULT_CFG), produtos: [], clientes: [], vendas: [], lanc: [], despesas: [], cupons: [], mov: [] };
}
function loadDB() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyDB();
    const d = JSON.parse(raw);
    const e = emptyDB();
    for (const k of Object.keys(e)) if (d[k] === undefined) d[k] = e[k];
    d.cfg = deepMerge(DEFAULT_CFG, d.cfg || {});
    return d;
  } catch (err) { console.error(err); return emptyDB(); }
}
let db = loadDB();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('⚠️ Memória cheia: faça um backup e remova fotos grandes'); }
}
const P = id => db.produtos.find(x => x.id === id);
const C = id => db.clientes.find(x => x.id === id);
const V = id => db.vendas.find(x => x.id === id);

/* ============================== Pagamentos ============================== */
const FORMAS = {
  pix:       { nome: 'Pix', ic: '⚡', desc: 'Na hora, sem taxa' },
  dinheiro:  { nome: 'Dinheiro', ic: '💵', desc: 'Calcula o troco' },
  debito:    { nome: 'Débito', ic: '💳', desc: 'Cai em 1 dia' },
  credito:   { nome: 'Crédito', ic: '💳', desc: 'Até 12x na maquininha' },
  link:      { nome: 'Link de pagamento', ic: '🔗', desc: 'Venda online / Instagram' },
  boleto:    { nome: 'Boleto', ic: '🧾', desc: 'Vencimento em dias' },
  crediario: { nome: 'Crediário', ic: '📒', desc: 'Carnê da loja (fiado)' },
};
const CANAIS = { loja: 'Loja física', instagram: 'Instagram', whatsapp: 'WhatsApp', site: 'Site', marketplace: 'Marketplace', outro: 'Outro' };
const STATUS_PEDIDO = {
  concluido: ['Concluído', 'good'], a_enviar: ['A enviar', 'warn'], enviado: ['Enviado', ''], entregue: ['Entregue', 'good'], cancelado: ['Cancelado', 'bad'],
};
const CAT_DESP = ['Mercadoria / Fornecedor', 'Aluguel', 'Salários / Comissões', 'Marketing / Anúncios', 'Impostos (DAS/MEI)', 'Energia / Água / Internet', 'Frete / Correios', 'Embalagens', 'Sistema / Apps', 'Outros'];

function taxaPct(forma, n) {
  const t = db.cfg.taxas;
  switch (forma) {
    case 'pix': return num(t.pix);
    case 'debito': return num(t.debito);
    case 'credito': return n <= 1 ? num(t.credito1) : num(t.parcelado[n] ?? t.parcelado[12]);
    case 'link': return num(t.link);
    default: return 0;
  }
}
const parcelavel = f => f === 'credito' || f === 'link' || f === 'crediario';
const maxParc = f => f === 'crediario' ? db.cfg.crediarioMax : (parcelavel(f) ? db.cfg.maxParcelas : 1);

/** Calcula parcelas, juros para o cliente, taxa da maquininha e o líquido da loja. */
function calcPag(valor, forma, n = 1, entrada = 0) {
  n = Math.max(1, Math.min(n || 1, maxParc(forma)));
  entrada = forma === 'crediario' ? Math.min(Math.max(0, entrada), valor) : 0;
  const financiado = r2(valor - entrada);
  let parcela = financiado / n, totalParc = financiado, comJuros = false;
  const j = db.cfg.juros;
  if (parcelavel(forma) && n > num(j.semJurosAte) && num(j.taxaMes) > 0) {
    const i = num(j.taxaMes) / 100;
    parcela = financiado * i / (1 - Math.pow(1 + i, -n));
    totalParc = parcela * n; comJuros = true;
  }
  parcela = r2(parcela); totalParc = r2(parcela * n);
  const totalCliente = r2(entrada + totalParc);
  const pct = taxaPct(forma, n);
  const taxa = r2(totalCliente * pct / 100 + (forma === 'boleto' ? num(db.cfg.taxas.boletoFixo) : 0));
  return { forma, n, entrada, parcela, comJuros, juros: r2(totalCliente - valor), totalCliente, pct, taxa, liquido: r2(totalCliente - taxa) };
}
function descPag(pg) {
  const f = FORMAS[pg.forma]?.nome || pg.forma;
  if (pg.n > 1) return `${f} ${pg.entrada ? `entrada ${fm(pg.entrada)} + ` : ''}${pg.n}x de ${fm(pg.parcela)} ${pg.comJuros ? 'com juros' : 'sem juros'}`;
  return f;
}

/* Lançamentos (contas a receber) */
const recebido = l => l.status === 'pago' || (l.auto && l.status !== 'cancelado' && l.vencimento <= today());
const atrasado = l => l.origem === 'cliente' && l.status === 'aberto' && l.vencimento < today();
function valorAtualizado(l) {
  if (!atrasado(l)) return l.valor;
  const dias = diffDays(l.vencimento, today());
  const j = db.cfg.juros;
  return r2(l.valor * (1 + num(j.multa) / 100) + l.valor * (num(j.moraMes) / 100 / 30) * dias);
}
function gerarLancamentos(v) {
  const pg = v.pagamento, base = v.dia, L = [];
  const add = o => L.push({ id: uid(), vendaId: v.id, clienteId: v.clienteId || null, status: 'aberto', pagoEm: null, auto: false, ...o });
  const liq = r2(pg.liquido);
  switch (pg.forma) {
    case 'pix': case 'dinheiro':
      add({ origem: 'caixa', forma: pg.forma, parcela: 1, de: 1, valor: liq, vencimento: base, status: 'pago', pagoEm: base, valorPago: liq }); break;
    case 'debito':
      add({ origem: 'operadora', forma: pg.forma, parcela: 1, de: 1, valor: liq, vencimento: addDays(base, 1), auto: true }); break;
    case 'credito': case 'link': {
      const p = r2(liq / pg.n);
      for (let k = 1; k <= pg.n; k++) add({ origem: 'operadora', forma: pg.forma, parcela: k, de: pg.n, valor: k === pg.n ? r2(liq - p * (pg.n - 1)) : p, vencimento: addDays(base, 30 * k), auto: true });
      break;
    }
    case 'boleto':
      add({ origem: 'cliente', forma: 'boleto', parcela: 1, de: 1, valor: liq, vencimento: addDays(base, num(db.cfg.prazoBoleto) || 3) }); break;
    case 'crediario':
      if (pg.entrada > 0) add({ origem: 'caixa', forma: 'entrada', parcela: 0, de: pg.n, valor: pg.entrada, vencimento: base, status: 'pago', pagoEm: base, valorPago: pg.entrada });
      for (let k = 1; k <= pg.n; k++) add({ origem: 'cliente', forma: 'crediario', parcela: k, de: pg.n, valor: pg.parcela, vencimento: addMonths(base, k) });
      break;
  }
  return L;
}
function statusPagamento(v) {
  if (v.status === 'cancelado') return ['Cancelado', 'bad'];
  const ls = db.lanc.filter(l => l.vendaId === v.id && l.origem === 'cliente');
  if (!ls.length) return ['Pago', 'good'];
  const ab = ls.filter(l => l.status === 'aberto');
  if (!ab.length) return ['Quitado', 'good'];
  if (ab.some(atrasado)) return ['Atrasado', 'bad'];
  return [ab.length === ls.length ? 'Em aberto' : 'Parcial', 'warn'];
}
function debitoCliente(cid) {
  return r2(db.lanc.filter(l => l.clienteId === cid && l.origem === 'cliente' && l.status === 'aberto').reduce((s, l) => s + valorAtualizado(l), 0));
}

/* Pix copia-e-cola (BR Code / EMV) */
function crc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function pixPayload(valor, txid) {
  const p = db.cfg.pix;
  if (!p.chave) return null;
  const f = (id, v) => id + z2(v.length) + v;
  const clean = (s, n) => semAcento(s).replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, n) || 'LOJA';
  const tx = (txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  let s = f('00', '01') + f('26', f('00', 'br.gov.bcb.pix') + f('01', p.chave.trim())) + f('52', '0000') + f('53', '986');
  if (valor > 0) s += f('54', r2(valor).toFixed(2));
  s += f('58', 'BR') + f('59', clean(p.nome, 25)) + f('60', clean(p.cidade, 15)) + f('62', f('05', tx)) + '6304';
  return s + crc16(s);
}
function qrSvg(text) {
  if (typeof qrcode !== 'function') return '';
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
}

/* ============================== Métricas ============================== */
function range(k) {
  const t = today(), y = t.slice(0, 4), m1 = t.slice(0, 8) + '01';
  switch (k) {
    case 'hoje': return [t, t];
    case '7d': return [addDays(t, -6), t];
    case '30d': return [addDays(t, -29), t];
    case 'mes': return [m1, t];
    case 'mesant': { const a = addMonths(m1, -1); return [a, addDays(m1, -1)]; }
    case '3m': return [addMonths(m1, -2), t];
    case 'ano': return [y + '-01-01', t];
    default: return ['0000-00-00', '9999-12-31'];
  }
}
const PERIODOS = { hoje: 'Hoje', '7d': '7 dias', mes: 'Este mês', mesant: 'Mês passado', '3m': '3 meses', ano: 'Ano', tudo: 'Tudo' };
const vendasEntre = ([a, b]) => db.vendas.filter(v => v.status !== 'cancelado' && v.dia >= a && v.dia <= b);
function stats(vs) {
  const s = { n: vs.length, bruto: 0, desconto: 0, frete: 0, juros: 0, total: 0, receita: 0, taxas: 0, cmv: 0, pecas: 0 };
  for (const v of vs) {
    s.bruto += v.subtotal; s.desconto += v.desconto; s.frete += v.frete; s.total += v.total;
    s.juros += v.pagamento.juros; s.receita += v.pagamento.totalCliente; s.taxas += v.pagamento.taxa;
    for (const i of v.itens) { s.cmv += i.custo * i.qtd; s.pecas += i.qtd; }
  }
  s.lucroBruto = s.receita - s.taxas - s.cmv;
  s.ticket = s.n ? s.total / s.n : 0;
  s.margem = s.receita ? s.lucroBruto / s.receita * 100 : 0;
  return s;
}
const despesasEntre = ([a, b]) => db.despesas.filter(d => d.vencimento >= a && d.vencimento <= b);
const estoqueTotal = p => p.variantes.reduce((s, v) => s + (+v.estoque || 0), 0);
const varLabel = v => [v.tamanho, v.cor].filter(Boolean).join(' / ') || 'Único';
function baixoEstoque() {
  const out = [];
  for (const p of db.produtos) if (p.ativo !== false) for (const v of p.variantes) if (+v.estoque <= num(db.cfg.estoqueMinimo)) out.push({ p, v });
  return out;
}
const precoAtual = p => (num(p.promo) > 0 && num(p.promo) < num(p.preco)) ? num(p.promo) : num(p.preco);

/* ============================== Gráfico ============================== */
/** Barras verticais de uma série; toque/hover mostra o valor. */
function barChart(points, { hotLast = false } = {}) {
  if (!points.length) return '<div class="empty">Sem dados no período</div>';
  const W = 340, H = 170, top = 18, bottom = 22, left = 4, right = 4;
  const max = Math.max(...points.map(p => p.v), 1);
  const ph = H - top - bottom, slot = (W - left - right) / points.length;
  const bw = Math.max(2, Math.min(26, slot - 2)), base = H - bottom;
  const every = Math.ceil(points.length / 8);
  let bars = '', hits = '', labels = '';
  points.forEach((p, i) => {
    const x = left + i * slot + (slot - bw) / 2, h = p.v / max * ph, y = base - h, r = Math.min(4, bw / 2, h);
    const cls = 'bar' + (hotLast && i === points.length - 1 ? ' hot' : '');
    if (h > 0) bars += `<path class="${cls}" d="M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${base}Z"/>`;
    hits += `<rect class="hit" x="${left + i * slot}" y="${top - 10}" width="${slot}" height="${ph + 10}" data-tip="${esc(p.l + ': ' + fm(p.v))}" data-x="${(left + i * slot + slot / 2) / W}" data-y="${Math.max(y, top) / H}"/>`;
    if (i % every === 0) labels += `<text class="axis" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(p.s || p.l)}</text>`;
  });
  return `<div class="chart" role="img" aria-label="Gráfico de faturamento">
    <svg viewBox="0 0 ${W} ${H}">
      <line class="grid" x1="0" x2="${W}" y1="${top}" y2="${top}" stroke-dasharray="3 3"/>
      <text class="axis" x="${W - 2}" y="${top - 5}" text-anchor="end">${esc(fm(max))}</text>
      <line class="grid" x1="0" x2="${W}" y1="${base}" y2="${base}"/>
      ${bars}${labels}${hits}
    </svg><div class="tip" hidden></div></div>`;
}
function serieDiaria([a, b]) {
  const pts = [], map = {};
  for (const v of vendasEntre([a, b])) map[v.dia] = (map[v.dia] || 0) + v.total;
  const dias = diffDays(a, b);
  if (dias > 62) { // agrupa por mês
    const mm = {};
    for (const d in map) mm[d.slice(0, 7)] = (mm[d.slice(0, 7)] || 0) + map[d];
    let c = a.slice(0, 7) + '-01';
    while (c <= b) { const k = c.slice(0, 7); pts.push({ l: MESES[+k.slice(5) - 1] + '/' + k.slice(2, 4), s: MESES[+k.slice(5) - 1].slice(0, 3), v: mm[k] || 0 }); c = addMonths(c, 1); }
    return pts;
  }
  for (let d = a; d <= b; d = addDays(d, 1)) pts.push({ l: fd(d), s: d.slice(8), v: map[d] || 0 });
  return pts;
}
function hbars(rows) {
  const max = Math.max(...rows.map(r => r.v), 1);
  return rows.map(r => `<div class="hbar"><span>${esc(r.l)}</span><b class="sum">${r.f ? r.f(r.v) : fm(r.v)}</b><div class="track"><div class="fill" style="width:${r.v / max * 100}%"></div></div></div>`).join('') || '<div class="empty">Sem dados</div>';
}

/* ============================== UI básica ============================== */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }
let sheetAfter = null;
function openSheet(html, after) { $('#sheet').innerHTML = html; $('#sheetWrap').hidden = false; sheetAfter = after; if (after) after($('#sheet')); }
function closeSheet() { $('#sheetWrap').hidden = true; $('#sheet').innerHTML = ''; }
const badge = ([t, c]) => `<span class="badge ${c || ''}">${esc(t)}</span>`;
const thumb = (p) => p.foto ? `<img class="thumb" src="${p.foto}" alt="">` : `<div class="thumb">${esc(initials(p.nome))}</div>`;
const chips = (obj, cur, action, extra = '') => `<div class="chips">${Object.entries(obj).map(([k, l]) => `<button class="chip ${k === cur ? 'on' : ''}" data-action="${action}" data-k="${k}" ${extra}>${esc(l)}</button>`).join('')}</div>`;
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const inp = (name, val, attrs = '') => `<input class="input" name="${name}" value="${esc(val ?? '')}" ${attrs}>`;
const money = (name, val, attrs = '') => inp(name, mv(val), `inputmode="decimal" placeholder="0,00" ${attrs}`);
const ask = msg => window.confirm(msg);
const wa = (fone, txt) => { const f = onlyDigits(fone); const n = f.length <= 11 && f ? '55' + f : f; window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt)}`, '_blank'); };

/* ============================== Navegação ============================== */
let stack = [];
function go(v, p = {}, reset = false) { if (reset) stack = []; stack.push({ v, p }); render(); window.scrollTo(0, 0); }
function back() { if (stack.length > 1) { stack.pop(); render(); } }
function cur() { return stack[stack.length - 1]; }
function render() {
  const { v, p } = cur();
  const out = VIEWS[v](p);
  $('#title').textContent = out.title;
  $('#topActions').innerHTML = out.actions || '';
  $('#btnBack').hidden = stack.length <= 1;
  $('#view').innerHTML = out.html;
  const tab = out.tab || stack[0].v;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (out.after) out.after($('#view'));
}

/* ============================== Carrinho ============================== */
const novoCarrinho = () => ({ itens: [], clienteId: null, canal: 'loja', entrega: 'retirada', frete: 0, desc: 0, descTipo: 'R$', cupom: '', cupomId: null, forma: 'pix', n: 1, entrada: 0, recebido: 0, obs: '' });
let cart = novoCarrinho();
function totaisCarrinho() {
  const subtotal = r2(cart.itens.reduce((s, i) => s + i.preco * i.qtd, 0));
  let desconto = cart.descTipo === '%' ? subtotal * num(cart.desc) / 100 : num(cart.desc);
  const cp = cart.cupomId && db.cupons.find(c => c.id === cart.cupomId);
  if (cp) desconto += cp.tipo === '%' ? subtotal * num(cp.valor) / 100 : num(cp.valor);
  desconto = r2(Math.min(desconto, subtotal));
  const frete = cart.entrega === 'envio' ? r2(num(cart.frete)) : 0;
  const total = r2(subtotal - desconto + frete);
  return { subtotal, desconto, frete, total, pg: calcPag(total, cart.forma, cart.n, num(cart.entrada)) };
}
function addAoCarrinho(pid, vid, qtd = 1) {
  const p = P(pid), v = p.variantes.find(x => x.id === vid);
  const jaTem = cart.itens.find(i => i.produtoId === pid && i.varianteId === vid);
  const q = (jaTem ? jaTem.qtd : 0) + qtd;
  if (q > +v.estoque) { if (!ask(`Estoque de "${p.nome} ${varLabel(v)}" é ${v.estoque}. Vender mesmo assim?`)) return; }
  if (jaTem) jaTem.qtd = q;
  else cart.itens.push({ produtoId: pid, varianteId: vid, nome: p.nome, variante: varLabel(v), preco: precoAtual(p), custo: num(p.custo), qtd });
  toast(`✓ ${p.nome} (${varLabel(v)}) adicionado`);
}

function finalizarVenda(opts = {}) {
  const t = totaisCarrinho();
  if (!cart.itens.length) return toast('Carrinho vazio');
  if ((cart.forma === 'crediario' || cart.forma === 'boleto') && !cart.clienteId) return toast('Escolha o cliente para crediário/boleto');
  const ts = opts.ts || new Date().toISOString();
  const dia = opts.dia || today();
  db.seq += 1;
  const v = {
    id: uid(), numero: db.seq, data: ts, dia, clienteId: cart.clienteId, canal: cart.canal,
    itens: cart.itens.map(i => ({ ...i })), subtotal: t.subtotal, desconto: t.desconto, frete: t.frete, total: t.total,
    cupom: cart.cupomId ? (db.cupons.find(c => c.id === cart.cupomId) || {}).codigo : '',
    pagamento: t.pg, entrega: cart.entrega, rastreio: '', obs: cart.obs,
    status: opts.status || (cart.entrega === 'envio' ? 'a_enviar' : 'concluido'),
    troco: cart.forma === 'dinheiro' && num(cart.recebido) > t.pg.totalCliente ? r2(num(cart.recebido) - t.pg.totalCliente) : 0,
  };
  for (const i of v.itens) {
    const p = P(i.produtoId), vr = p && p.variantes.find(x => x.id === i.varianteId);
    if (vr) { vr.estoque = (+vr.estoque || 0) - i.qtd; db.mov.push({ id: uid(), data: ts, produtoId: i.produtoId, varianteId: i.varianteId, qtd: -i.qtd, motivo: `Venda #${v.numero}` }); }
  }
  if (cart.cupomId) { const c = db.cupons.find(c => c.id === cart.cupomId); if (c) c.usos = (c.usos || 0) + 1; }
  db.vendas.push(v);
  db.lanc.push(...gerarLancamentos(v));
  cart = novoCarrinho();
  if (!opts.silent) save();
  return v;
}
function cancelarVenda(v) {
  v.status = 'cancelado';
  for (const i of v.itens) {
    const p = P(i.produtoId), vr = p && p.variantes.find(x => x.id === i.varianteId);
    if (vr) { vr.estoque = (+vr.estoque || 0) + i.qtd; db.mov.push({ id: uid(), data: new Date().toISOString(), produtoId: i.produtoId, varianteId: i.varianteId, qtd: i.qtd, motivo: `Cancelamento #${v.numero}` }); }
  }
  for (const l of db.lanc) if (l.vendaId === v.id && !(l.status === 'pago' && !l.auto)) l.status = 'cancelado';
  save();
}

/* ============================== Recibo / Pix ============================== */
function textoRecibo(v) {
  const c = C(v.clienteId), L = db.cfg.loja;
  let t = `*${L.nome.toUpperCase()}*\nPedido #${z2(v.numero).padStart(4, '0')} — ${fdt(v.data)}\n`;
  if (c) t += `Cliente: ${c.nome}\n`;
  t += '--------------------------\n';
  for (const i of v.itens) t += `${i.qtd}x ${i.nome} (${i.variante})  ${fm(i.preco * i.qtd)}\n`;
  t += '--------------------------\n';
  t += `Subtotal: ${fm(v.subtotal)}\n`;
  if (v.desconto) t += `Desconto${v.cupom ? ' (' + v.cupom + ')' : ''}: -${fm(v.desconto)}\n`;
  if (v.frete) t += `Frete: ${fm(v.frete)}\n`;
  if (v.pagamento.juros > 0) t += `Juros do parcelamento: ${fm(v.pagamento.juros)}\n`;
  t += `*Total: ${fm(v.pagamento.totalCliente)}*\nPagamento: ${descPag(v.pagamento)}\n`;
  if (v.troco) t += `Troco: ${fm(v.troco)}\n`;
  const parc = db.lanc.filter(l => l.vendaId === v.id && l.origem === 'cliente');
  if (parc.length) { t += '\nVencimentos:\n'; for (const l of parc) t += `${l.parcela}/${l.de} — ${fd(l.vencimento)} — ${fm(l.valor)}\n`; }
  if (v.rastreio) t += `\nRastreio: ${v.rastreio}\n`;
  t += `\nObrigado pela preferência! 🌊${L.instagram ? '\n' + L.instagram : ''}`;
  return t;
}
function sheetRecibo(v) {
  const c = C(v.clienteId);
  openSheet(`<h3>Recibo #${String(v.numero).padStart(4, '0')}</h3>
    <div class="card"><pre style="white-space:pre-wrap;font:14px/1.45 ui-monospace,Menlo,monospace;margin:0">${esc(textoRecibo(v).replace(/\*/g, ''))}</pre></div>
    <div class="btns no-print">
      <button class="btn" data-action="shareRecibo" data-id="${v.id}">Compartilhar</button>
      ${c && c.telefone ? `<button class="btn alt" data-action="waRecibo" data-id="${v.id}">WhatsApp</button>` : ''}
    </div>
    <button class="btn alt mt no-print" data-action="print">Imprimir / PDF</button>`);
}
function sheetPix(valor, txid, titulo = 'Cobrar com Pix') {
  const payload = pixPayload(valor, txid);
  if (!payload) {
    openSheet(`<h3>${titulo}</h3><div class="alert warn">Cadastre sua chave Pix em Mais › Configurações.</div><button class="btn" data-action="goCfg">Abrir configurações</button>`);
    return;
  }
  openSheet(`<h3>${titulo}</h3>
    <div class="card" style="text-align:center"><div style="max-width:240px;margin:0 auto;background:#fff;border-radius:12px;padding:6px">${qrSvg(payload)}</div>
    <div style="font-size:26px;font-weight:800;margin-top:8px">${fm(valor)}</div><div class="muted">${esc(db.cfg.pix.nome)} · chave ${esc(db.cfg.pix.chave)}</div></div>
    ${field('Pix copia e cola', `<div class="code">${esc(payload)}</div>`)}
    <div class="btns"><button class="btn" data-action="copy" data-text="${esc(payload)}">Copiar código</button>
    <button class="btn alt" data-action="sharePix" data-text="${esc(payload)}">Enviar</button></div>
    <p class="tiny">Peça ao cliente para escanear o QR Code no app do banco. Confira o recebimento no seu banco antes de liberar a mercadoria.</p>`);
}

/* ============================== Telas ============================== */
const VIEWS = {};

/* ---------- Início ---------- */
VIEWS.inicio = () => {
  const mes = stats(vendasEntre(range('mes')));
  const hoje = stats(vendasEntre(range('hoje')));
  const meta = num(db.cfg.metaMensal);
  const pct = meta ? Math.min(100, mes.total / meta * 100) : 0;
  const atras = db.lanc.filter(atrasado);
  const baixo = baixoEstoque();
  const t = today(), em7 = addDays(t, 7);
  const pagar = db.despesas.filter(d => !d.pagoEm && d.vencimento <= em7);
  const receber30 = db.lanc.filter(l => l.status !== 'cancelado' && !recebido(l) && l.vencimento <= addDays(t, 30)).reduce((s, l) => s + l.valor, 0);
  const mm = t.slice(5, 7);
  const aniv = db.clientes.filter(c => c.nascimento && c.nascimento.slice(5, 7) === mm);
  let html = '';
  if (!db.produtos.length && !db.vendas.length) {
    html += `<div class="card"><h2>Bem-vindo à Sport Wave 🌊</h2>
      <p class="muted">Seu app de vendas e gestão. Comece cadastrando seus produtos ou carregue dados de exemplo para conhecer tudo.</p>
      <button class="btn orange" data-action="novoProduto">Cadastrar primeiro produto</button>
      <button class="btn alt" data-action="demo">Ver com dados de exemplo</button></div>`;
  }
  html += `<div class="kpis">
    <div class="kpi hero"><div class="l">Faturamento de ${MESES[new Date().getMonth()].toLowerCase()}</div><div class="v">${fm(mes.total)}</div>
      ${meta ? `<div style="height:6px;background:rgba(255,255,255,.2);border-radius:3px;margin:8px 0 4px;overflow:hidden"><div style="height:100%;width:${pct}%;background:#ff6a13;border-radius:3px"></div></div><div class="s">${pct.toFixed(0)}% da meta de ${fm(meta)}</div>` : ''}</div>
    <div class="kpi"><div class="l">Vendas hoje</div><div class="v">${fm(hoje.total)}</div><div class="s">${hoje.n} venda(s)</div></div>
    <div class="kpi"><div class="l">Ticket médio (mês)</div><div class="v">${fm(mes.ticket)}</div><div class="s">${mes.n} vendas · ${mes.pecas} peças</div></div>
    <div class="kpi"><div class="l">Lucro bruto (mês)</div><div class="v ${mes.lucroBruto < 0 ? 'neg' : ''}">${fm(mes.lucroBruto)}</div><div class="s">margem ${mes.margem.toFixed(1)}%</div></div>
    <div class="kpi"><div class="l">A receber (30 dias)</div><div class="v">${fm(receber30)}</div><div class="s">cartões + crediário</div></div>
  </div>`;
  if (atras.length) html += `<div class="alert bad" data-action="tab" data-k="financeiro">⚠️ ${atras.length} parcela(s) atrasada(s) — ${fm(atras.reduce((s, l) => s + valorAtualizado(l), 0))}</div>`;
  if (pagar.length) html += `<div class="alert warn" data-action="tab" data-k="financeiro" data-sub="pagar">📅 ${pagar.length} conta(s) a pagar nos próximos 7 dias — ${fm(pagar.reduce((s, d) => s + num(d.valor), 0))}</div>`;
  if (baixo.length) html += `<div class="alert warn" data-action="estoqueBaixo">📦 ${baixo.length} item(ns) com estoque baixo</div>`;
  if (aniv.length) html += `<div class="alert good" data-action="tab" data-k="clientes" data-aniv="1">🎂 ${aniv.length} aniversariante(s) este mês — mande um cupom!</div>`;
  html += `<div class="section-title">Últimos 14 dias</div><div class="card">${barChart(serieDiaria([addDays(t, -13), t]), { hotLast: true })}</div>`;
  const ult = [...db.vendas].reverse().slice(0, 5);
  html += `<div class="section-title">Últimas vendas <button class="link" data-action="tab" data-k="vendas">Ver todas</button></div>`;
  html += ult.length ? `<div class="list">${ult.map(rowVenda).join('')}</div>` : '<div class="card empty">Nenhuma venda ainda. Toque em <b>Vender</b> para começar.</div>';
  return { title: db.cfg.loja.nome || 'Sport Wave', html, actions: `<button data-action="tab" data-k="vender">+ Venda</button>` };
};

function rowVenda(v) {
  const c = C(v.clienteId);
  const sp = statusPagamento(v), st = STATUS_PEDIDO[v.status];
  return `<div class="row" data-action="venda" data-id="${v.id}">
    <div class="thumb">#${v.numero}</div>
    <div class="main"><div class="t">${esc(c ? c.nome : 'Consumidor')}</div>
    <div class="d">${fdt(v.data)} · ${esc(FORMAS[v.pagamento.forma]?.nome)}${v.pagamento.n > 1 ? ' ' + v.pagamento.n + 'x' : ''}</div></div>
    <div class="r"><div class="t ${v.status === 'cancelado' ? 'neg' : ''}">${fm(v.pagamento.totalCliente)}</div>
    <div>${v.status === 'concluido' ? badge(sp) : badge(st)}</div></div></div>`;
}

/* ---------- Vender (catálogo) ---------- */
VIEWS.vender = (p) => {
  const cats = { '': 'Todos', ...Object.fromEntries([...new Set(db.produtos.map(x => x.categoria).filter(Boolean))].map(c => [c, c])) };
  p.cat = p.cat ?? '';
  const t = totaisCarrinho(), qtd = cart.itens.reduce((s, i) => s + i.qtd, 0);
  const html = `<div class="search"><input class="input" id="q" type="search" placeholder="Buscar produto, SKU, marca…" value="${esc(p.q || '')}" autocomplete="off"></div>
    ${chips(cats, p.cat, 'venderCat')}
    <div id="results">${listaVender(p)}</div>
    ${qtd ? `<div class="cart-bar"><button class="btn orange" data-action="goCarrinho"><span>🛒 Ver carrinho (${qtd})</span><span>${fm(t.total)}</span></button></div>` : ''}`;
  return {
    title: 'Nova venda', html, actions: `<button data-action="vendaAvulsa">Item avulso</button>`,
    after: el => { const q = $('#q', el); q.addEventListener('input', () => { p.q = q.value; $('#results').innerHTML = listaVender(p); }); },
  };
};
function listaVender(p) {
  const ps = db.produtos.filter(x => x.ativo !== false && (!p.cat || x.categoria === p.cat) && (!p.q || match(`${x.nome} ${x.sku} ${x.marca} ${x.categoria}`, p.q)));
  if (!db.produtos.length) return `<div class="card empty">Nenhum produto cadastrado.<br><br><button class="btn small" data-action="novoProduto">Cadastrar produto</button></div>`;
  if (!ps.length) return '<div class="card empty">Nada encontrado</div>';
  return `<div class="list">${ps.map(x => {
    const e = estoqueTotal(x), pr = precoAtual(x);
    return `<div class="row" data-action="addProd" data-id="${x.id}">${thumb(x)}
      <div class="main"><div class="t">${esc(x.nome)}</div><div class="d">${esc(x.categoria || '')}${x.sku ? ' · ' + esc(x.sku) : ''}</div></div>
      <div class="r"><div class="t">${fm(pr)}</div>${pr < num(x.preco) ? `<div class="tiny" style="text-decoration:line-through">${fm(x.preco)}</div>` : ''}
      <div class="tiny ${e <= num(db.cfg.estoqueMinimo) ? 'neg' : ''}">${e} em estoque</div></div></div>`;
  }).join('')}</div>`;
}
function escolherVariante(pid) {
  const p = P(pid);
  if (p.variantes.length === 1) { addAoCarrinho(pid, p.variantes[0].id); render(); return; }
  openSheet(`<h3>${esc(p.nome)}</h3><p class="muted">${fm(precoAtual(p))} · escolha tamanho/cor</p>
    <div class="list">${p.variantes.map(v => `<div class="row" data-action="addVar" data-id="${pid}" data-v="${v.id}">
      <div class="main"><div class="t">${esc(varLabel(v))}</div></div>
      <div class="r ${+v.estoque <= 0 ? 'neg' : ''}">${v.estoque} un.</div></div>`).join('')}</div>`);
}

/* ---------- Carrinho / Checkout ---------- */
VIEWS.carrinho = () => {
  if (!cart.itens.length) return { title: 'Carrinho', tab: 'vender', html: `<div class="card empty">Carrinho vazio.<br><br><button class="btn small" data-action="back">Adicionar produtos</button></div>` };
  const c = C(cart.clienteId);
  const html = `
    <div class="section-title">Itens <button class="link" data-action="back">+ adicionar</button></div>
    <div class="list">${cart.itens.map((i, k) => `<div class="row" style="cursor:default">
      <div class="main"><div class="t">${esc(i.nome)}</div><div class="d">${esc(i.variante)} · <button class="link" data-action="editPreco" data-k="${k}">${fm(i.preco)}</button></div></div>
      <div class="qty"><button data-action="qtd" data-k="${k}" data-d="-1">−</button><span>${i.qtd}</span><button data-action="qtd" data-k="${k}" data-d="1">+</button></div></div>`).join('')}</div>

    <div class="section-title">Cliente</div>
    <div class="list"><div class="row" data-action="escolherCliente">
      <div class="thumb">${c ? esc(initials(c.nome)) : '👤'}</div>
      <div class="main"><div class="t">${c ? esc(c.nome) : 'Consumidor final'}</div><div class="d">${c ? esc(c.telefone || c.cpf || '') + (debitoCliente(c.id) > 0 ? ' · <span class="neg">deve ' + fm(debitoCliente(c.id)) + '</span>' : '') : 'Toque para escolher ou cadastrar'}</div></div>
      <div class="r tiny">›</div></div></div>

    <div class="section-title">Canal de venda</div>
    ${chips(CANAIS, cart.canal, 'cartSet', 'data-f="canal"')}
    <div class="section-title">Entrega</div>
    ${chips({ retirada: 'Retirada / Em mãos', envio: 'Envio / Entrega' }, cart.entrega, 'cartSet', 'data-f="entrega"')}
    ${cart.entrega === 'envio' ? `<div class="card">${field('Valor do frete cobrado do cliente', money('frete', cart.frete, 'data-cart="frete"'))}</div>` : ''}

    <div class="section-title">Desconto e cupom</div>
    <div class="card"><div class="grid2">
      ${field('Desconto', `<div style="display:flex;gap:6px">${money('desc', cart.desc, 'data-cart="desc"')}<button class="chip on" data-action="toggleDesc" style="min-width:48px">${cart.descTipo}</button></div>`)}
      ${field('Cupom', `<div style="display:flex;gap:6px"><input class="input" id="cupomIn" value="${esc(cart.cupom)}" placeholder="CÓDIGO" style="text-transform:uppercase"><button class="chip ${cart.cupomId ? 'on' : ''}" data-action="aplicarCupom">${cart.cupomId ? '✓' : 'OK'}</button></div>`)}
    </div></div>

    <div class="section-title">Forma de pagamento</div>
    <div class="pay-grid">${Object.entries(FORMAS).map(([k, f]) => `<button class="pay ${cart.forma === k ? 'on' : ''}" data-action="forma" data-k="${k}"><b>${f.ic} ${f.nome}</b><span>${f.desc}</span></button>`).join('')}</div>
    <div id="pagExtra" class="mt">${pagExtra()}</div>

    <div class="section-title">Observações</div>
    <textarea class="input" data-cart="obs" placeholder="Ex.: embrulhar para presente, trocar em 30 dias…">${esc(cart.obs)}</textarea>

    <div class="section-title">Resumo</div>
    <div class="card sum" id="sumBox">${resumoCarrinho()}</div>
    <button class="btn orange" data-action="finalizar">Finalizar venda</button>
    <button class="btn danger" data-action="limparCarrinho">Esvaziar carrinho</button>`;
  return {
    title: 'Carrinho', tab: 'vender', html,
    after: el => el.querySelectorAll('[data-cart]').forEach(i => i.addEventListener('input', () => {
      cart[i.dataset.cart] = i.tagName === 'TEXTAREA' ? i.value : num(i.value);
      if (i.dataset.cart !== 'obs') atualizarResumo(i.dataset.cart);
    })),
  };
};
function pagExtra() {
  const t = totaisCarrinho();
  let h = '';
  if (cart.forma === 'crediario') {
    h += `<div class="card">${field('Entrada (paga agora)', money('entrada', cart.entrada, 'data-cart="entrada"'))}
      ${!cart.clienteId ? '<div class="alert warn" data-action="escolherCliente">Crediário exige cliente cadastrado (com CPF e telefone).</div>' : ''}</div>`;
  }
  if (parcelavel(cart.forma)) {
    const max = maxParc(cart.forma);
    let opts = '';
    for (let n = 1; n <= max; n++) {
      const pg = calcPag(t.total, cart.forma, n, num(cart.entrada));
      opts += `<button class="${cart.n === n ? 'on' : ''}" data-action="parc" data-k="${n}"><span><b>${n}x</b> de ${fm(pg.parcela)}</span><small>${pg.comJuros ? 'total ' + fm(pg.totalCliente) : 'sem juros'}</small></button>`;
    }
    h += `<div class="card"><h2>Parcelas</h2><div class="inst" id="instBox">${opts}</div></div>`;
  }
  if (cart.forma === 'dinheiro') {
    h += `<div class="card">${field('Valor recebido do cliente', money('recebido', cart.recebido, 'data-cart="recebido"'))}<div id="troco" class="sum">${trocoHtml()}</div></div>`;
  }
  if (cart.forma === 'boleto') h += `<p class="tiny">O boleto deve ser emitido no seu banco/gateway. O app controla o vencimento (${db.cfg.prazoBoleto} dias) e a baixa.</p>`;
  if (cart.forma === 'link') h += `<p class="tiny">Gere o link na sua plataforma (Mercado Pago, PagSeguro, InfinitePay, Kiwify…) e envie ao cliente. O app calcula taxa e recebimento.</p>`;
  return h;
}
function trocoHtml() {
  const t = totaisCarrinho(), r = num(cart.recebido);
  if (!r) return '';
  return r >= t.pg.totalCliente ? `<div class="line total"><span>Troco</span><b class="pos">${fm(r - t.pg.totalCliente)}</b></div>` : `<div class="line"><span>Faltam</span><b class="neg">${fm(t.pg.totalCliente - r)}</b></div>`;
}
function resumoCarrinho() {
  const t = totaisCarrinho(), pg = t.pg;
  const custo = cart.itens.reduce((s, i) => s + i.custo * i.qtd, 0);
  return `<div class="line"><span>Subtotal (${cart.itens.reduce((s, i) => s + i.qtd, 0)} pç)</span><b>${fm(t.subtotal)}</b></div>
    ${t.desconto ? `<div class="line"><span>Desconto</span><b class="neg">−${fm(t.desconto)}</b></div>` : ''}
    ${t.frete ? `<div class="line"><span>Frete</span><b>${fm(t.frete)}</b></div>` : ''}
    ${pg.juros > 0 ? `<div class="line"><span>Juros do parcelamento</span><b>${fm(pg.juros)}</b></div>` : ''}
    <div class="line total"><span>Cliente paga</span><span>${fm(pg.totalCliente)}</span></div>
    <div class="tiny right">${esc(descPag(pg))}</div>
    <div class="line mt"><span>Taxa ${pg.pct ? '(' + String(pg.pct).replace('.', ',') + '%)' : ''}</span><b class="neg">−${fm(pg.taxa)}</b></div>
    <div class="line"><span>Você recebe (líquido)</span><b>${fm(pg.liquido)}</b></div>
    <div class="line"><span>Lucro estimado</span><b class="${pg.liquido - custo < 0 ? 'neg' : 'pos'}">${fm(pg.liquido - custo)}</b></div>`;
}
function atualizarResumo(campo) {
  $('#sumBox') && ($('#sumBox').innerHTML = resumoCarrinho());
  if ($('#troco')) $('#troco').innerHTML = trocoHtml();
  if (campo !== 'recebido' && $('#instBox')) {
    const box = document.createElement('div'); box.innerHTML = pagExtra();
    const ni = $('#instBox', box); if (ni) $('#instBox').innerHTML = ni.innerHTML;
  }
}
function sheetEscolherCliente() {
  const lista = q => db.clientes.filter(c => !q || match(`${c.nome} ${c.telefone} ${c.cpf}`, q)).slice(0, 40)
    .map(c => `<div class="row" data-action="setCliente" data-id="${c.id}"><div class="thumb">${esc(initials(c.nome))}</div><div class="main"><div class="t">${esc(c.nome)}</div><div class="d">${esc(c.telefone || '')}</div></div></div>`).join('') || '<div class="empty">Nenhum cliente</div>';
  openSheet(`<h3>Cliente da venda</h3>
    <input class="input" id="qc" type="search" placeholder="Buscar nome, telefone ou CPF">
    <div class="list mt"><div class="row" data-action="setCliente" data-id=""><div class="thumb">👤</div><div class="main"><div class="t">Consumidor final</div><div class="d">Sem cadastro</div></div></div></div>
    <div class="list" id="qcList">${lista('')}</div>
    <button class="btn alt" data-action="novoClienteRapido">+ Cadastrar novo cliente</button>`,
  el => { const q = $('#qc', el); q.addEventListener('input', () => { $('#qcList').innerHTML = lista(q.value); }); });
}

/* ---------- Vendas ---------- */
VIEWS.vendas = (p) => {
  p.per = p.per || 'mes'; p.st = p.st || 'todas';
  const sts = { todas: 'Todas', a_enviar: 'A enviar', enviado: 'Enviadas', aberto: 'Pagto. em aberto', cancelado: 'Canceladas' };
  const [a, b] = range(p.per);
  let vs = db.vendas.filter(v => v.dia >= a && v.dia <= b);
  if (p.st === 'aberto') vs = vs.filter(v => ['Em aberto', 'Parcial', 'Atrasado'].includes(statusPagamento(v)[0]));
  else if (p.st !== 'todas') vs = vs.filter(v => v.status === p.st);
  else vs = vs;
  if (p.q) vs = vs.filter(v => match(`${v.numero} ${(C(v.clienteId) || {}).nome || ''} ${v.itens.map(i => i.nome).join(' ')}`, p.q));
  vs = vs.reverse();
  const validas = vs.filter(v => v.status !== 'cancelado');
  const html = `<div class="search"><input class="input" id="qv" type="search" placeholder="Buscar nº, cliente ou produto" value="${esc(p.q || '')}"></div>
    ${chips(PERIODOS, p.per, 'vendasPer')}${chips(sts, p.st, 'vendasSt')}
    <div class="kpis"><div class="kpi"><div class="l">Total</div><div class="v">${fm(validas.reduce((s, v) => s + v.total, 0))}</div></div>
    <div class="kpi"><div class="l">Vendas</div><div class="v">${validas.length}</div></div></div>
    ${vs.length ? `<div class="list">${vs.map(rowVenda).join('')}</div>` : '<div class="card empty">Nenhuma venda no filtro</div>'}
    <button class="btn alt" data-action="csvVendas">Exportar planilha (CSV)</button>`;
  return {
    title: 'Vendas', html, actions: `<button data-action="tab" data-k="vender">+ Nova</button>`,
    after: el => { const q = $('#qv', el); q.addEventListener('change', () => { p.q = q.value; render(); }); },
  };
};

VIEWS.venda = ({ id }) => {
  const v = V(id);
  if (!v) return { title: 'Venda', html: '<div class="empty">Venda não encontrada</div>' };
  const c = C(v.clienteId), pg = v.pagamento;
  const ls = db.lanc.filter(l => l.vendaId === v.id && l.parcela !== 0 && l.origem !== 'caixa');
  const custo = v.itens.reduce((s, i) => s + i.custo * i.qtd, 0);
  const html = `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:22px;font-weight:800">${fm(pg.totalCliente)}</div><div class="muted">${fdt(v.data)} · ${esc(CANAIS[v.canal] || '')}</div></div>
      <div class="right">${badge(STATUS_PEDIDO[v.status])}<br>${badge(statusPagamento(v))}</div></div></div>
    <div class="list"><div class="row" ${c ? `data-action="cliente" data-id="${c.id}"` : ''}><div class="thumb">${c ? esc(initials(c.nome)) : '👤'}</div>
      <div class="main"><div class="t">${c ? esc(c.nome) : 'Consumidor final'}</div><div class="d">${c ? esc(c.telefone || '') : ''}</div></div></div></div>
    <div class="section-title">Itens</div>
    <div class="card"><table class="tbl"><tr><th>Produto</th><th class="n">Qtd</th><th class="n">Valor</th></tr>
      ${v.itens.map(i => `<tr><td>${esc(i.nome)}<div class="tiny">${esc(i.variante)} · ${fm(i.preco)}</div></td><td class="n">${i.qtd}</td><td class="n">${fm(i.preco * i.qtd)}</td></tr>`).join('')}</table>
      <div class="sum mt"><div class="line"><span>Subtotal</span><b>${fm(v.subtotal)}</b></div>
      ${v.desconto ? `<div class="line"><span>Desconto ${v.cupom ? '(' + esc(v.cupom) + ')' : ''}</span><b class="neg">−${fm(v.desconto)}</b></div>` : ''}
      ${v.frete ? `<div class="line"><span>Frete</span><b>${fm(v.frete)}</b></div>` : ''}
      ${pg.juros > 0 ? `<div class="line"><span>Juros</span><b>${fm(pg.juros)}</b></div>` : ''}
      <div class="line total"><span>Total</span><span>${fm(pg.totalCliente)}</span></div>
      <div class="line"><span>${esc(descPag(pg))}</span></div>
      ${v.troco ? `<div class="line"><span>Troco</span><b>${fm(v.troco)}</b></div>` : ''}
      <div class="line"><span>Taxa</span><b class="neg">−${fm(pg.taxa)}</b></div>
      <div class="line"><span>Custo das peças</span><b class="neg">−${fm(custo)}</b></div>
      <div class="line"><span>Lucro</span><b class="${pg.liquido - custo < 0 ? 'neg' : 'pos'}">${fm(pg.liquido - custo)}</b></div></div></div>
    ${ls.length ? `<div class="section-title">${pg.forma === 'credito' || pg.forma === 'link' || pg.forma === 'debito' ? 'Repasses da operadora' : 'Parcelas do cliente'}</div><div class="list">${ls.map(rowLanc).join('')}</div>` : ''}
    ${v.obs ? `<div class="card"><h2>Observações</h2>${esc(v.obs)}</div>` : ''}
    ${v.rastreio ? `<div class="card"><h2>Rastreio</h2><div class="code">${esc(v.rastreio)}</div></div>` : ''}
    <div class="section-title">Ações</div>
    <button class="btn" data-action="recibo" data-id="${v.id}">Recibo / compartilhar</button>
    ${v.status !== 'cancelado' && pg.forma === 'pix' ? `<button class="btn alt" data-action="pixVenda" data-id="${v.id}">Mostrar QR Code Pix</button>` : ''}
    ${v.status === 'a_enviar' ? `<button class="btn dark" data-action="enviar" data-id="${v.id}">Marcar como enviado</button>` : ''}
    ${v.status === 'enviado' ? `<button class="btn dark" data-action="entregue" data-id="${v.id}">Marcar como entregue</button>` : ''}
    ${v.status !== 'cancelado' ? `<button class="btn danger" data-action="cancelarVenda" data-id="${v.id}">Cancelar venda / devolução</button>` : ''}`;
  return { title: `Venda #${String(v.numero).padStart(4, '0')}`, tab: 'vendas', html };
};

function rowLanc(l) {
  const v = V(l.vendaId), c = C(l.clienteId);
  const rec = recebido(l), atr = atrasado(l);
  const st = l.status === 'cancelado' ? ['Cancelado', 'mute'] : rec ? [l.auto ? 'Repassado' : 'Recebido', 'good'] : atr ? [`Atrasado ${diffDays(l.vencimento, today())}d`, 'bad'] : [l.auto ? 'Previsto' : 'A vencer', 'warn'];
  const podeReceber = l.origem === 'cliente' && l.status === 'aberto';
  return `<div class="row" ${podeReceber ? `data-action="receber" data-id="${l.id}"` : v ? `data-action="venda" data-id="${v.id}"` : ''}>
    <div class="thumb" style="font-size:12px">${l.parcela}/${l.de}</div>
    <div class="main"><div class="t">${esc(c ? c.nome : (FORMAS[l.forma]?.nome || l.forma))}</div>
    <div class="d">Venc. ${fd(l.vencimento)}${v ? ' · venda #' + v.numero : ''}${l.pagoEm && !l.auto ? ' · pago ' + fds(l.pagoEm) : ''}</div></div>
    <div class="r"><div class="t">${fm(atr ? valorAtualizado(l) : (l.valorPago || l.valor))}</div>${badge(st)}</div></div>`;
}
function sheetReceber(l) {
  const c = C(l.clienteId), va = valorAtualizado(l);
  openSheet(`<h3>Receber parcela ${l.parcela}/${l.de}</h3>
    <p class="muted">${esc(c ? c.nome : '')} · vencimento ${fd(l.vencimento)}</p>
    ${atrasado(l) ? `<div class="alert bad">Em atraso: valor original ${fm(l.valor)} + multa ${db.cfg.juros.multa}% + juros ${db.cfg.juros.moraMes}% ao mês = ${fm(va)}</div>` : ''}
    <form data-form="receber" data-id="${l.id}">
      ${field('Valor recebido', money('valor', va))}
      ${field('Data do recebimento', inp('data', today(), 'type="date"'))}
      ${field('Forma', `<select class="input" name="forma">${['pix', 'dinheiro', 'debito', 'credito', 'boleto'].map(f => `<option value="${f}">${FORMAS[f].nome}</option>`).join('')}</select>`)}
      <button class="btn">Confirmar recebimento</button>
    </form>
    <div class="btns mt">
      <button class="btn alt" data-action="pixParcela" data-id="${l.id}">Pix</button>
      ${c && c.telefone ? `<button class="btn alt" data-action="cobrar" data-id="${l.id}">Cobrar no WhatsApp</button>` : ''}
    </div>`);
}

/* ---------- Produtos ---------- */
VIEWS.produtos = (p) => {
  const cats = { '': 'Todos', _baixo: '⚠️ Estoque baixo', _inativo: 'Inativos', ...Object.fromEntries([...new Set(db.produtos.map(x => x.categoria).filter(Boolean))].map(c => [c, c])) };
  p.cat = p.cat ?? '';
  const lista = () => {
    let ps = db.produtos;
    if (p.cat === '_baixo') ps = ps.filter(x => x.variantes.some(v => +v.estoque <= num(db.cfg.estoqueMinimo)));
    else if (p.cat === '_inativo') ps = ps.filter(x => x.ativo === false);
    else if (p.cat) ps = ps.filter(x => x.categoria === p.cat);
    if (p.q) ps = ps.filter(x => match(`${x.nome} ${x.sku} ${x.marca}`, p.q));
    if (!ps.length) return '<div class="card empty">Nenhum produto</div>';
    return `<div class="list">${ps.map(x => {
      const e = estoqueTotal(x), mg = num(x.preco) ? (precoAtual(x) - num(x.custo)) / precoAtual(x) * 100 : 0;
      return `<div class="row" data-action="produto" data-id="${x.id}">${thumb(x)}
        <div class="main"><div class="t">${esc(x.nome)} ${x.ativo === false ? badge(['inativo', 'mute']) : ''}</div><div class="d">${x.variantes.length} variação(ões) · margem ${mg.toFixed(0)}%</div></div>
        <div class="r"><div class="t">${fm(precoAtual(x))}</div><div class="tiny ${x.variantes.some(v => +v.estoque <= num(db.cfg.estoqueMinimo)) ? 'neg' : ''}">${e} un.</div></div></div>`;
    }).join('')}</div>`;
  };
  const pecas = db.produtos.reduce((s, x) => s + estoqueTotal(x), 0);
  const vCusto = db.produtos.reduce((s, x) => s + estoqueTotal(x) * num(x.custo), 0);
  const vVenda = db.produtos.reduce((s, x) => s + estoqueTotal(x) * precoAtual(x), 0);
  const html = `<div class="search"><input class="input" id="qp" type="search" placeholder="Buscar produto" value="${esc(p.q || '')}"></div>
    <div class="kpis"><div class="kpi"><div class="l">Peças em estoque</div><div class="v">${pecas}</div><div class="s">${db.produtos.length} produtos</div></div>
    <div class="kpi"><div class="l">Estoque a preço de custo</div><div class="v">${fm(vCusto)}</div><div class="s">vale ${fm(vVenda)} na venda</div></div></div>
    ${chips(cats, p.cat, 'prodCat')}<div id="plist">${lista()}</div>
    <button class="btn alt" data-action="tab" data-k="estoque">Movimentações de estoque</button>
    <button class="btn alt" data-action="csvProdutos">Exportar planilha (CSV)</button>`;
  return {
    title: 'Produtos', html, actions: `<button data-action="novoProduto">+ Novo</button>`,
    after: el => { const q = $('#qp', el); q.addEventListener('input', () => { p.q = q.value; $('#plist').innerHTML = lista(); }); },
  };
};

VIEWS.produto = (p) => {
  if (!p.d) {
    const ex = p.id ? P(p.id) : null;
    p.d = ex ? structuredClone(ex) : { id: null, nome: '', sku: '', categoria: '', marca: 'Sport Wave', custo: 0, preco: 0, promo: 0, ativo: true, foto: '', descricao: '', variantes: [{ id: uid(), tamanho: 'Único', cor: '', estoque: 0 }] };
  }
  const d = p.d;
  const cats = [...new Set(['Camisetas', 'Regatas', 'Shorts', 'Leggings', 'Tops', 'Jaquetas', 'Calçados', 'Acessórios', 'Suplementos', ...db.produtos.map(x => x.categoria).filter(Boolean)])];
  const vendidos = db.vendas.filter(v => v.status !== 'cancelado').reduce((s, v) => s + v.itens.filter(i => i.produtoId === d.id).reduce((a, i) => a + i.qtd, 0), 0);
  const html = `<div class="card" style="display:flex;gap:12px;align-items:center">
      <label style="cursor:pointer">${d.foto ? `<img src="${d.foto}" style="width:84px;height:84px;border-radius:14px;object-fit:cover">` : `<div class="thumb" style="width:84px;height:84px;font-size:12px;text-align:center">📷<br>Foto</div>`}
      <input type="file" accept="image/*" id="foto" hidden></label>
      <div style="flex:1">${field('Nome do produto', `<input class="input" data-d="nome" value="${esc(d.nome)}" placeholder="Ex.: Camiseta Dry Fit">`)}</div></div>
    <div class="card"><div class="grid2">
      ${field('Categoria', `<input class="input" data-d="categoria" list="cats" value="${esc(d.categoria)}"><datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      ${field('Marca', `<input class="input" data-d="marca" value="${esc(d.marca)}">`)}
      ${field('SKU / Código', `<input class="input" data-d="sku" value="${esc(d.sku)}" placeholder="SW-001">`)}
      ${field('Status', `<select class="input" data-d="ativo"><option value="1" ${d.ativo !== false ? 'selected' : ''}>Ativo</option><option value="0" ${d.ativo === false ? 'selected' : ''}>Inativo</option></select>`)}
    </div></div>
    <div class="card"><h2>Preço</h2><div class="grid3">
      ${field('Custo', `<input class="input" data-d="custo" data-num inputmode="decimal" value="${mv(d.custo)}">`)}
      ${field('Preço venda', `<input class="input" data-d="preco" data-num inputmode="decimal" value="${mv(d.preco)}">`)}
      ${field('Promoção', `<input class="input" data-d="promo" data-num inputmode="decimal" value="${mv(d.promo)}" placeholder="opcional">`)}
    </div><div id="margem" class="muted">${margemHtml(d)}</div></div>
    <div class="card"><h2>Grade (tamanho / cor / estoque)</h2><div id="vars">${variantesHtml(d)}</div>
      <div class="btns mt"><button class="btn alt small" data-action="addVariante">+ Variação</button><button class="btn alt small" data-action="gerarGrade">Gerar grade</button></div></div>
    ${field('Descrição (para Instagram/site)', `<textarea class="input" data-d="descricao">${esc(d.descricao || '')}</textarea>`)}
    ${d.id ? `<p class="tiny">${vendidos} peça(s) vendida(s) deste produto.</p>` : ''}
    <button class="btn orange" data-action="salvarProduto">Salvar produto</button>
    ${d.id ? `<button class="btn alt" data-action="entradaMerc">+ Entrada de mercadoria (compra)</button>
      <button class="btn alt" data-action="compartilharProduto">Compartilhar produto</button>
      <button class="btn danger" data-action="excluirProduto">Excluir produto</button>` : ''}`;
  return {
    title: d.id ? 'Editar produto' : 'Novo produto', tab: 'produtos', html,
    after: el => {
      el.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.d) { d[t.dataset.d] = t.dataset.num !== undefined ? num(t.value) : (t.dataset.d === 'ativo' ? t.value === '1' : t.value); $('#margem').innerHTML = margemHtml(d); }
        if (t.dataset.v) { const [k, f] = t.dataset.v.split(':'); d.variantes[k][f] = f === 'estoque' ? parseInt(t.value || '0', 10) : t.value; }
      });
      el.addEventListener('change', e => { if (e.target.dataset.d === 'ativo') d.ativo = e.target.value === '1'; });
      $('#foto', el).addEventListener('change', async e => { const f = e.target.files[0]; if (f) { d.foto = await reduzirFoto(f); render(); } });
    },
  };
};
function margemHtml(d) {
  const pv = (num(d.promo) > 0 && num(d.promo) < num(d.preco)) ? num(d.promo) : num(d.preco), c = num(d.custo);
  if (!pv) return 'Informe o preço de venda.';
  const mg = (pv - c) / pv * 100, mk = c ? pv / c : 0;
  return `Lucro por peça: <b class="${pv - c < 0 ? 'neg' : 'pos'}">${fm(pv - c)}</b> · margem <b>${mg.toFixed(1)}%</b>${mk ? ` · markup <b>${mk.toFixed(2).replace('.', ',')}x</b>` : ''}
    <div class="tiny">Dica: no crédito 12x a taxa é ${String(taxaPct('credito', 12)).replace('.', ',')}% — sobra ${fm(pv * (1 - taxaPct('credito', 12) / 100) - c)} por peça.</div>`;
}
function variantesHtml(d) {
  return `<table class="tbl"><tr><th>Tamanho</th><th>Cor</th><th class="n">Estoque</th><th></th></tr>
    ${d.variantes.map((v, k) => `<tr><td><input class="input" style="padding:8px" data-v="${k}:tamanho" value="${esc(v.tamanho)}"></td>
      <td><input class="input" style="padding:8px" data-v="${k}:cor" value="${esc(v.cor)}"></td>
      <td><input class="input" style="padding:8px;width:70px;text-align:right" inputmode="numeric" data-v="${k}:estoque" value="${v.estoque}"></td>
      <td><button class="link neg" data-action="rmVariante" data-k="${k}" aria-label="Remover">✕</button></td></tr>`).join('')}</table>`;
}
function reduzirFoto(file) {
  return new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = 320, c = document.createElement('canvas'), k = Math.min(1, s / Math.max(img.width, img.height));
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.72));
    };
    img.src = url;
  });
}
function salvarProduto(p) {
  const d = p.d;
  if (!d.nome.trim()) return toast('Informe o nome do produto');
  if (!num(d.preco)) return toast('Informe o preço de venda');
  d.variantes = d.variantes.filter(v => (v.tamanho || v.cor || '').toString().trim() || +v.estoque);
  if (!d.variantes.length) d.variantes = [{ id: uid(), tamanho: 'Único', cor: '', estoque: 0 }];
  const agora = new Date().toISOString();
  if (d.id) {
    const ex = P(d.id);
    for (const v of d.variantes) {
      const old = ex.variantes.find(x => x.id === v.id);
      const diff = (+v.estoque || 0) - (old ? +old.estoque || 0 : 0);
      if (diff) db.mov.push({ id: uid(), data: agora, produtoId: d.id, varianteId: v.id, qtd: diff, motivo: old ? 'Ajuste manual' : 'Estoque inicial' });
    }
    Object.assign(ex, structuredClone(d));
  } else {
    d.id = uid(); d.criadoEm = agora;
    for (const v of d.variantes) if (+v.estoque) db.mov.push({ id: uid(), data: agora, produtoId: d.id, varianteId: v.id, qtd: +v.estoque, motivo: 'Estoque inicial' });
    db.produtos.push(structuredClone(d));
  }
  save(); toast('✓ Produto salvo'); back();
}

VIEWS.estoque = () => {
  const ms = [...db.mov].reverse().slice(0, 200);
  const html = `<p class="muted">Toda entrada e saída de peças fica registrada aqui (vendas, cancelamentos, compras e ajustes).</p>
    ${ms.length ? `<div class="list">${ms.map(m => { const p = P(m.produtoId), v = p && p.variantes.find(x => x.id === m.varianteId); return `<div class="row" ${p ? `data-action="produto" data-id="${p.id}"` : ''}>
      <div class="main"><div class="t">${esc(p ? p.nome : 'Produto removido')}</div><div class="d">${esc(v ? varLabel(v) : '')} · ${esc(m.motivo)} · ${fdt(m.data)}</div></div>
      <div class="r t ${m.qtd < 0 ? 'neg' : 'pos'}">${m.qtd > 0 ? '+' : ''}${m.qtd}</div></div>`; }).join('')}</div>` : '<div class="card empty">Sem movimentações</div>'}`;
  return { title: 'Estoque', tab: 'produtos', html };
};

/* ---------- Clientes ---------- */
VIEWS.clientes = (p) => {
  const mm = today().slice(5, 7);
  const lista = () => {
    let cs = [...db.clientes];
    if (p.aniv) cs = cs.filter(c => c.nascimento && c.nascimento.slice(5, 7) === mm);
    if (p.dev) cs = cs.filter(c => debitoCliente(c.id) > 0);
    if (p.q) cs = cs.filter(c => match(`${c.nome} ${c.telefone} ${c.cpf} ${c.email}`, p.q));
    cs.sort((a, b) => a.nome.localeCompare(b.nome));
    if (!cs.length) return '<div class="card empty">Nenhum cliente</div>';
    return `<div class="list">${cs.map(c => {
      const vs = db.vendas.filter(v => v.clienteId === c.id && v.status !== 'cancelado'), deb = debitoCliente(c.id);
      return `<div class="row" data-action="cliente" data-id="${c.id}"><div class="thumb">${esc(initials(c.nome))}</div>
        <div class="main"><div class="t">${esc(c.nome)}</div><div class="d">${esc(c.telefone || '')} · ${vs.length} compra(s)</div></div>
        <div class="r"><div class="t">${fm(vs.reduce((s, v) => s + v.total, 0))}</div>${deb > 0 ? badge(['deve ' + fm(deb), 'bad']) : ''}</div></div>`;
    }).join('')}</div>`;
  };
  const html = `<div class="search"><input class="input" id="qcl" type="search" placeholder="Buscar cliente" value="${esc(p.q || '')}"></div>
    <div class="chips"><button class="chip ${!p.aniv && !p.dev ? 'on' : ''}" data-action="cliFiltro" data-k="">Todos (${db.clientes.length})</button>
    <button class="chip ${p.dev ? 'on' : ''}" data-action="cliFiltro" data-k="dev">Com débito</button>
    <button class="chip ${p.aniv ? 'on' : ''}" data-action="cliFiltro" data-k="aniv">🎂 Aniversariantes</button></div>
    <div id="clist">${lista()}</div>
    <button class="btn alt" data-action="csvClientes">Exportar planilha (CSV)</button>`;
  return {
    title: 'Clientes', tab: 'mais', html, actions: `<button data-action="novoCliente">+ Novo</button>`,
    after: el => { const q = $('#qcl', el); q.addEventListener('input', () => { p.q = q.value; $('#clist').innerHTML = lista(); }); },
  };
};
VIEWS.cliente = ({ id }) => {
  const c = C(id);
  if (!c) return { title: 'Cliente', html: '<div class="empty">Não encontrado</div>' };
  const vs = db.vendas.filter(v => v.clienteId === id).reverse();
  const ok = vs.filter(v => v.status !== 'cancelado');
  const tot = ok.reduce((s, v) => s + v.total, 0);
  const ab = db.lanc.filter(l => l.clienteId === id && l.origem === 'cliente' && l.status === 'aberto').sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const end = c.endereco || {};
  const html = `<div class="card" style="text-align:center"><div class="thumb" style="width:64px;height:64px;margin:0 auto;font-size:22px;border-radius:50%">${esc(initials(c.nome))}</div>
      <div style="font-size:20px;font-weight:800;margin-top:8px">${esc(c.nome)}</div>
      <div class="muted">${esc([c.telefone, c.email].filter(Boolean).join(' · '))}</div>
      ${c.cpf ? `<div class="tiny">CPF ${esc(c.cpf)}</div>` : ''}${c.nascimento ? `<div class="tiny">🎂 ${fds(c.nascimento)}</div>` : ''}</div>
    <div class="kpis"><div class="kpi"><div class="l">Total comprado</div><div class="v">${fm(tot)}</div><div class="s">${ok.length} compra(s)</div></div>
    <div class="kpi"><div class="l">Em aberto</div><div class="v ${ab.length ? 'neg' : ''}">${fm(debitoCliente(id))}</div><div class="s">${ab.length} parcela(s)</div></div>
    <div class="kpi"><div class="l">Ticket médio</div><div class="v">${fm(ok.length ? tot / ok.length : 0)}</div></div>
    <div class="kpi"><div class="l">Última compra</div><div class="v" style="font-size:17px">${ok[0] ? fd(ok[0].dia) : '—'}</div></div></div>
    <div class="btns">${c.telefone ? `<button class="btn" data-action="waCliente" data-id="${id}">WhatsApp</button>` : ''}<button class="btn orange" data-action="venderPara" data-id="${id}">Nova venda</button></div>
    ${end.rua || end.cidade ? `<div class="card mt"><h2>Endereço</h2>${esc([end.rua, end.numero, end.comp].filter(Boolean).join(', '))}<br>${esc([end.bairro, end.cidade, end.uf].filter(Boolean).join(' - '))} ${esc(end.cep || '')}</div>` : ''}
    ${c.obs ? `<div class="card"><h2>Observações</h2>${esc(c.obs)}</div>` : ''}
    ${ab.length ? `<div class="section-title">Parcelas em aberto</div><div class="list">${ab.map(rowLanc).join('')}</div>` : ''}
    <div class="section-title">Histórico de compras</div>
    ${vs.length ? `<div class="list">${vs.map(rowVenda).join('')}</div>` : '<div class="card empty">Ainda não comprou</div>'}
    <button class="btn alt mt" data-action="editarCliente" data-id="${id}">Editar cadastro</button>
    <button class="btn danger" data-action="excluirCliente" data-id="${id}">Excluir cliente</button>`;
  return { title: 'Cliente', tab: 'mais', html };
};
function sheetCliente(id, rapido = false) {
  const c = id ? C(id) : { nome: '', telefone: '', cpf: '', email: '', nascimento: '', endereco: {}, obs: '' };
  const e = c.endereco || {};
  openSheet(`<h3>${id ? 'Editar cliente' : 'Novo cliente'}</h3>
    <form data-form="cliente" data-id="${id || ''}" data-rapido="${rapido ? 1 : ''}">
      ${field('Nome completo *', inp('nome', c.nome, 'required autocomplete="name"'))}
      <div class="grid2">${field('WhatsApp / Telefone', inp('telefone', c.telefone, 'inputmode="tel" placeholder="(11) 99999-9999"'))}
      ${field('CPF', inp('cpf', c.cpf, 'inputmode="numeric" placeholder="000.000.000-00"'))}</div>
      <div class="grid2">${field('E-mail', inp('email', c.email, 'type="email"'))}${field('Nascimento', inp('nascimento', c.nascimento, 'type="date"'))}</div>
      <div class="grid2">${field('CEP', inp('cep', e.cep, 'inputmode="numeric" id="cep"'))}${field('Número', inp('numero', e.numero))}</div>
      ${field('Rua', inp('rua', e.rua, 'id="rua"'))}
      <div class="grid2">${field('Complemento', inp('comp', e.comp))}${field('Bairro', inp('bairro', e.bairro, 'id="bairro"'))}</div>
      <div class="grid2">${field('Cidade', inp('cidade', e.cidade, 'id="cidade"'))}${field('UF', inp('uf', e.uf, 'id="uf" maxlength="2"'))}</div>
      ${field('Observações (tamanho que usa, preferências…)', `<textarea class="input" name="obs">${esc(c.obs || '')}</textarea>`)}
      <button class="btn orange">Salvar cliente</button>
    </form>`, el => {
    const cep = $('#cep', el);
    cep.addEventListener('change', async () => {
      const d = onlyDigits(cep.value); if (d.length !== 8) return;
      try {
        const r = await fetch(`https://viacep.com.br/ws/${d}/json/`); const j = await r.json();
        if (!j.erro) { $('#rua', el).value = j.logradouro || ''; $('#bairro', el).value = j.bairro || ''; $('#cidade', el).value = j.localidade || ''; $('#uf', el).value = j.uf || ''; }
      } catch (_) { /* sem internet: preenche manualmente */ }
    });
  });
}
function cpfValido(cpf) {
  const d = onlyDigits(cpf); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (let t = 9; t < 11; t++) { let s = 0; for (let i = 0; i < t; i++) s += +d[i] * (t + 1 - i); if (((s * 10) % 11) % 10 !== +d[t]) return false; }
  return true;
}

/* ---------- Financeiro ---------- */
VIEWS.financeiro = (p) => {
  p.sub = p.sub || 'receber';
  const subs = { receber: 'A receber', pagar: 'A pagar', caixa: 'Fluxo de caixa' };
  let html = chips(subs, p.sub, 'finSub');
  const t = today();
  if (p.sub === 'receber') {
    p.f = p.f || 'atrasadas';
    const fs = { atrasadas: 'Atrasadas', proximas: 'A vencer', operadora: 'Cartões', recebidas: 'Recebidas' };
    let ls = db.lanc.filter(l => l.status !== 'cancelado');
    if (p.f === 'atrasadas') ls = ls.filter(atrasado);
    else if (p.f === 'proximas') ls = ls.filter(l => l.origem === 'cliente' && l.status === 'aberto' && l.vencimento >= t);
    else if (p.f === 'operadora') ls = ls.filter(l => l.origem === 'operadora' && !recebido(l));
    else ls = ls.filter(l => recebido(l) && l.origem === 'cliente').sort((a, b) => (b.pagoEm || '').localeCompare(a.pagoEm || ''));
    if (p.f !== 'recebidas') ls.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const totAtr = db.lanc.filter(atrasado).reduce((s, l) => s + valorAtualizado(l), 0);
    const totCli = db.lanc.filter(l => l.origem === 'cliente' && l.status === 'aberto').reduce((s, l) => s + l.valor, 0);
    const totOp = db.lanc.filter(l => l.origem === 'operadora' && l.status !== 'cancelado' && !recebido(l)).reduce((s, l) => s + l.valor, 0);
    html += `<div class="kpis"><div class="kpi"><div class="l">Crediário/boleto em aberto</div><div class="v">${fm(totCli)}</div><div class="s neg">${fm(totAtr)} atrasado</div></div>
      <div class="kpi"><div class="l">Cartões a cair</div><div class="v">${fm(totOp)}</div><div class="s">líquido de taxas</div></div></div>
      ${chips(fs, p.f, 'finF')}
      ${p.f === 'operadora' ? '<p class="tiny">Vendas no crédito parcelado caem na sua conta uma parcela por mês (D+30, D+60…). Se você antecipa na maquininha, considere a taxa de antecipação.</p>' : ''}
      ${ls.length ? `<div class="list">${ls.slice(0, 300).map(rowLanc).join('')}</div>` : '<div class="card empty">Nada aqui 🎉</div>'}`;
  } else if (p.sub === 'pagar') {
    p.f = ['abertas', 'pagas'].includes(p.f) ? p.f : 'abertas';
    let ds = db.despesas.filter(d => p.f === 'abertas' ? !d.pagoEm : d.pagoEm);
    ds.sort((a, b) => p.f === 'abertas' ? a.vencimento.localeCompare(b.vencimento) : b.pagoEm.localeCompare(a.pagoEm));
    const ab = db.despesas.filter(d => !d.pagoEm);
    html += `<div class="kpis"><div class="kpi"><div class="l">Contas em aberto</div><div class="v">${fm(ab.reduce((s, d) => s + num(d.valor), 0))}</div><div class="s neg">${ab.filter(d => d.vencimento < t).length} vencida(s)</div></div>
      <div class="kpi"><div class="l">Pago este mês</div><div class="v">${fm(db.despesas.filter(d => d.pagoEm && d.pagoEm >= range('mes')[0]).reduce((s, d) => s + num(d.valor), 0))}</div></div></div>
      ${chips({ abertas: 'Em aberto', pagas: 'Pagas' }, p.f, 'finF')}
      ${ds.length ? `<div class="list">${ds.map(d => `<div class="row" data-action="despesa" data-id="${d.id}">
        <div class="main"><div class="t">${esc(d.descricao)} ${d.recorrente ? '🔁' : ''}</div><div class="d">${esc(d.categoria)} · venc. ${fd(d.vencimento)}</div></div>
        <div class="r"><div class="t">${fm(d.valor)}</div>${d.pagoEm ? badge(['Pago ' + fds(d.pagoEm), 'good']) : d.vencimento < t ? badge(['Vencida', 'bad']) : badge(['A pagar', 'warn'])}</div></div>`).join('')}</div>` : '<div class="card empty">Nenhuma conta</div>'}
      <button class="btn orange" data-action="novaDespesa">+ Nova conta a pagar</button>`;
  } else {
    p.m = p.m || t.slice(0, 7);
    const a = p.m + '-01', b = addDays(addMonths(a, 1), -1);
    const ent = db.lanc.filter(l => l.status !== 'cancelado' && recebido(l)).map(l => ({ d: l.auto ? l.vencimento : l.pagoEm, v: l.auto ? l.valor : (l.valorPago ?? l.valor) })).filter(x => x.d >= a && x.d <= b);
    const sai = db.despesas.filter(d => d.pagoEm && d.pagoEm >= a && d.pagoEm <= b);
    const E = ent.reduce((s, x) => s + x.v, 0), S = sai.reduce((s, d) => s + num(d.valor), 0);
    const proj = dias => {
      const lim = addDays(t, dias);
      const e = db.lanc.filter(l => l.status !== 'cancelado' && !recebido(l) && l.vencimento <= lim).reduce((s, l) => s + l.valor, 0);
      const s = db.despesas.filter(d => !d.pagoEm && d.vencimento <= lim).reduce((s2, d) => s2 + num(d.valor), 0);
      return [e, s];
    };
    const [y, m] = p.m.split('-');
    html += `<div class="chips"><button class="chip" data-action="mesNav" data-d="-1">‹</button><button class="chip on">${MESES[+m - 1]} ${y}</button><button class="chip" data-action="mesNav" data-d="1">›</button></div>
      <div class="card sum"><div class="line"><span>Entradas (dinheiro que caiu)</span><b class="pos">${fm(E)}</b></div>
      <div class="line"><span>Saídas (contas pagas)</span><b class="neg">−${fm(S)}</b></div>
      <div class="line total"><span>Saldo do mês</span><span class="${E - S < 0 ? 'neg' : 'pos'}">${fm(E - S)}</span></div></div>
      <div class="section-title">Saídas por categoria</div><div class="card">${hbars(CAT_DESP.map(cat => ({ l: cat, v: sai.filter(d => d.categoria === cat).reduce((s, d) => s + num(d.valor), 0) })).filter(r => r.v > 0))}</div>
      <div class="section-title">Projeção (a partir de hoje)</div>
      <div class="card"><table class="tbl"><tr><th>Período</th><th class="n">A entrar</th><th class="n">A sair</th><th class="n">Saldo</th></tr>
      ${[30, 60, 90].map(dd => { const [e, s] = proj(dd); return `<tr><td>${dd} dias</td><td class="n pos">${fm(e)}</td><td class="n neg">${fm(s)}</td><td class="n"><b>${fm(e - s)}</b></td></tr>`; }).join('')}</table>
      <p class="tiny">Inclui parcelas de cartão a cair, crediário/boletos a receber e contas a pagar cadastradas.</p></div>`;
  }
  return { title: 'Financeiro', tab: 'mais', html, actions: p.sub === 'pagar' ? `<button data-action="novaDespesa">+ Conta</button>` : '' };
};
function sheetDespesa(id) {
  const d = id ? db.despesas.find(x => x.id === id) : { descricao: '', categoria: CAT_DESP[0], valor: '', vencimento: today(), recorrente: false, pagoEm: null, obs: '' };
  openSheet(`<h3>${id ? 'Conta a pagar' : 'Nova conta a pagar'}</h3>
    <form data-form="despesa" data-id="${id || ''}">
      ${field('Descrição *', inp('descricao', d.descricao, 'required placeholder="Ex.: Aluguel da loja"'))}
      ${field('Categoria', `<select class="input" name="categoria">${CAT_DESP.map(c => `<option ${c === d.categoria ? 'selected' : ''}>${c}</option>`).join('')}</select>`)}
      <div class="grid2">${field('Valor *', money('valor', d.valor, 'required'))}${field('Vencimento', inp('vencimento', d.vencimento, 'type="date"'))}</div>
      ${!id ? field('Repetir', `<select class="input" name="repetir"><option value="1">Só uma vez</option><option value="rec">Todo mês (recorrente)</option>${[2, 3, 4, 5, 6, 10, 12].map(n => `<option value="${n}">Parcelar em ${n}x</option>`).join('')}</select>`) : ''}
      <label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="pago" ${d.pagoEm ? 'checked' : ''}> Já está paga</label>
      <button class="btn orange">Salvar</button>
    </form>
    ${id ? `${!d.pagoEm ? `<button class="btn mt" data-action="pagarDespesa" data-id="${id}">Marcar como paga hoje</button>` : ''}<button class="btn danger mt" data-action="excluirDespesa" data-id="${id}">Excluir</button>` : ''}`);
}

/* ---------- Relatórios ---------- */
VIEWS.relatorios = (p) => {
  p.per = p.per || 'mes';
  const per = { ...PERIODOS }; delete per.hoje;
  const r = range(p.per === 'tudo' ? 'tudo' : p.per);
  let rr = r;
  if (p.per === 'tudo') { const ds = db.vendas.map(v => v.dia).sort(); rr = [ds[0] || today(), today()]; }
  const vs = vendasEntre(r), s = stats(vs);
  const desp = despesasEntre(rr).reduce((a, d) => a + num(d.valor), 0);
  const liquido = s.lucroBruto - desp;
  const agg = (key) => { const m = {}; for (const v of vs) { const k = key(v); m[k] = (m[k] || 0) + v.total; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const prods = {}, cats = {};
  for (const v of vs) for (const i of v.itens) {
    const k = i.produtoId || i.nome;
    prods[k] = prods[k] || { nome: i.nome, q: 0, v: 0, l: 0 };
    prods[k].q += i.qtd; prods[k].v += i.preco * i.qtd; prods[k].l += (i.preco - i.custo) * i.qtd;
    const cat = (P(i.produtoId) || {}).categoria || 'Outros'; cats[cat] = (cats[cat] || 0) + i.preco * i.qtd;
  }
  const topP = Object.values(prods).sort((a, b) => b.q - a.q).slice(0, 10);
  const topC = agg(v => v.clienteId || '').filter(([k]) => k).slice(0, 8);
  const tamanhos = {};
  for (const v of vs) for (const i of v.itens) { const t = (i.variante || '').split(' / ')[0] || '—'; tamanhos[t] = (tamanhos[t] || 0) + i.qtd; }
  const html = `${chips(per, p.per, 'relPer')}
    <div class="card">${barChart(serieDiaria(rr))}</div>
    <div class="section-title">Resultado (DRE simplificado)</div>
    <div class="card sum">
      <div class="line"><span>Vendas brutas (${s.n} vendas · ${s.pecas} peças)</span><b>${fm(s.bruto)}</b></div>
      <div class="line"><span>(−) Descontos</span><b class="neg">−${fm(s.desconto)}</b></div>
      <div class="line"><span>(+) Fretes cobrados</span><b>${fm(s.frete)}</b></div>
      <div class="line"><span>(+) Juros de parcelamento</span><b>${fm(s.juros)}</b></div>
      <div class="line total" style="font-size:16px"><span>Receita</span><span>${fm(s.receita)}</span></div>
      <div class="line"><span>(−) Taxas de cartão/Pix/boleto</span><b class="neg">−${fm(s.taxas)}</b></div>
      <div class="line"><span>(−) Custo das mercadorias (CMV)</span><b class="neg">−${fm(s.cmv)}</b></div>
      <div class="line total" style="font-size:16px"><span>Lucro bruto</span><span class="${s.lucroBruto < 0 ? 'neg' : ''}">${fm(s.lucroBruto)}</span></div>
      <div class="line"><span>(−) Despesas do período</span><b class="neg">−${fm(desp)}</b></div>
      <div class="line total"><span>Lucro líquido</span><span class="${liquido < 0 ? 'neg' : 'pos'}">${fm(liquido)}</span></div>
      <div class="tiny right">Margem líquida ${s.receita ? (liquido / s.receita * 100).toFixed(1) : '0'}% · Ticket médio ${fm(s.ticket)}</div>
    </div>
    <div class="section-title">Por forma de pagamento</div><div class="card">${hbars(agg(v => v.pagamento.forma).map(([k, v]) => ({ l: FORMAS[k]?.nome || k, v })))}</div>
    <div class="section-title">Por canal</div><div class="card">${hbars(agg(v => v.canal).map(([k, v]) => ({ l: CANAIS[k] || k, v })))}</div>
    <div class="section-title">Por categoria</div><div class="card">${hbars(Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })))}</div>
    <div class="section-title">Mais vendidos</div>
    <div class="card">${topP.length ? `<table class="tbl"><tr><th>Produto</th><th class="n">Qtd</th><th class="n">Vendido</th><th class="n">Lucro</th></tr>
      ${topP.map(x => `<tr><td>${esc(x.nome)}</td><td class="n">${x.q}</td><td class="n">${fm(x.v)}</td><td class="n">${fm(x.l)}</td></tr>`).join('')}</table>` : '<div class="empty">Sem vendas</div>'}</div>
    <div class="section-title">Tamanhos mais vendidos</div><div class="card">${hbars(Object.entries(tamanhos).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, v]) => ({ l, v, f: n => n + ' pç' })))}</div>
    <div class="section-title">Melhores clientes</div>
    <div class="card">${topC.length ? `<table class="tbl">${topC.map(([k, v]) => `<tr><td>${esc((C(k) || {}).nome || '—')}</td><td class="n">${fm(v)}</td></tr>`).join('')}</table>` : '<div class="empty">Sem vendas com cliente identificado</div>'}</div>
    <button class="btn alt" data-action="csvVendas">Exportar vendas (CSV)</button>`;
  return { title: 'Relatórios', tab: 'mais', html };
};

/* ---------- Cupons ---------- */
VIEWS.cupons = () => {
  const html = `<p class="muted">Crie cupons para Instagram, aniversariantes e clientes fiéis. O cupom é aplicado no carrinho.</p>
    ${db.cupons.length ? `<div class="list">${db.cupons.map(c => `<div class="row" data-action="cupom" data-id="${c.id}">
      <div class="thumb" style="font-size:12px">%</div><div class="main"><div class="t">${esc(c.codigo)}</div>
      <div class="d">${c.tipo === '%' ? c.valor + '% off' : fm(c.valor) + ' off'}${c.validade ? ' · até ' + fd(c.validade) : ''} · ${c.usos || 0} uso(s)</div></div>
      <div class="r">${c.ativo && (!c.validade || c.validade >= today()) ? badge(['Ativo', 'good']) : badge(['Inativo', 'mute'])}</div></div>`).join('')}</div>` : '<div class="card empty">Nenhum cupom</div>'}
    <button class="btn orange" data-action="cupom">+ Novo cupom</button>`;
  return { title: 'Cupons', tab: 'mais', html };
};
function sheetCupom(id) {
  const c = id ? db.cupons.find(x => x.id === id) : { codigo: '', tipo: '%', valor: 10, validade: '', ativo: true, minimo: 0 };
  openSheet(`<h3>${id ? 'Editar cupom' : 'Novo cupom'}</h3><form data-form="cupom" data-id="${id || ''}">
    ${field('Código', inp('codigo', c.codigo, 'required style="text-transform:uppercase" placeholder="VERAO10"'))}
    <div class="grid2">${field('Tipo', `<select class="input" name="tipo"><option value="%" ${c.tipo === '%' ? 'selected' : ''}>% porcentagem</option><option value="R$" ${c.tipo === 'R$' ? 'selected' : ''}>R$ valor fixo</option></select>`)}
    ${field('Valor', money('valor', c.valor))}</div>
    <div class="grid2">${field('Compra mínima', money('minimo', c.minimo))}${field('Válido até', inp('validade', c.validade, 'type="date"'))}</div>
    <label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ativo" ${c.ativo ? 'checked' : ''}> Ativo</label>
    <button class="btn orange">Salvar</button></form>
    ${id ? `<button class="btn danger mt" data-action="excluirCupom" data-id="${id}">Excluir</button>` : ''}`);
}

/* ---------- Mais ---------- */
VIEWS.mais = () => {
  const items = [
    ['clientes', '👥', 'Clientes', `${db.clientes.length} cadastrados`],
    ['financeiro', '💰', 'Financeiro', 'Receber, pagar, caixa'],
    ['relatorios', '📊', 'Relatórios', 'Lucro, DRE, rankings'],
    ['cupons', '🏷️', 'Cupons', 'Descontos e promoções'],
    ['estoque', '📦', 'Estoque', 'Movimentações'],
    ['config', '⚙️', 'Configurações', 'Loja, Pix, taxas, juros'],
    ['backup', '💾', 'Backup', 'Salvar e restaurar dados'],
    ['ajuda', '📱', 'Instalar no iPhone', 'E dicas de uso'],
  ];
  return { title: 'Mais', html: `<div class="menu-grid">${items.map(([k, ic, t, d]) => `<button class="menu-item" data-action="tab" data-k="${k}"><div class="ic">${ic}</div><b>${t}</b><span>${d}</span></button>`).join('')}</div>` };
};

/* ---------- Configurações ---------- */
VIEWS.config = () => {
  const c = db.cfg;
  const html = `<form data-form="config">
    <div class="section-title">Dados da loja</div><div class="card">
      ${field('Nome da loja', inp('loja.nome', c.loja.nome))}
      <div class="grid2">${field('CNPJ / CPF', inp('loja.cnpj', c.loja.cnpj))}${field('WhatsApp', inp('loja.telefone', c.loja.telefone, 'inputmode="tel"'))}</div>
      <div class="grid2">${field('Instagram', inp('loja.instagram', c.loja.instagram))}${field('Cidade', inp('loja.cidade', c.loja.cidade))}</div>
      ${field('Endereço', inp('loja.endereco', c.loja.endereco))}</div>
    <div class="section-title">Pix</div><div class="card">
      ${field('Chave Pix (CNPJ, CPF, e-mail, celular +55… ou aleatória)', inp('pix.chave', c.pix.chave))}
      <div class="grid2">${field('Nome do recebedor', inp('pix.nome', c.pix.nome))}${field('Cidade do recebedor', inp('pix.cidade', c.pix.cidade))}</div>
      <p class="tiny">Usado para gerar QR Code e "copia e cola" com o valor da venda. Celular deve ir no formato +5511999999999.</p></div>
    <div class="section-title">Taxas da maquininha / gateway (%)</div><div class="card">
      <div class="grid3">${field('Pix', money('taxas.pix', c.taxas.pix))}${field('Débito', money('taxas.debito', c.taxas.debito))}${field('Crédito 1x', money('taxas.credito1', c.taxas.credito1))}</div>
      <div class="grid3">${Object.keys(c.taxas.parcelado).map(n => field(`Crédito ${n}x`, money(`taxas.parcelado.${n}`, c.taxas.parcelado[n]))).join('')}</div>
      <div class="grid2">${field('Link de pagamento', money('taxas.link', c.taxas.link))}${field('Boleto (R$ fixo)', money('taxas.boletoFixo', c.taxas.boletoFixo))}</div>
      <p class="tiny">Consulte as taxas no app da sua maquininha (Stone, Cielo, PagBank, InfinitePay, Mercado Pago, Ton…).</p></div>
    <div class="section-title">Parcelamento e juros</div><div class="card">
      <div class="grid2">${field('Parcelar sem juros até', inp('juros.semJurosAte', c.juros.semJurosAte, 'inputmode="numeric"'))}${field('Juros ao mês acima disso (%)', money('juros.taxaMes', c.juros.taxaMes))}</div>
      <div class="grid2">${field('Máx. parcelas cartão', inp('maxParcelas', c.maxParcelas, 'inputmode="numeric"'))}${field('Máx. parcelas crediário', inp('crediarioMax', c.crediarioMax, 'inputmode="numeric"'))}</div>
      <div class="grid2">${field('Multa por atraso (%)', money('juros.multa', c.juros.multa))}${field('Juros de mora ao mês (%)', money('juros.moraMes', c.juros.moraMes))}</div>
      <p class="tiny">Pelo Código de Defesa do Consumidor a multa por atraso é limitada a 2%.</p></div>
    <div class="section-title">Metas e estoque</div><div class="card">
      <div class="grid3">${field('Meta mensal (R$)', money('metaMensal', c.metaMensal))}${field('Estoque mínimo', inp('estoqueMinimo', c.estoqueMinimo, 'inputmode="numeric"'))}${field('Prazo boleto (dias)', inp('prazoBoleto', c.prazoBoleto, 'inputmode="numeric"'))}</div></div>
    <button class="btn orange">Salvar configurações</button></form>`;
  return { title: 'Configurações', tab: 'mais', html };
};

VIEWS.backup = () => {
  const tam = (new Blob([localStorage.getItem(KEY) || '']).size / 1024).toFixed(0);
  const html = `<div class="card"><h2>Seus dados</h2><p class="muted">Tudo fica salvo neste iPhone (${tam} KB). <b>Se apagar o app ou limpar o Safari, os dados somem.</b> Faça backup toda semana e guarde no iCloud Drive, e-mail ou WhatsApp.</p>
      <p class="tiny">${db.produtos.length} produtos · ${db.clientes.length} clientes · ${db.vendas.length} vendas · ${db.despesas.length} contas</p>
      ${db.ultimoBackup ? `<p class="tiny">Último backup: ${fdt(db.ultimoBackup)}</p>` : '<div class="alert warn">Você ainda não fez nenhum backup.</div>'}</div>
    <button class="btn" data-action="exportar">Fazer backup agora</button>
    <label class="btn alt" style="margin-top:8px">Restaurar backup<input type="file" accept=".json,application/json" id="imp" hidden></label>
    <div class="section-title">Planilhas</div>
    <div class="btns"><button class="btn alt" data-action="csvVendas">Vendas</button><button class="btn alt" data-action="csvClientes">Clientes</button><button class="btn alt" data-action="csvProdutos">Produtos</button></div>
    <div class="section-title">Zona de perigo</div>
    <button class="btn danger" data-action="apagarTudo">Apagar todos os dados</button>`;
  return {
    title: 'Backup', tab: 'mais', html,
    after: el => $('#imp', el).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d.produtos || !d.vendas) throw new Error('arquivo inválido');
        if (!ask(`Restaurar backup com ${d.vendas.length} vendas e ${d.produtos.length} produtos? Os dados atuais serão substituídos.`)) return;
        localStorage.setItem(KEY, JSON.stringify(d)); db = loadDB(); toast('✓ Backup restaurado'); go('inicio', {}, true);
      } catch (err) { toast('Arquivo de backup inválido'); }
    }),
  };
};

VIEWS.ajuda = () => ({
  title: 'Instalar no iPhone', tab: 'mais',
  html: `<div class="card"><h2>Instalar como aplicativo</h2>
    <ol style="padding-left:20px;margin:0;line-height:1.7">
      <li>Abra este endereço no <b>Safari</b> do iPhone.</li>
      <li>Toque em <b>Compartilhar</b> (quadrado com seta ↑).</li>
      <li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li>
      <li>Pronto! O ícone da Sport Wave aparece na tela e o app abre em tela cheia, funcionando até sem internet.</li>
    </ol></div>
    <div class="card"><h2>Rotina recomendada</h2>
    <ul style="padding-left:20px;margin:0;line-height:1.7">
      <li><b>Configure</b> chave Pix e taxas da sua maquininha em Configurações.</li>
      <li><b>Cadastre produtos</b> com custo — é assim que o app calcula seu lucro real.</li>
      <li><b>Toda venda</b> passa pelo botão Vender (estoque baixa sozinho).</li>
      <li><b>Cadastre contas</b> (aluguel, fornecedor, anúncios) em Financeiro › A pagar.</li>
      <li><b>Toda segunda</b>: veja atrasados em Financeiro e cobre pelo WhatsApp.</li>
      <li><b>Toda semana</b>: faça backup.</li>
      <li><b>Todo mês</b>: confira o Lucro líquido em Relatórios.</li>
    </ul></div>
    <div class="card"><h2>Glossário rápido</h2>
    <p class="muted"><b>Ticket médio</b>: valor médio por venda. <b>CMV</b>: quanto custaram as peças vendidas. <b>Margem</b>: % do preço que vira lucro. <b>Markup</b>: quantas vezes o preço é maior que o custo. <b>Líquido</b>: o que sobra depois da taxa da maquininha. <b>Crediário</b>: venda parcelada pela própria loja (você assume o risco). <b>D+30</b>: dinheiro cai 30 dias depois.</p></div>`,
});

/* ============================== Formulários ============================== */
const FORMS = {
  cliente(fd, form) {
    const nome = fd.get('nome').trim();
    if (!nome) return toast('Informe o nome');
    const cpf = fd.get('cpf').trim();
    if (cpf && !cpfValido(cpf)) return toast('CPF inválido');
    const id = form.dataset.id;
    const dados = {
      nome, telefone: fd.get('telefone').trim(), cpf, email: fd.get('email').trim(), nascimento: fd.get('nascimento'), obs: fd.get('obs'),
      endereco: { cep: fd.get('cep'), rua: fd.get('rua'), numero: fd.get('numero'), comp: fd.get('comp'), bairro: fd.get('bairro'), cidade: fd.get('cidade'), uf: fd.get('uf').toUpperCase() },
    };
    let c;
    if (id) { c = C(id); Object.assign(c, dados); }
    else { c = { id: uid(), criadoEm: new Date().toISOString(), ...dados }; db.clientes.push(c); }
    save(); closeSheet(); toast('✓ Cliente salvo');
    if (form.dataset.rapido) { cart.clienteId = c.id; }
    render();
  },
  receber(fd, form) {
    const l = db.lanc.find(x => x.id === form.dataset.id);
    l.status = 'pago'; l.pagoEm = fd.get('data') || today(); l.valorPago = num(fd.get('valor')); l.formaRecebida = fd.get('forma');
    save(); closeSheet(); toast('✓ Recebimento registrado'); render();
  },
  despesa(fd, form) {
    const id = form.dataset.id;
    const base = { descricao: fd.get('descricao').trim(), categoria: fd.get('categoria'), valor: num(fd.get('valor')), vencimento: fd.get('vencimento') || today() };
    if (!base.descricao || !base.valor) return toast('Preencha descrição e valor');
    const pago = fd.get('pago') === 'on';
    if (id) {
      const d = db.despesas.find(x => x.id === id); Object.assign(d, base);
      if (pago && !d.pagoEm) pagarDespesa(d); else if (!pago) d.pagoEm = null;
    } else {
      const rep = fd.get('repetir');
      if (rep === 'rec' || rep === '1') {
        const d = { id: uid(), ...base, recorrente: rep === 'rec', pagoEm: null };
        db.despesas.push(d); if (pago) pagarDespesa(d);
      } else {
        const n = +rep, v = r2(base.valor / n);
        for (let k = 0; k < n; k++) db.despesas.push({ id: uid(), ...base, descricao: `${base.descricao} (${k + 1}/${n})`, valor: k === n - 1 ? r2(base.valor - v * (n - 1)) : v, vencimento: addMonths(base.vencimento, k), recorrente: false, pagoEm: pago && k === 0 ? today() : null });
      }
    }
    save(); closeSheet(); toast('✓ Conta salva'); render();
  },
  cupom(fd, form) {
    const id = form.dataset.id;
    const codigo = fd.get('codigo').trim().toUpperCase().replace(/\s+/g, '');
    if (!codigo) return toast('Informe o código');
    if (db.cupons.some(c => c.codigo === codigo && c.id !== id)) return toast('Já existe um cupom com esse código');
    const dados = { codigo, tipo: fd.get('tipo'), valor: num(fd.get('valor')), minimo: num(fd.get('minimo')), validade: fd.get('validade'), ativo: fd.get('ativo') === 'on' };
    if (id) Object.assign(db.cupons.find(c => c.id === id), dados); else db.cupons.push({ id: uid(), usos: 0, ...dados });
    save(); closeSheet(); toast('✓ Cupom salvo'); render();
  },
  config(fd) {
    for (const [k, v] of fd.entries()) {
      const path = k.split('.'); let o = db.cfg;
      for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
      const last = path[path.length - 1], old = o[last];
      o[last] = typeof old === 'number' ? num(v) : v;
    }
    save(); toast('✓ Configurações salvas'); render();
  },
  entrada(fd, form) {
    const p = P(form.dataset.id), vr = p.variantes.find(v => v.id === fd.get('variante'));
    const q = parseInt(fd.get('qtd'), 10) || 0, custo = num(fd.get('custo'));
    if (q <= 0) return toast('Informe a quantidade');
    vr.estoque = (+vr.estoque || 0) + q;
    db.mov.push({ id: uid(), data: new Date().toISOString(), produtoId: p.id, varianteId: vr.id, qtd: q, motivo: 'Compra / entrada' + (fd.get('fornecedor') ? ' — ' + fd.get('fornecedor') : '') });
    if (custo && fd.get('atualizarCusto') === 'on') p.custo = custo;
    if (fd.get('gerarConta') === 'on' && custo) db.despesas.push({ id: uid(), descricao: `Compra ${p.nome} (${q} un.)${fd.get('fornecedor') ? ' — ' + fd.get('fornecedor') : ''}`, categoria: CAT_DESP[0], valor: r2(custo * q), vencimento: fd.get('venc') || today(), recorrente: false, pagoEm: null });
    save(); closeSheet(); toast('✓ Estoque atualizado');
    const c = cur(); if (c.v === 'produto') c.p.d = null; render();
  },
};
function pagarDespesa(d) {
  d.pagoEm = today();
  if (d.recorrente) { d.recorrente = false; db.despesas.push({ ...d, id: uid(), pagoEm: null, recorrente: true, vencimento: addMonths(d.vencimento, 1) }); }
}

/* ============================== CSV / arquivos ============================== */
function baixar(nome, conteudo, tipo) {
  const blob = new Blob([conteudo], { type: tipo });
  const file = new File([blob], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: nome }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove();
}
function csv(rows) { return '﻿' + rows.map(r => r.map(c => { c = String(c ?? ''); return /[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c; }).join(';')).join('\n'); }
const n2 = v => String(r2(v)).replace('.', ',');
const ACOES_CSV = {
  csvVendas: () => baixar(`vendas-${today()}.csv`, csv([['Número', 'Data', 'Cliente', 'Canal', 'Itens', 'Subtotal', 'Desconto', 'Frete', 'Total', 'Forma', 'Parcelas', 'Juros', 'Cliente pagou', 'Taxa', 'Líquido', 'Custo', 'Lucro', 'Status'],
    ...db.vendas.map(v => { const custo = v.itens.reduce((s, i) => s + i.custo * i.qtd, 0); return [v.numero, fdt(v.data), (C(v.clienteId) || {}).nome || 'Consumidor', CANAIS[v.canal], v.itens.map(i => `${i.qtd}x ${i.nome} ${i.variante}`).join(' | '), n2(v.subtotal), n2(v.desconto), n2(v.frete), n2(v.total), FORMAS[v.pagamento.forma]?.nome, v.pagamento.n, n2(v.pagamento.juros), n2(v.pagamento.totalCliente), n2(v.pagamento.taxa), n2(v.pagamento.liquido), n2(custo), n2(v.pagamento.liquido - custo), STATUS_PEDIDO[v.status][0]]; })]), 'text/csv'),
  csvClientes: () => baixar(`clientes-${today()}.csv`, csv([['Nome', 'Telefone', 'CPF', 'E-mail', 'Nascimento', 'Cidade', 'Compras', 'Total comprado', 'Em aberto'],
    ...db.clientes.map(c => { const vs = db.vendas.filter(v => v.clienteId === c.id && v.status !== 'cancelado'); return [c.nome, c.telefone, c.cpf, c.email, fd(c.nascimento), (c.endereco || {}).cidade, vs.length, n2(vs.reduce((s, v) => s + v.total, 0)), n2(debitoCliente(c.id))]; })]), 'text/csv'),
  csvProdutos: () => baixar(`produtos-${today()}.csv`, csv([['Produto', 'SKU', 'Categoria', 'Variação', 'Estoque', 'Custo', 'Preço', 'Promoção'],
    ...db.produtos.flatMap(p => p.variantes.map(v => [p.nome, p.sku, p.categoria, varLabel(v), v.estoque, n2(p.custo), n2(p.preco), n2(p.promo)]))]), 'text/csv'),
};

/* ============================== Ações (cliques) ============================== */
const A = {
  ...ACOES_CSV,
  tab: el => {
    const k = el.dataset.k, p = {};
    if (el.dataset.sub) p.sub = el.dataset.sub;
    if (el.dataset.aniv) p.aniv = true;
    const raiz = ['inicio', 'vender', 'vendas', 'produtos', 'mais'];
    if (raiz.includes(k)) go(k, p, true);
    else { if (!['mais'].includes(stack[0].v)) stack = [{ v: 'mais', p: {} }]; go(k, p); }
  },
  back: () => back(),
  closeSheet: () => closeSheet(),
  print: () => window.print(),
  copy: async el => { try { await navigator.clipboard.writeText(el.dataset.text); toast('✓ Copiado'); } catch { toast('Não foi possível copiar'); } },
  sharePix: el => navigator.share ? navigator.share({ text: el.dataset.text }).catch(() => {}) : A.copy(el),
  goCfg: () => { closeSheet(); A.tab({ dataset: { k: 'config' } }); },
  demo: () => { carregarDemo(); toast('✓ Dados de exemplo carregados'); render(); },
  estoqueBaixo: () => go('produtos', { cat: '_baixo' }, true),

  // vender
  venderCat: el => { cur().p.cat = el.dataset.k; render(); },
  addProd: el => escolherVariante(el.dataset.id),
  addVar: el => { addAoCarrinho(el.dataset.id, el.dataset.v); closeSheet(); render(); },
  goCarrinho: () => go('carrinho'),
  vendaAvulsa: () => {
    const nome = prompt('Descrição do item avulso:'); if (!nome) return;
    const preco = num(prompt('Preço (R$):', '0,00')); if (!preco) return;
    cart.itens.push({ produtoId: null, varianteId: null, nome, variante: 'Avulso', preco, custo: 0, qtd: 1 });
    toast('✓ Item adicionado'); render();
  },
  qtd: el => { const i = cart.itens[el.dataset.k]; i.qtd += +el.dataset.d; if (i.qtd <= 0) cart.itens.splice(el.dataset.k, 1); render(); },
  editPreco: el => { const i = cart.itens[el.dataset.k]; const v = prompt(`Preço unitário de ${i.nome}:`, mv(i.preco)); if (v != null && num(v) >= 0) { i.preco = num(v); render(); } },
  cartSet: el => { cart[el.dataset.f] = el.dataset.k; render(); },
  toggleDesc: () => { cart.descTipo = cart.descTipo === 'R$' ? '%' : 'R$'; render(); },
  aplicarCupom: () => {
    const code = ($('#cupomIn').value || '').trim().toUpperCase();
    cart.cupom = code;
    if (!code) { cart.cupomId = null; return render(); }
    const c = db.cupons.find(x => x.codigo === code);
    const sub = cart.itens.reduce((s, i) => s + i.preco * i.qtd, 0);
    if (!c || !c.ativo) { cart.cupomId = null; toast('Cupom inválido'); }
    else if (c.validade && c.validade < today()) { cart.cupomId = null; toast('Cupom vencido'); }
    else if (num(c.minimo) && sub < num(c.minimo)) { cart.cupomId = null; toast(`Compra mínima de ${fm(c.minimo)}`); }
    else { cart.cupomId = c.id; toast('✓ Cupom aplicado'); }
    render();
  },
  forma: el => { cart.forma = el.dataset.k; cart.n = 1; if (cart.forma !== 'crediario') cart.entrada = 0; render(); },
  parc: el => { cart.n = +el.dataset.k; document.querySelectorAll('#instBox button').forEach(b => b.classList.toggle('on', b === el)); atualizarResumo('n'); },
  escolherCliente: () => sheetEscolherCliente(),
  setCliente: el => { cart.clienteId = el.dataset.id || null; closeSheet(); render(); },
  novoClienteRapido: () => sheetCliente(null, true),
  limparCarrinho: () => { if (ask('Esvaziar o carrinho?')) { cart = novoCarrinho(); go('vender', {}, true); } },
  finalizar: () => {
    const t = totaisCarrinho();
    if (cart.forma === 'dinheiro' && num(cart.recebido) && num(cart.recebido) < t.pg.totalCliente) return toast('Valor recebido menor que o total');
    if (!ask(`Confirmar venda de ${fm(t.pg.totalCliente)} — ${descPag(t.pg)}?`)) return;
    const v = finalizarVenda();
    if (!v) return;
    stack = [{ v: 'vendas', p: {} }]; go('venda', { id: v.id });
    if (v.pagamento.forma === 'pix') sheetPix(v.pagamento.totalCliente, 'SW' + v.numero, `Pix — venda #${v.numero}`);
    else { sheetRecibo(v); }
    toast('✓ Venda registrada!');
  },

  // vendas
  vendasPer: el => { cur().p.per = el.dataset.k; render(); },
  vendasSt: el => { cur().p.st = el.dataset.k; render(); },
  venda: el => go('venda', { id: el.dataset.id }),
  recibo: el => sheetRecibo(V(el.dataset.id)),
  shareRecibo: el => { const t = textoRecibo(V(el.dataset.id)).replace(/\*/g, ''); navigator.share ? navigator.share({ text: t }).catch(() => {}) : A.copy({ dataset: { text: t } }); },
  waRecibo: el => { const v = V(el.dataset.id); wa(C(v.clienteId).telefone, textoRecibo(v)); },
  pixVenda: el => { const v = V(el.dataset.id); sheetPix(v.pagamento.totalCliente, 'SW' + v.numero, `Pix — venda #${v.numero}`); },
  enviar: el => { const v = V(el.dataset.id); const r = prompt('Código de rastreio (opcional):', v.rastreio || ''); if (r === null) return; v.rastreio = r; v.status = 'enviado'; save(); render(); toast('✓ Marcado como enviado'); },
  entregue: el => { V(el.dataset.id).status = 'entregue'; save(); render(); },
  cancelarVenda: el => { if (ask('Cancelar esta venda? As peças voltam ao estoque e as parcelas em aberto são canceladas.')) { cancelarVenda(V(el.dataset.id)); render(); toast('Venda cancelada'); } },
  receber: el => sheetReceber(db.lanc.find(l => l.id === el.dataset.id)),
  pixParcela: el => { const l = db.lanc.find(x => x.id === el.dataset.id); sheetPix(valorAtualizado(l), 'P' + l.id, `Pix — parcela ${l.parcela}/${l.de}`); },
  cobrar: el => {
    const l = db.lanc.find(x => x.id === el.dataset.id), c = C(l.clienteId), v = V(l.vendaId);
    const msg = `Olá, ${c.nome.split(' ')[0]}! Tudo bem? 😊\nAqui é da ${db.cfg.loja.nome}. Passando para lembrar da parcela ${l.parcela}/${l.de} da sua compra${v ? ' #' + v.numero : ''}, com vencimento em ${fd(l.vencimento)}, no valor de ${fm(valorAtualizado(l))}.${db.cfg.pix.chave ? `\nChave Pix: ${db.cfg.pix.chave}` : ''}\nQualquer dúvida estou à disposição!`;
    wa(c.telefone, msg);
  },

  // produtos
  prodCat: el => { cur().p.cat = el.dataset.k; render(); },
  produto: el => go('produto', { id: el.dataset.id }),
  novoProduto: () => { if (stack[0].v !== 'produtos') stack = [{ v: 'produtos', p: {} }]; go('produto', {}); },
  addVariante: () => { const d = cur().p.d; d.variantes.push({ id: uid(), tamanho: '', cor: '', estoque: 0 }); $('#vars').innerHTML = variantesHtml(d); },
  rmVariante: el => { const d = cur().p.d; d.variantes.splice(+el.dataset.k, 1); $('#vars').innerHTML = variantesHtml(d); },
  gerarGrade: () => {
    const d = cur().p.d;
    const tam = prompt('Tamanhos separados por vírgula:', 'P, M, G, GG'); if (tam === null) return;
    const cores = prompt('Cores separadas por vírgula (deixe vazio se for uma cor só):', '') ?? '';
    const T = tam.split(',').map(s => s.trim()).filter(Boolean), Cs = cores.split(',').map(s => s.trim()).filter(Boolean);
    const novas = [];
    for (const t of T.length ? T : ['Único']) for (const c of Cs.length ? Cs : ['']) {
      if (!d.variantes.some(v => v.tamanho === t && v.cor === c)) novas.push({ id: uid(), tamanho: t, cor: c, estoque: 0 });
    }
    d.variantes = d.variantes.filter(v => !(v.tamanho === 'Único' && !v.cor && !+v.estoque)).concat(novas);
    $('#vars').innerHTML = variantesHtml(d);
  },
  salvarProduto: () => salvarProduto(cur().p),
  excluirProduto: () => { const d = cur().p.d; if (ask(`Excluir "${d.nome}"? As vendas antigas continuam registradas.`)) { db.produtos = db.produtos.filter(x => x.id !== d.id); save(); back(); toast('Produto excluído'); } },
  compartilharProduto: () => {
    const d = cur().p.d, pr = precoAtual(d);
    const t = `🌊 *${d.nome}*\n${d.descricao ? d.descricao + '\n' : ''}${pr < num(d.preco) ? `De ~${fm(d.preco)}~ por *${fm(pr)}*` : `*${fm(pr)}*`}\nou até ${db.cfg.juros.semJurosAte}x de ${fm(pr / db.cfg.juros.semJurosAte)} sem juros\nTamanhos: ${d.variantes.filter(v => +v.estoque > 0).map(varLabel).join(', ') || 'consulte'}\n${db.cfg.loja.instagram || ''}`;
    navigator.share ? navigator.share({ text: t }).catch(() => {}) : A.copy({ dataset: { text: t } });
  },
  entradaMerc: () => {
    const d = cur().p.d, p = P(d.id);
    openSheet(`<h3>Entrada de mercadoria</h3><p class="muted">${esc(p.nome)}</p><form data-form="entrada" data-id="${p.id}">
      ${field('Variação', `<select class="input" name="variante">${p.variantes.map(v => `<option value="${v.id}">${esc(varLabel(v))} (atual ${v.estoque})</option>`).join('')}</select>`)}
      <div class="grid2">${field('Quantidade', inp('qtd', '', 'inputmode="numeric" required'))}${field('Custo unitário', money('custo', p.custo))}</div>
      ${field('Fornecedor', inp('fornecedor', ''))}
      <label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="atualizarCusto" checked> Atualizar custo do produto</label>
      <label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="gerarConta"> Lançar em contas a pagar</label>
      ${field('Vencimento da conta', inp('venc', today(), 'type="date"'))}
      <button class="btn orange">Dar entrada</button></form>`);
  },

  // clientes
  cliFiltro: el => { const p = cur().p; p.aniv = el.dataset.k === 'aniv'; p.dev = el.dataset.k === 'dev'; render(); },
  cliente: el => go('cliente', { id: el.dataset.id }),
  novoCliente: () => sheetCliente(null),
  editarCliente: el => sheetCliente(el.dataset.id),
  excluirCliente: el => {
    const id = el.dataset.id;
    if (debitoCliente(id) > 0) return toast('Cliente tem parcelas em aberto');
    if (ask('Excluir este cliente? O histórico de vendas é mantido sem o nome.')) { db.clientes = db.clientes.filter(c => c.id !== id); save(); back(); }
  },
  waCliente: el => { const c = C(el.dataset.id); wa(c.telefone, `Olá, ${c.nome.split(' ')[0]}! Aqui é da ${db.cfg.loja.nome} 🌊 `); },
  venderPara: el => { cart.clienteId = el.dataset.id; go('vender', {}, true); toast('Cliente selecionado para a venda'); },

  // financeiro
  finSub: el => { const p = cur().p; p.sub = el.dataset.k; p.f = null; render(); },
  finF: el => { cur().p.f = el.dataset.k; render(); },
  mesNav: el => { const p = cur().p; p.m = addMonths(p.m + '-01', +el.dataset.d).slice(0, 7); render(); },
  novaDespesa: () => sheetDespesa(null),
  despesa: el => sheetDespesa(el.dataset.id),
  pagarDespesa: el => { pagarDespesa(db.despesas.find(d => d.id === el.dataset.id)); save(); closeSheet(); render(); toast('✓ Conta paga'); },
  excluirDespesa: el => { if (ask('Excluir esta conta?')) { db.despesas = db.despesas.filter(d => d.id !== el.dataset.id); save(); closeSheet(); render(); } },

  // relatórios / cupons
  relPer: el => { cur().p.per = el.dataset.k; render(); },
  cupom: el => sheetCupom(el.dataset.id),
  excluirCupom: el => { db.cupons = db.cupons.filter(c => c.id !== el.dataset.id); save(); closeSheet(); render(); },

  // backup
  exportar: () => { db.ultimoBackup = new Date().toISOString(); save(); baixar(`sportwave-backup-${today()}.json`, JSON.stringify(db), 'application/json'); },
  apagarTudo: () => {
    if (!ask('Apagar TODOS os dados (vendas, clientes, produtos)? Isso não pode ser desfeito.')) return;
    if (prompt('Digite APAGAR para confirmar') !== 'APAGAR') return;
    localStorage.removeItem(KEY); db = emptyDB(); cart = novoCarrinho(); go('inicio', {}, true); toast('Dados apagados');
  },
};

/* ============================== Eventos globais ============================== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]');
  if (t && A[t.dataset.action]) { e.preventDefault(); A[t.dataset.action](t); return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) go(tb.dataset.tab, {}, true);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  FORMS[f.dataset.form](new FormData(f), f);
});
$('#btnBack').addEventListener('click', back);
// Dica de valor no gráfico (toque ou passar o dedo)
function showTip(e) {
  const h = e.target.closest && e.target.closest('.hit');
  document.querySelectorAll('.chart .tip').forEach(t => { if (!h || !t.parentElement.contains(h)) t.hidden = true; });
  if (!h) return;
  const ch = h.closest('.chart'), tip = $('.tip', ch), svg = $('svg', ch);
  tip.textContent = h.dataset.tip; tip.hidden = false;
  tip.style.left = (+h.dataset.x * svg.clientWidth) + 'px';
  tip.style.top = (+h.dataset.y * svg.clientHeight) + 'px';
}
document.addEventListener('pointerover', showTip);
document.addEventListener('pointerdown', showTip);

/* ============================== Dados de exemplo ============================== */
function carregarDemo() {
  const mk = (nome, cat, custo, preco, tams, cores = [''], promo = 0) => ({
    id: uid(), nome, sku: 'SW-' + String(db.produtos.length + 1).padStart(3, '0'), categoria: cat, marca: 'Sport Wave', custo, preco, promo, ativo: true, foto: '', descricao: '',
    variantes: tams.flatMap(t => cores.map(c => ({ id: uid(), tamanho: t, cor: c, estoque: 4 + Math.floor(Math.random() * 12) }))),
  });
  const add = p => { db.produtos.push(p); return p; };
  const ps = [
    add(mk('Camiseta Dry Fit Wave', 'Camisetas', 28, 89.9, ['P', 'M', 'G', 'GG'], ['Preto', 'Azul'])),
    add(mk('Regata Performance', 'Regatas', 22, 69.9, ['P', 'M', 'G'], ['Branco', 'Preto'])),
    add(mk('Legging Compressão', 'Leggings', 45, 149.9, ['P', 'M', 'G'], ['Preto', 'Vinho'])),
    add(mk('Top Fitness Ocean', 'Tops', 25, 79.9, ['P', 'M', 'G'])),
    add(mk('Shorts Running 2 em 1', 'Shorts', 35, 119.9, ['P', 'M', 'G', 'GG'], [''], 99.9)),
    add(mk('Jaqueta Corta-vento', 'Jaquetas', 90, 279.9, ['M', 'G', 'GG'])),
    add(mk('Tênis Corrida Wave Pro', 'Calçados', 180, 449.9, ['37', '38', '39', '40', '41', '42'])),
    add(mk('Boné Aba Curva', 'Acessórios', 18, 59.9, ['Único'], ['Preto', 'Branco'])),
    add(mk('Meia Cano Médio (3 pares)', 'Acessórios', 12, 39.9, ['Único'])),
    add(mk('Garrafa Térmica 750ml', 'Acessórios', 30, 99.9, ['Único'])),
  ];
  ps[5].variantes[0].estoque = 1; ps[6].variantes[2].estoque = 0;
  const nomes = [['Ana Paula Souza', '11987654321', '1992-' + today().slice(5, 7) + '-18'], ['Bruno Lima', '11976543210', '1988-03-02'], ['Carla Mendes', '21998765432', '1995-07-21'], ['Diego Ferreira', '11965432109', '1990-11-30'], ['Fernanda Rocha', '31988887777', '1985-' + today().slice(5, 7) + '-05'], ['Gabriel Santos', '11955554444', '2000-01-14'], ['Juliana Alves', '11944443333', '1993-09-09']];
  const cls = nomes.map(([nome, tel, nasc]) => { const c = { id: uid(), nome, telefone: tel, cpf: '', email: '', nascimento: nasc, endereco: { cidade: 'São Paulo', uf: 'SP' }, obs: '', criadoEm: new Date().toISOString() }; db.clientes.push(c); return c; });
  db.cupons.push({ id: uid(), codigo: 'BEMVINDO10', tipo: '%', valor: 10, minimo: 0, validade: '', ativo: true, usos: 0 });
  const formas = ['pix', 'pix', 'pix', 'credito', 'credito', 'credito', 'debito', 'dinheiro', 'crediario', 'link'];
  const canais = ['loja', 'loja', 'instagram', 'whatsapp', 'site'];
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  for (let d = 75; d >= 0; d--) {
    const nv = Math.floor(Math.random() * 3) + (d % 7 === 1 ? 2 : 0);
    for (let k = 0; k < nv; k++) {
      cart = novoCarrinho();
      const ni = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < ni; i++) {
        const p = rnd(ps), v = rnd(p.variantes);
        cart.itens.push({ produtoId: p.id, varianteId: v.id, nome: p.nome, variante: varLabel(v), preco: precoAtual(p), custo: p.custo, qtd: 1 });
        v.estoque += 1; // compensar a baixa para manter estoque de exemplo
      }
      cart.forma = rnd(formas); cart.canal = rnd(canais);
      cart.clienteId = Math.random() < 0.7 || cart.forma === 'crediario' ? rnd(cls).id : null;
      cart.n = cart.forma === 'credito' ? rnd([1, 2, 3, 3, 6, 10]) : cart.forma === 'crediario' ? rnd([2, 3, 4]) : cart.forma === 'link' ? rnd([1, 3]) : 1;
      if (cart.canal !== 'loja' && Math.random() < 0.6) { cart.entrega = 'envio'; cart.frete = 19.9; }
      if (Math.random() < 0.15) cart.desc = 10;
      const dia = addDays(today(), -d), h = 9 + Math.floor(Math.random() * 10);
      const v = finalizarVenda({ dia, ts: new Date(dia + `T${z2(h)}:${z2(Math.floor(Math.random() * 60))}:00`).toISOString(), silent: true, status: d > 5 && cart.entrega === 'envio' ? 'entregue' : undefined });
      // crediário: parcelas já vencidas foram pagas, exceto algumas (para mostrar atrasos)
      db.lanc.filter(l => l.vendaId === v.id && l.origem === 'cliente' && l.vencimento < today()).forEach(l => { if (Math.random() < 0.8) { l.status = 'pago'; l.pagoEm = l.vencimento; l.valorPago = l.valor; } });
    }
  }
  const m = today().slice(0, 8);
  for (const mo of [-2, -1, 0]) {
    const base = addMonths(m + '05', mo), pago = mo < 0 ? base : null;
    db.despesas.push({ id: uid(), descricao: 'Aluguel da loja', categoria: 'Aluguel', valor: 2200, vencimento: base, recorrente: mo === 0, pagoEm: pago });
    db.despesas.push({ id: uid(), descricao: 'Anúncios Instagram', categoria: 'Marketing / Anúncios', valor: 450, vencimento: addDays(base, 5), recorrente: false, pagoEm: mo < 0 ? addDays(base, 5) : null });
    db.despesas.push({ id: uid(), descricao: 'DAS / Simples', categoria: 'Impostos (DAS/MEI)', valor: 380, vencimento: addDays(base, 15), recorrente: false, pagoEm: mo < 0 ? addDays(base, 15) : null });
    db.despesas.push({ id: uid(), descricao: 'Internet + energia', categoria: 'Energia / Água / Internet', valor: 320, vencimento: addDays(base, 10), recorrente: false, pagoEm: mo < 0 ? addDays(base, 10) : null });
  }
  db.despesas.push({ id: uid(), descricao: 'Fornecedor — reposição', categoria: CAT_DESP[0], valor: 3200, vencimento: addDays(today(), 4), recorrente: false, pagoEm: null });
  cart = novoCarrinho();
  save();
}

/* ============================== Início ============================== */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
go('inicio', {}, true);

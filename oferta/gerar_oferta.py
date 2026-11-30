# -*- coding: utf-8 -*-
"""
Gerador da Apresentação de Oferta — Ferreira Silva Advocacia
-----------------------------------------------------------
Para usar com um novo lead, altere apenas o bloco DADOS abaixo e rode:

    python3 gerar_oferta.py

O PDF é gerado em formato 16:9 (ideal para compartilhar a tela em videochamada).
"""
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
import os

# =====================================================================
# DADOS DO LEAD — ALTERE AQUI A CADA REUNIÃO
# =====================================================================
DADOS = {
    "cliente": "DINAMICA LOGÍSTICA E TRANSPORTES LTDA",
    "data_analise": "17/11/2025",
    "data_reuniao": "30/11/2026",
    "responsavel": "Dr. Rafael Silva",
    "valor_prejuizo": 59166.13,
    "empresas": "ANCORA e EMBRACON Administradoras de Consórcio Ltda",
    "tipo_fraude": "Promessa de contemplação em até 60 dias",
    "tempo_contratacao": "1 ano e 4 meses",
    "documentos": ["Extratos de pagamento", "Testemunha", "Conversas no WhatsApp", "E-mails"],
    # Estimativas ilustrativas para a página de retorno (ajuste conforme cálculo do escritório)
    "fator_atualizacao": 0.23,      # correção monetária + juros sobre o valor pago (23%)
    "dano_moral_estimado": 10000.00,
    # Condição comercial (ajuste conforme a política do escritório)
    "entrada": 3500.00,             # honorários iniciais — DEPENDE DO CASO (valor de exemplo)
    "honorarios_exito": 0.30,       # percentual sobre o valor efetivamente recuperado
    # Formas de pagamento da entrada: (título, destaque, observação, nº de parcelas p/ mostrar valor)
    "pagamento": [
        ("À vista", "Pix ou boleto", "Pagamento único na assinatura.", 1),
        ("Cartão de crédito", "até 12x", "Com as taxas da operadora do cartão.", 12),
        ("Boleto", "até 3x sem juros", "Parcelas mensais sem acréscimo.", 3),
        ("Boleto", "até 10x", "Com acréscimo de juros.", 0),
    ],
    "prazo_ajuizamento": "até 10 dias úteis",
    "validade_condicao": "7 dias",
    "site": "ferreirasilvaadvs.com.br",
}
SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                     "Oferta_Ferreira_Silva_" + DADOS["cliente"].split()[0].title() + ".pdf")
# =====================================================================

# Paleta (extraída da identidade visual da análise preliminar)
TEAL = HexColor("#1F5F6E")
TEAL_DARK = HexColor("#143E48")
TEAL_SOFT = HexColor("#E3EEF0")
INK = HexColor("#1B2A30")
MUTED = HexColor("#5B6B71")
PAPER = HexColor("#F4F5F4")
GOLD = HexColor("#C9A24A")
RED = HexColor("#B3403A")
GREEN = HexColor("#2E7D5B")
LINE = HexColor("#C9D3D6")

FD = "/usr/share/fonts/truetype/liberation/"
pdfmetrics.registerFont(TTFont("S", FD + "LiberationSans-Regular.ttf"))
pdfmetrics.registerFont(TTFont("SB", FD + "LiberationSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("SI", FD + "LiberationSans-Italic.ttf"))
pdfmetrics.registerFont(TTFont("SER", "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"))

W, H = 960, 540
M = 56  # margem


def brl(v):
    s = f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return "R$ " + s


def text(c, x, y, s, font="S", size=14, color=INK, anchor="l"):
    c.setFont(font, size)
    c.setFillColor(color)
    if anchor == "c":
        c.drawCentredString(x, y, s)
    elif anchor == "r":
        c.drawRightString(x, y, s)
    else:
        c.drawString(x, y, s)


def para(c, x, y, s, width, font="S", size=13, color=INK, leading=None):
    leading = leading or size * 1.35
    lines = simpleSplit(s, font, size, width)
    c.setFont(font, size)
    c.setFillColor(color)
    for ln in lines:
        c.drawString(x, y, ln)
        y -= leading
    return y


def logo(c, x, y, scale=1.0, color=TEAL_DARK, light=False):
    """Marca simplificada: colunas + nome."""
    col = white if light else color
    c.setFillColor(col)
    for i, h in enumerate([18, 26, 34, 26]):
        c.rect(x + i * 7 * scale, y, 4 * scale, h * scale, stroke=0, fill=1)
    c.rect(x - 2 * scale, y - 4 * scale, 30 * scale, 2.2 * scale, stroke=0, fill=1)
    c.setStrokeColor(col)
    c.setLineWidth(0.8)
    c.line(x + 36 * scale, y - 4 * scale, x + 36 * scale, y + 34 * scale)
    text(c, x + 44 * scale, y + 18 * scale, "FERREIRA", "SER", 14 * scale, col)
    text(c, x + 44 * scale, y + 3 * scale, "SILVA", "SER", 14 * scale, col)
    c.setFont("S", 5.5 * scale)
    c.drawString(x + 44 * scale, y - 5 * scale, "A D V O C A C I A")


def page_base(c, n, title, kicker=None):
    c.setFillColor(PAPER)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColor(TEAL)
    c.rect(0, H - 6, W, 6, stroke=0, fill=1)
    logo(c, W - M - 110, H - 62, 0.85)
    if kicker:
        text(c, M, H - 50, kicker.upper(), "SB", 10.5, GOLD)
    text(c, M, H - 82, title, "SB", 28, TEAL_DARK)
    # rodapé
    c.setStrokeColor(LINE)
    c.setLineWidth(0.6)
    c.line(M, 34, W - M, 34)
    text(c, M, 20, f"Proposta exclusiva para {DADOS['cliente']}", "S", 8.5, MUTED)
    text(c, W - M, 20, f"{DADOS['site']}   |   {n:02d}", "S", 8.5, MUTED, "r")


def card(c, x, y, w, h, fill=white, stroke=LINE, r=10):
    c.setFillColor(fill)
    if stroke:
        c.setStrokeColor(stroke)
    c.setLineWidth(0.8)
    c.roundRect(x, y, w, h, r, stroke=1 if stroke else 0, fill=1)


def bullet(c, x, y, s, width, color=TEAL, size=13, font="S", mark="•"):
    text(c, x, y, mark, "SB", size, color)
    return para(c, x + 16, y, s, width - 16, font, size)


def check(c, x, y, color=GREEN, size=12):
    c.setFillColor(color)
    c.circle(x + size / 2, y + size / 2 - 2, size / 2, stroke=0, fill=1)
    c.setStrokeColor(white)
    c.setLineWidth(1.8)
    p = c.beginPath()
    p.moveTo(x + size * 0.27, y + size * 0.45 - 2)
    p.lineTo(x + size * 0.45, y + size * 0.27 - 2)
    p.lineTo(x + size * 0.76, y + size * 0.70 - 2)
    c.drawPath(p, stroke=1, fill=0)


def cross(c, x, y, color=RED, size=12):
    c.setFillColor(color)
    c.circle(x + size / 2, y + size / 2 - 2, size / 2, stroke=0, fill=1)
    c.setStrokeColor(white)
    c.setLineWidth(1.8)
    k = size * 0.28
    cx, cy = x + size / 2, y + size / 2 - 2
    c.line(cx - k, cy - k, cx + k, cy + k)
    c.line(cx - k, cy + k, cx + k, cy - k)


# ---------------------------------------------------------------------
D = DADOS
v = D["valor_prejuizo"]
v_atual = v * (1 + D["fator_atualizacao"])
cen = [
    ("Conservador", "Restituição integral + correção e juros", v_atual),
    ("Provável", "Restituição atualizada + dano moral", v_atual + D["dano_moral_estimado"]),
    ("Máximo", "Restituição em dobro + correção + dano moral",
     2 * v * (1 + D["fator_atualizacao"]) + D["dano_moral_estimado"]),
]

c = canvas.Canvas(SAIDA, pagesize=(W, H))
c.setTitle(f"Proposta de Recuperação — {D['cliente']}")
c.setAuthor("Ferreira Silva Advocacia")

# ===== 1. CAPA =====
c.setFillColor(TEAL_DARK)
c.rect(0, 0, W, H, stroke=0, fill=1)
c.setFillColor(TEAL)
c.rect(W * 0.62, 0, W * 0.38, H, stroke=0, fill=1)
logo(c, M, H - 90, 1.3, light=True)
text(c, M, 300, "PROPOSTA DE RECUPERAÇÃO", "SB", 12, GOLD)
text(c, M, 258, "Seu dinheiro de volta.", "SB", 40, white)
text(c, M, 214, "Com estratégia, prova e prazo.", "S", 28, HexColor("#BFD6DB"))
text(c, M, 150, "Preparado para", "S", 11, HexColor("#9FC0C7"))
text(c, M, 128, D["cliente"], "SB", 16, white)
text(c, M, 92, f"Responsável: {D['responsavel']}   •   {D['data_reuniao']}", "S", 11, HexColor("#BFD6DB"))
# destaque valor
text(c, W * 0.62 + 40, 330, "VALOR EM JOGO", "SB", 11, GOLD)
text(c, W * 0.62 + 40, 290, brl(v), "SB", 36, white)
para(c, W * 0.62 + 40, 255, "pagos a administradoras de consórcio com base em uma promessa que nunca foi cumprida.",
     W * 0.38 - 80, "S", 13, HexColor("#DDEAEC"))
text(c, W * 0.62 + 40, 60, D["site"], "S", 11, HexColor("#BFD6DB"))
c.showPage()

# ===== 2. O CENÁRIO HOJE (DORES) =====
page_base(c, 2, "Onde você está hoje", "O problema")
col_w = (W - 2 * M - 24) / 2
card(c, M, 70, col_w, 360)
text(c, M + 24, 396, "O que aconteceu", "SB", 16, TEAL_DARK)
facts = [
    ("Prejuízo", brl(v)),
    ("Empresas", D["empresas"]),
    ("Promessa", D["tipo_fraude"]),
    ("Tempo esperando", D["tempo_contratacao"] + " — e nenhuma contemplação"),
]
y = 360
for k, val in facts:
    text(c, M + 24, y, k.upper(), "SB", 9.5, MUTED)
    y = para(c, M + 24, y - 18, val, col_w - 48, "SB" if k == "Prejuízo" else "S", 15 if k == "Prejuízo" else 13) - 12

x2 = M + col_w + 24
card(c, x2, 70, col_w, 360, fill=HexColor("#FBEDEC"), stroke=HexColor("#EBC9C6"))
text(c, x2 + 24, 396, "O custo de deixar como está", "SB", 16, RED)
dores = [
    "Capital de giro parado que poderia estar no caixa da empresa.",
    "Parcelas continuam sendo cobradas por algo que não foi entregue.",
    "Sensação de ter sido enganado — e de que \"não há o que fazer\".",
    "Cada mês sem agir dificulta a prova e beneficia quem lesou você.",
    "Tentar resolver sozinho com a administradora só gera mais demora.",
]
y = 358
for d in dores:
    cross(c, x2 + 24, y, size=12)
    y = para(c, x2 + 46, y, d, col_w - 70, "S", 13) - 12
c.showPage()

# ===== 3. A TRANSFORMAÇÃO =====
page_base(c, 3, "A transformação que entregamos", "Antes  →  Depois")
rows = [
    ("Dinheiro perdido e dado como prejuízo", "Valor restituído com correção e juros"),
    ("Parcelas sendo cobradas sem contrapartida", "Pedido para suspender cobranças indevidas"),
    ("Você correndo atrás da administradora", "Nós cuidamos de tudo; você só acompanha"),
    ("Incerteza sobre seus direitos", "Estratégia clara, com base nas provas que você já tem"),
    ("Sentimento de ter sido enganado", "Responsabilização de quem prometeu e não cumpriu"),
]
bw = (W - 2 * M - 70) / 2
text(c, M, 410, "HOJE", "SB", 11, RED)
text(c, M + bw + 70, 410, "COM A FERREIRA SILVA", "SB", 11, GREEN)
y = 368
for a, b in rows:
    card(c, M, y - 16, bw, 46, fill=white)
    cross(c, M + 16, y + 2)
    text(c, M + 38, y + 2, a, "S", 13, INK)
    # seta
    c.setFillColor(GOLD)
    p = c.beginPath()
    ax = M + bw + 22
    p.moveTo(ax, y + 13); p.lineTo(ax + 18, y + 7); p.lineTo(ax, y + 1); p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.setStrokeColor(GOLD); c.setLineWidth(2); c.line(ax - 10, y + 7, ax + 4, y + 7)
    card(c, M + bw + 70, y - 16, bw, 46, fill=TEAL_SOFT, stroke=None)
    check(c, M + bw + 86, y + 2)
    text(c, M + bw + 108, y + 2, b, "SB", 13, TEAL_DARK)
    y -= 60
c.showPage()

# ===== 4. DIAGNÓSTICO =====
page_base(c, 4, "Por que o seu caso é forte", "Diagnóstico da análise preliminar")
cw = (W - 2 * M - 40) / 3
blocks = [
    ("Provas que você já tem", D["documentos"]),
    ("Pontos relevantes", ["Indícios claros de fraude na venda", "Documentos que fortalecem a tese",
                           "Chances reais de recuperação do prejuízo"]),
    ("O que pode ser pedido", ["Restituição dos valores com juros e correção", "Restituição em dobro",
                               "Indenização por dano moral"]),
]
for i, (t, items) in enumerate(blocks):
    x = M + i * (cw + 20)
    card(c, x, 120, cw, 300)
    c.setFillColor(TEAL); c.roundRect(x, 380, cw, 40, 10, stroke=0, fill=1); c.rect(x, 380, cw, 12, stroke=0, fill=1)
    text(c, x + 18, 394, t, "SB", 14, white)
    y = 350
    for it in items:
        check(c, x + 18, y, TEAL)
        y = para(c, x + 40, y, it, cw - 56, "S", 13) - 14
card(c, M, 56, W - 2 * M, 48, fill=TEAL_DARK, stroke=None)
text(c, W / 2, 74, "Seu caso está alinhado com outros em que já tivemos sucesso.", "SB", 16, white, "c")
c.showPage()

# ===== 5. RETORNO SOBRE O INVESTIMENTO =====
page_base(c, 5, "Quanto você pode recuperar", "Retorno sobre o investimento")
cw = (W - 2 * M - 40) / 3
for i, (nome, desc, total) in enumerate(cen):
    x = M + i * (cw + 20)
    destaque = i == 1
    card(c, x, 150, cw, 270, fill=TEAL_DARK if destaque else white, stroke=None if destaque else LINE)
    fg = white if destaque else INK
    sub = HexColor("#BFD6DB") if destaque else MUTED
    text(c, x + 22, 388, "CENÁRIO " + nome.upper(), "SB", 10.5, GOLD)
    para(c, x + 22, 362, desc, cw - 44, "S", 12, sub)
    text(c, x + 22, 300, "Valor potencial", "S", 11, sub)
    text(c, x + 22, 270, brl(total), "SB", 26, fg)
    liquido = total * (1 - D["honorarios_exito"]) - D["entrada"]
    c.setStrokeColor(HexColor("#2E5A64") if destaque else LINE); c.line(x + 22, 248, x + cw - 22, 248)
    text(c, x + 22, 226, "Líquido para você", "S", 11, sub)
    text(c, x + 22, 200, brl(liquido), "SB", 18, HexColor("#8FD3B0") if destaque else GREEN)
    mult = total / v
    text(c, x + 22, 170, f"{mult:.1f}x o valor que você perdeu".replace(".", ","), "SI", 11, sub)
card(c, M, 56, W - 2 * M, 76, fill=TEAL_SOFT, stroke=None)
liq_prov = cen[1][2] * (1 - D["honorarios_exito"]) - D["entrada"]
text(c, M + 24, 110, f"Seu investimento: {brl(D['entrada'])} de entrada + {int(D['honorarios_exito']*100)}% sobre o êxito.",
     "SB", 14, TEAL_DARK)
text(c, M + 24, 90, f"No cenário provável, cada R$ 1 investido na entrada retorna {brl(liq_prov / D['entrada'])} líquidos para você.",
     "SB", 12.5, GREEN)
para(c, M + 24, 70, f"O líquido já desconta a entrada e os honorários de êxito. "
     "Valores estimados e ilustrativos; o resultado depende da análise judicial e não pode ser garantido.",
     W - 2 * M - 48, "S", 10, MUTED, 13)
c.showPage()

# ===== 6. TUDO O QUE VOCÊ RECEBE =====
page_base(c, 6, "Tudo o que você recebe", "A oferta completa")
itens = [
    ("Advogado responsável dedicado", f"{D['responsavel']} conduz seu caso do início ao fim."),
    ("Cálculo completo do prejuízo", "Valores atualizados com correção, juros e pedido em dobro."),
    ("Organização das provas", "Extratos, WhatsApp, e-mails e testemunha estruturados na tese."),
    ("Ação judicial completa", f"Petição protocolada em {D['prazo_ajuizamento']} após os documentos."),
    ("Pedido de urgência", "Quando cabível, pedido para suspender cobranças indevidas."),
    ("Acompanhamento até o fim", "Audiências, recursos e cumprimento de sentença inclusos."),
    ("Relatório de andamento", "Atualização ativa do seu processo, sem você precisar perguntar."),
    ("Canal direto no WhatsApp", "Dúvidas respondidas pela equipe que conhece o seu caso."),
]
cw = (W - 2 * M - 24) / 2
for i, (t, d) in enumerate(itens):
    x = M + (i % 2) * (cw + 24)
    y = 382 - (i // 2) * 80
    card(c, x, y - 34, cw, 66)
    c.setFillColor(TEAL); c.circle(x + 30, y - 1, 14, stroke=0, fill=1)
    text(c, x + 30, y - 6, str(i + 1), "SB", 13, white, "c")
    text(c, x + 56, y + 6, t, "SB", 14, TEAL_DARK)
    text(c, x + 56, y - 14, d, "S", 11.5, MUTED)
c.showPage()

# ===== 7. INVESTIMENTO E FORMAS DE PAGAMENTO =====
page_base(c, 7, "Seu investimento", "Condições da proposta")
card(c, M, 236, W - 2 * M, 184, fill=TEAL_DARK, stroke=None)
half = (W - 2 * M) / 2
text(c, M + 36, 384, "ENTRADA", "SB", 11, GOLD)
text(c, M + 36, 336, brl(D["entrada"]), "SB", 40, white)
text(c, M + 36, 312, "para iniciar todo o trabalho do seu caso", "S", 13, HexColor("#BFD6DB"))
c.setStrokeColor(HexColor("#2E5A64")); c.setLineWidth(1); c.line(M + half, 300, M + half, 400)
text(c, M + half + 36, 384, "HONORÁRIOS DE ÊXITO", "SB", 11, GOLD)
text(c, M + half + 36, 336, f"{int(D['honorarios_exito']*100)}%", "SB", 40, white)
text(c, M + half + 36, 312, "somente sobre o valor efetivamente recuperado", "S", 13, HexColor("#BFD6DB"))
pct = D["entrada"] / v * 100
text(c, W / 2, 258, f"A entrada equivale a apenas {pct:.1f}% do valor que você já perdeu ({brl(v)}).".replace(".", ",", 1),
     "SI", 14, GOLD, "c")
text(c, M, 208, "FORMAS DE PAGAMENTO DA ENTRADA", "SB", 10.5, MUTED)
opts = D["pagamento"]
cw = (W - 2 * M - 20 * (len(opts) - 1)) / len(opts)
for i, (t, dest, obs, n) in enumerate(opts):
    x = M + i * (cw + 20)
    card(c, x, 52, cw, 140)
    text(c, x + 18, 166, t, "SB", 14, TEAL_DARK)
    text(c, x + 18, 140, dest, "SB", 17, TEAL)
    if n == 1:
        text(c, x + 18, 116, brl(D["entrada"]), "S", 13, INK)
    elif n > 1:
        text(c, x + 18, 116, f"{n}x de {brl(D['entrada'] / n)}" + ("*" if "taxa" in obs else ""), "S", 13, INK)
    para(c, x + 18, 90, obs, cw - 36, "S", 11, MUTED, 14)
c.showPage()

# ===== 8. POR QUE AGIR AGORA =====
page_base(c, 8, "Por que agir agora", "Urgência")
razoes = [
    ("Prazos legais correm", "O direito de cobrar judicialmente não é eterno. Cada mês conta."),
    ("Provas se perdem", "Conversas são apagadas, vendedores saem da empresa, testemunhas esquecem."),
    ("O prejuízo continua", "Enquanto nada é feito, o dinheiro segue parado e as cobranças continuam."),
    ("Quem age primeiro sai na frente", "Administradoras com muitos processos priorizam acordos com quem já está na Justiça."),
]
y = 400
for t, d in razoes:
    card(c, M, y - 30, W - 2 * M, 62)
    c.setFillColor(GOLD); c.rect(M, y - 30, 6, 62, stroke=0, fill=1)
    text(c, M + 28, y + 8, t, "SB", 16, TEAL_DARK)
    text(c, M + 28, y - 14, d, "S", 13, MUTED)
    y -= 78
c.showPage()

# ===== 9. PRÓXIMOS PASSOS =====
page_base(c, 9, "Próximos passos", "Como começamos hoje")
passos = [
    ("1", "Aceite da proposta", "Assinatura digital do contrato e pagamento da entrada, ainda nesta reunião."),
    ("2", "Envio dos documentos", "Extratos, prints de WhatsApp, e-mails e contrato do consórcio."),
    ("3", "Ação protocolada", f"Em {D['prazo_ajuizamento']}, seu processo já está na Justiça."),
    ("4", "Acompanhamento", "Você recebe atualizações até o dinheiro voltar."),
]
sw = (W - 2 * M - 60) / 4
for i, (n, t, d) in enumerate(passos):
    x = M + i * (sw + 20)
    if i < 3:
        c.setStrokeColor(LINE); c.setLineWidth(2); c.line(x + 64, 380, x + sw + 20 + 30, 380)
    c.setFillColor(TEAL if i else GOLD); c.circle(x + 32, 380, 26, stroke=0, fill=1)
    text(c, x + 32, 372, n, "SB", 22, white, "c")
    text(c, x, 326, t, "SB", 15, TEAL_DARK)
    para(c, x, 304, d, sw - 6, "S", 12, MUTED)
card(c, M, 60, W - 2 * M, 130, fill=TEAL_DARK, stroke=None)
text(c, W / 2, 148, "Vamos recuperar o que é seu?", "SB", 28, white, "c")
text(c, W / 2, 116, f"Condição desta proposta válida por {D['validade_condicao']}.", "S", 14, GOLD, "c")
text(c, W / 2, 86, f"{D['responsavel']}   •   Ferreira Silva Advocacia   •   {D['site']}", "S", 12,
     HexColor("#BFD6DB"), "c")
c.showPage()

c.save()
print("PDF gerado:", SAIDA)

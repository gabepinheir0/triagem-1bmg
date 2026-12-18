# Triagem de canais internacionais · 1BMG

Formulário de inscrição para criadores de fora do Brasil e um painel interno que dá nota e faixa para cada inscrição.

| Arquivo | O que é | Quem vê |
| --- | --- | --- |
| `index.html` | Formulário em inglês, em 4 etapas, na identidade da 1BMG | Criadores (vai para o site) |
| `triagem.html` | Painel de triagem em português: fila, nota, faixa, motivos e réguas | Só o time da 1BMG |
| `filtro.js` | As regras do filtro, usadas pelo painel | Time / dev |

## Como funciona

1. **O criador preenche o formulário** (`index.html`). São 4 etapas: quem é, o canal, os números do YouTube Studio e o tipo de conteúdo/direitos. Para quem marca música, aparecem as perguntas de direitos e de distribuição no Spotify/Apple Music.
2. **A inscrição é enviada** para o endereço configurado em `WEBHOOK_URL` (no fim do `index.html`). Sem endereço, o formulário roda em modo demonstração e guarda a inscrição no próprio navegador, para aparecer no painel.
3. **O painel aplica o filtro** (`filtro.js`) e coloca cada inscrição numa faixa:

| Faixa | Quando | Próximo passo |
| --- | --- | --- |
| **A** | Receita para a 1BMG ≥ US$ 500/mês e nota ≥ 70 | Comercial liga em até 24h |
| **B** | Passou nos cortes e nota ≥ 50 | Onboarding padrão |
| **C** | Receita abaixo de US$ 50/mês ou nota baixa | Recusa educada, pode voltar em 90 dias |
| **Recusa** | Caiu em algum corte automático | Recusa (definitiva para reupload, compilação ou fazenda de IA) |

### Cortes automáticos
- Canal não monetizado
- Strike ativo
- Contrato com outra MCN
- Mais de 60 dias sem postar
- Menos de 10 mil views nos últimos 30 dias
- Não aceita mandar prints do YouTube Studio
- Reupload ou compilação de terceiros
- Música 100% IA sem direitos comprovados
- Mais de 4 canais do mesmo formato operados pela mesma pessoa

### Nota (0 a 100)
| Critério | Peso |
| --- | --- |
| Receita estimada para a 1BMG | 40 |
| País da audiência (EUA/Europa pagam mais) | 15 |
| Constância de postagem | 15 |
| Idade do canal | 10 |
| Originalidade e direitos | 10 |
| Transparência (prints do Studio e chamada) | 10 |

**Receita estimada para a 1BMG** = views em 30 dias × RPM ÷ 1.000 × 20%. Se o criador não informa o RPM, o filtro estima pelo país da audiência (US$ 4 nos países que mais pagam, US$ 1,50 no segundo grupo, US$ 0,60 no resto, US$ 0,05 para canais só de Shorts).

Além da faixa, o painel mostra **alertas** para a pessoa da triagem olhar com calma: poucas views para o número de inscritos, operador com muitos canais, música fora do Spotify, canal novo com views demais, quem não topou chamada etc.

Todas as réguas podem ser mudadas no botão **Réguas** do painel ou em `REGUAS_PADRAO`, no `filtro.js`.

## Para colocar no site (dev)

1. Hospedar `index.html` (pode ser em `onebigmedia.group/apply`).
2. Criar um endpoint que receba o JSON da inscrição. Opções simples: um cenário no Make ou no Zapier, ou um Google Apps Script que grava numa planilha.
3. Colocar o endereço em `WEBHOOK_URL`, no fim do `index.html`.
4. **Não publicar** `triagem.html` e `filtro.js` no site público, porque eles mostram as regras do filtro. O painel deve ficar num lugar interno, ou o filtro pode rodar no próprio endpoint (o `filtro.js` funciona em Node: `const { avaliar } = require("./filtro.js")`).
5. Para levar as inscrições ao painel, exporte em JSON ou CSV (com os mesmos nomes de campo do formulário) e use **Importar JSON ou CSV**.

## Testar localmente

```bash
python3 -m http.server 8000
# abra http://localhost:8000/index.html, preencha e depois abra triagem.html
```

As inscrições marcadas como "exemplo" no painel são fictícias, só para mostrar como a fila funciona.

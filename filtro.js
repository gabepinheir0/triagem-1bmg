/*
  Filtro de triagem de canais internacionais da 1BMG.

  Recebe uma inscrição (os campos do formulário) e devolve:
    - faixa: "A", "B", "C" ou "Recusa"
    - nota: 0 a 100
    - receitaMes: receita estimada para a 1BMG, em US$ por mês
    - cortes: motivos de recusa automática
    - alertas: pontos para a pessoa da triagem olhar com calma
    - pontos: de onde veio cada parte da nota

  As réguas ficam em REGUAS_PADRAO e podem ser trocadas no painel.
*/

const REGUAS_PADRAO = {
  minViews30d: 10000,        // views de vídeos nos últimos 30 dias
  share: 0.20,               // parte da receita que fica com a 1BMG
  minReceita: 50,            // US$/mês para a 1BMG; abaixo disso não compensa atender
  receitaFaixaA: 500,        // US$/mês para a 1BMG para ser faixa A
  maxDiasSemPostar: 60,
  maxCanaisIguais: 4,        // canais do mesmo formato operados pela mesma pessoa
  notaMinA: 70,
  notaMinB: 50,
  paisesSemPagamento: [],    // países onde a 1BMG não consegue pagar
};

// RPM médio usado quando o criador não informa o dele (US$ por mil views)
const RPM_ESTIMADO = { tier1: 4, tier2: 1.5, outros: 0.6, shorts: 0.05 };

const PAISES_TIER1 = ["United States", "United Kingdom", "Canada", "Australia", "Germany",
  "Switzerland", "Norway", "Netherlands", "Sweden", "Denmark", "New Zealand", "Ireland",
  "France", "Austria", "Belgium", "Japan"];
const PAISES_TIER2 = ["Spain", "Italy", "Portugal", "South Korea", "Singapore", "Israel",
  "United Arab Emirates", "Saudi Arabia", "Poland", "Czech Republic", "Finland", "Brazil",
  "Mexico", "Chile", "Taiwan", "Hong Kong"];

function tierDoPais(p) {
  if (!p) return "outros";
  const n = String(p).trim().toLowerCase();
  if (PAISES_TIER1.some(x => x.toLowerCase() === n)) return "tier1";
  if (PAISES_TIER2.some(x => x.toLowerCase() === n)) return "tier2";
  return "outros";
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function avaliar(ins, reguasCustom) {
  const r = Object.assign({}, REGUAS_PADRAO, reguasCustom || {});
  const cortes = [];
  const alertas = [];
  const pontos = [];
  let definitiva = false;

  const views30 = num(ins.views30d) || 0;
  const subs = num(ins.subscribers) || 0;
  const dias = num(ins.daysSinceLastUpload);
  const canais = num(ins.channelsOperated) || 1;
  const iguais = num(ins.sameFormatChannels) || 0;
  const idade = num(ins.channelAgeYears);
  const uploads6m = num(ins.uploads6m) || 0;
  const tipo = ins.contentType || "";
  const musica = tipo.startsWith("music");

  // ---------- 1. Cortes automáticos ----------
  if (ins.monetized !== "yes") cortes.push("Canal não monetizado");
  if (ins.activeStrikes === "yes") cortes.push("Strike ativo no canal");
  if (ins.otherMcn === "yes") cortes.push("Contrato vigente com outra MCN");
  if (dias !== null && dias > r.maxDiasSemPostar) cortes.push(`Sem postar há ${dias} dias (máximo ${r.maxDiasSemPostar})`);
  if (views30 < r.minViews30d) cortes.push(`${fmt(views30)} views em 30 dias (mínimo ${fmt(r.minViews30d)})`);
  if (ins.shareStudio !== "yes") cortes.push("Não aceita mandar prints do YouTube Studio");
  if (r.paisesSemPagamento.map(x => x.toLowerCase()).includes(String(ins.country || "").toLowerCase()))
    cortes.push(`Sem forma de pagamento para ${ins.country}`);

  if (tipo === "reupload" || tipo === "compilation") {
    cortes.push("Conteúdo de reupload ou compilação de terceiros");
    definitiva = true;
  }
  if (tipo === "music_ai" && ins.musicRights !== "yes") {
    cortes.push("Música 100% IA sem direitos comprovados");
    if (iguais >= r.maxCanaisIguais) definitiva = true;
  }
  if (iguais > r.maxCanaisIguais) {
    cortes.push(`Opera ${iguais} canais do mesmo formato (máximo ${r.maxCanaisIguais})`);
    if (tipo === "music_ai") definitiva = true;
  }

  // ---------- 2. Receita estimada ----------
  const tier = tierDoPais(ins.topAudienceCountry);
  const soShorts = ins.format === "shorts";
  let rpm = num(ins.rpmUsd);
  let rpmInformado = true;
  if (rpm === null) {
    rpmInformado = false;
    rpm = soShorts ? RPM_ESTIMADO.shorts : RPM_ESTIMADO[tier];
  }
  const receitaCanal = views30 * rpm / 1000;
  const receitaMes = receitaCanal * r.share;
  if (!rpmInformado) alertas.push(`RPM não informado: estimado em US$ ${rpm.toFixed(2)} pelo país da audiência`);

  // ---------- 3. Nota (0 a 100) ----------
  // Receita: até 40 pontos, cheia na receita da faixa A
  const pReceita = Math.round(Math.min(1, receitaMes / r.receitaFaixaA) * 40);
  pontos.push(["Receita estimada", pReceita, 40]);

  // Audiência: até 15
  const pAud = tier === "tier1" ? 15 : tier === "tier2" ? 8 : 3;
  pontos.push(["País da audiência", pAud, 15]);

  // Constância: até 15 (12+ vídeos em 6 meses e postou nos últimos 14 dias)
  let pConst = Math.min(10, Math.round(uploads6m / 12 * 10));
  if (dias !== null && dias <= 14) pConst += 5;
  pontos.push(["Constância de postagem", pConst, 15]);

  // Histórico: até 10
  const pIdade = idade === null ? 3 : idade >= 3 ? 10 : idade >= 1 ? 6 : 2;
  pontos.push(["Idade do canal", pIdade, 10]);

  // Originalidade e direitos: até 10
  let pOrig = 0;
  if (tipo === "original") pOrig = 10;
  else if (tipo === "music_own" || tipo === "music_licensed") pOrig = ins.musicRights === "yes" ? 10 : 4;
  else if (tipo === "music_ai") pOrig = ins.musicRights === "yes" ? 3 : 0;
  pontos.push(["Originalidade e direitos", pOrig, 10]);

  // Transparência: até 10
  const pTransp = (ins.shareStudio === "yes" ? 5 : 0) + (ins.videoCall === "yes" ? 5 : 0);
  pontos.push(["Transparência", pTransp, 10]);

  const nota = pontos.reduce((s, p) => s + p[1], 0);

  // ---------- 4. Alertas para a análise humana ----------
  if (subs > 0 && views30 / subs < 0.05) alertas.push("Poucas views para o número de inscritos: checar inscritos comprados ou canal parado");
  if (canais >= 5) alertas.push(`Operador com ${canais} canais: aplicar entrada aos poucos (2 ou 3 canais primeiro)`);
  if (musica && ins.distributedOnDsp !== "yes") alertas.push("Música não está no Spotify/Apple Music: pedir comprovação do catálogo");
  if (tipo === "music_ai" && ins.musicRights === "yes") alertas.push("Usa música de IA: conferir variação entre vídeos (risco de conteúdo inautêntico)");
  if (ins.demonetizedBefore === "yes") alertas.push("Já foi desmonetizado antes: pedir o motivo");
  if (ins.videoCall !== "yes") alertas.push("Não topou chamada de vídeo");
  if (idade !== null && idade < 1 && views30 > 1000000) alertas.push("Canal com menos de 1 ano e muitas views: checar se foi comprado");
  if (soShorts) alertas.push("Canal só de Shorts: RPM costuma ser muito baixo");

  // ---------- 5. Faixa ----------
  let faixa;
  if (cortes.length) faixa = "Recusa";
  else if (receitaMes < r.minReceita) {
    faixa = "C";
    alertas.unshift(`Receita para a 1BMG de US$ ${receitaMes.toFixed(0)}/mês, abaixo do mínimo de US$ ${r.minReceita}`);
  }
  else if (receitaMes >= r.receitaFaixaA && nota >= r.notaMinA) faixa = "A";
  else if (nota >= r.notaMinB) faixa = "B";
  else faixa = "C";

  return {
    faixa,
    definitiva: faixa === "Recusa" && definitiva,
    nota,
    receitaCanal,
    receitaMes,
    rpm,
    rpmInformado,
    cortes,
    alertas,
    pontos,
  };
}

function fmt(n) {
  return Number(n || 0).toLocaleString("pt-BR");
}

if (typeof module !== "undefined") module.exports = { avaliar, REGUAS_PADRAO, tierDoPais };

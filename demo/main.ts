import raw from "../data/smeech-data.json";
import type { SmeechData } from "../src/types";
import { findBoards, MAX_BUYS, type SortMode } from "../src/search";

const data = raw as SmeechData;
type Lang = "en" | "pt";
const T = {
  en: {
    title: "Smeech Unlocker", sub: "Enter what you own. Boards that reach 9 non-unique traits at level 9 appear as you go.",
    own: "Your units", clear: "Clear", target: "Pick target comp", modeOwn: "Click a champion to add or remove it.",
    modeTarget: "Target comp mode: click champions to mark the comp you're heading to (purple outline).",
    q: "Search champion or trait", emb: "Emblems", embAdd: "Add an emblem…", collab: "Collab this game", collabNone: "Not picked yet (Collab won't count)",
    sort: "Sort", cheapest: "Cheapest", strongest: "Strongest", comp: "Target comp", slots: "Board slots",
    start: "Add the units you own", startSub: `Suggestions show once a board is within ${MAX_BUYS} buys.`,
    far: "Add more units", farSub: `No board within ${MAX_BUYS} buys yet. Keep adding what you own.`,
    found: (n: number, b: number) => (b === 0 ? "Your board already unlocks Smeech" : `Closest boards: ${b} unit${b > 1 ? "s" : ""} to find`),
    foundSub: (n: number) => `Showing ${n} board${n > 1 ? "s" : ""}. Pink units are the ones to buy.`,
    buy: (b: number, g: number) => (b === 0 ? "Nothing to buy" : `Buy ${b} · ${g} gold`), traits: (n: number) => `${n} traits`,
    sell: "Sell / bench", emblemOn: "on", overlap: (n: number) => `${n} from target comp`, lockedTitle: "Locked: ",
    foot: (r: string) => `Demo for tftlab.com.br. Data: MetaTFT game data (${r}) and the Set 19 cheat sheet by Tobsss. Not endorsed by Riot Games.`,
  },
  pt: {
    title: "Desbloqueio do Smeech", sub: "Informe o que você tem. Tabuleiros com 9 sinergias não únicas no nível 9 aparecem conforme você adiciona.",
    own: "Suas unidades", clear: "Limpar", target: "Escolher comp alvo", modeOwn: "Clique num campeão para adicionar ou remover.",
    modeTarget: "Modo comp alvo: clique nos campeões da comp que você quer montar (contorno roxo).",
    q: "Buscar campeão ou sinergia", emb: "Emblemas", embAdd: "Adicionar emblema…", collab: "Collab desta partida", collabNone: "Não escolhido (Collab não conta)",
    sort: "Ordenar", cheapest: "Mais barato", strongest: "Mais forte", comp: "Comp alvo", slots: "Espaços no tabuleiro",
    start: "Adicione as unidades que você tem", startSub: `As sugestões aparecem quando um tabuleiro está a até ${MAX_BUYS} compras.`,
    far: "Adicione mais unidades", farSub: `Nenhum tabuleiro a até ${MAX_BUYS} compras ainda. Continue adicionando o que você tem.`,
    found: (n: number, b: number) => (b === 0 ? "Seu tabuleiro já desbloqueia o Smeech" : `Tabuleiros mais próximos: faltam ${b} unidade${b > 1 ? "s" : ""}`),
    foundSub: (n: number) => `Mostrando ${n} tabuleiro${n > 1 ? "s" : ""}. Unidades em rosa são as que faltam comprar.`,
    buy: (b: number, g: number) => (b === 0 ? "Nada para comprar" : `Comprar ${b} · ${g} de ouro`), traits: (n: number) => `${n} sinergias`,
    sell: "Vender / banco", emblemOn: "em", overlap: (n: number) => `${n} da comp alvo`, lockedTitle: "Bloqueado: ",
    foot: (r: string) => `Demo para o tftlab.com.br. Dados: MetaTFT (${r}) e o cheat sheet do Set 19 por Tobsss. Não endossado pela Riot Games.`,
  },
};

const champ = new Map(data.champions.map((c) => [c.id, c]));
const trait = new Map(data.traits.map((t) => [t.id, t]));
const pickable = data.champions.filter((c) => !c.excluded).sort((a, b) => a.cost - b.cost || a.name.en.localeCompare(b.name.en));
const emblemTraits = data.traits.filter((t) => t.emblem);

let lang: Lang = "en";
try { if (localStorage.getItem("smeech-lang") === "pt") lang = "pt"; } catch {}
const S = { owned: [] as string[], target: [] as string[], emblems: [] as string[], collab: null as number | null, sort: "cheapest" as SortMode, slots: 9, q: "", targetMode: false };

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cname = (id: string) => champ.get(id)!.name[lang];
const tname = (id: string) => trait.get(id)!.name[lang];
const cvar = (id: string) => `--c:var(--c${champ.get(id)!.cost})`;

function renderStatic() {
  const L = T[lang];
  document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  $("lang-en").setAttribute("aria-pressed", String(lang === "en"));
  $("lang-pt").setAttribute("aria-pressed", String(lang === "pt"));
  $("t-title").textContent = L.title; $("t-sub").textContent = L.sub; $("t-own").textContent = L.own;
  $("clear").textContent = L.clear; $("target-mode").textContent = L.target; $("t-emb").textContent = L.emb;
  $("t-collab").textContent = L.collab; $("t-sort").textContent = L.sort; $("t-slots").textContent = L.slots;
  ($("q") as HTMLInputElement).placeholder = L.q;
  $("t-foot").textContent = L.foot(data.release.replace(/\.Set19.*/, ""));
  ($("emb-sel") as HTMLSelectElement).innerHTML = `<option value="">${esc(L.embAdd)}</option>` +
    emblemTraits.map((t) => `<option value="${t.id}">${esc(t.name[lang])}</option>`).join("");
  ($("collab") as HTMLSelectElement).innerHTML = `<option value="">${esc(L.collabNone)}</option>` +
    data.collab.map((v) => `<option value="${v.id}"${S.collab === v.id ? " selected" : ""}>${v.id}. ${esc(v.units.map(cname).join(", "))}</option>`).join("");
  $("sort").innerHTML = (["cheapest", "strongest", "comp"] as SortMode[])
    .map((m) => `<button class="btn" data-sort="${m}" aria-pressed="${S.sort === m}">${esc(L[m])}</button>`).join("");
}

function renderPicker() {
  const q = S.q.trim().toLowerCase();
  const match = (c: (typeof pickable)[number]) => !q || c.name[lang].toLowerCase().includes(q) || c.traits.some((t) => trait.get(t)?.name[lang].toLowerCase().includes(q));
  const groups = [1, 2, 3, 4, 5, 7].map((cost) => [cost, pickable.filter((c) => c.cost === cost && match(c))] as const).filter(([, cs]) => cs.length);
  $("picker").innerHTML = groups.map(([cost, cs]) => `<div class="cost"><b>${lang === "pt" ? `Custo ${cost}` : `${cost}-cost`}</b><div class="row">${cs.map((c) =>
    `<button class="ch${S.target.includes(c.id) ? " target" : ""}" style="${cvar(c.id)}" data-id="${c.id}" aria-pressed="${S.owned.includes(c.id)}" title="${esc(c.traits.map(tname).join(" · "))}">${esc(c.name[lang])}${c.locked ? '<span class="lk">🔒</span>' : ""}</button>`).join("")}</div></div>`).join("");
  $("owned").innerHTML = S.owned.map((id) => `<span class="pill" style="border-left:4px solid var(--c${champ.get(id)!.cost})">${esc(cname(id))}<button data-rm="${id}" aria-label="Remove">×</button></span>`).join("");
  $("own-count").textContent = S.owned.length ? String(S.owned.length) : "";
  $("emb").innerHTML = S.emblems.map((e, i) => `<span class="pill">${esc(tname(e))}<button data-rme="${i}" aria-label="Remove">×</button></span>`).join("");
  $("t-mode-note").textContent = S.targetMode ? T[lang].modeTarget : T[lang].modeOwn;
  $("target-mode").setAttribute("aria-pressed", String(S.targetMode));
}

function renderResults() {
  const L = T[lang];
  const st = $("status"), sub = $("status-sub"), cards = $("cards");
  if (!S.owned.length) { st.textContent = L.start; sub.textContent = L.startSub; cards.innerHTML = ""; return; }
  st.textContent = lang === "pt" ? "Buscando…" : "Searching…";
  const run = ++runId;
  setTimeout(() => { if (run === runId) showResults(); }, 0);
}

let runId = 0;
function showResults() {
  const L = T[lang];
  const st = $("status"), sub = $("status-sub"), cards = $("cards");
  const r = findBoards(data, { owned: S.owned, emblems: S.emblems, collabVariation: S.collab, sort: S.sort, compUnits: S.target, boardSize: S.slots, limit: 24 });
  if (r.tooFar) { st.textContent = L.far; sub.textContent = L.farSub; cards.innerHTML = `<div class="empty">${esc(L.farSub)}</div>`; return; }
  st.textContent = L.found(r.boards.length, r.minBuys!);
  sub.textContent = L.foundSub(r.boards.length);
  cards.innerHTML = r.boards.map((b) => {
    const units = [...b.units].sort((x, y) => champ.get(x)!.cost - champ.get(y)!.cost || cname(x).localeCompare(cname(y)));
    const act = b.traits.filter((t) => t.active), off = b.traits.filter((t) => !t.active);
    return `<article class="card${b.locked.length ? " locked" : ""}">
      <div class="ct"><b>${esc(L.buy(b.buy.length, b.buyCost))}</b><span>${esc(L.traits(b.traitCount))}${b.compOverlap != null ? " · " + esc(L.overlap(b.compOverlap)) : ""}</span></div>
      <div class="u">${units.map((u) => `<span style="${cvar(u)}" class="${b.buy.includes(u) ? "buy" : ""}">${esc(cname(u))}</span>`).join("")}</div>
      <div class="tr">${act.map((t) => `<span>${t.count} ${esc(tname(t.trait))}</span>`).join("")}${off.map((t) => `<span class="off">${t.count} ${esc(tname(t.trait))}</span>`).join("")}</div>
      ${b.placement.length ? `<div class="meta">${b.placement.map((p) => `<strong>${esc(tname(p.emblem))}</strong> ${L.emblemOn} ${esc(cname(p.unit))}`).join(" · ")}</div>` : ""}
      ${b.sell.length ? `<div class="meta">${esc(L.sell)}: <strong>${esc(b.sell.map(cname).join(", "))}</strong></div>` : ""}
      ${b.locked.map((l) => `<div class="lock">🔒 <strong>${esc(cname(l.id))}</strong>: ${esc(l.unlock[lang])}</div>`).join("")}
    </article>`;
  }).join("");
}

function render() { renderPicker(); renderResults(); }

{
  $("picker").addEventListener("click", (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id;
    if (!id) return;
    const list = S.targetMode ? S.target : S.owned;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    if (S.targetMode && S.sort !== "comp") { S.sort = "comp"; renderStatic(); }
    render();
  });
  $("owned").addEventListener("click", (e) => {
    const id = (e.target as HTMLElement).dataset.rm;
    if (id) { S.owned.splice(S.owned.indexOf(id), 1); render(); }
  });
  $("emb").addEventListener("click", (e) => {
    const i = (e.target as HTMLElement).dataset.rme;
    if (i != null) { S.emblems.splice(Number(i), 1); render(); }
  });
  $("emb-sel").addEventListener("change", (e) => {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) { S.emblems.push(sel.value); sel.value = ""; render(); }
  });
  $("collab").addEventListener("change", (e) => { const v = (e.target as HTMLSelectElement).value; S.collab = v ? Number(v) : null; render(); });
  $("slots").addEventListener("change", (e) => { S.slots = Number((e.target as HTMLSelectElement).value); render(); });
  $("sort").addEventListener("click", (e) => {
    const m = (e.target as HTMLElement).dataset.sort as SortMode | undefined;
    if (m) { S.sort = m; renderStatic(); render(); }
  });
  $("q").addEventListener("input", (e) => { S.q = (e.target as HTMLInputElement).value; renderPicker(); });
  $("clear").addEventListener("click", () => { S.owned = []; S.target = []; S.emblems = []; render(); });
  $("target-mode").addEventListener("click", () => { S.targetMode = !S.targetMode; renderPicker(); });
  for (const l of ["en", "pt"] as Lang[]) $(`lang-${l}`).addEventListener("click", () => {
    lang = l; try { localStorage.setItem("smeech-lang", l); } catch {}
    renderStatic(); render();
  });

  // Open mid-use: a Jazz opener at level 7 (sample input, edit freely).
  S.owned = ["Lucian", "Bard", "Galio", "Katarina", "Kayn", "Nasus"].map((n) => data.champions.find((c) => c.name.en === n)!.id);
  renderStatic();
  render();
}

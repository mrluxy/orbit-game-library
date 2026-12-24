function extractMetadata(html){
  if(typeof html!=="string"||html.length>15_000_000) throw Error("Fichier absent ou supérieur à 15 Mo.");
  function plain(s){
    const map={amp:"&",quot:'"',apos:"'",lt:"<",gt:">",nbsp:" ",ndash:"–",mdash:"—",hellip:"…"};
    return s.replace(/<[^>]*>/g,"").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,k)=>{if(k[0]!=="#")return map[k.toLowerCase()]??m;const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):""}).replace(/\s+/g," ").trim().slice(0,250)
  }
  const starts=[...html.matchAll(/<div\s+class\s*=\s*["']post(?:\s+class\s*=\s*["']|\s+)(post-(\d+)\b[^>"']*)["'][^>]*>/gi)];
  const rows=[];const ids=new Set();
  for(let i=0;i<starts.length;i++){
    const m=starts[i],block=html.slice(m.index+m[0].length,starts[i+1]?.index??html.length);
    if(!/\btype-post\b/i.test(m[1]))continue;
    const h=block.match(/<h2\b[^>]*>\s*<a\b[^>]*>([\s\S]{1,2000}?)<\/a>\s*<\/h2>/i);
    const date=block.match(/<div\s+class=["']meta["'][^>]*>\s*Posted\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})\s+in\b/i);
    if(!h||!date||ids.has(m[2]))continue;
    const title=plain(h[1]); if(!title)continue;
    ids.add(m[2]); 
    rows.push({id:m[2],title,date:date[1],categories:[...m[1].matchAll(/\bcategory-([a-z0-9-]+)\b/gi)].map(x=>x[1])});
  }
  return rows;
}
const file=document.getElementById("file"), status=document.getElementById("status"), results=document.getElementById("results");
function error(message){results.replaceChildren();status.textContent=message;status.className="bad"}
function run(text){try{const rows=extractMetadata(text);results.replaceChildren();for(const row of rows){const tr=document.createElement("tr");for(const value of [row.title,row.id,row.date,row.categories.join(", ")]){const td=document.createElement("td");td.textContent=value;tr.append(td)}results.append(tr)}status.textContent=rows.length?("Import local réussi : "+rows.length+" article(s) unique(s)."):"Aucune fiche compatible détectée.";status.className=rows.length?"ok":"bad"}catch(e){error(e.message)}}
file.addEventListener("change",async()=>{const f=file.files[0];if(!f)return;if(f.size>15000000){error("Fichier trop volumineux.");return}try{run(await f.text())}catch(e){error("Lecture impossible.")}});
document.getElementById("sample").addEventListener("click",()=>run('<div class="post class="post-1 post type-post category-games""><h2><a href="#">Exemple fictif A</a></h2><div class="meta">Posted December 24, 2026 in </div></div><div class="post class="post-2 post type-post category-games""><h2><a href="#">Exemple fictif B</a></h2><div class="meta">Posted December 24, 2026 in </div></div>'));

const remote = document.getElementById("remote");
if (remote) remote.addEventListener("submit", async event => {
  event.preventDefault();
  const button = remote.querySelector("button");
  if (button.disabled) return;
  const report = document.getElementById("report");
  const source = document.getElementById("source");
  source.value = "";
  report.className = "";
  report.textContent = "Lecture en cours…";
  button.disabled = true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const url = new URL(document.getElementById("url").value);
    if (url.protocol !== "https:" && url.origin !== location.origin)
      throw Error("Utilise une adresse HTTPS.");
    const response = await fetch(url, {
      credentials: "omit", referrerPolicy: "no-referrer",
      cache: "no-store", signal: controller.signal
    });
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let bytes = 0, html = "";
    while (reader) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 15000000) {
        controller.abort();
        throw Error("Réponse supérieure à 15 Mo.");
      }
      html += decoder.decode(value, {stream: true});
    }
    source.value = html + decoder.decode();
    const code = "HTTP " + response.status;
    if (!response.ok) throw Error(code);
    if (!source.value.trim()) throw Error(code + " · Réponse vide.");
    const type = response.headers.get("content-type") || "";
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type))
      throw Error(code + " · Type inattendu (" + (type || "inconnu") + ").");
    report.textContent = code + " · HTML reçu · " + bytes + " octets";
    report.className = "ok";
  } catch (err) {
    report.className = "bad";
    report.textContent = err.name === "AbortError" ? "Délai de 15 s dépassé."
      : err instanceof TypeError ? "Lecture impossible (réseau, adresse ou restriction CORS)."
      : err.message;
  } finally {
    clearTimeout(timer);
    button.disabled = false;
  }
});

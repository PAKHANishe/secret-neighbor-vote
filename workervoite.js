// Голосование «Во сколько идем в Secret Neighbor?» — один файл для Cloudflare Workers.
// Нужна привязка KV-хранилища с именем переменной VOTES.

const HTML = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Во сколько идем в Secret Neighbor?</title>
<style>
:root{color-scheme:light dark;--bg:#f6f5f1;--card:#fff;--text:#1d1d1b;--muted:#6b6a64;--line:#dedcd4;--accent:#3b5bdb;--bar:#dbe4ff;--on:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#17181b;--card:#222428;--text:#eceae4;--muted:#9a9890;--line:#3a3c42;--accent:#7b93ff;--bar:#2e3a6b;--on:#10131f}}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:20px 16px 40px}
h1{font-size:1.5rem;margin:0 0 4px}
.sub{color:var(--muted);margin:0 0 18px;font-size:.92rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:12px}
.card h2{font-size:1rem;margin:0 0 8px}
.opt{position:relative;display:flex;align-items:center;gap:10px;padding:12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;cursor:pointer;overflow:hidden;background:var(--card)}
.opt:last-child{margin-bottom:0}
.bar{position:absolute;inset:0 auto 0 0;background:var(--bar);z-index:0;transition:width .3s}
.opt>*:not(.bar){position:relative;z-index:1}
.opt.sel{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.opt input{width:18px;height:18px;accent-color:var(--accent);flex:none}
.name{font-weight:600;font-size:1.05rem;flex:1}
.stat{color:var(--muted);font-size:.9rem;white-space:nowrap}
.stat b{color:var(--text)}
button{padding:11px 16px;border:0;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;background:var(--accent);color:var(--on)}
button.sec{background:transparent;color:var(--accent);border:1px solid var(--accent)}
button:disabled{opacity:.45;cursor:default}
.vote{width:100%;margin-top:12px;padding:14px}
.msg{min-height:1.3em;margin:8px 0 0;font-size:.9rem;color:var(--muted)}
.msg.err{color:#d6336c}
.total{color:var(--muted);font-size:.9rem;text-align:center}
.empty{color:var(--muted);text-align:center;padding:6px 0;font-size:.92rem}
.pick{display:flex;align-items:center;justify-content:center;gap:6px;position:relative}
.col{width:84px;height:200px;overflow-y:scroll;scroll-snap-type:y mandatory;padding:80px 0;scrollbar-width:none;-webkit-mask-image:linear-gradient(transparent,#000 35%,#000 65%,transparent);mask-image:linear-gradient(transparent,#000 35%,#000 65%,transparent)}
.col::-webkit-scrollbar{display:none}
.col div{height:40px;line-height:40px;text-align:center;font-size:1.5rem;font-variant-numeric:tabular-nums;scroll-snap-align:center;cursor:pointer;user-select:none}
.colon{font-size:1.5rem;font-weight:700}
.band{position:absolute;left:50%;top:80px;height:40px;width:196px;transform:translateX(-50%);border-top:2px solid var(--accent);border-bottom:2px solid var(--accent);pointer-events:none;border-radius:6px}
.addrow{display:flex;justify-content:center;margin-top:8px}
</style>
</head>
<body>
<main>
  <h1>Во сколько идем в Secret Neighbor?</h1>
  <p class="sub">Отметьте подходящее время (можно несколько) или предложите своё. Голосование анонимное: имена не сохраняются.</p>

  <div class="card">
    <div id="list"></div>
    <div id="empty" class="empty" hidden>Пока нет вариантов. Добавьте первый ниже.</div>
    <button class="vote" id="voteBtn" type="button" disabled>Проголосовать</button>
    <p class="msg" id="msg"></p>
  </div>

  <div class="card">
    <h2>Предложить своё время</h2>
    <div class="pick">
      <div class="col" id="hh"></div><span class="colon">:</span><div class="col" id="mm"></div>
      <div class="band"></div>
    </div>
    <div class="addrow"><button class="sec" id="addBtn" type="button">Добавить это время</button></div>
  </div>

  <p class="total" id="total"></p>
</main>
<script>
(function(){
  var ANY="any", state={opts:[],counts:{},total:0}, sel=new Set(), mine=[], busy=false;
  var $=function(i){return document.getElementById(i)};
  try{mine=JSON.parse(localStorage.getItem("sn_mine")||"[]")}catch(e){mine=[]}
  mine.forEach(function(k){sel.add(k)});

  function plural(n){var a=n%10,b=n%100;if(a===1&&b!==11)return"голос";if(a>=2&&a<=4&&(b<12||b>14))return"голоса";return"голосов"}
  function msg(t,err){var m=$("msg");m.textContent=t||"";m.className="msg"+(err?" err":"")}
  function pad(n){return (n<10?"0":"")+n}

  function wheel(el,vals,start){
    vals.forEach(function(v,i){
      var d=document.createElement("div");d.textContent=v;
      d.addEventListener("click",function(){el.scrollTo({top:i*40,behavior:"smooth"})});
      el.appendChild(d);
    });
    el.get=function(){var i=Math.round(el.scrollTop/40);return vals[Math.max(0,Math.min(vals.length-1,i))]};
    requestAnimationFrame(function(){el.scrollTop=start*40});
  }
  var H=[],M=[],i;
  for(i=0;i<24;i++)H.push(pad(i));
  for(i=0;i<60;i+=5)M.push(pad(i));
  wheel($("hh"),H,18);wheel($("mm"),M,0);

  function render(){
    var total=state.total, c=state.counts;
    var keys=[ANY].concat(state.opts);
    function n(k){return c[k]||0}
    keys.sort(function(a,b){
      if(n(b)!==n(a))return n(b)-n(a);
      if(a===ANY)return -1; if(b===ANY)return 1;
      return a<b?-1:1;
    });
    var list=$("list");list.textContent="";
    keys.forEach(function(k){
      var cnt=n(k),p=total?Math.round(cnt/total*100):0;
      var lab=document.createElement("label");lab.className="opt"+(sel.has(k)?" sel":"");
      var bar=document.createElement("div");bar.className="bar";bar.style.width=p+"%";
      var cb=document.createElement("input");cb.type="checkbox";cb.checked=sel.has(k);
      cb.addEventListener("change",function(){toggle(k,cb.checked)});
      var nm=document.createElement("span");nm.className="name";nm.textContent=k===ANY?"В любое время":k;
      var st=document.createElement("span");st.className="stat";
      var b=document.createElement("b");b.textContent=p+"%";
      st.appendChild(document.createTextNode(cnt+" "+plural(cnt)+" · "));st.appendChild(b);
      lab.append(bar,cb,nm,st);list.appendChild(lab);
    });
    $("empty").hidden=state.opts.length>0;
    $("total").textContent=total?("Всего проголосовало: "+total):"Пока никто не проголосовал";
    $("voteBtn").disabled=busy||sel.size===0;
    $("voteBtn").textContent=mine.length?"Изменить мой голос":"Проголосовать";
  }

  function toggle(k,on){
    if(k===ANY){sel.clear();if(on)sel.add(ANY)}
    else{sel.delete(ANY);if(on)sel.add(k);else sel.delete(k)}
    render();
  }

  async function api(path,body){
    var r=await fetch(path,body?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}:undefined);
    var j=await r.json().catch(function(){return {}});
    if(!r.ok)throw new Error(j.error||"Ошибка");
    return j;
  }
  async function refresh(){try{state=await api("/api/state");render()}catch(e){}}

  $("addBtn").addEventListener("click",async function(){
    var t=$("hh").get()+":"+$("mm").get();
    try{
      state=await api("/api/option",{time:t});
      sel.delete(ANY);sel.add(t);msg("Время "+t+" добавлено и отмечено.");render();
    }catch(e){msg(e.message,true)}
  });

  $("voteBtn").addEventListener("click",async function(){
    busy=true;render();
    try{
      var times=Array.from(sel);
      state=await api("/api/vote",{times:times,prev:mine});
      mine=times;try{localStorage.setItem("sn_mine",JSON.stringify(mine))}catch(e){}
      msg("Голос принят. Спасибо!");
    }catch(e){msg(e.message,true)}
    busy=false;render();
  });

  render();refresh();setInterval(refresh,10000);
})();
</script>
</body>
</html>`;

const TIME_RE = /^([01]\d|2[0-3]):[0-5][05]$/; // только ЧЧ:ММ с шагом 5 минут
const MAX_OPTIONS = 60;
const MAX_ACTIONS_PER_MIN = 15;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json;charset=utf-8", "cache-control": "no-store" },
  });

async function load(env) {
  return (await env.VOTES.get("state", "json")) || { opts: [], counts: {}, total: 0 };
}

async function limited(req, env) {
  const ip = req.headers.get("CF-Connecting-IP") || "unknown";
  const key = "rl:" + ip;
  const n = parseInt((await env.VOTES.get(key)) || "0", 10);
  if (n >= MAX_ACTIONS_PER_MIN) return true;
  await env.VOTES.put(key, String(n + 1), { expirationTtl: 60 });
  return false;
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);

    if (pathname === "/api/state" && req.method === "GET") {
      return json(await load(env));
    }

    if (req.method === "POST" && (pathname === "/api/vote" || pathname === "/api/option")) {
      if (await limited(req, env)) return json({ error: "Слишком много запросов, подождите минуту." }, 429);
      let body;
      try { body = await req.json(); } catch { return json({ error: "Неверный запрос." }, 400); }
      const s = await load(env);

      if (pathname === "/api/option") {
        const t = body && body.time;
        if (typeof t !== "string" || !TIME_RE.test(t)) return json({ error: "Неверное время." }, 400);
        if (!s.opts.includes(t)) {
          if (s.opts.length >= MAX_OPTIONS) return json({ error: "Достигнут лимит вариантов." }, 400);
          s.opts.push(t);
          s.opts.sort();
          s.counts[t] = 0;
          await env.VOTES.put("state", JSON.stringify(s));
        }
        return json(s);
      }

      const valid = (k) => k === "any" || s.opts.includes(k);
      const uniq = (a) => [...new Set(Array.isArray(a) ? a : [])].filter((k) => typeof k === "string" && valid(k));
      let times = uniq(body && body.times);
      const prev = uniq(body && body.prev);
      if (times.includes("any")) times = ["any"];
      if (!times.length) return json({ error: "Выберите хотя бы один вариант." }, 400);

      prev.forEach((k) => { s.counts[k] = Math.max(0, (s.counts[k] || 0) - 1); });
      times.forEach((k) => { s.counts[k] = (s.counts[k] || 0) + 1; });
      if (!prev.length) s.total += 1;
      await env.VOTES.put("state", JSON.stringify(s));
      return json(s);
    }

    return new Response(HTML, { headers: { "content-type": "text/html;charset=utf-8" } });
  },
};

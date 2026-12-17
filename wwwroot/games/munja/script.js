console.log("MUNJA SCRIPT JE UCITAN!");
/* ===== Pomoćne funkcije ===== */
const $ = id => document.getElementById(id);
const R = n => n.toLocaleString("sr-RS");

/* ===== Ticker kvota ===== */
const matches = [
  ["Partizan – Crvena zvezda", "2.10 / 3.20 / 3.05"],
  ["Man City – Arsenal", "1.95 / 3.50 / 4.10"],
  ["Real Madrid – Barcelona", "2.30 / 3.40 / 3.10"],
  ["Novak Đoković – Carlos Alcaraz", "1.70 / 2.15"],
  ["Bayern – Dortmund", "1.65 / 3.80 / 4.50"],
  ["PSG – Marseille", "1.55 / 3.90 / 5.00"],
  ["Liverpool – Chelsea", "2.05 / 3.30 / 3.25"],
  ["Juventus – Inter", "2.45 / 3.10 / 2.80"]
];
const tickerHtml = matches.map(x => `<span>${x[0]}<em>${x[1]}</em></span>`).join("");
$("track").innerHTML = tickerHtml + tickerHtml;

/* ===== Konfiguracija igre (vidi game-config.json) ===== */
/* Linije: red 0 = gore, 1 = sredina, 2 = dole; kolone 0..4 sleva nadesno */
const LINES = [
  [1, 1, 1, 1, 1], // 1: sredina
  [0, 0, 0, 0, 0], // 2: gore
  [2, 2, 2, 2, 2], // 3: dole
  [0, 1, 2, 1, 0], // 4: V
  [2, 1, 0, 1, 2], // 5: obrnuto V
  [0, 0, 1, 2, 2], // 6: dijagonala dole
  [2, 2, 1, 0, 0], // 7: dijagonala gore
  [1, 0, 0, 0, 1], // 8: plato gore
  [1, 2, 2, 2, 1], // 9: plato dole
  [0, 1, 1, 1, 0], // 10: plitko V

  // Novih 10 linija
  [2, 1, 1, 1, 2], // 11: plitko obrnuto V
  [0, 0, 1, 0, 0], // 12: gornji red sa zubom dole
  [2, 2, 1, 2, 2], // 13: donji red sa zubom gore
  [1, 0, 1, 0, 1], // 14: cik-cak gore
  [1, 2, 1, 2, 1], // 15: cik-cak dole
  [0, 1, 0, 1, 0], // 16: W oblik
  [2, 1, 2, 1, 2], // 17: M oblik
  [1, 1, 0, 1, 1], // 18: sredina sa vrhom gore
  [1, 1, 2, 1, 1], // 19: sredina sa vrhom dole
  [1, 0, 1, 2, 1]  // 20: talas
];
const COLORS = ["#eab800", "#ffffff", "#e0457b", "#18b0a0", "#f6a21e", "#9b7bff"];
const SHAPES = [
  '<circle cx="12" cy="12" r="9"/>',
  '<rect x="4" y="4" width="16" height="16" rx="3"/>',
  '<path d="M12 3 22 21H2z"/>',
  '<path d="M12 2 22 12 12 22 2 12z"/>',
  '<path d="m12 2 3 7 7 .6-5.3 4.7 1.7 7.2L12 17.6 5.6 21.5l1.7-7.2L2 9.6 9 9z"/>',
  '<path d="M14 2 4 14h7l-2 8 11-13h-7z"/>'
];
const symbolSvg = i => `<svg viewBox="0 0 24 24" fill="${COLORS[i]}">${SHAPES[i]}</svg>`;
const PAY = [
  [10, 25, 60],   // krug
  [12, 30, 70],   // kvadrat
  [18, 45, 90],   // trougao
  [25, 60, 150],  // dijamant
  [30, 90, 250],  // zvezda
  [60, 180, 600]  // munja
]; /* isplate za 3, 4, 5 simbola */
const WEIGHTS = [30, 26, 22, 16, 10, 6];
const BETS = [10, 20, 50, 100, 200, 500, 1000];

/* ===== Stanje igre ===== */
let bal = 0, bi = 2, win = 0, busy = false, auto = 0, snd = true, ac = null;
let loggedIn = false;

async function ucitajBalans() {
    console.log("UCITAVANJE BALANSA POKRENUTO");

    try {
        const odgovor = await fetch("/api/korisnik", {
            credentials: "same-origin",
            cache: "no-store"
        });

        console.log("API STATUS:", odgovor.status);

        const podaci = await odgovor.json().catch(() => ({}));
        console.log("API ODGOVOR:", podaci);

        if (!odgovor.ok) {
            loggedIn = false;
            bal = 0;
            upd();
            return;
        }

        loggedIn = true;
        bal = Number(podaci.balans);
        upd();

    } catch (error) {
        console.error("GRESKA:", error);
        loggedIn = false;
        bal = 0;
        upd();
    }
}

const rnd = () => {
  let r = Math.random() * 100, s = 0;
  for (let i = 0; i < 6; i++) { s += WEIGHTS[i]; if (r < s) return i; }
  return 0;
};

/* ===== Izgradnja valjaka ===== */
const cols = [...Array(5)].map(() => {
  const c = document.createElement("div");
  c.className = "col";
  const cells = [...Array(3)].map(() => {
    const e = document.createElement("div");
    e.className = "cell";
    c.appendChild(e);
    return e;
  });
  $("reels").appendChild(c);
  return cells;
});
const setSymbol = (c, r, s) => cols[c][r].innerHTML = symbolSvg(s);
cols.forEach((c, i) => c.forEach((_, r) => setSymbol(i, r, rnd())));

/* ===== Zvuk ===== */
function beep(f, d = .08, t = "sine") {
  if (!snd) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = t; o.frequency.value = f; g.gain.value = .05;
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + d);
  } catch (e) { }
}

/* ===== Ažuriranje prikaza ===== */
const upd = () => {
  $("bal").innerHTML = R(bal) + "<span>RSD</span>";
  $("bet").innerHTML = R(BETS[bi]) + "<span>RSD</span>";
  $("win").innerHTML = R(win) + "<span>RSD</span>";
  $("spin").disabled = busy;
  $("mn").disabled = busy || bi == 0;
  $("pl").disabled = busy || bi == BETS.length - 1;
  $("mx").disabled = busy;
  $("buy").disabled = busy;
  $("autoBtn").classList.toggle("on", auto > 0);
  $("autoBtn").textContent = auto > 0 ? "STOP (" + auto + ")" : "AUTO START";
};
const say = (t, w) => { $("msg").textContent = t; $("msg").className = "msg" + (w ? " w" : ""); };

/* ===== Spin ===== */

async function spin() {
  if (busy) return;

  // Korisnik mora biti prijavljen
  if (!loggedIn) {
    auto = 0;
    upd();
    say("Morate se prijaviti da biste igrali!");

    setTimeout(() => {
      window.location.href = "../../loginStrana.html";
    }, 1200);

    return;
  }

  const bet = BETS[bi];

  if (bal < bet) {
    say("Nedovoljno kredita");
    auto = 0;
    upd();
    $("mBuy").classList.add("show");
    return;
  }

  busy = true;
  win = 0;

  $("ov").innerHTML = "";
  cols.flat().forEach(e => e.classList.remove("win"));

  say("Povezivanje sa serverom...");
  upd();
  beep(300);

  let podaci;

  try {
    const odgovor = await fetch("/api/spin", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ulog: bet })
    });

    podaci = await odgovor.json().catch(() => ({}));

    if (odgovor.status === 401) {
      loggedIn = false;
      busy = false;
      auto = 0;
      upd();

      say("Morate se prijaviti da biste igrali!");

      setTimeout(() => {
        window.location.href = "../../loginStrana.html";
      }, 1200);

      return;
    }

    if (!odgovor.ok) {
      busy = false;
      auto = 0;
      upd();
      say(podaci.poruka || "Greška pri pokretanju igre");
      return;
    }

  } catch (error) {
    console.error(error);

    busy = false;
    auto = 0;
    upd();
    say("Server nije dostupan");
    return;
  }

  // Rezultat i dobitak dolaze sa servera
  const res = podaci.rezultat;
  const tot = Number(podaci.dobitak);

  // Animacija valjaka
  await Promise.all(cols.map((c, i) => new Promise(ok => {
    c.forEach(e => e.classList.add("spn"));

    const iv = setInterval(
      () => c.forEach((_, r) => setSymbol(i, r, rnd())),
      70
    );

    setTimeout(() => {
      clearInterval(iv);

      c.forEach((e, r) => {
        setSymbol(i, r, res[i][r]);
        e.classList.remove("spn");
      });

      beep(220 + i * 40, .05, "square");
      ok();
    }, 600 + i * 260);
  })));

  // Prikaz dobitnih linija
  let svg = "";

  LINES.forEach(ln => {
    const s = res[0][ln[0]];
    let n = 1;

    while (n < 5 && res[n][ln[n]] == s) n++;

    if (n >= 3) {
      const pts = ln.slice(0, n)
        .map((r, c) => `${c * 100 + 50},${r * 100 + 50}`)
        .join(" ");

      svg += `<polyline points="${pts}" fill="none" stroke="#eab800" stroke-width="5" stroke-linejoin="round" opacity=".85"/>`;

      ln.slice(0, n).forEach((r, c) => {
        cols[c][r].classList.add("win");
      });
    }
  });

  $("ov").innerHTML = svg;

  // Balans se ne računa lokalno, već se preuzima iz baze
  win = tot;
  bal = Number(podaci.balans);
  busy = false;

  if (win > 0) {
    say("DOBITAK " + R(win) + " RSD", 1);
    [520, 660, 780].forEach((f, i) =>
      setTimeout(() => beep(f, .12), i * 110)
    );
  } else {
    say("Pokušaj ponovo");
  }

  upd();

  if (auto > 0) {
    auto--;
    upd();

    if (auto > 0) {
      setTimeout(spin, win > 0 ? 1500 : 900);
    }
  }
}


/* ===== Događaji ===== */
$("spin").onclick = spin;
$("autoBtn").onclick = () => {
  if (auto > 0) { auto = 0; upd(); }
  else $("autoOpts").classList.toggle("show");
};
$("autoOpts").onclick = e => {
  const n = +e.target.dataset.n;
  if (!n) return;
  auto = n;
  $("autoOpts").classList.remove("show");
  upd(); spin();
};
$("mn").onclick = () => { bi--; upd(); };
$("pl").onclick = () => { bi++; upd(); };
$("mx").onclick = () => { bi = BETS.length - 1; upd(); };

/* Kupovina kredita */

/* Kupovina kredita */
$("buy").onclick = () => {
  if (!loggedIn) {
    say("Prijavite se da biste dodali kredit!");

    setTimeout(() => {
      window.location.href = "../../loginStrana.html";
    }, 1200);

    return;
  }

  $("mBuy").classList.add("show");
};

$("mBuy").onclick = async e => {
  const a = Number(e.target.dataset.a);

  if (!a) return;

  if (!loggedIn) {
    say("Morate biti prijavljeni!");
    return;
  }

  try {
    const odgovor = await fetch("/api/kredit", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ iznos: a })
    });

    const podaci = await odgovor.json().catch(() => ({}));

    if (odgovor.status === 401) {
      loggedIn = false;
      bal = 0;
      upd();

      $("mBuy").classList.remove("show");

      say("Morate se prijaviti!");

      setTimeout(() => {
        window.location.href = "../../loginStrana.html";
      }, 1200);

      return;
    }

    if (!odgovor.ok) {
      say(podaci.poruka || "Greška pri dodavanju kredita");
      return;
    }

    bal = Number(podaci.balans);
    upd();

    $("mBuy").classList.remove("show");
    say("Dodato " + R(a) + " RSD");

  } catch (error) {
    console.error(error);
    say("Server nije dostupan");
  }
};


/* Zatvaranje modala */
document.querySelectorAll("[data-x]").forEach(b => b.onclick = () => b.closest(".md").classList.remove("show"));
document.querySelectorAll(".md").forEach(md => md.addEventListener("click", e => {
  if (e.target === md) md.classList.remove("show");
}));
$("info").onclick = () => $("mInfo").classList.add("show");

/* Zvuk on/off */
const icOn = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9zM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/></svg>';
const icOff = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>';
const sd = () => {
  $("snd").innerHTML = snd ? icOn : icOff;
  $("snd").setAttribute("aria-label", snd ? "Zvuk uključen" : "Zvuk isključen");
};
$("snd").onclick = () => { snd = !snd; sd(); beep(500); };
sd();

/* Veličina prozora (S / M / L) */
document.querySelectorAll(".sz [data-s]").forEach(b => b.onclick = () => {
  $("screen").dataset.s = b.dataset.s;
  document.querySelectorAll(".sz [data-s]").forEach(x => x.classList.toggle("on", x == b));
});

/* Ceo ekran */
$("fs").onclick = () => {
  try {
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
  } catch (e) {}
};

/* ===== Modal: linije i isplate ===== */
$("plines").innerHTML = LINES.map((ln, k) => {
  const p = ln.map((r, c) => `${c * 30 + 15},${r * 20 + 10}`).join(" ");
  const boxes = [0, 1, 2].flatMap(r => [0, 1, 2, 3, 4].map(c =>
    `<rect x="${c * 30 + 4}" y="${r * 20 + 3}" width="22" height="14" rx="2" fill="#2a2457"/>`)).join("");
  return `<div><svg viewBox="0 0 150 60">${boxes}<polyline points="${p}" fill="none" stroke="#eab800" stroke-width="3" stroke-linejoin="round"/></svg>Linija ${k + 1}</div>`;
}).join("");

$("pay").innerHTML =
  "<tr><th>SIMBOL</th><th>×3</th><th>×4</th><th>×5</th></tr>" +
  PAY.map((p, i) => `<tr><td>${symbolSvg(i)}</td>${p.map(x => `<td>${x}×</td>`).join("")}</tr>`).join("") +
  '<tr><td colspan="4" style="color:#b9b4d9;font-size:14px">Množioci se računaju na ulog po liniji (ulog ÷ 10).</td></tr>';

upd();
ucitajBalans();

/* ============================================================
   TESLA BET - Prijava
   Backend: POST /api/prijava
   ============================================================ */

const API_URL = "http://localhost:5000/api/prijava";
const POCETNA = "/index.html";

// ---- DOM reference ----
const unosEl = document.querySelector("#unos");
const sifraEl = document.querySelector("#sifra");
const zapamtiEl = document.querySelector("#zapamti");
const submitBtn = document.querySelector("#btnPrijava");
const toggleBtn = document.querySelector("#togglePass");
const panel = document.querySelector(".login-panel");

// ---- Prikazi / sakrij sifru ----
toggleBtn.addEventListener("click", () => {
    const skrivena = sifraEl.type === "password";
    sifraEl.type = skrivena ? "text" : "password";
    toggleBtn.textContent = skrivena ? "Sakrij" : "Prikaži";
});

// ---- Poruke ----
const { prikaziPoruku, ocistiPoruku } = napraviPoruke(
    box => document.querySelector(".login-options").insertAdjacentElement("beforebegin", box)
);

// ---- Validacija ----
function validiraj() {
    oznacPolje(unosEl, false);
    oznacPolje(sifraEl, false);

    if (!unosEl.value.trim()) {
        oznacPolje(unosEl, true);
        return "Unesite korisničko ime ili email.";
    }

    if (!sifraEl.value) {
        oznacPolje(sifraEl, true);
        return "Unesite šifru.";
    }

    return null;
}

// ---- Prijava ----
async function prijavi() {
    ocistiPoruku();

    const greska = validiraj();

    if (greska) {
        prikaziPoruku(greska, "error");
        return;
    }

    const otkljucaj = zakljucajDugme(
        submitBtn,
        'Prijavljujem... <i class="fa-solid fa-spinner fa-spin"></i>'
    );

    try {
        const odgovor = await fetch(API_URL, {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                unos: unosEl.value.trim(),
                sifra: sifraEl.value
            })
        });

        const rezultat = await odgovor.json().catch(() => ({}));

        if (odgovor.ok) {

            // Čuvamo samo podatke za prikaz na frontend-u.
            // Prava prijava se čuva na serveru preko Session cookie-ja.
            localStorage.removeItem("korisnik");
            sessionStorage.removeItem("korisnik");

            const skladiste = zapamtiEl.checked
                ? localStorage
                : sessionStorage;

            skladiste.setItem(
                "korisnik",
                JSON.stringify(rezultat.korisnik || {})
            );

            prikaziPoruku(
                rezultat.poruka || "Uspešna prijava!",
                "success"
            );

            // Sačekaj potvrdu serverske sesije
let prijavaPotvrdjena = false;

for (let i = 0; i < 5; i++) {
    const provera = await fetch("/api/korisnik", {
        credentials: "same-origin"
    });

    if (provera.ok) {
        prijavaPotvrdjena = true;
        break;
    }

    await new Promise(resolve => setTimeout(resolve, 200));
}

if (prijavaPotvrdjena) {
    window.location.href = POCETNA;
} else {
    prikaziPoruku("Prijava nije potvrđena. Pokušajte ponovo.", "error");
}

        } else {
            prikaziPoruku(
                rezultat.poruka || "Pogrešno korisničko ime ili lozinka.",
                "error"
            );

            oznacPolje(sifraEl, true);
        }

    } catch (e) {
        prikaziPoruku(
            "Server nije dostupan. Proveri da li API radi.",
            "error"
        );

        console.error(e);

    } finally {
        otkljucaj();
    }
}

submitBtn.addEventListener("click", (e) => {
    e.preventDefault();
    prijavi();
});

panel.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        prijavi();
    }
});

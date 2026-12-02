
document.addEventListener("DOMContentLoaded", async () => {
    const accountArea = document.querySelector("#accountArea");

    if (!accountArea) return;

    const originalHTML = accountArea.innerHTML;

    const korisnikJSON =
        localStorage.getItem("korisnik") ||
        sessionStorage.getItem("korisnik");

    if (!korisnikJSON) return;

    let korisnik;

    try {
        korisnik = JSON.parse(korisnikJSON);
    } catch {
        return;
    }

    if (!korisnik.username) return;

    const munja = accountArea.classList.contains("btns");

    function prikaziNalog() {
        const username = document.createElement("span");
        username.className = munja ? "btn y" : "btn-primary";
        username.textContent = "👤 " + korisnik.username;

        const logout = document.createElement("button");
        logout.className = munja ? "btn" : "btn-outline";
        logout.textContent = "Odjavi se";

        logout.addEventListener("click", async () => {
            try {
                const odgovor = await fetch("/api/odjava", {
                    method: "POST",
                    credentials: "same-origin"
                });

                if (!odgovor.ok) return;

                localStorage.removeItem("korisnik");
                sessionStorage.removeItem("korisnik");

                window.location.reload();
            } catch (error) {
                console.error(error);
            }
        });

        accountArea.replaceChildren(username, logout);
    }

    // Prikaži ime odmah
    prikaziNalog();

    // Zatim proveri da li je sesija validna
    try {
        const odgovor = await fetch("/api/korisnik", {
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!odgovor.ok) {
            localStorage.removeItem("korisnik");
            sessionStorage.removeItem("korisnik");

            accountArea.innerHTML = originalHTML;
        }
    } catch (error) {
        console.error("Greška pri proveri sesije:", error);
    }
});

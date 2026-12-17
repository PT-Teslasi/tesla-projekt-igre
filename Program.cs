#nullable enable

using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

builder.Services.AddResponseCompression();

// Sesije korisnika
builder.Services.AddDistributedMemoryCache();

builder.Services.AddSession(options =>
{
    options.IdleTimeout = TimeSpan.FromHours(12);
    options.Cookie.HttpOnly = true;
    options.Cookie.IsEssential = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
});

var app = builder.Build();

app.UseResponseCompression();
app.UseCors();

app.UseSession();

app.UseDefaultFiles();
app.UseStaticFiles();

// Kreiranje baze i foldera
Baza.KreirajBazu();
Directory.CreateDirectory(Baza.FolderKarte);


// Pomoćna funkcija: provera prijavljenog korisnika
int? DohvatiKorisnikId(HttpContext context)
{
    return context.Session.GetInt32("KorisnikId");
}


// =============================
// REGISTRACIJA
// =============================

app.MapPost("/api/registracija", async (HttpRequest request) =>
{
    var form = await request.ReadFormAsync();

    string ime = form["ime"].ToString();
    string prezime = form["prezime"].ToString();
    string username = form["username"].ToString();
    string email = form["email"].ToString();
    string zemlja = form["zemlja"].ToString();
    string sifra = form["sifra"].ToString();
    string potvrda = form["potvrda"].ToString();

    IFormFile? licnaPrednja = form.Files.GetFile("licnaPrednja");
    IFormFile? licnaZadnja = form.Files.GetFile("licnaZadnja");

    bool saglasnost = form["saglasnost"] == "true";

    if (string.IsNullOrWhiteSpace(ime) ||
        string.IsNullOrWhiteSpace(prezime) ||
        string.IsNullOrWhiteSpace(username) ||
        string.IsNullOrWhiteSpace(email) ||
        string.IsNullOrWhiteSpace(sifra))
    {
        return Results.BadRequest(new { poruka = "Popunite sva obavezna polja." });
    }

    if (sifra != potvrda)
    {
        return Results.BadRequest(new { poruka = "Lozinke se ne poklapaju." });
    }

    if (licnaPrednja == null || licnaZadnja == null)
    {
        return Results.BadRequest(new { poruka = "Dodajte obe strane dokumenta." });
    }

    if (!saglasnost)
    {
        return Results.BadRequest(new { poruka = "Potrebna je saglasnost." });
    }

    if (await Baza.ProveriZauzetostAsync(username, email))
    {
        return Results.BadRequest(new { poruka = "Korisničko ime ili email već postoje." });
    }

    string hash = Baza.NapraviHash(sifra, out string salt);

    string prednja = await Baza.SacuvajFajlAsync(licnaPrednja, "prednja");
    string zadnja = await Baza.SacuvajFajlAsync(licnaZadnja, "zadnja");

    await Baza.UbaciKorisnikaAsync(
        ime,
        prezime,
        username,
        email,
        zemlja,
        hash,
        salt,
        prednja,
        zadnja,
        saglasnost
    );

    return Results.Ok(new { poruka = "Registracija je uspešna!" });
});


// =============================
// PRIJAVA
// =============================

app.MapPost("/api/prijava", async (
    PrijavaZahtev zahtev,
    HttpContext context) =>
{
    if (string.IsNullOrWhiteSpace(zahtev.Unos) ||
        string.IsNullOrWhiteSpace(zahtev.Sifra))
    {
        return Results.BadRequest(new { poruka = "Unesite podatke za prijavu." });
    }

    var korisnik = await Baza.NadjiZaPrijavuAsync(zahtev.Unos);

    if (korisnik == null ||
        !Baza.ProveriSifru(zahtev.Sifra, korisnik.Hash, korisnik.Salt))
    {
        return Results.BadRequest(new { poruka = "Pogrešno korisničko ime ili lozinka." });
    }

    // Pamćenje korisnika na serveru
    context.Session.SetInt32("KorisnikId", korisnik.Id);

    return Results.Ok(new
    {
        poruka = "Uspešna prijava!",
        korisnik = new
        {
            username = korisnik.Username,
            ime = korisnik.Ime
        }
    });
});


// =============================
// ODJAVA
// =============================

app.MapPost("/api/odjava", (HttpContext context) =>
{
    context.Session.Clear();

    return Results.Ok(new { poruka = "Uspešno ste se odjavili." });
});


// =============================
// PROVERA PRIJAVE
// =============================

app.MapGet("/api/korisnik", async (HttpContext context) =>
{
    int? korisnikId = DohvatiKorisnikId(context);

    if (korisnikId == null)
        return Results.Unauthorized();

    decimal? balans = await Baza.DohvatiBalansAsync(korisnikId.Value);

    if (balans == null)
    {
        context.Session.Clear();
        return Results.Unauthorized();
    }

    return Results.Ok(new
    {
        prijavljen = true,
        balans = balans.Value
    });
});


// =============================
// BALANS
// =============================

app.MapGet("/api/balans", async (HttpContext context) =>
{
    int? korisnikId = DohvatiKorisnikId(context);

    if (korisnikId == null)
        return Results.Unauthorized();

    decimal? balans = await Baza.DohvatiBalansAsync(korisnikId.Value);

    if (balans == null)
        return Results.Unauthorized();

    return Results.Ok(new { balans = balans.Value });
});


// =============================
// DODAVANJE KREDITA
// =============================

app.MapPost("/api/kredit", async (
    KreditZahtev zahtev,
    HttpContext context) =>
{
    int? korisnikId = DohvatiKorisnikId(context);

    if (korisnikId == null)
        return Results.Unauthorized();

    // Dozvoljeni iznosi kredita
    int[] dozvoljeniIznosi = { 1000, 2000, 5000, 10000 };

    if (!dozvoljeniIznosi.Contains(zahtev.Iznos))
    {
        return Results.BadRequest(new { poruka = "Nevažeći iznos kredita." });
    }

    decimal? noviBalans = await Baza.DodajKreditAsync(
        korisnikId.Value,
        zahtev.Iznos
    );

    if (noviBalans == null)
        return Results.Unauthorized();

    return Results.Ok(new
    {
        poruka = "Kredit je dodat!",
        balans = noviBalans.Value
    });
});


// =============================
// SLOT SPIN
// =============================

app.MapPost("/api/spin", async (
    SpinZahtev zahtev,
    HttpContext context) =>
{
    int? korisnikId = DohvatiKorisnikId(context);

    if (korisnikId == null)
        return Results.Unauthorized();

    int[] dozvoljeniUlozi = { 10, 20, 50, 100, 200, 500, 1000 };

    if (!dozvoljeniUlozi.Contains(zahtev.Ulog))
    {
        return Results.BadRequest(new { poruka = "Nevažeći ulog." });
    }

    // Simboli i težine (zbir je 110!)
    int[] tezine = { 30, 26, 22, 16, 10, 6 };
    int ukupnaTezina = tezine.Sum();

    int[] IzaberiKolonu()
    {
        int[] kolona = new int[3];

        for (int r = 0; r < 3; r++)
        {
            int broj = Random.Shared.Next(ukupnaTezina);
            int suma = 0;

            for (int i = 0; i < tezine.Length; i++)
            {
                suma += tezine[i];

                if (broj < suma)
                {
                    kolona[r] = i;
                    break;
                }
            }
        }

        return kolona;
    }

    // 5 kolona, 3 reda
    int[][] rezultat = new int[5][];

    for (int c = 0; c < 5; c++)
    {
        rezultat[c] = IzaberiKolonu();
    }

    // Nove isplate za RTP ~92.15%
    decimal[][] isplate =
    {
        new decimal[] { 10, 25, 60 },   // Krug
        new decimal[] { 12, 30, 70 },   // Kvadrat
        new decimal[] { 18, 45, 90 },   // Trougao
        new decimal[] { 25, 60, 150 },  // Romb
        new decimal[] { 30, 90, 250 },  // Zvezda
        new decimal[] { 60, 180, 600 }  // Munja
    };

    // Svih 20 linija (iste kao u frontend JS)
    int[][] linije =
    {
        new[] { 1, 1, 1, 1, 1 },
        new[] { 0, 0, 0, 0, 0 },
        new[] { 2, 2, 2, 2, 2 },
        new[] { 0, 1, 2, 1, 0 },
        new[] { 2, 1, 0, 1, 2 },
        new[] { 0, 0, 1, 2, 2 },
        new[] { 2, 2, 1, 0, 0 },
        new[] { 1, 0, 0, 0, 1 },
        new[] { 1, 2, 2, 2, 1 },
        new[] { 0, 1, 1, 1, 0 },
        new[] { 2, 1, 1, 1, 2 },
        new[] { 0, 0, 1, 0, 0 },
        new[] { 2, 2, 1, 2, 2 },
        new[] { 1, 0, 1, 0, 1 },
        new[] { 1, 2, 1, 2, 1 },
        new[] { 0, 1, 0, 1, 0 },
        new[] { 2, 1, 2, 1, 2 },
        new[] { 1, 1, 0, 1, 1 },
        new[] { 1, 1, 2, 1, 1 },
        new[] { 1, 0, 1, 2, 1 }
    };

    decimal dobitak = 0;

    foreach (int[] linija in linije)
    {
        int simbol = rezultat[0][linija[0]];
        int brojPogodaka = 1;

        for (int c = 1; c < 5; c++)
        {
            if (rezultat[c][linija[c]] == simbol)
                brojPogodaka++;
            else
                break;
        }

        if (brojPogodaka >= 3)
        {
            dobitak +=
                zahtev.Ulog / (decimal)linije.Length *
                isplate[simbol][brojPogodaka - 3];
        }
    }

    dobitak = Math.Round(dobitak, 2);

    // Provera i promena balansa u bazi
    decimal? noviBalans = await Baza.ObradiSpinAsync(
        korisnikId.Value,
        zahtev.Ulog,
        dobitak
    );

    if (noviBalans == null)
    {
        return Results.BadRequest(new
        {
            poruka = "Nemate dovoljno sredstava za ovaj ulog."
        });
    }

    return Results.Ok(new
    {
        rezultat,
        dobitak,
        balans = noviBalans.Value
    });
});


app.Run("http://localhost:5000");


// =============================
// MODELI ZA API ZAHTEVE
// =============================

public record PrijavaZahtev(string Unos, string Sifra);

public record KreditZahtev(int Iznos);

public record SpinZahtev(int Ulog);

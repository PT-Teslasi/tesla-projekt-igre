#nullable enable
using Microsoft.Data.SqlClient;
using Microsoft.AspNetCore.Http;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.IO;
using System;

public record KorisnikPrijava(
    int Id,
    string Username,
    string Ime,
    string Hash,
    string Salt
);

public static class Baza
{
    private const string KonekcijaMaster =
        @"Server=(localdb)\MSSQLLocalDB;Integrated Security=true;";

    private const string Konekcija =
        @"Server=(localdb)\MSSQLLocalDB;Database=TeslaBet;Integrated Security=true;";

    public static string FolderKarte = "wwwroot/karte";

    public static void KreirajBazu()
    {
        using (SqlConnection con = new SqlConnection(KonekcijaMaster))
        {
            con.Open();

            string sqlBaza = @"
                IF DB_ID('TeslaBet') IS NULL
                BEGIN
                    CREATE DATABASE TeslaBet;
                END";

            using (SqlCommand cmd = new SqlCommand(sqlBaza, con))
            {
                cmd.ExecuteNonQuery();
            }
        }

        using (SqlConnection con = new SqlConnection(Konekcija))
        {
            con.Open();

            string sqlTabela = @"
                IF OBJECT_ID('dbo.Korisnici', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.Korisnici
                    (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        Ime NVARCHAR(100) NOT NULL,
                        Prezime NVARCHAR(100) NOT NULL,
                        Username NVARCHAR(50) NOT NULL UNIQUE,
                        Email NVARCHAR(150) NOT NULL UNIQUE,
                        Zemlja NVARCHAR(100),
                        HashSifre NVARCHAR(200) NOT NULL,
                        SaltSifre NVARCHAR(200) NOT NULL,
                        LicnaPrednja NVARCHAR(300),
                        LicnaZadnja NVARCHAR(300),
                        LicnaVerifikovana BIT NOT NULL DEFAULT 0,
                        Saglasnost BIT NOT NULL,
                        DatumRegistracije DATETIME NOT NULL DEFAULT GETDATE(),
                        Balance DECIMAL(18,2) NOT NULL
                            CONSTRAINT DF_Korisnici_Balance DEFAULT 0
                    );
                END;

                IF COL_LENGTH('dbo.Korisnici', 'Balance') IS NULL
                BEGIN
                    ALTER TABLE dbo.Korisnici
                    ADD Balance DECIMAL(18,2) NOT NULL
                        CONSTRAINT DF_Korisnici_Balance DEFAULT 0
                        WITH VALUES;
                END;
            ";

            using (SqlCommand cmd = new SqlCommand(sqlTabela, con))
            {
                cmd.ExecuteNonQuery();
            }
        }
    }

    public static string NapraviHash(string sifra, out string salt)
    {
        byte[] saltBytes = RandomNumberGenerator.GetBytes(16);

        salt = Convert.ToBase64String(saltBytes);

        byte[] hashBytes = Rfc2898DeriveBytes.Pbkdf2(
            sifra,
            saltBytes,
            100000,
            HashAlgorithmName.SHA1,
            32
        );

        return Convert.ToBase64String(hashBytes);
    }

    public static bool ProveriSifru(string sifra, string hash, string salt)
    {
        byte[] saltBytes = Convert.FromBase64String(salt);

        byte[] hashBytes = Rfc2898DeriveBytes.Pbkdf2(
            sifra,
            saltBytes,
            100000,
            HashAlgorithmName.SHA1,
            32
        );

        string noviHash = Convert.ToBase64String(hashBytes);

        return CryptographicOperations.FixedTimeEquals(
            Convert.FromBase64String(hash),
            Convert.FromBase64String(noviHash)
        );
    }

    public static async Task<bool> ProveriZauzetostAsync(
        string username,
        string email)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            SELECT COUNT(*)
            FROM dbo.Korisnici
            WHERE Username = @username OR Email = @email";

        using SqlCommand cmd = new SqlCommand(sql, con);

        cmd.Parameters.AddWithValue("@username", username);
        cmd.Parameters.AddWithValue("@email", email);

        int broj = Convert.ToInt32(await cmd.ExecuteScalarAsync());

        return broj > 0;
    }

    public static async Task<string> SacuvajFajlAsync(
        IFormFile fajl,
        string naziv)
    {
        Directory.CreateDirectory(FolderKarte);

        string ekstenzija = Path.GetExtension(fajl.FileName);
        string imeFajla = $"{naziv}_{Guid.NewGuid()}{ekstenzija}";

        string putanja = Path.Combine(FolderKarte, imeFajla);

        using FileStream stream = new FileStream(putanja, FileMode.Create);
        await fajl.CopyToAsync(stream);

        return imeFajla;
    }

    public static async Task<KorisnikPrijava?> NadjiZaPrijavuAsync(
        string unos)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            SELECT Id, Username, Ime, HashSifre, SaltSifre
            FROM dbo.Korisnici
            WHERE Username = @unos OR Email = @unos";

        using SqlCommand cmd = new SqlCommand(sql, con);
        cmd.Parameters.AddWithValue("@unos", unos);

        using SqlDataReader reader = await cmd.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
            return null;

        return new KorisnikPrijava(
            reader.GetInt32(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.GetString(3),
            reader.GetString(4)
        );
    }

    public static async Task UbaciKorisnikaAsync(
        string ime,
        string prezime,
        string username,
        string email,
        string zemlja,
        string hash,
        string salt,
        string licnaPrednja,
        string licnaZadnja,
        bool saglasnost)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            INSERT INTO dbo.Korisnici
            (
                Ime, Prezime, Username, Email, Zemlja,
                HashSifre, SaltSifre,
                LicnaPrednja, LicnaZadnja, Saglasnost
            )
            VALUES
            (
                @ime, @prezime, @username, @email, @zemlja,
                @hash, @salt,
                @prednja, @zadnja, @saglasnost
            )";

        using SqlCommand cmd = new SqlCommand(sql, con);

        cmd.Parameters.AddWithValue("@ime", ime);
        cmd.Parameters.AddWithValue("@prezime", prezime);
        cmd.Parameters.AddWithValue("@username", username);
        cmd.Parameters.AddWithValue("@email", email);
        cmd.Parameters.AddWithValue("@zemlja", zemlja);
        cmd.Parameters.AddWithValue("@hash", hash);
        cmd.Parameters.AddWithValue("@salt", salt);
        cmd.Parameters.AddWithValue("@prednja", licnaPrednja);
        cmd.Parameters.AddWithValue("@zadnja", licnaZadnja);
        cmd.Parameters.AddWithValue("@saglasnost", saglasnost);

        await cmd.ExecuteNonQueryAsync();
    }

    // Dohvatanje balansa konkretnog korisnika
    public static async Task<decimal?> DohvatiBalansAsync(int korisnikId)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            SELECT Balance
            FROM dbo.Korisnici
            WHERE Id = @id";

        using SqlCommand cmd = new SqlCommand(sql, con);
        cmd.Parameters.AddWithValue("@id", korisnikId);

        object? rezultat = await cmd.ExecuteScalarAsync();

        if (rezultat == null || rezultat == DBNull.Value)
            return null;

        return Convert.ToDecimal(rezultat);
    }

    // Dodavanje kredita korisniku
    public static async Task<decimal?> DodajKreditAsync(
        int korisnikId,
        decimal iznos)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            UPDATE dbo.Korisnici
            SET Balance = Balance + @iznos
            OUTPUT INSERTED.Balance
            WHERE Id = @id";

        using SqlCommand cmd = new SqlCommand(sql, con);

        cmd.Parameters.AddWithValue("@id", korisnikId);
        cmd.Parameters.AddWithValue("@iznos", iznos);

        object? rezultat = await cmd.ExecuteScalarAsync();

        if (rezultat == null || rezultat == DBNull.Value)
            return null;

        return Convert.ToDecimal(rezultat);
    }

    // Naplata uloga i dodavanje eventualnog dobitka
    public static async Task<decimal?> ObradiSpinAsync(
        int korisnikId,
        decimal ulog,
        decimal dobitak)
    {
        using SqlConnection con = new SqlConnection(Konekcija);
        await con.OpenAsync();

        string sql = @"
            UPDATE dbo.Korisnici
            SET Balance = Balance - @ulog + @dobitak
            OUTPUT INSERTED.Balance
            WHERE Id = @id AND Balance >= @ulog";

        using SqlCommand cmd = new SqlCommand(sql, con);

        cmd.Parameters.AddWithValue("@id", korisnikId);
        cmd.Parameters.AddWithValue("@ulog", ulog);
        cmd.Parameters.AddWithValue("@dobitak", dobitak);

        object? rezultat = await cmd.ExecuteScalarAsync();

        if (rezultat == null || rezultat == DBNull.Value)
            return null;

        return Convert.ToDecimal(rezultat);
    }
}

# Guida: CER · Riparto TIP online (Vercel + Neon)

Obiettivo: un'unica applicazione online, a cui ogni persona accede dal browser con il proprio account. Nessuna installazione sul PC.

Servono tre account gratuiti: **GitHub** (già presente), **Neon** (database) e **Vercel** (sito).

---

## Passo 1 – Rendi privato il repository

1. Apri il repository su GitHub: `Felixartificiale-jpg/file-condivisi-con-arena`.
2. Vai su **Settings → Danger Zone → Change repository visibility → Make private**.

Il codice non contiene dati dei soci, ma così non è visibile a tutti.

## Passo 2 – Crea il database su Neon

1. Vai su https://neon.tech e crea un account.
2. Crea un progetto e scegli la regione **Europe (Frankfurt)**.
3. Nella schermata iniziale copia la **Connection string** (inizia con `postgresql://`).

Conservala: ti servirà al passo 4.

## Passo 3 – Collega il progetto a Vercel

1. Vai su https://vercel.com, accedi con GitHub e autorizza l'accesso al repository privato.
2. **Add New → Project → Import** il repository `file-condivisi-con-arena`.
3. Prima di premere **Deploy**, apri **Configure Project → Git → Production Branch** e scrivi `cer-riparto-tip-offline`.

## Passo 4 – Inserisci le variabili d'ambiente

In Vercel: **Settings → Environment Variables**. Aggiungi queste voci, spuntando **Production**, **Preview** e **Development**:

| Nome | Valore |
|---|---|
| `CER_DB_DRIVER` | `postgres` |
| `DATABASE_URL` | la Connection string copiata da Neon |
| `CER_SESSION_SECRET` | una stringa casuale di almeno 32 caratteri (vedi sotto) |
| `CER_ADMIN_USERNAME` | il nome utente del primo amministratore, ad esempio `coordinatore` |
| `CER_ADMIN_PASSWORD` | una password lunga (almeno 14 caratteri) |
| `CER_ADMIN_NAME` | il nome della persona, ad esempio `Coordinatore CER` |

**Non aggiungere** `CER_ALLOW_WEB_SETUP`.

Per generare `CER_SESSION_SECRET` su Windows, apri PowerShell e incolla:

```
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})
```

Copia il risultato e incollalo nel campo del valore. Non condividerlo con nessuno.

## Passo 5 – Avvia il deploy

Premi **Deploy** e attendi la fine. Vercel esegue automaticamente le migrazioni del database e la compilazione. Se la build fallisce, copia il messaggio di errore e inviamelo.

Quando è completata, Vercel mostra un indirizzo tipo `https://nome-progetto.vercel.app`.

## Passo 6 – Primo accesso e ripristino dei dati dal PC

1. Apri l'indirizzo, accedi con `CER_ADMIN_USERNAME` e `CER_ADMIN_PASSWORD`.
2. Dal programma sul PC vai su **Impostazioni → Scarica backup completo** e salva il file JSON.
3. Online vai su **Impostazioni → Ripristina backup**, scegli il file, inserisci la password dell'amministratore appena usata e conferma.
4. Il sistema ti disconnette. Accedi di nuovo con le **credenziali dell'amministratore del PC**: il backup contiene anche gli account.

Da questo momento lavorate **solo online**. Non usare più la versione sul PC, altrimenti i dati si separano.

## Passo 7 – Crea gli account per le altre persone

Per ogni persona: **Impostazioni → Account → Nuovo account**.

- **Operatore:** lavora su soci e riparti, non gestisce account né backup. Adatto al contabile.
- **Amministratore:** gestisce anche account e backup. Assegnalo solo al coordinatore.

Comunica il **nome utente** e la **password** in messaggi separati (per esempio, uno via WhatsApp e l'altro a voce). Chiedi alla persona di cambiarla al primo accesso da **Impostazioni → La tua password**.

Quando una persona lascia l'associazione, usa **Disattiva** nell'elenco account: i suoi dati restano, ma non può più entrare.

## Passo 8 – Verifica finale

- [ ] Apri l'indirizzo da un altro dispositivo: compare la schermata di accesso.
- [ ] Accedi con l'account del contabile: vedi soci e riparti.
- [ ] Crea un socio di prova, verifica che compaia, poi eliminalo.
- [ ] Scarica un backup completo e conservalo in un luogo sicuro.

## Buone pratiche

- Usa password diverse per ogni persona, lunghe almeno 10 caratteri.
- Attiva la verifica in due passaggi su GitHub, Vercel e Neon.
- Scarica un backup completo ogni mese e conservalo fuori dal computer.
- Il backup JSON contiene dati personali e le password in forma protetta: non inviarlo in chat pubbliche.

## Se qualcosa non funziona

- **Pagina bianca o errore 500:** controlla che tutte le variabili del passo 4 siano presenti e che `DATABASE_URL` sia copiata per intero.
- **"Configura il primo amministratore":** `CER_ADMIN_USERNAME` o `CER_ADMIN_PASSWORD` mancano o sono errati. Correggili e fai **Redeploy**.
- **Accesso rifiutato dopo il ripristino:** usa le credenziali dell'amministratore che esisteva sul PC, non quelle dell'amministratore creato su Vercel.

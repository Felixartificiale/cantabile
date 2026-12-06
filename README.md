# CER · Riparto TIP

Applicazione per gestire soci, riparti TIP, account di accesso e backup di una Comunità Energetica Rinnovabile.

Può funzionare in due modalità:

- **PC offline**: database PGlite/PostgreSQL salvato nella cartella `data/pglite`, senza servizi esterni.
- **Online**: Next.js su Vercel e database PostgreSQL.

## Funzioni principali

- Soci consumatori, produttori e prosumer.
- Riparti a quote uguali, per energia condivisa, con pesi personalizzati o criterio **60 e 40**.
- Anteprima degli importi, quadratura dei centesimi e storico.
- Esportazione CSV dei riparti.
- Accesso con nome utente e password.
- Ruoli **amministratore** e **operatore**.
- Disattivazione degli account quando cambiano le persone dell'associazione.
- Backup JSON completo scaricabile e ripristino da file.
- Il backup include soci, riparti, quote e account. Le password sono incluse solo come hash, mai in chiaro.

## 1. Uso sul PC senza connessione

### Preparazione iniziale

Serve **Node.js 20 o successivo** e, solo per la prima installazione, una connessione a Internet.

1. Scarica e scompatta il progetto.
2. Fai doppio clic su **`PREPARA-CER.bat`**.
3. Attendi il completamento di installazione e compilazione.
4. Fai doppio clic su **`AVVIA-CER.bat`**.
5. Il browser si apre automaticamente su `http://127.0.0.1:3187`.

Al primo avvio crea l'amministratore dal browser. La configurazione web locale è consentita automaticamente.

Per chiudere il programma chiudi la finestra nera oppure premi **Ctrl+C**. I dati restano salvati nella cartella `data/pglite`.

### Uso successivo

Dopo la preparazione iniziale basta aprire **`AVVIA-CER.bat`**. Il programma può funzionare senza Internet.

### Portare i dati su un altro PC

1. Nel vecchio PC apri **Impostazioni → Scarica backup completo**.
2. Copia il file JSON su chiavetta o altro supporto sicuro.
3. Prepara l'applicazione sul nuovo PC e crea/accedi con un amministratore.
4. Apri **Impostazioni → Ripristina un backup**, seleziona il file e conferma con la password amministratore.
5. Accedi nuovamente usando le credenziali presenti nel backup.

**Attenzione:** il ripristino sostituisce completamente i dati attuali. Scarica prima un backup dell'installazione di destinazione, se contiene dati da conservare.

## 2. Pubblicazione online con GitHub e Vercel

### Requisiti

- Un repository GitHub con il progetto.
- Un progetto Vercel collegato al repository.
- Un database PostgreSQL raggiungibile da Vercel, ad esempio Neon, Supabase o Vercel Postgres.
- Le variabili d'ambiente indicate in `.env.example`.

### Configurazione

Su Vercel imposta almeno:

```env
CER_DB_DRIVER=postgres
DATABASE_URL=postgresql://...
CER_SESSION_SECRET=una-chiave-casuale-di-almeno-32-caratteri
CER_ADMIN_USERNAME=admin
CER_ADMIN_PASSWORD=una-password-lunga-e-sicura
CER_ADMIN_NAME=Amministratore CER
```

L'amministratore viene creato automaticamente al primo controllo dello stato di accesso, se il database è vuoto.

### Database e build

Le migrazioni SQL si trovano nella cartella `drizzle`.

Per applicarle manualmente al database online:

```bash
npx drizzle-kit migrate
```

Il file `vercel.json` esegue `npx drizzle-kit migrate && npm run build` durante il deploy, quindi `DATABASE_URL` deve essere disponibile anche in fase di build.

Comandi standard:

```bash
npm install
npm run build
npm run start
```

## 3. Account e passaggio di consegne

Nella sezione **Impostazioni** un amministratore può:

- creare un account per ogni persona;
- scegliere il ruolo amministratore o operatore;
- reimpostare una password;
- disattivare un account senza eliminare i dati inseriti;
- eliminare un account quando non serve più.

Ogni utente può cambiare la propria password. Il sistema impedisce di eliminare o disattivare l'ultimo amministratore attivo.

## 4. Sicurezza dei backup

Il backup JSON contiene dati personali dei soci e hash delle password degli account. Non è cifrato: trattalo come un documento riservato, conservalo su supporti protetti e non caricarlo in repository pubblici.

Le password sono hash `scrypt` con salt casuale; non sono recuperabili in chiaro. In caso di password dimenticata, un amministratore può impostarne una nuova.

## 5. Sviluppo locale con PostgreSQL

Se preferisci usare un PostgreSQL già installato:

```env
CER_DB_DRIVER=postgres
DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/app_db
CER_SESSION_SECRET=chiave-locale-di-almeno-32-caratteri
```

Poi:

```bash
npx drizzle-kit migrate
npm run dev
```

## Struttura dei dati locali

- `data/pglite`: database locale persistente.
- `data/.session-secret`: chiave casuale delle sessioni locali.
- `drizzle`: migrazioni SQL condivise tra locale e online.

Non cancellare la cartella `data` se vuoi conservare i dati. Includila nei backup del computer oppure usa regolarmente la funzione di backup dell'applicazione.

## Nota sul calcolo

Il programma ripartisce internamente gli importi ricevuti dal GSE; non calcola la tariffa TIP spettante. Il criterio di riparto deve essere coerente con statuto, regolamento e delibere della CER.

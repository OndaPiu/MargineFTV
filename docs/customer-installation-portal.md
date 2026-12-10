# Pagina cliente: prove e utilizzo

La pagina dimostrativa è `/installazione/demo` e contiene solo dati fittizi.

In **Commesse e acquisti → Commesse → Apri commessa**, il riquadro **Pagina cliente** consente di:

- vedere l'anteprima prima di attivare la condivisione;
- impostare una data prevista di installazione e una comunicazione destinata al cliente;
- salvare le impostazioni senza pubblicare, oppure attivare il link personale;
- copiare il link, disattivarlo e riattivarlo mantenendo lo stesso indirizzo.

Gli avanzamenti vengono letti dalla commessa salvata: ordini, stato lavori, data effettiva di fine lavori e connessione. Le modifiche ancora aperte nell'editor non sono visibili al cliente. La pagina si aggiorna all'apertura, con il pulsante Aggiorna e ogni minuto mentre è visibile.

Dopo **Installazione completata** compare **Invio documentazione**. Nel riquadro **Pagina cliente** si seleziona **Da inviare**, **In preparazione** oppure **Inviata** e si conferma con **Salva pagina cliente**. L'anteprima mostra anche le modifiche allo stato prima di salvarle. Lo stato è conservato nella configurazione della pagina in `settings`, senza modificare materiali, costi, rate o stati operativi. Le pagine esistenti senza il nuovo campo mostrano **Da inviare**; la chiusura dei lavori non segna automaticamente l'invio della documentazione. Le richieste dalle pagine precedenti che omettono il nuovo campo conservano lo stato già salvato. Il link rimane invariato. La selezione registra l'avanzamento e non spedisce documenti o email.

Le note interne, i prezzi, le fatture, i margini e i fornitori non vengono esposti. La comunicazione cliente è un campo distinto. Nessuna pagina reale viene attivata automaticamente. Il link personale consente l'accesso a chi lo possiede; va inviato al cliente interessato.

Il token casuale di 256 bit è conservato nella tabella `settings`, protetta dalle regole esistenti, ed è indipendente dalle password dell'area riservata. Non scade e sopravvive agli aggiornamenti. Una configurazione viene creata con inserimento che ignora duplicati, per mantenere lo stesso token anche con prime attivazioni simultanee. Non servono nuove tabelle o variabili per questa versione.

## Email: invii automatici e prova manuale

### Regole e salvataggio senza notifica

**Salva senza notifica** è disponibile sia nell'editor della commessa sia nel riquadro **Pagina cliente**. Il salvataggio aggiorna normalmente i dati e la pagina pubblica; sopprime soltanto l'avviso relativo a quella modifica. Un salvataggio normale successivo confronta gli stati correnti, quindi non recupera la correzione silenziosa come notifica arretrata.

La decisione è calcolata sul server, dopo la validazione e prima della scrittura. Nell'editor viene salvata atomicamente nel JSON della commessa tramite la stessa funzione SQL esistente; nel riquadro Pagina cliente è conservata con la configurazione in `settings`. Il client non può impostare direttamente la decisione. Materiali, costi, piano rate e regole operative mantengono le validazioni già esistenti.

- La prima email è eleggibile alla prima attivazione del link personale, non all'apertura dell'editor e non a ogni salvataggio. Creare una commessa non attiva automaticamente la sua pagina.
- Gli aggiornamenti sono eleggibili solo dopo un primo invio registrato e solo quando cambiano stato o dettaglio di una fase effettivamente visibile al cliente. Prezzi, costi, note interne, date, testo della comunicazione e timestamp da soli non generano un aggiornamento di stato.
- Un link disattivato non genera avvisi; disattivarlo e riattivarlo non ripete una prima email già registrata.
- La decisione riguarda esclusivamente il salvataggio corrente. Il campo storico `notification.delivery: not-configured` appartiene alla sola decisione preliminare; l'esito effettivo è nella risposta separata `emailDelivery`. Non esiste una coda di decisioni precedenti da svuotare all'attivazione SMTP.

`sendCurrentCustomerNotification` collega i soli salvataggi riusciti di commessa e pagina cliente ad Aruba quando `CUSTOMER_EMAILS_ENABLED=true`, con scritture abilitate e fuori dai deploy Preview. L'invio è atteso nella richiesta, dopo il completamento del salvataggio: un errore email non annulla i dati e viene segnalato separatamente nell'interfaccia. Letture, aperture delle pagine, salvataggi dei testi e pubblicazioni non spediscono nulla.

Il destinatario è esclusivamente `customerEmail` della pratica collegata alla commessa, validato come singolo indirizzo. I modelli globali salvati sono compilati con nome, fasi pubbliche cambiate, comunicazione cliente, data prevista e link personale stabile del dominio `fotovoltaico.ondapiu.it`. Prezzi, margini, ordini interni e credenziali non vengono inclusi. Prima di spedire viene ricontrollato che il link sia ancora attivo.

`deliverCustomerNotificationOnce` prenota atomicamente il primo invio in `settings`, chiave `customer-email-delivery:first:<commessa>`, mediante inserimento che ignora duplicati; l'accettazione SMTP registra `sent`, destinatario, identificativo del messaggio e data. Gli aggiornamenti usano una chiave dell'evento: versione della commessa salvata oppure impronta della transizione della pagina cliente. Richieste concorrenti o ripetute non duplicano la stessa email. Gli esiti incerti rimangono bloccati, senza ritentativi automatici. Il registro è protetto e non è esposto sulla pagina cliente.

Con variabile assente o falsa non si invia né si prenota alcuna email. L'attivazione non spedisce arretrati: le pagine già attive senza primo invio registrato lo segnalano nel riquadro; per inviare l'invito si verifica Email cliente, poi si disattiva e riattiva il link. Il link rimane uguale e un invito già inviato non viene ripetuto. Un indirizzo mancante o configurazione non valida non consuma il primo invio.

Test: `tests/customer-notifications.test.mjs`, `tests/operational-jobs.http.mjs` e `scripts/test-customer-portal.mjs` verificano confronto degli stati, correzione silenziosa persistente, successivo salvataggio normale, protezione del primo invio, concorrenza e assenza di invii o code quando il trasporto non è configurato.

In **Commesse e acquisti → Testi email ai clienti** (`/commesse/testi-email`) si gestiscono oggetto e testo semplice di due modelli globali: primo invio e aggiornamento dello stato. La pagina e la relativa API richiedono la sessione riservata di Commesse e acquisti. Il collegamento è disponibile anche nel riquadro Pagina cliente di ogni commessa.

I testi sono salvati in `settings`, chiave `customer-email-templates:v1`, con revisione e data di aggiornamento. Il salvataggio confronta atomicamente la revisione per evitare di sovrascrivere modifiche di altre sessioni. In modalità anteprima il salvataggio è disabilitato. La lettura iniziale propone due modelli senza scrivere nell'archivio.

Segnaposto consentiti: `{{nome_cliente}}`, `{{link_installazione}}`, `{{stato}}`, `{{dettaglio_stato}}`, `{{data_installazione}}`, `{{messaggio_cliente}}`. Il link personale deve essere presente nel corpo di entrambi i modelli. L'anteprima utilizza dati fittizi e rende i contenuti come testo, senza eseguire HTML. I pulsanti permettono di inserire i segnaposto nel punto di scrittura. Salvare i testi non attiva link e non invia email.

Verifica: `node --experimental-strip-types --test tests/customer-email-templates.test.mjs` e, dopo la build, `node scripts/test-customer-email-templates.mjs` (archivio isolato, nessun invio). Il simulatore tratta i valori scalari dei filtri `eq`/`like` come letterali, come il servizio reale: le virgolette aggiunte intorno a chiave e prefisso JSON provocherebbero un falso conflitto. Per verificare anche questo confine sul servizio reale, `node --experimental-strip-types --env-file=.env.local scripts/test-setting-revision-live.mjs --live` usa esclusivamente una chiave QA casuale e la rimuove al termine; controlla primo salvataggio, testo lungo con accenti, revisione obsoleta e scritture concorrenti senza toccare i modelli cliente.

### Prova SMTP con Aruba

Il riquadro **Prova di invio con Aruba** invia soltanto su comando esplicito, con il modello salvato scelto, dati dimostrativi e il link pubblico `/installazione/demo`. Il destinatario è esclusivamente `SMTP_TEST_TO`, letto sul server: la richiesta non può specificare indirizzi, copie o testi alternativi. La prova non attiva pagine cliente e non registra il primo invio di una commessa. Prima si salvano eventuali modifiche ai testi.

Variabili di produzione Vercel:

- `SMTP_HOST=smtps.aruba.it`, `SMTP_PORT=465`, `SMTP_SECURE=true`;
- `SMTP_USER=supportorisparmioenergetico@ondapiu.it`;
- `SMTP_PASSWORD`: password riservata della casella, oppure password per programmi di posta se richiesta dall'autenticazione in due passaggi;
- `SMTP_FROM=Onda FTV <supportorisparmioenergetico@ondapiu.it>`;
- `SMTP_TEST_TO`: indirizzo autorizzato per la prova;
- `CUSTOMER_EMAILS_ENABLED=true`: abilita le notifiche dei nuovi salvataggi secondo le regole sopra. `false` disattiva gli invii automatici; la prova manuale resta disponibile in entrambi i casi e continua a usare soltanto `SMTP_TEST_TO`.

`/api/customer-email-test` richiede la sessione riservata, verifica l'origine delle scritture e non consente invii in modalità anteprima. Le credenziali non vengono restituite al browser né registrate nei log. La connessione usa TLS con verifica del certificato e autentica la casella prima dell'invio.

Ogni tentativo è prenotato atomicamente in `settings`, chiave `customer-email-test:<UUID>`, con destinatario, modello ed esito. Riutilizzare lo stesso identificativo non ripete l'invio, anche con richieste concorrenti. Gli esiti incerti rimangono bloccati per evitare duplicati; **Verifica esito della prova** legge la registrazione senza spedire. L'accettazione SMTP conferma la presa in carico del server, non la consegna nella casella finale. I registri delle notifiche cliente rimangono separati.

Dopo la build, `node scripts/test-customer-smtp.mjs` verifica i flussi HTTP con un server SMTP TLS locale, credenziali sintetiche e archivio isolato. Richiede OpenSSL (`SMTP_TEST_OPENSSL` per specificarne il percorso); non usa Aruba né invia email reali. Copre destinatari separati per prova e clienti, primo invio, aggiornamenti lavori e documentazione, richieste concorrenti, correzioni silenziose, nessun invio arretrato o su lettura, recupero dell'email mancante, link invariati, errori SMTP senza perdita del salvataggio e blocco in anteprima.

La password non va inserita nel codice o nella pagina cliente. Cambiando casella occorre aggiornare le credenziali; un mittente differente dalla casella autenticata richiede l'autorizzazione prevista da Aruba.

Parametri ufficiali: https://guide.aruba.it/hosting-e-domini/email/configurazione-posta/parametri-configurazione-posta

## Verifiche

Dopo la build Next.js, eseguire `node scripts/test-customer-portal.mjs`. Il test avvia un'istanza dell'app con un archivio fittizio in memoria; non usa il database reale e non invia messaggi. Verifica accesso riservato, origine delle richieste, attivazione e disattivazione, link invariato, proiezione pubblica, stati aggiornati e assenza di modifiche a pratiche o fatture.

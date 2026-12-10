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

## Email: da configurare prima dell'invio

### Regole e salvataggio senza notifica

**Salva senza notifica** è disponibile sia nell'editor della commessa sia nel riquadro **Pagina cliente**. Il salvataggio aggiorna normalmente i dati e la pagina pubblica; sopprime soltanto l'avviso relativo a quella modifica. Un salvataggio normale successivo confronta gli stati correnti, quindi non recupera la correzione silenziosa come notifica arretrata.

La decisione è calcolata sul server, dopo la validazione e prima della scrittura. Nell'editor viene salvata atomicamente nel JSON della commessa tramite la stessa funzione SQL esistente; nel riquadro Pagina cliente è conservata con la configurazione in `settings`. Il client non può impostare direttamente la decisione. Materiali, costi, piano rate e regole operative mantengono le validazioni già esistenti.

- La prima email è eleggibile alla prima attivazione del link personale, non all'apertura dell'editor e non a ogni salvataggio. Creare una commessa non attiva automaticamente la sua pagina.
- Gli aggiornamenti sono eleggibili solo dopo un primo invio registrato e solo quando cambiano stato o dettaglio di una fase effettivamente visibile al cliente. Prezzi, costi, note interne, date, testo della comunicazione e timestamp da soli non generano un aggiornamento di stato.
- Un link disattivato non genera avvisi; disattivarlo e riattivarlo non ripete una prima email già registrata.
- La decisione riguarda esclusivamente il salvataggio corrente. `delivery: not-configured` indica che **non è stato spedito nulla**: non è una coda da svuotare al futuro collegamento SMTP.

`deliverCustomerNotificationOnce` è il punto che il futuro trasporto email dovrà utilizzare: con trasporto assente non scrive prenotazioni e non invia. Con un trasporto esplicitamente fornito, il registro `customer-email-delivery:first:<commessa>` prenota atomicamente il primo invio con inserimento che ignora duplicati; il completamento registra `sent`. Gli aggiornamenti utilizzano la chiave dell'evento per evitare replay. Un esito incerto non viene ritentato automaticamente, per evitare duplicati dopo un timeout. Il registro è protetto dalle stesse regole della tabella `settings` e non viene esposto sulla pagina cliente. Nessun callback SMTP è collegato in questa versione e nessuna variabile attiva da sola gli invii.

Test: `tests/customer-notifications.test.mjs`, `tests/operational-jobs.http.mjs` e `scripts/test-customer-portal.mjs` verificano confronto degli stati, correzione silenziosa persistente, successivo salvataggio normale, protezione del primo invio, concorrenza e assenza di invii o code quando il trasporto non è configurato.

In **Commesse e acquisti → Testi email ai clienti** (`/commesse/testi-email`) si gestiscono oggetto e testo semplice di due modelli globali: primo invio e aggiornamento dello stato. La pagina e la relativa API richiedono la sessione riservata di Commesse e acquisti. Il collegamento è disponibile anche nel riquadro Pagina cliente di ogni commessa.

I testi sono salvati in `settings`, chiave `customer-email-templates:v1`, con revisione e data di aggiornamento. Il salvataggio confronta atomicamente la revisione per evitare di sovrascrivere modifiche di altre sessioni. In modalità anteprima il salvataggio è disabilitato. La lettura iniziale propone due modelli senza scrivere nell'archivio.

Segnaposto consentiti: `{{nome_cliente}}`, `{{link_installazione}}`, `{{stato}}`, `{{dettaglio_stato}}`, `{{data_installazione}}`, `{{messaggio_cliente}}`. Il link personale deve essere presente nel corpo di entrambi i modelli. L'anteprima utilizza dati fittizi e rende i contenuti come testo, senza eseguire HTML. I pulsanti permettono di inserire i segnaposto nel punto di scrittura. Salvare i testi non attiva link e non invia email. Il trasporto SMTP e le notifiche automatiche restano da collegare; il futuro destinatario è il campo `customerEmail` della pratica.

Verifica: `node --experimental-strip-types --test tests/customer-email-templates.test.mjs` e, dopo la build, `node scripts/test-customer-email-templates.mjs` (archivio isolato, nessun invio). Il simulatore tratta i valori scalari dei filtri `eq`/`like` come letterali, come il servizio reale: le virgolette aggiunte intorno a chiave e prefisso JSON provocherebbero un falso conflitto. Per verificare anche questo confine sul servizio reale, `node --experimental-strip-types --env-file=.env.local scripts/test-setting-revision-live.mjs --live` usa esclusivamente una chiave QA casuale e la rimuove al termine; controlla primo salvataggio, testo lungo con accenti, revisione obsoleta e scritture concorrenti senza toccare i modelli cliente.

Questa prima versione **non invia email**. Mittente richiesto: `supportorisparmioenergetico@ondapiu.it`, casella Aruba. Il mittente sarà modificabile dalla configurazione senza cambiare i link cliente.

Per il successivo collegamento SMTP servono:

- server `smtps.aruba.it`, porta `465`, connessione SSL/TLS;
- nome utente uguale all'indirizzo completo della casella;
- password della casella, da inserire come variabile riservata in Vercel;
- destinatario per ogni cliente e un indirizzo di prova;
- definizione degli avanzamenti che generano una notifica, con registrazione dell'esito per evitare invii duplicati.

La password non va inserita nel codice o nella pagina cliente. Cambiando casella occorre aggiornare le credenziali; un mittente differente dalla casella autenticata richiede l'autorizzazione prevista da Aruba.

Parametri ufficiali: https://guide.aruba.it/hosting-e-domini/email/configurazione-posta/parametri-configurazione-posta

## Verifiche

Dopo la build Next.js, eseguire `node scripts/test-customer-portal.mjs`. Il test avvia un'istanza dell'app con un archivio fittizio in memoria; non usa il database reale e non invia messaggi. Verifica accesso riservato, origine delle richieste, attivazione e disattivazione, link invariato, proiezione pubblica, stati aggiornati e assenza di modifiche a pratiche o fatture.

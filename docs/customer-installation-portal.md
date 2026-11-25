# Pagina cliente: prove e utilizzo

La pagina dimostrativa è `/installazione/demo` e contiene solo dati fittizi.

In **Commesse e acquisti → Commesse → Apri commessa**, il riquadro **Pagina cliente** consente di:

- vedere l'anteprima prima di attivare la condivisione;
- impostare una data prevista di installazione e una comunicazione destinata al cliente;
- salvare le impostazioni senza pubblicare, oppure attivare il link personale;
- copiare il link, disattivarlo e riattivarlo mantenendo lo stesso indirizzo.

Gli avanzamenti vengono letti dalla commessa salvata: ordini, stato lavori, data effettiva di fine lavori e connessione. Le modifiche ancora aperte nell'editor non sono visibili al cliente. La pagina si aggiorna all'apertura, con il pulsante Aggiorna e ogni minuto mentre è visibile.

Le note interne, i prezzi, le fatture, i margini e i fornitori non vengono esposti. La comunicazione cliente è un campo distinto. Nessuna pagina reale viene attivata automaticamente. Il link personale consente l'accesso a chi lo possiede; va inviato al cliente interessato.

Il token casuale di 256 bit è conservato nella tabella `settings`, protetta dalle regole esistenti, ed è indipendente dalle password dell'area riservata. Non scade e sopravvive agli aggiornamenti. Una configurazione viene creata con inserimento che ignora duplicati, per mantenere lo stesso token anche con prime attivazioni simultanee. Non servono nuove tabelle o variabili per questa versione.

## Email: da configurare prima dell'invio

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

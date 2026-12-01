# Email cliente nelle pratiche

Il campo **Email cliente** è disponibile nella scheda Pratica e nell'esportazione dell'elenco. È facoltativo e modificabile manualmente. Il salvataggio accetta un indirizzo valido oppure il campo vuoto; l'email non modifica lo stato Da compilare, i calcoli economici o i report.

Per le pratiche precedenti, l'indirizzo viene recuperato dal contatto collegato tramite `contactId` e la stessa location Leadora. Non vengono fatte associazioni per somiglianza del nome. Valori manuali già salvati, compreso un campo intenzionalmente vuoto, sono conservati durante il recupero.

I webhook con un'email valida aggiornano il contatto e le pratiche a esso collegate. Questo vale anche per messaggi che contengono solo dati anagrafici o che omettono il nome dell'opportunità. Messaggi con email assente, vuota o non valida conservano l'indirizzo già noto. Gli altri campi continuano a seguire le regole del parser esistente. Anche l'importazione manuale dei messaggi usa lo stesso percorso.

Il recupero può essere applicato all'archivio con `node --experimental-strip-types --env-file=.env.local scripts/backfill-customer-email.mjs`. Il comando è in sola lettura per impostazione predefinita. Con `--apply` salva una copia privata delle righe interessate, aggiorna soltanto l'email e la versione della pratica, e verifica i dati restituiti. Le modifiche concorrenti sono saltate tramite confronto della versione e del campo ancora assente. Gli indirizzi non vengono stampati nei log.

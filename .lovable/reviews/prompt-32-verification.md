# Prompt 32 — Close friends e autorizzazioni stories

## Risultato
- Accesso **Profile → Settings → Close friends**, solo sul proprio profilo; Edit profile, Saved, Downloads, DM, notifiche e audio/video esistenti conservati.
- Riutilizzati autenticazione, profili, navigazione interna, Screen con gestione tastiera, Avatar, Button e query account-scoped.
- Lista persistente privata `close_friends`, una riga unica proprietario/membro. Il proprietario deriva sempre dall'autenticazione nel comando; non esiste un parametro owner da manipolare.
- Ricerca paginata in 30 profili, proiezione solo ID/nome/username/avatar. La ricerca non richiede Buddy o follow reciproci. Nessuna importazione automatica, contatore pubblico o notifica.
- Add/Remove inviano lo stato desiderato, con lock per coppia sul server e blocco sincrono per persona sul client. Conferma soltanto dopo risposta; Retry ripete la stessa intenzione. Nessun salvataggio complessivo che cancelli scelte indipendenti. Rifetch a conferma, ritorno in app e ogni 15 secondi; tra dispositivi vale l'ultima scrittura server sulla stessa coppia.
- Query private cancellate/rimosse e schermata smontata al cambio account; richieste cancellabili e risposte di mutazione tardive ignorate.

## Contratto stories preparato
- Nessun modello stories o sistema blocchi era presente. Aggiunte solo stories e varianti media original/thumbnail/converted, non schermate di pubblicazione/viewer.
- Solo utenti autenticati. Everyone segue l'attuale visibilità dei profili (tutti gli account firmati); Close friends consulta l'appartenenza corrente. Il proprietario vede la propria story attiva senza auto-aggiungersi.
- Controllo unico `can_view_story`: pubblicata, non eliminata, autore esistente, originale pronto con percorso autore corretto, pubblicazione già avvenuta e `now < expires_at`. Bozze/upload incompleti esclusi anche dal proprietario attraverso questo normale percorso di lettura.
- Trigger server fissano pubblicazione e scadenza a 24 ore; non accettano timestamp forniti per estendere la vita, ripubblicare una story scaduta o ripristinare una story cancellata.
- Permessi client solo SELECT con RLS; nessuna scrittura/pubblicazione client sulle stories. Comandi di pubblicazione e letture proprietario delle bozze sono lavoro futuro.
- Non è stato aggiunto un sistema blocchi estraneo al prompt. Quando verrà introdotto, dovrà restringere il predicato condiviso prima di usarlo con stories reali; non si dichiara verificata una regola di blocco oggi inesistente.

## Media e revoca
- Bucket `story-media` privato, senza policy browser di lettura/firma/caricamento. Link diretti e firma via Storage non conferiscono accesso.
- POST `/api/public/story-media` verifica il bearer, seleziona una sola variante della story sotto RLS, scarica quel preciso file e ricontrolla RLS prima di restituire i byte. Non è un proxy di percorsi arbitrari e non genera URL firmati.
- Risposte `private, no-store`, nessuna cache pubblica o credenziale riutilizzabile. Nuove richieste dopo rimozione, cancellazione o scadenza vengono rivalidate. Byte già ottenuti non possono essere ritirati.
- Il download usa attualmente un Blob in memoria prima del controllo finale: grandi video e limiti del servizio pubblicato non sono stati stressati. Nessun Range/streaming/viewer implementato. Il futuro viewer deve richiedere nuove autorizzazioni, cancellare il proprio Blob alla scadenza e ricontrollare le viste attive, senza riutilizzare cache account-independent.

## SUPERATE
- Linux Chromium localhost: desktop 1280×1800, telefono simulato 390×844. Settings → Close friends, stato vuoto, ricerca @fulafour, doppio click Add, ricarica e rilettura persistente, Remove, errore di rete con scelta non confermata, Retry sulla stessa intenzione. Lista originale ripristinata a fine test; screenshot controllati, nessun overflow orizzontale.
- Endpoint media senza autenticazione: 401. Con autenticazione e ID story inesistente/miniatura: 404 e no-store.
- 10 test automatici selettivi passati; ultima compilazione automatica OK.
- Fixture SQL temporanee, tre identità isolate: corpi delle funzioni e predicati installati, sostituendo solo identità/orologio e tabelle con copie temporanee. Aggiunta idempotente, scritture su membri distinti conservate, rimozione di C non tocca A, policy di elenco permette solo A, nessun follow/notifica creato.
- Contratto stories su fixture: B autorizzato/C escluso, autore autorizzato, anonimo escluso, rimozione B revoca e aggiunta C concede la stessa story, Everyone non dipende dalla lista; bozza, upload non pubblicato e cancellazione negati. Timestamp server, esattamente 24 ore, 1 ms prima ammesso, confine esatto scadenza negato anche al proprietario senza cleanup.
- Bucket realmente privato e nessuna policy read per story-media; GRANT reali ridotti a SELECT per authenticated e nessun accesso anon. Strutture presenti dopo le modifiche.

## FALLITE durante verifica, risolte
- Tipo dell'avatar facoltativo corretto; test isolati inizialmente limitati dal ruolo sandbox e visibilità del catalogo grant, poi spostati su copie temporanee e ACL reali.
- Precisione al microsecondo del database rispetto ai parametri millisecondo del driver: orologio fixture corretto, confine esatto valutato direttamente in SQL. Nessuna modifica dell'ora di produzione.

## NON ESEGUITE / limiti
- Tre veri account autenticati per tentativi REST ostili, media reale/thumbnail/converted scaricati da B e negati a C, e link precedentemente ottenuti dopo revoca: fixture di autorizzazione non sostituiscono questi test end-to-end.
- Due dispositivi reali concorrenti, perdita di risposta dopo scrittura riuscita, timeout/quota, sessione realmente scaduta, cambio account durante risposta in volo, oltre 30 membri e tastiera fisica.
- Android/iPhone Safari/PWA fisici, stress grandi file e runtime pubblicato: non disponibili in questa verifica.
- Blocco: nessuna relazione blocchi esistente da esercitare; nessun nuovo sistema blocchi introdotto.
- Pubblicazione, upload stories, viewer, cache attive, streaming/Range e cleanup restano da implementare nei prossimi interventi. Nessuna story reale creata o contenuto dimostrativo esposto.
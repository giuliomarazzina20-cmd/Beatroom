# Beatroom — Prompt 35: rapporto di collaudo

Data: 22 novembre 2026. Esito: **collaudo parziale con due correzioni verificate; non certificazione completa**.

## Ambiente ed evidenze
- Linux Chromium headless, accesso reale su localhost; desktop 1280×1800, schermi emulati 390×844 e 768×1024.
- Account autorizzati: stesweet (autore), giuliets_17 (destinatario/Close friend), bvb_m4rco (escluso).
- 208 test automatici superati in 30 file; 3 test database non eseguiti intenzionalmente: richiedono una connessione privilegiata e fixture temporanee. Non sono stati descritti come superati.
- Controlli database tramite letture; richieste reali dal browser attraverso i permessi degli account. Nessuna modifica ai permessi per facilitare i test.
- Ultimo controllo compilazione: build OK; nessun errore di pagina nelle prove di navigazione e registrazione.
- Evidenze locali: /tmp/browser/qa35 (test logs, script, schermate). Temporanee, non allegati permanenti; nessuna credenziale inclusa nel rapporto.

## Correzioni
1. **Badge DM:** il conteggio escludeva un’intera conversazione se l’ultimo messaggio era stato inviato dal lettore, anche con precedenti messaggi ricevuti ancora non letti. Riprodotto con fixture SQL: atteso 1, osservato 0. Rimossa soltanto quella condizione da dm_unread_counts, conservando filtro partecipanti, sequenze e gruppi. Dopo: 1; lettura completa: 0; escluso: nessuna conversazione. Migrazione applicata e definizione installata riletta. Nessuna modifica ai messaggi o stati di lettura esistenti.
2. **Risposte tardive/account:** refreshSocial poteva applicare dati di un account dopo logout/cambio identità, oppure sovrascrivere un refresh più recente. Aggiunto controllo identità/versione prima di applicare i risultati; anche il recupero asincrono delle notifiche controlla l’identità. Due test concreti verificano logout/cambio account, richieste fuori ordine e invalidazione. La prova completa di cambio account durante upload non è stata eseguita.

## Risultati per area
| Area / risultato atteso | Osservato ed evidenza | Stato |
| --- | --- | --- |
| Profili: identità, contatori, raccolte e Settings apribili | Profilo reale, avatar/nome/bio, Followers 20, Following 24, Buddies 19, Saved e Downloads apribili; Settings e Close friends funzionanti su tre dimensioni. Screenshot ispezionati. Scritture follow/unfollow non ripetute. | SUPERATO per lettura/navigazione; NON ESEGUITO per modifiche social/reconnect |
| Ruoli/sezioni: presentazione appropriata e ordine Producer | Implementazioni presenti: selettore, sezioni per ruolo e query Producer created_at/id decrescenti, 20/pagina. Nessuna modifica di ruolo effettuata. | NON ESEGUITO end-to-end |
| Tempo freestyle: solo partecipazione condivisa e server | 4 test helper superati; funzione installata letta: sessione attiva, partecipante, altra presenza, cap 45s, nessun credito iniziale/gap >75s, esclusione sovrapposizioni. Nessuna sessione reale fra due persone né prova multi-tab effettuata. | SUPERATO test helper; NON ESEGUITO conteggio E2E |
| Post/feed/interazioni: media persistenti, griglia, pagine, likes/commenti | Test post-grid e interazioni passati; query paginate presenti. 9 freestyle storici senza audio_path rilevati: non riproducibili e conservati. Non pubblicati/modificati contenuti esistenti. | SUPERATO test automatici; FALLITO completezza media storici; NON ESEGUITO nuove interazioni E2E |
| Media privata: caricamento della registrazione autorizzata | Registrazione GOTHAM privata aperta, audio readyState=4, durata 7,752s, autoplay assente; screenshot. Playback dei nuovi take verificato separatamente. | SUPERATO caricamento; NON ESEGUITO ascolto umano |
| DM testo: invio persistente, retry identico, destinatario legge, escluso negato | Un nuovo messaggio QA35 A→B, stesso ID inviato di nuovo con stesso risultato; database 1 messaggio. Destinatario vede il testo nella chat, unread 1 prima e 0 dopo lettura. C legge 0 righe. Nessuna coppia duplicata nel database. | SUPERATO |
| DM allegati/voice/Post condiviso: privacy e consegna | Pipeline esistente con validazione e finalizzazione service-only; test validazione/helper passati. Invio foto/video/vocale, ascolto, condivisione Buddy e retry di upload fra account non ripetuti. | NON ESEGUITO end-to-end |
| Notifiche: conteggi reali e destinazioni | RPC senza errore; caso badge corretto; notifiche/realtime presenti e tabelle pubblicate. Test notification-target passati. Nessuna prova di push fisico né nuova consegna foreground misurata. | SUPERATO RPC/test; NON ESEGUITO push e cross-device |
| Stories: pubblicazione privata confermata e file autorizzato | Nuova foto QA35 contrassegnata TEST ONLY, Close friends; successo UI dopo finalizzazione, 12.525 byte. A/B ricevono 200 e file; C 404, story_status nullo. Cache private/no-store. | SUPERATO foto/Close friends |
| Stories: viste uniche/autore, eliminazione/revoca | B registra due volte: totale autore 1. C non può vedere elenco né cancellare. Autore elimina solo story QA35, retry stesso successo; B non vede più story. Lifetime installato esattamente 24h; nessuna story con durata diversa rilevata. | SUPERATO |
| Stories: viewer sequenza, Everyone/video, rimozione Close friend, expiry reale | Nessuna story attiva iniziale; nuovi file privati provati tramite endpoint. Viewer dei tre account, nuove stories video/Everyone, revoca durante riproduzione, scadenza dopo 24h e cancellazione concorrente non ripetuti. | NON ESEGUITO |
| Audio/video: capture → Stop → Review → Record another | Tre take temporanei: audio/cuffie, video/cuffie, audio/speaker. Tre Review disponibili; Play/Pause funzionanti; timing presente solo cuffie. Camera sintetica realmente registrata e visibile in Review. Nessun Save/Post o upload. Zero errori pagina. | SUPERATO Chromium con dispositivi sintetici |
| Registrazione completa/Save all/Post/export | Test durata/clock, timing/export, save queue, render jobs passati. Nuova prova full-beat, mix ascoltato, sincronizzazione misurata, Save all persistente e conversione MP4 non eseguite. | SUPERATO test automatici; NON ESEGUITO nuovi E2E |
| Privacy multiaccount: private Saved/Close friends | A legge 9 proprie registrazioni private e 2 Close friends; B/C zero righe in entrambe le letture dirette. RLS attivo sulle tabelle controllate; quattro bucket media privati. Story views: SELECT-only per authenticated, confermato da ACL. | SUPERATO per letture esercitate |
| Affidabilità: rete/doppio tap/sessione scaduta | Retry stesso ID DM e doppia vista/delete verificati; test automatici save/idempotenza/interruzioni passati. Stress offline/upload/expiry/sessione/cancel race non eseguito. | SUPERATO casi elencati; NON ESEGUITO stress |
| Schermi/risorse | Navigazione tre dimensioni, nessun overflow orizzontale, screenshot ispezionati. Fullscreen usa Back, non la navigazione coperta. Primo script aveva selettori ambigui/ruolo radio errato: corretti e ripetuti, non difetti app. | SUPERATO emulazione |

## Privacy e sicurezza: limiti ancora presenti
- Collegamenti firmati freestyle validi fino a 6 ore: rendere privato un post non revoca subito URL già emessi. DM: 5 minuti. Stories non emettono URL riutilizzabili e verificano di nuovo i permessi prima di consegnare il file; il viewer recontrolla ogni 10s e al ritorno in foreground. Byte già ricevuti non possono essere richiamati indietro.
- Scansione esistente letta, non rieseguita: segnala ruolo Producer liberamente assegnabile, endpoint push senza verifica del chiamante e collegamenti freestyle lunghi; oltre ad avvisi su storage e ratings. Non marcati risolti/ignorati. Ruoli e ascolto pubblicato non sono stati limitati: cambierebbe funzionalità su cui la precedente richiesta attende una decisione. Le prove di storage complete non sono state ripetute, quindi nessun avviso viene qui certificato falso positivo.
- Push attuale segna pushed_at prima di consegnare: recupero dopo fallimento non garantito. Non cambiato in questo intervento senza un test di consegna/errore controllato.
- Draft solo e allegati non inviati restano in memoria: refresh non garantisce recupero. Cleanup di file cancellati/abbandonati è legato alle azioni successive, non a un nuovo job periodico.
- Il catalogo generale limita la lettura a 500 beat, social a 1.000 profili/5.000 relazioni, raccolta personale a 500 freestyle; chat catch-up fino a 200 messaggi per richiesta. Non certificata scalabilità oltre questi volumi.

## Dati di test e conservazione
- Nessun account creato/cancellato e nessun contenuto preesistente modificato/eliminato. Nessun follow o Close friend esistente rimosso per collaudare la revoca.
- Rimane un messaggio esplicitamente QA35 fra stesweet e giuliets_17; le notifiche generate automaticamente e le risposte reali dell’utente restano intatte. Non esiste una UI di cancellazione DM: non è stato inventato un percorso di cleanup che alterasse la cronologia.
- La nuova foto QA35 è stata cancellata logicamente dal solo autore, accesso revocato; file/operazione seguono il cleanup esistente. I tre take locali non sono stati salvati e si sono chiusi col browser.

## Performance
Home autenticata disponibile in 5,42s alla prima prova e 3,37s alla successiva, incluse attese artificiali di 1,8s/splash. Osservazioni non comparabili e non benchmark. Non promettono accelerazioni. Nessuna misura affidabile di upload grande, latenza cross-device, encoding lungo, uso memoria ripetuto o AV drift.

## Non eseguito: cosa manca
Telefoni fisici Android/iPhone/Safari/PWA, tastiera/lock screen reali, ascolto con cuffie/speaker, chiamate condivise fra persone, stress di rete/quota/timeout e grandi volumi; richiedono dispositivi/partecipanti o ulteriori fixture controllate. Gli account ora sono autorizzati: non sono più il blocco per prove software aggiuntive, ma queste non sono state eseguite in questa consegna. Questo rapporto non dichiara completato l’intero Prompt 35.
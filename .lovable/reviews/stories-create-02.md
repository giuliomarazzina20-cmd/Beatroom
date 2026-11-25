# Modifica 02 — Creazione stories

## Implementazione
- Entrata dalla Home con swipe verso sinistra, escludendo caroselli e controlli; + mantiene lo stesso creatore.
- Fotocamera reale tramite il livello esistente: anteriore predefinita, cambio fotocamera, foto al tap, video al mantenimento del pulsante con microfono richiesto solo allora, rilascio/cancel e stop automatico a 60 secondi. Errori espliciti e scelta dalla galleria come alternativa.
- Preview foto/video, retake con conferma, editor con Aa e musica, due azioni di pubblicazione. Tastiera gestita attraverso il visual viewport senza disabilitare lo zoom.
- Otto preset di testo, colori, sfondo, allineamento, dimensioni, più elementi, drag/pinch/rotazione e cancellazione; posizione e ordine persistiti. Caveat e Nunito sono font aperti caricati insieme ai font già presenti.
- Libreria Beatroom reale con ricerca per titolo/producer e Saved; waveform derivata dai campioni, offset preciso, segmento limitato alla durata reale, volumi beat/originale, artwork o sola attribuzione.
- Canvas normalizzato 9:16 condiviso tra editor e viewer. Audio locale indipendente dal player globale, allineato al tempo foto/video, interrotto in pausa/chiusura/cambio.
- Attribuzione con marquee e scelta View beat / View profile; avatar apre direttamente l'autore; artwork apre il beat.
- Close friends con gestione lista integrata e pressione lunga senza pubblicazione. Le modifiche della lista usano le operazioni persistenti già esistenti; Save list chiude solo dopo le conferme, non crea una lista parallela.
- Pubblicazione verificata prima di tornare Home, operazione stabile per retry e snapshot degli edit; nessuna modifica ai limiti o alle restrizioni delle stories precedenti.

## Dati e accesso
`0032_story_compositions.sql` aggiunge composizioni leggibili soltanto attraverso `can_view_story`; scritture tramite finalizzazione atomica riservata al servizio, dopo verifica file e segmento beat nel server autenticato. Il controllo conferma producer/path e durata reale del beat. Le stories vecchie senza composizione usano i valori vuoti. Scadenza, cancellazione, accesso al file e totale viewer riutilizzano le protezioni esistenti.

## File principali
Modificati: `story-create.tsx`, `story-viewer.tsx`, `screens-home.tsx`, `BeatRoomApp.tsx`, `close-friends.tsx`, `story-publish.functions.ts`, `styles.css`, `__root.tsx`, `story-viewer-access.test.ts`, AGENTS e roadmap. Nuovi: `story-capture.tsx`, `story-canvas.tsx`, `story-text-editor.tsx`, `story-beat-editor.tsx`, `story-sound.ts`, `story-composition.ts` e relativo test. Migrazione, metadati e tipi aggiornati dallo strumento database.

## Verifiche completate
- Chromium autenticato con dispositivi sintetici, non una fotocamera finta nell'app: foto, due overlay indipendenti, drag, beat con offset 10s, preview, pubblicazione normale e rilettura dopo reload.
- Video breve (circa 2.85s) registrato con audio, replay locale avanzato a 0.54s; caricamento interrotto deliberatamente e Retry con gli stessi edit; video pubblicato dopo reload avanzato a 0.22s, readyState 4, con overlay e artwork persistiti. Tap artwork ha aperto il beat corretto.
- Pressione mantenuta fino allo stop reale: file riproducibile di 59.9983s. Pointer cancel verificato su video di circa 2s; nessuna foto aggiuntiva.
- Swipe Home apre il creatore; lo stesso gesto sul carosello Stories non lo apre. Fotocamera negata produce Retry e galleria, senza media sostitutivo.
- Pressione lunga Close friends apre la gestione reale e mantiene il draft senza pubblicare. Pubblicazione Close friends con testo e beat a 7s persistita con scadenza esattamente a 24h; avatar apre direttamente l'autore, sheet mostra le due destinazioni.
- 320/375/430/834/1280 CSS px senza overflow di pagina. Screenshot controllati per preview, registrazione, editor, waveform, pubblicazione e fallback.
- 23 test automatici superati: limiti, preset, segmento, gesti, autorizzazione stories e composizioni, membership corrente, scadenza, visualizzazioni e cancellazione. Ultima compilazione preview riuscita.
- Quattro stories QA identificate dai testi QA02 sono state soft-deleted tramite l'operazione autorizzata; nessuna story preesistente o membership reale è stata cancellata.

## Problemi trovati e corretti
Dimensioni opzionali artwork, importazione del contenitore, stato dichiarato troppo tardi, microfono della propria cattura erroneamente considerato occupato, strumenti con pulsanti di pubblicazione ancora visibili, Escape che chiudeva anche il viewer, assenza di Play dopo pausa/autoplay negato e differenza di proporzioni editor/viewer. Corretti e ricontrollati nei flussi descritti. Alcuni primi script hanno fallito per il selettore account o per catture troppo brevi; i controlli finali brevi e di navigazione sono stati ripetuti con successo.

## Limiti non verificati
Nessun test fisico iPhone/Safari/Android/PWA, tastiera reale, front/rear hardware, qualità audio o misura della sincronizzazione audiovisiva. Pinch/rotazione sono implementati, ma non collaudati con due dita fisiche. Non ripetuti browser cross-account per i nuovi media: isolamento composizioni e accesso corrente verificati con fixture database; pubblicazione e rilettura browser con autore. Non eseguiti stress su file massimi, quota, sessione scaduta o risposta di successo persa. Draft non pubblicati restano in memoria e si perdono al refresh. Il player beat locale scarica/decodifica l'audio autorizzato; non viene promessa compatibilità codec universale o ascolto verificato. Le stories QA cancellate conservano le righe soft-delete e i file privati fino alla pulizia esistente.
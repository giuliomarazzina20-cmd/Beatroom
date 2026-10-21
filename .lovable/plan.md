# Modifica n. 2 — Registrazioni multiple e fine sessione

Solo pianificazione: nessuna modifica all’app prima della conferma. Questa proposta rimane separata dalla modifica n. 1, da unire al prompt finale quando richiesto.

## Cosa cambierà

1. **Registrazioni indipendenti nella stessa chiamata.** Ogni avvio crea un segmento numerato; fermarlo conserva il file senza fermare musica, microfono o chiamata. Le registrazioni precedenti non vengono sovrascritte. Restano consenso, mix reale delle voci e del beat e compatibilità Safari. Piccoli avvisi indicano avvio e conservazione temporanea.
2. **Disponibilità progressiva.** Ogni segmento ha durata, stato di preparazione, ascolto, nome modificabile e selezione. Diventa ascoltabile appena pronto, senza aspettare gli altri. Un solo ascolto alla volta; eventuali errori restano visibili sul segmento interessato.
3. **Riepilogo compatto.** Mostrare durata totale e tutti i partecipanti, compresi quelli usciti prima. Eliminare le righe Beat e Turns. Consentire di valutare ogni altro freestyler con foto, username e 1–5 stelle, senza valutare se stessi o il bot di prova.
4. **Valutazione dei beat realmente ascoltati.** Sommare il tempo effettivo di riproduzione di ogni beat, anche se viene ripreso più volte. Mostrare una sola voce con copertina originale, titolo, producer e stelle solo quando supera 60 secondi; esattamente 60 non basta. Pause, caricamenti e intervalli saltati con la barra non contano. Nascondere la sezione quando nessun beat è idoneo.
5. **Uscita senza registrazioni.** Dopo riepilogo e valutazioni, mostrare soltanto il pulsante nero Back Home: ritorno diretto, senza domanda di salvataggio o conferme.
6. **Salvataggio selettivo.** Con registrazioni presenti, usare righe compatte in ordine cronologico. Save salva soltanto quelle selezionate, con i nomi assegnati e le impostazioni di visibilità già esistenti. Nessun salvataggio vuoto. Attendere preparazione e salvataggio verificato prima di tornare Home. Se un file fallisce, conservare tutto e riprovare solo quanto manca, senza duplicare i successi.
7. **Scarto e navigazione.** Don't Save apre “Are you sure you want to discard your recordings?” con Cancel e “Yes, Don’t Save”. La conferma scarta e torna direttamente Home. Tutti i comandi rispondono al primo tocco, con protezione dalle doppie operazioni e senza ulteriori schermate.

## Integrazione tecnica nell’architettura attuale

- `screens-room.tsx` conserva oggi un solo risultato in `pendingRec`, sostituito allo stop successivo; `Summary` in `store.tsx` trasporta una sola `rec`. Sostituire questa struttura con segmenti dotati di ID stabile, numero, stato, risultato e metadati. Mantenere i segmenti e le operazioni in corso in uno stato condiviso che sopravvive al passaggio dalla chiamata al riepilogo.
- Riutilizzare `startRecording` e il mix in `recorder.ts`. Separare lo stop del solo registratore dalla chiusura delle sorgenti della chiamata; rendere stop/finalizzazione idempotenti. In fase di fine chiamata interrompere subito le risorse live, lasciando terminare la finalizzazione dei file senza bloccare l’intera schermata.
- Preparare ciascun file quando viene fermato, conservando il Blob e un URL locale per l’anteprima; revocare gli URL quando non servono più. Evitare conversioni pesanti o caricamenti automatici non richiesti. Conservare l’eventuale video già supportato: ogni segmento resta un file indipendente con audio reale, non si elimina una funzione esistente.
- Tracciare durata per beat e storico partecipanti separatamente da beat corrente e griglia visibile. Misurare con un orologio monotono e gli eventi del player, senza contare buffering, pause o seek come tempo ascoltato. Congelare i dati al termine della partecipazione dell’utente.
- Adattare `EndScreen` con valutazioni indicizzate per username e ID beat. L’attuale `recordRatings` rimuove tutte le valutazioni locali dello stesso sessionId: aggiornare la chiave a sessione + destinatario per non sovrascrivere valutazioni multiple. Registrare le valutazioni una sola volta e non moltiplicare il conteggio utilizzi per ogni segmento.
- Riutilizzare `uploadRecording` e `addSession`: entrambi supportano già percorsi/ID stabili e upsert. Ogni segmento selezionato diventa un freestyle distinto; ricordare separatamente upload e salvataggio riusciti per poter riprendere un fallimento parziale. Non introdurre nuove tabelle per conservare segmenti ancora temporanei.
- Nel riepilogo attuale il ritorno Home usa un ritardo esplicito di 800 ms e due azioni separate (`reset` e `goTab`), anche se `goTab` svuota già le schermate precedenti. Rimuovere il ritardo e usare un solo ritorno Home con un blocco sincrono contro i doppi tocchi. Preservare la pulizia già gestita da camera, microfono e connessioni; correggere soltanto listener, tracce del registratore o callback residue, senza chiudere il contesto audio condiviso. Verificare nel browser gli altri possibili motivi di lentezza: il codice da solo non dimostra la causa di ogni blocco segnalato.

## Limiti da considerare

- “Quante volte necessario” non significa memoria infinita: file audio/video lunghi possono esaurire le risorse di un telefono. Scaricare i dati finalizzati dalla memoria quando possibile e segnalare eventuali limiti senza perdere silenziosamente segmenti precedenti.
- Oggi i file non salvati vivono in memoria: chiudere o ricaricare l’app può perderli. La conservazione durante chiamata e riepilogo è inclusa; un recupero dopo chiusura richiederebbe una gestione locale dedicata, con limiti di spazio e garanzie diverse su Safari.
- Un file vuoto o non generato dal dispositivo non può essere ricostruito: il retry recupera solo dati effettivamente disponibili. Le prove con Simon non verificano la voce remota reale.
- Dopo un salvataggio parzialmente riuscito, indicare chiaramente quali segmenti sono già salvati. La conferma di scarto elimina i segmenti ancora temporanei, non quelli già presenti nel profilo.
- Il modello salvato espone un solo beat per freestyle. Conservare la compatibilità con il campo esistente usando un riferimento rappresentativo del segmento; lo storico completo resta disponibile per le valutazioni del riepilogo. Estendere i dettagli delle registrazioni salvate a più beat sarebbe una modifica aggiuntiva.

## Verifica prevista dopo approvazione

- Test per tre segmenti distinti, numerazione, nessuna sovrascrittura e risultati pronti indipendentemente.
- Test della soglia: 60 secondi escluso, oltre 60 incluso, intervalli ripetuti sommati e pause/seek esclusi.
- Test per tutti i partecipanti, esclusione di sé e bot, valutazioni multiple senza sovrascritture.
- Test di save vuoto, errore parziale e retry senza duplicati, scarto annullato/confermato e navigazione unica.
- Prova del flusso completo su telefono e desktop; registrazione reale con due account e controllo dell’audio salvato, seguita da verifica su iPhone/Safari. Non dichiarare la voce remota verificata tramite il solo bot.

Nessuna modifica al codice o alle altre parti di Beatroom prima della conferma.
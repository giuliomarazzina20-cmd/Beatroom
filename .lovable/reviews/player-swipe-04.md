# Modifica 04 — Swipe del player beat

## File modificati
- `src/components/beatroom/screens-player.tsx`: gesto solo nella fascia superiore non interattiva, pannello che segue il dito, soglia Stories di 110px o gesto veloce intenzionale (>45px, >0.65px/ms), ritorno animato e minimizzazione con l’attuale navigazione. Nessun nuovo audio. Esclusi mouse, tocchi secondari, zoom, controlli e pannello già scrolled. Pointer cancel, perdita capture, blur/visibility e timer di uscita gestiti.
- `roadmap.md`: risultati e limite hardware.

## Verifiche effettivamente eseguite
Chromium autenticato, beat reale JAZZ TYPE BEAT, layout 402×725, 390×844 e desktop 1280×1800:
- Swipe verso il basso: player minimizzato, mini-player riaperto; stesso elemento audio e URL, clock avanzato di 0.92–1.28s durante il gesto, nessun evento pause/play/loadstart/emptied/seeking durante la minimizzazione.
- Volume mantenuto a 0.4; seek a 15s operativo, stessa posizione di scorrimento Home.
- Tre ulteriori cicli apertura/minimizzazione senza eventi di riavvio audio.
- Beat in pausa: minimizzazione conserva pausa e timestamp (differenza <0.1s).
- Trascinamento breve 25px, orizzontale 100×12px e cancellazione di trascinamento 140px: player resta aperto e transform azzerato.
- Chiusura esistente operativa. Nessun errore JavaScript. Screenshot player mobile e pannello in movimento desktop ispezionati.
- Quindici test esistenti audio/Stories superati; compilazione preview riuscita. Prima prova fermata da selettore Pause ambiguo, ripetuta correttamente senza modifiche al comportamento.

## Ambito e limiti
Nessun cambiamento a layout, motore audio, catalogo, Stories, messaggi, code o chiamate. Non verificati telefoni reali iOS/Android/PWA, ascolto fisico, interruzioni OS o fluidità hardware; emulazione Chromium non equivale a Safari/telefono reale. Nessun file caricato o messaggio inviato.
# Modifica 03 — Foto nei messaggi

## File modificati
- `src/components/beatroom/dm-media.tsx`: proporzioni originali, viewer esistente basato su Dialog, freccia, trascinamento verticale, esclusione multitouch/zoom, Indietro/Escape e ripristino focus senza scorrimento.
- `src/styles.css`: margini sicuri, gesto compatibile con pinch nativo, ritorno animato e movimento ridotto.
- `roadmap.md`: verifiche e limite hardware.

## Verifiche eseguite
- Chromium autenticato: una foto già ricevuta, originale 4284×5712, miniatura 240×320 e viewer 351×468. Freccia, Escape e browser Indietro chiudono solo la foto; stessa posizione della conversazione; nessun errore JavaScript.
- Nove combinazioni: verticale 200×700, orizzontale 900×200, quadrata 400×400 su 320×740, 390×844, 1280×1800. Foto di prova sostituite esclusivamente nelle risposte immagini del browser; nessuna modifica ai dati o invio. Immagini intere e proporzionate, freccia ≥44×44; trascinamento breve ritorna, orizzontale non chiude, cancellazione ripristina, trascinamento verso il basso chiude.
- Multitouch Chromium: due dita non causano chiusura. Screenshot verticale mobile, orizzontale mobile e quadrato desktop ispezionati.
- Dodici test esistenti DM/Stories superati. Le prime prove hanno rilevato invalidazione della pagina e spostamento del focus alla chiusura: corretti e ripetuti con successo. Corretto anche un errore di controllo tipi relativo al flag della navigazione.

## Limiti e ambito
Non verificati telefoni fisici, Safari iOS, Android/PWA, zoom nativo effettivo e spostamento dell’immagine ingrandita. Conservato il pinch del browser, senza introdurre un nuovo motore zoom. Nessun cambiamento a invio/ricezione, notifiche, accesso ai file, Stories, dati o beat player.
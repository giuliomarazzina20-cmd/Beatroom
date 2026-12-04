# Freels — correzioni, didascalie e statistiche (4 dicembre)
- [x] Miniatura leggera per ogni Freel (copertina, o primo fotogramma dell'intervallo scelto) che arriva con la card; le prime due subito, il video la sostituisce solo a fotogramma pronto; recupero automatico per i Freels già pubblicati quando li apre l'autore.
- [x] Profilo: Freels in tre colonne verticali con la stessa miniatura; tap apre il player su quel Freel.
- [x] Didascalia facoltativa "Aggiungi una didascalia…" con hashtag scritti nel testo, in Review solo e a fine chiamata; mostrata nel player su due righe.
- [x] Player: niente avatar/username/tag all'apertura; didascalia, beat centrato con titolo scorrevole, barra sottile in basso.
- [x] Parole random salvate con la registrazione e riproposte ai tempi del video, fisse sulla linea del duet; le nuove registrazioni non disegnano più i nomi nel video.
- [x] Tap sul duet (0–40 / 40–60 / 60–100%), tag @username, profilo e ritorno sullo stesso fotogramma in pausa.
- [x] Statistiche solo per l'autore, sul Freel nel player: visualizzazioni, persone, swipe, cuori, commenti aperti, invii ai Buddy; le azioni dell'autore non contano, cuori e invii contati solo se reali.
- [x] Provato a 390×844 con il tuo account sul duet reale "Recording 1": miniatura recuperata e salvata, card Home, tre zone di tap, tag, profilo di @giuliets_17 e ritorno in pausa sullo stesso punto, swipe verticale senza tag, statistiche, griglia profilo 117×207. Didascalia lunga e parole simulate solo nella risposta del browser, senza modificare dati. Salvataggio reale di un video solo privato con didascalia, hashtag, miniatura e parole scritti nel database; poi eliminato. Regole del server provate con una visualizzazione di prova poi rimossa. 329 test superati.
- [ ] Da provare con un secondo account o un telefono: conteggi reali da un altro utente nel player, parole registrate in una chiamata vera a due, nuova registrazione di chiamata senza nomi nel video, swipe dal bordo su iPhone, didascalia a fine chiamata.

# Freels — vetrina Home e player verticale
- [x] Home "Freels per te" (max 10, una card intera + metà della successiva a 320/390/430 px), anteprima scelta dall'autore (immagine o loop muto di 10 s), player a schermo intero con paging uno alla volta, like, commenti con pannello che solleva il video, invio nei messaggi, icona Home.
- [x] Provato con il tuo account a 390×844 con touch reali: 4ª card in loop → 4° Freel dall'inizio → 5° → commenti aperti/scorsi/chiusi → 6° → like (rimesso com'era) → invio aperto/chiuso → Home con Stories e senza audio; 10ª card resta in Home, ulteriore swipe apre l'11°. Scelta anteprima in Review: loop muto di 10 s, salvataggio privato reale con inizio 2 s scritto nel database, freestyle di prova eliminato. Poiché non esistono Freels pubblici, la lista è stata simulata nel browser con i tuoi freestyle privati e video di prova, senza modificare dati.
- [ ] Invio reale a un Buddy e apertura dal messaggio, più di un account, audio/gesti su iPhone e Android fisici, tastiera sopra il campo commento — richiedono un Freel pubblico reale, un secondo account o un telefono.

# Sicurezza — connessioni private (1 dicembre)
- [x] Proteggere solo list_profile_relations e followed_by_mutuals: entrambe SECURITY INVOKER, liste complete personali, nessuna relazione privata fra terzi, conteggi invariati.
- [x] Cinque test superati, inclusi SQL installato, quattro identità isolate, tre modalità, paginazione e permessi anon/autenticato. Browser con account reale: 25 Following completi, conteggi altrui invariati, richieste dirette alle tre liste e mutual altrui vuote, apertura lista personale → profilo altrui → avviso privato; zero errori pagina e compilazione OK. Condivisione post/storie e letture del grafo controllate nel codice, nessun messaggio o record esistente modificato. Aggiornati soltanto i due problemi selezionati.

# Gesti — mini-player e ritorno
- [x] Mini-player: swipe verso sinistra passa al beat successivo con la coda esistente, senza aprire il player o toccare chiamate/registrazioni.
- [x] Ritorno confermato: swipe dal bordo sinistro verso destra richiama il ritorno/chiusura esistente, comprese conferme e blocchi durante salvataggi; scroll, slider e gesti dedicati restano indipendenti. Pannelli condivisi, chat in portal, Review, storie e schermate nello stack usano i propri controlli; le sezioni principali hanno una cronologia temporanea.
- [x] Chromium autenticato, touch CDP a 402×725 e 1280×1800: beat reale MISS ME → TIMBALAND con riproduzione effettiva; tap apre il player, ritorno mantiene sorgente/tempo e zero eventi audio; Buddies → chooser → Home, libreria → Home, Live → Home, swipe brevi/inversi/verticali/annullati, conferma di scarto durante cattura locale + annullamento, Stop → Review → sessione con take conservato e conferma uscita. Nessun upload; 73 test e compilazione OK, schermate controllate. Non eseguiti flussi remoti, ogni singolo pannello, salvataggio in corso o dispositivi fisici.
- [ ] Gesti e conflitti con navigazione nativa su iPhone/Android/PWA fisici — richiedono dispositivi reali.

# Solo — stessa orientazione in registrazione, Review e file
- [x] Specchiatura congelata per take; Review e Save/Save all/Post usano la stessa orientazione, inclusa nell’identità del file, senza modificare file esistenti, chiamate o storie.
- [x] Browser autenticato a 402×725 e 1280×1800: frontale 720×1280 e posteriore 1280×720 sintetiche, Recording/Review coerenti, due Save privati reali e lettura dei pixel dai file salvati. Rimossi solo i due file/record di prova; 73 test passati e compilazione OK. Dispositivi fisici non verificati; Post e Save all condividono il percorso verificato ma non sono stati eseguiti nel browser.

# Home — pulizia e accesso Live
- [x] Intestazione con "Beatroom" centrato e tasto Live rosso a sinistra; rimossi riquadro "Live now" e sezione generi; schermata Live con stato vuoto e "Start a live" che apre la scelta Buddy/Random. Provato da account reale a 402×725 e 1280×1800.
- [x] Scelta utente: Demo Room tolta dalla schermata Live, che mostra solo live vere o lo stato vuoto. Verificato a 402×725 e 1280×1800.

# Navigazione — scelta Beat Room e Beat Library
- [x] Tasto centrale: titolo "Choose how to start your Beat Room", Buddy/Random selezionabili, un solo Continue disabilitato finché non si sceglie. Secondo tasto: Beat Library (consigliati + generi esistenti). Provato da account reale a 390×844 e 1280×1800: libreria, Continue disabilitato/abilitato, flussi Buddy e Random, Record aperto dal flusso centrale.
- [x] Scelta utente aggiornata: schede Buddy/Random/Solo che aprono subito la schermata successiva, senza Continue; Solo apre la sezione Record esistente. Provato a 402×725 e 1280×1800.

# Fotocamere senza specchio — opzione A
- [x] Anteprime storie, solo freestyle e chiamate nella stessa orientazione naturale dei file; nessun ribaltamento nella registrazione delle chiamate. Storie già non specchiate: cattura originale mantenuta; nessun file esistente modificato.
- [x] Test browser autenticato `.lovable/tests/camera-orientation.py`: pattern LEFT rosso / RIGHT ciano in anteprime, JPEG realmente scattato, video solo registrato e video composto della chiamata Simon; Review anche desktop. Nessun upload, 35 test esistenti passati, compilazione OK, nessun errore pagina nella prova finale.
- [ ] Fotocamere fisiche iPhone/Android e video storie su dispositivo — richiedono dispositivi reali; nessuna garanzia hardware dedotta dalle fotocamere sintetiche.

# Storie — durata, audio e chiusura
- [x] Timer foto condiviso a 17 secondi; audio attivato dal tocco di apertura e Mute conservato nel viewer; chiusura verso il basso senza restringimento brusco. Storia reale GOTHAM: beat automatico di 17 secondi, barra +29.5% in 5 secondi, mute/unmute, pausa, drag breve/downward close e Home verificati a 402×725 e apertura/chiusura a 1280×1800; 23 test e compilazione passati, zero errori nella prova finale.
- [ ] Ascolto e autoplay su iPhone/Android/PWA fisici — richiedono dispositivi reali; verificata la riproduzione Web Audio in Chromium, non l'ascolto su telefono.

# Selected security findings — November 26
- [x] Protect play/use counters: service-only daily authorized access events; verified participation trigger once per room/beat; old client calls revoked/removed. Twelve tests passed, authenticated playback across three layouts passed; three repeated signed accesses produced one event. Existing totals/notifications retained. Both selected findings marked fixed.
- [ ] Restrict push destinations — awaiting confirmation before limiting supported external providers.
- [x] Owner-only relationship/mutual lists — superseded by the selected security fixes of December 1; verification tracked above.

# Modifica 04 — Minimize beat player
- [x] Add upper-area downward drag to expanded solo player only; reuse Stories distance threshold, intentional velocity fallback and existing pop; exclude inputs/buttons, scrolled/zoomed state, mouse and secondary touch; cancellation/blur cleanup and reduced-motion return.
- [x] Authenticated Chromium at 402×725, 390×844, 1280×1800: real beat continued with same audio element/source, zero pause/play/load events, volume 0.4 and retained Home scroll; paused timestamp unchanged, seek and three repeated cycles, short/horizontal/cancelled drags and existing close passed. Fifteen regression tests and preview compilation passed; report .lovable/reviews/player-swipe-04.md.
- [ ] Physical iOS/Android/PWA gestures and audible continuity — require physical phones; browser playback continuity measured, not listened to.

# Modifica 03 — Chat photos
- [x] Preserve intrinsic photo proportions in chat and full-screen; safe-area 44px back arrow and downward dismissal; native pinch retained, multi-touch/zoomed gestures excluded.
- [x] Authenticated real received photo: exact 3:4 thumbnail/viewer, arrow/Escape/browser back and unchanged conversation scroll. Response-only portrait/landscape/square images at 320/390/1280: contain, short/horizontal/cancelled/downward touch drags and multi-touch exclusion passed; no uploads or new messages. Twelve existing tests passed; details in .lovable/reviews/chat-photos-03.md.
- [ ] Physical iOS/Android/PWA pinch zoom, zoomed panning and device-back checks — require physical devices; Chromium multi-touch suppression is not hardware zoom verification.

# Modifica 02 — Story creation
- [x] Real camera capture via existing layer, guarded Home swipe, hold/release video and interruption cleanup; Chromium synthetic devices verified short capture and actual 59.9983s automatic stop.
- [x] Shared normalized 9:16 text/artwork canvas, eight presets, drag/pinch/rotation editing and persistent private story composition; photo/video overlays and settings read back after reload.
- [x] Existing beat library search, real decoded waveform/segment preview, local media-clock playback and viewer navigation; real segments at 10s/3s/7s saved, artwork opens beat and author avatar opens author.
- [x] Audience actions, embedded existing Close friends management, upload retry with retained edits; authenticated normal and Close friends publication passed, 23 regression/privacy tests passed, preview build OK. Four QA stories soft-deleted only; report in .lovable/reviews/stories-create-02.md.
- [ ] Physical iOS/Android/PWA camera/keyboard/audio quality and measured audiovisual synchronization — require physical devices; no hardware compatibility or listening guarantee.

# Modifica 01 — Home Stories row
- [x] Inspect PDF reference and existing wrappers; fix inline ring geometry and scroll-edge cropping in the existing tray only.
- [x] Signed-in Home at 320/375/430/834/1280: concentric 74px rings/64px photos, visible badge and no page overflow; visual screenshots checked. Response-only fixtures with 1/2/15 items cover viewed/unviewed/fallback and horizontal scrolling. Existing Add and own-viewer taps passed; 9 story tests and preview build passed. Physical devices not tested; details in .lovable/reviews/stories-home-01.md.

# Prompt 35 — Integrated QA
- [x] Audit current implementation; 208 regression tests passed, 3 database fixtures explicitly skipped.
- [x] Check installed privacy/idempotency/time-credit contracts and authenticated desktop/mobile/tablet navigation; detailed scope in .lovable/reviews/prompt-35-verification.md.
- [x] Fix last-sender unread exclusion and stale account refreshes; rerun tests and preview compilation.
- [x] Authorized A/B/C: idempotent DM/recipient UI readback, outsider denial; private photo story publication/access, unique views, author deletion/retry and revocation; private Saved/Close friends isolation. Three local audio/video/speaker takes retain Review playback; no saved/published takes.
- [ ] Physical iOS/Android/PWA and listening/sync checks — require physical devices.

# Prompt 34 — Story viewer
- [x] Integrate authorized profile rings and an ID-stable photo/video viewer with foreground playback and private persistent views.
- [x] Add owner-only paginated viewers and idempotent deletion; reuse exact-media authorization and server expiry, immediate/background recheck and 10s active polling.
- [x] Verify real persisted photo/video playback, pause/audio, confirmed selective deletion and existing photo preservation; 12 tests/installed A-B-C SQL identities, preview compilation OK. Full evidence and limits in .lovable/reviews/prompt-34-verification.md.
- [ ] Physical iPhone/Android/PWA and true three-account/cross-device playback/revocation checks — require real devices and dedicated test sessions; SQL identities and author browser only were exercised.

# Prompt 32 — Close friends
- [x] Add an owner-private, persistent, paginated Close friends list with desired-state per-member writes and account-safe refresh.
- [x] Prepare story records, server-authoritative lifetime and current-membership authorization; protected exact-media access without public buckets or reusable signed URLs. No publisher or viewer.
- [x] Verify isolated SQL identities and installed predicates, idempotency/independent edits/time boundaries, authenticated desktop/mobile list refresh and failed-write Retry; report in .lovable/reviews/prompt-32-verification.md. True three-account media delivery, physical devices, large-file runtime stress and cross-device concurrency not executed; no existing block model, no publisher/viewer in scope.

# Audio file security
- [x] Restrict only freestyle-audio and beat-audio reads to owner or matching published author-owned media; both selected findings marked fixed. Ten tests passed; signed-in Storage API allowed 49 authorized/public files and denied 15 foreign private recordings, published audio playback advanced, all 64 existing linked media author paths matched. No ratings or other permissions changed. Previously issued signed URLs remain valid until their original expiry.

# Prompt 28 — private chat photos and videos
- [x] Existing inbox/DM RPCs/realtime/ordered-ID merge and shared playback pause convention retained; separate private dm-media (200 MB), sender-owned prepare operations, bounded MIME/signature/metadata validation, service-only atomic finalize, 5-minute participant-RLS URLs. One file/send with caption, native picker, decoded local preview, photo dialog, explicit video controls, lazy signing and renewal, byte progress, retry/upload reuse, atomic cancellation and sender-scoped next-action orphan cleanup (pending >24h/cancelled). Account changes remove DM screens/cache/drafts. No conversion, recompression, extra notifications or E2EE added.
- [x] SUPERATE: 193 automated tests; latest preview build OK. Linux Chromium desktop 1280×1800 / mobile emulation 390×844, three newly registered test accounts only: text received/readback; JPEG opened by recipient; H.264/AAC MP4 3s played (time 0.52s), seek and refresh readback; outsider messages/signing denied; double-click one photo; post-upload finalization failure Retry with exactly one binary upload; same-ID confirmed recovery; spoofed JPEG rejected; remove preview retains text; cancel yields zero late messages; service-only finalization denied to client; unrelated-conversation/unuploaded operation rejected; URL renewed and confirmed file survives cleanup. Screenshots inspected; retry run no page errors. Test messages/files/profiles/auth accounts removed.
- [x] FALLITE then resolved: empty recipient chat initially missed first-message creation; now observes conversation events plus bounded active-view reconnect polling. Initial build mismatches corrected. First screenshot captured during dependency reload; repeated signed-in flows rendered normally. No remaining observed test failure.
- [ ] NON ESEGUITE: physical Android/Safari iOS/PWA gallery, HEVC/MOV/WebM/GIF/WebP/PNG variants, EXIF/rotation fixture checks, actual listening, fully expired signed URL rejection, large/quota/session-expiry/network stress, lost-success network response, chat/account switch during live upload, high-volume pagination: require devices or further dedicated stress fixtures. HEIC/unsupported device codecs fail explicitly; no conversion. Browser decodes previews; server verifies signatures/dimensions/container/tracks, not full pixel/frame decode. A file changed beyond valid headers is not guaranteed server-decodable. Incomplete binary uploads restart, unsent files cannot survive refresh. Orphan cleanup is next sender attachment action, not a scheduled job; interrupted users who never return can leave private files. Signed URLs remain usable until expiration, not instantly revocable.

# Beat message notifications
- [x] Notify recipients of new private messages and authors of post likes/comments through existing in-app/Web Push delivery, titled Beat message; preserve preferences and prevent self/retry duplicates.
- [x] Verified insert triggers with rolled-back message/like/comment/self/retry cases (no real notifications sent), six automated tests, build OK, authenticated chat and selected-post deep links in Chromium.
- [ ] Physical phone push delivery requires publishing updated push destinations and an enabled phone subscription; not tested on a physical device.

# Prompt 20 — call device indicators
- [x] Replace normal off text with shared light device/red-slash icons; retain names, bot identity, connection/permission messages and existing controls. All main/grid/PiP video paths include passive status.
- [x] Add microphone status metadata to existing room signals for join/rejoin and mute changes; no audio capture/routing/recording changes.
- [x] SUPERATE: 167 regression tests, preview build OK; authenticated Chromium fake mic/camera Simon call: camera-only, microphone-only, both off, each re-enable, English accessible labels; mobile 390×844 and desktop 1280×1800 screenshots, names and passive icons without overlap. No page errors. No recordings/uploads made.
- [x] FALLITE: initial QA navigation/ambiguous Random selector corrected and complete UI run repeated successfully. Separate two-peer hook harness failed dependency loading then timed out waiting for a connected peer; it does not establish remote synchronization success.
- [ ] NON ESEGUITE: real two-account remote indicator toggles/rejoin and physical iPhone/Android calls; remote Simon both-off only is verified, not real remote updates. Existing audio/capture/save logic unchanged.

# Prompt 19 — beat selection and retained takes
- [x] Removed destructive inactive-audio session reset: audio resources dispose without deleting finalized drafts; accepted exits/account changes still reset. Ordinary direct Record Another loss was not reproduced before the fix; verified hazardous non-solo overlay return no longer erases media. Record Another/Retake clear stack atomically rather than potentially revealing historical screens. Retake target remains scoped even on changed beat. Captured metadata/gains/arrays copied; Review owns its beat buffer and rejects canceled late decodes; beat loads validate source version and latest request.
- [x] Compact separate ≥44px Play/Select with checkmark and Selected label, immediate close/no auto-start, stale preview invalidation. Next-take Ready emphasizes Choose next beat and Review session count, keeps preferences behind Recording settings, collapsed on return. Existing initial setup and English styling preserved.
- [x] SUPERATE: 167 tests/21 files, preview build OK. Authenticated Linux Chromium fake mic/camera: three real captured blobs on three published beats, stable same session ID and originals, audio/headphones + video/headphones + audio/speakers; each decoded voice nonzero RMS 0.10–0.14 and corresponding beat RMS 0.18–0.33, Review playback scheduled independently. First voice-volume edit retained without changing second; cancel fourth picker, injected Start failure, inactive-audio overlay return all preserve original blobs. Start/Stop/Record Another double clicks yielded exactly three takes. Save all pipeline input validation received all three original selected media/source/mode snapshots, with validation-only save callback (NO upload or persistence claimed). Mobile 390×844 and desktop 1280×1800 screenshots inspected; no page errors or QA uploads created.
- [x] FALLITE: initial script case-sensitive button selectors, settings toggle assumptions, React transition timing and function-return instrumentation errors; corrected and final complete run passed. No final test or observed app failure.
- [ ] NON ESEGUITE: physical iPhone/Safari/Android/PWA, real voice/speaker listening and measured audiovisual sync require devices. This turn does not repeat full-length auto-end, permission-denied/finalization-failure, Save all persistence/Post/cross-account or export parity checks; prior regression/historical evidence is not a new end-to-end pass. Unsaved takes remain memory-only and lost on refresh; original capture alignment remains estimated.

# Prompt 18 — integrated Record QA
- [x] Capture audit: spontaneous recorder stop/context suspension previously left Recording active; mute/end/error now stop immediately, freeze the clock boundary and finalize through the existing one-shot path. Count-in-only media rejected. No unsafe Resume. Camera-denied instructions and audio-only fallback added. Cleared pending render jobs cannot repopulate a new session cache.
- [x] SUPERATE: authenticated Linux Chromium 147, synthetic microphone/camera, desktop 1280×1800 and mobile emulation 390×844. Actual 126.084s published beat auto-finalized to 02:06, released mic/camera and played in Review; count-in Stop rejected; suspension and unexpected recorder stop preserved playable partial takes plus previous takes. Three independent audio/video takes on two beats, names/selection, bulk private Save and protection of one unselected take verified. First long-run save readback saw only one row; repeat short run verified both selected rows saved and the keep/discard prompt, so no unproven queue change made.
- [x] SUPERATE: 48kHz controlled impulse exports at 0/+2/+5/−3/+200/−200ms differ by exactly 0/+96/+240/−144/+9600/−9600 samples. Private audio/video library readback after fresh browser open: MP3 3.7355s at 0.997s, VP8+Opus WebM 4.020s at 0.972s, readyState 4; one video and one audio stream independently inspected. Offline Save retained take/name; deliberately aborted post-upload record write showed retryable error, retry saved, Post cancellation remained private, confirmed Post reused prepared media and played. QA rows and files deleted through existing UI; zero QA18 rows remain.
- [x] SUPERATE: mobile-emulated Producer WAV 11,120,652 bytes, source 126.084s, metadata 126s, player 126.084s at 1.000s; aborted first beat insert, retained title/file, successful retry with stable receipt. Request counter included signed-URL POST, so it is not proof of exact binary upload count. QA beat deleted and prior Freestyler mode restored.
- [x] Measurements: 4s video prepare 5.7s, persist 0.7s; 3.7s MP3 prepare 2.7s, persist 0.7s in bulk run. Separate 3.37s MP3 render 18ms / encode 796ms / validation 24ms, retained-file retry record 205ms and Post update 136ms. Producer duration read 26ms, successful retry verification 50ms / record 231ms. Environment-specific observations, not comparable speedup claims or estimates.
- [x] Regression: 164 tests / 21 files passed; latest preview build OK. FALLITE: ambiguous browser selectors and initial queue observation, corrected selectors/repeated checks; deliberately injected offline/record errors recovered; no final page errors observed. Meaningful content routes retain unique metadata. Unrelated app functions not rewritten.
- [ ] NON ESEGUITE — physical iPhone/Safari/Android/PWA, real voice/headphone/speaker listening, actual lock-screen/phone-call interruptions, hardware MP4 orientation and measured video drift: requires devices. On each device record a complete ≥2-minute beat with and without headphones, listen/seek in Review and saved library, background/lock/unlock during capture, and compare video/audio at beginning/end.
- [ ] NON ESEGUITE — fresh second-account access test this turn, real collaborative posts, lost-success HTTP response, expired auth, quota/timeout stress, exhaustive repeated resource/leak and trim/seek stress: needs dedicated test accounts/participants or additional instrumented runs. Prompt 17 evidence remains historical, not a new Prompt 18 pass. Unsaved takes remain memory-only; capture start/AV alignment is estimated and calibration unapplied. No universal mobile compatibility or recovery-after-refresh guarantee.

# Prompt 17 — published freestyle visibility
- [x] Home and author Posts share persistent authenticated, public-only paginated reads and stable-ID deduplication; author/avatar, participant metadata, actual media type and duration retained. Existing separate take rows remain separate; there is no grouped session-post model.
- [x] Save/Save all stay private for new takes; preserve existing public visibility. Call recap now separates private Save from confirmed Post. Writes read/reconcile before retry and after uncertain responses, invalidate post queries only after matching persisted readback; storage read policy now matches owner/public row access and rejects foreign author paths. No existing content visibility changed.
- [x] SUPERATE: authenticated Linux Chromium on localhost, synthetic mic/camera, author @stesweet using only newly recorded QA media; two freshly registered QA visitors. Private row and file denied to visitor, Post cancellation private, double confirmation one row/same upload, Home and author Posts after refresh, audio 6.008s at 1.13s and video 4.84s at 1.15s, single VP8 video + Opus audio track, final audio RMS 0.1745; expired/broken-source renewal, visitor update/delete denied, View post retains solo Review. QA posts/files and test profiles removed.
- [x] SUPERATE: 159 tests / 21 files and preview build; automated stable IDs, source distinctions, private Save/public preservation, uncertain-write reconciliation and failed-confirmation rejection. FALLITE during QA: first save confirmation timeout and ambiguous/missing browser selectors; audio/video/profiles repeated successfully. Real call recap execution did not complete.
- [ ] NON ESEGUITE: physical iPhone/Android, hardware MP4 path/listening/sync, real two/three-person recording/publication, call recap Post end-to-end, real six-hour URL expiry (forced bad source tested), concurrent cross-device writes and pagination mutation stress. These need devices/participants or dedicated stress runs; no session grouping or universal device guarantee.

# Prompt 16 — export and upload optimization
- [x] Shared immutable source/edit/output identity; same-version in-flight reuse and latest-version cache; real worker sample/video timestamp phase progress and indeterminate render/upload/finalization. Per-stage console measurements (decode, render, encoding/video, validation, upload+verification, record); sequential Save all retained.
- [x] Video skips unused MP3 encoding/decoding; exact shared mix and video trim, original capture audio discarded; capability-gated H.264/AAC MP4 or VP8/Opus WebM. Encoded head/tail frames and audio samples decode, one audio track and duration checked. No server converter added or claimed; keyframe-copy path deliberately remains off for precise arbitrary trims.
- [x] Producer file/user-scoped receipt and stable beat ID; authorized storage size check, uncertain insert reconciliation, retry without reupload, retained file/form and indeterminate finalization. Existing 200 MB/permissions/beat metadata unchanged.
- [x] SUPERATE: 155 tests / 20 files and clean preview build; Linux Chromium 147 mobile 402×725 fake-mic/camera private audio Save → Post preparation → refresh/library playback at 1.46s; video Save → confirmed Post → refresh playback at 1.44s, one render and zero second upload (second record update 101ms). Test records removed.
- [x] SUPERATE: same synthetic 50s source, arbitrary 1.125–49.125s trim (48s), fixed voice/beat gains/+5ms, Linux Chromium 147 1280×1800, local media/no network throttling. Before: render 295ms + MP3 encode 4420ms + video 2119ms (6835ms excluding validation); new full video prepare 1796ms incl render and encoded head/tail checks. Structural saving: eliminate unused MP3 stage; single-run ~74% difference is environment-specific, not a device guarantee. Same output WebM 5,192,104 bytes; independent MP3 1,152,576 bytes, decoded 48.024s (24ms padding), RMS 0.1316. New standalone audio run 234ms render/3674ms encode: variability, no claimed algorithmic speedup.
- [x] SUPERATE: producer 50s MP3 / 1,201,581 bytes; deliberately aborted first record request, retry yielded exactly one upload and one valid beat record, preserved 50s duration; test data removed. Phase screenshot/readback checked.
- [x] FALLITE during QA: selectors were ambiguous/missing; corrected and repeated successfully. No final failing automated test or observed media-flow error.
- [ ] NON ESEGUITE: physical iPhone/Safari/Android listening, identifiable audiovisual sync at both ends, hardware MP4 path, external-file player and concurrent memory/timeout stress — require physical devices or additional instrumented media checks. Alignment remains estimated, calibration unused. New full auto-end capture not repeated; existing duration tests retained. Encoder dependency load, file read/decode and upload/verification were not all independently baseline-measured; no invented timing/ETA. Unsaved takes remain memory-only.

# Prompt 12 — audio modes and voice timing
## Prompt 14 — Review session
- [x] Existing keyboard-safe Review session: per-ID names, selection, real trim duration, individual and whole-session confirmed local-only discard.
- [x] Shared name validation for existing Review/Save/Post; persisted title/key/visibility restored; metadata-only rename reuses saved storage path, no repeated upload. Selected named edit snapshots prepared without simulated Save all.
- [x] 141 tests / 18 files and latest build pass. Authenticated Chromium synthetic mic: three takes, stable names/IDs after middle removal, selection, isolated timing, cancel/discard, last removal to Home; mobile 390/320 and desktop 1280 screenshots. Real private Save/reopen/rename resave and local discard preserving library; title readback after reload passed; four QA rows/files removed. Portal-over-hidden-stack bug and duplicate-upload rename failure corrected and repeated. Library playback attempt timed out (not verified), no confirmed public Post, mixed video, physical iPhone/Android/keyboard or listening test. Unsaved takes remain memory-only.

- [x] Freeze headphone mode and edits per take; remove speaker Voice timing/isolated labels, force digital beat/manual timing off in playback/render, request acoustic capture without AEC/noise suppression/AGC, disable speaker monitoring; remove arbitrary automatic voice normalization and capture leveling, retain mild headphone high-pass and shared mix headroom/limiter.
- [x] Integer ±200 ms with 2 ms buttons, odd manual entry and invalid-field retention; voice-only crossfaded updates preserve beat/video/common origin. Mode/preroll-aware export cache and non-destructive take edits; scoped accessible slider names.
- [x] 129 regression tests and latest preview build pass. Authenticated Chromium 402×725 with fake mic/camera: Yes audio capture/Stop/Review and Post file preparation; rapid +5→+7, −3, ±200, invalid-empty restore/Reset while same beat source/end remained; No video capture, monitor gain 0, single Review source/Volume, muted video, Volume zero and subsequent full-volume video preparation. 48 kHz OfflineAudioContext original-impulse tests measure exact +200/−200/+2/+5/−3 ms differences, fixed beat, silent speaker Volume 0 and no digital beat. Real short WebM Save private → reload → Profile/Saved → playback at 1.030s/2.620s, readyState 4; test row/file removed. No final failed checks/page errors; initial QA selector and floating-point assertion issues corrected. Earlier first Post wait timed out but passed on subsequent repeated runs. No confirmed public Post created, no full-duration capture repeated this turn (duration regression tests retained).
- [x] Automatic capture/video alignment remains estimated from MediaRecorder start/preroll (fallback file end); stored calibration is unapplied and input latency unmeasured. Acoustic speaker capture completeness depends on actual device processing/output/placement; no physical quality guarantee. Video WebM composition and private save verified, hardware H.264/AAC path and public Post confirmation not repeated.
- [ ] Physical headphones/speaker listening and iPhone/Android checks — requires real devices.

# Prompt 11 — Recording presentation
- [x] Remove Recording bar counters/badges and four dots, enlarge dedicated front-mirrored preview, place title then BPM/@producer once, retain count-in/word cadence/waveform/meter and sticky Stop/Retake/Mix. Capture engine, Review and exports unchanged; Ready has no existing camera preview/rear switch to modify.
- [x] 117 tests and preview build pass. Signed-in Chromium with fake mic/camera at 320×640 and 1280×1800: count-in, disabled words/count-in, 25% enlarged text and extreme title/username wrapping, Stop reachability, front preview scale -1 with unmirrored title, Mix/resize retaining identical stream and one capture start, 46s REC beyond old limit, manual video Stop → playable Review, full 126.084s audio auto-end → 126.100s playable take, released mic/camera, discard cleanup; no page errors. Latest spacing adjustment rechecked with short captures; no uploads created. Initial transform-property diagnostic was inconclusive; CSS scale assertion passed.
- [ ] Physical iPhone/Android, rear-camera device, real voice listening/sync, exported-file orientation and fresh Save/Post — not executed; requires devices/additional media QA. No final failed checks or new recording blockers observed.

# Prompt 10 — full duration and Ready
- [x] Remove length preference from new capture; exact decoded duration and waveform span, simplified Yes/No, start hint.
- [x] Hide ineffective tap calibration without deleting stored estimates; leave old takes unchanged.
- [x] 117 automated tests and preview build pass; authenticated mobile Chromium with synthetic mic/camera captures the actual 126.084-second beat in audio and video, auto-finalizes once, releases devices, seeks/plays at 103 seconds, and exports 126.119-second MP3 / 126.093-second WebM with non-silent final audio. Early Stop without count-in yields a valid 7.4-second take and single Volume control. Legacy 16-bar setting neutralized after reload; start clear of bottom nav at 390×844. No test uploads or user data changes.
- [ ] Physical iPhone/Android, enlarged-text/smallest-display checks, voice listening and simultaneous end/Stop stress — need device/remaining QA; this turn did not repeat Save/Post upload tests.

# Solo camera and full beat
- [x] Optional real camera capture, synchronized Review and edited video Save/Post using existing library.
- [x] Full decoded beat duration and early Stop; Prompt 10 subsequently removed shorter length choices for all new takes.
- [x] 110 tests and build pass; authenticated mobile Chromium captured full 126-second beat with camera, auto-finalized, saved mixed video, reloaded Profile → Saved and replayed 126.1-second video; short early-stop save/replay also passed. Synthetic camera/mic only; MP4 path, Post and physical listening not verified. Test recordings removed.
- [ ] Physical iPhone/Android recording — requires real devices.

# Beat Room roadmap

## Solo Recording — unified musical timeline (Prompt 02)
- [x] Schedule beat and optional four-click count-in from one shared AudioContext timeline; engine.session exposes BPM/bars/count-in/start/duration/end and unknown capture start. Ready schedules once after preparation; bounded bars, beat indicators, floor-based REC elapsed and stable words follow the shared clock. Effect replay does not cancel a valid scheduled take; real exit does.
- [x] 31 automated tests pass: four scheduled clicks/first higher/downbeat, no-click start, 120 BPM/8 bars = 16 seconds, 8/16/32-bar bounds, four-bar word changes, stalled-frame recovery, cancellation, failure rollback, suspended-context rejection, retained calibration/unknown capture timing and existing meter/Mix rules. Authenticated Chromium with published 90 BPM beat: instrumented real Web Audio scheduling, two count-in Retakes and discard, disabled count-in, 1.7-second graphical stall, Mix adjustment, meter presence, manual Stop/Ready and automatic 8-bar end pass; no page errors and latest build OK. Screenshots inspected. Browser mic was synthetic; no real listening or recorded-file claim.
- [ ] Physical listening, voice synchronization and iPhone checks — requires real devices; solo file capture is still deferred by the existing phased implementation.

## Solo Recording — real microphone meter (Prompt 01)
- [x] Add Input/24 segments/RMS dBFS/2-second Clip using only the existing microphone analyser, with explicit unavailable state and screen-scoped 30 Hz DOM updates; peak threshold 0.98 (~−0.18 dBFS), no new audio connections or capture.
- [x] 19 automated tests pass; latest build OK. Authenticated Chromium with controlled synthetic mic: −29 dBFS/12 segments, silence −60/0 while published beat plays, Clip retained then cleared after two seconds, unavailable track state, Mix/Retake/Stop/discard and repeated entry verified. One shared context, one microphone request, two existing analysers retained. Screen rAF cancellation checked in code; screenshots readable at 320/402/1280px. No outstanding failed checks.
- [ ] Physical voice/headphone/iPhone verification — requires real devices.

## Producer mobile beat uploads
- [x] Extend the existing publication screen to mobile with native file selection/replacement, retained 200 MB limit and normalized MP3/WAV MIME; Producer Home exposes publication for existing beat owners too.
- [x] Preserve shared storage/permissions and desktop publication; progress, synchronous duplicate guard and retained-data retry. Existing private bucket server limit confirmed at 209715200 bytes; database metadata checks and permissions unchanged.
- [x] Authenticated Chromium touch at 390px: native file-chooser invocation/replacement, MP3 generic MIME and WAV empty MIME, network-error retry with retained fields, duplicate clicks yielding one insert, publication/reload/Profile/playback verified for both formats. Test rows/files removed. Desktop 1280px form verified; 17 regression tests pass, latest build OK.
- [ ] Physical Safari iPhone, Chrome Android and installed PWA (including iCloud/on-device providers) — requires real devices; not verified by desktop Chromium emulation.

## Solo Record — step 2A/4
- [x] Recording focus layout, published beat metadata, shared-clock counters and four-bar Italian word prompts.
- [x] Discard/retake, stop with retained timing/word state and Review destination placeholder; independent headphone mix controls. No audio file is claimed or created in this phase.
- [x] Authenticated Chromium at 390px/1280px: count-in, real published beat playback, counters, Mix, retake/cancel/discard, manual Stop and automatic end verified; waveform, advanced capture and full Review remain deferred. Physical Safari/headphone validation remains device-dependent (see step 1).

## Solo Record — step 1/4
- [x] Shared solo audio engine/state, Ready screen and minimal Recording placeholder only; Recording and Review remain deferred to later steps.
- [x] Authenticated Chromium verified 26 Saved/35 published beats, 8/16/32-bar durations, preferences/calibration persistence, denied-permission retry, live synthetic mic meter (-26 dBFS), first-tap Start, one context and closed context/ended tracks on exit; mobile/desktop layouts and 23 regression tests passed.
- [ ] Physical microphone, headphones and Safari timing validation — requires real devices; calibration is approximate, not automatic hardware latency detection.

## Individual freestyle downloads
- [x] Export complete saved mixes individually from recording lists and player, retaining originals and authorized access.
- [x] Verified real AAC download from list/player (decoded audio identical to source), MP3 fallback, retry after network failure, sanitized names and 390px layout; automated regression tests retained.
- [ ] Physical iOS/Android native sharing — requires a real mobile device; prepared-file sharing is implemented.

## Multiple recordings and Session End (approved change no. 2)
- [x] Independent chronological recording drafts with progressive finalization and retained real audio.
- [x] Historical participants and effective playback tracking; individual ratings and strict >60-second beat eligibility.
- [x] Compact end screen, exclusive previews, custom names, selective verified saving and partial retry.
- [x] Authenticated browser: two real local recordings, uninterrupted beat on stop, exclusive playback, private selective save, reload/profile readback/play and deletion of test data; immediate no-recording Home, active REC finalization, >60-second real playback eligibility, empty-save prevention and discard confirmed on mobile/desktop.
- [x] Automated independent-finalization, strict duration, participant/rating keys and partial retry tests; MediaRecorder finalization idempotent and call cleanup retained.
- [ ] Real remote voice and iPhone/Safari validation — requires real devices and a participating friend.

## Call beat list
- [x] Explore uses the full published catalog without preview limits; Saved filters that same catalog using the profile’s personal saved IDs.
- [x] Authenticated Simon call verified all 35 currently published beats in Explore and all 26 personal Saved beats exactly matching Profile; helper tests cover 1,000 catalog entries and saved IDs beyond the previous eight-beat cutoff.
- [x] Direct Library/Queue top-left toggle with destination icon; redundant Library/Picture in Picture options removed, section scroll positions retained.
- [x] Authenticated Simon call at 402×725: 24 first-tap transitions, destination icons, unchanged queue, Saved filter and restored scroll; same audio advances with zero pause/reload events. Physical iOS PWA verification requires the user’s device.
- [x] Reuse Saved Beats toggle at the left of each call beat title; remove redundant artwork/actions icon, retain queue removal and drag handle.
- [x] Measure overflowing titles and animate slowly with pauses, clipped to their space and respecting reduced motion.
- [x] Signed-in Simon call at 390px and desktop: Save/Saved sync without playback change, real swipe, two-row drag reorder, queue X, overflowing-title animation and reduced motion verified; original save state restored. Existing save persistence reused; physical iPhone/two-device call check remains device-dependent.

## Simon test call
- [x] Add an isolated auto-answering Simon bot to Random, reusing call controls and recording/save flow.
- [x] Authenticated browser verification: automatic entry, microphone controls, beat pause/resume, real local recording, discard and Home; no bot invites or social actions. Existing recording upload/save reused; Simon cannot verify a real friend's media or network connection.

## Active call refinement
- [x] Improve single-tap reliability, stable controls/video, lightweight glass and 56/72/56px main targets without redesigning the call.
- [x] Authenticated Chromium touch QA: mic 10 taps, video 10 taps with fake camera, logo 12 toggles plus double tap, secondary controls 10 toggles, outside dismissal, scroll/pause/next and stable video stream. Duplicate-action guard unit tests cover recording, invites, next and requests.
- [x] Video-first layout, uploaded monochrome vinyl, discreet PiP camera switch and three persistent controls.
- [x] Tap-to-reveal timer/actions (4s), compact glass beat panel, fixed controls, Explore/Saved list, queue and contextual actions.
- [x] Existing session handlers retained; 13 tests pass; browser UI checks at 390/393/430/1280px verify panel, pause, queue, swap and auto-hide.
- [ ] Physical two/three-phone call, camera flip and background PiP check — requires users' devices; browser check used a visual-only call and synthetic video backdrop, not a real remote connection.

## Three targeted improvements
- [x] Real camera flip without restarting calls or microphone; helper tests pass, physical front/rear call check needs user’s phone.
- [x] Interactive Followers/Following/Buddies on both profile types using the existing graph; signed-in list/profile/back flows verified.
- [x] Edit Profile iOS-safe fields and keyboard layout; signed-in editing/save verified at 390px, physical iPhone keyboard check remains.

## Profile mode switching
- [x] Keep the profile open during repeated Freestyler/Producer switches, with a subtle transition; verified 8 consecutive switches on mobile and desktop with the signed-in profile.

- [x] Prototipo base (brief 1)
- [x] Brief 2: icone PWA/favicon/startup, niente status bar finta, safe area, splash unica ~1s
- [x] Brief 2: viola secondario, notifiche, Live ora + lista live + live con chat/attesa
- [x] Brief 2: Buddy (online/offline, invitati = partecipanti, attesa, Inizia ora), Random, layout 2-6
- [x] Brief 2: turni in battute, anello, pausa beat, pannello beat, conferma uscita, riepilogo reale
- [x] Brief 2: permessi mic/cam, avviso cuffie
- [x] Brief 2: più beat, profili producer/freestyler, profilo personale + modifica, follower/seguiti, tab salvati/download, player sessione
- [x] Brief 2: Registra con setup, Cerca con tab Beat e classifiche, QR + condividi link

## Major update (real accounts) — phases
- [x] Phase 1: app in English, real accounts (email + Google), onboarding with role, circular avatar picker, real profiles + role badge, real follow/Followers/Following, Buddy = mutual follow, real users in search
- [ ] Phase 2 (done): Producer mode (nav, home, analytics), mode switch for "both", publish beat (metadata only), beat detail
- [ ] Phase 3 (done): beat ratings in database, in-app notifications (bell, badge, deep links), push-ready structure

## Next update (brief "NEXT UPDATE") — 3 steps
- [x] Step 1: forgot/reset password, Sign out in Profile → Account, beat comments (+ notification), producer link on beat page, mode switch only top-left of Profile, real producer Activity
- [x] Step 2: real-time room presence + real 1-to-1 video (video only, mic later)
- [x] Step 3: iPhone room review (beat sheet, chat, tiles), full signed-in tests, final report

## Brief "DESKTOP POLISH + REAL ACCOUNT + REAL BEAT AUDIO"
- [x] Step A: real beat audio upload (WAV/MP3, storage, playback, real duration, edit/delete beat, error handling)
- [x] Step B: real account everywhere (Record needs sign-in, Record/Profile/Posts/Saved from account)
- [x] Step C (layouts part): desktop layouts (Record, Search, Profile, Posts, Saved, Publish) + full QA + final report

## Notification tests tweaks
- [x] 3 test buttons in Profile → gear → Notifications (real Web Push, no fake local notify)
- [x] Delay: Test 1 = 8s, Test 3 = 8s, Test 2 = exactly 15s after Test 1 is sent
- [x] All notification text in English; Test 1 body uses lowercase "weste"
- [x] Verified in-app timings (temp account, cleaned up): Test 1 sent at +8.04s, Test 2 at +23.04s (= +15.00s after Test 1)

## Improvement Phase 1
- [x] Step 1: Producer→Freestyler switch prompt
- [x] Step 2: real session recording (needs 2-phone test)
- [x] Step 3: public/private + Watch Lives (Buddy only; needs real-device test)
- [x] Step 4: up to 3 people (mesh), late joiners, rejoin, host gives turns; solo Record saves real audio
- [x] Step 5: call screen redesign
- [ ] Real phone delivery check (needs user's iPhone)

## Phase 2 (profile, genres, audio, lock screen) — one step per message
- [x] Step 1: expanded genres (multi-genre beats, up to 3) + Activity removed from producer profiles
- [x] Step 2: profile header/stats/tabs redesign
- [x] Step 3: beat loudness (desktop/Android chain; iPhone native)
- [x] Step 4: lock-screen artwork/metadata (Media Session)
- [x] Step 5: next/previous queue (in-app + lock screen)

## Solo Record Prompt 03
- [x] Real voice-only capture, single finalization, Review status
- [ ] Real voice/headphones and iPhone check (needs user device)

## Solo Record Prompt 04
- [x] Real Review: voice+beat on one clock, play/pause/seek/end, Retake/Discard, mic released
- [ ] Real voice/headphones and iPhone Safari check (needs user device)

## Solo Record Prompt 06
- [x] Review edits (trim, voice timing, voice/beat volume) shared by playback and offline MP3 export
- [x] Save (private library row) / Post (confirm sheet, public) with version reuse, retry, no duplicates
- [ ] Waveform in Review (never built in earlier steps)
- [ ] Real iPhone/Android check (needs user device)

## Prompt 13 — Multi-take solo session (done)
- [x] Session state: sessionId, ordered takes, openTakeId, retakeId in solo-record-state.tsx
- [x] Stop/beat-end → one take added once → solo-session hub (Take ready / N takes / Review take / Record another / Finish session)
- [x] Record another → Ready in same session, beat kept, picker cancel safe, settings re-snapshotted per take
- [x] Review take by id; Back to session keeps takes+edits; edits scoped per take
- [x] Finish session → list (Take N, beat, real duration, audio/video, saved state); no auto-save
- [x] Retake scoped: old take kept until replacement ready; failed/cancelled retake preserves it
- [x] Exit with unsaved takes → confirm (Ready X, session X, Review Back to Home)
- [x] insertTake tests (append/replace/failed-retake/missing-target)
- [x] Browser end-to-end: 2 takes, Review, retake (replace, no duplicate), finish, exit confirm (Chromium, fake mic)
- [ ] Real iPhone/Android check (needs user device)

## Prompt 15 — Reliable Save all (done)
- [x] Shared save path (solo-save.ts): Review Save/Post and session Save all use the same prepare→upload→library pipeline
- [x] Frozen snapshots per take; one cached render/upload per version; name-only change reuses the file
- [x] Sequential queue, per-take Pending/Saving/Saved/Failed, auth errors suspend the rest, Retry failed only retries failures
- [x] Real progress panel: current take name, "N of M saved", phase label, indeterminate bar (no fake percent, no premature 100%)
- [x] After full success: toast + Home; unselected unsaved takes ask keep/discard first; video takes never saved as audio-only
- [x] 9 new tests (snapshot freeze, speaker zeroing, key reuse, order/concurrency, failure isolation, auth abort, video message, retry identity)
- [ ] Real iPhone/Android check (needs user device)

## Prompt 21 — struttura profilo (fatto)
- [x] Header profilo visitato: avatar+nome, 3 contatori (Followers/Following/Buddies), bio max 3 righe, riga tempo freestyle, niente generi/Sessions/Posts count
- [x] Sezioni per ruolo reale: freestyler=solo post, producer=solo beat, both=selettore unico Freestyler/Producer con icone
- [x] Profilo proprio: rimossi Sessions/generi, bio 3 righe, riga "X min freestyle", mantenuti Edit/Saved/Downloads/impostazioni
- [x] Edit profile: anteprima bio a 3 righe, testo completo conservato
- [x] Verifiche: 167 test, build OK, browser mobile+desktop (proprio, freestyler, both); NON ESEGUITE: dispositivi reali, bio emoji/lunghe su device

## Prompt 22 — relazioni sociali (fatto)
- [x] Vincolo DB anti self-follow (CHECK follower_id<>following_id), verificato con insert respinto 23514
- [x] Lock anti doppio-tap/concorrenza su follow/unfollow; rollback ottimistico esistente mantenuto
- [x] Pulsante profilo: Follow/Follow back/Following/Buddy con menu Unfollow+Cancel
- [x] Riga "Followed by @a, @b and N others" (intersezione following visitatore ∩ followers proprietario), apre lista mutual
- [x] Liste Followers/Following/Buddies paginate lato server (30/pagina, count esatto, Load more, Retry, empty states)
- [x] Verifiche: 167 test, typecheck, build OK; browser: ciclo unfollow/re-follow senza duplicati (119→119), lista @mola "· 7" corretta
- NON ESEGUITE: dispositivi reali, liste >30 con Load more (nessun account ha abbastanza relazioni), sessione scaduta

## Prompt 24 — griglia post profilo + feed verticale (fatto)
- [x] Ricerca beat spostata da Search a Beat Library; 2 test e verifica autenticata mobile/desktop: maiuscole/minuscole, risultati vuoti, ripristino categorie e ricerca utenti.
- [x] PostGrid 3 colonne (celle quadrate, cover beat, icona audio/video, durata, aria-label, skeleton, Retry, "No posts yet", Load more)
- [x] PostFeedScreen: feed verticale del solo profilo, apertura posizionata sul post selezionato via ID (pagine extra finché non trovato), banner se eliminato
- [x] Una sola riproduzione: solo il post attivo monta il player; attivare un altro post mette in pausa il player globale; niente autoplay
- [x] useSessionMedia estratto e condiviso tra SessionPlayer e feed (stessa rilettura riga, URL firmato, sonda durata WebM)
- [x] SessionPlayer rifattorizzato sul motore condiviso, layout invariato
- [x] Verifiche: 179 test, typecheck, build OK; browser autenticato mobile+desktop (griglia, apertura per ID anche su ultima cella, play, switch attivo, back, nessun errore pagina)

## Beat Library — redesign e ricerche recenti
- [x] Ricerca a tre stati (chiusa / recenti / risultati), cronologia per account (10 termini), X e Cancel
- [x] Banner "Promote your beat here" + pannello con email, copia e mailto
- [x] Griglia "Browse by genre" dal catalogo reale, poi "Recommended for you"
- [x] Verifica autenticata telefono + schermo grande (ricerca, recenti dopo riapertura, pannello promo + copia, genere e ritorno alla stessa posizione); non provati: app email reale e tastiera su telefono vero

## Beat Library — beat recenti, ricerca tollerante, hashtag
- [x] "Recent searches" = beat selezionati (max 25 per account, per ID, in cima se riaperti o riprodotti)
- [x] Ricerca per titolo, producer e hashtag con ordine: titolo esatto, hashtag esatto, approssimati; errori di battitura tollerati
- [x] Campo "Hashtags" (chip rimovibili) in pubblicazione e modifica beat; chip viola nei risultati
- [x] Verifica autenticata telefono + schermo grande: hashtag aggiunti da "Edit beat" a due beat reali e poi tolti; non eseguita la pubblicazione di nuovi beat

## Solo Freestyle — schermata di registrazione e altoparlante
- [x] Schermata unica senza scorrimento: intestazione, anteprima 9:16 ritagliata al centro, REC + timer e parola sopra l'anteprima, riga beat, forma d'onda, Retake/Stop/Mix
- [x] Review e video salvato con lo stesso ritaglio verticale 9:16, senza specchio
- [x] Altoparlante: voce registrata a parte con riduzione dell'eco, una sola copia del beat originale in Review ed export, Beat e Voice indipendenti, Voice timing in entrambe le modalità
- [x] Ready: "How are you listening?" Headphones / Phone speaker, avviso "Headphones give you a cleaner recording"
- [x] Verifiche: test automatici, prova con fotocamera finta su 375x667 e 1280x1800 (layout, Mix, Retake, Review, export 9:16)
- [ ] Prova su iPhone/Android reali: allineamento voce/beat/video, eco residua dall'altoparlante, ascolto dell'export (serve il dispositivo dell'utente)
- [x] Mockup ricevuto: intestazione, etichetta REC rossa, parola più grande, etichetta BPM, forma d'onda senza riquadro né numeri, pulsanti più grandi; verificato su 390x844, 375x667 e 1280x1800
- [x] Larghezza del riquadro fotocamera: confermato 9:16, uguale al video salvato


## Fotocamera Solo e pulsante di promozione
- [x] "Promote your beat here" visibile agli account con ruolo producer (prima era legato alla modalità Producer, dove la libreria non esiste)
- [x] Fotocamera Solo: richiesta senza vincoli che ritagliano, zoom minimo, bande nere se il formato è molto diverso, stesso inquadramento in Review e nel video salvato
- [x] Specchio solo sull'elemento video della fotocamera frontale in registrazione; video salvato non specchiato
- [ ] Prova su iPhone (Safari) e Android (Chrome) reali: serve il dispositivo dell'utente

## Riproduzione casuale per genere
- [x] Tasto "Shuffle play" in cima a ogni genere; i beat successivi restano in quel genere, ciascuno una volta per giro (verificato con Drill)

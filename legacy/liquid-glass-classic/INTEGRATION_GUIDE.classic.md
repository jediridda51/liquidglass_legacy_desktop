# Integration Guide: iPhone Mediathek

## Ziel
Diese Komponente ist mobile-first, router-agnostisch und vollständig tokenbasiert aufgebaut.

## 1. Dateien übernehmen
- `components/IPhoneLibrary/*`
- `types.ts` und Datenquelle (`data.ts` als Beispiel)

## 2. Verwendung
```tsx
import { IPhoneLibrary } from './components/IPhoneLibrary';
import { projects } from './data';

export default function MobilePortfolio() {
  return (
    <IPhoneLibrary
      projects={projects}
      onOpenProject={(project) => {
        // z.B. custom analytics
        console.log(project.id);
      }}
      onNavigateSection={(section) => {
        // router hook, state management oder analytics
        console.log(section);
      }}
    />
  );
}
```

## 3. Routing anschließen
Default-Hrefs sind bereits gesetzt:
- Projekte: `/projects/:id`
- Bereiche: `/portfolio`, `/about`, `/contact`

Optional kannst du die URL-Erzeugung überschreiben:
```tsx
<IPhoneLibrary
  projects={projects}
  buildProjectHref={(project) => `/work/${project.id}`}
  buildSectionHref={(section) => `/${section}`}
/>
```

## 4. Token Overrides
Alle visuellen Werte kommen aus `iphone-library.tokens.css`.
Du kannst Variablen inline oder über Theme-Klassen überschreiben.

```tsx
<IPhoneLibrary
  projects={projects}
  tokenOverrides={{
    '--iphone-lib-color-fab-bg': 'rgb(0 141 255 / 0.95)',
    '--iphone-lib-text-title-size': '2.1rem'
  }}
/>
```

## 5. About-Content überschreiben
Die `/about`-Ansicht rendert standardmäßig eine iOS-Notiz.
Optional kannst du den Inhalt vollständig übergeben:

```tsx
import { IPhoneLibrary } from './components/IPhoneLibrary';
import { projects } from './data';
import { defaultAboutContent } from './about-data';

<IPhoneLibrary
  projects={projects}
  aboutContent={{
    ...defaultAboutContent,
    noteTitle: 'Warum Marken mit mir arbeiten',
    ctaLabel: 'Jetzt anfragen'
  }}
/>
```

## 6. Device Frame (nur Demo)
Für lokale Präsentation:
```tsx
<IPhoneLibrary projects={projects} showDeviceFrame />
```

In der realen Seite normalerweise `showDeviceFrame={false}` nutzen.

## 7. Wichtige Architekturentscheidung
- Mobile zeigt absichtlich **alle** Projekte unabhängig von `location`.
- Desktop-Aufteilung nach `location` bleibt im Parent/Seitenlayout außerhalb dieser Komponente.

## 8. Kontaktformular Security (Serverless)
Die API `/api/send-mail` nutzt einen unsichtbaren 2-Step-Flow (Challenge + Retry) ohne CAPTCHA/3rd-Party.
Erforderliche Environment-Variablen:
- `CONTACT_HMAC_SECRET`
- `CONTACT_ALLOWED_ORIGINS` (kommagetrennt, z. B. `https://deine-domain.de,http://localhost:5173`)
- optional: `CONTACT_CHALLENGE_TTL_MS`, `CONTACT_RATE_LIMIT_WINDOW_MS`, `CONTACT_RATE_LIMIT_MAX`, `CONTACT_BODY_MAX_BYTES`

## 9. iOS Liquid-Glass Diagnose (optional)
Der Renderer-Modus kann per URL gesteuert werden:
- `?glassMode=auto` (Default, mobil `mobile-preserve`, desktop `classic`)
- `?glassMode=classic` (ursprünglicher Pipeline-Pfad)
- `?glassMode=mobile-preserve` (mobile-optimierter Preserve-Pfad)

Für Mobile-Debugging kannst du temporär per URL-Parameter einzelne Teile des Effekts deaktivieren:

- `?glassDebug=no-svg` -> SVG-Displacement aus, Backdrop bleibt
- `?glassDebug=no-backdrop` -> Backdrop aus, SVG-Displacement bleibt
- `?glassDebug=flat` -> beides aus

Beispiele:
- `/portfolio?glassMode=mobile-preserve`
- `/portfolio?glassMode=classic`
- `/portfolio?glassDebug=no-svg`
- `/projects/3?glassDebug=no-backdrop`
- `/about?glassMode=mobile-preserve&glassDebug=flat`

Standard ohne Parameter bleibt im Auto-Modus.

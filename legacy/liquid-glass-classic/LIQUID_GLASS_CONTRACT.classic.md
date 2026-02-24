# Liquid Glass Contract

Goal: keep the liquid glass look stable and reusable without accidental drift.

## Locked parts

- CSS class contract in `IPhoneLibrary.module.css`:
  - `liquidGlass`
  - `glassFilter`
  - `glassOverlay`
  - `glassSpecular`
- Layer order inside every liquid surface:
  1. `glassFilter`
  2. `glassOverlay`
  3. `glassSpecular`
- Lens material filter token path in `IPhoneLibrary.tsx`:
  - `--iphone-lib-lens-filter`
  - SVG displacement filter wiring
- Renderer paths in `IPhoneLibrary.tsx`:
  - `classic` (original pipeline)
  - `mobile-preserve` (mobile fallback preserving visual character)
- Material/motion token names in `iphone-library.tokens.css` and readers in `iphone-library.utils.ts`

## Reuse

Use `LiquidGlassLayers` from `components/IPhoneLibrary/LiquidGlass.tsx` and combine it with a container that has the `liquidGlass` class.

For icon-anchored fluid menus, use `LiquidMorphMenuSheet` from `components/IPhoneLibrary/LiquidMorphMenuSheet.tsx`.
It encapsulates the "grow from trigger / flow back into trigger" animation used by the filter menu.

Example pattern:

```tsx
<button className={`${styles.someSurface} ${styles.liquidGlass}`}>
  <LiquidGlassLayers />
  <span>Content</span>
</button>
```

## Change policy

- If visual output must change, update:
  - `LiquidGlass.tsx`
  - tests touching `liquid-glass-*` test ids
  - tests for `data-glass-render-mode` / `data-glass-debug-mode`
  - this contract file
- If no visual change is intended, do not alter the 3-layer stack or class names above.

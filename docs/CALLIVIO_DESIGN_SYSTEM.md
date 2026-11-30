# CALLIVIO AI — Design System (PROMPT 03/60)

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Operator: **100Solutionz Lab**
> Status: implemented in the existing application shell. This milestone changed theme tokens, the default theme, the sidebar brand area, the mobile menu brand area, and navigation grouping. It did not add routes, business data, migrations, or new dependencies.

## 1. Brand identity

- **Product name:** CALLIVIO AI
- **Tagline:** Every Call. Every Opportunity.
- **Parent company:** 100Solutionz Lab, shown only as a quiet footer note ("Powered by 100Solutionz Lab").
- **Personality:** premium, intelligent, trustworthy, modern, professional, approachable, enterprise-ready.
- **Treatment:** a text-based temporary lockup, deliberately replaceable. The mark is a blue rounded square with `C`; the wordmark is Geist Sans with `AI` in teal. No robot imagery, gradients, neon, or illustrations were introduced.

Implementation: `apps/admin/src/components/brand/callivio-brand.tsx` (`CallivioBrandMark`, `PoweredByNote`). It is rendered in the desktop sidebar header (`src/components/navigation/navigation-sidebar.tsx`) and the mobile menu sheet (`src/components/navigation/mobile-menu-sheet.tsx`). The workspace/business name remains in the existing `WorkspaceSwitcher` below the brand, so customer identity is not replaced.

No final logo asset exists in the repository. Existing legacy assets (`public/lobbystack-logo.svg`, `public/logo-icon.svg`, `public/favicon.svg`) were **not** reused because they carry the previous brand. The lockup can later be swapped for an approved asset without touching layout.

## 2. Color palette and tokens

All tokens live in `apps/admin/app/theme.css` under `:root`; Tailwind v4 aliases are declared in `@theme inline`. Components consume semantic classes (`bg-primary`, `text-muted-foreground`, `border-border`, `bg-sidebar`, etc.) — no per-component hex values were introduced.

| Token | Light value | Use |
|---|---|---|
| `--background` | `#f8fafc` | Application/canvas background |
| `--foreground` | `#0f172a` | Primary text |
| `--card` | `#ffffff` | Surfaces, tables, popovers |
| `--table-header` | `#f8fafc` | Table header rows |
| `--primary` | `#2563eb` | Primary actions, active nav, focus ring |
| `--primary-hover` | `#1d4ed8` | Primary hover |
| `--primary-soft` | `#eff6ff` | Quiet primary tints, sidebar active background |
| `--primary-foreground` | `#ffffff` | Text on primary |
| `--secondary` | `#f0fdfa` | Secondary soft surface |
| `--secondary-foreground` | `#0f766e` | Text on secondary |
| `--muted` | `#f1f5f9` | Muted fills |
| `--muted-foreground` | `#64748b` | Secondary/muted text |
| `--accent` | `#f0fdfa` | Hover/soft accent |
| `--accent-foreground` | `#0f766e` | Accent text |
| `--brand-accent` | `#0d9488` | Teal accent (wordmark `AI`) |
| `--brand-accent-soft` | `#f0fdfa` | Soft teal surface |
| `--border` / `--input` | `#e2e8f0` | Soft neutral borders |
| `--ring` | `#2563eb` | Focus ring |
| `--destructive` | `#dc2626` | Error actions |
| `--status-success-foreground` | `#16a34a` | Success text |
| `--status-warning-foreground` | `#d97706` | Warning text |
| `--status-danger-foreground` | `#dc2626` | Error text |
| `--status-info-foreground` | `#2563eb` | Informational text |
| `--sidebar` | `#ffffff` | Clean white sidebar |
| `--sidebar-foreground` | `#0f172a` | Sidebar text |
| `--sidebar-accent` | `#eff6ff` | Sidebar hover/active |
| `--sidebar-border` | `#e2e8f0` | Sidebar separators |

Status tokens remain background/foreground pairs; the foreground values carry the specified status colors and the backgrounds are soft tints for contrast. Chart tokens are a restrained blue/teal/indigo sequence. Radius (`--radius: 0.6rem`) and the existing shadow scale were left unchanged; `surfaceClassName` still produces a single bordered white card with no added shadow, so the result is minimal-shadow rather than oversized rounded cards.

Dark mode still exists. Its tokens were adjusted so the primary and accent remain readable (`--primary: #60a5fa`, `--primary-soft: #172554`, `--brand-accent: #2dd4bf`). `base-providers.tsx` now uses `defaultTheme="light"` while `enableSystem` and the theme toggle remain, so the CALLIVIO default is premium light without removing dark mode.

## 3. Typography

Geist Sans is retained (`@fontsource-variable/geist`, `--font-sans`). The existing role utilities define the scale and were reused rather than duplicated:

| Role | Utility | Definition |
|---|---|---|
| Page heading | `type-page-title` | `type-heading-xs`, xl/2xl, medium weight |
| Section heading | `type-section-title` | `type-heading-xxs`, lg/xl |
| Card heading | `type-card-title` | base size, medium weight |
| Body | `type-body` | sm, normal |
| Secondary text | `type-body-muted` | sm, muted foreground |
| Labels | `type-label` | xs, medium |
| Table text | `type-table-head`, `type-body` | sm |
| Helper text | `type-caption` | xs |
| Buttons | `type-button`, `type-button-sm` | sm/xs, 550 weight |
| Navigation labels | sidebar menu button | inherits `type-body`/`type-label` |

Body weight remains 450 with `0.015em` tracking; headings stay medium, so dashboard headings are not oversized. No new font family or icon family was introduced; icons remain Lucide-based animated wrappers in `src/components/ui/*`.

## 4. Spacing, layout and responsive rules

- The existing 4px spacing utility scale and `--spacing` variable remain authoritative; no one-off spacing overrides were added.
- `Main` continues to provide `max-w-7xl`, responsive padding (`px-4 md:px-6`), and `py` spacing; content hierarchy stays inside existing page headers.
- Sidebar width remains 16rem; the icon rail remains available via `collapsible="icon"` and the `Cmd/Ctrl+B` shortcut.
- Breakpoints are the framework defaults already used by the app: `md` (768px) switches between mobile tab bar/menu sheet and the desktop sidebar; `@container/content` handles container queries inside the content pane.
- Mobile: `MobileNavigation` provides the bottom tab bar + full-screen menu sheet; horizontal overflow is already prevented by `overflow-x-hidden` in the shell and content pane. The new brand row sits above the workspace switcher inside the sheet.

## 5. Application shell

Existing shell components were reused, not replaced:

| Area | Component | Change in this milestone |
|---|---|---|
| Sidebar | `src/components/navigation/navigation-sidebar.tsx` | Added `CallivioBrandMark` header row and `PoweredByNote` footer note; regrouped navigation |
| Mobile menu | `src/components/navigation/mobile-menu-sheet.tsx` | Added brand row; exposed the existing billing route in the root sheet menu |
| Shell | `src/components/dashboard-shell.tsx` | Unchanged; preserves providers, capability checks, skip link, banners, content scroll and mobile tab bar |
| Page header | individual page surfaces + `type-page-title` | Unchanged; real titles/actions stay connected to their APIs |
| Search | `src/components/navigation/search-button.tsx` | Reused in sidebar and mobile sheet |
| Notifications | `src/components/notifications/notification-bell.tsx` | Reused in sidebar and mobile sheet |
| Account | `src/components/navigation/account-menu.tsx`, `src/components/nav-user.tsx` | Reused in sidebar footer and mobile sheet |

The top-header requirement is satisfied by the existing distributed shell controls (page title in the page header; search, notifications, workspace and account menu in the sidebar/sheet; menu control on mobile). No duplicate header was added.

## 6. Navigation structure

`src/components/navigation/nav-group.tsx` now accepts an optional `labelKey` and renders `SidebarGroupLabel`. `WorkspaceMenu` groups only existing, capability-checked routes:

| Group | Existing routes shown |
|---|---|
| Overview | `/` |
| AI Receptionist | `/inbox`, agent/agents route |
| Customers | `/contacts` |
| Appointments | `/appointments` |
| Knowledge | `/business` (opens existing Business submenu) |
| Analytics | `/analytics` |
| Billing | `/workspace/billing` |
| Settings | settings landing page (opens existing Settings submenu) |

Proposed items with no real route (Activity, Performance, Call History, Recordings, Transcripts, Transfers, Leads, Calendar standalone, FAQs, Chat Widget installation, Invoices, Administration) were **not** added. Partner/affiliate/self-hosted surfaces remain in code but are not exposed by this direct-SaaS navigation.

Group labels are translated in `public/locales/{en,fr,es,sr}/nav.json` under `groups.*`. All copy uses translation keys.

## 7. Reusable components

No duplicate component library was created. The implementation uses the existing primitives in `apps/admin/src/components/ui/`: `sidebar`, `card`, `surface`, `table`, `input`, `textarea`, `select`, `checkbox`, `switch`, `badge`, `status`, `dialog`, `dropdown-menu`, `tooltip`, `avatar`, `field`, `tabs`, `skeleton`, `empty-state`, `sonner`, `button`, and the animated Lucide icon wrappers.

`CallivioBrandMark` and `PoweredByNote` are the only new presentation components. They are intentionally small and replaceable.

## 8. Accessibility

- Skip link and `tabIndex={-1}` main target preserved.
- Existing `aria-label`, `sr-only`, tooltips and keyboard behavior on navigation preserved.
- New brand mark uses `aria-label="CALLIVIO AI"` on a labelled container; the decorative mark and tagline are readable as text rather than an unreadable image.
- A single visible focus treatment was added: `:where(a, button, input, select, textarea, summary, [tabindex]):focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }`.
- `prefers-reduced-motion: reduce` now suppresses animations/transitions globally while individual slide utilities already carried `motion-reduce:animate-none`.
- Contrast: primary white-on-blue, muted `#64748b` on `#f8fafc`, and status foregrounds on soft tints were selected for AA-level legibility; verify with tooling before final sign-off.

## 9. Files changed

| File | Change |
|---|---|
| `apps/admin/app/theme.css` | Light tokens, semantic status/accent tokens, focus and reduced-motion rules, dark-mode companion tokens |
| `apps/admin/src/app/base-providers.tsx` | `defaultTheme="light"` |
| `apps/admin/src/components/brand/callivio-brand.tsx` | New replaceable brand lockup |
| `apps/admin/src/components/navigation/navigation-sidebar.tsx` | Brand header, attribution footer, grouped navigation |
| `apps/admin/src/components/navigation/nav-group.tsx` | `labelKey` support, billing link |
| `apps/admin/src/components/navigation/mobile-menu-sheet.tsx` | Brand header, billing link |
| `public/locales/{en,fr,es,sr}/nav.json` | `groups.*` translations |
| `src/components/dashboard-shell.test.tsx`, `src/components/navigation/mobile-navigation.test.tsx` | Expectations updated to the new IA |

No business logic, API, route, schema, migration, telephony service, or provider configuration was changed.

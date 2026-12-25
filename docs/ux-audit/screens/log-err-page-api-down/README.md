# Save a bottle on the page while the API is unreachable

`/kids/{kid}/log/bottles` · guardian

[All findings of happybabytracker](../../README.md)

**What works:** The values are kept on the page.

**Verdict before the fixes:** The message leaves after 9 seconds and has no Try again.

## Findings on this screen

| Severity | Finding | Status |
|---|---|---|
| major | [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find | fixed |
| major | [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high | fixed |
| major | [HB-13](../../README.md#hb-13) On a wide screen the header is not in the content block | fixed |
| major | [HB-44](../../README.md#hb-44) Account has no icon and no note in the navigation | fixed |
| major | [HB-70](../../README.md#hb-70) The current page is not marked in the navigation | fixed |
| minor | [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways | fixed |
| minor | [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves | fixed |
| polish | [HB-56](../../README.md#hb-56) Toasts have two heights | fixed |
| polish | [HB-80](../../README.md#hb-80) From 768 px a toast is centered on the window, not on the page | fixed |

## Screenshots

### phone-390-light

- **major:** [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find; [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high
- **minor:** [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways; [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves
- **polish:** [HB-56](../../README.md#hb-56) Toasts have two heights

| Before | After |
|---|---|
| <img src="before/phone-390-light.webp" width="260" alt="Save a bottle on the page while the API is unreachable, phone-390-light, before"> | <img src="after/phone-390-light.webp" width="260" alt="Save a bottle on the page while the API is unreachable, phone-390-light, after"> |

### phone-390-dark

- **major:** [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find; [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high
- **minor:** [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways; [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves
- **polish:** [HB-56](../../README.md#hb-56) Toasts have two heights

| Before | After |
|---|---|
| <img src="before/phone-390-dark.webp" width="260" alt="Save a bottle on the page while the API is unreachable, phone-390-dark, before"> | <img src="after/phone-390-dark.webp" width="260" alt="Save a bottle on the page while the API is unreachable, phone-390-dark, after"> |

### tablet-768-light

- **major:** [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find; [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high; [HB-44](../../README.md#hb-44) Account has no icon and no note in the navigation; [HB-70](../../README.md#hb-70) The current page is not marked in the navigation
- **minor:** [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways; [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves
- **polish:** [HB-80](../../README.md#hb-80) From 768 px a toast is centered on the window, not on the page

<img src="before/tablet-768-light.webp" width="720" alt="Save a bottle on the page while the API is unreachable, tablet-768-light">

### desktop-1280-light

- **major:** [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find; [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high; [HB-13](../../README.md#hb-13) On a wide screen the header is not in the content block; [HB-44](../../README.md#hb-44) Account has no icon and no note in the navigation; [HB-70](../../README.md#hb-70) The current page is not marked in the navigation
- **minor:** [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways; [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves
- **polish:** [HB-80](../../README.md#hb-80) From 768 px a toast is centered on the window, not on the page

| Before | After |
|---|---|
| <img src="before/desktop-1280-light.webp" width="420" alt="Save a bottle on the page while the API is unreachable, desktop-1280-light, before"> | <img src="after/desktop-1280-light.webp" width="420" alt="Save a bottle on the page while the API is unreachable, desktop-1280-light, after"> |

### desktop-1280-dark

- **major:** [HB-11](../../README.md#hb-11) The header has no bell, so Notifications is hard to find; [HB-12](../../README.md#hb-12) The links inside the log sheets are 18 px high
- **minor:** [HB-33](../../README.md#hb-33) "The server is not reachable" is said in three ways; [HB-76](../../README.md#hb-76) A failed save on a page is told in a toast that leaves

<img src="after/desktop-1280-dark.webp" width="720" alt="Save a bottle on the page while the API is unreachable, desktop-1280-dark, after">

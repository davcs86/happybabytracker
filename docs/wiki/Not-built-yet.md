# Not built yet

The redesign ([design export](../plans/ui-redesign/README.md)) shows a few things the app does not do. The screens in this wiki do not show them. Most of what pull request #16 left out was built afterwards (pull request #26): the Home Latest list, "x ago" and "Last:" lines, the running clock and side tiles; the Timeline strip, Since last, running cards, day filter and age line; Undo toasts; the Account device names and "Sign out all other devices"; the Access "Account disabled" badge, the delete counts and "Export a PDF first"; Admin last-active and link lines; and the Growth units switch, selected row and readable chart labels. What is still absent is listed here, with the reason.

## Left out on purpose

- **Places on signed-in devices** (for example "Lisbon"). The app stores no IP address, and looking a place up would send one to another service.
- **"Started on Cleo's phone"** on a running timer. The API does not say who started an entry or on which device.
- **A notification bell for the admin.** Notifications belong to a parent: an admin session reaches only the parents list, their account and Home (`/`), and `/account/notifications` sends the admin to the parents list.
- **A "Sign out my other devices" tick box** on the password form. Changing the password always signs the other devices out.
- **The date of the last password change** on Account. The page is the tenant kit's, which does not show it.
- **The remove-access confirmation sheet.** The design system says reversible changes use Undo, not a confirm (DESIGN 4.5, PATTERNS P2), and the Child profile page spec draws a confirm. Removing access has the Undo. The owner decides which one stands.
- **The edit-name and change-password sheets.** Account stays a page (AGENTS.md rule 1), so both forms are on the page.
- **Tapping a point on the Growth chart.** The chart marks the selected measurement; choosing one is done from its row, because a link inside the chart image cannot be reached by keyboard or screen reader.
- **Undo for deleting a growth measurement, a dose, a vaccination or a medical visit.** Undo covers the seven daily trackers and milestones only.

## Other gaps the screenshots show

- On a phone without JavaScript the **More** tab has only a plain list of links below the page; the design leaves that case undefined.
- The sign-in page does not link to an invite page: an invite is only the one-time link the admin sends.

Back to the [wiki home](Home.md).

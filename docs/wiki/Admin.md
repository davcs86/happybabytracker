# Admin

The admin has two pages: **Parents**, where the admin creates parent accounts, issues one-time links, disables or enables accounts and unlinks a parent's single sign-on, and **Account**, the same page as a parent's ([Account](My-profile.md)). The admin never sees a child: no names, no entries. Examples use fake parents: Ana, Bo, Cleo, Dan and Dee.

The admin signs in with their username and password, or by single sign-on once it is linked on the Account page. The username and the first password come from the deployment the first time the server starts; after that the operator resets the password with the admin command, which signs the admin out. They are not a parent: they have no children and no notification bell. If the admin asks for a child's page, they are sent back to the Parents page.

## Guide

### What do I see?

The page lists every parent account with a status:

- **Active**: the parent has set a password.
- **Invited**: the account exists but the parent has not set a password yet.
- **Disabled**: the parent cannot sign in (shown with a dashed outline).

Each card also says when the parent was last active ("Last active 2 h ago", "No recent sign-in" or "Hasn’t signed in yet") and, while a one-time link is unused, when it was issued and until when it is valid.

Under the title a line counts them, for example "5 parents · 3 active · 1 invited · 1 disabled". If a child was left without an active guardian, a second line says how many ("1 child has no active guardian"), never which. Four buttons (**All**, **Active**, **Invited**, **Disabled**) filter the list. A note on the page says "What this screen can do. Create parents, issue a one-time invite or reset link, and disable or enable parents. It never shows children or their names."

| Phone | Desktop |
|---|---|
| <img src="../screenshots/admin/01-parents-mobile.png" alt="The Parents page on a phone: the title with a Create parent button, the line 5 parents, 3 active, 1 invited, 1 disabled, the note about what the screen can do, four filter buttons with All selected, and a card per parent: Ana, Cleo and Dan Active with New reset link and Disable; Bo Invited with New invite link and Disable; Dee Disabled with Enable; each says when the parent was last active" width="260"> | <img src="../screenshots/admin/01-parents-desktop.png" alt="The same page on a desktop: a left menu with Parents (current) and Account, then Change theme and Sign out, and the parent cards beside it" width="460"> |

The admin's menu has two entries, **Parents** and **Account**, then Change theme and Sign out. On a desktop they are in the left menu; on a phone Parents is in the tab bar and the rest is behind **More**.

### How do I create a parent?

1. Choose **Create parent**. A form opens.
2. Type the **Username**: 3 to 32 characters, using a to z, 0 to 9, dot, underscore or hyphen. It cannot be changed later.
3. Type the **Display name**: 1 to 64 characters.
4. Choose **Create parent** in the form.

A window then shows the invite link (next section), and the form is empty and closed again. The new parent appears in the list as **Invited**.

If the username is malformed, the page keeps what you typed, shows "Check the fields with a message." and the message "Use 3 to 32 characters: a–z, 0–9, dot, underscore or hyphen" under the username. If another parent already has it: "That username is already taken". An empty or too long display name gives "Use 1 to 64 characters".

| Phone | Phone |
|---|---|
| <img src="../screenshots/admin/02-add-malformed-username-mobile.png" alt="The Create parent form open on a phone: the box Check the fields with a message, the username Not Valid! with a red border and the red message Use 3 to 32 characters: a–z, 0–9, dot, underscore or hyphen, and the display name Eve" width="220"> | <img src="../screenshots/admin/03-add-duplicate-username-mobile.png" alt="The Create parent form open on a phone with the username ana, the red message That username is already taken under it, and the display name Another Ana" width="220"> |

### How do I send an invite or reset link?

A new parent has no password. The admin sends them a one-time link; they open it to choose a password (see [Sign in and invites](Sign-in-and-invites.md)).

- For an **Invited** parent, choose **New invite link**. The link lasts **72 hours**.
- For an **Active** parent who forgot their password, choose **New reset link**. The link lasts **1 hour**.

A window named "One-time link" opens. It says, for example: "This invite link for Eve is shown once. Copy it now and hand it over by a channel you trust. It works once and is valid for 72 hours (until 27 Nov, 10:30 UTC)." For a reset link it adds "Using it also signs the parent out everywhere." The link is in a read-only box. Choose **Copy link** to copy it; the message "Link copied" confirms it. If the browser does not allow it, the window says "Copy failed, select the link".

"Closing this window removes the link. You can issue another." Choose **Done** when you have it: it is not stored on the page. A tap beside the window does not close it. Without JavaScript the link stands in the parent's card instead, with no copy button.

| Phone | Phone |
|---|---|
| <img src="../screenshots/admin/04-invite-link-mobile.png" alt="The One-time link window over the Parents page on a phone: This invite link for Eve is shown once, valid for 72 hours, a read-only box with the link, the line Closing this window removes the link, and the buttons Done and Copy link" width="220"> | <img src="../screenshots/admin/05-reset-link-mobile.png" alt="The One-time link window over the Parents page on a phone: This reset link for Ana is shown once, valid for 1 hour, using it also signs the parent out everywhere; a read-only box with the link, and the buttons Done and Copy link" width="220"> |

### How do I disable or enable a parent?

1. On the parent's card choose **Disable**. A window named "Disable parent" asks "Disable Ana?" and says what it does: "Ana is signed out everywhere and can’t sign in.", "Entries they logged stay and keep their name." and "You can enable the account again any time."
2. Choose **Disable Ana** to confirm, or **Cancel**. A message says "Disabled Ana".

Without JavaScript the same three lines and the button open in the parent's card.

A disabled parent shows **Enable** and no link buttons. Choose **Enable** to give the account back. A message says "Enabled Ana".

| Phone |
|---|
| <img src="../screenshots/admin/07-parent-disabled-mobile.png" alt="The Parents page on a phone after disabling Dan: the message Disabled Dan at the bottom, the line 6 parents, 2 active, 2 invited, 2 disabled, and a dashed Disabled badge with an Enable button on Dan and Dee" width="260"> |


### Why can't I disable a parent?

A child always keeps at least one active guardian. If the parent is the only guardian of at least one child, disabling is refused, in the window, with for example "Ana is the only guardian of at least one child. Another guardian must be added first." It does not say which child. A guardian of that child must first give another person guardian access (see [Children and access](Children-and-access.md)); then you can disable.

| Phone |
|---|
| <img src="../screenshots/admin/06-disable-sole-guardian-refused-mobile.png" alt="The Disable parent window on a phone: Disable Ana?, the three lines about what it does, the bordered message Ana is the only guardian of at least one child. Another guardian must be added first., and the buttons Disable Ana and Cancel" width="260"> |

### How do I unlink a parent's single sign-on?

A parent who linked a single sign-on account shows a second badge, **Single sign-on**, beside the status. Unlink it when the parent's single sign-on account was recreated, or linked by mistake. Parents cannot unlink themselves.

1. On the parent's card choose **Unlink single sign-on**. A red box opens with two lines: "Dan is signed out everywhere and their notification devices are removed." and "Their password still works, if they have one."
2. Choose **Unlink single sign-on** in the box to confirm.

The page says "Single sign-on unlinked. Their sessions and notification devices were removed." and the badge is gone. The parent can link again from their profile, or, without a password, be sent a new invite link.

| Phone | Phone |
|---|---|
| <img src="../screenshots/admin/08-unlink-confirm-mobile.png" alt="The Parents page on a phone: Dan's card with the Active and Single sign-on badges, and an open red box with two lines about what unlinking does and a red Unlink single sign-on button" width="220"> | <img src="../screenshots/admin/09-unlinked-mobile.png" alt="The Parents page on a phone after unlinking: Dan's card without the Single sign-on badge, and the message Single sign-on unlinked. Their sessions and notification devices were removed." width="220"> |

### How do I link single sign-on to the admin?

As a parent does: open **Account** and choose **Link single sign-on** in the **Single sign-on** card, which is there when the deployment allows both passwords and single sign-on. The steps and the messages are those of [Account](My-profile.md#how-do-i-link-single-sign-on).

| Phone | Desktop |
|---|---|
| <img src="../screenshots/sso/14-admin-account-mobile.png" alt="The admin's Account page on a phone: Roles with admin, Change password, Details with the sentence This account has no parent profile, the Single sign-on card with Link single sign-on, and Signed-in devices" width="260"> | <img src="../screenshots/sso/14-admin-account-desktop.png" alt="The same page on a desktop, with Account selected in the left menu" width="460"> |

The admin's own single sign-on is removed by the operator with the admin command, not on this page.

### How do I sign out?

Choose **Sign out of admin** at the bottom of Parents, or **Sign out** in the menu. The page also says: "The admin’s own username can’t be changed. The operator resets the admin password with the admin command; that signs the admin out."

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Parents | `/admin/parents` | admin only | `01-parents`, `02-add-malformed-username`, `03-add-duplicate-username`, `04-invite-link`, `05-reset-link`, `06-disable-sole-guardian-refused`, `07-parent-disabled`, `08-unlink-confirm`, `09-unlinked` |
| Account | `/account` | everyone who is signed in | `sso/14-admin-account` |
| We can’t find that page | any `/admin/*` page | a parent (guardian or caregiver) | see [Error pages](Error-pages.md), shot `errors/03-404-parent-on-admin` |

The shots are in the [screenshot catalogue](../screenshots/README.md#admin). The admin is refused by every page of a parent: asking for a child's page sends the admin back to `/admin/parents`.

### Rules the screens show

- **The admin never sees a child.** The admin is not a parent row and holds no child access. The page shows no child's name; it only counts the children that have no active guardian.
- Username: 3 to 32 characters (a to z, 0 to 9, dot, underscore, hyphen). Display name: 1 to 64.
- Links: invite 72 hours, reset 1 hour; each works once, is shown once and is never sent by email. The link is not kept in the page, a cookie, an address or a log.
- Status: Active (has a password), Invited (no password), Disabled. A disabled parent has no link buttons.
- The only guardian of a child cannot be disabled; the server decides, so the refusal comes back even if the buttons are shown.
- A parent who no longer exists gives "That parent no longer exists".
- A **Single sign-on** badge marks a parent who linked single sign-on; only such a card offers Unlink, which also signs the parent out everywhere and removes their notification devices.
- The filter is a link (`?show=`), so it works without JavaScript; so do Create parent, the links, Disable, Enable, Unlink and Link single sign-on. Only Copy link needs JavaScript.

### Not built yet

The admin has no notification bell because notifications belong to a parent and an admin session reaches only the parents list, their account and Home: see [Not built yet](Not-built-yet.md).

Back to the [wiki home](Home.md).

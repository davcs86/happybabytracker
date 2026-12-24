# Sign in and invites

How you get into Happy baby: the sign-in page, the one-time invite link that sets your first password, and the reset link that sets a new one. All screenshots show fake data (for example the parents Ana and Bo) on a frozen day, 24 November 2026. The full list of captured screens is in the [screenshot catalogue](../screenshots/README.md).

## Guide

### How do I get an account?

You cannot create one yourself: the sign-in page has no sign-up button and no link to an invite page. The administrator sends you a one-time invite link. Then follow [How do I use an invite link?](#how-do-i-use-an-invite-link).

### How do I sign in?

1. Open the app's address. If you are not signed in you land on the sign-in page, a card titled **happybabytracker** with the line "Sign in to continue".
2. Type your username and your password.
3. Press **Sign in**.

You land on the home of the child you looked at last, or the first child you have. A parent with no child yet lands on a welcome page ([Navigation and shell](Navigation-and-shell.md)). The administrator lands on the parents panel ([Admin](Admin.md)).

If you tried to open a page before signing in, for example your profile, you go to that page after signing in. Only a page of this app counts; an address that points elsewhere is ignored and you land on the home.

You stay signed in on that device for 30 days (12 hours for the administrator). **Sign out** is in the More sheet on a phone and in the side navigation on a wider screen; it ends the session on this device only.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/auth/01-login-empty-mobile.png" alt="The sign-in page on a phone: a card with the heading happybabytracker, the line Sign in to continue, a username field, a password field and a Sign in button" width="260"> | <img src="../screenshots/auth/01-login-empty-desktop.png" alt="The same sign-in page on a desktop: one centred card about 400 pixels wide on an empty page" width="460"> |

The page has no "show password" button and no "forgot password" link. A forgotten password is fixed with a reset link ([How do I reset my password?](#how-do-i-reset-my-password)).

### What if it does not let me in?

| What you see | What it means |
|---|---|
| "Enter your username" or "Enter your password" under a field | You left it empty. Nothing was sent. |
| "Incorrect username or password" | The username or the password is wrong. The page does not say which, and says the same for a username that does not exist. Your username stays in the field; the password field is cleared. |
| "Too many attempts, try again in a minute" | The server limits sign-in attempts. Wait a minute and try again. |
| "Something went wrong on our side. Try again in a moment." | The app's server is down or unreachable. Nothing is wrong with your details; the password stays as you typed it. |
| "No connection. Try again when you're back online." | Your device is offline. |
| "Your session ended, sign in again" | You were signed in and the session ended. Sign in as usual. |

| Phone |
|---|
| <img src="../screenshots/auth/02-login-wrong-password-mobile.png" alt="The sign-in page after a wrong password: a message at the top of the card reading Incorrect username or password, the username ana still in the field and an empty password field" width="260"> |

Wrong password. The message sits at the top of the card, above the fields.

| Phone |
|---|
| <img src="../screenshots/auth/04-login-api-down-mobile.png" alt="The sign-in page when the server is down: a message at the top of the card reading Something went wrong on our side. Try again in a moment., with the username and the password kept" width="260"> |

The server cannot be reached. The rate-limit page (`auth/03-login-rate-limited`) looks the same with the other sentence.

### How do I sign in with single sign-on?

Some deployments let you sign in with the single sign-on account your household already uses. The deployment's sign-in mode decides which buttons the sign-in page shows:

| Mode | What the card shows |
|---|---|
| Passwords only (the default) | The username and password fields and **Sign in**, as above. No single sign-on button. |
| Single sign-on only | One button, **Sign in with single sign-on**, in place of the fields. |
| Both | The username and password fields and **Sign in**, then an outline **Sign in with single sign-on** button under them. |

| Single sign-on only | Both |
|---|---|
| <img src="../screenshots/sso/01-login-oidc-mobile.png" alt="The sign-in page on a phone in single sign-on mode: the same card with the line Sign in to continue and only the button Sign in with single sign-on" width="260"> | <img src="../screenshots/sso/02-login-both-mobile.png" alt="The sign-in page on a phone with both modes: the username and password fields with the Sign in button, then an outline Sign in with single sign-on button under it" width="260"> |

1. Press **Sign in with single sign-on**. Your browser goes to the sign-in page of your single sign-on account.
2. Sign in there (if you are already signed in there, this step can pass by itself).
3. You come back signed in, on the same page a password sign-in lands on. If you tried to open a page before signing in, you land on it, as with a password.

An account that you use with a password has to be linked first, on [Account](My-profile.md#how-do-i-link-single-sign-on).

### What if single sign-on does not complete?

You are back on the sign-in page, not signed in, with a message at the top of the card. The buttons under it work as before.

| Interrupted | Not available |
|---|---|
| <img src="../screenshots/sso/03-did-not-complete-mobile.png" alt="The sign-in page on a phone with the message That sign-in was interrupted or replaced by another one. Sign in again. at the top of the card" width="260"> | <img src="../screenshots/sso/04-sso-unavailable-mobile.png" alt="The sign-in page on a phone with the message Single sign-on is not available right now, try again later at the top of the card" width="260"> |

| What you see | What it means |
|---|---|
| "That sign-in was interrupted or replaced by another one. Sign in again." | The round trip took too long, a second one was started, or its return page was opened twice. |
| "Single sign-on is not available right now, try again later" | The app cannot reach the single sign-on service, or it is turned off. In a deployment with both modes your password still works. |
| "This account may not sign in here: it holds no role here, or it is disabled." | Your single sign-on account is not allowed in. Ask the administrator. |
| "Single sign-on did not say which groups you are in, so you cannot be signed in. Ask an administrator." | The single sign-on service is not set up for this app. |
| "An account with this username already exists. Sign in with its password, then link single sign-on on your account page." | Your account here is not linked yet. Where only single sign-on is allowed it says "Ask an administrator to link your single sign-on account to it." instead. |
| "Single sign-on failed, try again" | Anything else. |
| "Sign in with single sign-on" | A password was sent while the deployment allows single sign-on only. |

Nothing about your single sign-on account is kept in the app's logs.

### How do I use an invite link?

The administrator gives you a link. It works once and lasts 72 hours.

1. Open the link. The page is titled **Set your password** and shows your username (read-only, for example "bo.hale") above two empty password fields.
2. Type a password of at least 16 characters in **New password**, and the same password in **Repeat the password**.
3. Press **Set password**. You are signed in and land on the app. A parent with no child yet sees the welcome page, "Welcome, Bo", with an **Add your first child** button.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/auth/05-invite-valid-mobile.png" alt="Set your password on a phone: the heading, the sentence Choose a password to finish setting up your account, a read-only username field showing bo.hale, a New password field with the hint At least 16 characters, a Repeat the password field and a Set password button" width="260"> | <img src="../screenshots/auth/05-invite-valid-desktop.png" alt="The same Set your password page on a desktop, in the same centred column" width="460"> |

The password rules, checked in the browser before anything is sent:

- "Use at least 16 characters" for a shorter password. Characters are counted as you see them, so an emoji counts as one.
- "Use a shorter password" for a very long one (over 1024 bytes).
- "The passwords do not match" under **Repeat the password** if the two differ.

If something is wrong, a box above the fields lists every problem, each a link to its field.

| Phone |
|---|
| <img src="../screenshots/auth/07-invite-too-short-mobile.png" alt="Set your password with a 15-character password typed twice, a box that lists the problem and the red message Use at least 16 characters under the New password field" width="260"> |

A 15-character password is refused on the field. The mismatch case (`auth/06-invite-mismatch`) puts "The passwords do not match" under the second field instead. Both fields keep what you typed.

If the server limits the attempts, a message at the top of the form says "Too many attempts, try again in a minute" and both password fields are emptied (`auth/08-invite-rate-limited`). If the server cannot be reached the message is "Something went wrong on our side and this wasn’t saved. Try again in a moment."

| Phone | Desktop |
|---|---|
| <img src="../screenshots/auth/09-invite-success-welcome-mobile.png" alt="The welcome page on a phone after setting a password: Welcome, Bo, the sentence Add a child to start logging feeds, sleep and diapers. Everyone you invite sees the same entries., an Add your first child button, a bell button at the top right and the tab bar with Home, Timeline, Growth and More" width="260"> | <img src="../screenshots/auth/09-invite-success-welcome-desktop.png" alt="The same welcome page on a desktop with the side navigation on the left listing Home, Timeline, Growth, Account, Change theme and Sign out" width="460"> |

After a successful invite: signed in, and no child yet.

### Can I finish an invite with single sign-on?

The deployment's sign-in mode decides what the invite page offers:

| Mode | What the invite page shows |
|---|---|
| Passwords only (the default) | **Set your password** with the two password fields, as above. No single sign-on button. |
| Single sign-on only | **Finish setting up your account**, "Continue with single sign-on to finish.", your read-only username and one button, **Continue with single sign-on**, in place of the password fields. |
| Both | The set-password card as above, then an outline **Continue with single sign-on** button under it. Either way finishes the invite. |

| Single sign-on only | Both |
|---|---|
| <img src="../screenshots/sso/05-invite-oidc-mobile.png" alt="The invite page on a phone in single sign-on mode: the heading Finish setting up your account, the sentence Continue with single sign-on to finish., a card with the read-only username bo.hale and the button Continue with single sign-on" width="260"> | <img src="../screenshots/sso/06-invite-both-mobile.png" alt="The invite page on a phone with both modes: the Set your password card with its two password fields and Set password button, then an outline Continue with single sign-on button under it" width="260"> |

1. Press **Continue with single sign-on**. The single sign-on page asks you to sign in again, even if you are already signed in there: that proves the account is yours right now.
2. You come back to a page that reads **You are linking** *your single sign-on name* **to** *your username*, for example "You are linking bo.sso to bo.hale". If the single sign-on account has no name to show, it reads "the single sign-on account you just signed in with".
3. Press **Confirm**. The invite is used, the single sign-on account is linked to yours, and you are signed in, as after setting a password. From then on you sign in with **Sign in with single sign-on**.

**Cancel** links nothing and takes you back to the invite page; the link still works.

| Phone |
|---|
| <img src="../screenshots/sso/07-confirm-invite-mobile.png" alt="The confirmation page on a phone: the heading You are linking bo.sso to bo.hale, and a card with a Confirm button and an outline Cancel button" width="260"> |

If it does not complete:

| What you see | What it means |
|---|---|
| "Single sign-on did not complete" with **Back to the invite** | The round trip failed or took too long. Nothing was linked; open the invite again and retry. |
| "This invite link is no longer valid. Ask for a new one." | The invite was replaced, used, expired or the account was disabled while you were away, or it was not an invite link. |
| "That single sign-on account is already linked to an account" | That single sign-on account already belongs to another account here. Use a different one, or ask the administrator. |
| "That single sign-on account is not allowed to use this app as a parent." | It lacks the group that lets parents in. Ask the administrator. |
| "Single sign-on is turned off" | The deployment switched to passwords only while you were away. Open the invite again and set a password. |
| "Single sign-on is not available right now, try again later" | On the invite page itself: the single sign-on service cannot be reached. |
| "Password sign-in is turned off" | A password was sent while the deployment allows single sign-on only. Use **Continue with single sign-on**. |
| "Nothing to confirm" | The confirmation page was opened by its address, or more than 5 minutes passed. |

| Phone |
|---|
| <img src="../screenshots/sso/09-confirm-link-no-longer-valid-mobile.png" alt="A page outside the app with the heading Single sign-on did not complete, a message reading This invite link is no longer valid. Ask for a new one., and a Go to sign in button" width="260"> |

Confirming twice (a double press, or going back and pressing again) signs you in once; the second press shows "Single sign-on did not complete".

### What if the link says it is no longer valid?

| Phone |
|---|
| <img src="../screenshots/auth/10-invite-invalid-mobile.png" alt="An invalid invite link: the heading Set your password, a message reading This link is no longer valid. Ask the person who sent it for a new one. This kind of link lasts 72 hours., and a Go to sign in button" width="260"> |

The page reads: "This link is no longer valid. Ask the person who sent it for a new one. This kind of link lasts 72 hours." Press **Go to sign in**, or ask whoever sent the link for a new one.

The page gives one answer for every cause: the link was already used, it expired, it was mistyped, the account was disabled, or it is a reset link opened as an invite. It never says which, so it cannot be used to find out whether an account exists.

### How do I reset my password?

The administrator issues you a reset link. It lasts 1 hour, so use it soon after you get it.

1. Open the link. The page is titled **Set a new password** and says "Choose a new password. Your other devices will be signed out." Your username is shown, read-only.
2. Fill in **New password** and **Repeat the password** with the same rules as above (at least 16 characters, both the same).
3. Press **Set password**. You are signed in on this device and land on your child's home. The page has already told you that your other devices will be signed out.

| Phone |
|---|
| <img src="../screenshots/auth/11-reset-valid-mobile.png" alt="Set a new password on a phone: the sentence Choose a new password. Your other devices will be signed out., a read-only username field showing ana, New password and Repeat the password fields and a Set password button" width="260"> |

An expired or already used reset link gives the same message as the invite, with "This kind of link lasts 1 hour." and the heading **Set a new password** (`auth/13-reset-invalid`). A short password is refused on the field (`auth/12-reset-too-short`).

A reset link sets a password, so it works only while password sign-in is on: with passwords only or both modes the page is as above. In a deployment with single sign-on only, the page shows no form and reads "This link works only while password sign-in is on. Ask the person who sent it.", with **Go to sign in**. A reset link is the operator's break-glass path; the operator turns both modes on for it.

| Phone |
|---|
| <img src="../screenshots/sso/08-reset-oidc-mobile.png" alt="The Set a new password page on a phone in single sign-on mode: a message reading This link works only while password sign-in is on. Ask the person who sent it., and a Go to sign in button" width="260"> |

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Sign in | `/login` | Signed out. A signed-in visit goes to the landing page instead. | `auth/01-login-empty`, `auth/02-login-wrong-password`, `auth/03-login-rate-limited`, `auth/04-login-api-down`; by mode `sso/01-login-oidc`, `sso/02-login-both`; after single sign-on (`?sso=` and the reason) `sso/03-did-not-complete`, `sso/04-sso-unavailable` |
| Set your password (invite) | `/invite/[token]` | Anyone holding the link; the link is the only credential. | `auth/05-invite-valid`, `auth/06-invite-mismatch`, `auth/07-invite-too-short`, `auth/08-invite-rate-limited`, `auth/10-invite-invalid`; by mode `sso/05-invite-oidc`, `sso/06-invite-both` |
| Single sign-on | `/auth/login` (POST, starts it), `/auth/callback` (the return) | Anyone | Not pages: they lead to single sign-on, to the page asked for or back to `/login` |
| Confirm single sign-on for an invite | `/invite/[token]/confirm` (a visit with nothing pending shows "Nothing to confirm") | Anyone holding the link who has just come back from single sign-on | `sso/07-confirm-invite`, `sso/09-confirm-link-no-longer-valid` |
| Welcome after the invite | `/` | Signed in, no child yet | `auth/09-invite-success-welcome` |
| Set a new password (reset) | `/reset/[token]` | Anyone holding the link | `auth/11-reset-valid`, `auth/12-reset-too-short`, `auth/13-reset-invalid`; single sign-on only `sso/08-reset-oidc` |
| Sign out | `/logout` (POST only) | Signed in; ends the session and lands on `/login` | Not a page; the landing is `auth/01-login-empty`. A GET to `/logout` is refused (405). |

### Rules the screens show

- **Accounts come only from a link**, or from single sign-on where the deployment allows it. The sign-in page has no sign-up and no link to an invite page.
- **One generic failure.** A wrong password and an unknown username both read "Incorrect username or password". The username is kept and the password is cleared. Blank fields are refused on the field ("Enter your username", "Enter your password") and no sign-in is sent.
- **Rate limit and server-down have their own sentences:** "Too many attempts, try again in a minute" and "Something went wrong on our side. Try again in a moment." On the set-password forms the second one is "Something went wrong on our side and this wasn’t saved. Try again in a moment."
- **Password length** is at least 16 characters, counted as characters, not bytes. The form checks length and match in the browser; the server checks them again, so the page also works without JavaScript.
- **Link lifetimes** are 72 hours for an invite and 1 hour for a reset, and the invalid-link message names the lifetime of the link kind that was opened. A link works once. The two kinds are not interchangeable: an invite opened under `/reset/` (or the reverse) shows as invalid.
- **One answer for every bad link:** used, expired, unknown, malformed, for a disabled account, or of the other kind. The heading stays that of the page that was opened ("Set your password" or "Set a new password").
- **Redeeming a link signs you in.** The invite lands on `/` (the welcome page, or the child's home when you already have a child). The reset page tells you "Your other devices will be signed out."
- **Sessions:** a parent's cookie lasts 30 days, the administrator's 12 hours. The cookie is HTTP-only, secure and same-site strict. After signing in, `next` is followed only for a path on this app; anything else (another host, `//host`, a backslash, `javascript:`) is ignored. The administrator only ever lands inside `/admin/`.

### Not built yet

The design's sign-in prototype lists an "Open an invite link" entry. The app's sign-in page has none: an invite is only the one-time link the administrator sends. See [Not built yet](Not-built-yet.md).

Back to the [wiki home](Home.md).

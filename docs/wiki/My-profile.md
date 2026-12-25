# Account

The account page of the signed-in person, opened from **Account** in the menu. It holds your password, your display name, the units you read measurements in, the devices you are signed in on, the children you can see and the way to your reminders. Examples use a fake parent, Ana (Mia and Ivy as guardian, Leo as caregiver).

Every signed-in person has this page: a guardian, a caregiver and the admin. What only a parent has (the details, the children, the reminders) says so for the admin.

## Guide

### How do I open it?

- On a phone: **More**, then **Account**.
- On a desktop: **Account** in the left menu.

The page starts with "Signed in as" and your username, then your role ("parent").

| Phone | Desktop |
|---|---|
| <img src="../screenshots/account/01-account-mobile.png" alt="The Account page on a phone: Signed in as ana, the role parent, Change password with three fields, Details with the display name Ana, the username ana and four unit lists, Signed-in devices with this phone's browser and two others, Children you can see, and Notifications" width="260"> | <img src="../screenshots/account/01-account-desktop.png" alt="The same page on a desktop with Account selected in the left menu: Change password and Details on the left; the role, the devices, the children and Notifications on the right" width="460"> |

### How do I change my display name?

1. In **Details**, edit **Display name** (1 to 64 characters).
2. Choose **Save**. A message says "Saved". Without JavaScript it is a line at the top of the page.

Your **Username** is shown below it, with the note "Your username is permanent." It cannot be changed.

An empty name is refused: the card keeps your units, shows "Check the fields with a message." and the red message "Use 1 to 64 characters" under the name.

| Phone |
|---|
| <img src="../screenshots/account/03-display-name-blank-mobile.png" alt="The Details card on a phone after saving without a display name: the box Check the fields with a message and the red message Use 1 to 64 characters under the field" width="260"> |

### How do I change my units?

In **Details**, four lists set how measurements are shown to you:

- **Weight**: kg or lb
- **Length**: cm or in
- **Volume**: ml or fl oz
- **Temperature**: °C or °F

Choose the units, then **Save**. In the picture the four are set to lb, in, fl oz and °F and a message says "Saved". The setting belongs to you, not to the child: two parents can read the same child in different units. If a unit is not one of the listed values, the message is "Choose one of the listed units".

| Phone |
|---|
| <img src="../screenshots/account/02-units-imperial-saved-mobile.png" alt="The Details card on a phone after saving other units: lb, in, fl oz and °F, and the message Saved" width="260"> |

### How do I change my password?

1. In **Change password**, type your **Current password**.
2. Type a **New password** (at least 16 characters) and type it again in **Repeat the new password**.
3. Choose **Change password**.

A message says "Password changed". You stay signed in on this device; every other device is signed out and must sign in again with the new password. The three fields are emptied. Without JavaScript the card says "Your password has been changed."

If something is wrong, a box above the fields lists every problem, each a link to its field, and the field has its own message: "The passwords do not match" under the repeated one, "Use at least 16 characters" for a shorter password.

| Phone |
|---|
| <img src="../screenshots/account/04-password-mismatch-mobile.png" alt="Change password on a phone: the box Check the fields with a message, which links to the field, and the red message The passwords do not match under Repeat the new password; the typed passwords stay as dots" width="260"> |

If the current password is wrong, the message is "The current password is wrong" under **Current password**, and the password is not changed.

| Phone |
|---|
| <img src="../screenshots/account/05-wrong-current-password-mobile.png" alt="Change password on a phone with the red message The current password is wrong under Current password" width="260"> |

After a successful change:

| Phone |
|---|
| <img src="../screenshots/account/06-password-changed-mobile.png" alt="The Account page on a phone after the change: the three password fields are empty and the message says Password changed" width="260"> |

### How do I link single sign-on?

When the deployment allows both passwords and single sign-on, the page has a **Single sign-on** card. In any other mode the card is not there.

1. In **Single sign-on**, choose **Link single sign-on**. The single sign-on page asks you to sign in again, even if you are already signed in there. Check that it is the account you mean.
2. You come back to Account, linked: the card says "This account is linked to single sign-on." From then on you can also sign in with **Sign in with single sign-on**; your password keeps working.

The card says it before you start: "Link this account to your single sign-on account. You will be asked to sign in there again; from then on your roles come from your groups there."

| Phone | Desktop |
|---|---|
| <img src="../screenshots/sso/10-account-linkable-mobile.png" alt="The Account page on a phone with a Single sign-on card: the sentence Link this account to your single sign-on account, and the button Link single sign-on" width="260"> | <img src="../screenshots/sso/10-account-linkable-desktop.png" alt="The same page on a desktop with the Single sign-on card" width="460"> |

| Phone |
|---|
| <img src="../screenshots/sso/11-account-linked-mobile.png" alt="The Single sign-on card on a phone after linking: This account is linked to single sign-on, and no button" width="260"> |

If it does not complete, nothing is linked and the card says why:

| What you see | What it means |
|---|---|
| "That link was interrupted or replaced by another one. Link again." | The round trip took too long, a second one was started, or its return page was opened twice. |
| "That single sign-on account is already linked to a user here." | It already belongs to an account here. |
| "That single sign-on account holds no role here." | It lacks the group that lets people in. Ask the administrator. |
| "Linking would leave no one able to manage users: that single sign-on account lacks the role that manages them." | Only for the admin: link an account that is an admin there too. |
| "Single sign-on is not available right now, try again later" | The single sign-on service cannot be reached. |
| "Single sign-on did not say which groups you are in, so the account was not linked." | The single sign-on service is not set up for this app. |
| "Your session ended, sign in again" | You were signed out in the meantime. |
| "Linking failed, try again" | Anything else. |

You cannot unlink yourself: ask the admin (see [Admin](Admin.md)).

### How do I sign out another device?

**Signed-in devices** says "Each row is a device or browser where you’re signed in. Signing one out ends that session only." Each row names the browser and the system, for example "Chrome on Android", and says when it was last active or when it signed in. Your own is marked "This device" and has no button here; use **Sign out** in the menu.

- To sign one out, choose **Sign out** on its row. A message says "Signed out Chrome on Android".
- To sign out all the others, choose **Sign out all other devices**. The app asks "Sign out all other devices?" and says how many; choose **Sign out 2 devices** (the number is yours) to confirm.

If no other device is signed in the card says "No other devices are signed in."

### Which children can I see?

**Children you can see** starts with a line that sums it up, for example "Guardian for 2 children, Caregiver for 1 child", and lists each child with a "Guardian" or "Caregiver" badge. To change who has access, a guardian uses [Children and access](Children-and-access.md). With no children it says "None yet. A guardian can invite you."

### Where are my reminders?

**Notifications** has the button **Manage notifications**, which opens the same page as the bell at the top: see [Notifications](Notifications.md).

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Account | `/account` | everyone who is signed in | `01-account`, `02-units-imperial-saved`, `03-display-name-blank`, `04-password-mismatch`, `05-wrong-current-password`, `06-password-changed` |
| Account, Single sign-on card | `/account` (both modes on; a failure comes back with `?sso=` and the reason) | everyone who is signed in | `sso/10-account-linkable`, `sso/11-account-linked`, the admin's `sso/14-admin-account` |
| Details | `/account/profile` (where the Details form posts; a page of its own without JavaScript) | guardian, caregiver | none |

All the shots are in the [screenshot catalogue](../screenshots/README.md#account).

### Rules the screens show

- Display name: 1 to 64 characters. Username: permanent.
- Units: weight kg or lb, length cm or in, volume ml or fl oz, temperature °C or °F. They set how measurements are shown to this parent.
- Password: at least 16 characters (counted as characters, not bytes), checked in the browser and again by the server. A change ends every other session and keeps this one.
- No password, current or new, is kept in the page after a change.
- Password changes count against the same limit as signing in: "Too many attempts, try again in a minute".
- Linking needs a fresh sign-in at the single sign-on page, and is finished only by the same session that started it.

### Not built yet

The design shows separate sheets for editing the name and changing the password, and the places of the devices. The forms are on the page instead and the places do not exist: see [Not built yet](Not-built-yet.md).

Back to the [wiki home](Home.md).

# Guest complaints: Hampton Inn & Suites Salida

- `index.html` is the guest complaint form.
- `manager.html` is the manager's complaint list (passcode required). Add `?demo=1` to see it with sample data.
- `apps-script/Code.gs` is the backend. It runs free in your Google account, saves each complaint to a private Google Sheet and emails the manager. Nothing is sent to Hilton.

This repository is public. Never commit the manager's email, the passcode or any guest information.

## Set it up

### 1. Create the backend

1. Sign in to the Google account that should own the complaints and open <https://script.google.com>. Choose **New project**.
2. Replace everything in the editor with the contents of `apps-script/Code.gs`.
3. On the `MANAGER_EMAIL` line, put the manager's real address. Save.
4. Pick `setup` in the function menu and press **Run**. Approve the permissions. Google may warn that the app isn't verified, because it is your own script: choose **Advanced**, then continue.
5. The execution log shows the link to the private sheet and the **manager passcode**. Save the passcode in a password manager. The manager also gets a test email.
6. Choose **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Deploy, then copy the URL ending in `/exec`.

"Anyone" lets guests send the form without a Google account. Reading complaints still needs the passcode.

### 2. Connect the site

Edit `js/config.js` on GitHub, paste the URL between the quotes and commit.

### 3. Turn on GitHub Pages

In the repository, open **Settings > Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The site appears at:

- Guests: <https://khrishkhatri-ux.github.io/Hampton-Inn-Suites-Complaint-Interface/>
- Manager: <https://khrishkhatri-ux.github.io/Hampton-Inn-Suites-Complaint-Interface/manager.html>

Send yourself a test complaint before sharing the link with guests.

## Later changes

- **New manager:** change `MANAGER_EMAIL` in the Apps Script editor, run `resetPasscode`, then **Deploy > Manage deployments > Edit > New version**. This keeps the same URL.
- **Limits:** the form accepts 40 complaints an hour. Google also caps daily emails. If an alert can't be sent, the complaint is still saved and the manager page says so.
- **Sheet:** keep the column order, and keep the complaints on the first tab.

## Tests

```bash
node --test tests/*.test.js
```

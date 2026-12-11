# Biz.ly — Local Business Manager

Biz.ly is a mobile-first, offline-first web app for small-business billing, inventory and accounts. It uses IndexedDB on the device and is designed to run from a local web server, GitHub Pages, or inside a WebView wrapper such as [WebToApp](https://github.com/shiaho777/web-to-app).

## What is included

- Business profiles for retail, coaching, consultancy, salon, clinic, repair and professional-service workflows.
- Item and service catalogue with HSN/SAC, GST rates, tax-inclusive pricing, low-stock thresholds, favourite items and stock history.
- Customer and supplier records, opening balances, balances/ledgers, WhatsApp payment reminders and CSV ledger export.
- Sale invoices, purchase bills, estimates/quotations, estimate-to-sale conversion, delivery challans, sales returns and purchase returns.
- CGST/SGST versus IGST calculation from the configured business state and place of supply; line discounts, bill discounts, round-off and amount-in-words on print documents.
- Partial/full invoice payments, cash/UPI/card/bank/cheque modes, FIFO allocation of manual payments to the oldest outstanding documents, and advance balances.
- Counter billing, barcode search and camera scanning where the browser provides `BarcodeDetector`.
- Expenses, owner capital, loans, cash/bank opening balances, transfers, cash counts and a cash book.
- Sales, purchase, profit-and-loss, daybook, item sales, stock, GST summary, party balances, expenses, cash flow, capital/loans and cash-book reports.
- CSV exports, `.bizly` JSON backup/restore, daily local snapshots, optional PIN lock, light/dark/system themes and an installable PWA shell.
- Business logo/signature, per-invoice accent colour, Udyam/MSME note and configurable extra bill fields.

## Run locally

Use a local HTTP server; opening `index.html` directly with `file://` is not supported because the app uses JavaScript modules and a service worker.

```bash
cd Bizly
npm run serve
```

Open `http://localhost:8080` in your browser. The app can be used offline after its first successful load. On a phone, serve the folder from your computer on the same Wi-Fi network and open that computer's LAN address on the phone, or use the deployed GitHub Pages URL.

## Automated checks

```bash
npm test
node --check app.js
node --check domain.js
node --check db.js
```

## Publish on GitHub Pages

1. Create a GitHub repository for Biz.ly and upload the contents of this ZIP (keep `index.html`, `app.js`, `domain.js`, `db.js`, `styles.css`, `manifest.webmanifest`, `sw.js` and the icons together at the repository root).
2. Open **Settings → Pages** in that repository.
3. Under **Build and deployment**, choose **Deploy from a branch**, select the `main` branch and `/ (root)`, then save.
4. When GitHub Pages finishes publishing, open the project URL shown in that settings page. The relative asset paths and service-worker scope are configured for a project site.

GitHub Pages hosts the static application files. It does **not** sync or store your business records; those remain in the browser/WebView's local storage on each device.

## Build an Android APK with WebToApp

1. Open the [WebToApp project](https://github.com/shiaho777/web-to-app) on your Android phone and follow its own installation/build instructions.
2. Create a new Web/HTML or Offline Pack/Frontend project (the wording can vary by tool version).
3. Set the app name to **Biz.ly**. For an offline bundle, upload this ZIP and ensure `index.html` is at the archive root. Alternatively, use your published GitHub Pages URL if you prefer the hosted web version.
4. Preview the app in the wrapper, check its navigation and storage behaviour, then use WebToApp's **Build APK** flow and sign the APK with credentials you control.

WebToApp is the APK wrapper/build tool; it does not convert the upstream Kotlin source into a web application. This package is already a web front-end.

## Local data and backups

Business data is stored in IndexedDB in the current browser or Android WebView profile. Each browser/device has its own separate database. There is no cloud sync or multi-device data sharing. Clearing site data, uninstalling the wrapper, or clearing the WebView's app data can erase business records. Export a `.bizly` backup regularly and store it somewhere outside the app. Test backup restore before relying on Biz.ly for important records.

## Important scope notes

The upstream EasyBill project is a native Kotlin/Jetpack Compose Android app. Its Android source cannot run on GitHub Pages. This Biz.ly package is a web reimplementation of the documented business workflows and data rules, not a byte-for-byte fork or a verified line-by-line port of the upstream Kotlin modules. The repository source archive could not be fetched into the build environment during this build, so full source-level parity has not been verified.

The following upstream/native capabilities are not implemented as native web equivalents in this build:

- Browser print dialog / **Save as PDF** is provided; dedicated Bluetooth ESC/POS thermal printing and native Android print integration are not.
- The GST report is a management summary, not a filing-validated GSTR-1 or GSTR-3B export. Confirm tax treatment and filings with your accountant or the GST portal.
- The app does not produce a scannable UPI payment QR in this build.
- PIN lock is not Android biometric/device authentication. Contacts Picker and camera barcode scanning depend on browser support and permissions.
- Daily snapshots are stored inside the same local database; they are not external or guaranteed background backups.

This is business software, not a statutory compliance certification. Validate amounts, tax configuration and backups before using it for live records.

## Credits and licence

Biz.ly references the documented workflows of [EasyBill by Dr Aran Castro](https://github.com/AranCastro/EasyBill). The upstream repository's MIT notice is retained for reference in [`THIRD-PARTY-LICENSES/EasyBill-MIT.txt`](./THIRD-PARTY-LICENSES/EasyBill-MIT.txt); Biz.ly's separate web implementation is licensed under the included [`LICENSE`](./LICENSE). See [`NOTICE`](./NOTICE). This web implementation is not presented as the original Android application.

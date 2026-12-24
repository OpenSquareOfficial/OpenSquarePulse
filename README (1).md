# Open Square Pulse

**Understand. Analyze. Grow.**

Pulse is a business analytics web app by **Open Square**. Record your sales, income and expenses, and see how your business is performing through clear figures, charts and reports.

It runs entirely in the browser. There is no account, server, API key or paid service.

![Pulse overview with demo data](screenshot.png)

## Features

| Section | What you can do |
|---|---|
| **Overview** | See revenue, expenses, net profit, sales, transaction count and average sale value, with charts and recent records |
| **Transactions** | Add, edit, delete, search, filter and sort records |
| **Performance** | Compare periods, follow trends and review results month by month |
| **Reports** | View revenue, expense, profit, sales and category reports, and print them |
| **Insights** | Read simple observations calculated from your own records |
| **Settings** | Set your business name, currency and date format, and export, import or reset data |

The layout adapts to desktops, tablets and phones. Pulse can also be installed as an app and used offline.

## Install Pulse

Open the published site, then:

- **Android and desktop (Chrome or Edge):** select **Install app**, or use the browser menu.
- **iPhone and iPad (Safari):** tap **Share**, then **Add to Home Screen**.

The **Install app** button appears only when your browser offers installation. Installing needs an `https` address, such as GitHub Pages, so it is not available when opening `index.html` from your device.

After one online visit, Pulse also opens without a connection. An installed app on iPhone may keep separate data from Safari, so download a backup and import it there.

## Getting started

1. Download or clone this repository.
2. Open `index.html` in a modern browser.
3. Select **Add record**, or **Load demo data** to explore first.

No installation or build step is needed.

### Publish with GitHub Pages

1. Upload all the project files (listed under [Built with](#built-with)) to the root of a repository.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then save.

Your site will appear at `https://<username>.github.io/<repository-name>/` after a short wait.

## How Pulse calculates

Every record has exactly one type, so nothing is counted twice.

| Type | Meaning |
|---|---|
| **Sale** | Money earned by selling goods or services |
| **Other income** | Other money received, such as interest, commission or rent |
| **Expense** | Money spent |

| Figure | Formula |
|---|---|
| Total revenue | Sales + Other income |
| Total expenses | All expenses |
| Net profit | Total revenue − Total expenses |
| Profit margin | Net profit ÷ Total revenue |
| Total sales | Sale records only |
| Transactions | Number of records in the period |
| Average transaction value | Total sales ÷ Number of sales |

When there is nothing to divide by, Pulse shows a message or a dash instead of a number.

### Period comparisons

| Selected period | Compared with |
|---|---|
| This month | The same dates in the previous month |
| Last month | The month before it |
| This year, Last 12 months | The same dates one year earlier |
| Last 30 days, Last 90 days, Custom | The period of equal length just before |
| All time | No comparison |

On the Performance page you can also compare with the same dates last year, or with custom dates.

Insights follow fixed rules. For example, a change of 5% or more is reported as a rise or fall, and an expense category with 35% or more of spending is highlighted. Pulse does not use AI, and says when there is not enough data.

## Importing data

Pulse imports its own JSON backups and CSV files. A CSV file looks like this:

```csv
date,type,category,description,amount,notes
2026-12-01,sale,Products,Shop counter sales,1500.00,
2026-12-02,income,Interest,Bank interest,250.00,
2026-12-03,expense,Rent,Shop rent,18000.00,December
```

- `date`, `type`, `category`, `description` and `amount` are required. `notes` is optional.
- `type` must be `sale`, `income` or `expense`.
- Dates should be `YYYY-MM-DD` and cannot be in the future.
- Amounts must be above zero, with up to two decimal places.
- Files can be up to 5 MB and 20,000 rows.

Before anything is saved, Pulse shows how many rows are valid and why any were rejected.

## Data and privacy

Records are stored in your browser's `localStorage`.

- This is **not** cloud storage or a secure multi-user account.
- Anyone using the same browser can see the records.
- Clearing site data deletes them.
- Records do not sync between devices.

**Download a backup regularly** from Settings. Demo data is labelled and can be removed without touching your own records.

## Currencies

BDT (৳) is the default. INR, PKR, USD, EUR, GBP, AED and SAR are also available. Changing the currency changes how amounts are shown; it does not convert them.

## Built with

- HTML5
- CSS3 with custom properties
- Vanilla JavaScript
- Hand-written SVG charts

There are no external libraries or dependencies.

```text
├── index.html               Page structure
├── style.css                Design system and responsive layout
├── script.js                Data, calculations, charts and screens
├── sw.js                    Offline support
├── manifest.webmanifest     App name and icons for installing
├── icon-192.png             App icons
├── icon-512.png
├── icon-maskable-512.png
├── apple-touch-icon.png
├── screenshot.png           Image used in this README
└── README.md
```

## Testing

Pulse has been tested in Chromium at screen widths from 320px to desktop. It has not yet been tested on physical devices, Safari or Firefox.

---

© 2026 Open Square. Build. Innovate. Simplify.

# WasteSacState Simple Website

This is a basic front-end prototype for the WasteSacState group project.

## What it does

- Looks up a bin by Bin ID
- Displays fixed bin information
- Lets a driver enter changing service information
- Stores submitted records temporarily in the browser session
- Updates a small demo dashboard
- Supports a QR-style URL such as `index.html?bin=BIN003`

## Run it

Open `index.html` in a browser.

For the demo, try these Bin IDs:

- BIN001
- BIN002
- BIN003
- BIN004

## Important

This version does **not** connect to Smartsheet yet. The bin data is stored in `app.js`, and submitted service records disappear when the page is refreshed.

The next step would be connecting the frontend to a backend that reads/writes the two Smartsheets.

# Folio | Phase 1 · SQLite edition

React and Recharts provide the dashboard. FastAPI uses Python’s built-in SQLite driver for local storage. Yahoo Finance (yfinance) supplies historical NSE data through pandas. The production frontend is included.

## Run on Windows

1. Extract the complete ZIP into a writable folder, for example C:\Projects\PortfolioPhase1_SQLite. Use a local folder outside cloud sync.
2. Install 64-bit Python 3.12 with the Windows Python launcher. Check "py -3.12 --version" in a new terminal.
3. Double-click Start-Windows.bat. On the first launch, keep the terminal open while Python downloads dependencies. No separate database server, Java or Node installation is needed to run the app.
4. Visit http://127.0.0.1:8000 if the browser does not open. Click Create account, register with a valid email format and a unique passphrase of 15–128 characters, then sign in. No user is pre-created.
5. Stop the server with Ctrl+C. Run the same file to reopen. If port 8000 is busy, set $env:FOLIO_PORT="8090" in PowerShell before running .\Start-Windows.bat.

### Manual PowerShell alternative

Run from the folder containing run.py.

    py -3.12 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv\Scripts\python.exe run.py

### Linux or macOS

    python3.12 -m venv .venv
    .venv/bin/python -m pip install -r requirements.txt
    .venv/bin/python run.py

## Try the application

- Start with 100000 INR, 3 years, Moderate, and TCS, INFY, RELIANCE. Choose Sample data for repeatable synthetic prices or Yahoo Finance for external historical data. Click Load price history. Only symbols go to the market provider.
- Successful loads save the settings to your account. Returning to an account configured for Yahoo requires clicking Load again. Prices are fetched on demand. A partial failure identifies unavailable symbols. No automatic substitution with simulated data occurs.
- Change the active symbol, hover over the chart and compare the close with the first close of the displayed period. 1M, 3M and 6M show up to 21, 63 and 126 trading sessions respectively. The price table and CSV use the selected period. Sample dates are weekdays and may include exchange holidays.
- Sign out, refresh and confirm the login screen returns. Register a second user to verify separate preferences. No email verification, password reset or third-party sign-in is included.
- This phase does not perform predictions, agent orchestration, ranking, optimization, backtesting or trading. Amount, risk and horizon are settings for later phases.

## Local storage and security

The first launch creates backend/data/portfolio.db. This edition uses a new database. It does not import existing H2 accounts or settings. Keep your previous application folder intact and register once in the SQLite edition.

SQLite stores email addresses and settings without file encryption. Keep the database in a private folder. Stop the app before backing up portfolio.db. Never share the data directory or commit it. Set FOLIO_DATA to choose a different private folder.

Passwords use Argon2id with per-password salts. Only a token digest is stored for each server-side session. HttpOnly, SameSite=Strict cookies expire after eight hours. Logout revokes the current session. POST requests require a same-origin custom header. Per-IP limits are local to the running process. Login permits 10 attempts per minute and registration permits 6. Use one process only.

This is a loopback-only academic build. HTTP cookies gain the Secure flag under HTTPS. Do not expose the development server publicly. A hosted deployment needs separate HTTPS, host, secret storage and rate limiting configuration and security review.

## Development

Edit frontend/main.jsx and style.css. With Node 22.12+ or 24, run npm ci and npm run build from frontend. Restart run.py to serve the new dist. For hot reload with the backend on its default port, run npm run dev and open the printed 127.0.0.1 address.

From the project root with the virtual environment activated, run the following. The tests use temporary SQLite databases and require no market connection.

    python -m pip install -r requirements-test.txt
    python -m pytest -q -p no:faulthandler

If dependency installation is interrupted, run the launcher again. If changing Python versions, recreate only the .venv directory. Keep backend/data intact.

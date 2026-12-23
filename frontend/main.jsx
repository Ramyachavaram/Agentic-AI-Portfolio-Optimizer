import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ArrowRight,
  LogOut,
  SlidersHorizontal,
  ChartSpline,
  Download,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import "./style.css";

async function api(route, body) {
  const r = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Folio": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(new Error(data.detail || "Please retry."), {
      status: r.status,
    });
  return data;
}
function Brand() {
  return (
    <b className="brand">
      <svg width="35" height="35" viewBox="0 0 36 36" fill="currentColor">
        <path d="M2 34V19l8-5v20zm12 0V12l8-5v27zm12 0V5l8-5v34z" />
      </svg>
      Folio
    </b>
  );
}
function Artwork() {
  return (
    <svg
      viewBox="0 0 680 440"
      width="100%"
      preserveAspectRatio="none"
      className="art"
      aria-hidden="true"
    >
      {Array.from({ length: 38 }, (_, i) => (
        <path
          key={i}
          d={`M-30 ${310 + i * 4} C120 ${280 + i * 8} 140 ${90 + i * 10} 295 ${176 + i * 6} S540 ${45 + i * 12} 740 ${18 + i * 5}`}
          fill="none"
          stroke="#d3fa81"
          opacity={0.86 - i * 0.019}
          strokeWidth={i ? 1 : 3}
        />
      ))}
      <circle cx="295" cy="176" r="13" fill="#d3fa8140" />
      <circle cx="295" cy="176" r="6" fill="#dcff95" />
    </svg>
  );
}
function Password({ label, name, auto }) {
  const [show, set] = useState(false);
  return (
    <>
      <label htmlFor={name}>{label}</label>
      <div className="control">
        <LockKeyhole />
        <input
          id={name}
          name={name}
          type={show ? "text" : "password"}
          required
          minLength={15}
          maxLength={128}
          autoComplete={auto}
          placeholder={
            name === "confirm" ? "Repeat your password" : "Enter your password"
          }
        />
        <button
          type="button"
          aria-label={(show ? "Hide " : "Show ") + label}
          onClick={() => set(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </>
  );
}
function Auth({ enter }) {
  const [register, toggle] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [note, notify] = useState(""),
    [email, setEmail] = useState("");
  async function submit(e) {
    e.preventDefault();
    fail("");
    notify("");
    const form = e.currentTarget,
      data = Object.fromEntries(new FormData(form));
    if (register && data.password !== data.confirm)
      return fail("Passwords must match.");
    wait(true);
    try {
      if (register) {
        await api("register", data);
        toggle(false);
        notify("Account created. Sign in with your new password.");
      } else enter(await api("login", data));
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="auth">
      <aside>
        <Brand />
        <div className="pitch">
          <span className="cap">INVESTMENT WORKSPACE</span>
          <h1>
            Explore the market.
            <br />
            <em>Build your plan.</em>
          </h1>
          <p>
            Set your preferences and compare historical prices for the stocks
            you follow.
          </p>
        </div>
        <Artwork />
      </aside>
      <section>
        <form onSubmit={submit} key={String(register)}>
          <div className="mobile">
            <Brand />
          </div>
          <h2>{register ? "Create your account" : "Welcome back"}</h2>
          <p>
            {register
              ? "Start with an email and a private passphrase."
              : "Sign in to your investment workspace."}
          </p>
          {note && (
            <div className="notice" role="status">
              {note}
            </div>
          )}
          <label htmlFor="email">Email address</label>
          <div className="control">
            <Mail />
            <input
              type="email"
              id="email"
              name="email"
              required
              maxLength="254"
              placeholder="you@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Password
            label="Password"
            name="password"
            auto={register ? "new-password" : "current-password"}
          />
          {register && (
            <>
              <small>Use 15–128 characters. Try four unrelated words.</small>
              <Password
                label="Confirm password"
                name="confirm"
                auto="new-password"
              />
            </>
          )}
          {error && <div role="alert">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            <ArrowRight />
          </button>
          <div className="switch">
            {register ? "Already have an account?" : "New to Folio?"}{" "}
            <button
              disabled={busy}
              type="button"
              onClick={() => {
                toggle(!register);
                fail("");
                notify("");
              }}
            >
              {register ? "Sign in" : "Create account"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
const money = (n) =>
  "₹" +
  n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const date = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
const columns = [
  "Date",
  "Open",
  "High",
  "Low",
  "Close",
  "Adj. close",
  "Volume",
];
function Chart({ series, symbol, source }) {
  const [range, set] = useState(126),
    [expanded, expand] = useState(false);
  const rows = series.slice(-range);
  const prices = rows.map(([day, , , , close]) => ({ day, close }));
  const latest = prices[prices.length - 1];
  const change = (latest.close / prices[0].close - 1) * 100;
  function download() {
    const url = URL.createObjectURL(
      new Blob([[columns, ...rows].map((r) => r.join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = symbol + "-" + source + "-" + range + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <div className="row price">
        <div>
          <small>Close · {date(latest.day)}</small>
          <div className="quote">
            {money(latest.close)}{" "}
            <span className={change < 0 ? "down" : "up"}>
              {change >= 0 ? "+" : ""}
              {change.toFixed(2)}%
            </span>
          </div>
        </div>
        <div className="tabs">
          {[21, 63, 126].map((v, i) => (
            <button
              key={v}
              aria-pressed={range === v}
              onClick={() => {
                set(v);
                expand(false);
              }}
            >
              {[1, 3, 6][i]}M
            </button>
          ))}
        </div>
      </div>
      <div
        className="plot"
        aria-label={symbol + " closing prices. Values available below."}
      >
        <ResponsiveContainer width="100%" height={250} minWidth={0}>
          <AreaChart
            data={prices}
            margin={{ left: 8, top: 12, right: 6, bottom: 2 }}
          >
            <defs>
              <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#51c69b" stopOpacity={0.36} />
                <stop offset="1" stopColor="#51c69b" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#dce7e2"
              strokeDasharray="5 5"
            />
            <XAxis
              dataKey="day"
              tickFormatter={date}
              tickLine={false}
              axisLine={false}
              minTickGap={30}
              interval="preserveStartEnd"
              tickMargin={8}
            />
            <YAxis
              orientation="right"
              width={70}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              tickFormatter={(v) =>
                v.toLocaleString("en-IN", { maximumFractionDigits: 2 })
              }
            />
            <Tooltip
              labelFormatter={date}
              formatter={(v) => [money(v), "Close"]}
              contentStyle={{ borderRadius: 10, border: "1px solid #dce7e2" }}
              cursor={{ stroke: "#81bfa6", strokeDasharray: "4 4" }}
            />
            <Area
              dataKey="close"
              type="linear"
              stroke="#008462"
              strokeWidth={2.5}
              fill="url(#shade)"
              isAnimationActive={false}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <small>
        Change since {date(rows[0][0])} · {rows.length} trading sessions
      </small>
      <div className="row tablehead">
        <h3>Price history</h3>
        <button onClick={download}>
          <Download />
          CSV
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {columns.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .reverse()
              .slice(0, expanded ? rows.length : 3)
              .map((r) => (
                <tr key={r[0]}>
                  {r.map((v, i) => (
                    <td key={i}>
                      {i === 0
                        ? date(v)
                        : i === 6
                          ? v.toLocaleString("en-IN")
                          : v.toFixed(2)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <button className="more" onClick={() => expand(!expanded)}>
        {expanded ? "Show fewer rows" : "View all " + rows.length + " rows"}
        <ChevronDown />
      </button>
    </>
  );
}
const initial = {
  amount: 100000,
  risk: "Moderate",
  years: 3,
  symbols: ["TCS.NS", "INFY.NS", "RELIANCE.NS"],
  source: "sample",
};
function Workspace({ account, leave }) {
  const [p, update] = useState(account.plan || initial),
    [symbols, type] = useState(p.symbols.join(", ")),
    [result, save] = useState(null),
    [active, select] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  function edit(key, value) {
    update({ ...p, [key]: value });
    save(null);
    fail("");
  }
  async function load(e) {
    e?.preventDefault();
    let names = symbols
      .toUpperCase()
      .trim()
      .split(/[,\s]+/)
      .map((n) => (n.includes(".") ? n : n + ".NS"));
    if (
      names.length > 10 ||
      new Set(names).size !== names.length ||
      names.some((n) => !/^[A-Z0-9][A-Z0-9&-]{0,19}\.NS$/.test(n))
    )
      return fail("Enter 1–10 distinct NSE symbols separated by commas.");
    wait(true);
    fail("");
    save(null);
    try {
      let obj = await api("history", { ...p, symbols: names });
      select(names.find((n) => obj[n].length));
      save(obj);
    } catch (err) {
      if (err.status === 401) leave();
      else fail(err.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (p.source === "sample") load();
  }, []);
  async function logout() {
    try {
      await api("logout", {});
      leave();
    } catch {
      fail("Sign out failed. Please reconnect and retry.");
    }
  }
  const missing =
    result && Object.keys(result).filter((n) => !result[n].length);
  return (
    <>
      <header>
        <div className="wrap row">
          <Brand />
          <div className="row user">
            <span>{account.email}</span>
            <button onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="row title">
          <div>
            <h2>Investment workspace</h2>
            <p>Set your preferences and explore NSE price history in INR.</p>
          </div>
          <span className="secure">
            <ShieldCheck />
            Private workspace
          </span>
        </div>
        <div className="grid">
          <form className="card setup" onSubmit={load}>
            <h3>
              <SlidersHorizontal />
              Investment setup
            </h3>
            <fieldset disabled={busy}>
              <label htmlFor="amount">Investment amount</label>
              <div className="control">
                <b>₹</b>
                <input
                  type="number"
                  id="amount"
                  required
                  min={1}
                  max={1000000000}
                  value={p.amount}
                  onChange={(e) =>
                    edit("amount", e.target.value === "" ? "" : +e.target.value)
                  }
                />
                <small>INR</small>
              </div>
              <label htmlFor="years">Time horizon</label>
              <select
                id="years"
                value={p.years}
                onChange={(e) => edit("years", +e.target.value)}
              >
                {Array.from({ length: 30 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} year{i ? "s" : ""}
                  </option>
                ))}
              </select>
              <label>Risk preference</label>
              <div className="tabs">
                {["Low", "Moderate", "High"].map((r) => (
                  <button
                    type="button"
                    key={r}
                    aria-pressed={p.risk === r}
                    onClick={() => edit("risk", r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <label htmlFor="symbols">Stock symbols</label>
              <textarea
                id="symbols"
                maxLength={250}
                required
                value={symbols}
                onChange={(e) => {
                  type(e.target.value);
                  save(null);
                  fail("");
                }}
              />
              <small>Up to 10 NSE symbols, separated by commas.</small>
              <label htmlFor="source">Data source</label>
              <select
                id="source"
                value={p.source}
                onChange={(e) => edit("source", e.target.value)}
              >
                <option value="sample">Sample data · offline</option>
                <option value="yahoo">Yahoo Finance · historical</option>
              </select>
              <button className="primary">
                {busy ? "Loading prices…" : "Load price history"}
                <ArrowRight />
              </button>
            </fieldset>
            <small>Successful loads save your settings to this account.</small>
          </form>
          <section className="card market">
            <div className="row">
              <h3>
                <ChartSpline />
                Price explorer
              </h3>
              <span className="badge">
                {p.source === "sample" ? "Simulated prices" : "Yahoo Finance"}
              </span>
            </div>
            {error && <div role="alert">{error}</div>}
            {result ? (
              <>
                {missing.length > 0 && (
                  <div role="alert">
                    No valid history for {missing.join(", ")}. Check the symbols
                    and retry.
                  </div>
                )}
                <div className="stocks">
                  {Object.entries(result)
                    .filter(([, v]) => v.length)
                    .map(([n, v]) => (
                      <button
                        key={n}
                        aria-pressed={active === n}
                        onClick={() => select(n)}
                      >
                        {n.replace(".NS", "")}
                      </button>
                    ))}
                </div>
                <Chart
                  key={active}
                  series={result[active]}
                  symbol={active}
                  source={p.source}
                />
              </>
            ) : (
              <div className="empty">
                <ChartSpline size={50} />
                <h3>
                  {busy ? "Retrieving daily prices…" : "Ready to explore"}
                </h3>
                <p>
                  {busy
                    ? "Validating each stock’s history."
                    : "Choose Load price history to display your chart."}
                </p>
              </div>
            )}
          </section>
        </div>
        <footer>
          Historical exploration only. The investment settings are saved for
          later analysis and do not influence historical prices.
        </footer>
      </main>
    </>
  );
}
function App() {
  const [account, set] = useState(undefined),
    [error, fail] = useState(false);
  useEffect(() => {
    api("me")
      .then(set)
      .catch((e) => (e.status === 401 ? set(null) : fail(true)));
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  useEffect(() => {
    if (!account) return;
    const verify = () =>
      api("me")
        .then((u) => {
          if (u.email !== account.email) location.reload();
        })
        .catch((e) => {
          if (e.status === 401) set(null);
        });
    const id = setInterval(verify, 60000);
    window.addEventListener("focus", verify);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", verify);
    };
  }, [account]);
  if (error)
    return (
      <p className="empty">
        Cannot reach Folio. Start the backend and refresh.
      </p>
    );
  if (account === undefined) return <p className="empty">Opening Folio…</p>;
  return account ? (
    <Workspace account={account} leave={() => set(null)} />
  ) : (
    <Auth enter={set} />
  );
}
createRoot(document.getElementById("root")).render(<App />);

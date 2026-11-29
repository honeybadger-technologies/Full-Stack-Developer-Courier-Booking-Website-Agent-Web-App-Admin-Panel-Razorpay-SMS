"use client";
// A reusable auth form. One form, used by the customer, agent, and admin sign-ins; a separate
// register form for self-service customer sign-up. Each posts to a server action and redirects.

import { useState } from "react";
import { signIn, registerCustomer } from "@/lib/actions/auth";

export function LoginForm({ title, onDone = "/dashboard" }: { title: string; onDone?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn(email, password);
    setBusy(false);
    if (res.ok) {
      // A server action updated the cookie; refresh to pick up the session.
      window.location.assign(onDone);
    } else {
      setError(res.error ?? "Sign-in failed");
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>{title}</h3>
      <label className="field">
        <span>Email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>Password</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <button className="btn" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
    </form>
  );
}

export function RegisterForm({ onDone = "/dashboard" }: { onDone?: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await registerCustomer({ name, email, phone, password });
    setBusy(false);
    if (res.ok) {
      setOk(true);
    } else {
      setError(res.error ?? "Registration failed");
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>Create your account</h3>
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label className="field">
        <span>Email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>Phone (for SMS)</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91…" required />
      </label>
      <label className="field">
        <span>Password</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <button className="btn" disabled={busy}>
        {busy ? "Creating…" : "Create account"}
      </button>
      {ok && <p style={{ color: "green" }}>Account created. Please sign in.</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
    </form>
  );
}

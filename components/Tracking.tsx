"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCheck, FileSearch } from "lucide-react";
import { Progress } from "./Progress";
import { customerStage, type TrackingResult } from "@/lib/customer";
import { displayDay } from "@/lib/calendar";
import { ApiError, postJson } from "./client";
import { Brand } from "./Brand";

export function Tracking({ demo = false }: { demo?: boolean }) {
  const referenceField = useRef<HTMLInputElement>(null);
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function clearLookup() {
    active.current?.abort();
    setResult(null);
    setError("");
    setPending(false);
  }
  async function lookup(event: FormEvent) {
    event.preventDefault();
    clearLookup();
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    try {
      const data = await postJson<TrackingResult>(
        "/api/track",
        { reference, email },
        controller.signal,
      );
      if (!controller.signal.aborted) setResult(data);
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err instanceof ApiError ? err.message : "Could not look up your order. Try again.",
        );
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return (
    <div className="tracking-page">
      <header className="tracking-bar">
        <Brand />
        <Link href={demo ? "/demo" : "/"} prefetch={false}>
          {demo ? "Back to Demo" : "Staff workspace"} <ArrowUpRight size={15} />
        </Link>
      </header>
      <main className="tracking-main">
        <div className="tracking-heading">
          <span className="tracking-symbol">
            <FileSearch size={25} />
          </span>
          <h1>Track your order</h1>
          <p>Enter the reference and email address used for your document order.</p>
        </div>
        <div className="tracking-card">
          <form className="tracking-form" onSubmit={lookup}>
            <label>
              Order reference
              <input
                required
                ref={referenceField}
                maxLength={64}
                value={reference}
                placeholder="PT-1001"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) => {
                  clearLookup();
                  setReference(e.target.value);
                }}
              />
            </label>
            <label>
              Email address
              <input
                required
                type="email"
                maxLength={254}
                autoComplete="email"
                value={email}
                placeholder="you@example.com"
                onChange={(e) => {
                  clearLookup();
                  setEmail(e.target.value);
                }}
              />
            </label>
            <button className="primary" disabled={pending}>
              {pending ? "Looking up…" : "Track order"}
              <ArrowRight size={16} />
            </button>
          </form>
          {error && (
            <p className="lookup-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <section aria-live="polite">
          {result && (
            <article className="tracking-card result-card">
              <div className="result-top">
                <span className="overline">{result.reference}</span>
                <span>{result.service}</span>
              </div>
              <h2>
                {result.status === "Delivered" && <CheckCheck size={22} />} {result.progress}
              </h2>
              <Progress stage={customerStage(result.progress)}/>
              <p>{result.nextStep}</p>
              {result.status === "At risk" && <p>The estimated service date is approaching.</p>}
              {result.status === "On track" && <p>The order is within its service estimate.</p>}
              {result.status === "Late" && (
                <p className="notice">
                  The service estimate has passed. A revised completion date is unavailable.
                </p>
              )}
              <div className="estimate">
                <span>Estimated service date</span>
                <strong>{displayDay(result.estimatedDue, true)}</strong>
              </div>
              <button className="secondary track-another" onClick={() => { clearLookup(); setReference(""); setEmail(""); referenceField.current?.focus(); }}>Track another order</button>
            </article>
          )}
        </section>
      </main>
    </div>
  );
}

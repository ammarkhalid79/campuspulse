"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Verification = {
  certificate_number: string;
  student_name: string;
  event_title: string;
  event_date: string;
  issued_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function VerifyCertificate() {
  const [certificateNumber, setCertificateNumber] = useState("");
  const [certificate, setCertificate] = useState<Verification | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const number = certificateNumber.trim();
    if (!number) return;

    setLoading(true);
    setError("");
    setCertificate(null);
    setNotFound(false);
    const { data, error: requestError } = await createClient().rpc("verify_certificate", {
      p_certificate_number: number,
    });
    if (requestError) {
      setError(`Could not verify the certificate: ${requestError.message}`);
    } else {
      const result = (data as Verification[] | null)?.[0] ?? null;
      setCertificate(result);
      setNotFound(!result);
    }
    setLoading(false);
  }

  return (
    <main className="verify-page">
      <section>
        <Link href="/" className="eyebrow">UniVerse · Certificate verification</Link>
        <h1>Verify a certificate</h1>
        <p>Enter the certificate number to confirm its recipient and event.</p>
        <form className="certificate-verify-form" onSubmit={verify}>
          <label htmlFor="certificate-number">Certificate number</label>
          <input
            id="certificate-number"
            value={certificateNumber}
            onChange={(event) => setCertificateNumber(event.target.value)}
            placeholder="Enter certificate ID"
            required
          />
          <button className="button button-primary" disabled={loading}>{loading ? "Checking…" : "Verify certificate"}</button>
        </form>
        {error && <p className="dashboard-alert" role="alert">{error}</p>}
        {notFound && <p className="dashboard-alert" role="status">No certificate was found with that number.</p>}
        {certificate && (
          <>
            <span className="verified-mark" aria-label="Verified">✓</span>
            <span className="eyebrow">Certificate verified</span>
            <div className="verify-details">
              <p><small>Student</small><strong>{certificate.student_name}</strong></p>
              <p><small>Event</small><strong>{certificate.event_title}</strong></p>
              <p><small>Date</small><strong>{formatDate(certificate.event_date)}</strong></p>
              <p><small>Certificate ID</small><strong>{certificate.certificate_number}</strong></p>
              <p><small>Issued</small><strong>{formatDate(certificate.issued_at)}</strong></p>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

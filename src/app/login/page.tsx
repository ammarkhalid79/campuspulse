"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, GraduationCap, LockKeyhole } from "lucide-react";

export default function LoginPage() {
  const [loading,setLoading]=useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    window.setTimeout(()=>setLoading(false),800);
  }
  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Welcome back</h1><p>Sign in to manage events and stay connected with campus life.</p></div></section>
      <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
        <div><span className="eyebrow">University account</span><h2>Log in</h2></div>
        <label>Email address<input type="email" name="email" placeholder="student@university.edu" required /></label>
        <label>Password<div className="password-input"><LockKeyhole size={16}/><input type="password" name="password" placeholder="Enter your password" required /></div></label>
        <div className="form-row"><label className="check"><input type="checkbox"/> Remember me</label><Link href="/forgot-password">Forgot password?</Link></div>
        <button className="button button-primary auth-submit" disabled={loading} type="submit">{loading?"Signing in...":"Log in"}<ArrowRight size={17}/></button>
        <p className="auth-switch">New to UniVerse? <Link href="/register">Create an account</Link></p>
      </form></section>
    </main>
  );
}

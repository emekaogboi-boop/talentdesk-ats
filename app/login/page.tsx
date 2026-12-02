import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Staff login · TalentDesk" };

export default function LoginPage() {
  return (
    <main className="hero-bg flex min-h-screen w-full items-center justify-center px-4 py-10 sm:px-6">
      <LoginForm />
    </main>
  );
}

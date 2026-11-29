import { LoginForm } from "@/lib/ui/auth";

export default function CustomerLogin() {
  return (
    <div>
      <LoginForm title="Sign in" onDone="/dashboard" />
      <p className="muted">
        New here? <a href="/register">Create an account</a>
      </p>
    </div>
  );
}

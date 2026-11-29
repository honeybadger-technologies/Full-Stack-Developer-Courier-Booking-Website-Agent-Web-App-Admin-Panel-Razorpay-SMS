import { defineConfig } from "vitest/config";

// The coverage gate measures the framework-agnostic, I/O-free core: pricing, the lifecycle
// machine, weight reconciliation, the notification plan + idempotent dispatch, the QR contract,
// the document content, the Excel parser, money, and the payment signature/reconciliation + the
// DomainService that composes them. The I/O boundary — Supabase, the session/auth layer, the
// mock|live adapters, the server actions, the composition root, the UI, and the SDK/network
// clients (LiveRazorpay, MSG91, SMTP) — is verified by typecheck + `next build` + the end-to-end
// demo (scripts/demo-flow.ts) and the manual e2e in docs/handover.md, not unit-tested.
export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: [
        "lib/money/**/*.ts",
        "lib/pricing/**/*.ts",
        "lib/status/**/*.ts",
        "lib/recalc/**/*.ts",
        "lib/notify/plan.ts",
        "lib/notify/notifier.ts",
        "lib/india-post/track.ts",
        "lib/qr/**/*.ts",
        "lib/documents/**/*.ts",
        "lib/excel/**/*.ts",
        "lib/razorpay/signature.ts",
        "lib/razorpay/reconcile.ts",
        "lib/domain/**/*.ts"
      ],
      exclude: ["lib/**/*.test.ts", "lib/**/index.ts"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 }
    }
  }
});

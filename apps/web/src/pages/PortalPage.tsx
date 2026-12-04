import {
  CheckCircle2,
  FileText,
  KeyRound,
  Receipt,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Skeleton } from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { ATTACHMENT_KIND_LABELS, PIN_RE, formatBytes } from "../lib/doc-status";
import { formatDate, formatKes } from "../lib/format";
import {
  useAcceptPortalVoucher,
  usePortal,
  useRequestPortalOtp,
  useSubmitPortalEtims,
  useUpdatePortalProfile,
  useUploadPortalDocument,
} from "../lib/hooks/usePortal";

type PortalStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_LABELS: ReadonlyArray<{ step: PortalStep; label: string }> = [
  { step: 1, label: "Welcome" },
  { step: 2, label: "Details" },
  { step: 3, label: "Documents" },
  { step: 4, label: "Vouchers" },
  { step: 5, label: "eTIMS" },
  { step: 6, label: "Done" },
];

export default function PortalPage() {
  const { token = "" } = useParams<{ token: string }>();
  const toast = useToast();

  const portalQuery = usePortal(token);
  const updateProfile = useUpdatePortalProfile(token);
  const uploadDoc = useUploadPortalDocument(token);
  const requestOtp = useRequestPortalOtp(token);
  const acceptVoucher = useAcceptPortalVoucher(token);
  const submitEtims = useSubmitPortalEtims(token);

  const [step, setStep] = useState<PortalStep>(1);
  const [consentChecked, setConsentChecked] = useState(false);

  // Step 2: profile fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [kraPin, setKraPin] = useState("");
  const [nationalIdInput, setNationalIdInput] = useState("");
  const [etimsReady, setEtimsReady] = useState(false);

  // Step 3: docs
  const [uploadKind, setUploadKind] = useState<"PIN_CERT" | "SUPPLIER_ID">(
    "SUPPLIER_ID",
  );

  // Step 4: voucher acceptance OTP state per voucher id
  const [activeVoucherId, setActiveVoucherId] = useState<string | null>(null);
  const [devOtpByVoucher, setDevOtpByVoucher] = useState<
    Record<string, string>
  >({});
  const [otpCode, setOtpCode] = useState("");
  const [acceptedByName, setAcceptedByName] = useState("");

  // Step 5: eTIMS submission
  const [selectedExpenseId, setSelectedExpenseId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");

  const data = portalQuery.data;

  useEffect(() => {
    if (!data) return;
    setName(data.supplier.name);
    setEmail(data.supplier.email ?? "");
    setKraPin(data.supplier.kraPin ?? "");
    setEtimsReady(data.supplier.etimsReady);
    setConsentChecked(Boolean(data.supplier.consentAt));
    setAcceptedByName((prev) => prev || data.supplier.name);
    if (!selectedExpenseId) {
      const firstUnlinked = data.expenses.find((e) => !e.etimsVerifiedAt);
      if (firstUnlinked) setSelectedExpenseId(firstUnlinked.id);
    }
  }, [data, selectedExpenseId]);

  if (portalQuery.isLoading) {
    return (
      <div className="min-h-screen bg-bg px-4 py-8">
        <div className="mx-auto max-w-120 space-y-4">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (portalQuery.isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
        <main className="w-full max-w-120 rounded-xl border border-border bg-surface p-6 text-center shadow-sm">
          <ShieldCheck className="mx-auto size-10 text-muted" aria-hidden />
          <h1 className="mt-4 text-xl font-bold text-text">Link unavailable</h1>
          <p className="mt-2 text-base text-muted">
            {portalQuery.error instanceof Error
              ? portalQuery.error.message
              : "This link is not valid or has expired."}
          </p>
          <p className="mt-4 text-sm text-muted">
            Ask the business that invited you to send a fresh supplier portal
            link.
          </p>
        </main>
      </div>
    );
  }

  async function handleConsentContinue() {
    if (!consentChecked) {
      toast.error(
        "Confirm your consent to share your details before continuing.",
      );
      return;
    }
    try {
      await updateProfile.mutateAsync({ consent: true });
      setStep(2);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save consent.",
      );
    }
  }

  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Enter your business or full name.");
      return;
    }
    if (kraPin.trim() && !PIN_RE.test(kraPin.trim())) {
      toast.error("KRA PIN should look like A012345678Z.");
      return;
    }

    try {
      await updateProfile.mutateAsync({
        name: name.trim(),
        email: email.trim() ? email.trim() : null,
        kraPin: kraPin.trim() ? kraPin.trim().toUpperCase() : null,
        ...(nationalIdInput.trim()
          ? { nationalId: nationalIdInput.trim() }
          : {}),
        etimsReady,
        consent: true,
      });
      setNationalIdInput("");
      toast.success("Details saved.");
      setStep(3);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save details.",
      );
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await uploadDoc.mutateAsync({ file, kind: uploadKind });
      toast.success(`${ATTACHMENT_KIND_LABELS[uploadKind]} uploaded.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload document.",
      );
    }
  }

  async function handleRequestOtp(voucherId: string) {
    try {
      const res = await requestOtp.mutateAsync(voucherId);
      setActiveVoucherId(voucherId);
      setOtpCode("");
      if (res.devOtp) {
        setDevOtpByVoucher((prev) => ({ ...prev, [voucherId]: res.devOtp! }));
      }
      toast.success("6-digit code sent via SMS.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not request code.",
      );
    }
  }

  async function handleAcceptVoucher(voucherId: string) {
    if (!/^[0-9]{6}$/.test(otpCode.trim())) {
      toast.error("Enter the 6-digit verification code.");
      return;
    }
    if (acceptedByName.trim().length < 2) {
      toast.error("Enter your full name to accept this voucher.");
      return;
    }

    try {
      await acceptVoucher.mutateAsync({
        voucherId,
        code: otpCode.trim(),
        acceptedByName: acceptedByName.trim(),
      });
      setActiveVoucherId(null);
      setOtpCode("");
      toast.success("Payment voucher accepted.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not accept voucher.",
      );
    }
  }

  async function handleSubmitEtims(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedExpenseId) {
      toast.error("Select an expense to link.");
      return;
    }
    if (!invoiceNo.trim()) {
      toast.error("Enter your eTIMS invoice number.");
      return;
    }
    try {
      await submitEtims.mutateAsync({
        expenseId: selectedExpenseId,
        invoiceNo: invoiceNo.trim(),
      });
      setInvoiceNo("");
      setSelectedExpenseId("");
      toast.success("eTIMS invoice verified and linked.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not verify eTIMS invoice.",
      );
    }
  }

  const pendingVouchers = data.vouchers.filter((v) => v.status === "ISSUED");
  const acceptedVouchers = data.vouchers.filter((v) => v.status === "ACCEPTED");
  const unlinkedExpenses = data.expenses.filter((e) => !e.etimsVerifiedAt);

  return (
    <div className="min-h-screen bg-bg text-base text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-120 items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              Risiti Supplier Portal
            </p>
            <p className="text-base font-bold text-text">
              {data.organization.name}
            </p>
          </div>
          <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-muted">
            Step {step} of 6
          </span>
        </div>

        <nav
          aria-label="Portal steps"
          className="mx-auto flex max-w-120 gap-1 overflow-x-auto px-4 pb-3"
        >
          {STEP_LABELS.map((item) => {
            const active = step === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setStep(item.step)}
                className={`min-h-11 shrink-0 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                  active
                    ? "bg-primary text-white dark:text-bg"
                    : "bg-surface-2 text-muted hover:text-text"
                }`}
              >
                {item.step}. {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-120 space-y-5 px-4 py-6">
        {data.demoMode && (
          <div
            role="note"
            className="rounded-lg bg-warning-bg p-3 text-sm font-medium text-warning inset-ring inset-ring-warning/20"
          >
            Demo mode: no real SMS or KRA calls are made.
          </div>
        )}
        {step === 1 && (
          <section className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm">
            <h1 className="text-2xl font-bold tracking-tight">
              Hello, {data.supplier.name}
            </h1>
            <p className="text-base text-muted">
              <strong className="text-text">{data.organization.name}</strong>{" "}
              uses Risiti to keep clear tax and payment records for work done
              together.
            </p>
            <div className="rounded-lg bg-surface-2/70 p-3.5 text-sm text-text">
              <p className="font-medium">
                What you can do here (takes 2 minutes):
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                <li>Confirm your name, KRA PIN, or National ID</li>
                <li>Upload your ID card or KRA PIN certificate</li>
                <li>Accept payment vouchers with an SMS code</li>
                <li>Submit eTIMS invoice numbers (if registered)</li>
              </ul>
            </div>

            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 text-sm">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 size-5 shrink-0 accent-primary"
              />
              <span>
                I consent to sharing my identity details, uploaded documents,
                and voucher confirmations with{" "}
                <strong>{data.organization.name}</strong>.
              </span>
            </label>

            <Button
              type="button"
              size="lg"
              className="w-full"
              loading={updateProfile.isPending}
              onClick={() => void handleConsentContinue()}
            >
              Continue
            </Button>
          </section>
        )}

        {step === 2 && (
          <form
            onSubmit={handleSaveDetails}
            className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm"
          >
            <div>
              <h1 className="text-xl font-bold">Confirm your details</h1>
              <p className="text-sm text-muted">
                Phone on file: {data.supplier.phone}
              </p>
            </div>

            <Input
              label="Full name or business name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Email address (optional)"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="KRA PIN (optional)"
              placeholder="A012345678Z"
              value={kraPin}
              onChange={(e) => setKraPin(e.target.value.toUpperCase())}
              hint="Format: A or P, 9 digits, 1 letter."
            />
            <Input
              label={
                data.supplier.hasNationalId
                  ? `National ID (on file: ${data.supplier.nationalIdMasked})`
                  : "National ID (optional)"
              }
              placeholder="Enter only to add or update"
              value={nationalIdInput}
              onChange={(e) => setNationalIdInput(e.target.value)}
            />

            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border p-3.5 text-sm">
              <input
                type="checkbox"
                checked={etimsReady}
                onChange={(e) => setEtimsReady(e.target.checked)}
                className="size-5 shrink-0 accent-primary"
              />
              <span>I am registered and issue KRA eTIMS invoices</span>
            </label>

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setStep(1)}
              >
                Back
              </Button>
              <Button
                type="submit"
                size="lg"
                className="flex-1"
                loading={updateProfile.isPending}
              >
                Save & continue
              </Button>
            </div>
          </form>
        )}

        {step === 3 && (
          <section className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm">
            <div>
              <h1 className="text-xl font-bold">Upload documents</h1>
              <p className="text-sm text-muted">
                PDF, JPG, or PNG up to 5 MB. This helps verify your payment
                records.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(["SUPPLIER_ID", "PIN_CERT"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setUploadKind(kind)}
                  className={`min-h-12 cursor-pointer rounded-lg border px-3 text-sm font-medium transition-colors ${
                    uploadKind === kind
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-surface text-text"
                  }`}
                >
                  {ATTACHMENT_KIND_LABELS[kind]}
                </button>
              ))}
            </div>

            <label className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary/50 bg-primary-soft/40 px-4 text-base font-medium text-primary hover:bg-primary-soft/70">
              <Upload className="size-5" aria-hidden />
              <span>
                {uploadDoc.isPending
                  ? "Uploading..."
                  : `Upload ${ATTACHMENT_KIND_LABELS[uploadKind]}`}
              </span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                disabled={uploadDoc.isPending}
                onChange={handleFileSelect}
                className="sr-only"
              />
            </label>

            {data.attachments.length > 0 && (
              <ul className="space-y-2">
                {data.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-2/40 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text">
                        {att.fileName}
                      </p>
                      <p className="text-xs text-muted">
                        {ATTACHMENT_KIND_LABELS[att.kind]} ·{" "}
                        {formatBytes(att.sizeBytes)}
                      </p>
                    </div>
                    <CheckCircle2
                      className="size-5 shrink-0 text-success"
                      aria-hidden
                    />
                  </li>
                ))}
              </ul>
            )}

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setStep(2)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="lg"
                className="flex-1"
                onClick={() => setStep(4)}
              >
                Continue
              </Button>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm">
            <div>
              <h1 className="text-xl font-bold">Payment vouchers</h1>
              <p className="text-sm text-muted">
                Review and sign payment vouchers issued to you using an SMS
                verification code.
              </p>
            </div>

            {data.vouchers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
                No payment vouchers issued yet.
              </div>
            ) : (
              <div className="space-y-4">
                {data.vouchers.map((voucher) => {
                  const isOpen = activeVoucherId === voucher.id;
                  const demoOtp = devOtpByVoucher[voucher.id];

                  return (
                    <article
                      key={voucher.id}
                      className="space-y-3 rounded-lg border border-border p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-text">
                            {voucher.number}
                          </p>
                          <p className="text-sm text-muted">
                            {voucher.expenseDescription} ·{" "}
                            {formatDate(voucher.expenseDate)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            voucher.status === "ACCEPTED"
                              ? "bg-success-bg text-success"
                              : "bg-warning-bg text-warning"
                          }`}
                        >
                          {voucher.status === "ACCEPTED"
                            ? "Accepted"
                            : "Awaiting acceptance"}
                        </span>
                      </div>

                      <dl className="grid grid-cols-3 gap-2 rounded-md bg-surface-2/60 p-2.5 text-xs">
                        <div>
                          <dt className="text-muted">Gross</dt>
                          <dd className="money mt-0.5 font-medium text-text">
                            {formatKes(voucher.grossAmount)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">WHT</dt>
                          <dd className="money mt-0.5 font-medium text-text">
                            {formatKes(voucher.whtAmount)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted">Net payable</dt>
                          <dd className="money mt-0.5 font-bold text-text">
                            {formatKes(voucher.netPayable)}
                          </dd>
                        </div>
                      </dl>

                      {voucher.status === "ACCEPTED" ? (
                        <p className="flex items-center gap-2 text-sm text-success">
                          <CheckCircle2
                            className="size-4 shrink-0"
                            aria-hidden
                          />
                          Accepted by {voucher.acceptedByName} on{" "}
                          {voucher.acceptedAt
                            ? formatDate(voucher.acceptedAt)
                            : "—"}
                        </p>
                      ) : !isOpen ? (
                        <Button
                          type="button"
                          size="lg"
                          className="w-full"
                          loading={requestOtp.isPending}
                          onClick={() => void handleRequestOtp(voucher.id)}
                        >
                          <KeyRound className="size-4" aria-hidden /> Request
                          SMS code to accept
                        </Button>
                      ) : (
                        <div className="space-y-3 border-t border-border pt-3">
                          {demoOtp && (
                            <div className="rounded-md bg-warning-bg p-3 text-sm text-warning inset-ring inset-ring-warning/20">
                              Demo SMS code (dev mode):{" "}
                              <strong className="font-mono">{demoOtp}</strong>
                            </div>
                          )}
                          <Input
                            label="6-digit SMS code"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="000000"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                          />
                          <Input
                            label="Your full name"
                            value={acceptedByName}
                            onChange={(e) => setAcceptedByName(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="lg"
                              className="flex-1"
                              loading={requestOtp.isPending}
                              onClick={() => void handleRequestOtp(voucher.id)}
                            >
                              Resend code
                            </Button>
                            <Button
                              type="button"
                              size="lg"
                              className="flex-1"
                              loading={acceptVoucher.isPending}
                              onClick={() =>
                                void handleAcceptVoucher(voucher.id)
                              }
                            >
                              Accept voucher
                            </Button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setStep(3)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="lg"
                className="flex-1"
                onClick={() => setStep(5)}
              >
                Continue
              </Button>
            </div>
          </section>
        )}

        {step === 5 && (
          <section className="space-y-4 rounded-xl border border-border bg-surface p-5 shadow-sm">
            <div>
              <h1 className="text-xl font-bold">eTIMS invoice (optional)</h1>
              <p className="text-sm text-muted">
                If you issued a KRA eTIMS tax invoice for any transaction below,
                verify it here.
              </p>
            </div>

            {unlinkedExpenses.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
                All expenses with {data.organization.name} already have verified
                eTIMS invoices (or none are pending).
              </div>
            ) : (
              <form onSubmit={handleSubmitEtims} className="space-y-4">
                <div className="space-y-2">
                  <label
                    htmlFor="portal-expense"
                    className="block text-sm font-medium text-text"
                  >
                    Select expense
                  </label>
                  <select
                    id="portal-expense"
                    value={selectedExpenseId}
                    onChange={(e) => setSelectedExpenseId(e.target.value)}
                    className="h-12 w-full rounded-md border border-border bg-surface px-3 text-base text-text"
                  >
                    <option value="">Choose an expense...</option>
                    {unlinkedExpenses.map((exp) => (
                      <option key={exp.id} value={exp.id}>
                        {formatDate(exp.date)} — {exp.description} (
                        {formatKes(exp.amount)})
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="eTIMS invoice number"
                  placeholder="e.g. INV-2026-015"
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                />

                {submitEtims.error && (
                  <p
                    role="alert"
                    className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20"
                  >
                    {submitEtims.error instanceof Error
                      ? submitEtims.error.message
                      : "Verification failed."}
                  </p>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={submitEtims.isPending}
                >
                  <Receipt className="size-4" aria-hidden /> Verify & link
                  invoice
                </Button>
              </form>
            )}

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setStep(4)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="lg"
                className="flex-1"
                onClick={() => setStep(6)}
              >
                Finish
              </Button>
            </div>
          </section>
        )}

        {step === 6 && (
          <section className="space-y-4 rounded-xl border border-border bg-surface p-6 text-center shadow-sm">
            <CheckCircle2
              className="mx-auto size-12 text-success"
              aria-hidden
            />
            <h1 className="text-2xl font-bold">All set, thank you!</h1>
            <p className="text-base text-muted">
              Your updates have been saved and shared with{" "}
              <strong className="text-text">{data.organization.name}</strong>.
            </p>

            <dl className="grid grid-cols-3 gap-2 rounded-lg bg-surface-2/60 p-4 text-center text-sm">
              <div>
                <dt className="text-xs text-muted">Documents</dt>
                <dd className="mt-1 font-bold text-text">
                  {data.attachments.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Accepted vouchers</dt>
                <dd className="mt-1 font-bold text-text">
                  {acceptedVouchers.length}/{data.vouchers.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">eTIMS linked</dt>
                <dd className="mt-1 font-bold text-text">
                  {
                    data.expenses.filter((e) => Boolean(e.etimsVerifiedAt))
                      .length
                  }
                </dd>
              </div>
            </dl>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="flex-1"
                onClick={() => setStep(2)}
              >
                <FileText className="size-4" aria-hidden /> Review details
              </Button>
              {pendingVouchers.length > 0 && (
                <Button
                  type="button"
                  size="lg"
                  className="flex-1"
                  onClick={() => setStep(4)}
                >
                  Pending vouchers ({pendingVouchers.length})
                </Button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

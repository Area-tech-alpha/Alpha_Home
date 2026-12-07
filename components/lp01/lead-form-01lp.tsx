"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { submitLead01lp, type SubmitLead01lpResult } from "@/app/actions/submit-lead-01lp";
import type { LeadFormData01lp } from "@/lib/validation-01lp";
import FlagBR from "@/components/ui/flag-br";
import type PhoneFieldType from "@/components/lp01/phone-field-01lp";
import { content01lp } from "@/lib/content-01-lp";
import {
  FATURAMENTO_EXIGE_EXTRAS_01LP,
  TRACKING_KEYS_01LP,
  TRACKING_STORAGE_KEY_01LP,
  TRACKING_TTL_MS_01LP,
  type LeadTracking01lp,
} from "@/lib/lead-01lp-constants";

const { form } = content01lp;
const { fields } = form;

// Seletor de DDI e zod fora do JS inicial (mesma estratégia do form da home).
type PhoneFieldComponent = typeof PhoneFieldType;
let phoneFieldPromise: Promise<PhoneFieldComponent> | null = null;
function loadPhoneField() {
  phoneFieldPromise ??= import("@/components/lp01/phone-field-01lp").then((m) => m.default);
  return phoneFieldPromise;
}

// Campo provisório: só dígitos, espaço, parênteses, + e -; cabe "+55 (61) 99999-9999".
const PHONE_RAW_MAX = 20;
function sanitizePhone(raw: string) {
  return raw.replace(/[^\d\s()+-]/g, "").slice(0, PHONE_RAW_MAX);
}

function fallbackToE164(raw: string) {
  const digits = raw.replace(/\D/g, "");
  return digits ? `+55${digits}` : undefined;
}

function maskCNPJ(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function readCookie(name: string) {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

// First-touch: a primeira visita com parâmetros de campanha fica gravada por 30
// dias e não é sobrescrita por visitas seguintes. fbc/gcl_aw vêm dos cookies
// _fbc/_gcl_aw quando existirem; sem cookie, o fbc segue o formato do Meta
// (fb.1.<timestamp ms>.<fbclid>) a partir do fbclid da URL.
function readFirstTouch(): LeadTracking01lp {
  let stored: { at: number; tracking: LeadTracking01lp } | null = null;
  try {
    stored = JSON.parse(localStorage.getItem(TRACKING_STORAGE_KEY_01LP) ?? "null");
  } catch {
    stored = null;
  }
  const valid = stored && Date.now() - stored.at < TRACKING_TTL_MS_01LP ? stored.tracking : null;

  const fromUrl: LeadTracking01lp = {};
  const params = new URLSearchParams(window.location.search);
  for (const key of TRACKING_KEYS_01LP) {
    const value = params.get(key);
    if (value) fromUrl[key] = value;
  }
  if (fromUrl.fbclid && !fromUrl.fbc) fromUrl.fbc = `fb.1.${Date.now()}.${fromUrl.fbclid}`;

  const tracking = valid ?? fromUrl;
  if (!valid && Object.keys(fromUrl).length > 0) {
    try {
      localStorage.setItem(TRACKING_STORAGE_KEY_01LP, JSON.stringify({ at: Date.now(), tracking: fromUrl }));
    } catch {
      // Sem storage (aba anônima): vale só para esta visita.
    }
  }

  const fbcCookie = readCookie("_fbc");
  const gclCookie = readCookie("_gcl_aw");
  const fbpCookie = readCookie("_fbp");
  return {
    ...tracking,
    ...(!tracking.fbc && fbcCookie && { fbc: fbcCookie }),
    ...(!tracking.gcl_aw && gclCookie && { gcl_aw: gclCookie }),
    ...(fbpCookie && { fbp: fbpCookie }),
  };
}

type FormValues = {
  nome: string;
  email: string;
  telefone: string | undefined;
  empresa: string;
  segmento: string;
  faturamento: string;
  cnpj: string;
  investiria: string;
};
type FieldName = keyof FormValues;

const initial: FormValues = {
  nome: "",
  email: "",
  telefone: undefined,
  empresa: "",
  segmento: "",
  faturamento: "",
  cnpj: "",
  investiria: "",
};

const inputClass = "field-input";

function FieldError({ name, message }: { name: FieldName; message?: string }) {
  if (!message) return null;
  return (
    <span id={`erro-${name}`} className="mt-1 block text-[11.5px] text-error" role="alert">
      {message}
    </span>
  );
}

function Select({
  id,
  value,
  placeholder,
  options,
  error,
  onChange,
}: {
  id: FieldName;
  value: string;
  placeholder?: string;
  options: readonly string[];
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        name={id}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `erro-${id}` : undefined}
        className={`${inputClass} ${value ? "" : "text-text-dim"}`}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      <span
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-white"
        aria-hidden="true"
      >
        <svg viewBox="0 0 320 512" width="10" height="16" fill="currentColor">
          <path d="M31.3 192h257.3c17.8 0 26.7 21.5 14.1 34.1L174.1 354.8c-7.8 7.8-20.5 7.8-28.3 0L17.2 226.1C4.6 213.5 13.5 192 31.3 192z" />
        </svg>
      </span>
    </div>
  );
}

// Outras LPs com o mesmo form da /01-lp (mesmos campos e régua) passam "config":
// a action de envio, os rótulos visíveis e o botão. Sem config, é a /01-lp.
export type LeadForm01lpConfig = {
  submit: (data: LeadFormData01lp, tracking: LeadTracking01lp) => Promise<SubmitLead01lpResult>;
  labels: Record<FieldName, string>;
  placeholders: Partial<Record<FieldName, string>>;
  labelClassName: string;
  submitLabel: string;
  submitClassName: string;
  submitIcon?: ReactNode;
  ariaLabel?: string;
};

export default function LeadForm01lp({ config }: { config?: LeadForm01lpConfig } = {}) {
  const lbl = (k: FieldName, base: string) => config?.labels[k] ?? base;
  const ph = (k: FieldName, base?: string) => config?.placeholders[k] ?? base;
  const srOnly = config ? config.labelClassName : "sr-only";
  const selLabel = (base: string) => (config ? config.labelClassName : base);
  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [sending, setSending] = useState(false);
  const [globalError, setGlobalError] = useState("");
  const trackingRef = useRef<LeadTracking01lp>({});
  const [PhoneField, setPhoneField] = useState<ComponentType<Parameters<PhoneFieldComponent>[0]> | null>(null);
  const [rawPhone, setRawPhone] = useState("");
  const rawPhoneRef = useRef("");
  const [phoneFocused, setPhoneFocused] = useState(false);

  function warmUp() {
    if (PhoneField) return;
    loadPhoneField().then((Component) => {
      setValues((prev) => (prev.telefone ? prev : { ...prev, telefone: fallbackToE164(rawPhoneRef.current) }));
      setPhoneField(() => Component);
    });
  }

  useEffect(() => {
    trackingRef.current = readFirstTouch();
  }, []);

  const needsExtras = values.faturamento === FATURAMENTO_EXIGE_EXTRAS_01LP;

  function set(field: FieldName, value: string | undefined) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  // Como no WP: em "Até 30 mil" aparecem CNPJ e "investiria", com "Sim" já marcado.
  function setFaturamento(value: string) {
    const extras = value === FATURAMENTO_EXIGE_EXTRAS_01LP;
    setValues((prev) => ({
      ...prev,
      faturamento: value,
      cnpj: extras ? prev.cnpj : "",
      investiria: extras ? prev.investiria || "Sim" : "",
    }));
    setErrors((prev) => ({ ...prev, faturamento: undefined, cnpj: undefined, investiria: undefined }));
  }

  // Valida o telefone ao sair do campo (mesmo schema do envio), sem esperar o submit.
  async function validatePhoneOnBlur() {
    const telefone = PhoneField ? values.telefone : fallbackToE164(rawPhoneRef.current);
    if (!telefone) return;
    const schema =
      (await import("@/lib/validation-01lp")).leadSchema01lp;
    const r = schema.shape.telefone.safeParse(telefone);
    setErrors((prev) => ({ ...prev, telefone: r.success ? undefined : r.error.issues[0]?.message }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;

    const honeypot = (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value;
    if (honeypot) return;

    const payload = {
      nome: values.nome.trim(),
      email: values.email.trim(),
      telefone: (PhoneField ? values.telefone : fallbackToE164(rawPhone)) ?? "",
      empresa: values.empresa.trim(),
      segmento: values.segmento,
      faturamento: values.faturamento,
      ...(needsExtras && { cnpj: values.cnpj, investiria: values.investiria || undefined }),
    };

    const { leadSchema01lp } = await import("@/lib/validation-01lp");
    const parsed = leadSchema01lp.safeParse(payload);
    if (!parsed.success) {
      const fieldErrors: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as FieldName;
        fieldErrors[field] ??= issue.message;
      }
      setErrors(fieldErrors);
      const first = Object.keys(fieldErrors)[0];
      if (first) document.getElementById(first)?.focus();
      return;
    }

    setSending(true);
    setGlobalError("");
    try {
      const res = await (config?.submit ?? submitLead01lp)(parsed.data, trackingRef.current);
      if (res.success) {
        window.location.assign(res.redirectTo);
        return;
      }
      setGlobalError(res.error);
    } catch {
      setGlobalError(form.errors.crm);
    }
    setSending(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      onFocusCapture={warmUp}
      onPointerDownCapture={warmUp}
      noValidate
      aria-label={config?.ariaLabel ?? "Formulário de contato"}
      className="flex flex-col gap-3"
    >
      <input type="text" name="website" tabIndex={-1} aria-hidden="true" autoComplete="off" className="hidden" />

      <div>
        <label htmlFor="nome" className={srOnly}>
          {lbl("nome", fields.nome.label)}
        </label>
        <input
          id="nome"
          name="nome"
          type="text"
          autoComplete="name"
          required
          placeholder={ph("nome", fields.nome.placeholder)}
          value={values.nome}
          onChange={(e) => set("nome", e.target.value)}
          aria-invalid={!!errors.nome}
          aria-describedby={errors.nome ? "erro-nome" : undefined}
          className={inputClass}
        />
        <FieldError name="nome" message={errors.nome} />
      </div>

      <div>
        <label htmlFor="email" className={srOnly}>
          {lbl("email", fields.email.label)}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={ph("email", fields.email.placeholder)}
          value={values.email}
          onChange={(e) => set("email", e.target.value)}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "erro-email" : undefined}
          className={inputClass}
        />
        <FieldError name="email" message={errors.email} />
      </div>

      <div className="lp01-phone">
        <label htmlFor="telefone" className={srOnly}>
          {lbl("telefone", fields.telefone.label)}
        </label>
        {PhoneField ? (
          <PhoneField
            value={values.telefone}
            onBlur={validatePhoneOnBlur}
            onChange={(v) => set("telefone", v)}
            placeholder={ph("telefone", fields.telefone.placeholder) ?? ""}
            invalid={!!errors.telefone}
            describedBy={errors.telefone ? "erro-telefone" : undefined}
            autoFocus={phoneFocused}
          />
        ) : (
          <div className="phone-input-wrapper">
            <span
              className="flex shrink-0 items-center gap-1.5 rounded-[10px] border border-border bg-white/[0.04] px-3 py-3 text-sm text-white"
              aria-hidden="true"
            >
              <FlagBR className="h-[14px] w-[21px] shrink-0 rounded-[2px]" />
              <span>+55</span>
              <span className="text-[10px] text-text-dim">▾</span>
            </span>
            <input
              id="telefone"
              name="telefone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={PHONE_RAW_MAX}
              placeholder={ph("telefone", fields.telefone.placeholder) ?? ""}
              value={rawPhone}
              onChange={(e) => {
                const v = sanitizePhone(e.target.value);
                rawPhoneRef.current = v;
                setRawPhone(v);
              }}
              onFocus={() => setPhoneFocused(true)}
              onBlur={validatePhoneOnBlur}
              aria-invalid={!!errors.telefone}
              aria-describedby={errors.telefone ? "erro-telefone" : undefined}
              className="PhoneInputInput"
            />
          </div>
        )}
        <FieldError name="telefone" message={errors.telefone} />
      </div>

      <div>
        <label htmlFor="empresa" className={srOnly}>
          {lbl("empresa", fields.empresa.label)}
        </label>
        <input
          id="empresa"
          name="empresa"
          type="text"
          autoComplete="organization"
          required
          placeholder={ph("empresa", fields.empresa.placeholder)}
          value={values.empresa}
          onChange={(e) => set("empresa", e.target.value)}
          aria-invalid={!!errors.empresa}
          aria-describedby={errors.empresa ? "erro-empresa" : undefined}
          className={inputClass}
        />
        <FieldError name="empresa" message={errors.empresa} />
      </div>

      <div>
        <label htmlFor="segmento" className={selLabel("field-label mb-3")}>
          {lbl("segmento", fields.segmento.label)}
        </label>
        <Select
          id="segmento"
          value={values.segmento}
          placeholder={ph("segmento", fields.segmento.placeholder)}
          options={fields.segmento.options}
          error={errors.segmento}
          onChange={(v) => set("segmento", v)}
        />
        <FieldError name="segmento" message={errors.segmento} />
      </div>

      <div>
        <label htmlFor="faturamento" className={selLabel("field-label mb-3")}>
          {lbl("faturamento", fields.faturamento.label)}
        </label>
        <Select
          id="faturamento"
          value={values.faturamento}
          placeholder={ph("faturamento", fields.faturamento.placeholder)}
          options={fields.faturamento.options}
          error={errors.faturamento}
          onChange={setFaturamento}
        />
        <FieldError name="faturamento" message={errors.faturamento} />
      </div>

      {needsExtras && (
        <>
          <div>
            <label htmlFor="cnpj" className={srOnly}>
              {lbl("cnpj", fields.cnpj.label)}
            </label>
            <input
              id="cnpj"
              name="cnpj"
              type="text"
              inputMode="numeric"
              required
              placeholder={ph("cnpj", fields.cnpj.placeholder)}
              value={values.cnpj}
              onChange={(e) => set("cnpj", maskCNPJ(e.target.value))}
              aria-invalid={!!errors.cnpj}
              aria-describedby={errors.cnpj ? "erro-cnpj" : undefined}
              className={inputClass}
            />
            <FieldError name="cnpj" message={errors.cnpj} />
          </div>

          <div>
            <label htmlFor="investiria" className={selLabel("field-label mb-1.5")}>
              {lbl("investiria", fields.investiria.label)}
            </label>
            <Select
              id="investiria"
              value={values.investiria}
              options={fields.investiria.options}
              error={errors.investiria}
              onChange={(v) => set("investiria", v)}
            />
            <FieldError name="investiria" message={errors.investiria} />
          </div>
        </>
      )}

      {globalError && (
        <p className="text-center text-sm text-error" role="alert">
          {globalError}
        </p>
      )}

      <button type="submit" disabled={sending} className={config?.submitClassName ?? "lp01-btn lp01-submit"}>
        {sending ? form.sending : (config?.submitLabel ?? form.submitLabel)}
        {config?.submitIcon}
      </button>
    </form>
  );
}

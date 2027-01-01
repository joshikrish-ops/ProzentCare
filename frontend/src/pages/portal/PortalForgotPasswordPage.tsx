import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { FormField } from "../../components/ui/FormField";
import { Button } from "../../components/ui/Button";
import { portalAuthService } from "../../services/portalAuth.service";
import { getApiErrorMessage } from "../../services/api";

const schema = z.object({
  customerCode: z.string().min(1, "Company code is required"),
  email: z.string().email("Enter a valid email address"),
});
type FormValues = z.infer<typeof schema>;

/**
 * Round-2 gap-fix (New Gap 12) — the customer-portal counterpart to
 * pages/auth/ForgotPassword.tsx. Needs "Company code" alongside email, same
 * reasoning as PortalLoginPage.tsx: a tenant user's email is only unique
 * within their own customer's tenant store.
 */
export function PortalForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await portalAuthService.forgotPassword(values.customerCode, values.email);
      setSent(true);
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-dark-900 dark:text-dark-50">Reset your password</h1>

        {sent ? (
          <p className="mt-4 text-sm text-dark-600 dark:text-dark-300">
            If an account exists for that company code and email, a reset link has been sent. Check your inbox.
          </p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField
              label="Company code"
              hint="Given to you by your ProzentServe account contact"
              autoComplete="organization"
              error={errors.customerCode?.message}
              {...register("customerCode")}
            />
            <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
            {serverError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {serverError}
              </p>
            )}
            <Button type="submit" loading={isSubmitting} className="w-full">
              Send reset link
            </Button>
          </form>
        )}

        <Link to="/portal/login" className="mt-6 block text-center text-sm text-brand-600 hover:underline dark:text-brand-400">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

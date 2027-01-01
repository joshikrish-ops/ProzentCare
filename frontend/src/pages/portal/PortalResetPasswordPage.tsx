import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FormField } from "../../components/ui/FormField";
import { Button } from "../../components/ui/Button";
import { portalAuthService } from "../../services/portalAuth.service";
import { useToast } from "../../components/ui/Toast";
import { getApiErrorMessage } from "../../services/api";

const schema = z.object({
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must contain an uppercase letter")
    .regex(/[0-9]/, "Must contain a number"),
});
type FormValues = z.infer<typeof schema>;

/**
 * Round-2 gap-fix (New Gap 12) — the customer-portal counterpart to
 * pages/auth/ResetPassword.tsx. `customerCode` rides in the reset link's own
 * query string alongside `token` (see the emailed URL in backend
 * customerAuth.service.ts's `forgotPassword`/`issueAdminPasswordReset`) since
 * the token hash alone doesn't say which tenant store to look in.
 */
export function PortalResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const customerCode = params.get("customerCode") ?? "";
  const navigate = useNavigate();
  const toast = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await portalAuthService.resetPassword(customerCode, token, values.newPassword);
      toast.show("success", "Password reset. Please sign in with your new password.");
      navigate("/portal/login", { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, "This reset link is invalid or has expired."));
    }
  };

  if (!token || !customerCode) {
    return <p className="p-8 text-center text-dark-600 dark:text-dark-300">This reset link is missing its token or company code.</p>;
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-dark-900 dark:text-dark-50">Choose a new password</h1>
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 flex flex-col gap-4" noValidate>
          <FormField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...register("newPassword")}
          />
          {serverError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {serverError}
            </p>
          )}
          <Button type="submit" loading={isSubmitting} className="w-full">
            Reset password
          </Button>
        </form>
      </div>
    </div>
  );
}

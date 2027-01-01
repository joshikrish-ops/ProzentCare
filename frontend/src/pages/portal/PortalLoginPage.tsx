import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { FormField } from "../../components/ui/FormField";
import { Button } from "../../components/ui/Button";
import { portalAuthService } from "../../services/portalAuth.service";
import { usePortalAuthStore } from "../../store/portalAuth.store";
import { getApiErrorMessage } from "../../services/api";

const schema = z.object({
  customerCode: z.string().min(1, "Company code is required"),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
type FormValues = z.infer<typeof schema>;

/**
 * The customer-portal counterpart to pages/auth/Login.tsx. A tenant user's
 * email is only unique within their own customer's tenant store (see
 * backend customerAuth.service.ts), so login needs the company code too —
 * shown here as "Company code" since "customer code" reads oddly to the
 * person filling in the form.
 */
export function PortalLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = usePortalAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const { accessToken, refreshToken, user } = await portalAuthService.login(values.customerCode, values.email, values.password);
      setSession({ accessToken, refreshToken }, user);
      const redirectTo = (location.state as { from?: string } | null)?.from ?? "/portal/dashboard";
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, "Login failed. Please check your credentials."));
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900">
            <LogIn className="size-6 text-brand-600 dark:text-brand-300" aria-hidden />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-dark-900 dark:text-dark-50">Sign in to the Support Portal</h1>
          <p className="mt-1 text-sm text-dark-500 dark:text-dark-400">Report and track issues with your ProzentServe applications</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-4" noValidate>
          <FormField
            label="Company code"
            hint="Given to you by your ProzentServe account contact"
            autoComplete="organization"
            error={errors.customerCode?.message}
            {...register("customerCode")}
          />
          <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
          <FormField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register("password")}
          />

          {serverError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {serverError}
            </p>
          )}

          <Button type="submit" loading={isSubmitting} className="w-full mt-2">
            Sign in
          </Button>
        </form>

        {/* Round-2 gap-fix (New Gap 12) */}
        <Link
          to="/portal/forgot-password"
          className="mt-4 block text-center text-sm text-brand-600 hover:underline dark:text-brand-400"
        >
          Forgot password?
        </Link>
      </div>
    </div>
  );
}
